---
sidebar_position: 42
title: "core.database.postgres — driver PostgreSQL em Verum puro"
description: "Implementação em Verum puro do protocolo de rede PostgreSQL v3 — sem libpq, sem shim de FFI. Transações afins, cancelamento de consultas, LISTEN/NOTIFY, streaming COPY, autenticação SCRAM-SHA-256 e protocolo estendido com cache de instruções preparadas."
status: partial
status_detail: "Anel 5 (domain). A cobertura no interpretador em core-tests/database/postgres inclui auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* e async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; E/S de rede ao vivo e paridade AOT nativa exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/pt-br/docs/stdlib/database-postgres"
---

# `core.database.postgres` — driver PostgreSQL em Verum puro {#core-database-postgres-pure-verum-postgresql-driver}

**Anel 5 (`domain`) — Driver de protocolo de rede PostgreSQL v3 em Verum puro**

`core.database.postgres` — codinome **spindle (backend postgres)** —
é uma implementação em Verum puro do protocolo de rede v3 do PostgreSQL.
O codificador e o decodificador de protocolo são escritos em Verum, sem um
shim FFI de `libpq`. Isso não remove as dependências do
[runtime de rede](./net.md) subjacente.

O adaptador implementa os protocolos independentes de fornecedor definidos em
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction`
afim, `Pool`, `Row`, `Params`), de modo que o código manipulador seja portável
entre os backends SQLite / Postgres / MySQL — veja
[a tabela de capacidades entre fornecedores](./database#postgres-mysql-parity-surface).

## Escolhendo uma superfície do driver PostgreSQL {#choosing-a-postgres-driver-surface}

| Necessidade | Use | Superfície principal |
| --- | --- | --- |
| Consultas síncronas em conexão única, autenticação SCRAM e pooling explícito | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Consultas assíncronas não bloqueantes, pools de conexão e handles de banco de dados tipados | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Transações ACID explícitas ou com escopo de callback e savepoints | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Instruções preparadas de alto rendimento, pipelining no lado do cliente e `COPY` em lote | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Notificações pub/sub em tempo real (`LISTEN`/`NOTIFY`), backups base e CDC lógico | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Código independente de fornecedor portável entre SQLite, PostgreSQL e MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Início rápido {#quick-start}

### Construtor de configuração puro (executável sem um servidor de banco de dados) {#pure-pg-config}

```verum
mount core.database.postgres.{PgConfig};

fn main() {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let dev = PgConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"pg config ok: {label}\n");
}
```

### Conectando e executando uma consulta {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.postgres.{PgConfig, connect};

fn ping_postgres() -> Result<(), DbError> {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Camadas arquiteturais {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PÚBLICA          PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSÃO               cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  PROTOCOLO ESTENDIDO  Parse / Bind / Execute / Sync;     │
│                          cache de preparadas por conexão    │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTENTICAÇÃO         SCRAM-SHA-256-PLUS, channel bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  QUADROS DE REDE      frontend / backend / tipos de msg  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                   │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream         │
└─────────────────────────────────────────────────────────────┘
```

## Abrindo uma conexão {#opening-a-connection}

Conexões em texto simples no interpretador suportam autenticação SCRAM,
consultas preparadas, parâmetros binários e de texto, recuperação de erro SQL e
fechamento explícito. Autenticação rejeitada e recusa de TLS também liberam
seus sockets TCP.

A validação no interpretador cobre o caminho de armazenamento PostgreSQL do
registro: escritas e leituras entre processos novos, bytes armazenados exatos,
novas tentativas idênticas, registros conflitantes e escritores concorrentes sob
um papel restrito de publicador. Isso estabelece o comportamento de
armazenamento testado; publicação HTTP completa, recuperação após falha e
reutilização sustentada de sessões em pool ainda requerem validação de
aplicação. A publicação de registro apoiada em PostgreSQL não está pronta para
produção. A compilação nativa ainda rejeita leituras de arrays empacotados
através de fluxo de controle. Conexões TLS requerem validação ponta a ponta
separada.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` recebe os cinco campos de conexão posicionalmente.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Ou, para uma instância local descartável:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Um `PgConfig` com posse implementa `Send` e pode ser movido para a thread que abre a conexão.

`AsyncPgPool.launch` aceita um máximo positivo e um mínimo entre
zero e esse máximo. Um mínimo igual a zero inicia um pool vazio e adia a primeira
conexão até a retirada (checkout). Um tamanho inválido retorna o erro de adaptador
`ASYNC_POOL` antes de abrir uma conexão.

Retiradas síncronas em `PgPool` exigem uma liberação explícita como saudável
ou descarte. Guardas assíncronas possuem caminhos de retorno separados baseados
em canal; limpeza automática não é estabelecida pela declaração `affine`. Veja
[pools de conexão e liberação](./database#connection-pools-and-release).

`async_database_from_pool(pool)` retorna um `Database<AsyncPgPool, DbReadWriteTx>`.
Importe `AsyncPgTransactions` de `core.database.postgres` para chamar `begin().await`
ou `begin_with_opts(&opts).await`. Ambos retornam um `AsyncPgTxScope`. Execute instruções
em `tx.conn_ref()` e encerre o escopo com `tx.commit().await` ou `tx.rollback().await`.

Importe `AsyncPgReadDatabase` para `query_simple` e `AsyncPgWriteDatabase` para
`execute_simple`. Um manipulador `DbRead` pode consultar linhas. Iniciar uma transação requer
`CanTx`, e executar uma escrita requer `CanWrite`.

## `PgTransaction` afim {#affine-pgtransaction}

`PgTransaction` segue a mesma disciplina `affine` declarada do manipulador
SQLite: no máximo um uso consumidor, sem requisito `@must_consume`.
Os chamadores devem encerrar transações manuais por meio de `commit_tx` ou
`rollback_tx` e tratar erros; um manipulador não utilizado não é rejeitado
meramente por ser `affine`. Veja [propriedade de transação e limites de limpeza](./database#affine-transaction).

`with_transaction` tenta efetuar commit depois que o callback retorna `Ok`, ou
rollback em melhor esforço após `Err`. Uma falha de rollback não substitui o
erro original do corpo. Limpeza em caso de pânico ou cancelamento não é
estabelecida por este auxiliar nem pela declaração `affine`.

A API de transação assíncrona retorna um `AsyncPgTransaction` depois que o ator
da conexão confirma `BEGIN`. Commit e rollback consomem esse token. Os
auxiliares de transação e savepoint retornam um erro de adaptador com código
`ACTOR_CLOSED` se a caixa de mensagens rejeitar uma requisição ou o canal de
resposta fechar. Se uma resposta for perdida após a submissão, o chamador não
pode inferir o desfecho no banco de dados a partir desse erro.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` retorna o manipulador depois que o servidor atinge `ReadyForQuery`. Clones submetem requisições à mesma sessão primária. `execute(&sql).await` retorna a tag de comando do servidor. `cancel_running_query().await` abre um socket separado e envia o ID do processo e o segredo provenientes de `BackendKeyData`. Se o servidor omitiu a chave, o cancelamento retorna `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Recomendado — combinador de callback.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` mantém seus campos privados e constrói opções de transação via `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` e `.with_deferrable(...)`:

| Opção | Valores |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (padrão), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (padrão), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (padrão), `PgDfDeferrable`, `PgDfNotDeferrable` |

Defesa em profundidade: `commit_tx` verifica `conn.tx_status()` (dirigido por
cada `ReadyForQuery` do lado do servidor) e recusa disparar se a conexão estiver
em `TxFailedTransaction` (Postgres exige ROLLBACK após erro) ou `TxIdle`
(nenhuma transação em andamento) — expondo `DbMisuse(...)` em vez de emitir
o NOTICE de aviso silencioso.

`rollback_tx` retorna `Ok` imediatamente para `TxIdle`, onde o servidor já
encerrou a transação. Caso contrário, envia `ROLLBACK`, o que pode falhar.
Ambas as funções terminais consomem o manipulador mesmo quando retornam erro;
recupere ou descarte a conexão antes de reutilizá-la em vez de tentar
reutilizar esse token. Em código manual, trate erros de consulta antes de
retornar para que um `?` antecipado não pule a tentativa de rollback.

## Cancelamento de consultas {#query-cancellation}

Protocolo do Postgres §6.1.7: o cancelamento deve trafegar em uma conexão TCP
*separada* (o socket original é mantido ocupado pela consulta ativa). O driver
captura `(process_id, secret_key)` do quadro `BackendKeyData` de inicialização e
oferece dois pontos de entrada:

```verum
// Conveniência — usa a backend_key armazenada na conexão.
conn.cancel_running_query(&"localhost", 5432)?;

// Autônomo — para chamadores que mantêm a tupla fora de um PgConnection
// (reservas de pool, watchdogs de supervisão, reprodução de log de auditoria).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Passe `Maybe.Some(local_addr)` para vincular o socket de cancelamento a um ponto
de extremidade local. Com `Maybe.None`, o sistema operacional escolhe o endereço
de origem. Ambas as formas resolvem o nome de host e a porta em conjunto,
incluindo literais IPv6. Um retorno bem-sucedido significa que o driver gravou a
requisição completa. O PostgreSQL não envia resposta e pode já ter concluído a
consulta.

`PgConnection.cancel_running_query` usa o IP local da conexão primária e o
escopo de interface IPv6 quando disponíveis. O sistema operacional aloca uma
porta local separada para o socket de cancelamento para que a sessão primária
possa permanecer conectada.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Assinar.
conn.listen(&"orders_channel")?;

// Publicar (escapa aspas simples do payload conforme padrão SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Drenar todas as entradas NotificationResponse pendentes em nível de rede.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Bloquear até que pelo menos uma notificação chegue na conexão.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` é o quadro de rede interno (seus campos são privados e seus acessores têm escopo restrito a `core.database.postgres`). Para pub/sub em nível de aplicação com campos públicos `channel`, `payload` e `sender_pid` em `Notification`, use `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (síncrono) ou `connect_listener_async` / `AsyncPgListener` (assíncrono, veja [Ouvintes assíncronos e backups base](#asynchronous-listeners-and-base-backups)).

Implementação: `read_message` desmultiplexa automaticamente quadros
`BmNotification(...)` em `conn.notifications` sempre que o servidor envia um
entre rodadas de consulta. Chamadores de nível superior veem apenas fluxos de
resposta síncronos; notificações acumulam-se de forma transparente.

## COPY FROM / TO — streaming em massa {#copy-from-to-bulk-streaming}

5–10× mais rápido que até mesmo `INSERT` em pipeline para ingestão em massa,
pois o servidor pula viagens de ida e volta de Parse+Bind por linha:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Ingestão em massa — uma linha por entrada List<Text>, separada por tabulação.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Exportação em massa.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Métodos de driver em PgConnection (nível mais baixo):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — termina com quebra de linha automaticamente
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — aborta no meio do fluxo
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Autenticação SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` implementa SCRAM-SHA-256 e verifica
a assinatura do servidor antes de a autenticação ter sucesso. Quando TLS está
ativo e o servidor oferece `SCRAM-SHA-256-PLUS`, o driver usa o hash do
certificado do servidor para vinculação de canal (channel binding); um hash de
certificado ausente faz a autenticação falhar.

O cliente exige atributos ordenados de nonce, salt e iteração, rejeita
extensões obrigatórias não suportadas e atributos de autenticação duplicados,
e exige que o nonce do servidor estenda o nonce do cliente. Desafios malformados
deixam o cliente em seu estado de falha. Vetores criptográficos independentes
cobrem provas simples e vinculadas a canal e a verificação do servidor.

Desafios de senha em texto simples e MD5 são rejeitados em tempo de execução.
Um servidor que usa `trust` pode enviar sucesso de autenticação sem um desafio
de senha; configure o servidor para exigir SCRAM. Não há opção `@allow_legacy_auth`.

`PgConfig.with_connect_timeout_ms(ms)` define o prazo de conexão TCP entre
endereços resolvidos. Zero seleciona tentativas bloqueantes de conexão TCP.
A negociação TLS e a autenticação SCRAM usam leituras e escritas bloqueantes do
fluxo conectado.

`PtmDisable` usa texto simples. Outros modos primeiro enviam um SSLRequest na
conexão TCP. `PtmAllow` aceita a recusa em texto simples de um servidor. Os
modos restantes relatam `TLS_REJECTED_BY_SERVER` quando o servidor recusa TLS.
Se o servidor aceitar e o provedor TLS falhar, o driver relata
`TLS_HANDSHAKE_FAILED`. Tanto `PtmVerifyCa` quanto `PtmVerifyFull` solicitam
verificação completa do certificado, incluindo o nome do host.

## Protocolo estendido {#extended-protocol}

`core.database.postgres.extended` cobre Parse / Bind / Describe /
Execute / Sync. A LRU por conexão em `core.database.postgres.pg_stmt_cache`
mantém 128 instruções preparadas por padrão. Um acerto de cache pula Parse.

`PgStmtCache.lookup(&sql)` e `invalidate(&sql)` comparam o texto SQL
original. Espaços em branco dentro de um valor entre aspas são significativos.
`insert(statement)` usa o SQL registrado pela instrução preparada e retorna
qualquer manipulador de servidor deslocado para o chamador fechar.

Use uma `AsyncPgPreparedSession` com uma conexão física, incluindo clones
de seu manipulador assíncrono. Se uma execução relatar SQLSTATE `26000`
(`invalid_sql_statement_name`), `query_cached` prepara o SQL novamente e o
executa uma vez com os parâmetros tipados originais. Um segundo `26000` ou
qualquer outro erro de execução chega ao chamador.

### Lotes em pipeline {#pipeline-batches}

`PgPipeline.submit` aceita a requisição codificada e retorna um `PipelineHandle` afim. O driver da conexão escreve um lote com um Sync final e roteia respostas para seus manipuladores na ordem de submissão. Após bombear a conexão, chame `handle.wait()` uma vez para obter seu resultado. Os manipuladores podem ser coletados em uma ordem diferente da submissão.

No nível de rede, `flush_into` retorna zero enquanto uma rodada Sync estiver pendente. Um ErrorResponse chega à instrução que falhou. Em ReadyForQuery, instruções posteriores enviadas no mesmo lote recebem `PIPELINE_ABORTED`. Instruções enfileiradas após o flush permanecem disponíveis para o próximo lote. Um ReadyForQuery antecipado com uma resposta terminal ausente produz `PIPELINE_INCOMPLETE` para as instruções afetadas. Fechar ou descartar o pipeline acorda manipuladores pendentes.

## Superfície do protocolo de rede {#wire-protocol-surface}

Construtores e analisadores de quadros residem em `core.database.postgres.wire`:

| Módulo | Superfície |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` lê um quadro com prefixo de tamanho. `into_frame()` retorna o `PgFrame` decodificado. `into_parts()` retorna o quadro e o número de bytes de entrada consumidos, incluindo a tag e o campo de tamanho. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, auxiliares SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / etc. |
| `wire.types` | constantes de bytes `BE_*` / `FE_*`, bytes de status `TX_*`, subcódigos SASL `AUTH_*` |

Em um `DataRow`, um comprimento de coluna de `-1` denota SQL NULL e um comprimento de zero denota um valor vazio presente. Ambos os decodificadores de linha rejeitam colunas truncadas, outros comprimentos negativos e bytes extras após as colunas declaradas. `parse_data_row_arena(payload, formats, arena)` decodifica cada coluna não-NULL na `SpindleArena` da conexão como um `ArenaSlice` encapsulado em um `ArenaWireRow`, executando dentro de um `ArenaScope` por linha para que uma linha com falha reverta suas alocações parciais.

Leia linhas apoiadas por arena com a mesma `SpindleArena` que as produziu. Como `SpindleArena` delega ao crescimento com fixação em blocos (chunked pinning) de `GenerationalArena`, crescer a arena aloca um novo bloco e fixa os blocos anteriores no lugar em vez de realocar ou liberar memória prévia; valores `ArenaSlice` decodificados e resultados `ArenaWireRow` permanecem vivos em seus endereços de suporte tanto no crescimento intra-linha quanto no crescimento multi-linha da arena. Descartar um escopo de consulta (`ArenaScope.discard` / `with_query_scope`) rebobina o instantâneo através de quaisquer blocos adicionados dentro desse escopo e expira as alocações feitas dentro dele (incluindo campos vazios presentes), mantendo legíveis as alocações de escopos anteriores. Redefinir (`SpindleArena.reset()`, executado quando uma conexão em pool é liberada saudável) libera blocos aposentados, reutiliza o buffer ativo e avança a geração compartilhada de modo que todo `ArenaSlice` e `ArenaWireRow` pré-reset torne-se obsoleto (stale); `destroy()` libera todos os blocos e invalida todas as fatias. Para manter bytes de coluna além de uma rebobinação de escopo ou reset de arena, chame `slice.to_owned(&arena)` enquanto a fatia estiver viva.

## Codecs de tipos binários {#binary-type-codecs}

`core.database.postgres.wire.codec` carrega o codec binário em nível de rede
para escalares nativos do PostgreSQL, arrays, intervalos (ranges) e compostos. O codec
separa os caminhos de codificação e decodificação para que a vinculação de
parâmetros (valor Verum → bytes PG) e a decodificação de linhas (bytes PG →
valor Verum) possam evoluir independentemente por tipo.

A tabela de despacho `supports_binary` retorna `true` para todo tipo que o
caminho binário pode transportar; tipos fora da tabela recorrem à representação
textual `FmtText` para que a conexão nunca fique travada em um OID exótico.

### Matriz de cobertura {#coverage-matrix}

| Tipo PG            | Decodificação | Codificação | Notas |
|--------------------|---------------|-------------|-------|
| `BOOL` / `BYTEA`   | ✓             | ✓           | Repasse direto. |
| `INT2` / `INT4` / `INT8` | ✓       | ✓           | Ordem de bytes de rede (network-byte-order). |
| `FLOAT4` / `FLOAT8`| ✓             | ✓           | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓             | ✓           | UTF-8. |
| `UUID`             | ✓             | ✓           | 16 bytes. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓        | Época do Postgres com precisão de µs. |
| `INTERVAL`         | ✓             | ✓           | Tripla (meses, dias, µs). |
| `JSON` / `JSONB`   | ✓             | ✓           | Byte de versão JSONB preservado. |
| `INET` / `CIDR`    | ✓             | ✓           | Byte de família + prefixo. |
| **`NUMERIC`**      | ✓             | ✓           | Caminho rápido de inteiro mais codificadores binários `Decimal` / `BigDecimal` / texto. |
| **`tsvector`**     | ✓             | —           | Decodificação binária; codificação no servidor via `to_tsvector`. |
| **`composite` / `record`** | ✓     | ✓           | `(type_oid, ArenaSlice)` por campo via `decode_composite` / `encode_composite`. |
| **`array<T>`** para cada `T` acima | ✓ | ✓       | Cabeçalho + despacho por elemento. |
| `range<T>`         | ✓             | ✓           | `(lower, upper, flags)`. |

Os codecs de rede cobrem os tipos escalares, array e compostos nativos do
PostgreSQL, incluindo `NUMERIC` e `tsvector`. A vinculação de parâmetros usa
esses codecs sem recorrer a `FmtText` para tipos nativos.

### Parâmetros numéricos {#numeric-parameters}

Use `encode_numeric_from_int` para números inteiros. Os codificadores decimal e de texto aceitam o mesmo buffer de saída e a arena mutável da conexão. Cada um retorna um booleano indicando se o parâmetro foi gravado. O decodificador binário recebe a fatia de entrada e sua arena.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Lendo um vetor de busca textual {#reading-a-text-search-vector}

Chame `decode_tsvector(&slice, &arena)` e use `lexemes()` no vetor retornado. Cada lexema expõe seu texto como uma fatia de arena e suas posições como uma sequência emprestada. Um lexema sem posições (stripped) tem uma sequência vazia. As posições do PostgreSQL contam palavras a partir de um. Os pesos D, C, B e A têm valores 0, 1, 2 e 3, respectivamente.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Campos compostos {#composite-fields}

Chame `decode_composite(&slice, &arena)` para ler um registro binário. O valor decodificado expõe `field_count()` e `into_fields()`. Cada campo fornece seu OID de tipo PostgreSQL via `type_oid()`. Seu consumidor `into_parts()` retorna o OID e uma fatia de arena opcional. Uma fatia ausente significa SQL NULL. Use a mesma arena ao ler um campo presente.

`encode_composite(buf, arena, fields)` grava uma sequência de campos em um `ArenaWireBuf` por meio de uma `SpindleArena` mutável.

Para acesso tipado, `decode_composite_at` retorna `Result<TypedValue, DbError>` envolvendo `TypedValue.TvComposite(TypedComposite)`. Os métodos `arity()` e `field_at(index)` do `TypedComposite` interno expõem campos na ordem de declaração do PostgreSQL. Cada campo retém seu OID de tipo de rede mesmo quando seu valor é SQL NULL.

Use `populate_from_pg_type` com uma conexão e um `CompositeRegistry` para consultar campos por nome. A conexão assíncrona usa `populate_from_pg_type_async`. Um nome de tipo não qualificado segue o caminho de busca (search path) da conexão. Identificadores qualificados por esquema e entre aspas seguem a sintaxe de nomes de tipo do PostgreSQL. Uma única consulta de catálogo lê o tipo visível e seus campos ordenados, incluindo o layout vazio de um composto com zero atributos. O driver registra o instantâneo após decodificar cada linha.

`field_by_name` toma emprestado o campo selecionado quando o nome existe, as aridades concordam e o OID desse campo corresponde ao esquema. Um SQL NULL presente tem um campo cujo `value()` é `Maybe.None`. Um nome ausente, aridade obsoleta ou OID incompatível faz a própria consulta retornar `Maybe.None`.

## Modelo de erros {#error-model}

Decodificadores de payload de backend retornam `BackendDecodeError` para respostas malformadas. O driver traduz mensagens `ErrorResponse` do servidor por meio de `dberr_from_pg`. A classe SQLSTATE `08` produz `DbError.ConnectionFailed`, e a classe `28` produz `DbError.AuthFailed`. Outras classes produzem `DbError.QueryFailed` com o SQLSTATE, a mensagem do servidor e a posição numérica opcional da instrução. Um SQLSTATE ausente ou inválido usa `XX000`.

O executor de migrações retorna o `DbError` original quando uma etapa falha e a limpeza tem sucesso. Se registrar a falha, reverter uma etapa anterior ou liberar o bloqueio também falhar, o executor retorna um erro de adaptador com código `migration_cleanup_failed`. Sua mensagem preserva ambas as causas e nomeia a fase de limpeza. O erro combinado retorna `false` de `is_retryable()`.

## Decodificando linhas tipadas de rede {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` lê uma fatia compartilhada de
`TypedValue` e uma descrição de linha opcional. Para decodificar uma coluna,
chame `decode_field<T>(cells, index, desc)`. Os índices começam em zero. O
decodificador recebe uma visão de uma coluna da linha original e a descrição
fornecida. Um índice abaixo de zero ou além da última coluna retorna
`DbError.Adapter` com código `TYPED_ROW_DECODE`.

## Fachada de linha tipada — `PgRow` (reexportada como `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (definido em `core.database.postgres.row` e reexportado do módulo
guarda-chuva como `core.database.postgres.Row`) é uma visão indexada por nome de
coluna sobre o par em nível de rede `(RowDescription, List<WireValue>)`
retornado por `PgConnection.simple_query` e `execute_prepared_typed`. Onze
getters tipados cobrem as famílias escalares e de arrays de texto registradas do
PostgreSQL com guardas por OID, disciplina estrita de NULL e cobertura de
formatos de rede TEXT + BINARY em todos os caminhos.

```verum
mount core.database.postgres.{Row};
// Caminho definidor equivalente: mount core.database.postgres.row.PgRow;

let guard = pool.acquire().await?;
let row_result = guard.query_one(
    &"SELECT id, name, active, verified, payload, created_at FROM users WHERE id = $1",
    [Maybe.Some(TvInt4(42))],
).await;
guard.release().await;
let row: Row = row_result?;

let id:         Int               = row.get_int("id")?;
let name:       Text              = row.get_text("name")?;
let active:     Bool              = row.get_bool("active")?;
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL anulável
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT anulável
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA anulável
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Todos os onze getters tipados:

| Método | Tipo de retorno | Família de OID | Formatos de rede | Tratamento de NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergem) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergem) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) ou `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) ou `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Texto decimal (TEXT) ou big-endian com extensão de sinal (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Texto decimal (TEXT) ou big-endian com extensão de sinal (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` conforme `bytea_output=hex` (TEXT) ou bytes brutos (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` conforme `bytea_output=hex` (TEXT) ou bytes brutos (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Texto normalizado do PostgreSQL ou int64 µs desde a época PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Texto normalizado do PostgreSQL ou int64 µs desde a época PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | literal `{a,b,"c"}` (TEXT) ou array binário 1-D (array vazio pode ter 0 dimensões) | `DbError.DecodeFailed` em coluna NULL; elementos NULL colapsam para `""`, enquanto `"NULL"` entre aspas mantém seu texto |

Além de introspecção: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` para conexão do
adaptador (`PgRow` deriva `Clone` e `Debug`). Erros via `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` para
incompatibilidades de família de tipos, e `DbError.Adapter(AdapterSpecific)` com código de adaptador
`PG_ROW_COL_NOT_FOUND` para nomes de coluna desconhecidos.

**Disciplina de NULL.** `get_X` retorna erro quando a coluna é SQL-NULL;
`get_X_opt` retorna `Result.Ok(Maybe.None)`. Chamadores que consultam colunas
anuláveis DEVEM usar a forma `_opt` — usar `get_text` em uma coluna NULL é um
erro de programação.

## API de consultas parametrizadas — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Quatro métodos em `AsyncPgPoolGuard` preparam e executam uma instrução e, em
seguida, tentam `close_prepared` após um resultado ou erro de execução. Cada
`PgRow` retém os valores binários e os nulos SQL de suas colunas. O getter de
timestamp retorna nanossegundos para microssegundos anteriores e posteriores à
época do PostgreSQL, e relata um erro de decodificação para timestamps
infinitos. Mantenha a guarda até a operação concluir, capture seu resultado e
então tente liberar explicitamente antes de propagar um erro comum de consulta.
`release().await` não retorna confirmação de entrega nem veredito de saúde; a
limpeza em pânico e cancelamento permanece sujeita às
[limitações do pool](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Capture o resultado para que um erro comum de consulta não pule a liberação.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Método | Resultado bem-sucedido |
|---|---|
| `query` | Todas as linhas como `List<PgRow>`. |
| `query_one` | A primeira `PgRow`; relata SQLSTATE `02000` quando nenhuma linha está disponível. |
| `query_one_opt` | A primeira linha como `Maybe<PgRow>`, com `Maybe.None` para um resultado vazio. Linhas fornecidas sem uma descrição produzem um erro de adaptador. |
| `execute_with_params` | A tag de comando como `Text`, como `UPDATE 3`. |

Além de quatro delegações sem parâmetros que encaminham para a
`AsyncPgConnection` interna: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Codificação de parâmetros.** O chamador entrega uma `List<Maybe<TypedValue>>` —
tipicamente construída por meio dos construtores `Tv*` de
`core.database.postgres.wire.typed`. `Maybe.None` codifica como SQL NULL;
`Maybe.Some(value)` passa pelo codificador binário por OID e vai para a seção
de parâmetros do quadro Bind.

**Projeção de resultados.** Cada célula da `List<List<TypedValue>>` de
`execute_prepared_typed` é codificada em um `WireValue` no formato binário
(`WireFormat.FmtBinary`) por meio de `core.database.postgres.wire.typed.encode_result_cells`,
preservando nulos SQL para que `PgRow` trate tanto resultados TEXT de consulta simples quanto
resultados binários de instruções preparadas por meio de seus getters unificados com verificação de OID.

## Ouvintes assíncronos e backups base {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` retorna o manipulador depois que o worker autentica e configura o socket. Chame `subscribe(channel, capacity).await` para criar um receptor local e, em seguida, `listen(channel).await` para registrar o canal no PostgreSQL. Leia `channel`, `payload` e `sender_pid` de cada notificação.

`AsyncPgListener` entrega notificações recebidas durante a confirmação de um comando `LISTEN` ou `UNLISTEN` antes de ler o próximo quadro. Todo assinante correspondente com espaço em sua fila recebe uma cópia. Uma fila cheia descarta a cópia daquele assinante. Quando todos os remetentes de comando desconectam, o ouvinte envia uma mensagem `Terminate` ao PostgreSQL e fecha o socket.
Cada entrada de tablespace relata seu OID do PostgreSQL (`oid`), seu caminho de origem (`location`) e seu tamanho estimado em blocos de 1024 bytes (`size_kb`). Um bloco (chunk) de tablespace carrega seu índice baseado em zero e seus bytes em `BseTsChunk { ts_idx, bytes }`.

Manipuladores `AsyncBaseBackupSession` clonados consomem um único fluxo de eventos. Chamar `close().await` drena eventos não lidos e retorna o resultado terminal do worker. Todo manipulador pode recuperar o erro original do banco de dados mesmo depois que um leitor tenha consumido `BseFailed`. Descartar o último manipulador interrompe uma leitura de socket pendente.

No interpretador, o ouvinte cede a execução entre leituras de socket, de modo que os chamadores podem assinar, emitir comandos e receber notificações na mesma conexão. Quando a fila de eventos de backup está cheia, o worker cede até que um leitor libere espaço. Blocos de tablespace, blocos de manifesto e o evento final mantêm sua ordem no protocolo. No interpretador, uma leitura pendente do socket de backup ainda pode ocupar a thread submissora.

## Replicação em streaming {#streaming-replication}

Uma conexão de replicação entra em modo de streaming quando o PostgreSQL envia
`CopyBothResponse`. O primeiro quadro WAL permanece disponível para o leitor.
Clones de uma conexão assíncrona compartilham o socket. Leituras puxam quadros
sob demanda. O handshake e os comandos usam transporte síncrono, e leituras de
streaming ociosas liberam o bloqueio da sessão entre tentativas temporizadas.

`AsyncPgReplicationConnection.attach_cancellation_token` e
`LsnTracker.attach_cancellation_token` aceitam `&CancellationToken`. O chamador
pode passar `source.token()` e manter o controle por meio de `source.cancel()`. A
conexão aceita um token já cancelado. Fechar a conexão retira seus registros
pendentes.

Fechar uma sessão de replicação ativa envia um quadro `Terminate` do PostgreSQL
e libera o socket. Se a escrita do quadro falhar, `close().await` retorna o erro
de transporte. Uma leitura subsequente relata o erro terminal uma vez e então
retorna `Maybe.None`. Um segundo fechamento na sessão compartilhada tem sucesso.

Para replicação lógica com `pgoutput`, cada alteração de linha carrega a
descrição de relação em vigor quando a alteração foi decodificada.
`PgoRelationCache.record` armazena um descritor por ID de relação e retorna um
`Shared<RelationMessage>`. Uma consulta compartilha esse mesmo descritor. Um
anúncio de esquema posterior substitui a entrada do cache. Eventos já entregues
mantêm seus nomes de coluna e OIDs de tipo anteriores, mesmo após o cache ser
liberado.

`decode_pgoutput` lê um payload por vez. Um início de fluxo distingue o primeiro
segmento de uma continuação. Um aborto de fluxo carrega o ID da transação de
nível superior e o ID da subtransação abortada. Seu `position` opcional contém
tanto a posição WAL quanto o timestamp do aborto. O PostgreSQL envia esse par
quando o streaming paralelo está habilitado a partir da versão 4 do protocolo.
O decodificador rejeita flags malformadas, pares parciais e bytes extras em
mensagens reconhecidas. Ele preserva o payload de tags de mensagem desconhecidas.
[Formatos de mensagem de replicação lógica do PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Chame `update_received` quando um consumidor receber WAL, `confirm_flush` após
armazenamento durável e `confirm_apply` após aplicação a jusante. O rastreador
relata o prefixo aplicado até a posição de flush confirmada. Seu encerramento
aguarda a parada do feedback periódico e retorna quando o quadro de status final
for gravado no socket. O PostgreSQL expõe as posições relatadas como
`write_lsn`, `flush_lsn` e `replay_lsn` em `pg_stat_replication`.

## Limitações atuais {#whats-not-in-this-module-yet}

* Padrões de resiliência de pool de conexões (reconexão automática + nova tentativa).
* Codec tipado `pgvector`.

Veja também: [stdlib → database](./database.md) para a superfície
entre fornecedores, e
[stdlib → database (mysql)](./database-mysql.md) para a
implementação irmã.
