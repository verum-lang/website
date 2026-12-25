---
sidebar_position: 22
title: redis
description: "Subsistema Redis multiúso — cliente RESP3 + comandos + pub/sub + streams + transações + scripting."
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/pt-br/docs/stdlib/redis"
---

# `core.redis` — Subsistema Redis multiúso {#core-redis-multi-purpose-redis-subsystem}

O cliente Redis envia comandos RESP2 e RESP3 sobre TCP. A biblioteca
padrão fornece auxiliares de comando para caches, pub/sub, streams,
transações e scripting.

## Composição arquitetural {#architectural-composition}

O módulo de protocolo codifica comandos e decodifica respostas. O cliente usa
um semáforo para limitar requisições simultâneas e um pool de conexões TCP ociosas.
Cada comando ou pipeline mantém uma permissão até sua resposta final. Uma falha
de leitura, escrita ou decodificação no socket descarta a conexão e libera sua
permissão. A próxima requisição pode abrir uma nova conexão.

**Compõe-se sobre** subsistemas inferiores da biblioteca padrão:

| Dependência | O que fornece |
|---|---|
| `core.net.tcp` | Transporte |
| `core.async` | Concorrência |
| `core.sync.{rwlock, semaphore}` | Primitivos de pool |

Zero novos primitivos de baixo nível — toda preocupação de protocolo delega
ao subsistema canônico.

## Organização dos arquivos {#layout}

| Arquivo | O que contém |
|---|---|
| `protocol.vr` | Enquadramento RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Wrappers tipados sobre o conjunto comum de comandos |
| `pubsub.vr` | `PubSubMessage`, `publish` + laços de assinante |
| `transaction.vr` | `TxResult`, scripting MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Modelo de protocolo RESP {#resp-protocol-model}

```verum
// RESP3, não RESP2: dezesseis braços, e a nulidade é sua própria variante
// em vez de um `Maybe` dentro da carga útil.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (_ no final)
    | Integer(Int)                        // ":42"
    | BulkString(List<Byte>)              // "$N\r\n..."
    | NullBulk                            // "$-1"
    | NullArray                           // "*-1"
    | Array(List<RespValue>)              // "*N\r\n..."
    | Boolean(Bool)                       // "#t" / "#f"
    | Double(Float)                       // ","
    | BigNumber(Text)                     // "("
    | BulkError { code: Text, message: Text }
    | VerbatimString { format: Text, content: Text }
    | MapValue(List<(RespValue, RespValue)>)
    | SetValue(List<RespValue>)
    | Push(List<RespValue>)               // fora de banda, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // carrega o byte ofensivo
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` implementa `PartialEq`. Duas respostas comparam como iguais quando suas variantes correspondem e suas cargas úteis comparam como iguais. Arrays, conjuntos e mapas comparam suas entradas armazenadas em ordem. Um `Double` com carga útil NaN compara como desigual a si mesmo, inclusive dentro de respostas aninhadas.

Dois nomes carregam um sublinhado no final — `Error_` e `Nil_` — porque
as formas simples colidem com o prelúdio.

A nulidade é uma variante, não um `Maybe` na carga útil: `NullBulk` e
`NullArray` são distintos de um `BulkString` ou `Array` vazio, o que é
uma distinção que o Redis faz e `Maybe<List<Byte>>` achataria.

Cada erro de análise sintática nomeia o que viu. `InvalidPrefix` carrega o byte,
`TooDeep` e `TooLarge` carregam tanto o valor quanto o limite — assim o
chamador relata a falha sem reler o quadro. Não há `InvalidFrame` genérico
e não há `IntegerOverflow`.

O decodificador é seguro para dados binários: `BulkString` armazena `List<Byte>` e
preserva cargas úteis não UTF-8 byte a byte. A conversão UTF-8 ocorre na
fronteira de comando da camada superior.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", um campo
    username:           Maybe<Text>,
    password:           Maybe<Text>,
    db:                 Int { >= 0, <= 15 },
    pool_size:          Int { >= 1, <= 1024 },
    command_timeout_ms: Int { >= 1 },
    connect_timeout_ms: Int { >= 1 },
    tls:                Bool,
    cluster_mode:       Bool,
    max_redirects:      Int { >= 1, <= 32 },
    client_name:        Maybe<Text>,
};

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>;
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>;
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` fornece um orçamento único de conexão entre os
endpoints resolvidos. `command_timeout_ms` define os tempos limite de leitura
e escrita do socket bloqueante individualmente. Um pipeline pode abranger várias leituras.

Use `redis://` para o transporte TCP. Uma URL `rediss://` ou `tls = true`
retorna um erro de rede antes que o cliente abra um socket ou transmita
credenciais. O cliente negocia RESP3 com `HELLO 3`. Um servidor que informe
que `HELLO` é um comando desconhecido aciona a autenticação RESP2. Uma
rejeição de autenticação é retornada ao chamador.

Com `cluster_mode` habilitado, `exec` relata uma resposta `MOVED` ou `ASK`
do servidor como `RedisError.Backend`. O chamador escolhe se deve segui-la.
Um `RedisError.RedirectLoop` carrega a contagem pública `hops`. Um
`RedisError.TypeMismatch` carrega os nomes de tipo públicos `expected` e `found`.
A configuração padrão conecta-se a `127.0.0.1:6379`, seleciona o banco de dados
0 e permite 16 comandos simultâneos. Ambas as configurações de tempo limite têm padrão
de 5000 milissegundos.

## Superfície de execução de comandos {#command-execution-surface}

| Função | Finalidade |
|---|---|
| `exec(client, args)` | Argumentos de texto e uma resposta `RespValue` decodificada |
| `exec_bytes(client, args)` | Argumentos binários como `List<List<Byte>>` e uma resposta `RespValue` decodificada |
| `exec_pipeline(client, batches)` | Respostas `List<RespValue>` ordenadas em uma conexão do pool |

Os wrappers tipados em `commands.vr` são o ponto de entrada
recomendado — eles encapsulam a formatação de argumentos e a análise de respostas
para o conjunto comum de comandos (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`,
etc.). Desça para `exec` bruto apenas quando precisar de um comando ainda
não encapsulado ou de um formato de resposta fora do padrão.

## Streams (fila de eventos) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| função | parâmetros | retorno |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


A semântica de streams corresponde ao Redis 5+: registro apenas de acréscimo
indexado por stream, confirmação de grupo de consumidores, `MKSTREAM` opcional na
primeira criação de grupo. Os métodos tipados `xread` / `xreadgroup` bloqueiam no
socket subjacente até uma resposta ou tempo limite do socket. Os chamadores fazem `await` do resultado.

## Pub/Sub {#pub-sub}

```verum
// Um tipo soma, não um registro: o fluxo carrega confirmações de
// subscribe/unsubscribe junto com as cargas úteis, e um consumidor deve
// fazer correspondência para saber o que recebeu.
public type PubSubMessage is
    | Message  { channel: Text, payload: List<Byte> }
    | PMessage { pattern: Text, channel: Text, payload: List<Byte> }
    | Subscribed    { channel: Text, total_subscriptions: Int }
    | Unsubscribed  { channel: Text, total_subscriptions: Int }
    | PSubscribed   { pattern: Text, total_subscriptions: Int }
    | PUnsubscribed { pattern: Text, total_subscriptions: Int };

public async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

A assinatura consome de `RedisClient` por meio de uma conexão dedicada
(separada do pool de comandos — a semântica pub/sub do Redis exige que
a conexão permaneça em modo de assinatura até UNSUBSCRIBE).

## Transações {#transactions}

`MULTI` / `EXEC` via `transaction.run_simple`, reexportado de
`core.redis` sob o nome **`transaction_run`** — esse apelido é o que um
`mount core.redis.{...}` enxerga. Ele responde com um `TxResult`. Para
concorrência otimista (CAS baseado em WATCH), desça para `exec` bruto e
orquestre manualmente — não existe wrapper tipado.

## Scripting (Lua) {#scripting-lua}

```verum
// Todas as cinco são `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Ciclo padrão SCRIPT LOAD / EVALSHA; o SHA do script é
retornado por `script_load` e consumido por `evalsha` para o
caminho rápido otimizado.

## Status {#status}

| Arquivo | Status |
|---|---|
| `protocol.vr` | **regression-only** — enquadramento RESP2 + RESP3 completo — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | Transporte TCP, comandos em pool e pipelines |
| `commands.vr` | **undocumented** — comandos comuns encapsulados; cauda longa a definir — sem suíte de conformidade ainda |
| `pubsub.vr` | **unverified** — publish + laços de assinante — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC encapsulado; CAS baseado em WATCH a definir — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — superfície completa XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — superfície completa SCRIPT LOAD/EVAL/EVALSHA — sem suíte de conformidade ainda |

## Integração com `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` é o adaptador de cache abstrato que
reexpõe um subconjunto de `core.redis` através do protocolo `CacheBackend`.
Mesma disciplina de composição de qualquer outro adaptador —
delega a `core.redis` para questões de nível de protocolo e expõe
apenas métodos no formato `CacheBackend` para cima.
