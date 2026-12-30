---
sidebar_position: 5
title: Listener — Accept-Schleife, zweiphasiges Herunterfahren, SO_REUSEPORT
description: TCP-Listener mit gemeinsamer Accept-Schleife, ConnectionRunner-Protokoll für einfaches HTTP/1.1 und TLS-Varianten, geordnetes Leerlaufen (Drain) plus harter Stopp, Aufgabenisolation pro Verbindung, Durchsetzung von Nebenläufigkeitsbudgets.
status: partial
status_detail: "core-tests/net/weft/listener besteht unter dem Interpreter und deckt ListenerConfig-Builder, RAII-Drop-Freigabe von ConnectionLimiter sowie PerIpLimiter-Obergrenzen ab; vollständiges natives Socket-Serving und geordnetes Herunterfahren erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/de/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Der Listener verantwortet den Bind-/Accept-Lebenszyklus. Das Verhalten pro
Verbindung ist über das Protokoll `ConnectionRunner` austauschbar, sodass ein
und dieselbe Accept-Schleife Varianten für einfaches TCP (`Server<H>.serve()`),
TLS-Terminierung (`Server<H>.serve_tls(tls)` über `TlsHttp1Runner<H>`) und
Prior-Knowledge-HTTP/2-Cleartext (`Server<H>.serve_h2c(limits)` über
`Http2cRunner<H>`) ohne doppelten Code antreibt.

Quelle: `core/net/weft/listener.vr`.

## Schnellstart {#quick-start}

Konfigurieren Sie eine `ListenerConfig` mit Drain-Kulanzzeit, `SO_REUSEPORT` und Nebenläufigkeitslimits pro IP-Adresse:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## API-Übersicht {#api-summary}

| Symbol | Rolle | Zentrale Eigenschaften |
|---|---|---|
| `ListenerConfig` | Accept-Schleifen- & Drain-Konfiguration | `default()` setzt max. 10.000 Verbindungen, 30 s Drain-Kulanzfrist, 100 pro IP; Builder `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Austauschbares Verbindungsprotokoll | `run(&self, stream, peer)` bedient angenommene Verbindungen; `refuse_overloaded(&self, stream)` weist Verbindungen bei erschöpften Budgets ab. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Integrierte Protokoll-Runner | Einfaches HTTP/1.1 (spawnt bei Überlastung einen auf 1 s begrenzten `503`-Writer), TLS-terminierendes HTTP/1.1 und Prior-Knowledge-h2c-Grundgerüst (gibt derzeit `501 Not Implemented` zurück). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Nebenläufigkeitsbudget-Primitive | Globale und IP-bezogene Zähler für aktive Verbindungen mit RAII-Freigabe beim Drop. |

:::caution{title="Abdeckung von Listener und Herunterfahren"}

Fokussierte Interpreter- und native Kontrollen bewahren die gespeicherten Werte
über `Shared<AtomicBool>` und `Shared<AtomicInt>`. Diese atomaren Prüfungen
belegen keinen vollständigen Listener-, Abbruch- oder Herunterfahr-Lebenszyklus.

Interpreter-HTTP-Kontrollen decken binäre Antworten, Header-Fristen und den
Abbruch vor dem Lesen ab. Die Lebensdauer von Mutex-Guards bleibt unvollständig,
und native Abbruchpropagierung sowie Ende-zu-Ende-Auslieferung erfordern eine
gesonderte Validierung. Betrachten Sie die unten stehenden APIs als Verträge
unter diesen Einschränkungen; siehe
[Abdeckung der Async-Backends](/de/docs/stdlib/async#backend-coverage) und
[Guard-Lebensdauer](/de/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` verwendet ein Limit von 10.000 Verbindungen,
Standard-HTTP/1-Verbindungseinstellungen, eine Drain-Kulanzfrist von 30 Sekunden
sowie ein Limit von 100 pro IP-Adresse. `max_connections()` liest das
konfigurierte Verbindungslimit aus.

Auf einer `WeftApp` konfigurieren `with_max_connections(n)`,
`with_connection_config(cfg)` und `with_listener_config(cfg)` die
Verbindungsbudgets und Einstellungen pro Verbindung (`listener_config()` leiht
die resultierende Konfiguration aus). Auf `ListenerConfig` konfigurieren
`with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max` und
`with_io_uring_strategy` das geordnete Herunterfahren, Port-Sharing,
Limits pro Peer sowie die Auswahl der Linux-Accept-Strategie.

## `ConnectionRunner` — austauschbare Strategie pro Verbindung {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Eine angenommene Verbindung bis zum Abschluss bedienen. Besitzt den Stream.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Eine Verbindung abweisen, weil das Listener-Budget erschöpft ist.
    /// Wird synchron innerhalb der Accept-Schleife aufgerufen; läuft auf
    /// dem Accept-Task, nicht auf einem gespawnten Task.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Implementierer entscheiden:

- ob der Socket in TLS oder einen anderen Transport eingewickelt wird,
- welches Protokoll gesprochen wird (HTTP/1.1, HTTP/2 über ALPN, WebSocket),
- was einem wegen Überlastung abgewiesenen Client geantwortet wird.

Zwei HTTP/1.1-Implementierer werden in der Standardbibliothek mitgeliefert:

- `PlainHttp1Runner<H>` — Klartext-HTTP/1.1, weist Überlastung mit einem
  minimalen `503 Service Unavailable` ab.
- `TlsHttp1Runner<H>` — wickelt den Stream vor HTTP/1.1 in TLS ein, verwirft
  überlastete Sockets stillschweigend (kann kein Klartext sprechen).

Dazu kommt `Http2cRunner<H>` für Prior-Knowledge-HTTP/2-Cleartext-Verbindungen
(liest das 24-Byte-HTTP/2-Client-Preface direkt; derzeit ein Grundgerüst, das
mit `501 Not Implemented` antwortet, ohne `app` aufzurufen).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` implementiert `ConnectionRunner`, `Clone` und (für
`H: Send + Sync`) `Send` und `Sync`. `run` ruft `serve_http1` aus
`core.net.weft.connection` auf. `refuse_overloaded` spawnt einen abgekoppelten
Task mit einem Timeout von 1.000 ms, um eine feste Antwort
`503 Service Unavailable` zu schreiben, ohne neue Accepts zu blockieren.

## `accept_loop` — gemeinsamer Kern für jede Weft-Server-Variante {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Generisch über den Runner — Zero-Cost-Polymorphie durch Monomorphisierung,
keine geboxten Protokollobjekte auf dem heißen Pfad. Die Schleife:

1. Prüft das Abbruch-Token; bricht ab, falls abgebrochen.
2. Prüft das `draining`-Flag; bricht ab, falls ein Drain angefordert wurde.
3. Ruft `listener.accept_cancellable(&token)` auf. Bei einem anderen Fehler als
   Abbruch (`EMFILE` usw.) pausiert sie 10 ms vor dem nächsten Versuch.
4. Bei Erfolg schlägt die Accept-Schleife den Peer in ihrer eigenen Map nach
   und belegt einen Pro-Peer-Slot sowie danach einen globalen Verbindungs-Slot.
   Eine abgewiesene Verbindung geht an `runner.refuse_overloaded`.
5. Der Verbindungs-Task erhält sein Ticket und einen Runner, der den Handler
   teilt. Das Verwerfen des Tickets gibt die Zähler frei. Die Peer-Map verbleibt
   in der Accept-Schleife.

Nach dem Verlassen der Schleife läuft sie leer (Drain): wartet bis zu
`drain_grace_ms`, dass laufende Verbindungen abschließen (Poll-basiert, 50 ms
Takt).

## `Server<H>` — einfacher TCP-HTTP/1.1-Server {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Einen TCP-Listener binden und mit dem gegebenen Handler umschließen.
    /// Berücksichtigt config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Geordnetes Leerlaufen: keine neuen Verbindungen mehr annehmen und Keep-Alive-
    /// Verbindungen signalisieren, als Nächstes `Connection: close` zu setzen.
    public fn begin_drain(&self)

    /// Vollständiges Herunterfahren: Drain plus Token-Abbruch. Laufende Handler
    /// sehen den Abbruch an ihrem nächsten Await-Punkt.
    public fn shutdown(&self)

    /// Einfaches HTTP/1.1 ausführen, bis das Token ausgelöst wird oder der Listener leergelaufen ist.
    public async fn serve(self) -> Result<(), Text>

    /// TLS-terminierendes HTTP/1.1 mit `TlsHttp1Runner<H>` ausführen.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Prior-Knowledge-HTTP/2-Cleartext mit `Http2cRunner<H>` ausführen.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## WebSocket-Verbindungen {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` übernimmt den Besitz eines
Handlers. Jede angenommene Verbindung übergibt ihre eigene `WsSession` an die
Methode `on_connect` dieses Handlers. Ein im Handler gespeicherter Zähler
beobachtet daher jede von diesem Server bediente Sitzung. Der Handlertyp muss
`WsHandler`, `Send` und `Sync` implementieren und `'static` erfüllen. Er kann
Zustand halten, der keine `Clone`-Implementierung besitzt.

## Zweiphasiges Herunterfahren {#two-phase-shutdown}

Stufe 1 — `begin_drain()`:

- Das `draining`-Flag springt auf `true`.
- Die Accept-Schleife prüft das Flag am Anfang jeder Iteration und bricht ab.
- Bestehende Keep-Alive-Verbindungen erkennen das Flag bei ihrer nächsten
  HTTP/1.1-Nachricht und setzen `Connection: close` auf die Antwort, sodass der
  Client nach einem weiteren Roundtrip sauber trennt.

Stufe 2 — `shutdown()`:

- Ruft `begin_drain()` auf.
- Bricht das Abbruch-Token ab.
- Bereits laufende Verbindungs-Tasks beobachten den Abbruch an ihrem nächsten
  abbruchbewussten `.await`-Punkt über das geklonte Listener-Token.
- Nach bis zu `drain_grace_ms` Polling-Wartezeit (in 50-ms-Intervallen) gibt
  `accept_loop` `Result.Ok(())` zurück, selbst wenn abgekoppelte Verbindungs-Tasks
  noch nicht beendet sind.

Die beiden Phasen geben Betreibern die Wahl: ein sanftes Leerlaufen (keine
neuen Verbindungen, laufende beenden) gegenüber einem harten Stopp (alles mit
Kulanzfrist abbrechen).

## `SO_REUSEPORT` Blue/Green-Übergabe {#soreuseport-blue-green-handoff}

Bei Konfiguration mit `.with_reuseport(true)` (`ListenerConfig.reuseport` ist
privat) bindet `ListenerConfig.bind_listener` über `TcpListener.bind_reuseport`,
sodass mehrere Prozesse denselben Port binden können. Ablaufmuster:

1. Neuer Prozess startet mit `reuseport: true`. Sowohl alter als auch neuer
   Prozess nehmen gleichzeitig Verbindungen an.
2. Neuer Prozess meldet Bereitschaft, alter Prozess beginnt den Drain.
3. Nachdem der alte Prozess alle laufenden Verbindungen abgebaut hat, beendet
   er sich.
4. Neuer Prozess besitzt nun allein den Port.

Keine fallengelassenen Verbindungen, keine Listener-Lücke.

Bei QUIC / UDP nutzt das analoge Muster einen eBPF-Verbindungs-ID-Router, sodass
bestehende QUIC-Verbindungen weiterhin beim alten Prozess landen, während neue
an den neuen Prozess gehen. Diese eBPF-Verbindungs-ID-Routing-Unterstützung für
QUIC ist noch nicht implementiert.

## Abbruchpropagierung {#cancellation-propagation}

Die Lebensdauer einer Verbindung ist begrenzt durch:

- das Abbruch-Token auf Listener-Ebene (`shutdown()`),
- das verbindungsbezogene `ConnectionConfig.idle_deadline_ms`, durchgesetzt von
  `read_until` innerhalb von `serve_http1`,
- `TimeoutLayer.ms(N)` pro Anfrage,
- Fehler auf Protokollebene (RST, GOAWAY).

Das Token des Listeners wird in jeden gespawnten Verbindungs-Task geklont.
Wenn das Token auf Listener-Ebene abgebrochen wird, sieht jede verfügbare
Verbindung dies bei ihrem nächsten `.await` — `read_cancellable`,
`write_cancellable`, Channel-Empfang, Timer-Wartezeiten — alle prüfen das
Token. Dies sind die vorgesehenen Propagierungsgrenzen; vollständige native
Korrektheit beim Herunterfahren und Aufräumen unterliegt weiterhin den obigen
Abdeckungsgrenzen.

## Bekannte Einschränkungen {#known-limitations}

- Fokussierte Atom- und Interpreter-HTTP-Kontrollen belegen keine vollständige native Auslieferungs- oder Herunterfahr-Korrektheit (siehe Warnhinweis oben).
- `io_uring`-Multi-Shot-Accept, registrierte feste Puffer und Zero-Copy-Send erfordern zusätzliche Kernel-Intrinsics unter Linux.
- eBPF-Verbindungs-ID-Routing für unterbrechungsfreie Blue/Green-Neustarts bei UDP/QUIC ist nicht implementiert.

## Weiterführende Dokumentation {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1-Pipeline](./connection)
- [WeftApp](./overview)
