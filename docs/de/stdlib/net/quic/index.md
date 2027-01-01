---
sidebar_position: 1
title: "core.net.quic — QUIC-v1-Transport"
description: "Reine Verum-Implementierung von RFC 9000, RFC 9001 und RFC 9002 mit typisierten Verbindungsphasen, abbruchbewussten UDP-Pumpen und austauschbarer Staukontrolle."
status: partial
status_detail: "Versions-, Connection-ID- und Fehlermodule sind unter dem Interpreter stabil; die Dachmodul-QUIC-Suite sowie ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} und connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} verfügen über partielle Abdeckung, während connection_sm.aead unverifiziert bleibt."
locale: "de"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/de/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC-v1-Transport {#core-net-quic-quic-v1-transport}

`core.net.quic` ist Verums Transport-Stack für QUIC Version 1 in reinem Verum
(**Ring 5 — domain** in `core/rings.toml`), ohne Abhängigkeiten zu externen
C-QUIC-Bibliotheken. Er verbindet eine hochrangige asynchrone Laufzeitfassade
(`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) mit einer
modularen Sans-I/O-Protokoll-Engine (`packet`, `frame`, `crypto`, `recovery`,
`stream_sm`, `connection_sm`, `transport`).

## Eine QUIC-Schicht auswählen {#choosing-a-quic-layer}

| Bedarf | Modul(e) | Zentrale Typen & Einstiegspunkte |
| --- | --- | --- |
| Hochrangige asynchrone QUIC-Client-/Server-Verbindungen und -Streams | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Sans-I/O-Paket-Parsing, 24-Varianten-Frame-Codec und Transportparameter | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Typisierter Verbindungs-Zustandsautomat, Stream-Assemblierung und UDP-Pumpe | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Verlusterkennung, RTT-Schätzung, Pacing und Staukontrolle | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Paketschutz, Header-Schutz, Schlüsselaktualisierungen und Retry-/Adress-Tokens | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Pfadvalidierung, DPLPMTUD, QUIC-LB-CIDs und Multipath-Scheduling | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Schnellstart {#quick-start}

Validieren Sie QUIC-Konstanten für die Versionsaushandlung und konstruieren Sie eine Wire-sichere `ConnectionId`, ohne einen UDP-Socket zu öffnen:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Spezifikationsabgleich {#specification-alignment}

| Spec | Titel | Umfang |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Paket-Framing, Streams, Flusssteuerung, Pfadvalidierung, CID-Rotation, Idle-Timeout |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial- / Handshake- / 1-RTT-Paketschutz, Header-Schutz, Schlüsselaktualisierung |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Buchführung ACK-auslösender Pakete, RTT-Schätzer, PTO, NewReno, Pacer |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | `DATAGRAM`-Frames (`0x30`/`0x31`) und `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Staukontroll-Algorithmus `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | DPLPMTUD-Zustandsautomat `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Versionskonstanten & GREASE (sowie RFC 9369 `VERSION_2`, RFC 8701) | `version`-Konstanten und GREASE-Behandlung |

## Modulkarte {#module-map}

| Bereich | Modul | Zentrale Typen & Funktionen |
| --- | --- | --- |
| Laufzeit-Handles | `core.net.quic` & `core.net.quic.{connection, stream}` | `QuicConfig` (Wurzel), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Fehler | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Versionierung | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| Connection IDs | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| CID-Pool | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| Load-Balancer-CIDs | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (QUIC-LB-Routing) |
| Paketschicht | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Frame-Codec | `core.net.quic.frame` | `QuicFrame` (24 Varianten), `decode_frame`, `encode_frame`, `decode_all_frames` |
| ACK-Bereiche | `core.net.quic.ack_ranges` | `AckRanges` (überlappungsfrei, streng absteigend, Lücke ≥ 2) |
| Transportparameter | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Kryptographie | `core.net.quic.crypto` & `core.net.quic.connection_sm.{keys, aead}` | Initial-Secrets/-Schlüssel, Header-Schutz, Retry-Tag (`crypto`); Handshake-/1-RTT-Schlüsselableitung und `QuicSpaceKeys`-AEAD (`connection_sm.{keys, aead}`) |
| Pfadvalidierung | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, Anti-Amplifikation |
| Path-MTU-Erkennung | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Multipath-Scheduling | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Stream-Zustandsautomat | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Verbindungs-Zustandsautomat | `core.net.quic.connection_sm` | Typisierte Phasen (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Stateless Reset | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Verlust & Wiederherstellung | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Staukontrolle | `core.net.quic.recovery.cc` | Protokoll `CongestionCtrl` + re-exportierte `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| Schlüsselaktualisierung (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | Token-Bucket-`Pacer`, `PacerDecision` |
| Idle-Timer (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Adress-Tokens (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Transport / UDP-Pumpe | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Hochrangige Fassade | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Observability | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` gibt `Maybe<PathId>` zurück und wählt
den berechtigten Pfad mit dem niedrigsten Verhältnis aus bisherigen Auswahlen
und Gewicht (Gleichstände folgen der Pfadreihenfolge). Ausgemusterte Pfade und
Pfade mit Gewicht null werden übersprungen; eine leere Menge berechtigter Pfade
liefert `Maybe.None`.

## Architektur {#architecture}

Jede Verbindung steuert den TX-Paketzusammenbau und das Pacing, die
RX-Paketentschlüsselung und den Frame-Dispatch sowie die Timer für
Verlusterkennung / PTO innerhalb einer einzigen abbruchbewussten
`ConnectionPump.run`-`loop` + `select` (die Abbruch, `sleep_until` und
`UdpRecvFuture` multiplext) statt über losgelöste Tasks:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ Verlusterkennung    │<─── PTO- / OnAck-Callbacks       │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│  App schreibt ──> ┌─────────────────┐   Pacing   ┌───────────────┐          │
│                   │  TX: Pumpe      │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│  App liest   <───  │  RX: Pumpe      │<─── Datagramm ────┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│     Verbindungs-SM (typisiert) ──> Stream-FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Drei Entwurfsprinzipien prägen jede Schicht:

1. **Geprüfte Protokollinvarianten** — Konstruktoren und Zustandsübergänge
   erzwingen Disjunktheit der ACK-Bereiche (`AckRanges`),
   Anti-Amplifikations-Grenzen (`sent <= 3 * received` vor der Pfadvalidierung),
   Obergrenzen aktiver CIDs (`CidPool`), das minimale NewReno-Staufenster
   (`2 * MAX_DATAGRAM_SIZE`) sowie die Transportparametergrenzen aus
   RFC 9000 §18.2.
2. **Typisierte Phasenübergänge** — `QuicConnectionSm<S>` schreitet durch
   `Initial`, `Handshake`, `OneRtt`, `Closing` und `Draining` fort, indem es den
   vorherigen Zustand konsumiert, sodass 1-RTT-Frames vor Abschluss des
   Handshakes nicht gesendet werden können.
3. **Abbruch in einer Einzelschleife** — `ConnectionPump.run` treibt TX, RX und
   Wiederherstellungs-Timer kooperativ in einer einzigen `select`-Schleife an,
   die durch ein `CancellationToken` geschützt ist, sodass beim Herunterfahren
   alle drei sauber gemeinsam anhalten.

### Stream-Reassemblierung und CID-Rotation {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` liefert das zusammenhängende Präfix ab dem nächsten
  ungelesenen Byte zusammen mit einem Flag, ob der Stream seine Endgröße
  erreicht hat. Lücken belassen spätere Chunks gepuffert, und überlappende oder
  wiederholte Fragmente liefern jedes Byte genau einmal aus.
- `CidPool.on_new_connection_id(...)` prüft das aktive CID-Limit nach
  Berücksichtigung vorgeschlagener Rückzüge, liefert bei Aufnahme die
  zurückzuziehenden Sequenzen und lässt bei Ablehnung aktive IDs und
  Rückzugsgrenzen unverändert.

## Protokollinvarianten {#protocol-invariants}

Zentrale Invarianten aus RFC 9000 / 9001 / 9002, die im gesamten Modulbaum
durchgesetzt werden:

| Invariante | Durchgesetzt in |
| --- | --- |
| `VERSION_1`, `VERSION_2` und `VERSION_NEGOTIATION` sind paarweise verschieden; GREASE-Versionen entsprechen `0x?A?A?A?A` | `core.net.quic.version` |
| Die Länge von `ConnectionId` liegt strikt im Bereich `0..=20` Bytes | `core.net.quic.connection_id` |
| `AckRanges` bleibt überlappungsfrei, streng absteigend, mit Lücke ≥ 2 | `core.net.quic.ack_ranges` |
| Die Paketnummernvergabe pro Raum ist streng monoton (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| Das NewReno-Staufenster bleibt mindestens bei `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Die Anzahl aktiver Peer-CIDs überschreitet niemals `active_connection_id_limit` | `core.net.quic.cid_pool` |
| Server-Ausgaben vor der Validierung erfüllen Anti-Amplifikation (`sent <= 3 * received`) | `core.net.quic.path` |
| Transportparameter erfüllen alle Grenzen aus RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Die Idle-Timeout-Frist rückt gemäß RFC 9000 §10.1 monoton vor | `core.net.quic.idle_timeout` |

## Hochrangige Client-/Server-API und UDP-Transport {#high-level-client-server-api-and-udp-transport}

Für Anwendungscode exportiert `core.net.quic` die Typen `QuicConfig`,
`QuicConnection`, `QuicListener` und `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` stellt zusätzlich Options-Builder für Endpunkte
(`QuicClientOptions`, `QuicServerOptions`) sowie aufgeteilte Stream-Hälften
(`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` unter
Beibehaltung der Stream-ID) bereit. Die Options-Builder legen
`transport_params()` offen (1 MiB Client-Verbindungsfenster, 10 MiB
Server-Verbindungsfenster); beachten Sie, dass `QuicClient.connect` und
`QuicServer.bind` in `core.net.quic.api` derzeit nicht verdrahtete Stubs sind,
die `Result.Err(...)` zurückgeben (verwenden Sie
`core.net.quic.{QuicConnection, QuicListener}` oder `connection_sm` +
`RealUdpTransport` / `ServerListener`).

Auf der Transportschicht:

- `RealUdpTransport.bind` bindet eine UDP-Adresse (`local_addr()` liefert den
  zugewiesenen ephemeren Port beim Binden auf Port `0`), liefert vollständige
  Datagramme (`bytes()`, `peer_address()`, `ecn()`), lehnt Datagramme oberhalb
  von `max_datagram_size()` mit `TransportError.TooLarge` ab und gibt den Port
  bei `close()` frei. `core.net.quic.transport.batch_io` definiert die
  Batch-UDP-Schnittstelle (`RealBatchUdp`, `BatchCapabilities`), wobei die
  Linux-Kernel-Hooks für `recvmmsg`/`sendmmsg` derzeit nicht verdrahtet sind
  und auf Einzel-Datagramm-I/O zurückfallen.
- `ServerListener.bind` multiplext einen einzelnen UDP-Socket über eingehende
  Verbindungen mittels `receive_one().await` und `accept().await` und leitet
  erneut gesendete Client-Initials unabhängig davon weiter, ob sie an die
  ursprüngliche DCID oder die vom Server gewählte SCID adressiert sind.
- `SimNetwork` bietet ein deterministisches In-Memory-Datagrammnetzwerk mit
  konfigurierbarem Paketverlust für Simulationstests (`with_reorder_rate_bp`
  wird auf `SimNetwork` gespeichert, während Umsortierung und
  Latenzsimulation in `SimUdpTransport` noch nicht angewendet werden).

:::note{title="Interpreter-Hinweis für dynamische TLS-Credentials"}
Das Freigeben der letzten Server-Sitzung auf `ServerListener` kann im
Interpreter derzeit nach der Freigabe des UDP-Ports einen Zerstörungsfehler auf
einem geboxten TLS-Credential melden.
:::

## Auf `connection_sm` hinabsteigen {#dropping-down-to-connectionsm}

Verwenden Sie `core.net.quic.connection_sm`, wenn Sie QUIC mit einer eigenen
Datagrammschicht oder `SimNetwork` integrieren. `QuicConnectionSm<S>` schreitet
über konsumierende Übergänge voran (`promote_to_handshake`, `promote_to_app`,
`close`, `recv_peer_close`).
`core.net.quic.connection_sm.handshake_driver.HandshakeDriver` nimmt
TLS-Fragmente über `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))`
entgegen (`CryptoChunk` liegt in `core.net.quic.connection_sm.dispatch`) und
legt den verifizierten Abschluss über `completion()` offen.

| Event-Loop-Schritt | Einstiegspunkt |
| --- | --- |
| Eingehendes Paket parsen | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Ausgehende Frames entleeren | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Handshake-Abschluss prüfen | `HandshakeDriver.handshake_complete() -> Bool`, danach `promote_to_app` |
| Pfad-Timer fortschalten | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Staukontrolle {#congestion-control}

Alle drei Controller implementieren `core.net.quic.recovery.cc.CongestionCtrl`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — Referenzalgorithmus gemäß RFC 9002, Standard in `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — kubischer Wachstumscontroller gemäß RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — BBR-Zustandsautomat (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) mit fensterbasierten Bandbreiten- und Min-RTT-Filtern.

## Observability {#observability}

Befüllen Sie `QuicStats` über `set_counter` (kumulative Summen) und `set_gauge`
(Momentanwerte wie geglättete RTT) mit typisierten Metriknamen aus
`core.net.quic.stats`. `EndpointStats.merge_connection` summiert Zähler über
Snapshots hinweg (vermeiden Sie das doppelte Zusammenführen desselben
kumulativen Snapshots) und behält den jüngsten Gauge-Wert ungleich null.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Endpunkt-Messwerte tragen kein Verbindungslabel; aggregierte Verbindungs-Messwerte
verwenden `conn="aggregate"`.

## Vertiefungsseiten {#deep-dive-pages}

- [Frames (RFC 9000 §19)](/de/docs/stdlib/net/quic/frames) — alle 24 `QuicFrame`-Varianten, Varint-Kodierung, ACK-auslösende und Probing-Regeln.
- [Pakete (RFC 9000 §17)](/de/docs/stdlib/net/quic/packets) — Long-Header Initial / Handshake / 0-RTT / Retry, Short-Header 1-RTT, Version Negotiation, Coalescing.
- [Kryptographie (RFC 9001)](/de/docs/stdlib/net/quic/crypto) — Initial-Secrets, AEAD-Seal/Open, Header-Schutz, Retry-Integritätstag, Schlüsselaktualisierungen.
- [Transportparameter (RFC 9000 §18)](/de/docs/stdlib/net/quic/transport-params) — vollständiger Parameterkatalog, Grenzenvalidierung, Wire-Layout.
- [Wiederherstellung (RFC 9002)](/de/docs/stdlib/net/quic/recovery) — Verlusterkennung, RTT-Schätzer, PTO-Backoff, NewReno / CUBIC / BBR, Pacing, PMTU-Erkennung.

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.net.quic` (Dachmodul) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Siehe auch {#see-also}

- [`core.net.h3` / `core.net.http3`](/de/docs/stdlib/net/http3/) — HTTP/3 und QPACK auf Basis von QUIC.
- [`core.net.tls13`](/de/docs/stdlib/net/tls/) — TLS-1.3-Handshake, transportiert in QUIC-`CRYPTO`-Frames.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — HTTP-Server-Framework mit Integration von QUIC-/HTTP/3-Endpunkten.
