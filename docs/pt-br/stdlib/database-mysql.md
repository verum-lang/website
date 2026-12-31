---
sidebar_position: 43
title: "core.database.mysql — driver MySQL 8 em Verum puro"
description: "Implementação em Verum puro do protocolo binário do MySQL 8 — sem libmysqlclient, sem shim de FFI. Transações afins, instruções preparadas COM_STMT_PREPARE/EXECUTE, autenticação caching_sha2_password, álgebra de conjuntos GTID e streaming CDC de binlog."
status: partial
status_detail: "Ring 5 (domain). A cobertura no interpretador em core-tests/database/mysql inclui auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder e wire/{backend, frame, frontend, types}; o streaming assíncrono de binlog ao vivo e os caminhos de rede exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/pt-br/docs/stdlib/database-mysql"
---

# `core.database.mysql` — driver MySQL 8 em Verum puro {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5 (`domain`) — Driver de protocolo binário MySQL 8.0 em Verum puro**

`core.database.mysql` — codinome **spindle (backend mysql)** — é uma
implementação em Verum puro do protocolo binário do MySQL 8.0. Seu
codificador e decodificador não utilizam um shim FFI de `libmysqlclient`.
Isso não remove as dependências do [runtime de rede](./net.md) subjacente.

O adaptador implementa os protocolos independentes de fornecedor definidos em
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction`
afim, `Pool`, `Row`, `Params`), de modo que o código manipulador seja portável
entre os backends SQLite / Postgres / MySQL — veja
[a tabela de capacidades entre fornecedores](./database#postgres-mysql-parity-surface).

## Escolhendo uma superfície do driver MySQL {#choosing-a-mysql-driver-surface}

| Necessidade | Use | Superfície principal |
| --- | --- | --- |
| Consultas síncronas, autenticação `caching_sha2_password` e pooling explícito | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Conexões assíncronas não bloqueantes, pools, sessões preparadas em cache e handles tipados | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Transações explícitas ou com escopo de callback, níveis de isolamento e savepoints | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Instruções preparadas parametrizadas do protocolo binário (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| `LOAD DATA LOCAL INFILE` em lote, streaming CDC de binlog e checkpointing GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| Decodificação de `DECIMAL` binário do MySQL e geometrias espaciais WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Código independente de fornecedor portável entre SQLite, PostgreSQL e MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Início rápido {#quick-start}

### Construtor de configuração puro (executável sem um servidor de banco de dados) {#pure-mysql-config}

```verum
mount core.database.mysql.{MysqlConfig};

fn main() {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let dev = MysqlConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"mysql config ok: {label}\n");
}
```

### Conectando e executando uma consulta {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.mysql.{MysqlConfig, connect};

fn ping_mysql() -> Result<(), DbError> {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Camadas arquiteturais {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PÚBLICA          MysqlConnection, MysqlTransaction  │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSÃO               instruções preparadas (proto bin.) │
├─────────────────────────────────────────────────────────────┤
│ L5  COMANDOS             COM_QUERY / COM_STMT_PREPARE /     │
│                          EXECUTE / CLOSE / RESET / PING     │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTENTICAÇÃO         caching_sha2_password (padrão)     │
├─────────────────────────────────────────────────────────────┤
│ L3  QUADROS DE REDE      MysqlPacket (prefixo de tamanho)   │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                   │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream         │
└─────────────────────────────────────────────────────────────┘
```

## Abrindo uma conexão {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` recebe os cinco campos de conexão posicionalmente.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` recebe o id NUMÉRICO da collation, não um nome —
// o padrão é 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Ou, para uma instância local descartável:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Um `MysqlConfig` com posse implementa `Send` e pode ser movido para a thread que abre a conexão.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` retorna um manipulador após a autenticação. Seus clones compartilham o ID de conexão proveniente da saudação do servidor. O worker preserva a contagem de linhas afetadas do servidor. `cancel_running_query().await` abre uma segunda conexão usando as credenciais originais e envia `KILL QUERY` com esse ID. `close().await` envia `COM_QUIT` na sessão primária.

`with_connect_timeout_ms` define o orçamento de conexão TCP em milissegundos. O
padrão é 10.000. Uma tentativa de conexão expirada retorna `DbError.TimedOut`
com fase `TpConnect`. Uma conexão recusada retorna `DbError.ConnectionFailed`
com causa `CekConnectRefused`.

`AsyncMysqlPool.launch` aceita um máximo positivo e um mínimo entre
zero e esse máximo. Um mínimo igual a zero inicia um pool vazio e adia a primeira
conexão até a retirada (checkout). Um tamanho inválido retorna o erro de adaptador
`ASYNC_POOL` antes de abrir uma conexão.

Retiradas síncronas em `MysqlPool` exigem uma liberação explícita como saudável
ou descarte. `AsyncMysqlPoolGuard` utiliza um caminho de retorno distinto baseado
em canal; a propriedade `affine` não estabelece limpeza automática. Veja
[pools de conexão e liberação](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` retorna um `Database<AsyncMysqlPool, DbReadWriteTx>`.
Importe `AsyncMysqlTransactions` de `core.database.mysql` para chamar `begin().await`
ou `begin_with_opts(&opts).await`. Ambos retornam um `AsyncMysqlTxScope`. Execute instruções
em `tx.conn_ref()` e encerre o escopo com `tx.commit().await` ou `tx.rollback().await`.

Importe `AsyncMysqlReadDatabase` para `query_simple` e `AsyncMysqlWriteDatabase` para
`execute_simple`. Um manipulador `DbRead` pode consultar linhas. Iniciar uma transação requer
`CanTx`, e executar uma escrita requer `CanWrite`.

Executar uma consulta simples retorna `MySimpleQueryResult`. Chame `result.rows()` para tomar
emprestadas as linhas na ordem do servidor. Uma consulta sem linhas correspondentes retorna uma lista vazia.

## `MysqlTransaction` afim {#affine-mysqltransaction}

`MysqlTransaction` é declarada como `affine`, sem requisito `@must_consume`:
ela permite no máximo um uso consumidor. Os chamadores devem encerrar
explicitamente transações manuais por meio de `commit_tx` ou `rollback_tx` e
tratar o erro retornado. O modificador não rejeita toda chamada terminal
esquecida nem estabelece limpeza na saída do escopo. Veja
[propriedade de transação e limites de limpeza](./database#affine-transaction).

`with_transaction` tenta efetuar commit em um resultado `Ok` comum do callback
e rollback em melhor esforço em `Err`, preservando o erro original do corpo se
o rollback também falhar. Ela não instala uma guarda contra pânico ou
cancelamento. Chamadas terminais consomem o token mesmo em caso de erro;
recupere ou descarte a conexão antes de reutilizá-la. As opções específicas do
MySQL seguem abaixo:

```verum
mount core.database.mysql.{
    MysqlTransaction, MyTxOpts,
    MyTkSerializable, MyAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`MyTxOpts` mantém seus campos privados e seleciona o nível de isolamento e o modo de acesso via `my_tx_opts_default()`, `.with_isolation(...)` e `.with_mode(...)`:

| Opção | Valores |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (padrão do driver), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (padrão), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` retorna os dois comandos na ordem de execução.
Por exemplo, opções serializáveis somente leitura produzem
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` seguido de
`START TRANSACTION READ ONLY`. O driver síncrono aguarda a primeira
resposta antes de enviar o segundo comando na mesma conexão. O driver
assíncrono executa ambas as etapas em uma única requisição ao ator. Ambos
retornam um manipulador de transação somente depois que o servidor aceita os
dois comandos. A configuração de isolamento aplica-se apenas à próxima transação. [Características de transação do MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Instruções preparadas (protocolo binário) {#prepared-statements-binary-protocol}

3–5× mais rápido do que o protocolo de texto `COM_QUERY` em consultas repetidas
E a única superfície segura para valores parametrizados (a concatenação no
protocolo de texto convida à injeção de SQL).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int emite SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` e `invalidate(&sql)` comparam o texto SQL
original. Espaços em branco dentro de um valor entre aspas são significativos.
`insert(statement)` usa o SQL registrado pela instrução preparada e retorna
qualquer manipulador de servidor deslocado para o chamador fechar.

`AsyncMysqlPreparedSession.query_cached` mantém instruções preparadas para uma
conexão física. Clones dessa conexão podem usar a mesma sessão.
Se o MySQL retornar `ER_UNKNOWN_STMT_HANDLER` (1243), a sessão prepara o
SQL novamente e o executa uma vez com os valores de parâmetro originais. Um
segundo erro 1243 ou qualquer outro erro de execução chega ao chamador.

`StmtParam` cobre o conjunto de tipos do protocolo binário:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 com codificação de tamanho
    | SpBlob(List<Byte>);    // bytes brutos com codificação de tamanho
```

As constantes `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) cobrem os bytes de tipo
de campo no protocolo de rede.

`typed_prepared_rows(&result, &stmt)` converte cada linha usando os tipos de
coluna registrados quando a instrução foi preparada. Um resultado vazio produz
uma lista vazia. Para decodificar uma única linha bruta retornada por
`parse_binary_row`, use `typed_prepared_row(&row, &column_types)`.

O leitor de pacotes consome o prefixo de tamanho para cada campo de largura
variável. O decodificador tipado preserva posições NULL, lê campos inteiros com
sinal e de ponto flutuante IEEE e retorna o conteúdo de BLOB como bytes. Um
campo de string retorna texto para UTF-8 válido e bytes para outra entrada. Uma
linha com número diferente de valores e tipos de coluna retorna
`PREPARED_ROW_ARITY`. Uma célula numérica de tamanho incorreto retorna
`PREPARED_CELL`.

Uma chamada a `execute_prepared` com o número errado de parâmetros retorna
`DbError.Adapter` com código `PARAM_COUNT_MISMATCH`.

Compatível com `CAP_DEPRECATE_EOF`: o MySQL 8+ omite pacotes EOF intermediários
entre ColumnDefinitions, portanto o driver chama `recv_packet` condicionalmente
para um EOF apenas quando a capacidade NÃO é negociada.

## Decodificando linhas tipadas de binlog {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` lê uma fatia compartilhada de
valores de coluna de binlog. Passe `row.as_slice()` para `T.from_mysql_row`
quando você tiver um `DecodedRow`. Para decodificar uma coluna, chame
`decode_field<T>(row.as_slice(), index)`. Os índices começam em zero. O
decodificador recebe uma visão de uma coluna da linha original. Um índice abaixo
de zero ou além da última coluna retorna `DbError.Adapter` com código
`MYSQL_TYPED_ROW_DECODE`.

## Decodificação de geometria espacial (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` decodifica valores binários de geometria transportados em colunas `GEOMETRY` do MySQL e em eventos de linha de binlog em objetos `JsonValue` GeoJSON RFC 7946 (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` e `GeometryCollection`):

- `decode_wkb(bytes)` e `decode_ewkb(bytes)` tratam cabeçalhos de ordem de bytes little-endian (`1`) e big-endian (`0`) (incluindo geometrias aninhadas com endianness mista), flags de tipo de bit alto EWKB do PostGIS (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) e deslocamentos ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` analisa o prefixo SRID little-endian de 4 bytes do MySQL antes do corpo WKB e anexa um membro EPSG `crs` quando o SRID é diferente de zero (preservando qualquer SRID EWKB interno quando já presente).
- Buffers truncados, marcadores de ordem de bytes inválidos e códigos de tipo de geometria desconhecidos retornam `DbError.Adapter` com código `WKB_DECODE`.

## Campos decimais binários {#binary-decimal-fields}

`core.database.mysql.decimal_codec` grava valores com sinal `Decimal` e `BigDecimal` em um campo MySQL `DECIMAL(precision, scale)` por meio de `encode_mysql_decimal` e `encode_mysql_decimal_from_bigdecimal`. Ambos retornam um `Bool`. Eles truncam dígitos fracionários excedentes em direção a zero e retornam `false` se a parte inteira exceder a largura da coluna.

`mysql_decimal_byte_length` retorna o tamanho do campo em bytes, ou zero para uma declaração inválida. A precisão varia de 1 a 65 e a escala varia de 0 a 30, até o limite da precisão. `decode_mysql_decimal_to_bigdecimal` preserva o coeficiente com sinal e a escala declarada. Um campo truncado, uma declaração inválida ou um grupo de dígitos grande demais para sua largura retorna um `DbError`. Eventos de linha de binlog usam o mesmo decodificador de campo. [Formato de armazenamento DECIMAL do MySQL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Autenticação `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — plugin padrão do MySQL 8.
Fluxo:

1. O servidor envia um desafio embaralhado (scramble) no Handshake inicial.
2. O cliente calcula `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Um servidor com um verificador de senha em cache pode retornar
   `AuthMoreData(0x03)` seguido de um pacote OK. `AuthMoreData(0x04)` solicita
   autenticação completa. O driver envia a senha dentro do TLS ou solicita a
   chave pública RSA do servidor em uma conexão em texto simples.

O handshake inicial expõe o plugin de autenticação anunciado pelo servidor.
O decodificador X.509 extrai o módulo sem sinal e o expoente de uma chave pública
RSA codificada em DER. O driver de conexão também requer o adaptador de fluxo
MySQL para concluir a autenticação.

## Superfície do protocolo de rede {#wire-protocol-surface}

Construtores e analisadores de quadros residem em `core.database.mysql.wire`:

| Módulo | Superfície |
|---|---|
| `wire.frame` | `try_parse_packet` retorna `None` enquanto um quadro estiver incompleto. Para um quadro completo, `outcome.into_parts()` retorna o pacote e o número de bytes a consumir da entrada. `MysqlPacket.sequence()` e `payload()` expõem o byte de sequência e o payload. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, bytes de tipo de campo `MY_TYPE_*` e codificadores de parâmetros para o protocolo binário EXECUTE |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Flags de capacidade (`CAP_*`), flags de status (`STATUS_*`), opcodes `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Um decodificador de pacotes verifica o tamanho mínimo do cabeçalho antes de ler
sua tag (`MyFrameError` implementa `Display`, `Debug`, `PartialEq` e `Eq`). Faça o match em `MyFrameError.FeShort { wanted, available }` para um
cabeçalho truncado. Quando a tag pertence a outro tipo de pacote,
`MyFrameError.FeUnexpectedHeader { expected, actual }` carrega ambos os bytes
de rede.

O conjunto de capacidades `SPINDLE_CLIENT_FLAGS` negocia todas as 11 flags:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Streaming de um infile local {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` envia o SQL fornecido para o ator da conexão e aguarda sua confirmação antes de retornar um escritor. Chamar `writer.cancel(&reason).await` entrega esse motivo ao ator e aguarda uma resposta de cancelamento separada. Se a caixa de mensagens de requisição ou seu canal de resposta fechar durante a abertura, a chamada retorna `DbError.Adapter` com código `ACTOR_CLOSED`.

## Consumindo eventos assíncronos de binlog {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` encapsula um fluxo existente. Seu `next_change().await` retorna `BcTableMap` quando um esquema chega. Para um evento de linha, retorna `BcRowsRaw` até que o ID de tabela correspondente possua um esquema, e então `BcRowsDecoded` com as linhas e seu instantâneo (snapshot) de esquema. Um mapa de tabela posterior para o mesmo ID rege as linhas subsequentes. Uma alteração decodificada anteriormente mantém seu instantâneo original. Um erro de decodificação de linha retorna `BcTerminated`, e eventos não relacionados retêm seu payload original em `BcOther`.

## Encerramento assíncrono de binlog {#asynchronous-binlog-shutdown}

Um `AsyncMysqlBinlogStream` e seus clones consomem um único fluxo de eventos. Chamar `close().await` solicita o encerramento, interrompe uma leitura de socket pendente e drena eventos não lidos. Cada clone recebe o mesmo resultado terminal. Um erro do servidor ou de decodificação já relatado por `next_event_message()` também fica disponível a partir de `close()`. Descartar o último manipulador solicita o encerramento e interrompe a leitura.

Quando a fila de eventos de binlog está cheia, o worker cede a execução até que um leitor libere espaço. Os eventos mantêm sua ordem de rede. No interpretador, ler de um socket de servidor ocioso ainda pode ocupar a thread submissora.

## Álgebra de conjuntos GTID e replicação com retomada por deslocamento {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (reexportado de `core.database.mysql`)
implementa análise canônica de conjuntos GTID do MySQL, formatação, álgebra de
conjuntos e serialização binária de rede para `COM_BINLOG_DUMP_GTID` e eventos
`ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Análise estrita: retorna DbError para UUIDs ou intervalos malformados
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Item | Assinatura / Métodos | Observações |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Intervalo inclusivo em memória `[start, end]` (`end >= start`); traduzido para semiaberto `[start, end + 1)` na rede binária |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Intervalos ordenados, não sobrepostos e maximamente mesclados por UUID de origem |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Conjunto canônico ordenado por UUID com álgebra de conjuntos completa |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Faz ida e volta da forma textual `uuid:1-100:200` do MySQL; sinaliza `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` e `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Reexportado como `encode_gtid_wire` / `decode_gtid_wire` para payloads binários de `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Posição inicial estruturada consumida por `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` e `BinlogConfig.from_gtid` |

Prefira `BinlogConfig.try_from_gtid_text(server_id, text)` ou
`BinlogConfig.from_gtid_set(server_id, set)` ao carregar checkpoints do
armazenamento durável; `BinlogConfig.from_gtid` recorre silenciosamente a um
`GtidSet` vazio em caso de erro de análise.

## Limitações atuais {#current-limitations}

* Com `MtmDisable`, o fluxo lê e escreve TCP diretamente. Uma atualização para
  TLS consome a conexão. Conexões criptografadas requerem um provedor de
  runtime para o handshake e operações de registro.
* Detecção de topologia de replicação em grupo e roteamento de leitura
  primário/secundário não estão implementados.

Veja também: [stdlib → database](./database.md) para a superfície
entre fornecedores, e
[stdlib → database (postgres)](./database-postgres.md) para a
implementação irmã.
