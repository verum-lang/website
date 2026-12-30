---
sidebar_position: 8
title: "Connection — HTTP/1.1-Pipeline"
description: "Verbindungsbezogene HTTP/1.1-Keep-Alive-Schleife mit Chunked-Eingabedekodierung, Phasenfristen, Nutzlast-Obergrenze, Drain-bewusster Connection-Close-Aushandlung und Abbruchprüfung bei jedem Lesevorgang."
status: partial
status_detail: "core-tests/net/weft/connection besteht unter dem Interpreter und deckt Standardwerte/Klonen von ConnectionConfig sowie ConnError-Varianten ab; durchgängiges HTTP/1.1-Serving und native AOT-Parität erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/de/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Verbindungsbezogene HTTP/1.1-Pipeline. Ein gespawnter Task treibt einen einzelnen
`WeftTransport`-Stream (einfaches TCP, TLS-umhülltes TCP oder ein eigener
Transport) durch die Keep-Alive-Schleife, solange Anfragen eintreffen, und
beendet sich, sobald der Client schließt, der Listener leerläuft (Drain), eine
Frist abläuft oder das Cancellation-Token auslöst.

Quelle: `core/net/weft/connection.vr`.

## Schnellstart {#quick-start}

Erstellen Sie eine verbindungsbezogene HTTP/1.1-Konfiguration mit den Standardlimits und Phasenfristen:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## API-Übersicht {#api-summary}

| Symbol | Rolle | Zentrale Eigenschaften |
|---|---|---|
| `ConnectionConfig` | Verbindungsbezogene Limits & Fristen | `default()` setzt 1 MiB max. Anfrage, 16 KiB Lesepuffer, Keep-Alive aktiv, 5 s Header- / 30 s Body- / 60 s Leerlauf-Frist; `with_pool` und `with_arena_pool` aktivieren gepoolte Slabs/Arenen. |
| `serve_http1<T, S>(...)` | HTTP/1.1-Keep-Alive-Pipeline-Schleife | Prüft `CancellationToken` und das `draining`-Flag des Listeners in jedem Durchlauf, erzwingt Phasenfristen, setzt `x-weft-submitted-at` und ruft den `Handler` auf. |
| `ConnError` | Typisierter Verbindungsfehler-ADT | Unterscheidet `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), fehlerhafte Wire-Syntax (`Parse`) sowie Transport-I/O-Fehler; implementiert `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // Standard 1 MiB
    public read_buffer_capacity: Int,       // Standard 16 KiB
    public keep_alive: Bool,                // Standard true
    public header_deadline_ms: Int,         // Standard 5_000 (0 deaktiviert)
    public body_deadline_ms: Int,           // Standard 30_000 (0 deaktiviert)
    public idle_deadline_ms: Int,           // Standard 60_000 (0 deaktiviert)
    pool: Maybe<Shared<BufferPool>>,        // privat; Standard Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // privat; Standard Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` implementiert `Clone`. Überschreibungen auf Anwendungsebene
fließen über `WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection`
ist privat und `ListenerConfig.with_connection_config` ist
`public(in core.net.weft)`). Die Aktivierung von `with_pool` least einen
`BufferHandle`-Slot pro Nachricht und spiegelt eingehende Lesevorgänge in
dieses Slab; die Aktivierung von `with_arena_pool` least ein
anfragebezogenes `ArenaLease`, dessen Arena beim Verwerfen (Drop) zurückgesetzt
wird.

## `serve_http1` — der Einstiegspunkt der Pipeline {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Der Runner besitzt den Handler für die Dauer der Verbindung. Die
HTTP/1.1-Schleife leiht diesen Handler über jede Anfrage hinweg aus.

Verhalten:

1. **Token-Prüfung** am Anfang jeder Schleifeniteration. Bei Abbruch
   wird `Result.Err(ConnError.Cancelled)` zurückgegeben.
2. **Drain-Prüfung** — ist das `draining`-Flag auf Listener-Ebene gesetzt,
   wird Keep-Alive für die nächste Nachricht deaktiviert, sodass die Antwort
   `Connection: close` erhält und die Schleife sich nach dem Schreiben beendet.
3. **Anfrage lesen** — Bytes über `read_until` mit der aktiven Phasenfrist
   akkumulieren (`header_deadline_ms` bei der ersten Anfrage; `idle_deadline_ms`
   vor dem ersten Byte nachfolgender Keep-Alive-Anfragen mit Wechsel auf
   `header_deadline_ms` ab dem ersten Byte) und an `HttpParser` übergeben, um
   `ParseProgress.Done { consumed, body_len, body_start }` oder
   `ParseProgress.Error` zu erhalten (Header-Parse-Fehler geben direkt
   `ConnError.Parse(e)` zurück, ohne eine `400`-Antwort zu schreiben). Ein
   Überschreiten von `max_request_size` liefert `413` (`ConnError.TooLarge`);
   ein Fristablauf liefert `408` (`ConnError.ReadTimeout`).
4. **Verweilzeit-Stempel** — `x-weft-submitted-at` (ms) aufzeichnen, damit
   die CoDel-Zulassungsschicht die Warteschlangenzeit nachgelagert berechnen kann.
   Jeder vom Client gelieferte Wert wird als
   `x-weft-submitted-at-client` bewahrt, um Injection-Versuche zu erkennen.
5. **Body lesen** — `Content-Length` oder Chunked unter `body_deadline_ms`.
   Harte Obergrenze bei `max_request_size`. Zu große Bodys liefern `413`
   (`ConnError.TooLarge`), fehlerhafte Chunks liefern `400` (`ConnError.Parse`)
   und Body-Timeouts liefern `408` (`ConnError.ReadTimeout`).
6. **Dispatch** an `app.handle(request)` innerhalb einer `try ... recover`-Panic-Grenze.
   Handler-Fehler werden über `IntoResponse` gerendert; eine Handler-Panic
   erzeugt ein generisches `500 Internal Server Error` mit `Connection: close`,
   ohne die Panic-Nutzlast auszugeben.
7. **`Connection: keep-alive` oder `Connection: close`** auf die Antwort
   prägen, basierend auf HTTP-Version, `Connection`-Header der Anfrage,
   Serverkonfiguration, Panic-Wiederherstellung und Drain-Zustand.
8. **Antwort schreiben** — den Antwort-Frame in `List<Byte>` serialisieren und
   über `stream.write_frame(out).await` senden. E/A-Fehler geben
   `Result.Err(ConnError.IoFailed(e))` zurück.
9. **Schleife fortsetzen oder zurückkehren** — die interne Keep-Alive-Entscheidung
   fährt entweder mit der nächsten Anfrage fort oder beendet sich sauber mit
   `Result.Ok(())`.

## `ConnError` — typisierte Fehler der Verbindungsschleife {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // der typisierte Fehler, nicht Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // Slowloris-Schutz
    | HandlerError(WeftError);
```

`ConnError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`. Diese
Varianten erreichen den Client niemals als Wire-Bytes — es sind interne
Klassifikationen für Protokollierung und Metriken. Die Wire-Antwort wurde
bereits geschrieben (oder konnte nicht geschrieben werden), bis der Fehler
zutage tritt.

## Verweilzeit-Stempelung {#sojourn-time-stamping}

Der Stempel ist ein Millisekunden-Zeitstempel, der erfasst wird, wenn die
Verbindung mit dem Lesen der Anfrage beginnt. `CoDelLayer`
(`core.net.weft.backpressure`) liest `x-weft-submitted-at` und berechnet
`now - stamp` als Verweilzeit (Sojourn Time) der Anfrage. Überschreitet die
über ein gleitendes Fenster von `interval_ms` (Standard `100` ms) beobachtete
minimale Verweilzeit den Zielwert `target_ms` (Standard `5` ms), wechselt
CoDel in den Dropping-Modus und weist überschüssige Anfragen mit
`WeftError.Overloaded` ab.

Der Stempel ist auch für das Tracing nützlich: Die Dauer von Accept bis zum
Handler-Start liefert die Warteschlangentiefe, ohne Zwischenschichten
instrumentieren zu müssen.

## Chunked Transfer Encoding {#chunked-transfer-encoding}

Die Dekodierung eingehender Chunks läuft über `ChunkedDecoder` aus
`core.net.http_parser`. Der Decoder wird mit akkumulierten Pufferslices
gefüttert und gibt `ChunkProgress`-Varianten aus:

- `ChunkOutput { consumed, data_start, data_len }` für die Nutzlast jedes Chunks
  (die Verbindung hängt `data_len` Bytes an den Body-Ausgabepuffer an);
- `ChunkEnd { consumed }` nach dem Chunk der Länge null und dem Trailer-Abschluss.
  Die Zählung schließt die abschließende Leerzeile ein.
- `ChunkNeedMore`, wenn mehr Bytes benötigt werden (die Verbindung liest
  mehr vom Stream und füttert erneut);
- `ChunkErr(error)` bei einer Protokollverletzung — die Verbindung schreibt
  eine 400-Antwort und gibt `ConnError.Parse(error)` zurück.

Die harte Obergrenze für die dekodierte Gesamtgröße des Bodys ist `max_request_size`. Ein
böswilliger oder fehlerhafter Client kann den Speicher nicht durch endloses Streamen von Chunks
erschöpfen.

Serverseitige Antworten verwenden Framing mit fester `Content-Length`;
Chunked-Antwort-Streaming ist nicht verfügbar.

## Keep-Alive-Entscheidung {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Regeln:

- Wenn die Serverkonfiguration Keep-Alive deaktiviert oder der Listener leerläuft
  (Drain), wird `false` zurückgegeben.
- Für HTTP/1.1: Keep-Alive, **sofern** der Client nicht
  `Connection: close` gesendet hat.
- Für HTTP/1.0: Keep-Alive **nur dann**, wenn der Client
  `Connection: keep-alive` gesendet hat.
- Für andere Versionen: kein Keep-Alive (HTTP/2 / HTTP/3 nutzen ihr eigenes
  Multiplexing; dieser Pfad sollte nicht erreicht werden).

Der Vergleich ist ein ASCII-schnelles `eq_ignore_case` auf dem ausgeliehenen Wert —
keine frische `Text`-Allokation je Anfrage.

## Abbruchpropagierung {#cancellation-propagation}

Jeder Header- und Body-Lesevorgang verwendet `read_until` mit dem
`CancellationToken` der Verbindung und der aktiven Phasenfrist. Der Ablauf:

1. `accept_loop` klont das Token auf Listener-Ebene in den gespawnten
   Task.
2. `serve_http1` prüft `token.is_cancelled()` am Anfang jeder Schleifeniteration.
3. Innerhalb von `read_until` prüft jeder Poll `token.throw_if_cancelled()` und
   die Phasenfrist, bevor `poll_transport_read` aufgerufen wird.
4. Die `await`-Punkte des Handlers können dasselbe Token ebenfalls beobachten,
   wenn es über `provide CancellationToken = ...` propagiert wird.

Wird das Herunterfahren angefordert, beobachtet jede im Leerlauf befindliche
oder lesende Verbindung den Abbruch beim nächsten Poll oder innerhalb von
`idle_deadline_ms` / `header_deadline_ms`, während ein aktiver
`write_frame`-Aufruf die Übertragung seiner Antwort abschließt, sofern der
Transport nicht fehlschlägt oder halb geschlossen ist.

## Bekannte Einschränkungen {#known-limitations}

- Serverseitige Antworten verwenden Framing mit fester `Content-Length`; Chunked-Antwort-Streaming ist in `serve_http1` nicht implementiert.
- HTTP/1.1-Request-Pipelining (mehrere gleichzeitig offene Anfragen auf einem einzelnen TCP-Stream) wird nicht unterstützt.
- HTTP-Protokoll-Upgrades (wie WebSocket) werden separat von `WsServer` behandelt und nicht direkt innerhalb von `serve_http1` hochgestuft.

## Verwandte Dokumentation {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
