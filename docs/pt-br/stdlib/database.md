---
sidebar_position: 41
title: "core.database — Framework de banco de dados Spindle e SQLite nativo (\"loom\")"
description: "Spindle — o framework de banco de dados multibackend unificado do Verum (SQLite, PostgreSQL, MySQL) com protocolos independentes de fornecedor, transações afins, pooling e o motor SQLite embarcado em Verum puro (\"loom\")."
status: partial
status_detail: "Anel 5 (domínio). As suítes comuns arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff e types, além de sqlite/{error, pool, typed_database}, as suítes das camadas nativas L0–L7 do SQLite (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) e dos subsistemas (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), e suítes de wire, autenticação, codec, pool, typed_database, row, notify, sessão, conexão/copy/typed-database assíncronos e replicação lógica do MySQL/PostgreSQL, possuem cobertura no interpretador em core-tests/database; caminhos de rede multi-backend ao vivo e paridade AOT nativa permanecem parciais."
locale: "pt-br"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/pt-br/docs/stdlib/database"
---

# `core.database` — Framework de banco de dados Spindle {#core-database-spindle-database-framework}

**Anel 5 (`domain`) — Framework de banco de dados multibackend unificado e motor SQLite embarcado**

`core.database` é o **Spindle**, o framework de banco de dados multibackend
unificado do Verum. Ele organiza protocolos independentes de fornecedor e três
backends de banco de dados em Verum puro sob um único namespace:

| Módulo | Papel | Guia dedicado |
|---|---|---|
| `core.database.common` | Protocolos independentes de fornecedor (`Adapter`, `Connection`, `Transaction` afim, `Pool` com `type Mode` associado, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — monte a partir dos submódulos `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Coberto abaixo |
| `core.database.sqlite` | Motor SQLite 3.x embarcado em Verum puro (codinome **loom**, sob `core.database.sqlite.native`) | [Loom — Análise aprofundada do motor SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Driver wire PostgreSQL v3 em Verum puro (sem `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Driver de protocolo binário MySQL 8 em Verum puro (sem `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Esta página documenta tanto as abstrações multibackend do **Spindle**
(pools de conexão, handles de capacidade, retentativas, migrações e paridade
entre fornecedores) quanto a API do motor embarcado **loom** (`core.database.sqlite.native`).

## Escolhendo um backend {#choosing-a-backend}

| Backend | Caminho de importação | Modelo de implantação | Tipo de erro |
|---|---|---|---|
| **SQLite ("loom")** | `core.database.sqlite` | Motor embarcado no processo em Verum puro (zero C / `libsqlite3`) | `SqliteApiDbError` (mapeado para `DbError` na fronteira do Spindle) |
| **PostgreSQL** | `core.database.postgres` | Protocolo wire PostgreSQL v3 em rede (`PgAdapter` / `PgPool`, zero `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Protocolo binário MySQL 8 em rede (zero `libmysqlclient`) | `DbError` |
| **Código agnóstico a backend** | `core.database.common.*` | Genérico sobre os protocolos `Adapter` / `Connection` / `Pool` | `DbError` |

## Início rápido {#quick-start}

Abra um banco de dados SQLite embarcado em memória ("loom") com permissões DDL, crie uma tabela, insira uma linha e consulte-a de volta:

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

## Motor SQLite embarcado ("loom") {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — codinome **loom** — é a reimplementação em
Verum puro do SQLite 3.x dentro do Spindle. Ele não inclui nenhum código C; cada
camada, do sistema de arquivos virtual ao interpretador VDBE, é escrita em Verum,
usando o alocador de arena da biblioteca padrão, o runtime assíncrono e a árvore
de supervisão para orquestração.

O loom existe porque a implementação em C do SQLite pressupõe um mundo POSIX
de processo único — embarcá-lo dentro do runtime do Verum nos dá:

- **Concorrência estruturada.** O pager é um ator supervisionado pela árvore de
  supervisão da biblioteca padrão; as tarefas do checkpointer, do escritor WAL
  e dos cursores executam sob o mesmo mecanismo de tempo de vida de qualquer
  outro subsistema do Verum.
- **Cache de páginas baseado em arena.** As páginas residem em uma arena CBGR
  com rótulos geracionais de época, de modo que um cursor extraviado após uma
  reinicialização do pager falha com segurança em vez de retornar bytes
  obsoletos.
- **Invariantes verificados por máquina.** O balanceamento da árvore B, os
  checksums de cabeçalho WAL e a consistência dos slots de página carregam
  contratos `@verify` que a camada SMT descarrega em tempo de compilação.
- **Testabilidade.** Um `MockVfs` com injeção de falhas compartilha o mesmo
  `VfsProtocol` que o `PosixVfs` de produção, tornando os testes de simulação
  determinística (DST) contra o SQLite real um modo de teste de primeira classe.

## Arquitetura {#architecture}

A base de código é organizada de cima para baixo em oito estratos (L0 — VFS
até L7 — API pública) com uma única regra: cada camada depende apenas das
camadas abaixo dela. A análise aprofundada em
[`Loom — Análise aprofundada do motor SQLite`](./database-sqlite-architecture)
percorre cada camada individualmente; o diagrama abaixo apresenta a visão geral.

```mermaid
flowchart TD
    L7[L7 API: Database, PreparedStatement, DbError]
    L6[L6 Session: SqliteNativeConnection, SchemaCache, TxMode]
    L5[L5 SQL: lexer, parser, resolver, planner, codegen]
    L4[L4 VDBE: register-SSA bytecode VM]
    L3[L3 B-tree: cursors, page layout, balance]
    L2[L2 Record: varint, type affinity, collation]
    L1[L1 Pager: actor, page cache, WAL + rollback journal]
    L0[L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Eixos ortogonais:

| Eixo | Responsabilidade |
|------|------------------|
| **S** — Supervisão | Árvore de supervisão sobre pager + checkpointer; propagação de falhas via `core.runtime.supervisor` |
| **O** — Observabilidade | Spans de `core.tracing` em torno de cada camada; contadores / histogramas de `core.metrics` |
| **V** — Verificação | Refinamentos `@verify` + invariantes de árvore B / WAL descarregados por SMT |
| **T** — Testes | Testes de simulação determinística (DST), fuzzing e verificações diferenciais contra o C-SQLite |

## Reuso da stdlib {#stdlib-reuse}

O loom explicitamente *não* é um silo isolado. Ele utiliza:

| Primitiva da stdlib | Onde |
|---------------------|------|
| `core.encoding.varint` | Codificação varint do SQLite (cabeçalhos de registro, rowids) |
| `core.collections.list`, `core.collections.map` | Buffers de página próprios, armazenamento de linhas e busca por número de página no cache do pager |
| `core.sys.common` + plataforma `core.sys.{linux, darwin, windows}` | E/S de arquivos da plataforma, bloqueios consultivos e `fsync` / `fdatasync` dentro de `l0_vfs` |
| `core.database.sqlite.native.observability` | `MetricRegistry` integrado e exportador JSON-lines |

## Abrindo um banco de dados {#opening-a-database}

`Database.from_connection(connection)` assume a posse de uma `SqliteNativeConnection` aberta, preservando seu modo de acesso e qualquer transação ativa.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Três níveis de capacidade — somente leitura / leitura-escrita / admin (DDL).
    // DDL (`CREATE TABLE`) requer `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Níveis de capacidade {#capability-levels}

| Modo | Pode executar SELECT | Pode executar INSERT / UPDATE / DELETE | Pode executar CREATE / DROP / ALTER |
|------|----------------------|----------------------------------------|-------------------------------------|
| `ConnectionMode.CmRead` | Sim | — | — |
| `ConnectionMode.CmWrite` | Sim | Sim | — |
| `ConnectionMode.CmAdmin` | Sim | Sim | Sim |

Tentar executar uma operação DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
sem `CmAdmin` falha antes da execução na VDBE com
`SqliteApiDbError.DbAuthDenied`; tentativas de escrita em conexões `CmRead` são
rejeitadas no writeback (`publish_rows`) com `SqliteApiDbError.DbReadonly`
antes que qualquer mutação de linha seja confirmada.

## L7 — API pública {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Handle de transação afim — veja a seção Transaction abaixo.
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

    public fn close(self);                                        // consumo afim
}
```

### `Transaction` afim {#affine-transaction}

`SqliteTransaction` é declarada como `affine`: ela permite **no máximo um uso
consumidor**. A declaração não exige consumo antes da saída do escopo.
`linear` ou `@must_consume` expressam a obrigação local de consumo mais forte;
esses handles de transação não possuem nenhuma das duas. Veja
[linearidade](/pt-br/docs/language/linearity).

Os chamadores devem finalizar explicitamente uma transação aberta manualmente
com `commit_tx` ou `rollback_tx` e tratar o erro retornado. Isso é um requisito
de uso da API, não uma garantia inferida a partir de `affine`. Um retorno
antecipado, pânico ou cancelamento pode ignorar a chamada terminal. Rollback
automático e limpeza de recursos nesses caminhos não estão estabelecidos para
ambos os backends de execução. Consumir um token também não prova que a
operação de banco de dados teve êxito: uma chamada terminal pode retornar um erro
após assumir a posse.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // snapshot da profundidade da tx para verificação de sanidade
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Defesa em profundidade: `commit_tx` verifica a profundidade de transação da
conexão (conduzida por cada equivalente a `ReadyForQuery` no lado do servidor)
e se recusa a prosseguir caso um savepoint tenha sido deixado pendente —
reporta `DbMisuse(...)` em vez de corromper o estado da transação.

### Transações com escopo {#scoped-transactions}

`Database.with_transaction(work)` assume a posse de uma conexão aberta e a devolve juntamente com o resultado. Ela inicia uma transação adiada (`Deferred`). `with_transaction_immediate(work)` inicia uma transação imediata (`Immediate`). Se uma transação já estiver aberta, o chamador recebe a mesma conexão e um erro `DbMisuse`. A transação aberta anteriormente permanece ativa.

Implemente `SqliteTransactionWork`, declare seu tipo associado `Output` e implemente `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. O resultado pode carregar dados próprios ou uma referência fornecida pelo chamador que sobreviva à transação.

Durante `run`, `session.execute(&sql)` executa SQL na conexão original. `session.query_all(&sql)` lê linhas próprias, e `session.inspect(observer)` empresta o banco de dados a um observador síncrono que retorna `Result<(), SqliteApiDbError>`. A operação envolvente detém o controle da transação. Emitir `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` ou `RELEASE` por meio de `session.execute` retorna `DbMisuse`.

Uma sessão de transação é encerrada antes que a conexão seja devolvida. Uma sessão retida retorna `DbMisuse` em uso posterior. Um resultado `Ok` confirma (`commit`) as linhas alteradas. Um erro de commit é devolvido ao chamador. Um resultado `Err` reverte (`rollback`) as alterações de linhas e preserva o erro da operação. Alterações de esquema, como `CREATE TABLE`, sobrevivem a um rollback no catálogo em memória da conexão nativa.

Este callback cria uma tabela e grava um pagamento. O chamador usa a conexão devolvida para ler o valor confirmado de `41`.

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

### Backup on-line {#online-backup}

`backup_to_path_in_one_go` copia as páginas SQLite confirmadas, fecha o
destino e reabre o arquivo concluído. Ele retorna um `Database` aberto ou um
erro proveniente da cópia, finalização, fechamento ou reabertura.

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

Para uma cópia limitada em etapas, `backup_init_to_path(&source, path)` abre o destino.
`backup_init_into(&source, destination)` aceita um banco de dados gravável existente.
A `BackupSession` afim retornada detém a posse desse destino. Passe a mesma conexão
de origem a cada `backup_step`. Use `from_n_pages(n)` para solicitar um lote.
Zero não solicita nenhum trabalho e um valor negativo solicita todas as páginas restantes.
`session.page_count()` e `session.remaining()` reportam o progresso em páginas.

Uma etapa final bem-sucedida grava as páginas preparadas, redimensiona o destino
para a extensão da origem, verifica seu tamanho físico e aplica a política de
sincronização configurada no destino. Ela retorna `BoDone` após essas operações.
Uma falha de E/S retorna `BoFailed`. Tanto `backup_finish` quanto `backup_abandon`
transferem a posse do destino para o chamador. Uma sessão interrompida pode
conter páginas parciais. Seu arquivo permanece bloqueado exclusivamente até que
o destino devolvido seja fechado. `Database.close()` descarrega as páginas pendentes
e libera o handle subjacente. Ele retorna unit (`()`). Uma falha de E/S durante a
finalização pode deixar o destino parcialmente gravado.

Os helpers de abertura de arquivo usam páginas de 4096 bytes. A origem deve usar
journal de rollback e o tamanho de página de seu cabeçalho deve corresponder ao do
pager. Use o mesmo caminho de arquivo que o SQLite usa para cada banco de dados e
seus journals. Um lote mantém um bloqueio SQLite compartilhado na origem. Entre
lotes, uma alteração na contagem de páginas ou no contador de alterações do
cabeçalho SQLite reinicia a cópia, inclusive em um commit que mantenha o mesmo
tamanho de arquivo. O destino mantém um bloqueio SQLite exclusivo desde a
inicialização até a sincronização final. Um bloqueio conflitante, uma transação
ativa na origem ou um pager sujo retorna `DbBusy` na inicialização.

A operação recusa uma origem ou destino com um arquivo `-journal` ou `-wal`
adjacente, incluindo journals retidos após uma falha abrupta. Conclua a
recuperação com o SQLite antes de copiar. Uma origem em modo WAL e alterações SQL
mantidas no catálogo ou armazenamento de linhas em memória da conexão também
retornam `DbUnsupported`. Uma cópia cuja origem e destino sejam o mesmo arquivo
retorna `DbMisuse`.

### Hooks no nível da conexão {#connection-level-hooks}

Oito superfícies de observação (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) conectam-se
via funções livres em `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). O último assinante vence.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` é disparado *antes* de a conexão finalizar o COMMIT;
`CdAbort(msg)` transforma-o em um ROLLBACK forçado. O update-hook
dispara a partir dos opcodes Insert / Update / Delete da VDBE L4 — o
log de mutações é capturado por execução de programa e reproduzido pela
ponte de writeback L6 para que os assinantes vejam tuplas
`(op, schema, table, rowid)` para cada mutação de linha confirmada.

### Superfície PRAGMA tipada {#typed-pragma-surface}

`db.execute("PRAGMA cache_size = 1000")` bruto funciona, mas perde a segurança
de tipos — nomes com erro de digitação (`cach_size`) silenciosamente não fazem
nada no SQLite em C. A superfície tipada usa o enum `PragmaKind` para que erros
de grafia sejam *erros de compilação*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

A superfície genérica (`pragma_get` / `pragma_set`) retorna / aceita
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
para chamadores que precisam armazenar o valor de forma abstrata (driver de CLI,
REPL, reprodução de log de auditoria).

`pragmas.dispatch.execute` também aceita um `PragmaConfig` em memória.
Ele resolve nomes sem distinção entre maiúsculas e minúsculas e aceita tanto um
registrador atribuído quanto um argumento entre parênteses. A leitura de
`pragma_list` retorna os nomes presentes no mesmo catálogo usado para a busca.
Valores inválidos retornam `PrError` e preservam a configuração anterior. Por
exemplo, `page_size` aceita potências de dois de 512 a 65536. Operações que
necessitam de dados de página ou de esquema, incluindo `integrity_check`, retornam
`PrError` neste ponto de entrada.

### E/S incremental de BLOB {#incremental-blob-i-o}

Abra um handle em uma célula BLOB ou TEXT de uma tabela rowid. As leituras
copiam o intervalo de bytes solicitado. As escritas preservam o tipo de
armazenamento e o comprimento original em bytes. Uma escrita em TEXT que
produziria UTF-8 inválido retorna `DbDataTypeMismatch` e mantém a célula intacta.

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

`blob_bytes` retorna o tamanho registrado na abertura. Uma operação vazia
verifica o handle, o deslocamento e a permissão de escrita. Uma chamada
`blob_reopen` malsucedida invalida o handle. O armazenamento de linhas nativo
identifica as linhas por posição; portanto, feche os handles antes de excluir
ou reordenar linhas na tabela.

### Cache de IDs de instruções compiladas {#caching-compiled-statement-ids}

O módulo `core.database.sqlite.native.stmt_cache.cache` fornece
`StatementCache<P>` para chamadores que atribuem IDs inteiros a instruções
compiladas. Crie um com `cache_new(capacity, lru())`, `lfu()` ou `fifo()`
do módulo irmão `policy`. O cache assume a posse da política fornecida. Para
escolher uma política em tempo de execução, passe `borrow_policy(policy)` com
uma `&dyn EvictionPolicy` ativa.

`insert` e `lookup` recebem texto SQL e um carimbo de tempo monotônico em
nanossegundos. Um acerto atualiza o carimbo de tempo e a contagem de reuso da
entrada. Inserir uma chave equivalente substitui o ID do programa e registra um
reuso. LRU remove o carimbo de tempo mais antigo. LFU remove a entrada menos
usada e desempata pelo carimbo de tempo. FIFO seleciona pela ordem de inserção.
Uma política personalizada pode inspecionar `evictable()`, `use_count()` e
`last_used_ns()` em cada candidato. Um cache cheio retorna `CeNoSpace` se a
política recusar a remoção ou selecionar uma entrada fixada ou fora do intervalo.

`pin` protege uma entrada contra remoções e contra `clear_unpinned()`.
`stats_snapshot()` reporta acertos, falhas, remoções, contagem de fixados e
capacidade. `CacheKey.positional_parameter_count()` e `named_parameter_count()`
reportam ocorrências de placeholders anônimos e parâmetros nomeados distintos.

### Leitura de postings FTS5 {#reading-fts5-postings}

O módulo `core.database.sqlite.native.fts5.index` aceita ocorrências por meio de
`InvertedIndex.add_posting(term, posting(rowid, column, position))`. `flush()`
move o dicionário de termos atual para um segmento L0. Uma chamada subsequente
`lookup(&term)` mescla as ocorrências correspondentes de cada segmento e do
buffer ativo em ordem crescente de ID de linha, coluna e posição de token.
`PostingList.get(index)` retorna uma ocorrência opcional com essas três
coordenadas. `term_frequency()` conta as ocorrências e `unique_rowids()` conta
os IDs de linha com sinal distintos.

Módulos irmãos completam o pipeline FTS5 em memória: `fts5.tokenizer`
fornece os tokenizadores `simple`, `unicode61`, `porter` e `trigram`;
`fts5.query.{ast, parser, executor, ranker}` analisa consultas booleanas
(`AND`/`OR`/`NOT`), de frase entre aspas e `NEAR`, executa-as sobre um
`InvertedIndex` e classifica as linhas correspondentes com BM25
(`bm25_default()` usa `k1 = 1.2`, `b = 0.75`); `fts5.merger` calcula decisões
de compactação LSM entre os níveis `L0`–`L3`; e `fts5.helpers` fornece
formatação de texto `highlight` e `snippet`.

### Fachada do adaptador Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` adapta handles explícitos de transação,
backup on-line (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`),
hooks e PRAGMAs para `core.database.common.error.DbError`. Use `begin_tx`,
`commit_tx` e `rollback_tx` no adaptador, e use
`core.database.sqlite.native.l7_api.Database` diretamente para trabalho
transacional com escopo e operações incrementais de BLOB (`blob_*`).

### Pools de conexão e liberação {#connection-pools-and-release}

`SqlitePool`, `PgPool` e `MysqlPool` detêm a posse de suas configurações de
adaptador. `launch` valida os limites e abre o número mínimo configurado de
conexões. Um mínimo de zero adia a primeira tentativa de conexão até `acquire`.
Quando um adaptador retorna um erro de abertura, o pool o encaminha ao chamador.
Um `ConnectionPool<C>` personalizado recebe uma fábrica síncrona.

Um `acquire` bem-sucedido retorna um `PooledConnection<C>` afim com um novo ID
de retirada (checkout). Sua conexão e arena trafegam juntas. Devolver uma
retirada saudável torna a mesma conexão disponível para reuso, incluindo
alterações feitas por meio de `conn_mut()`.

Ambos os métodos de liberação consomem a retirada. Escolha sua destinação em
cada caminho de retorno, incluindo erros.

| Chamada | Comportamento após adquirir o bloqueio do pool | Limites |
|---|---|---|
| `release_healthy()` | Reinicia a arena da conexão, recoloca a conexão e a arena na fila, decrementa a contagem de retiradas e notifica um aguardante. | O chamador fornece o veredito de saúde; esta chamada não executa uma verificação de saúde. |
| `release_discard(reason)` | Destrói a arena, abre mão do valor da conexão, decrementa a contagem de retiradas e notifica um aguardante. | Não há chamada explícita de fechamento do fornecedor; descartar o valor não prova que seus recursos subjacentes foram fechados. |

Ambos os métodos retornam `()`. Um bloqueio envenenado impede a atualização da
fila e dos contadores. Saída de escopo, pânico e cancelamento podem deixar uma
retirada pendente. Interrompa novas aquisições antes de chamar `drain`. Ele
aguarda pelas retiradas pendentes até o prazo limite e destrói as arenas das
conexões ociosas. A limpeza das conexões do fornecedor depende do tipo da conexão.

`pool.stats()` retorna um `PoolStatsSnapshot`. Seu campo `idle` contabiliza as
conexões estacionadas. `in_use` contabiliza as conexões retiradas e as reservas
cuja fábrica ainda está abrindo uma conexão. `total` é a soma de ambos.
`total_acquired` contabiliza retiradas bem-sucedidas, `total_timeouts`
contabiliza timeouts de aquisição e `total_errors` contabiliza chamadas de
fábrica com falha. Cada liberação saudável incrementa `total_arena_resets`.
Um bloqueio de pool envenenado produz um snapshot com todos os sete campos
definidos como zero. [Pool de conexões](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` é uma representação de protocolo afim
separada. Ela fornece um construtor e acessores, mas nenhuma implementação de
`release`, `with_connection` ou `Drop`. Não é o handle concreto retornado por
esses pools síncronos.

Os pools assíncronos de PostgreSQL e MySQL usam guardas afins diferentes:
`AsyncPgPoolGuard` e `AsyncMysqlPoolGuard`. Seu `release().await` explícito
tenta um envio em canal; seus corpos `Drop` declarados tentam um `try_send` não
bloqueante. Ambos descartam o resultado do envio e nenhum aceita um veredito de
saúde ou descarte. Essas implementações não estabelecem retorno bem-sucedido nem
temporização correta de destrutor entre execução no interpretador e execução
nativa, particularmente em caso de pânico ou cancelamento. Consulte os caminhos
de liberação em `core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` e
`core/database/mysql/async_pool.vr` para o comportamento em nível de código-fonte.

### Observando transferências COPY {#observing-copy-transfers}

Os escritores de transferência em massa do PostgreSQL COPY e do MySQL expõem um
`CopyMetricsSnapshot`. Seus métodos `chunks_sent()` e `bytes_sent()` contabilizam
escritas bem-sucedidas. `cancellations()` reporta eventos de cancelamento.
`last_write_us()` retorna o instante da última escrita em microssegundos desde a
época Unix, sendo zero na inicialização.

`CopyMetrics.clone()` compartilha os contadores ativos. Um snapshot mantém
números copiados e preserva seus valores enquanto a transferência continua. Cada
contador é amostrado de forma independente durante escritas concorrentes.
`microseconds_since_last_write()` retorna `-1` antes da primeira escrita e fixa
o tempo decorrido em zero se o relógio de parede tiver retrocedido.

### Tentando novamente uma operação de banco de dados {#retrying-a-database-operation}

Use `run_with_retry_sync(policy, body)` para uma operação que possa ser executada
novamente com segurança. O corpo retorna `Result<R, DbError>`. O executor retorna
o primeiro sucesso ou o erro original quando `DbError.is_retryable()` é falso ou
quando o orçamento de tentativas é esgotado. `RetryPolicy.default()` permite cinco
tentativas incluindo a primeira, `aggressive()` permite dez e `disabled()`
executa o corpo uma única vez. [Política de retentativa](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Cada retentativa sorteia um atraso entre zero e o teto exponencial atual.
`policy.with_seed(seed)` reproduz os mesmos atrasos em cada execução. Uma semente
zero seleciona a sequência padrão. O executor síncrono aguarda antes da próxima
tentativa. O `run_with_retry` assíncrono aceita o mesmo corpo e aguarda o
temporizador. As variantes `run_with_retry_inspect_sync` e `run_with_retry_inspect`
chamam um observador antes de cada retentativa com o número da tentativa que
falhou (começando em um), a mensagem de erro e o atraso selecionado em
milissegundos. [Executores de retentativa](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Dimensionamento adaptativo de pool {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` inicia com uma
conexão por CPU, com mínimo de um. O teto padrão é o dobro do tamanho inicial,
limitado a `Int.MAX`. Alimente latências de aquisição em milissegundos em
`record_acquire_latency`. Após observar uma latência positiva, `tick()` compara
a latência suavizada com a latência mínima registrada. Uma diferença abaixo de
3 ms aumenta a recomendação em um e uma diferença acima de 6 ms a reduz em um.
Valores de 3 a 6 ms mantêm o tamanho atual. `resize_count()` contabiliza as
alterações no tamanho recomendado. [Configuração de dimensionamento](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Supervisor de pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Compilando predicados de refinamento para SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` traduz predicados de refinamento estruturados do Verum (`RefinementPredicate`) em corpos de cláusulas SQL `CHECK` específicas de cada dialeto para DDL com defesa em profundidade no PostgreSQL, MySQL e SQLite.

Construa predicados com construtores concisos (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) e converta-os com `to_check_sql(&pred, &col, adapter)` ou `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Normalização**: predicados triviais (`RpTrue`, `all([])` vazio ou `or_null(RpTrue)`) retornam `Maybe.None` para que os chamadores omitam cláusulas `CHECK ()` vazias; intervalos invertidos (`lo > hi`) e conjuntos `one_of_*` vazios reduzem-se a `FALSE`; um `int_range(v, v)` degenerado colapsa em `= v`.
- **Nulabilidade**: `to_check_sql_for_column` remove um invólucro externo `or_null(...)` quando `nullable` é `false`, de modo que colunas não nulas não emitam ramos `IS NULL OR (...)` redundantes.
- **Regras de dialeto**: PostgreSQL e SQLite delimitam identificadores de coluna com aspas duplas (`"col"`), enquanto MySQL usa crases (`` `col` ``); funções de comprimento são traduzidas para `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) e `length` (SQLite); predicados de expressão regular emitem `~` no PostgreSQL e `REGEXP` no MySQL (duplicando barras invertidas para literais de texto) e no SQLite.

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

[Geração de código CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Handles de pool tipados por capacidade {#capability-typed-pool-handles}

`Database<P, C>` mantém um pool compartilhado de tipo `P`. Seu marcador `C`
seleciona os métodos do adaptador que um manipulador pode chamar. O adaptador
toma o pool subjacente emprestado para a retirada. As aplicações podem
inspecionar o marcador por meio de `capability_name()` e as flags de tempo de
execução por meio de `capabilities().has(flag)`.

Use `SqliteConnection.query_all(&sql)` para ler todas as linhas na ordem do
resultado. `query_first(&sql)` para após a primeira linha e retorna uma lista
vazia quando a consulta não produz nenhuma. Ambos os métodos aceitam uma
referência compartilhada de conexão. Eles leem resultados SELECT e PRAGMAs de
catálogo. Uma escrita submetida por qualquer um dos métodos de consulta retorna
SQLSTATE `25006`. Use `SqliteConnection.execute` para alterações.

Monte os protocolos de operação de `core.database.sqlite` ao usar um
`Database<SqlitePool, C>`. O marcador `C` determina quais operações o handle
pode chamar.

| Protocolo | Capacidade necessária | Operações |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Uma consulta bem-sucedida com zero linhas retorna uma lista vazia de
`query_rows` e `Maybe.None` de `query_first`. Cada transação mantém uma
retirada do pool até que `commit()` ou `rollback()` consuma seu
`SqliteTxScope<SqlitePool>`. Um banco de dados SQLite anônimo em memória
pertence a uma conexão. Um pool com máximo de um preserva suas tabelas entre
liberações saudáveis. Descartar essa conexão faz com que a próxima retirada
abra um novo banco de dados.
[Conexão SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Operações SQLite com pool](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Um handle administrativo pode restringir-se a acesso de leitura/escrita/transação
ou somente leitura. Ele também pode delegar COPY explicitamente. O handle
`DbCopy` resultante carrega READ, WRITE e COPY. Ele pode restringir-se a
`DbRead`. Um handle de notificação do PostgreSQL carrega READ e NOTIFY. Crie um
a partir de um pool usando `notify_database_from_pool`. O servidor de banco de
dados aplica os privilégios do papel autenticado para o texto SQL enviado por um
método. [Handle de banco de dados](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Marcadores de capacidade](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Snapshots de catálogo {#catalog-snapshots}

PostgreSQL e MySQL expõem `introspect_schema(conn, schema)` no módulo
`introspect` de cada adaptador. O resultado é um `core.database.common.schema.SchemaSnapshot`.
Use `snapshot.table("", name)` para procurar uma tabela no esquema padrão
capturado, ou passe um nome de esquema explicitamente. `schema_diff.diff(before, after)`
retorna uma lista ordenada de alterações e mantém ambos os snapshots de entrada
disponíveis para o chamador.

Chaves estrangeiras compostas mantêm cada coluna local emparelhada com sua coluna
referenciada correspondente. O adaptador PostgreSQL lê esses pares na ordem da
restrição, inclusive quando a chave estrangeira nomeia as colunas referenciadas
em uma ordem diferente da do índice único.

O SQLite expõe `introspect(&conn)` (tomando `&SqliteConnection` emprestado) em `core.database.sqlite.introspect`.
Ele lê a versão do motor a partir de `sqlite_version()` e verifica a classe de
armazenamento e a posição dos campos de catálogo. Uma versão ausente, uma linha
malformada ou uma tabela conhecida sem metadados de coluna retorna um erro de
banco de dados. O motor SQL nativo não possui geração de linhas para PRAGMAs de
catálogo, portanto um snapshot completo de esquema SQLite em tempo real não está
disponível.

### Entradas de journal de migração {#migration-journal-entries}

O protocolo independente de fornecedor `MigrationStore` em
`core.database.common.migrations.store` assume a posse da `JournalEntry`
passada para `upsert_entry(entry)` e `execute_step(sql, entry)`. Um adaptador
pode reter a linha em seu journal após a conclusão da chamada. A instrução
passada para `execute_step` é um `&Text` compartilhado. O executor a toma
emprestada do plano de migração tanto para etapas de avanço quanto para etapas
de reversão (rollback).

O adaptador SQLite nativo reporta `migration_atomicity_unavailable` antes de
executar uma etapa transacional porque alterações de esquema sobrevivem ao
rollback. Com `transactional` definido como `false`, ele executa o SQL e então
grava a entrada no journal. Uma falha SQL carrega o código `migration_sql` e o
diagnóstico subjacente do SQLite.

### Superfície de paridade Postgres + MySQL {#postgres-mysql-parity-surface}

Os mesmos padrões arquiteturais estendem-se aos demais backends:

| Capacidade | SQLite | Postgres | MySQL |
|---|---|---|---|
| Transação afim | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Cancelamento de consulta | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / stream de replicação | `(sem equiv.)` | `listen` / `notify` / `take_notifications` | Streaming de binlog (`BinlogConfig`, `connect_binlog_async`) |
| Ingestão em massa | `(lote de transação)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Instruções preparadas | `prepare` | protocolo estendido | `prepare` / `execute_prepared` |
| Backup on-line | `backup_*` | `(pg_basebackup — no servidor)` | `(mysqldump — no servidor)` |
| Hooks | commit / rollback / update | `(replicação lógica — servidor)` | `(binlog — servidor)` |
| Pragma tipado | `pragma_*` | `(sem equiv.)` | `(sem equiv.)` |
| E/S de BLOB | `blob_*` | valores bytea (large objects indisponíveis) | BLOB no servidor |

### `SqliteApiDbError` — Tipo soma marcado no estilo SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Dois tipos de erro diferentes vivem sob este módulo e a diferença importa em
um `match`. Este é o do loom, em `core.database.sqlite.native.l7_api`, e chama-se
**`SqliteApiDbError`**. O `DbError` MULTIADAPTADOR
(`core/database/common/error.vr`) é um tipo soma totalmente distinto —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — e é o que um adaptador Postgres ou MySQL retorna.

Os adaptadores podem construir um `DbError.QueryFailed` com um `SqlState` via
`SqlState.parse`, que aceita cinco letras ASCII maiúsculas ou dígitos.
`state.code()` toma emprestado o texto validado. Para um erro específico de
fornecedor, `AdapterSpecific.new(adapter, code, message, retryable)` registra o
código próprio do adaptador e a mensagem de diagnóstico. Seus acessores
`code()` e `message()` tomam esses valores emprestados. Mensagens de fornecedor
podem conter detalhes do servidor.

O adaptador SQLite preserva a mensagem nativa para `IOERR` e `CANTOPEN`.
Ambos produzem um `DbError.Adapter` não passível de retentativa. Contenção de
bloqueio (`BUSY` ou `LOCKED`) permite retentativa. Uma instrução interrompida
produz `DbError.Cancelled`, e uma falha de restrição carrega SQLSTATE `23000`.

Os serviços podem usar `DbError.is_retryable()` para decisões de retentativa e
`as_constraint_violation()` para falhas estruturadas de restrição. A violação
retornada expõe `kind()` e `detected_at()`, além de `column()` e `predicate()`
opcionais. Um refinamento no lado do cliente fornece sua coluna e predicado. Uma
violação no lado do servidor deriva seu tipo a partir do SQLSTATE e pode fornecer
um nome de restrição entre aspas em `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // contenção de bloqueio; tentar novamente
    | DbLocked                     // bloqueio mantido por outra transação
    | DbOutOfMemory
    | DbReadonly                   // tentativa de escrita em conexão somente leitura
    | DbInterrupted                // cancelamento pelo usuário
    | DbIoError(Text)              // falha subjacente do VFS
    | DbCorrupt(Text)              // violação de checksum de página / formato
    | DbFull                       // disco cheio
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // violação de contrato da API (bug do chamador)
    | DbAuthDenied
    | DbBindRange(Int)             // índice de parâmetro fora do intervalo
    | DbNotADatabase
    | DbCompileError(CompileError) // parser / resolvedor / planejador
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // recurso SQL não suportado
```

O mapeamento de erros da camada L6 para `SqliteApiDbError` é feito em
`db_error_from_conn` — `ConnectionError.NotWritable` de L6 torna-se
`DbReadonly`, `NotAdmin` torna-se `DbAuthDenied` e assim por diante. Erros de
execução de VDBE de nível mais baixo são encapsulados em `DbStmtError`.

### Mapeando `DbError` para respostas HTTP (Weft) {#dberror-into-response}

`core.database.common.into_response` implementa `core.net.weft.error.IntoResponse` para `DbError` de modo que manipuladores HTTP retornem respostas consistentes e seguras para exposição pública sem expor texto SQL bruto, códigos de fornecedor ou detalhes internos do servidor. Violações de restrição provenientes tanto de refinamentos no lado do cliente (`RefinementViolated`) quanto de códigos SQLSTATE `22xxx`/`23xxx` do servidor têm precedência sobre a tabela genérica de categorias:

| Classificação de `DbError` | Status HTTP | Corpo da resposta |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, `QueryFailed` / `Adapter` passível de retentativa) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, `QueryFailed` / `Adapter` não passível de retentativa) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Resumo de `DbError.message()` seguro para exposição pública |

Monte `core.database.common.into_response.*` ao lado de `core.net.weft.error.IntoResponse` ao converter valores `DbError` por meio de fronteiras genéricas de `IntoResponse`. [Ponte de resposta HTTP](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — Sistema de arquivos virtual {#l0-virtual-filesystem}

O protocolo `VfsProtocol` abstrai o armazenamento; código de produção e código
de teste conversam com essa superfície uniformemente.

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

Cada provedor declara seu tipo associado `File`. Os registros compartilhados
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` e `ShmLockFlags` expõem
seus campos para que os provedores possam ler requisições e reportar capacidades.
`VfsError` expõe `kind` e `message` para que os chamadores tratem falhas de
armazenamento. `flags_default`, `flags_rwc`, `flags_ro`, `sync_default`,
`sync_full` e `device_flags_default` fornecem os valores iniciais
correspondentes.

| Backend | Finalidade |
|---------|------------|
| `MemDbVfs` | Puramente em memória para bancos `:memory:` e execuções de DST |
| `MockVfs` | Injeção de falhas — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — para testes de determinismo |
| `PosixVfs` | Backend Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + bloqueio consultivo POSIX |
| `Win32Vfs` | Backend Windows (`@cfg(target_os = "windows")` em `l0_vfs/win32_vfs.vr`); VFS síncrono de handle de arquivo do Windows reexportando `file_vfs.{FileVfs, DatabaseFile}` |

### Bloqueio de cinco estados do SQLite {#five-state-sqlite-locking}

A máquina de estados de bloqueio em nível de arquivo do SQLite é modelada em `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (read)
    Shared --> Reserved: acquire_reserved (write intent)
    Reserved --> Pending: acquire_pending (await exclusive)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST` e `SHARED_SIZE` correspondem
às constantes de deslocamento em bytes na especificação de formato de arquivo do
SQLite, de modo que o layout em disco é interoperável com o C-SQLite.

## L1 — Pager (ator) {#l1-pager-actor}

O pager detém o cache de páginas e o WAL / rollback journal. Ele executa como
um ator supervisionado — cada `read` / `write` / `begin_tx` / `commit` passa por
uma caixa de correio tipada, o que significa:

- Leitores concorrentes compartilham um snapshot via WAL sem bloqueio mútuo.
- Uma requisição malformada nunca causa pânico no ator — verificações de
  invariantes são executadas antes que a mutação seja confirmada.
- O checkpointing executa em seu próprio ator irmão; a contrapressão (backpressure)
  propaga-se pelo tamanho da caixa de correio do ator, e não por um mutex global.

## L2 — Camada de registros {#l2-record-layer}

Registros codificados em varint com as regras de coerção de "afinidade de tipo"
do SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). A ordenação (collation)
é conectável via a estrutura de registro `Collation` (`CollationKind`,
`UserCollationFn` e `CollationRegistry`); `BINARY`, `NOCASE` e `RTRIM` acompanham
a distribuição padrão.

## L4 — VDBE {#l4-vdbe}

A VDBE é uma máquina virtual de bytecode SSA baseada em registradores — a mesma
máquina abstrata usada pela implementação em C do SQLite. Programas compilados
por L5 executam em L4 via `PreparedStatement.step()`, que retorna um destes casos:

```verum
public type StepResult is
    | Done                              // instrução concluída
    | Row(reg_start: Int, n_cols: Int)  // início da linha + contagem de colunas; chame column(i) para ler
    | Yield                             // suspensão de corrotina (CTE recursivo, triggers)
    | ExecError(code: Int, msg: Text);  // código de erro estendido do SQLite + mensagem
```

O pipeline SSA opcional eleva um programa de registradores com
`lift_vdbe_to_ssa(&program)`. Ele retorna `Result<SsaProgram, Text>`.
Um programa bem-sucedido pode ser otimizado ou passado para `lower_ssa_to_vdbe`.
Em um desvio ou laço, uma leitura de registrador usa o valor da aresta que
efetivamente entrou no bloco. Uma leitura de registrador antes de sua primeira
escrita usa seu valor inicial de `VdbeState`. Estados recém-criados inicializam
registradores como SQL `NULL`, e `set_reg` pode fornecer uma entrada explícita
antes da execução. A elevação retorna um erro com o endereço da instrução
quando encontra uma operação não suportada, como uma vinculação de parâmetro
posicional.

### Funções SQL integradas e metadados de distribuição {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` organiza o catálogo de funções SQL integradas do SQLite por trás de uma autoridade única de códigos wire (`builtins.registry`) e de um despachante (`builtins.dispatch.eval_scalar`):

| Módulo | Cobertura |
| --- | --- |
| `builtins.registry` | Bijeção de códigos wire de `ScalarKind` (`kind_code` / `kind_from_code`), aliases de `kind_from_name` sem distinção de maiúsculas/minúsculas (`substring`, `power`, `ceiling`), validação de `Arity` e taxonomia `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` roteando opcodes `ScalarFn` da VDBE entre as famílias de strings, numéricas, matemáticas, de metadados e de data/hora (incluindo inversão de `KNotLike` e erros de estouro de `Int64.MIN` em `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` indexado em 1, `trim`/`ltrim`/`rtrim` de 1 e 2 argumentos, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (com `ESCAPE`), `glob` e `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, `min_var`/`max_var` escalares, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` e `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Funções matemáticas IEEE integradas (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trigonométricas, trigonométricas inversas, hiperbólicas, `degrees`/`radians`) com semântica `RNull` para erros de domínio |
| `builtins.aggregate_fns` e `builtins.window_fns` | Acumuladores com estado para `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` e funções de janela sobre quadros (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` e `builtins.meta_fns` | Conversões entre `Calendar` gregoriano proléptico e dias julianos, análise ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, modificadores de data, `typeof_value`, strings de versão e contadores DML de `MetaCtx` |
| `builtins.json_fns` e `builtins.json_path` | Análise, validação e extração JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), gramática de caminhos (`parse_path`), mutadores puros (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) e `apply_patch` conforme RFC 7396 |

Metadados irmãos de build residem em `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, `feature_enabled`/`feature_lookup` sem distinção de maiúsculas/minúsculas, com `ENABLE_LOAD_EXTENSION` desativado por padrão) e `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — Frontend SQL {#l5-sql-frontend}

Pipeline clássico: lexer → parser → AST → resolvedor (vinculação de nomes +
afinidade de tipos) → planejador (modelo de custo em espaço de busca) → codegen
(bytecode VDBE). Superfície SQL suportada:

| Categoria | Superfície |
|-----------|------------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (joins, subconsultas, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Expressões | aritméticas, comparação, `IS NULL`, `IN (…)`, `CASE … WHEN`, funções escalares integradas |

O parser SQL nativo aceita `ON CONFLICT … DO NOTHING` e
`ON CONFLICT … DO UPDATE SET …` em um `INSERT`. Ele preserva a ordem das
cláusulas de conflito, seus predicados `WHERE` e expressões como `excluded.name`.
Executar qualquer uma das formas por meio do banco de dados nativo retorna um
erro de planejamento antes que quaisquer linhas sejam alteradas.

Recursos SQL estendidos (CTE recursivo, `WITHIN GROUP`, `OVER (…)`, FTS, RTree)
são expostos por meio do catálogo `core.database.sqlite.native` — o motor
reconhece as formas das palavras-chave e retorna um diagnóstico estruturado de
*recurso não suportado* para que os chamadores possam detectar e recorrer a um
fallback em vez de falhar no meio da consulta.

## L6 — Sessão {#l6-session}

`SqliteNativeConnection` mantém:

- o `SqliteFile` aberto (via L0)
- o handle do pager (referência de ator)
- um `SchemaCache` — catálogo em memória de tabelas / índices / triggers,
  atualizado por DDL
- estado de transação (`TxState` rastreando `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` toma emprestado o SQL original do programa
compilado. Ele preserva espaços em branco e comentários entre reinicializações
da instrução. O SQLite resolve cada nome de tabela contra o catálogo da conexão
ao preparar uma instrução. Leituras, inserções, atualizações e exclusões
endereçam as linhas dessa tabela. Uma consulta composta pode ler várias tabelas
na mesma conexão. Cada instrução preparada lê um snapshot das linhas em memória
para as raízes de suas tabelas. Fechar ou reabrir um cursor preserva as
alterações da instrução. Depois que um escritor manual atinge `StepResult.Done`,
passe a instrução para `Database.flush_statement`. Ele retorna a instrução em
caso de sucesso. Uma instrução que falha mantém intactas as linhas da conexão.
Se outra instrução tiver alterado a mesma raiz, prepare o escritor novamente a
partir das linhas mais recentes.

A API de transação da conexão restaura suas linhas em memória no rollback e as
retém no commit. O cursor em memória identifica uma linha da tabela pela sua
posição. Excluir uma linha precedente pode alterar o ROWID reportado da linha.

### Provedores de tabelas virtuais {#virtual-table-providers}

Um provedor implementa `VirtualTable` de `core.database.sqlite.native.vtabs.protocol`.
Seus métodos `create` e `connect` retornam um `VtabSchema` que descreve as
colunas, suas afinidades e quais colunas são ocultas. Em `best_index`, o
provedor lê as restrições e a ordenação solicitada de `IndexInfo` (usando
auxiliares de `vtabs.index_info`: `add_constraint`, `add_order_by`,
`use_constraint`, `op_name` e `count_usable`). Para cada
restrição aceita, ele define a entrada `constraint_usage` correspondente. Um
`arg_slot` positivo atribui um argumento baseado em 1 ao método `filter` do
cursor. Zero deixa a restrição sem uso. Defina `omit` apenas quando o próprio
cursor impuser a restrição.

`vtabs.registry` mantém vinculações de módulos por conexão
(`registry_with_builtins` pré-registra `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` e `json_tree`, e oferece suporte a
`find` sem distinção de maiúsculas/minúsculas além de `register` pelo usuário).
Implementações integradas de tabelas virtuais acompanham
`core.database.sqlite.native.vtabs`: `generate_series` (sequências de inteiros
crescentes/decrescentes com `start`/`stop`/`step` ocultos), `csv`
(`parse_row_at`/`parse_all` conforme RFC-4180, `options_tsv`, `infer_schema`
sensível a cabeçalhos e `CsvCursor`), `dbstat` (esquema e cursor de
estatísticas por página), `json_each` (cursores de filhos imediatos
`json_each` e recursivo `json_tree`), `pragma_table` (wrappers de esquema/cursor para PRAGMAs de introspecção), `rtree` (índice
espacial N-dimensional em memória) e `fts5` (busca de texto completo por índice
invertido multissegmento com os tokenizadores `simple`, `porter`, `unicode61` e
`trigram`, compactação por níveis via `merger`, avaliação de consultas `MATCH`
com ranqueamento BM25, recuperação de espaço em DML por tombstones e auxiliares
`highlight`/`snippet`/`bm25_for_row`).

### Subsistemas de tempo de execução, manutenção e verificação do Loom {#loom-subsystems}

Subsistemas autônomos adicionais em Verum puro sob `core.database.sqlite.native` cobrem planejamento de consultas, visões, estatísticas, triggers, backup on-line, verificações de integridade, vacuum, despacho de hooks, simulação determinística e testes diferenciais:

| Subsistema | Módulos | Superfície |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Modelos de custo `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, combinadores de seletividade `PredicateKind`, ordenação de junções `greedy`/`dp_choose` e `ExplainBuilder` |
| **`views`** | `spec`, `store` | Metadados de `ViewDef` (escopo temporário/de esquema e aridade explícita de aliases de coluna) e registro por conexão em `ViewStore` (`add` com tratamento de `IF NOT EXISTS`, `lookup`, `names` e `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Tabelas de duplicatas de prefixo `sqlite_stat1` (`Stat1Row`, `Stat1Table`), histogramas cumulativos de amostras `sqlite_stat4` (`Stat4Histogram`), máquina de estados multitabela `AnalyzeEngine` e estimativa de seletividade `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (incluindo filtros de coluna `UPDATE OF`), busca e remoção em `TriggerStore`, validação `OLD`/`NEW` de `RowBinding`, ações de conflito `RAISE(...)` e proteções de profundidade de recursão |
| **`backup`** | `state`, `policy`, `progress` | Máquina de estados de fases `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) com reversão por releitura, implementações de `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`) e snapshots de ETA e `render` em linha única de `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Taxonomia `IntegrityError` de quinze variantes em cinco grupos `ErrorClass`, filtragem por `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), totalização em `IntegrityReport` e execução em fases de `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Matriz de permissões `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), redução LIFO da lista livre em `IncrementalSession`, remapeamento de ponteiros de página em `Relocator` e máquina de fases `Engine` para VACUUM completo |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), registro de handles por troca de slot em `HooksEngine` para seis tipos de hook e despacho tipado em `HookCallbacks` para todos os oito slots de hook |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | `DstSeed` reproduzível baseado em xoshiro256**, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (precedência de `FaultPowerLoss`), `DstGenerator`, `Oracle` de durabilidade/atomicidade, `DstHarness` e `bridge.drive` independente de armazenamento (modo de reprodução de execução enquanto a injeção de falhas no VFS em nível de pager permanece em andamento) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Definições de preparação/modo em `DifferentialCase`, snapshots de linhas e efeitos colaterais em `RunResult`, `compare` em quatro modos (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) e resumos de divergência em `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Formatação de `AuthAction` e predicados de DML/DDL/metadados/leitura, precedência de `AuthDecision` (`Deny > Ignore > Allow`) e `Authorizer` com hooks integrados `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Códigos SQLite de `BindError`, `TypedParam` de seis variantes (incluindo `TpZeroBlob`), deduplicação de slots em cinco formas de `ParamIndex` e imposição de bind/reset/clear em `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Renderização de literais SQL em `ExportValue` e ponte L6 `from_sql_value`, `dump_schema` ordenado por dependências, emissores de linhas `DfInsert`/`DfCsv`/`DfJsonl` e `RestoreEngine` ciente de aspas e comentários |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` conforme RFC 3986, mesclagem de parâmetros de consulta `UriOpenMode`/`CacheMode`/`UriParams` e análise de URIs `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Constantes SQLite de `TextEncoding`, detecção de BOM UTF-8/UTF-16LE/UTF-16BE e heurísticas de codificação por bytes nulos na ausência de BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | `DatetimeInstant` com precisão de milissegundos, conversões julianas de Fliegel–Van Flandern, análise/renderização ISO-8601, 14 modificadores de data do SQLite e formatação `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Florestas `QueryPlanTree`, tabelas de opcodes `VdbeExplainTable` e renderizadores `format_query_plan`/`format_vdbe` compatíveis com a CLI |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Sete limites `LimitDimension`, políticas `Permissive`/`SoftWarn`/`Strict`, `BreachJournal` e verificações de cota em `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Escape de literais SQL, expansão de placeholders `?` posicionais/numerados (`sqlite3_expanded_sql`) e normalização de consultas para cache de planos (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` e rastreamento por esquema em `TxnEngine` entre bancos de dados anexados |
| **`column`** | `spec`, `value`, `coerce`, `row` | Metadados `ColumnSpec`/`ColumnSpecList`, `ColumnValue` de cinco classes, coerções SQLite `to_int64`/`to_double`/`to_text`/`to_blob` e acessores de `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Seis variantes de `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), predicados de segurança contra falhas e concorrência e sequenciamento de etapas de `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Constantes de bloqueio por faixa de bytes de 1 GiB do SQLite (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), hierarquia `LockState` de cinco estados e derivação de legalidade/operações de `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Mapeamento de `SqliteLogLevel` (`notice`/`warning`/`error`), filtros de limiar `LogSink` e despacho em buffer circular limitado de `LogEngine` (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Scanner de completude de instruções SQL `sqlite3_complete_bytes` ciente de aspas, comentários e profundidade de `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), detector de ciclos `WaitForGraph` para DST, `DbConnectionPool` LIFO com carimbo ABA, `SnapshotTable` WAL e marcadores `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | `NodeStatTable` por nó do plano, `OpStatTable` por opcode, pilha de execução `ProfileSession` e renderizador de texto `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Gerador de `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) e `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Contadores de pico (high-water) `StatusCounter`/`CounterPair` e telemetria C-API do SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) com `read_and_reset` isolado |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Linhas de utilização de páginas da árvore B (`DbStatTable`), conjuntos de esquema `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` e `generate_series` em streaming (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | Geometria `BoundingBox` N-dimensional, MBBs de cobertura de nós folha/interiores `RNode`, `quadratic_split` de Guttman, inserção/busca/exclusão em `RTree` e modos `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Códigos `DistinctHint` de tabelas virtuais, iteradores `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction` e `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Taxonomias de opcodes `SQLITE_CONFIG_*` e `SQLITE_DBCONFIG_*`, coerções tipadas de `ConfigValue` e travas de fase pré-inicialização/execução/encerramento de `ConfigEngine` |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), códigos `BlobError`, rastreamento de limites/reabertura de `BlobHandle` e validação de leitura/escrita de `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Derivação padrão de símbolos `sqlite3_<stem>_init`, chaves independentes em nível C/SQL em `LoadExtPolicy`, `AutoExtensionRegistry` e `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | `RbuStage` de atualização em massa retomável (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), contadores monotônicos `BpProgress`, resultados e handles `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Opções `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), contadores `RecoveryStats`, resultados e handles `Recover` por URI/callback |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | Serialização em cópia dupla de 48 bytes de `WalIndexHeader`, tabelas página-para-quadro `HashGroup` de 8192 slots, rastreamento de marca mínima em 5 slots `ReaderMarks` e `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Mutadores de gramática SQL, bytes de formato de arquivo e quadros WAL (`Mutator`), `Corpus` com envelhecimento e `CrashBucket` com deduplicação por assinatura |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Tabela congelada de códigos wire/nomes de `OpcodeKind` da VDBE, layouts de slots `OperandShape`, `Effects` de pureza/DML/içamento (hoist) e mapeamento `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Códigos da C-API do SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) e `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Vetores de referência canônicos de formato wire para varints de 1–9 bytes, tipos seriais de registro, checksums rolantes de WAL e células folha/interiores de árvore B |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Unidades de quadro de janela SQL (`ROWS`/`RANGE`/`GROUPS`), limites, políticas `EXCLUDE`, validação `is_well_formed` e predicados de caminho rápido de partição inteira |
| **`errors`** | `code`, `message`, `engine` | Empacotamento de códigos primários e `ExtendedCode` de 32 bits (`ExtIoErrRead`/`Write`), deslocamentos de análise/errno do sistema em `SqlErrorMessage` e acessores `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | `ChangeCounter` por conexão (linhas diretas + auxiliares, `last_insert_rowid`), wrappers `sqlite3_changes*` de 32/64 bits e deltas `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, cronograma de backoff progressivo do SQLite (`sleep_ns_for_attempt`) e substituição de manipulador de slot único em `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) e semântica `SQLITE_BUSY` vs drenagem `close_v2` em `CloseEngine` |
| **`deserialize`** | `flags`, `image`, `engine` | `FlagSet` de `SQLITE_DESERIALIZE_*`, `DbImage` com paginação baseada em 1, `SerializeEngine` com preenchimento por zeros e validação/precedência RO em `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Limites suave/rígido de heap em `MemoryCounter`, wrappers de redefinição `sqlite3_memory_used`/`highwater` e rastreamento de cota de liberação `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Cálculo de fração livre em `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) e invocação de callback em `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Rastreamento de progresso por contagem de páginas em `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) e `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Tags de ponteiro conhecidas do SQLite (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` e `BindPointerEngine` baseado em 1 com filtragem por tag |
| **`changegroup`** | `group`, `ingest`, `outcome` | Rastreamento de tabelas/tamanhos sensível ao esquema em `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`) e `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Predicados de tabela de colunas em `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` e `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Gatilhos de limiar de páginas em `AutoCheckpoint` (padrão de 1000 páginas), cálculo de quadros restantes em `CheckpointProgress` e `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Slots de handles por argumento em `AuxRegistry`, variantes `FnResult` e `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Descritores UTF-8/UTF-16/preguiçosos em `CollationSpec`, `NeededHook`/`NeededOutcome` e verificações de codificação em `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` e verificações `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), metadados de coluna/recursão em `CteDefinition` e verificações de busca/duplicatas em `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), registros tipados `ExecRow`/`ExecColumn` e `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Códigos/capacidade de escrita em `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest` e cascata na cadeia VFS em `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Derivação de arquivos auxiliares (*sidecars*) em `FilenameHandle` (`-journal`, `-wal`, `-mj`), `UriParameters` ordenados e acessores `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Regras de preservação de vínculos em `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) e colapso do último erro persistente de step em `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Sentinelas NULL em `OpaqueHandle` e `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) com preservação de handles em caso de OOM por limite rígido |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), capacidade de tronco com cabeçalho de 8 bytes / slot de 4 bytes (`max_leaves_in_trunk`) e geometria de `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Controle de versão de vtable em `Fts5Api` (`iVersion >= 3` para tokenizadores v2) e tabelas `Fts5Registry` de tokenizadores e funções auxiliares com verificação de duplicatas |
| **`fts5_ranking_api`** | `params`, `score` | Validação de `Bm25Params` (`k1=1.2`, `b=0.75`) e pontuação BM25 via `idf_rank`, `term_score`, `accumulate` e `sqlite_polarity` invertida |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Portas de preservação/reordenação em `JoinKind`, construtores ON/NATURAL em `JoinAliasPair` e `JoinStrategy` (`JsLeftThenRightFillup` para FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` por padrão vs `STORED` consumindo disco) e elegibilidade de restrições em `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Armazenamento de cabeçalho/linhas em `ResultMatrix` (células achatadas `(nRow + 1) * nColumn`) e validação de aridade de `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Classificação de `ExprRefKind` e `HavingClauseVerdict` (`classify`) rejeitando colunas nuas e cláusulas HAVING não agregadas sem GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Sondas `HotJournalSignal` e decisões de reprodução (*replay*) de cinco estados em `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) |
| **`identifier_quote_api`** | `style`, `classify` | Regras de escape de `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), `classify` de delimitadores e gramática de identificadores `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Resolução ASC/DESC de `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`), `compare_null_vs_val` e construtores de ordenação/colação em `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), cobertura/formatação em `IndexDescriptor` e ranqueamento do planejador em `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) e inicialização idempotente de subsistemas em `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Padrões de `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) e sondas exatas de estouro `Int64` para `add`/`sub`/`mul`/`div`/`neg` (incluindo `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Oito variantes de níveis de severidade estrutural/lógica em `FindingKind` e acúmulo de linhas de `PRAGMA integrity_check` em `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Máquina de estados `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` e `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | `Deadline` monotônico em nanossegundos (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) e driver de ticks de disparo único `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Conjuntos de capacidades v1/v2/v3 de `sqlite3_io_methods` (`supports_wal`, `supports_mmap`) e validação de consistência em `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), guarda terminal `StmtCursor` e drivers `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | Número mágico de 28 bytes do cabeçalho de rollback-journal (`0xD9D505F920A163D7`), validação de setor/página em potência de dois e sentinela de comprimento desconhecido `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Cinco classes de pureza/saída `JsonFnKind` e registro SQLite JSON1 `FnEntry` de 16 funções com verificações de aridade fixa/variádica |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` vs `json_tree` recursivo), predicados de contêiner/escalar `JsonTypeName` e metadados `WalkRow` de 8 colunas |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) e boa formação de `JsonPath`, detecção de curingas e portas de caminho concreto |
| **`json_subtype`** | `tag`, `dispatch` | Tag de subtipo `'J'` (`0x4A`), nibbles de 4 bits `JsonbKind` (`0x0..0xF`) e regras de propagação/remoção de subtipo em `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | Taxonomia de nibbles de 13 variantes `JsonbElementType` e codec de `Header` JSONB embutido de 1 byte / estendido de 1-2-4-8 bytes com verificações de carga útil vazia |
| **`keyword_api`** | `table`, `engine` | Tabela estável de palavras-chave SQLite em maiúsculas (`keywords`, `keyword_count`) e `sqlite3_keyword_check` insensível a maiúsculas/minúsculas com limite de comprimento |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), usabilidade por posição gramatical e busca `find` insensível a maiúsculas/minúsculas |
| **`limits_api`** | `category`, `budget` | Todas as 12 categorias `SQLITE_LIMIT_*`, tetos `default_hard_max` e semântica de consulta/redução/limitação por conexão em `LimitBudget.sqlite3_limit` |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (padrão de 120 KB, modo de dois tamanhos, verificações de encaixe de slots) e rastreamento de taxa de acertos, esgotamento e pico em `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Agendas determinísticas de teste ENOMEM (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) e contador de falhas `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Índices `MetaSlot` do cabeçalho de banco de dados (`0..7`, `15`), verificações de formato de esquema `WITHOUT ROWID` e predicados de `SchemaRow` / autoíndice em `sqlite_schema` |
| **`math_fn_package`** | `kind`, `registry` | Sete grupos de funções matemáticas SQLite (`MathKind`) e registro `MathEntry` de 30 entradas com consulta de aridade variádica para `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Verificações de viabilidade de `sqlite3_mem_methods` (`is_viable`/`missing_methods`), contabilização em `MemMethodStats` e `default_roundup` de 8 bytes |
| **`memdb_vfs_api`** | `policy`, `uri` | Limites de tamanho máximo/imutabilidade de `MemdbPolicy` (`fits`, `set_max_bytes`) e análise de modo de cache de URI `:memory:` / `file:/memdb` em `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Limitação ao teto `SQLITE_MAX_MMAP_SIZE` em `MmapPolicy` e geometria de contenção e sobreposição de deslocamento/intervalo em `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Onze códigos SQLite `MutexClass`, regras de propriedade rápida vs recursiva em `MutexState` e `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) e verificações de depuração `sqlite3_mutex_held` / `sqlite3_mutex_notheld` em `MutexAssertEngine` vs operações nulas em release |
| **`next_stmt`** | `stmt_list`, `engine` | Registro `StmtList` de instruções ativas ordenado por inserção e travessia de instruções de conexão `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Sete variantes de barreira de reordenação `Reason` (`CROSS JOIN`, junções externas, CTEs materializadas) e operações de reticulado de bitmap `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Validação de `OpenV2Flags` `SQLITE_OPEN_*`, resolução de `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) e resultados `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) e rastreamento idempotente de chamadas `sqlite3_os_init` / `sqlite3_os_end` em `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Geometria de cabeçalho de página de overflow de 4 bytes (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) e contagens de páginas de `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | Alinhamento `round_up` de 8 bytes de `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) e predicados de alocação/slot extra de `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Sete invariantes de bloqueio/leitura/escrita de `PagerState` e transições `step` de `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Metadados de predicado/aridade de `PartialIndexSpec` e classificação trivalorada de `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Flags de fixação/suja/despejável de `PageSlot`, despejo/truncamento LRU de `PCache` e fachada `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | `DirtyState` de quatro estados (`clean`/`dirty`/`writing`/`pinned`) e `touch`, `first_evictable` e contagem de descargas da `DirtyList` MRU/LRU |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), viabilidade de `PcacheMethodSet` de `sqlite3_pcache_methods2` e `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Cinco classes de mutabilidade `PragmaCategory` e tabela canônica de PRAGMAs do SQLite (`all_pragmas`, `find` insensível a maiúsculas/minúsculas) |
| **`prefix_like_opt`** | `pattern`, `range` | Extração de prefixo literal `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) e limites de planejador semiabertos `[lo, hi)` em `PrefixRange` |
| **`prepare`** | `flags`, `request`, `result` | Flags v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), requisições `PrepareApiVersion` e auxiliares de status `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), rastreamento de rowid/colunas em `PreupdateContext` e guardas de acesso em `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Especificadores de conversão `printf` do SQLite (`%q`/`%Q`/`%w`/`%z`), formatação limitada em `PrintfBuilder` e contadores em `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Inicialização de `PrngSeed`, gerador determinístico de fluxo de chave `Arc4State` e extrações de bytes/int64 em `PrngEngine` com `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Intervalos de N opcodes em `ProgressHandler`, decisões de interrupção em `ProgressTick` e contabilização de callbacks de opcodes da VM em `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Tipos de subconsulta/visão em `PushdownTarget` e regras do planejador em `PushdownEligibility` bloqueando `LIMIT`, funções de janela ou `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Catálogo `FlatteningRule` de 21 regras e pré-condições de `FlattenContext` controlando o achatamento de subconsultas na consulta externa |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) e decisões de içamento de invariantes de laço em `HoistPlan` |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (verificações de operação nula `zero`/`negative`/`positive`) e contabilização de ressemeadura/preenchimento `drive` em `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Configuração de carga útil de changegroup em `PriorRebase`, ciclo de vida de configuração/registro/liberação de `Rebaser` e códigos de status em `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Propriedades de `TraversalMode` BFS/DFS e contabilização de enfileiramento/desenfileiramento/inspeção/pico em `WorkQueue` para CTEs recursivas |
| **`release_memory_global`** | `request`, `engine` | Verificações de orçamento de bytes em `ReleaseRequest` e contabilização de pool recuperável `sqlite3_release_memory` em `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), tipos escalar/blob/zeroblob em `ResultPayload` e slots de subtipo/sobrescrita em `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Projeções `*`/coluna/rowid/expressão em `ReturningSpec`, células de `ReturningRow` e emissão de linhas com verificação de aridade em `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Correspondência de aridade escalar/tupla em `RowShape`, operações de ordenação/seguras para nulos em `CmpOp` e lógica trivalorada `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Capacidades de `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) e políticas de alocação monotônica/revarredura `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Predicados de poda `RtreeVerdict` (`outside`/`partial`/`inside`) e callbacks de `GeomRegistry` deduplicados por `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | Geometria de boa formação/interseção/extensão de `RtreeBBox` N-dimensional e limiares de página de ramificação/sublotação/superlotação de nós R-tree |
| **`savepoint_ops_api`** | `op`, `stack` | Predicados `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) e semântica de desenrolamento aninhado em `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Taxonomia de campos `SQLITE_SCANSTAT_*`, correspondência de formato `FetchRequest`/`ScanValue` e redefinições de contadores em `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Regras de bloqueio/transição de sete fases em `Phase` (`init`..`done`/`failed`) e rastreamento de progresso de linhas/índices em `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), IDs de aplicação conhecidos e `VersionEngine` somente leitura/gravável |
| **`session_api`** | `handle`, `op`, `outcome` | Anexação de tabelas em `SessionHandle`, 12 produtores/mutadores `SessionOp` e auxiliares normalizados de status em `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), elegibilidade rowid/virtual e regras de registro em `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Nomenclatura de tabelas shadow FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) e R-tree (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Encerramento `init_order`/`shutdown_order` de cinco subsistemas, rastreamento de `ShutdownPhase` e microetapas em `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Conversão no-op/nanossegundos em `SleepRequest` e contabilização de limitação mínima de `sqlite3_sleep` em `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | Ordenação/liberação de `SnapshotHandle` por marca d'água WAL, 6 predicados `SnapshotOp` e códigos `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Comparação de geração/cookie WAL em `SnapshotIsolationHandle` e regras de `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Rastreamento de marca d'água máxima em `SoftHeapLimit`, eventos `PressureCallback` e admissão de recuperação/limite rígido em `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | `SorterState` de quatro estados, descritores de spill `PmaRun` e controlador de spill automático/mesclagem/drenagem `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Lógica de limiar `CompressionDecision` (`too-small`/`store`/`compress`) e auxiliares de arquivo/diretório/taxa em `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Regras de `CallbackSlot` simples vs. janela (`xStep`/`xFinal`/`xValue`/`xInverse`) e contabilização de janela ativa em `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `StmtCounters` de `SQLITE_STMTSTATUS_*`, flags `busy`/`readonly`/`explain` e SQL original/expandido/normalizado em `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | Taxonomia `StmtParamForm` de `?`/`?NNN`/`:name`/`@name`/`$name` e alocação/resolução de slots indexados em 1 em `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | `sqlite3_stricmp` iterativo, `sqlite3_strnicmp` limitado, `sqlite3_strglob` sensível a maiúsculas/minúsculas e `sqlite3_strlike` com escape |
| **`subjournal_api`** | `mark`, `record` | Pontos de rollback/truncamento de savepoint em `SubjMark` e comprimento em disco (`4 + page_size`) e deslocamentos de bytes em `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Metadados de `SubProgram` de gatilhos/CTEs, limites de profundidade/ciclo de `RecursionGuard` e invalidação de tabelas em `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Consistência de `ColumnInfo` e regras `affinity_hint` do SQLite e invólucros de consulta `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Guarda de congelamento pré-inicialização `PathSlot` e `TempPathEngine` de slot duplo (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Predicados de segurança em produção do `TestCtrlOp` de 29 variantes (`SQLITE_TESTCTRL_*`) e rastreamento de chamadas em `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | `CoverageReport` por estrato, modos de comparação `DiffResult`, `StepClock`/`DstLedger`, fuzzers `PropertyMutator` e vetores de bytes |
| **`threadsafe`** | `mode`, `engine` | Codecs de `TsMode` (`single-thread`/`multi-thread`/`serialized`) e política somente de rebaixamento de `ThreadsafeEngine` |
| **`token_kind_api`** | `kind`, `properties` | Taxonomia SQL `TokenClass` de 13 classes (`meaningful`/`literal`/`comment`) e auxiliares de intervalo de bytes em `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), flags de modo de `xTokenize` e `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Construtores de `SqliteTraceEvent`/`TraceMask`, registros tipados `TracePayload` e `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | `LegacyHookKind` para os obsoletos `sqlite3_trace`/`sqlite3_profile` e despacho de slots em `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` de `SQLITE_TRACE_*`, verificações de nulidade em `CallbackSpec` e contabilização de entregues/descartados em `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` (`BEFORE`/`AFTER`/`INSTEAD OF`), visibilidade `OLD`/`NEW` em `TriggerEvent` e construtores de `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Regras de recuperação de sete fases em `TpcPhase` e desvinculação de commit/sub-journal/master-journal multi-BD em `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` (`DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`), `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) e códigos de `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Regras de `PRIMARY KEY`/`UNIQUE`, cinco ações referenciais `UniqueFkAction` e `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Propriedades de `LockStyle` (`POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`) e resolvedor de estilo de bloqueio `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Registro/cancelamento em `RegistrationRequest` e rejeição de deadlock com detecção de ciclos em `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` de `UPDATE ... FROM` (`table`/`subquery`/`cte`/`vtab`) e boa formação contra autojunção em `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), predicados parciais de `ConflictTarget` e construtores de `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Troca de pares em `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` e auxiliares de comprimento em unidades de código UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Regras de bloqueio/concorrência de `VacuumMode` (`in_place`/`into`) e validação de BDs anexados/alvo em `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), flags de `SqliteApiValue` (`frombind`/`nochange`/`subtype`) e acessores `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Rastreamento de tempo de vida em `DupHandle` e verificações contra liberação dupla de `sqlite3_value_dup`/`sqlite3_value_free` em `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Códigos de tipo SQL em `MemKind`, bitmaps de posse `MEM_*` mutuamente exclusivos e guardas de reinicialização/consistência em `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Invariantes estruturais puros para ordenação/preenchimento de B-tree, layout de cabeçalho SQLite, semântica de junção/agregação, reticulados de tags VDBE e recuperação WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Formatação numérica/textual de `LibVersion`, `OptionRegistry` insensível a maiúsculas/minúsculas e fachadas `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Correspondência de busca em `VfsEntry` e `register`/`find`/`unregister` com promoção de VFS padrão em `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), regiões de 32 KiB e validação de bloqueios `SQLITE_SHM_*` de 8 slots |
| **`view_variants_api`** | `scope`, `spec` | Regras de persistência de `ViewScope` (`main`/`temp`/`attached`) e especificações de apelidos de coluna/IF NOT EXISTS em `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) e elegibilidade de `SELECT *`/PK em `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Consulta por restrição em `CollationTable` e acessores `sqlite3_vtab_collation` / fallback `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` a partir de `bHandle`) e estado de despacho `sqlite3_vtab_in` em `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Viabilidade de slots obrigatórios em `VtabModuleMethodSet`, detecção epônima e verificações de consistência de `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Papéis de slot duplo em `WalSlot` (`wal-0`/`wal-1`) e rotação de escritor único e checkpointing em `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Tamanhos de cabeçalho WAL 32B/24B, números mágicos LE/BE, tamanhos de página potência de dois, verificações de quadro de commit e correspondência de salt |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` e `CheckpointPlan` passo a passo |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Sargabilidade de `TermOp`, regras de escopo/igualdade de junção por conjunto de bits de cursor em `WhereTerm` e estatísticas de termos em `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Aritmética `logest` de ponto fixo (`from_int`/`mul`/`div`/`add`) e seleção de custo/cardinalidade/dominância em `WhereLoop` |
| **`win32_vfs_paths`** | `kind`, `prefix` | `PathKind` do Win32 (`drive_absolute`/`unc`/`device`/...) e decisões de prefixo `\\?\` / `\\?\UNC\` para `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Comparação de chaves de partição em `BoundaryVerdict` (`first`/`continue`/`boundary`) e rastreamento de linhas/partições em `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) e verificações de boa formação de restrições/pushdown em `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), regras STRICT, prioridade de coerção e `classify` insensível a maiúsculas/minúsculas |
| **`alter_table_api`** | `restriction` | Taxonomia `Rejection` de `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) para restrições de PK/UNIQUE/NOT NULL/FK/visão |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, verificações dos nomes reservados `main`/`temp`, limites de esquema e busca insensível a maiúsculas/minúsculas em `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Conversão de ida e volta de códigos de `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) e ciclo de vida de slots e rejeição de prepare em `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Limites 32-bit v1 / 64-bit v2 em `BindBlobSpec` e códigos de status `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) e `bound_size` em `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` e buscas de contagem/nome/índice indexadas em 1 em `ParamTable` |
| **`bind_text_v2`** | `spec`, `engine` | Validação de contagem par de bytes UTF-8/UTF-16 em `BindTextSpec` e vinculação de slots e rejeições de `sqlite3_bind_text` em `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Validação de intervalo v1/v2 em `ZeroBlobSpec`, limitação de valores v1 negativos para blob vazio e `ZeroBlobBindEngine` limitado por `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Limiares de `NodeKind` de 512 bytes/4096 bits (`leaf`/`hash`/`internal`), densidade em `Bitvec` e promoção a partir de 126 elementos |
| **`bitvec_test_api`** | `bitvec`, `harness` | `PagerBitmap` arredondado a bytes (`get`/`set`/`clear`/`reset`) e estrutura de testes `TestOp` de duplicatas/falhas/população |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Predicados `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) e verificações de overflow e invariantes estruturais em `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Flags `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` e `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Códigos wire de `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) e `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Consumo de intervalo inclusivo indexado em 1 em `FrameRange` e transições de estado, backlog e razão de progresso em `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) e passagens de verificação de bytes reservados e `SQLITE_FCNTL_CKSM_FILE` em `CksmEngine` |
| **`client_data`** | `registry` | Slots de handles nomeados por conexão em `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` e `close` |
| **`collation_policy_api`** | `policy`, `compare` | Regras `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) e `compare` em nível de bytes com dobramento de maiúsculas/minúsculas ASCII e remoção de espaços à direita |
| **`column_origin`** | `info`, `engine` | Verificações de expressões derivadas em `ColumnOriginInfo` e acessores `sqlite3_column_{database,table,origin,decltype}` em `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Contagens de bytes e unidades de código LE/BE em `U16ColumnView` e acessores `sqlite3_column_text16`/`sqlite3_column_bytes16` em `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Máquina de estados `CommitPhase` e commit em duas fases (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), rollback e reset em `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) e busca de flags `SQLITE_*` insensível a maiúsculas/minúsculas |
| **`create_table_default_cols`** | `implicit`, `infer` | Regras implícitas de aliases `rowid`/`_rowid_`/`oid`, inferência de colunas em `CREATE TABLE ... AS SELECT` e desambiguação `_N` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Verificações de qualificação/esquema reservado em `CrossDbTableRef` e resolução `main → temp → attached` em `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, cabeçalho/delimitador/aspas) e inferência `infer_schema` de `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | Flags de máscara de bits `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) e códigos `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Verificações de nulo/ponteiro em `FileObjectHandle` e busca `sqlite3_database_file_object` por esquema em `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Metadados de esquemas `main`/`temp`/anexados em `DbHandle` e acessores `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Alocação/drenagem de slabs fixos em `Lookaside` e recuperação de lookaside+cache de páginas `sqlite3_db_release_memory` em `DbReleaseEngine` |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Verificações de página 1/NULL em `DbPageRow` e vereditos de escrita somente leitura, página 1 com writable-schema e transação ativa em `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Verificações de formato `CREATE` em `DeclarationText` e cache de aceitação/rejeição `sqlite3_declare_vtab` em `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Comprimentos de `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) e regras de literal vs expressão em `ADD COLUMN` em `DefaultForm` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Momento de instrução vs commit em `FkMode` (`IMMEDIATE`/adiável) e segurança de commit de violações pendentes/resolvidas em `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Conversão de ida e volta de `BindDestructorKind` (`SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom`) e contagens de invocação em `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) e `resolve` para fallback de identificador vs string legada (rejeitando `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Deduplicação em `KeepList`, `recommended_safe_keep` e particionamento manter/descartar de `build_plan` em `DropPlan` |
| **`eqp_node_emitter`** | `node`, `render` | Profundidade segura contra ciclos e consultas de filhos em `EqpNode`/`EqpTree`, além de `render_line`/`render_all` indentados com `\|--` |
| **`exec_row_callback`** | `row`, `verdict` | Verificações de aridade/boa formação em `ExecCallbackRow` e mapeamento de retornos diferentes de zero para `SQLITE_ABORT` (`4`) em `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | Construtores de oito colunas em `ExplainOpcodeRow` (`p1`–`p5`, comentário opcional) e `format_row` de shell separado por pipe |
| **`expr_const_folding`** | `level`, `classify` | Reticulado de ínfimo (meet lattice) de quatro níveis `ConstLevel` (`variable`..`compile_const`), limitação por função determinística e içamento de laço de linhas |
| **`expr_decorrelation`** | `position`, `eligibility` | Formatos semi-join/anti-semi-join/escalar em `SubqueryPosition` e elegibilidade de `classify` em `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Marcação de `ExprKey` (`column`/`expression`) e classificação de índices simples, mistos e puramente de expressão em `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Taxonomia de 32 operadores em `ExprOp`, 11 níveis de precedência do SQLite (`1..11`) e associatividade `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Alternância em `ExtendedCodeState` e mascaramento primário de 8 bits vs repasse de código completo em `sqlite3_extended_result_codes`/`project_code` |

#### Catálogos de flags VFS e catálogos de arquivo único `a..c` {#vfs-flags-and-a-c-catalogues}

| Grupo | Catálogos cobertos | Superfície |
| --- | --- | --- |
| **Flags VFS de L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, classes de tamanho de escrita atômica `SQLITE_IOCAP_*`, transições §7.4 de `SQLITE_LOCK_*`, 8 slots `SQLITE_SHM_*` / arredondamento de 32 KiB e máscaras de bits `SQLITE_SYNC_*` |
| **Agregações, vinculação e filtros de Bloom** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Slots de `sqlite3_aggregate_context`, hooks `xStep`/`xFinal`/`xValue`/`xInverse`, `AUTOINCREMENT` monotônico, validação de handle de backup, APIs de contagem/índice/nome/destrutor de ponteiro/limpeza de parâmetros e heurísticas de FPR de Bloom |
| **Balanceamento de árvore B, operações de busca e backoff de busy** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 invariantes de árvore B, seleção de estratégia `balance_quick`/`deeper`/`nonroot`, inversões de busca `EQ`/`GE`/`LE`/`GT`/`LT`, agenda de retentativa busy de 12 etapas e filtros da vtab `carray()` |
| **Portas e dimensionamento de PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` BE no deslocamento 68, regra de banco vazio em `auto_vacuum`, porta de planejador `automatic_index`, `cache_size` de `-2000` KiB / páginas, conversão de maiúsculas/minúsculas ASCII em `LIKE`, `SQLITE_CORRUPT` em `cell_size_check` e disponibilidade de `compile_options` |
| **Expressões SQL, colunas e conflitos** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | `BETWEEN`/`CHECK` (`275`) trivalorado, formatos de `CASE`, `char`/`unicode`/`hex`/`unhex`, coerções de contagem/decltype/origem/tipo de coluna, `UNION`/`INTERSECT`/`EXCEPT`, salto de NULL em `concat_ws` e ações `ON CONFLICT` |

#### Catálogos de arquivo único `d..j` {#d-j-single-file-catalogues}

| Grupo | Catálogos cobertos | Superfície |
| --- | --- | --- |
| **Introspecção de conexão, erros e liberação de memória** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Fases de `sqlite3_data_count`, `cacheflush` de páginas sujas, nomes de arquivo de esquema e motivos de somente leitura, liberação de memória por conexão, guardas de escrita de `dbpage`, 13 códigos `SQLITE_DBSTATUS_*`, deslocamentos em bytes de erros e tabelas `errstr`, e tempos de vida de `sql`/`expanded_sql`/`normalized_sql` |
| **Portas de PRAGMA, modos de journal e vacuum incremental** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Detecção de alterações de `data_version`, controle de commit de `foreign_keys` / `defer_foreign_keys`, fragmentação e recomendações de vacuum de `freelist_count`, guardas de passo de `incremental_vacuum(N)`, seis perfis de `journal_mode`, planejamento de transição sob bloqueio exclusivo e truncamento de `journal_size_limit` |
| **DDL/DML, chaves estrangeiras, views e verbos de conflito** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Analisador de tipo declarado `(N, M)` com saturação >19 dígitos, conjuntos de preservação de `sqlite3_drop_modules`, verificações de `DROP VIEW [IF EXISTS]`, ordenação de escrita de triggers/FK em 7 fases, linhas de `PRAGMA foreign_key_check` e verbos de conflito `INSERT OR` (`1..5`) |
| **Expressões, dicas do planejador, literais e hashing de identificadores** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Unidades e modificadores de data/hora, afinidade de expressão §4.2 e precedência de `COLLATE`, estratégias de materialização de subconsultas `IN`, classificação de literais REAL vs INTEGER, `HashTable` insensível a maiúsculas/minúsculas, dicas `INDEXED BY`/`NOT INDEXED` e máscaras de bits de dicas de varredura |
| **Funções SQL, agregações JSON, FTS5 e tabelas virtuais** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Especificadores `%q`/`%Q` de `printf`/`format`, 13 callbacks auxiliares FTS5 e renderização de ocorrências de `offsets()`, padrões/direções de `generate_series`, reduções de intervalo por prefixo de `LIKE`/`GLOB`, `iif()` trivalorado e acumuladores `json_group_array`/`json_group_object` de subtipo `'J'` |

#### Catálogos de arquivo único `j..r` {#j-r-single-file-catalogues}

| Grupo | Catálogos cobertos | Superfície |
| --- | --- | --- |
| **JSON1, palavras-chave, operadores SQL e auxiliares NULL/numéricos** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Regras de JSON merge-patch RFC 7396, percorredor de 8 colunas `json_each`/`json_tree`, 147 palavras-chave do SQLite, validação de `LIKE ESCAPE`, guardas de overflow em `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, coerções de afinidade NUMERIC e análise de literais decimais/`0x`/`0b`/científicos |
| **Colações, ordenação, comprimentos em bytes e funções integradas de PRNG** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Dobramento ASCII `NOCASE` e divisão de política ICU, larguras seriais de `octet_length()` (incluindo `Int64.MIN`), `NULLS FIRST`/`LAST` em `ORDER BY` e limites de índice de coluna, fluxo de semeadura automática/ressemeadura de `sqlite3_randomness` e limitação de `random()`/`randomblob(n)` |
| **Portas de PRAGMA, alternadores e políticas de durabilidade** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Reescritas de renomeação de `legacy_alter_table`, formato de esquema `1..4`, `locking_mode` WAL-sem-SHM e trocas tardias, `analysis_limit`, alternâncias adiadas de `foreign_keys`, máscaras de bits de `optimize`, portas `SQLITE_READONLY` (`8`) de `query_only`, `synchronous` `OFF`..`EXTRA` e regras WAL de `read_uncommitted` |
| **Memória, cache de páginas, mmap, ritmo de backup e write-back** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Pools lookaside divididos pequeno/grande, arredondamento por página e tetos de `mmap_size`, ritmo/ETA de `sqlite3_backup_step`, dimensionamento de `cache_size` em `-2000` KiB, verificações de potência de dois de `page_count` (`512..65536`) e orçamentos de write-back assíncrono em balde de tokens |
| **Flags de open/prepare, mutexes, ticks de progresso e modos somente leitura** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 classes `SQLITE_MUTEX_*`, 11 flags `SQLITE_OPEN_*` e verificações de conflito, percorredor de cauda de comentários/espaços em branco em SQL multi-instrução, flags de fixação `SQLITE_PREPARE_*`, ticks de `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 códigos estendidos `SQLITE_READONLY_*` e resolução de fallback de `-shm` somente leitura |

#### Catálogos de arquivo único `r..z` {#r-z-single-file-catalogues}

| Grupo | Catálogos cobertos | Superfície |
| --- | --- | --- |
| **Triggers, PRAGMAs, durabilidade e configurações de temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Portas de profundidade de triggers recursivos e `SQLITE_TOOBIG` (`18`), invalidação de cookie de esquema `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), riscos de `synchronous` em WAL/rollback, resolução de `temp_store`, migrações de `user_version` no deslocamento 60, planos de truncamento de `VACUUM` e `wal_autocheckpoint` de 1000 quadros |
| **Ciclo de vida de instruções, scanstatus, telemetria e estado de transação** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 opcodes `SQLITE_SCANSTAT_*` e 9 `SQLITE_STMTSTATUS_*`, sondas `stmt_busy`/`expired`/`isexplain`/`readonly`, classes de errno POSIX/Windows, contadores de alterações de 64 bits com saturação em 32 bits, máscaras `SQLITE_TRACE_*`, promoções de `txn_state` multiesquema e escopos de `update_hook` |
| **Planejador, estatísticas, subconsultas, ordenadores e subprogramas VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Imagens pré/pós de `RETURNING`, varreduras reversas `ASC`/`DESC`, passagens de spill e mesclagem de ordenador K-way, linhas e blobs de `sqlite_stat1`/`sqlite_stat4`, equilíbrio de yield/resume de corrotinas, estratégias de achatamento/materialização/corrotina, bloqueadores de truncamento em `DELETE`, achatamento de `UNION ALL` e pilhas de subprogramas VDBE |
| **Valores, codificação, construtores, funções SQL e parâmetros URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Hook `regexp(pat, subj)`, subtipos `'J'`/`'B'` e `SUBTYPE_NOCHANGE`, tipos seriais de registro `0..13+`, construtor `sqlite3_str` UTF-8/`TOOBIG`, `string_agg`, análise estrita de `Int64` e de parâmetros URI, `unixepoch()`, validação UTF-8 RFC 3629, tags de auditoria `frombind` e correspondência tipada de `value_pointer` |
| **Configuração C-API, autorização, snapshots, relógio/PRNG de VFS e zeroblobs** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 códigos de ação do autorizador, wrappers obsoletos de cache compartilhado e soft-heap, comparações de salt de snapshots WAL, 20 alternadores `SQLITE_DBCONFIG_*` (`1000..1019`), formatação de versão `3045002`, `xCurrentTimeInt64`/`xRandomness`/`xSleep` do VFS e regiões de materialização de `zeroblob` |
| **Protocolos de tabela virtual, opcodes de controle de arquivo e barreiras SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 operações `SQLITE_INDEX_CONSTRAINT_*`, modos `DISTINCT` `0..3`, `vtab_in_first`/`_next` em streaming, decisões de salto de `vtab_nochange`, sobrecargas de `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, classificação de `xUpdate`, 40 opcodes `SQLITE_FCNTL_*` e barreiras `xShmBarrier` com `MoSeqCst` |

## Observabilidade {#observability}

`core.database.sqlite.native.observability` fornece primitivas de telemetria autônomas em quatro módulos: `metric` (`MetricObsCounter`, `MetricObsGauge` e `MetricObsHistogram` com buckets de latência, contagens cumulativas e estimativas de quantis), `registry` (`MetricRegistry` e `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` e `SqliteOtlpExporter` via `otlp_export`) e `span` (`TraceCtx`, `TracingSpan` e `BufferingSink`). A emissão automática de spans `core.tracing` e de contadores `core.metrics` nas camadas L0–L7 ainda não está conectada aos caminhos de execução do motor.

## Inventário de catálogos {#catalogue-inventory}

Além das oito camadas de execução, o loom inclui um amplo conjunto de
módulos de *catálogo* — definições puras de dados e predicados da área de
superfície do SQLite. Cada catálogo codifica um recurso bem conhecido (um pragma,
um ponto de entrada da C-API, uma função SQL integrada ou uma família de opcodes)
como tipos soma tipados, classificadores e auxiliares puros, para que as camadas
de planejador, VDBE e API possam citá-los diretamente e as suítes de conformidade
possam fixar códigos e valores padrão concretos.

Os catálogos são organizados por tópico:

| Tópico | Módulos representativos |
|--------|-------------------------|
| **Superfície C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMAs** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Operadores SQL e funções integradas** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Interfaces de tabelas virtuais** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Primitivas de planejador e VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Internos de Pager, WAL e árvore B** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Sessão, changeset e RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Extensões JSON1, FTS5 e R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Codificação, valores e ordenações** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Superfície DDL e DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnóstico e introspecção** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Catálogos adicionais de API e runtime** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

O construtor de strings do SQLite contabiliza bytes. Se uma anexação exceder seu
limite, o construtor mantém o conteúdo anterior e reporta `SQLITE_TOOBIG`.
Anexações posteriores preservam esse erro até `reset`. Isso se aplica tanto a
anexações de texto quanto a bytes únicos repetidos.

Use `finish_bytes` para assumir a posse da lista de bytes, incluindo NULs
embutidos ou UTF-8 inválido. Use `finish` para ler um resultado de texto. Ele
valida os bytes acumulados e retorna `FErr(SQLITE_MISMATCH)` para UTF-8
inválido.

## Inventário de arquivos camada por camada {#layer-by-layer-file-inventory}

| Camada | Destaques |
|--------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Convenções de nomenclatura {#naming-conventions}

Os autores de catálogos seguem uma disciplina de nomenclatura pequena, porém
rígida, que mantém o grafo de importações limpo e evita o sombreamento acidental
de tipos da biblioteca padrão:

1. **Nomes reservados — nunca reutilize como um tipo de catálogo.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, além dos construtores de
   variantes `Ok`, `Err`, `Some`, `None`. Um `public type Result is
   | RNull | RText` dentro de um catálogo sombreia silenciosamente
   `core.Result<T, E>` para qualquer irmão que importe ambos, e a mensagem de
   erro resultante é "Unknown variant constructor 'Ok'. Available variants:
   [RNull, RText]" — fácil de passar despercebida. Use um nome prefixado pelo
   projeto, como `JournalSizeResult`, `OctetLengthResult`, `CacheflushResult`.
2. **Nomes de módulos — singular, snake_case, ≤ 24 caracteres.** Prefira
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) quando o módulo espelhar uma superfície da
   C-API, ou `<feature>_<piece>` (`json_group_array_fn`, `wal_frame_layout`)
   quando espelhar um recurso.
3. **Variantes — prefixadas pelo domínio.** Um enum `Mode` que possa coexistir
   com outro `Mode` de um módulo irmão recebe variantes prefixadas:
   `LmNormal` / `LmExclusive` para `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` para `journal_mode_pragma_api.JournalMode`.
4. **Nome de submódulo `mod_`** quando o nome natural (`mod`, `module`,
   `iter`, `next`) colide com uma palavra-chave do Verum ou protocolo da
   biblioteca padrão — veja `concat_ws_fn.fn_`, `format_fn.spec_`.

Uma barreira de verificação percorre a árvore de catálogos em cada execução de
CI e falha quando qualquer nome reservado é redefinido.

## Build e cobertura {#build-coverage}

| Superfície | Cobertura |
|------------|-----------|
| Catálogos / superfície tipada | Módulos de catálogo tipados em todas as 8 camadas do motor cobertos por verificações `@test: typecheck-pass` |
| Testes de conformidade em tempo de execução | Verificações de fumaça em tempo de execução cobrindo `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` e `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Corpus diferencial vs C-SQLite | Fixtures SQL entre implementações (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) comparadas contra o C-SQLite de referência |
| Benchmarks de desempenho | Suíte de benchmark de macro consultas de banco de dados |
| Verificação | `@verify` descarrega invariantes de balanceamento da árvore B e de cabeçalho WAL |

## Higiene de build {#build-hygiene}

Duas barreiras de CI impõem os invariantes mais críticos:

1. **Higiene de nomenclatura.** Uma barreira de CI percorre
   `core/database/sqlite/native/` e falha quando qualquer catálogo define
   `public type X is …` para qualquer nome em
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` — todos esses vivem na biblioteca padrão e provocam
   sombreamento silencioso quando redefinidos.

2. **Determinismo de codegen VBC.** Uma barreira de CI gera dois processos
   filhos `vtest` em uma fixture fixa e verifica assinaturas (código de saída,
   stderr) idênticas byte a byte. O design com dois processos é deliberado —
   cada filho recebe uma nova semente de tabela hash, de modo que qualquer
   iteração não ordenada recém-introduzida no pipeline de codegen aciona o
   teste.

## Limitações conhecidas {#known-limitations}

* **Ida e volta multipágina do pager** — `memdb_pager_roundtrip.vr` é declarado
  como `@test: typecheck-pass` em vez de `run-*`: a ida e volta multipágina não
  termina no controle registrado. A verificação de tipos levou menos de um
  segundo, mas a execução não produziu saída em três minutos, incluindo o
  primeiro `print` em `main`. A causa permanece não identificada; isso não
  estabelece um gargalo do pager ou de crescimento de coleções.

  Um controle separado de `List<Byte>.push` com 512.000 elementos concluiu em
  poucos segundos (um dígito). Reproduza a comparação com:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Esses são controles registrados, não uma garantia de desempenho. O controle de
  página única `page_roundtrip.vr` foi concluído; ele não estabelece cobertura
  multipágina.

* **`PosixVfs`** — reexporta `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` respaldado por `core.sys.common` e vinculações de chamada de sistema/`libSystem` da plataforma (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` retém regiões marcadas por caminho em memória local do processo; compartilhamento via `mmap` apoiado em arquivo do SO do índice WAL entre processos independentes está indisponível.

* **Paridade de formato de arquivo com C-SQLite** — uma estrutura de diagnóstico
  abre arquivos SQLite 3.x pelo caminho VFS, enquanto a compatibilidade completa
  de ponta a ponta `parse_header → schema_walker → SELECT` entre arquivos
  SQLite externos arbitrários é parcial.

* **Coerção de parâmetro `&[T]` do interpretador VBC** — ao escrever pontes de
  chamadas de sistema de baixo nível no Nível 0, prefira `&Byte` + ponteiros de
  comprimento explícito em vez de coerções de fatia `&[Byte]` profundamente
  aninhadas caso surjam limites de recursão.

* **Métodos de bloco `implement` entre módulos da biblioteca padrão.** O
  `compile_module_items_lenient` do codegen VBC pode descartar silenciosamente
  métodos de bloco `implement` cujos corpos referenciam funções de outros
  módulos que não estão em escopo no local da chamada. Métodos descartados
  aparecem no momento do carregamento do módulo como avisos na forma:

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Contorno: adicione o módulo ausente à lista de `mount` do consumidor (por
  exemplo, `mount core.database.sqlite.native.l5_sql.{parse_one}` ao lado de
  `mount core.database.sqlite.native.l7_api.*`).

## Veja também {#see-also}

- [`Loom — Análise aprofundada do motor SQLite`](./database-sqlite-architecture) —
  dissecação camada por camada da pilha de oito estratos de L0 (VFS) até L7
  (API pública), os contratos reais que cada fronteira ascendente transporta e
  a superfície de catálogo que fica ao lado do motor.
- [`core.database.postgres`](./database-postgres) — driver PostgreSQL v3 em
  Verum puro: SCRAM-SHA-256, protocolo estendido, `PgTransaction` afim,
  cancelamento de consultas, LISTEN/NOTIFY, streaming COPY.
- [`core.database.mysql`](./database-mysql) — driver de protocolo binário MySQL
  8.0 em Verum puro: `caching_sha2_password`, instruções preparadas
  COM_STMT_PREPARE, `MysqlTransaction` afim.
- [`stdlib/encoding`](/pt-br/docs/stdlib/encoding) — onde reside o codec varint.
- [`stdlib/runtime`](/pt-br/docs/stdlib/runtime) — primitivas de árvore de
  supervisão usadas pelo ator pager.
- [`stdlib/mem`](/pt-br/docs/stdlib/mem) — arena CBGR que dá suporte ao cache
  de páginas.
