---
sidebar_position: 22
title: redis
description: "Universelles Redis-Subsystem — RESP3-Client + Befehle + Pub/Sub + Streams + Transaktionen + Scripting."
status: regression-only
locale: "de"
canonicalId: "stdlib/redis"
canonicalSha256: "e24d01a0244f8c76"
slug: "/de/docs/stdlib/redis"
---

# `core.redis` — Universelles Redis-Subsystem {#core-redis-multi-purpose-redis-subsystem}

Der Redis-Client sendet RESP2- und RESP3-Befehle über TCP. Die Standardbibliothek
stellt Befehlshilfen für Caches, Pub/Sub, Streams, Transaktionen und Scripting
bereit.

## Architektonische Komposition {#architectural-composition}

Das Protokollmodul kodiert Befehle und dekodiert Antworten. Der Client verwendet
ein Semaphor zur Begrenzung gleichzeitiger Anfragen sowie einen Pool inaktiver
TCP-Verbindungen. Jeder Befehl und jede Pipeline hält ein Permit bis zu seiner
abschließenden Antwort. Ein Fehler beim Lesen vom Socket, beim Schreiben oder beim
Dekodieren verwirft die Verbindung und gibt ihr Permit frei. Die nächste Anfrage
kann eine neue Verbindung öffnen.

**Komponiert auf Basis** unterer Standardbibliotheks-Subsysteme:

| Abhängigkeit | Was sie bereitstellt |
|---|---|
| `core.net.tcp` | Transport |
| `core.async` | Nebenläufigkeit |
| `core.sync.{rwlock, semaphore}` | Pool-Primitive |

Null neue Low-Level-Primitive — jedes Protokollanliegen delegiert
an das kanonische Subsystem.

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `protocol.vr` | RESP2-/RESP3-Framing (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Typisierte Wrapper über den gebräuchlichen Befehlssatz |
| `pubsub.vr` | `PubSubMessage`, `publish` + Subscriber-Schleifen |
| `transaction.vr` | `TxResult`, MULTI/EXEC-Scripting |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## RESP-Protokollmodell {#resp-protocol-model}

```verum
// RESP3, nicht RESP2: sechzehn Zweige, und Nullity ist eine eigene Variante
// statt eines `Maybe` innerhalb der Nutzlast.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (angehängter _)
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
    | Push(List<RespValue>)               // Out-of-Band, Pub/Sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // trägt das fehlerhafte Byte
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` implementiert `PartialEq`. Zwei Antworten sind genau dann gleich, wenn ihre Varianten übereinstimmen und ihre Nutzlasten gleich sind. Arrays, Sets und Maps vergleichen ihre gespeicherten Einträge der Reihe nach. Ein `Double` mit einer NaN-Nutzlast ist ungleich sich selbst, einschließlich innerhalb verschachtelter Antworten.

Zwei Namen tragen einen nachgestellten Unterstrich — `Error_` und `Nil_` — weil
die bloßen Formen mit dem Prelude kollidieren.

Nullity ist eine Variante, kein `Maybe` in der Nutzlast: `NullBulk` und
`NullArray` unterscheiden sich von einem leeren `BulkString` oder `Array` —
eine Unterscheidung, die Redis trifft und die `Maybe<List<Byte>>` einebnen würde.

Jeder Parse-Fehler benennt, was er gesehen hat. `InvalidPrefix` trägt das Byte,
`TooDeep` und `TooLarge` tragen sowohl den Wert als auch das Limit — sodass ein
Aufrufer den Fehlschlag meldet, ohne den Frame erneut lesen zu müssen. Es gibt kein
Sammelbecken `InvalidFrame` und kein `IntegerOverflow`.

Der Decoder ist binärsicher: `BulkString` hält `List<Byte>` und bewahrt
Nicht-UTF-8-Nutzlasten bytegenau. Die UTF-8-Konvertierung erfolgt an der
Befehlsgrenze der oberen Schicht.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", ein Feld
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

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError> using [Logger];
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError> using [Logger];
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` stellt ein einzelnes Verbindungsbudget über die aufgelösten
Endpunkte bereit. `command_timeout_ms` setzt die Lese- und Schreib-Timeouts des
blockierenden Sockets einzeln. Eine Pipeline kann sich über mehrere Lesevorgänge erstrecken.

Verwenden Sie `redis://` für den TCP-Transport. Eine `rediss://`-URL oder `tls = true`
gibt einen Netzwerkfehler zurück, bevor der Client einen Socket öffnet oder
Zugangsdaten überträgt. Der Client handelt RESP3 mit `HELLO 3` aus. Meldet ein Server,
dass `HELLO` ein unbekannter Befehl ist, wird RESP2-Authentifizierung ausgelöst. Eine
Authentifizierungsablehnung wird an den Aufrufer zurückgegeben.

Bei aktiviertem `cluster_mode` meldet `exec` eine `MOVED`- oder `ASK`-Antwort eines
Servers als `RedisError.Backend`. Der Aufrufer entscheidet, ob er ihr folgt.
Ein `RedisError.RedirectLoop` trägt den öffentlichen Zähler `hops`. Ein
`RedisError.TypeMismatch` trägt die öffentlichen Typnamen `expected` und `found`.
Die Standardkonfiguration verbindet sich mit `127.0.0.1:6379`, wählt Datenbank
0 aus und erlaubt 16 gleichzeitige Befehle. Beide Timeout-Einstellungen betragen
standardmäßig 5000 Millisekunden.

## Oberfläche für die Befehlsausführung {#command-execution-surface}

| Funktion | Zweck |
|---|---|
| `exec(client, args)` | Textargumente und eine dekodierte `RespValue`-Antwort |
| `exec_bytes(client, args)` | Binärargumente als `List<List<Byte>>` und eine dekodierte `RespValue`-Antwort |
| `exec_pipeline(client, batches)` | Geordnete `List<RespValue>`-Antworten auf einer gepoolten Verbindung |

Die typisierten Wrapper in `commands.vr` sind der empfohlene Einstiegspunkt
— sie kapseln die Argumentformatierung und das Antwort-Parsing für den
gebräuchlichen Befehlssatz (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`, usw.).
Greifen Sie nur dann auf rohes `exec` zurück, wenn Sie einen noch nicht
gewrappten Befehl oder eine vom Standard abweichende Antwortform benötigen.

## Streams (Ereigniswarteschlange) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| Funktion | Parameter | Rückgabewert |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


Die Stream-Semantik entspricht Redis 5+: Append-only-Log pro Stream geschlüsselt,
Bestätigung in Consumer-Gruppen, optionales `MKSTREAM` beim ersten Erstellen
einer Gruppe. Die typisierten `xread` / `xreadgroup` blockieren auf dem
zugrunde liegenden Socket bis zu einer Antwort oder einem Socket-Timeout. Aufrufer
warten mit `await` auf das Ergebnis.

## Pub/Sub {#pub-sub}

```verum
// Ein Summentyp, kein Record: Der Strom trägt Subscribe-/Unsubscribe-
// Bestätigungen neben den Nutzlasten, und ein Konsument muss darauf
// matchen, welche Nachricht er erhalten hat.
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

Das Abonnieren konsumiert vom `RedisClient` über eine dedizierte Verbindung
(getrennt vom Befehlspool — die Redis-Pub/Sub-Semantik verlangt, dass die
Verbindung bis UNSUBSCRIBE im Subscribe-Modus bleibt).

## Transaktionen {#transactions}

`MULTI` / `EXEC` über `transaction.run_simple`, re-exportiert aus
`core.redis` unter dem Namen **`transaction_run`** — dieser Alias ist das, was ein
`mount core.redis.{...}` sieht. Es liefert ein `TxResult`. Für optimistische
Nebenläufigkeit (WATCH-basiertes CAS) greifen Sie auf rohes `exec` zurück und
orchestrieren manuell — es existiert kein typisierter Wrapper.

## Scripting (Lua) {#scripting-lua}

```verum
// Alle fünf sind `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Standard-SCRIPT-LOAD-/-EVALSHA-Roundtrip; der Skript-SHA wird von
`script_load` zurückgegeben und von `evalsha` für den optimierten Fast-Path
verwendet.

## Status {#status}

| Datei | Status |
|---|---|
| `protocol.vr` | **regression-only** — RESP2- + RESP3-Framing vollständig — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP-Transport, gepoolte Befehle und Pipelines |
| `commands.vr` | **undocumented** — gebräuchliche Befehle gewrappt; Long-Tail TBD — noch keine Konformitätssuite |
| `pubsub.vr` | **unverified** — Publish + Subscriber-Schleifen — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC gewrappt; WATCH-basiertes CAS TBD — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — vollständige XADD/XREAD/XREADGROUP/XACK-Oberfläche — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — vollständige SCRIPT-LOAD/EVAL/EVALSHA-Oberfläche — noch keine Konformitätssuite |

## Integration mit `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` ist der abstrakte Cache-Adapter, der
eine Teilmenge von `core.redis` über das `CacheBackend`-Protokoll
erneut bereitstellt. Dieselbe Kompositionsdisziplin wie bei jedem anderen Adapter —
delegiert für Anliegen auf Protokollebene an `core.redis` und legt nach oben
ausschließlich `CacheBackend`-förmige Methoden frei.
