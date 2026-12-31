---
sidebar_position: 22
title: redis
description: Cliente Redis multiúso no Anel 5 — codec RESP2/RESP3, cliente TCP em pool com construtores fluentes RedisConfig, 46 comandos tipados, Streams, publicação Pub/Sub, transações MULTI/EXEC e scripting Lua.
status: partial
status_detail: "Codificação e decodificação de rede RESP2/RESP3 em todas as 16 variantes de RespValue, além dos tipos PubSubMessage, StreamEntry e TxResult, são cobertas no interpretador em core-tests/redis/{protocol,codec,pubsub,stream,transaction}; integração com servidor TCP ao vivo e paridade AOT nativa continuam sendo acompanhadas."
locale: "pt-br"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/pt-br/docs/stdlib/redis"
---

# `core.redis` — Cliente Redis multiúso {#core-redis-multi-purpose-redis-client}

`core.redis` é um cliente Redis multiúso no **Anel 5 (`domain`)** que fala RESP3 (com fallback automático para RESP2) sobre TCP (`core.net.tcp`). Ele combina um pool de conexões limitado por semáforo com invólucros tipados para strings, chaves/TTLs, listas, hashes, conjuntos, conjuntos ordenados, streams, publicação pub/sub, transações `MULTI`/`EXEC` em pipeline e scripting Lua no lado do servidor.

## Escolhendo uma API Redis {#choosing-a-redis-api}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Cache chave/valor agnóstico de backend com TTLs e contadores | [`core.cache`](/pt-br/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Configuração de TCP em pool, fallback `HELLO 3` / RESP2, chamadas diretas `exec` / `exec_bytes` e lotes em pipeline | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Strings tipadas, chaves/TTL, listas, hashes, conjuntos, conjuntos ordenados e administração de servidor (46 invólucros) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, etc. | `core.redis.commands` |
| Logs de eventos somente de acréscimo, grupos de consumidores e confirmações | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Blocos atômicos `MULTI`/`EXEC`, publicação Pub/Sub ou scripts Lua no lado do servidor | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Enquadramento e decodificação de rede RESP2/RESP3 diretos sem um socket ativo | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Início rápido {#quick-start}

### Configuração pura do cliente e codificador RESP3 (executável sem um servidor) {#pure-redis-config-and-resp3}

```verum
mount core.redis.{redis_config_default};
mount core.redis.protocol.{RespValue, encode};

fn main() {
    let cfg = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(2)
        .with_pool_size(16)
        .with_client_name("orders-worker");
    assert_eq(*cfg.address(), "127.0.0.1:6379");

    let wire = encode(&RespValue.SimpleString("PONG"));
    assert_eq(wire.len(), 7);
    print(f"redis ok: addr={cfg.address()}, pong={wire.len()}B\n");
}
```

### Contador assíncrono e pipeline sobre um servidor Redis em execução {#async-counter-and-pipeline}

```verum
mount core.redis.{
    RedisConfig, RedisError, connect, exec_pipeline, redis_config_default,
};
mount core.redis.commands as cmd;

async fn counter_and_pipeline() -> Result<Int, RedisError> {
    let cfg: RedisConfig = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(0)
        .with_pool_size(16)
        .with_client_name("orders-worker");

    let client = connect(cfg).await?;
    cmd.ping(&client).await?;

    cmd.set_ex(&client, &"session:1", "ready".as_bytes(), 60).await?;
    let val = cmd.get_text(&client, &"session:1").await?;
    assert_eq(val, Maybe.Some("ready"));

    // Envia múltiplos comandos em uma única ida e volta em uma conexão do pool.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Organização dos módulos {#module-layout}

| Módulo | Conteúdo |
| --- | --- |
| `core.redis` | Reexportações na raiz: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Codec de rede RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Cliente TCP em pool, `RedisConfig` + construtores fluentes, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 invólucros `async` tipados de comandos cobrindo strings, chaves/TTL, listas, hashes, conjuntos, conjuntos ordenados e administração de servidor. |
| `core.redis.stream` | `StreamEntry` (com acessores `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | ADT `PubSubMessage` e `publish`. |
| `core.redis.transaction` | `TxResult` e `run_simple` (reexportado na raiz como `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Configuração do cliente e pool de conexões {#client-configuration-and-connection-pool}

`RedisConfig` armazena todos os campos privadamente e deriva `Clone` e `Debug`. Comece a partir de `redis_config_default()` (conectando-se a `127.0.0.1:6379`, banco `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`, `max_redirects = 6`) e encadeie os construtores fluentes `with_*`:

| Construtor / Método | Assinatura | Notas |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Configuração padrão canônica de nó único. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Define o endpoint `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Nome de usuário ACL opcional do Redis 6+. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Senha `AUTH` opcional. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Banco lógico selecionado via `SELECT` após o handshake. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Máximo de comandos/pipelines simultâneos (permissões do semáforo). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Timeout de leitura e escrita por socket em milissegundos. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Orçamento de timeout de conexão TCP em milissegundos. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Atualmente rejeitado com `RedisError.Network` antes de abrir um socket (transporte TLS ainda não conectado). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Expõe respostas `MOVED` / `ASK` como `RedisError.Backend` para tratamento pelo chamador. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Nome de cliente enviado com `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Toma emprestada a string `"host:port"` configurada. |

### Conexão e execução de baixo nível {#connecting-and-low-level-execution}

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Abre uma conexão TCP inicial, negocia `HELLO 3` (recorrendo a `AUTH` RESP2 se `HELLO` for desconhecido), seleciona `db` não zero e inicializa o pool LIFO. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Analisa `redis://[user[:pass]@]host:port[/db]` (`db` em `0..=15`). `rediss://` define `tls = true` e falha com `RedisError.Network` antes de conectar. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Executa um comando com argumentos de texto em uma conexão do pool. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Execução de comando único segura para dados binários. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Escreve todos os `commands` e lê todas as respostas em ordem em uma conexão do pool. |

Cada chamada `exec`, `exec_bytes` ou `exec_pipeline` adquire uma permissão do semáforo para toda a sua viagem de ida e volta; em caso de falha de E/S de socket ou decodificação, a conexão é descartada em vez de devolvida ao pool e sua permissão é liberada.

### `RedisError` {#rediserror}

`RedisError` implementa `Display`, `Debug`, `Clone`, `PartialEq` e `Eq`: `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }` e `Backend(Text)`.

## Comandos tipados (`core.redis.commands`) {#typed-commands-core-redis-commands}

Todas as 46 funções de comando em `core.redis.commands` são `pub async fn` recebendo `client: &RedisClient` como primeiro parâmetro e retornando `Result<T, RedisError>`. Mutações seguras para binário recebem `&[Byte]`, `&[List<Byte>]` ou `&[(Text, List<Byte>)]` (para `mset`) e passam por `exec_bytes`.

### Strings (16 funções) {#strings-16-functions}

| Função | Parâmetros (após `client`) | Retorno `T` |
| --- | --- | --- |
| `get` | `key: &Text` | `Maybe<List<Byte>>` |
| `get_text` | `key: &Text` | `Maybe<Text>` |
| `set` | `key: &Text, value: &[Byte]` | `()` |
| `set_ex` | `key: &Text, value: &[Byte], ttl_seconds: Int` | `()` |
| `set_px` | `key: &Text, value: &[Byte], ttl_ms: Int` | `()` |
| `set_nx` | `key: &Text, value: &[Byte]` | `Bool` |
| `del` | `keys: &[Text]` | `Int` |
| `exists` | `keys: &[Text]` | `Int` |
| `incr` | `key: &Text` | `Int` |
| `incr_by` | `key: &Text, delta: Int` | `Int` |
| `decr` | `key: &Text` | `Int` |
| `append` | `key: &Text, value: &[Byte]` | `Int` |
| `strlen` | `key: &Text` | `Int` |
| `mget` | `keys: &[Text]` | `List<Maybe<List<Byte>>>` |
| `mset` | `pairs: &[(Text, List<Byte>)]` | `()` |
| `getdel` | `key: &Text` | `Maybe<List<Byte>>` |

### Chaves e TTL (9 funções) {#keys-and-ttl-9-functions}

| Função | Parâmetros (após `client`) | Retorno `T` |
| --- | --- | --- |
| `expire` | `key: &Text, seconds: Int` | `Bool` |
| `pexpire` | `key: &Text, millis: Int` | `Bool` |
| `persist` | `key: &Text` | `Bool` |
| `ttl` | `key: &Text` | `Int` |
| `pttl` | `key: &Text` | `Int` |
| `type_of` | `key: &Text` | `Text` |
| `rename` | `src: &Text, dst: &Text` | `()` |
| `unlink` | `keys: &[Text]` | `Int` |
| `scan` | `cursor: Int, match_pattern: Maybe<&Text>, count: Maybe<Int>` | `(Int, List<Text>)` |

### Listas (6 funções) {#lists-6-functions}

| Função | Parâmetros (após `client`) | Retorno `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Hashes (5 funções) {#hashes-5-functions}

| Função | Parâmetros (após `client`) | Retorno `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Conjuntos (4 funções) {#sets-4-functions}

| Função | Parâmetros (após `client`) | Retorno `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Conjuntos ordenados (3 funções) {#sorted-sets-3-functions}

| Função | Parâmetros (após `client`) | Retorno `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Servidor e administração (3 funções) {#server-and-admin-3-functions}

| Função | Parâmetros (após `client`) | Retorno `T` |
| --- | --- | --- |
| `ping` | *(nenhum)* | `()` |
| `flushdb` | *(nenhum)* | `()` |
| `dbsize` | *(nenhum)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` deriva `Eq`, `Clone` e `Debug`, declara os campos públicos `id: Text` e `fields: List<(Text, List<Byte>)>` e também expõe acessores somente leitura:

- `entry.id(&self) -> &Text` — ID de stream atribuído pelo servidor (por exemplo `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — pares campo/valor na ordem de inserção.

| Função | Assinatura exata | Descrição |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Anexa uma entrada; passe `id = &"*"` para IDs atribuídos pelo servidor. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Lê entradas históricas entre `start` e `end` (por exemplo `"-"` até `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Lê um ou mais pares `(stream_name, last_id)`; retorna uma lista vazia em timeout/resposta nula. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Cria um grupo de consumidores, opcionalmente criando o stream (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Consome entradas `(stream_name, id_or_">")` como `consumer` em `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Confirma o processamento dos IDs de entrada; retorna a contagem confirmada. |

### Exemplo de grupo de consumidores em Streams {#streams-consumer-group-example}

```verum
mount core.redis.{
    RedisClient, RedisError, xack, xadd, xgroup_create, xreadgroup,
};

async fn process_one_event(client: &RedisClient) -> Result<(), RedisError> {
    xgroup_create(client, &"events", &"workers", &"0", true).await?;

    let fields: List<(Text, List<Byte>)> = [
        ("kind", "order.created".as_bytes().to_list()),
        ("order_id", "42".as_bytes().to_list()),
    ];
    let _msg_id = xadd(client, &"events", &"*", fields.as_slice()).await?;

    let streams: List<(Text, Text)> = [("events", ">")];
    let batches = xreadgroup(
        client, &"workers", &"worker-1", streams.as_slice(),
        Maybe.Some(10), Maybe.Some(1000),
    ).await?;

    let mut ack_ids: List<Text> = List.new();
    for (_stream, entries) in batches.iter() {
        for entry in entries.iter() {
            assert(!entry.fields().is_empty());
            ack_ids.push(entry.id().clone());
        }
    }
    let _ = xack(client, &"events", &"workers", ack_ids.as_slice()).await?;
    Result.Ok(())
}
```

## Pub/Sub (`core.redis.pubsub`) {#pub-sub-core-redis-pubsub}

`core.redis.pubsub` define o tipo soma `PubSubMessage` e a função `publish`:

```verum
@derive(Eq, Clone, Debug)
public type PubSubMessage is
    | Message { public channel: Text, public payload: List<Byte> }
    | PMessage { public pattern: Text, public channel: Text, public payload: List<Byte> }
    | Subscribed { public channel: Text, public total_subscriptions: Int }
    | Unsubscribed { public channel: Text, public total_subscriptions: Int }
    | PSubscribed { public pattern: Text, public total_subscriptions: Int }
    | PUnsubscribed { public pattern: Text, public total_subscriptions: Int };

pub async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

`publish` envia um comando `PUBLISH` seguro para binário e retorna o número de assinantes que receberam a mensagem.

:::warning{title="Apenas publicador — sem laço de assinante"}
`core.redis.pubsub` atualmente expõe apenas `publish` e o tipo `PubSubMessage`. Um laço `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` em conexão dedicada não está implementado, e o `RedisClient` em pool ignora quadros `RespValue.Push(_)` fora de banda durante leituras normais de requisição/resposta.
:::

## Transações (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — reexportado de `core.redis` como **`transaction_run`** — envia `WATCH` opcional, `MULTI`, todos os comandos enfileirados e `EXEC` como um único lote em pipeline em uma única conexão do pool:

```verum
@derive(Clone, Debug)
public type TxResult is
    | Committed(List<RespValue>)
    | Aborted;

pub async fn run_simple(
    client:      &RedisClient,
    watch_keys:  &[Text],
    queued_cmds: &List<List<Text>>,
) -> Result<TxResult, RedisError>;
```

`TxResult` implementa `Clone`, `Debug`, `PartialEq` e `Eq`. Como `run_simple` envia `WATCH`, `MULTI`, comandos e `EXEC` juntos em pipeline, ele não permite ler valores intermediários entre `WATCH` e `MULTI`. Para laços interativos de comparação e troca (compare-and-swap), use scripting Lua (`eval` / `evalsha`) para atomicidade em uma única ida e volta.

## Scripting Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Todos os cinco auxiliares são `async` e reexportados em `core.redis`:

| Função | Assinatura exata | Descrição |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Carrega um script Lua no cache do servidor e retorna seu resumo hexadecimal SHA-1. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Avalia `source` no servidor com `KEYS` e `ARGV` seguro para binário. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Executa um script carregado anteriormente pelo resumo SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Verifica se `sha` está em cache no servidor. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Limpa o cache de scripts do lado do servidor. |

## Codec de rede RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` modela todas as 16 formas de quadro RESP2/RESP3 como `RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)` e `Nil_`.

`Error_` e `Nil_` carregam sublinhados finais para evitar colisões com o prelúdio. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) e `Nil_` (`_\r\n`) permanecem distintos de `BulkString` / `Array` vazios.

- **Codificação:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Decodificação:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` deriva `Clone` e `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` e `Cursor.remaining_bytes(&self) -> List<Byte>`. Limita a profundidade de aninhamento a 64 e strings bulk a 512 MiB.
- **`RespError` (8 variantes, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Status {#status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) e [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — viagens de ida e volta completas de codificação/decodificação RESP2/RESP3 nas 16 variantes, codificação de comandos, `Cursor` em pipeline e cobertura de `RespError` no interpretador. |
| `client.vr` | **undocumented** | Transporte TCP, handshake RESP3/RESP2, pool de conexões LIFO limitado por semáforo e pipelining. |
| `commands.vr` | **undocumented** | 46 invólucros tipados de comando em strings, chaves, listas, hashes, conjuntos, conjuntos ordenados e administração de servidor. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — variantes de `PubSubMessage` e superfície de `publish` cobertas no interpretador. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` e superfície de `run_simple` em pipeline (`transaction_run`) cobertas no interpretador. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — acessores de `StreamEntry` e superfície de comandos de stream cobertos no interpretador. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` e `script_flush`. |

## Veja também {#see-also}

- [`core.cache`](/pt-br/docs/stdlib/cache) — abstração `CacheBackend` e `RedisCacheAdapter`.
- [`core.net`](/pt-br/docs/stdlib/net) — transporte `TcpStream` subjacente a `RedisClient`.
- [`core.sync`](/pt-br/docs/stdlib/sync) — primitivas `RwLock` e `Semaphore` que sustentam o pool de conexões.
- [`core.async`](/pt-br/docs/stdlib/async) — modelo de runtime assíncrono.
