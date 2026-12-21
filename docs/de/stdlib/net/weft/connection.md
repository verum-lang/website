---
sidebar_position: 8
title: "Connection — HTTP/1.1-Pipeline"
description: "Verbindungsbezogene HTTP/1.1-Keep-Alive-Schleife mit Chunked Transfer Encoding, Nutzlast-Obergrenze, Drain-bewusster Connection-Close-Aushandlung und Abbruchprüfung bei jedem Lesevorgang."
locale: "de"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "a66b8fe7b0078ffc"
slug: "/de/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Verbindungsbezogene HTTP/1.1-Pipeline. Ein gespawnter Task treibt einen einzelnen
TCP- / TLS- / vsock- / UDS-Stream durch die Keep-Alive-Schleife, bis
der Client schließt, der Listener leerläuft (Drain) oder das Cancellation-Token
auslöst.

Quelle: `core/net/weft/connection.vr`.

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    max_request_size: Int,           // Standard 1 MiB
    read_buffer_capacity: Int,       // Standard 16 KiB
    keep_alive: Bool,                // Standard true
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
        }
    }
}
```

Überschreibungen auf Listener-Ebene fließen über `ListenerConfig.connection`.

## `serve_http1` — der Einstiegspunkt der Pipeline {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Der Runner besitzt den Handler für die Dauer der Verbindung. Die
HTTP/1.1-Schleife leiht diesen Handler über jede Anfrage hinweg aus.

Verhalten:

1. **Token-Prüfung** am Anfang jeder Schleifeniteration. Bei Abbruch
   wird `Err(Cancelled)` zurückgegeben.
2. **Drain-Prüfung** — ist das `draining`-Flag auf Listener-Ebene gesetzt,
   erhält die bevorstehende Antwort `Connection: close` und die
   Schleife beendet sich nach der Nachricht.
3. **Anfrage lesen** — Bytes akkumulieren, bis der Parser
   `Done { consumed, body_len, body_start }` oder `Error` meldet.
4. **Verweilzeit-Stempel** — `x-weft-submitted-at` (ms) aufzeichnen, damit
   die CoDel-Zulassungsschicht die Warteschlangenzeit nachgelagert berechnen kann.
   Jeder vom Client gelieferte Wert wird als
   `x-weft-submitted-at-client` bewahrt, um Injection-Versuche zu erkennen.
5. **Body lesen** — `Content-Length` oder Chunked. Harte Obergrenze bei
   `max_request_size`. Eine Kappung liefert 413.
6. **Dispatch** an `app.handle(request)`. Erfolg oder
   über `IntoResponse` gerenderter Fehler.
7. **`Connection: keep-alive` oder `Connection: close`** auf die Antwort
   prägen, basierend auf HTTP-Version, `Connection`-Header der Anfrage,
   Serverkonfiguration und Drain-Zustand.
8. **Antwort schreiben** — tolerant gegenüber partiellen Schreibvorgängen; wiederholt, bis der
   Puffer vollständig geleert ist. E/A-Fehler geben `Err(Io)` zurück.
9. **Schleife fortsetzen oder zurückkehren** — `KeepAlive.Continue` hält die Verbindung offen;
   `KeepAlive.Close` beendet sie.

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
gefüttert und gibt Folgendes aus:

- `ChunkOutput { consumed, data_start, data_len }` für die Nutzlast jedes Chunks
  (die Verbindung hängt `data_len` Bytes an den Body-Ausgabepuffer an);
- `ChunkEnd { consumed }` nach dem Chunk der Länge null und dem Trailer-Abschluss.
  Die Zählung schließt die abschließende Leerzeile ein.
- `ChunkNeedMore`, wenn mehr Bytes benötigt werden (die Verbindung liest
  mehr vom Stream und füttert erneut);
- `ChunkErr(error)` bei einer Protokollverletzung — die Verbindung schreibt
  eine 400-Antwort und gibt den Fehler zurück.

Die harte Obergrenze für die dekodierte Gesamtgröße des Bodys ist `max_request_size`. Ein
böswilliger oder fehlerhafter Client kann den Speicher nicht durch endloses Streamen von Chunks
sprengen.

Ausgabe-Chunking (serverseitiges Antwort-Streaming) ist derzeit ein Ablauf mit
fester `Content-Length`; Chunked-Antwort-Streaming ist noch nicht implementiert.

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

Jedes `read_cancellable` und `write_response` prüft das
Cancellation-Token. Der Ablauf:

1. `accept_loop` klont das Token auf Listener-Ebene in den gespawnten
   Task.
2. `serve_http1` pollt das Token am Anfang jeder Schleifeniteration.
3. Innerhalb von `read_cancellable` registriert die Laufzeitumgebung einen Cancel-Handler,
   der den verfügbaren Kernel-`recv`-Syscall abbricht.
4. Die `await`-Punkte des Handlers können dasselbe Token ebenfalls über
   `provide CancellationToken = ...` propagiert sehen.

Ergebnis: Wird das Herunterfahren angefordert, sieht jede verfügbare Verbindung
den Abbruch innerhalb von `idle_timeout` beim nächsten Lesevorgang oder
früher, falls ein Schreibvorgang läuft. Es gibt keine Frist, über die hinaus ein
langsamer Client eine Verbindung nach dem Shutdown-Signal offenhalten kann.

## Status {#status}

- **Implementierung**: vollständig (Keep-Alive, Chunked-Eingabe, Drain-bewusst,
  413-Durchsetzung, durchgängiger Abbruch).
- **Konformität**: abgedeckt durch die Tests `hello_world`, `slow_loris_pool_exhaustion`
  und `graceful_shutdown`.
- **Phase**: 1 + 2 abgeschlossen.
- **Nicht im Umfang des aktuellen Releases**: Chunked-Ausgabe (serverseitiges
  Streaming), HTTP/1.1-Pipelining (mehrere Anfragen gleichzeitig auf einer
  einzelnen Verbindung), HTTP-Upgrade-Sideband-Mechanismus (z. B. wird ein WebSocket-Upgrade
  von einem separaten `WsRunner` behandelt).

## Verwandte Dokumentation {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
