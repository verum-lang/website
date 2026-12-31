---
sidebar_position: 22
title: redis
description: Client Redis multiuso nell'Anello 5 — codec RESP2/RESP3, client TCP con pool e builder fluenti RedisConfig, 46 comandi tipizzati, Stream, pubblicazione Pub/Sub, transazioni MULTI/EXEC e scripting Lua.
status: partial
status_detail: "La codifica e decodifica wire RESP2/RESP3 su tutte e 16 le varianti di RespValue e i tipi PubSubMessage, StreamEntry e TxResult sono coperti sotto l'interprete in core-tests/redis/{protocol,codec,pubsub,stream,transaction}; l'integrazione con un server TCP attivo e la parità AOT nativa restano tracciate."
locale: "it"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/it/docs/stdlib/redis"
---

# `core.redis` — Client Redis multiuso {#core-redis-multi-purpose-redis-client}

`core.redis` è un client Redis multiuso nell'**Anello 5 (`domain`)** che
utilizza RESP3 (con fallback automatico a RESP2) su TCP (`core.net.tcp`).
Combina un pool di connessioni limitato da semaforo con wrapper tipizzati per
stringhe, chiavi/TTL, liste, hash, insiemi, insiemi ordinati, stream,
pubblicazione pub/sub, transazioni `MULTI`/`EXEC` in pipeline e scripting Lua
lato server.

## Scegliere un'API Redis {#choosing-a-redis-api}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Caching chiave/valore indipendente dal backend con TTL e contatori | [`core.cache`](/it/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Configurazione TCP con pool, fallback `HELLO 3` / RESP2, `exec` / `exec_bytes` grezzi e batch in pipeline | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Stringhe tipizzate, chiavi/TTL, liste, hash, insiemi, insiemi ordinati e amministrazione del server (46 wrapper) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, ecc. | `core.redis.commands` |
| Log di eventi append-only, gruppi di consumatori e conferme di ricezione | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Blocchi atomici `MULTI`/`EXEC`, pubblicazione Pub/Sub o script Lua lato server | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Framing e decodifica wire RESP2/RESP3 diretti senza un socket attivo | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Avvio rapido {#quick-start}

### Configurazione pura del client ed encoder RESP3 (eseguibile senza server) {#pure-redis-config-and-resp3}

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

### Contatore asincrono e pipeline su un server Redis attivo {#async-counter-and-pipeline}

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

    // Invia più comandi in un unico round-trip su una connessione in pool.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Struttura dei moduli {#module-layout}

| Modulo | Contenuto |
| --- | --- |
| `core.redis` | Riesportazioni alla radice: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Codec wire RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Client TCP con pool, `RedisConfig` + builder fluenti, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 wrapper tipizzati di comandi `async` per stringhe, chiavi/TTL, liste, hash, insiemi, insiemi ordinati e amministrazione del server. |
| `core.redis.stream` | `StreamEntry` (con accessor `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | ADT `PubSubMessage` e `publish`. |
| `core.redis.transaction` | `TxResult` e `run_simple` (riesportato alla radice come `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Configurazione del client e pool di connessioni {#client-configuration-and-connection-pool}

`RedisConfig` memorizza tutti i campi privatamente e deriva `Clone` e `Debug`.
Parti da `redis_config_default()` (che si connette a `127.0.0.1:6379`,
database `0`, `pool_size = 16`, `command_timeout_ms = 5_000`,
`connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`,
`max_redirects = 6`) e concatena i builder fluenti `with_*`:

| Builder / Metodo | Firma | Note |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Configurazione predefinita canonica a nodo singolo. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Imposta l'endpoint `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Nome utente ACL opzionale per Redis 6+. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Password `AUTH` opzionale. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | DB logico selezionato tramite `SELECT` dopo l'handshake. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Numero massimo di comandi/pipeline concorrenti (permessi del semaforo). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Timeout di lettura e scrittura per socket in millisecondi. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Budget di timeout per la connessione TCP in millisecondi. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Attualmente rifiutato con `RedisError.Network` prima di aprire un socket (il trasporto TLS non è ancora collegato). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Espone le risposte `MOVED` / `ASK` come `RedisError.Backend` per la gestione da parte del chiamante. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Nome client inviato con `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Prende in prestito la stringa `"host:port"` configurata. |

### Connessione ed esecuzione a basso livello {#connecting-and-low-level-execution}

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Apre una connessione TCP iniziale, negozia `HELLO 3` (ripiegando su RESP2 `AUTH` se `HELLO` è sconosciuto), seleziona un `db` diverso da zero e inizializza il pool LIFO. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Analizza `redis://[user[:pass]@]host:port[/db]` (`db` in `0..=15`). `rediss://` imposta `tls = true` e fallisce con `RedisError.Network` prima della connessione. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Esegue un comando con argomenti testuali su una connessione del pool. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Esecuzione binaria sicura di un singolo comando. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Scrive tutti i `commands` e legge tutte le risposte in ordine su una connessione del pool. |

Ogni chiamata `exec`, `exec_bytes` o `exec_pipeline` acquisisce un permesso
del semaforo per l'intero round-trip; in caso di errore di I/O su socket o di
decodifica, la connessione viene scartata anziché restituita al pool e il suo
permesso viene rilasciato.

### `RedisError` {#rediserror}

`RedisError` implementa `Display`, `Debug`, `Clone`, `PartialEq` ed `Eq`: `NotFound(Text)`, `Network(Text)`,
`Auth(Text)`, `InvalidReply(Text)`,
`TypeMismatch { public expected: Text, public found: Text }`,
`RedirectLoop { public hops: Int }` e `Backend(Text)`.

## Comandi tipizzati (`core.redis.commands`) {#typed-commands-core-redis-commands}

Tutte le 46 funzioni di comando in `core.redis.commands` sono `pub async fn`
che accettano `client: &RedisClient` come primo parametro e restituiscono
`Result<T, RedisError>`. Le mutazioni binarie sicure accettano `&[Byte]`,
`&[List<Byte>]` o `&[(Text, List<Byte>)]` (per `mset`) e instradano tramite `exec_bytes`.

### Stringhe (16 funzioni) {#strings-16-functions}

| Funzione | Parametri (dopo `client`) | Ritorno `T` |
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

### Chiavi e TTL (9 funzioni) {#keys-and-ttl-9-functions}

| Funzione | Parametri (dopo `client`) | Ritorno `T` |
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

### Liste (6 funzioni) {#lists-6-functions}

| Funzione | Parametri (dopo `client`) | Ritorno `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Hash (5 funzioni) {#hashes-5-functions}

| Funzione | Parametri (dopo `client`) | Ritorno `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Insiemi (4 funzioni) {#sets-4-functions}

| Funzione | Parametri (dopo `client`) | Ritorno `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Insiemi ordinati (3 funzioni) {#sorted-sets-3-functions}

| Funzione | Parametri (dopo `client`) | Ritorno `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Server e amministrazione (3 funzioni) {#server-and-admin-3-functions}

| Funzione | Parametri (dopo `client`) | Ritorno `T` |
| --- | --- | --- |
| `ping` | *(nessuno)* | `()` |
| `flushdb` | *(nessuno)* | `()` |
| `dbsize` | *(nessuno)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` deriva `Eq`, `Clone` e `Debug`, dichiara i campi pubblici
`id: Text` e `fields: List<(Text, List<Byte>)>`, ed espone inoltre accessor in sola lettura:

- `entry.id(&self) -> &Text` — ID dello stream assegnato dal server (ad esempio `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — coppie campo/valore nell'ordine di inserimento.

| Funzione | Firma esatta | Descrizione |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Accoda una voce; passa `id = &"*"` per ID assegnati dal server. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Legge le voci storiche tra `start` e `end` (ad esempio da `"-"` a `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Legge una o più coppie `(stream_name, last_id)`; restituisce una lista vuota in caso di timeout o risposta nil. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Crea un gruppo di consumatori, creando opzionalmente lo stream (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Consuma le voci `(stream_name, id_or_">")` come `consumer` in `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Conferma gli ID delle voci elaborate; restituisce il conteggio confermato. |

### Esempio di gruppo di consumatori Streams {#streams-consumer-group-example}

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

`core.redis.pubsub` definisce il tipo somma `PubSubMessage` e la funzione `publish`:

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

`publish` invia un comando `PUBLISH` binario sicuro e restituisce il numero di
sottoscrittori che hanno ricevuto il messaggio.

:::warning{title="Solo publisher — nessun ciclo di sottoscrizione"}
`core.redis.pubsub` espone attualmente solo `publish` e il tipo `PubSubMessage`.
Un ciclo `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` su connessione dedicata non
è implementato e il `RedisClient` con pool salta i frame `RespValue.Push(_)`
fuori banda durante le normali letture richiesta/risposta.
:::

## Transazioni (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — riesportata da `core.redis` come **`transaction_run`** — invia
un `WATCH` opzionale, `MULTI`, tutti i comandi accodati e `EXEC` come un unico
batch in pipeline su una singola connessione del pool:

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

`TxResult` implementa `Clone`, `Debug`, `PartialEq` ed `Eq`. Poiché `run_simple` invia in pipeline `WATCH`, `MULTI`, comandi ed `EXEC`
insieme, non consente di leggere valori intermedi tra `WATCH` e `MULTI`. Per
cicli interattivi compare-and-swap, usare lo scripting Lua (`eval` / `evalsha`)
per ottenere atomicità in un singolo round-trip.

## Scripting Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Tutti e cinque gli helper sono `async` e riesportati in `core.redis`:

| Funzione | Firma esatta | Descrizione |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Carica uno script Lua nella cache del server e restituisce il digest esadecimale SHA-1. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Valuta `source` lato server con `KEYS` e `ARGV` binario sicuro. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Esegue uno script caricato in precedenza tramite digest SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Verifica se `sha` è memorizzato nella cache sul server. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Svuota la cache degli script lato server. |

## Codec wire RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` modella tutte e 16 le forme di frame RESP2/RESP3 come
`RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`,
`Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`,
`NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`,
`BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`,
`VerbatimString { public format: Text, public content: Text }`,
`MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`,
`Push(List<RespValue>)` e `Nil_`.

`Error_` e `Nil_` portano un underscore finale per evitare collisioni con il
preludio. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) e `Nil_` (`_\r\n`)
restano distinti da `BulkString` / `Array` vuoti.

- **Codifica:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Decodifica:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` deriva `Clone` e `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` e `Cursor.remaining_bytes(&self) -> List<Byte>`. Limita la profondità di annidamento a 64 e le stringhe bulk a 512 MiB.
- **`RespError` (8 varianti, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) e [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — round-trip completi di codifica/decodifica RESP2/RESP3 su tutte e 16 le varianti, codifica di comandi, `Cursor` in pipeline e copertura di `RespError` sotto l'interprete. |
| `client.vr` | **undocumented** | Trasporto TCP, handshake RESP3/RESP2, pool di connessioni LIFO limitato da semaforo e pipelining. |
| `commands.vr` | **undocumented** | 46 wrapper tipizzati di comandi per stringhe, chiavi, liste, hash, insiemi, insiemi ordinati e amministrazione del server. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — varianti di `PubSubMessage` e superficie di `publish` coperti sotto l'interprete. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` e superficie di `run_simple` in pipeline (`transaction_run`) coperti sotto l'interprete. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — accessor di `StreamEntry` e superficie dei comandi stream coperti sotto l'interprete. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` e `script_flush`. |

## Vedi anche {#see-also}

- [`core.cache`](/it/docs/stdlib/cache) — astrazione `CacheBackend` e `RedisCacheAdapter`.
- [`core.net`](/it/docs/stdlib/net) — trasporto `TcpStream` sottostante a `RedisClient`.
- [`core.sync`](/it/docs/stdlib/sync) — primitive `RwLock` e `Semaphore` alla base del pool di connessioni.
- [`core.async`](/it/docs/stdlib/async) — modello di runtime asincrono.
