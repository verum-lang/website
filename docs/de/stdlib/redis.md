---
sidebar_position: 22
title: redis
description: "Universeller Redis-Client auf Ring 5 — RESP2/RESP3-Codec, gepoolter TCP-Client mit fließenden RedisConfig-Buildern, 46 typisierte Befehle, Streams, Pub/Sub-Veröffentlichung, MULTI/EXEC-Transaktionen und Lua-Scripting."
status: partial
status_detail: "RESP2-/RESP3-Wire-Kodierung und -Dekodierung über alle 16 RespValue-Varianten sowie die Typen PubSubMessage, StreamEntry und TxResult sind unter dem Interpreter über core-tests/redis/{protocol,codec,pubsub,stream,transaction} abgedeckt; Live-TCP-Server-Integration und native AOT-Parität bleiben nachverfolgt."
locale: "de"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/de/docs/stdlib/redis"
---

# `core.redis` — Universeller Redis-Client {#core-redis-multi-purpose-redis-client}

`core.redis` ist ein universeller Redis-Client auf **Ring 5 (domain)**, der
RESP3 (mit automatischem RESP2-Fallback) über TCP (`core.net.tcp`) spricht. Er
kombiniert einen semaphor-begrenzten Verbindungspool mit typisierten Wrappern
für Strings, Schlüssel/TTLs, Listen, Hashes, Sets, Sorted Sets, Streams,
Pub/Sub-Veröffentlichung, gepipelinete `MULTI`/`EXEC`-Transaktionen und
serverseitiges Lua-Scripting.

## Eine Redis-API wählen {#choosing-a-redis-api}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Backend-agnostisches Schlüssel-Wert-Caching mit TTLs und Zählern | [`core.cache`](/de/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Gepooltes TCP-Setup, `HELLO 3` / RESP2-Fallback, direktes `exec` / `exec_bytes` und gepipelinete Batches | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Typisierte Strings, Schlüssel/TTL, Listen, Hashes, Sets, Sorted Sets und Server-Administration (46 Wrapper) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan` usw. | `core.redis.commands` |
| Append-only-Ereignisprotokolle, Consumer Groups und Bestätigungen | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Atomare `MULTI`/`EXEC`-Blöcke, Pub/Sub-Veröffentlichung oder serverseitige Lua-Skripte | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Direktes RESP2/RESP3-Wire-Framing und -Dekodieren ohne Live-Socket | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Schnellstart {#quick-start}

### Reine Client-Konfiguration und RESP3-Encoder (ohne Server ausführbar) {#pure-redis-config-and-resp3}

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

### Asynchroner Zähler und Pipeline über einen Live-Redis-Server {#async-counter-and-pipeline}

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

    // Mehrere Befehle in einem einzigen Roundtrip über eine gepoolte Verbindung senden.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Modulaufbau {#module-layout}

| Modul | Inhalt |
| --- | --- |
| `core.redis` | Wurzel-Re-Exporte: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | RESP2/RESP3-Wire-Codec: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Gepoolter TCP-Client, `RedisConfig` + fließende Builder, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 typisierte `async`-Befehls-Wrapper für Strings, Schlüssel/TTL, Listen, Hashes, Sets, Sorted Sets und Server-Administration. |
| `core.redis.stream` | `StreamEntry` (mit `id()`- / `fields()`-Zugriffsmethoden), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | `PubSubMessage`-ADT und `publish`. |
| `core.redis.transaction` | `TxResult` und `run_simple` (an der Wurzel als `transaction_run` re-exportiert). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Client-Konfiguration und Verbindungspool {#client-configuration-and-connection-pool}

`RedisConfig` hält alle Felder privat und leitet `Clone` und `Debug` ab.
Beginnen Sie mit `redis_config_default()` (verbindet mit `127.0.0.1:6379`,
Datenbank `0`, `pool_size = 16`, `command_timeout_ms = 5_000`,
`connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`,
`max_redirects = 6`) und verketten Sie die fließenden `with_*`-Builder:

| Builder / Methode | Signatur | Hinweise |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Kanonische Standard-Konfiguration für Einzelknoten. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Endpunkt `"host:port"` setzen. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Optionaler ACL-Benutzername ab Redis 6. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Optionales `AUTH`-Passwort. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Logische DB, die nach dem Handshake per `SELECT` gewählt wird. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Maximale Anzahl gleichzeitiger Befehle/Pipelines (Semaphor-Permits). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Lese- und Schreib-Timeout pro Socket in Millisekunden. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | TCP-Verbindungs-Timeout-Budget in Millisekunden. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Wird derzeit vor Öffnen eines Sockets mit `RedisError.Network` abgelehnt (TLS-Transport ist noch nicht verdrahtet). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Gibt `MOVED`- / `ASK`-Antworten zur Behandlung durch den Aufrufer als `RedisError.Backend` zurück. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Client-Name, der mit `HELLO 3 ... SETNAME` gesendet wird. |
| `address` | `fn address(&self) -> &Text` | Konfigurierten `"host:port"`-String ausleihen. |

### Verbindungsaufbau und Low-Level-Ausführung {#connecting-and-low-level-execution}

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Öffnet eine anfängliche TCP-Verbindung, verhandelt `HELLO 3` (mit Fallback auf RESP2 `AUTH`, falls `HELLO` unbekannt ist), wählt bei Bedarf eine `db` ungleich null aus und initialisiert den LIFO-Pool. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Parst `redis://[user[:pass]@]host:port[/db]` (`db` in `0..=15`). `rediss://` setzt `tls = true` und schlägt vor Verbindungsaufbau mit `RedisError.Network` fehl. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Führt einen einzelnen Befehl mit Textargumenten auf einer gepoolten Verbindung aus. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Binärsichere Ausführung eines einzelnen Befehls. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Schreibt alle `commands` und liest alle Antworten in Reihenfolge auf einer gepoolten Verbindung. |

Jeder Aufruf von `exec`, `exec_bytes` oder `exec_pipeline` erwirbt ein
Semaphor-Permit für den gesamten Roundtrip; bei einem Socket-E/A- oder
Dekodierfehler wird die Verbindung verworfen, statt in den Pool zurückgekehrt,
und ihr Permit wird freigegeben.

### `RedisError` {#rediserror}

`RedisError` implementiert `Display`, `Debug`, `Clone`, `PartialEq` und `Eq`: `NotFound(Text)`,
`Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`,
`TypeMismatch { public expected: Text, public found: Text }`,
`RedirectLoop { public hops: Int }` und `Backend(Text)`.

## Typisierte Befehle (`core.redis.commands`) {#typed-commands-core-redis-commands}

Alle 46 Befehlsfunktionen in `core.redis.commands` sind `pub async fn`,
übernehmen `client: &RedisClient` als ersten Parameter und geben
`Result<T, RedisError>` zurück. Binärsichere Mutationen akzeptieren `&[Byte]`,
`&[List<Byte>]` oder `&[(Text, List<Byte>)]` (für `mset`) und laufen über
`exec_bytes`.

### Strings (16 Funktionen) {#strings-16-functions}

| Funktion | Parameter (nach `client`) | Rückgabe `T` |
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

### Schlüssel und TTL (9 Funktionen) {#keys-and-ttl-9-functions}

| Funktion | Parameter (nach `client`) | Rückgabe `T` |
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

### Listen (6 Funktionen) {#lists-6-functions}

| Funktion | Parameter (nach `client`) | Rückgabe `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Hashes (5 Funktionen) {#hashes-5-functions}

| Funktion | Parameter (nach `client`) | Rückgabe `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Sets (4 Funktionen) {#sets-4-functions}

| Funktion | Parameter (nach `client`) | Rückgabe `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Sortierte Mengen / Sorted Sets (3 Funktionen) {#sorted-sets-3-functions}

| Funktion | Parameter (nach `client`) | Rückgabe `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Server und Administration (3 Funktionen) {#server-and-admin-3-functions}

| Funktion | Parameter (nach `client`) | Rückgabe `T` |
| --- | --- | --- |
| `ping` | *(keine)* | `()` |
| `flushdb` | *(keine)* | `()` |
| `dbsize` | *(keine)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` leitet `Eq`, `Clone` und `Debug` ab, deklariert die öffentlichen
Felder `id: Text` und `fields: List<(Text, List<Byte>)>` und stellt zudem
schreibgeschützte Zugriffsmethoden bereit:

- `entry.id(&self) -> &Text` — vom Server zugewiesene Stream-ID (zum Beispiel `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — Feld-/Wertpaare in Einfügereihenfolge.

| Funktion | Exakte Signatur | Beschreibung |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Eintrag anhängen; übergeben Sie `id = &"*"` für serverseitig vergebene IDs. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Historische Einträge zwischen `start` und `end` lesen (zum Beispiel `"-"` bis `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Ein oder mehrere Paare `(stream_name, last_id)` lesen; liefert bei Timeout oder Nil-Antwort eine leere Liste. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Consumer Group anlegen und optional den Stream erzeugen (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Einträge `(stream_name, id_or_">")` als `consumer` in `group` konsumieren. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Verarbeitete Eintrags-IDs bestätigen; gibt die Anzahl der bestätigten Einträge zurück. |

### Streams-Consumer-Group-Beispiel {#streams-consumer-group-example}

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

`core.redis.pubsub` definiert den Summentyp `PubSubMessage` und die Funktion
`publish`:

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

`publish` sendet einen binärsicheren `PUBLISH`-Befehl und gibt die Anzahl der
Abonnenten zurück, die die Nachricht erhalten haben.

:::warning{title="Nur Publisher — keine Subscriber-Schleife"}
`core.redis.pubsub` stellt derzeit nur `publish` und den Typ `PubSubMessage`
bereit. Eine `Subscriber`- / `SUBSCRIBE`- / `PSUBSCRIBE`-Schleife auf einer
dedizierten Verbindung ist nicht implementiert, und der gepoolte `RedisClient`
überspringt Out-of-Band-`RespValue.Push(_)`-Frames bei regulären
Anfrage-/Antwort-Lesevorgängen.
:::

## Transaktionen (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — aus `core.redis` als **`transaction_run`** re-exportiert —
sendet optional `WATCH`, `MULTI`, alle eingereihten Befehle und `EXEC` als einen
einzigen Pipeline-Stapel über eine einzige gepoolte Verbindung:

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

`TxResult` implementiert `Clone`, `Debug`, `PartialEq` und `Eq`. Da `run_simple` `WATCH`, `MULTI`, die Befehle und `EXEC` gemeinsam pipelinet,
lässt sich zwischen `WATCH` und `MULTI` kein Zwischenwert lesen. Für
interaktive Compare-and-Swap-Schleifen verwenden Sie Lua-Scripting (`eval` /
`evalsha`) für Atomarität innerhalb eines einzelnen Roundtrips.

## Lua-Scripting (`core.redis.script`) {#lua-scripting-core-redis-script}

Alle fünf Hilfsfunktionen sind `async` und in `core.redis` re-exportiert:

| Funktion | Exakte Signatur | Beschreibung |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Lädt ein Lua-Skript in den Server-Cache und gibt dessen SHA-1-Hex-Digest zurück. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Wertet `source` serverseitig mit `KEYS` und binärsicheren `ARGV` aus. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Führt ein zuvor geladenes Skript über seinen SHA-1-Digest aus. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Prüft, ob `sha` auf dem Server zwischengespeichert ist. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Leert den serverseitigen Skript-Cache. |

## RESP2- / RESP3-Wire-Codec (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` modelliert alle 16 RESP2-/RESP3-Frame-Formen als
`RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`,
`Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`,
`NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`,
`BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`,
`VerbatimString { public format: Text, public content: Text }`,
`MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`,
`Push(List<RespValue>)` und `Nil_`.

`Error_` und `Nil_` tragen nachgestellte Unterstriche, um Kollisionen mit dem
Präludium zu vermeiden. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) und
`Nil_` (`_\r\n`) bleiben von leeren `BulkString` / `Array` unterschieden.

- **Kodieren:** `encode(&RespValue) -> List<Byte>`,
  `encode_command(&List<List<Byte>>) -> List<Byte>`,
  `encode_command_text(&[Text]) -> List<Byte>`.
- **Dekodieren:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` leitet
  `Clone` und `Debug` ab), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>`
  und `Cursor.remaining_bytes(&self) -> List<Byte>`. Begrenzt
  Verschachtelungstiefe auf 64 und Bulk-Strings auf 512 MiB.
- **`RespError` (8 Varianten, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`,
  `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`,
  `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`,
  `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) und [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — vollständige RESP2-/RESP3-Kodierungs-/Dekodierungs-Round-Trips über alle 16 Varianten, Befehlskodierung, gepipelinetes `Cursor` und `RespError`-Abdeckung unter dem Interpreter. |
| `client.vr` | **undocumented** | TCP-Transport, RESP3/RESP2-Handshake, semaphor-begrenzter LIFO-Verbindungspool und Pipelining. |
| `commands.vr` | **undocumented** | 46 typisierte Befehls-Wrapper über Strings, Schlüssel, Listen, Hashes, Sets, Sorted Sets und Server-Administration. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — `PubSubMessage`-Varianten und `publish`-Oberfläche unter dem Interpreter abgedeckt. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` und gepipelinete `run_simple`-(`transaction_run`-)Oberfläche unter dem Interpreter abgedeckt. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — `StreamEntry`-Zugriffsmethoden und Stream-Befehlsoberfläche unter dem Interpreter abgedeckt. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` und `script_flush`. |

## Siehe auch {#see-also}

- [`core.cache`](/de/docs/stdlib/cache) — `CacheBackend`-Abstraktion und `RedisCacheAdapter`.
- [`core.net`](/de/docs/stdlib/net) — `TcpStream`-Transport unter `RedisClient`.
- [`core.sync`](/de/docs/stdlib/sync) — `RwLock`- und `Semaphore`-Primitive hinter dem Verbindungspool.
- [`core.async`](/de/docs/stdlib/async) — asynchrones Laufzeitmodell.
