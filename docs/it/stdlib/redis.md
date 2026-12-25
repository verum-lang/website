---
sidebar_position: 22
title: redis
description: "Sottosistema Redis multiuso — client RESP3 + comandi + pub/sub + stream + transazioni + scripting."
status: regression-only
locale: "it"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/it/docs/stdlib/redis"
---

# `core.redis` — Sottosistema Redis multiuso {#core-redis-multi-purpose-redis-subsystem}

Il client Redis invia comandi RESP2 e RESP3 su TCP. La libreria standard
fornisce helper per i comandi destinati a cache, pub/sub, stream, transazioni
e scripting.

## Composizione architetturale {#architectural-composition}

Il modulo del protocollo codifica i comandi e decodifica le risposte. Il client usa
un semaforo per limitare le richieste concorrenti e un pool di connessioni TCP inattive.
Ogni comando o pipeline mantiene un permesso fino alla risposta finale. Un errore di lettura,
scrittura o decodifica sul socket scarta la connessione e rilascia il relativo permesso.
La richiesta successiva può aprire una nuova connessione.

**Si compone sopra** i sottosistemi inferiori della stdlib:

| Dipendenza | Cosa fornisce |
|---|---|
| `core.net.tcp` | Trasporto |
| `core.async` | Concorrenza |
| `core.sync.{rwlock, semaphore}` | Primitive di pooling |

Zero nuove primitive di basso livello — ogni aspetto del protocollo delega
al sottosistema canonico.

## Struttura dei file {#layout}

| File | Contenuto |
|---|---|
| `protocol.vr` | Framing RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Wrapper tipizzati sul set di comandi comuni |
| `pubsub.vr` | `PubSubMessage`, `publish` + cicli di sottoscrizione |
| `transaction.vr` | `TxResult`, scripting MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Modello del protocollo RESP {#resp-protocol-model}

```verum
// RESP3, non RESP2: sedici varianti, e la nullità è una variante propria
// anziché un `Maybe` all'interno del payload.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (_ finale)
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
    | Push(List<RespValue>)               // fuori banda, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // trasporta il byte non valido
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` implementa `PartialEq`. Due risposte risultano uguali quando le rispettive varianti coincidono e i loro payload sono uguali. Array, insiemi e mappe confrontano i propri elementi memorizzati in ordine. Un `Double` con payload NaN risulta diverso da se stesso, anche all'interno di risposte annidate.

Due nomi portano un underscore finale — `Error_` e `Nil_` — perché
le forme nude entrano in collisione con il preludio.

La nullità è una variante, non un `Maybe` nel payload: `NullBulk` e
`NullArray` sono distinti da una `BulkString` o da un `Array` vuoto, una
distinzione che Redis effettua e che `Maybe<List<Byte>>` appiattirebbe.

Ogni errore di parsing nomina esattamente ciò che ha rilevato. `InvalidPrefix` trasporta il byte,
`TooDeep` e `TooLarge` trasportano sia il valore sia il limite — in modo che il
chiamante possa segnalare il fallimento senza rileggere il frame. Non esiste alcun caso generico
`InvalidFrame` né `IntegerOverflow`.

Il decodificatore è binary-safe: `BulkString` contiene `List<Byte>` e
preserva i payload non UTF-8 byte per byte. La conversione UTF-8 avviene al
confine dei comandi del livello superiore.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", un solo campo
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

`connect_timeout_ms` fornisce un unico budget di connessione attraverso gli
endpoint risolti. `command_timeout_ms` imposta individualmente i timeout di lettura e scrittura
del socket bloccante. Una pipeline può estendersi su più letture.

Usa `redis://` per il trasporto TCP. Un URL `rediss://` o `tls = true`
restituisce un errore di rete prima che il client apra un socket o trasmetta
le credenziali. Il client negozia RESP3 con `HELLO 3`. Un server che segnali
che `HELLO` è un comando sconosciuto attiva l'autenticazione RESP2. Un
rifiuto di autenticazione viene restituito al chiamante.

Con `cluster_mode` abilitato, `exec` segnala una risposta `MOVED` o `ASK` del server
come `RedisError.Backend`. Il chiamante sceglie se seguirla.
Un `RedisError.RedirectLoop` trasporta il campo pubblico `hops` con il conteggio dei salti. Un
`RedisError.TypeMismatch` trasporta i nomi dei tipi pubblici `expected` e `found`.
La configurazione predefinita si connette a `127.0.0.1:6379`, seleziona il database
0 e consente 16 comandi concorrenti. Entrambe le impostazioni di timeout hanno come valore predefinito
5000 millisecondi.

## Superficie di esecuzione dei comandi {#command-execution-surface}

| Funzione | Scopo |
|---|---|
| `exec(client, args)` | Argomenti testuali e una risposta `RespValue` decodificata |
| `exec_bytes(client, args)` | Argomenti binari come `List<List<Byte>>` e una risposta `RespValue` decodificata |
| `exec_pipeline(client, batches)` | Risposte ordinate `List<RespValue>` su una singola connessione del pool |

I wrapper tipizzati in `commands.vr` rappresentano il punto di ingresso
consigliato — incapsulano la formattazione degli argomenti e il parsing delle risposte per
il set di comandi comuni (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`,
ecc.). Scendi al livello di `exec` grezzo solo quando hai bisogno di un comando non
ancora incapsulato o di una forma di risposta non standard.

## Stream (coda di eventi) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| funzione | parametri | valore restituito |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


La semantica degli stream corrisponde a Redis 5+: log append-only con chiave per stream,
conferma dei gruppi di consumatori, `MKSTREAM` opzionale alla prima
creazione del gruppo. Le funzioni tipizzate `xread` / `xreadgroup` si bloccano sul
socket sottostante fino a una risposta o al timeout del socket. I chiamanti attendono il risultato con `await`.

## Pub/Sub {#pub-sub}

```verum
// Un tipo somma, non un record: lo stream trasporta le conferme di
// sottoscrizione/annullamento insieme ai payload, e un consumatore deve
// fare pattern matching su ciò che ha ricevuto.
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

La sottoscrizione consuma da `RedisClient` tramite una connessione dedicata
(separata dal pool dei comandi — la semantica pub/sub di Redis richiede che
la connessione rimanga in modalità subscribe fino a UNSUBSCRIBE).

## Transazioni {#transactions}

`MULTI` / `EXEC` tramite `transaction.run_simple`, riesportata da
`core.redis` con il nome **`transaction_run`** — questo alias è ciò che vede un
`mount core.redis.{...}`. Restituisce un `TxResult`. Per la concorrenza
ottimistica (CAS basato su WATCH), scendi a `exec` grezzo e coordina
manualmente — non esiste alcun wrapper tipizzato.

## Scripting (Lua) {#scripting-lua}

```verum
// Tutte e cinque sono `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Round-trip standard SCRIPT LOAD / EVALSHA; lo SHA dello script viene
restituito da `script_load` e consumato da `evalsha` per il
percorso veloce ottimizzato.

## Stato {#status}

| File | Stato |
|---|---|
| `protocol.vr` | **solo regressione** — framing RESP2 + RESP3 completo — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | Trasporto TCP, comandi in pool e pipeline |
| `commands.vr` | **non documentato** — comandi comuni incapsulati; coda lunga da definire — nessuna suite di conformità ancora presente |
| `pubsub.vr` | **non verificato** — publish + cicli di sottoscrizione — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **non verificato** — MULTI/EXEC incapsulato; CAS basato su WATCH da definire — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **non verificato** — superficie completa XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **non documentato** — superficie completa SCRIPT LOAD/EVAL/EVALSHA — nessuna suite di conformità ancora presente |

## Integrazione con `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` è l'adattatore di cache astratta che
riespone un sottoinsieme di `core.redis` tramite il protocollo `CacheBackend`.
Stessa disciplina di composizione di ogni altro adattatore —
delega a `core.redis` per gli aspetti a livello di protocollo ed espone
verso l'alto solo metodi conformi a `CacheBackend`.
