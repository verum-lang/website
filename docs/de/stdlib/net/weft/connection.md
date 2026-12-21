---
sidebar_position: 8
title: "Connection — HTTP/1.1-Pipeline"
description: "Verbindungsbezogene HTTP/1.1-Keep-Alive-Schleife mit Chunked-Eingabedekodierung, Phasenfristen, Nutzlast-Obergrenze, Drain-bewusster Connection-Close-Aushandlung und Abbruchprüfung bei jedem Lesevorgang."
locale: "de"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "858215eb25ad2d8e"
slug: "/de/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Verbindungsbezogene HTTP/1.1-Pipeline. Ein gespawnter Task treibt einen einzelnen
`WeftTransport`-Stream (einfaches TCP, TLS-umhülltes TCP oder ein eigener
Transport) durch die Keep-Alive-Schleife, solange Anfragen eintreffen, und
beendet sich, sobald der Client schließt, der Listener leerläuft (Drain), eine
Frist abläuft oder das Cancellation-Token auslöst.

Quelle: `core/net/weft/connection.vr`.

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    max_request_size: Int,                  // Standard 1 MiB
    read_buffer_capacity: Int,              // Standard 16 KiB
    keep_alive: Bool,                       // Standard true
    header_deadline_ms: Int,                // Standard 5_000 (0 deaktiviert)
    body_deadline_ms: Int,                  // Standard 30_000 (0 deaktiviert)
    idle_deadline_ms: Int,                  // Standard 60_000 (0 deaktiviert)
    pool: Maybe<Shared<BufferPool>>,        // Standard Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // Standard Maybe.None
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

Überschreibungen auf Listener-Ebene fließen über `ListenerConfig.connection`.
Die Aktivierung von `with_pool` least einen `BufferHandle`-Slot pro Nachricht
und spiegelt eingehende Lesevorgänge in dieses Slab; die Aktivierung von
`with_arena_pool` least ein anfragebezogenes `ArenaLease`, dessen Arena beim
Verwerfen (Drop) zurückgesetzt wird.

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
   `ParseProgress.Error` zu erhalten. Ein Überschreiten von `max_request_size`
   liefert `413` (`ConnError.TooLarge`); ein Fristablauf liefert `408`
   (`ConnError.ReadTimeout`).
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
9. **Schleife fortsetzen oder zurückkehren** — `KeepAlive.Continue` hält die Verbindung offen;
   `KeepAlive.Close` beendet sie sauber mit `Result.Ok(())`.

## `ConnError` — typisierte Fehler der Verbindungsschleife {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // der typisierte Fehler, nicht Text
    | Parse(ParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // Slowloris-Schutz
    | HandlerError(WeftError);
```

Diese erreichen den Client niemals als Wire-Bytes — es sind interne
Klassifikationen für Protokollierung und Metriken. Die Wire-Antwort wurde
bereits geschrieben (oder konnte nicht geschrieben werden), bis der Fehler
zutage tritt.

## Verweilzeit-Stempelung {#sojourn-time-stamping}

Der Stempel ist ein Millisekunden-Zeitstempel, der in dem Moment erfasst wird, in dem der
Listener mit dem Lesen der Anfrage beginnt. Die CoDel-Schicht liest ihn und
berechnet `now - stamp`, um die Warteschlangenzeit zu erhalten. Überschreitet die p95-Verweilzeit
den Zielwert `target` (Standard 100 ms) 5 Sekunden lang ununterbrochen,
verengt die Schicht das Parallelitätslimit — FQ-CoDel auf Anwendungsebene.

Der Stempel ist auch für das Tracing nützlich: Die Dauer von Accept bis
Handler-Start liefert die Warteschlangentiefe, ohne jede Schicht dazwischen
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

## Status {#status}

- **Implementierung**: Keep-Alive, Chunked-Eingabedekodierung,
  Header-/Body-/Idle-Fristen, Drain-bewusste Close-Aushandlung,
  408-/413-/400-/500-Antworten, optionale `BufferPool`- und
  `ArenaPool`-Anbindung sowie Abbruchprüfung pro Lesevorgang.
- **Konformität**: abgedeckt durch die Suiten `hello_world`,
  `slow_loris_pool_exhaustion` und `graceful_shutdown`.
- **Einschränkungen**: Chunked-Antwortausgabe (serverseitiges Streaming),
  HTTP/1.1-Pipelining (mehrere Anfragen gleichzeitig auf einer einzelnen
  Verbindung) sowie HTTP-Upgrade-Sideband-Behandlung (WebSocket-Upgrade wird
  von einem separaten `WsRunner` behandelt).

## Verwandte Dokumentation {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
