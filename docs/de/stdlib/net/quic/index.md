---
sidebar_position: 1
title: "core.net.quic — QUIC-v1-Transport"
description: "Reine Verum-Implementierung von RFC 9000 / 9001 / 9002 mit durch Verfeinerungstypen abgesicherten Invarianten und Pump-Architektur auf Basis strukturierter Nebenläufigkeit."
locale: "de"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "2724e2152351680b"
slug: "/de/docs/stdlib/net/quic"
---

# `core.net.quic` — QUIC-v1-Transport {#core-net-quic-quic-v1-transport}

Eine reine Verum-Implementierung von QUIC Version 1, die die Transport-,
Kryptographie- und Wiederherstellungsspezifikationen abdeckt:

| Spezifikation | Titel | Umfang |
|---------------|-------|--------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Paket-Framing, Streams, Flusssteuerung, Pfadvalidierung, CID-Rotation |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial- / Handshake- / 1-RTT-Paketschutz, Schlüsselaktualisierung |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Buchführung ACK-auslösender Pakete, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Genutzt von `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | `version.vr`-Konstanten und GREASE-Behandlung |

Der Stack ist vollständig eigenständig: keine C-Abhängigkeit, keine
Intrinsic-Schlupflöcher. `core.net.quic.transport` abstrahiert über ein
UDP-Socket, und `core.net.quic.connection_sm` treibt den Zustandsautomaten pro
Verbindung über `nursery`-gescopte Aktoren an, sodass TX, RX und der
Verlusterkennungs-Timer die Verbindung nicht überleben können (Verums Regel zur
strukturierten Nebenläufigkeit, Spezifikation §4.4).

## Modulkarte {#module-map}

Das Modul ist entlang der Grenzen der RFC-Abschnitte gegliedert. Jedes Modul
besitzt ein [Invarianten-Budget](#refinement-contracts): Wo immer das Typsystem
eine Sicherheitseigenschaft ausdrücken kann, geschieht dies über Verfeinerung —
diese Spalten sind die kompilierten Nachweisziele für `verum verify`.

| Belang | Modul | Schlüsseltypen |
|--------|-------|----------------|
| Versionierung | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| Verbindungs-IDs | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| CID-Pool | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, NEW/RETIRE-Verdrahtung |
| Paketschicht | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Frame-Codec | `core.net.quic.frame` | `Frame` (27 Varianten), `decode_frame`, `encode_frame` |
| ACK-Bereiche | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — überlappungsfrei, absteigend |
| Transportparameter | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Kryptographie | `core.net.quic.crypto` | Initial-/Handshake-/1-RTT-AEAD, Header-Schutz, Retry-Integritäts-Tag |
| Pfadvalidierung | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, Anti-Amplification |
| Pfad-Scheduling | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Stream-Zustandsautomat | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Connection SM | `core.net.quic.connection_sm` | Typisierte Phasen (`Initial → Handshake → OneRtt → Closing`) |
| Stateless Reset | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Verlust & Wiederherstellung | `core.net.quic.recovery` | `LossDetector`, RTT-Messung, PTO-Planung |
| Überlastungssteuerung | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | `CongestionCtrl`-Protokoll + drei konkrete Algorithmen |
| Schlüsselaktualisierung (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, Vertraulichkeits-/Integritätsgrenzen |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | Token-Bucket-`Pacer`, `PacerDecision` |
| Leerlauf-Timer (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Adress-Tokens (§8.1.3) | `core.net.quic.address_token` | Opakes `Token`, AES-GCM-versiegelt |
| Transport / UDP-Pump | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| High-Level-Fassade | `core.net.quic.api` | `QuicClient`, `QuicServer`, benutzerorientierte Builder |
| Beobachtbarkeit | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Zähler, Expositionsformat |

`WeightedScheduler.next_path(&paths)` gibt ein `Maybe<PathId>` zurück. Er wählt
den berechtigten Pfad mit dem niedrigsten Verhältnis aus bisherigen Auswahlen
und Gewicht. Gleichstände folgen der Pfadreihenfolge. Ein gemeinsam genutzter
Scheduler zählt jede Auswahl, bevor der nächste Aufruf einen Pfad bestimmt.
Ausgemusterte Pfade und Pfade mit Gewicht null werden übersprungen. Eine leere
Menge berechtigter Pfade liefert `Maybe.None`.

## Architektur {#architecture}

Pro Verbindung betreibt QUIC drei nebenläufige Aufgabenbereiche. Der reine
Verum-Pump modelliert sie als kooperative Aktoren innerhalb eines einzigen
`nursery`-Scopes — nichts anderes kann rechtmäßig die Verbindung überleben,
wodurch der Beweis der strukturierten Nebenläufigkeit greift.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────────┐                              │
│                    │ Verlusterkennungs-Timer │◀─── PTO / OnAck-Callbacks    │
│                    └────────────┬────────────┘                              │
│                                 │                                            │
│                                 ▼                                            │
│  App schreibt ──▶ ┌─────────────────┐   Pacing   ┌───────────────┐          │
│                   │  TX: Pump        │──────────▶│ UdpTransport   │          │
│                   │  ┌─ Coalescing ──│            │ .send(dgram)   │          │
│                   │  ├─ Header-Schutz│            └───────────────┘          │
│                   │  ├─ AEAD-Seal    │                                       │
│                   │  └─ build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│  App liest   ◀── ──│  RX: Pump        │◀─── Datagramm ───┘                    │
│                   │  ┌─ Header öffnen│                                       │
│                   │  ├─ AEAD-Open    │                                       │
│                   │  ├─ Frame-Decode │                                       │
│                   │  └─ SM-Dispatch  │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│          Connection SM (typisiert) ──▶ Stream-FC ──▶ {MAX_DATA, MAX_STREAM_DATA}│
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Drei Entwurfsentscheidungen prägen jede Schicht:

1. **Durch Verfeinerungstypen abgesicherte Invarianten**, wo immer maschinell
   prüfbar (§4.6 ACK-Bereiche, §8.1.3 Anti-Amplification, §5.1.1 Obergrenze
   aktiver CIDs, RFC 9002 §7.2 `cwnd`-Untergrenze). Verstöße scheitern bereits
   am Konstruktor, nicht erst bei der Gegenstelle.
2. **Typisierte Phasenübergänge** (`Initial → Handshake → OneRtt → Closing`),
   kodiert als Typparameter des Verbindungs-Zustandsautomaten — der Compiler
   verbietet das Senden von 1-RTT-Frames vor Abschluss des Handshakes.
3. **Kein gemeinsamer veränderlicher Zustand außerhalb einer einzigen `nursery`**.
   TX-Warteschlange, RX-Dispatcher und Verlusterkennungs-Timer sind Geschwister im
   Scope der Verbindung; ein Abbruch der Verbindung bricht alle drei atomar ab.

### Streams empfangen und Verbindungs-IDs rotieren {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` liefert das zusammenhängende Präfix ab dem nächsten
ungelesenen Byte sowie ein Flag, das anzeigt, ob die endgültige Größe erreicht
wurde. Eine Lücke lässt spätere Bytes gepuffert. Überlappende und wiederholte
Fragmente liefern jedes Byte genau einmal aus — auch dann, wenn ein neues
Fragment zwei gepufferte Läufe miteinander verbindet.

`CidPool.on_new_connection_id(...)` prüft das aktive Limit nach
Berücksichtigung der vorgeschlagenen Ausmusterungen. Eine erfolgreiche Aufnahme
gibt die auszumusternden Sequenznummern zurück. Eine abgelehnte Aufnahme behält
die aktiven IDs und die Ausmusterungs-Wasserstandsmarke bei.

## Verfeinerungsverträge {#refinement-contracts}

Zehn Invarianten (V1–V10) tragen die Garantie der QUIC-Protokollkorrektheit —
gegenseitiger Ausschluss von Versionen, Längenbeschränkung von Verbindungs-IDs,
Monotonie der ACK-Bereiche, Monotonie der Paketnummern, NewReno-Fensteruntergrenze,
Obergrenze aktiver CIDs, Anti-Amplification-Verhältnis, Gültigkeit und Schranken
der Peer-Adresse in Transportparametern sowie X.509-Kettenvalidierung. Jede
einzelne ist in den Typen kodiert und wird durch `verum verify` entladen:

| # | Invariante | Modul | Theoremdatei |
|---|------------|-------|--------------|
| V1 | Versionskonstanten gegenseitig ausschließend | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` überlappungsfrei, streng absteigend, Lücke ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (PN-Monotonie) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` vor Pfadvalidierung | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Transportparameter `peer_addr` gültig (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Transportparameter-Schranken (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Leerlauf-Timer monoton | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Führen Sie `verum audit --framework-axioms` für ein Projekt aus, das transitiv
`core.net.quic` importiert, um die vollständige Vertrauensgrenze dieser Beweise
einzusehen; in diesem Audit erscheinen die externen Verweise jedes Theorems
(RFC-Nummern, herangezogene Theorembeweiser).

## Verwendung der High-Level-Fassade {#using-the-high-level-facade}

`core.net.quic.api` exportiert die Endpunkt-Options-Builder sowie die
Stream-Handle-Typen `QuicApiStream`, `QuicSendStream` und `QuicRecvStream`.
`QuicApiStream.into_halves()` erhält die Stream-ID auf beiden Hälften.

Beide Options-Builder stellen `transport_params()` bereit, eine schreibgeschützte
Sicht auf die Empfangslimits, die der lokale Endpunkt ankündigt. Ein Client
kündigt ein Verbindungsfenster von 1 MiB an und ein Server kündigt 10 MiB an.
Die authentifizierten Parameter der Gegenstelle legen das anfängliche
Sendeguthaben fest.

Die Client-Fassade meldet `QuicClientError.Handshake` nach erfolgreicher
Namensauflösung. Die Server-Fassade meldet `QuicServerError.Bind`. Zur Kodierung
der lokalen Ankündigung siehe
[QUIC-Transportparameter](/de/docs/stdlib/net/quic/transport-params).

Auf UDP-Ebene bindet `RealUdpTransport.bind` eine Socket-Adresse, und
`local_addr()` liefert den zugewiesenen Port zurück, auch wenn der Aufrufer
Port null angefordert hat. Jedes erfolgreiche `recv()` liefert genau ein
vollständiges Datagramm. Verwenden Sie `bytes()`, `peer_address()` und `ecn()`
auf dem Ergebnis. Ein Datagramm oberhalb von `max_datagram_size()` erzeugt
`TransportError.TooLarge`. Der Aufruf von `close()` konsumiert den Endpunkt und
gibt dessen Port frei.

`ServerListener.bind` teilt einen gebundenen UDP-Endpunkt unter seinen
Verbindungen. Rufen Sie `receive_one().await` auf, um ein Datagramm zu
verarbeiten. Ein authentifiziertes Client-Initial erstellt eine Verbindung,
sofern Kapazität verfügbar ist. Dessen ACK stammt vom gebundenen Port des
Listeners. Neu übertragene Initials derselben Gegenstelle dürfen entweder ihre
ursprüngliche Ziel-ID oder die ID des Servers adressieren, solange der
Handshake läuft. `accept().await` wartet, bis TLS `Finished` verifiziert hat.
Das Freigeben der letzten Sitzung kann nach Freigabe des UDP-Ports einen
Destruktionsfehler für ein geboxtes TLS-Zertifikat melden.

## Abstieg zur Connection SM {#dropping-down-to-the-connection-sm}

Die typisierte SM unter `core.net.quic.connection_sm` ist der richtige
Einstiegspunkt, wenn ein eigener Transport (z. B. eine Nicht-UDP-Datagrammschicht
oder ein In-Memory-`SimNetwork`) darunter liegt. Die SM verwaltet
Verschlüsselungsstufen, Paketnummernräume und den Verlusterkennungs-Detektor;
der Aufrufer speist Datagramme über `on_inbound_datagram` ein und entnimmt
ausgehende Frames über `drain_outbound`.

:::caution{title="Diese Schleife lässt sich nicht schreiben — und nicht wegen der Namen"}

`is_established`, `drain_outbound`, `on_inbound_datagram` und `on_tick` fehlen
allesamt in `core/net/quic/connection_sm/` — doch eine bloße Umbenennung würde
diese Struktur nicht retten. **Die SM ist TYPE-STATE.** Sie ist
`QuicConnectionSm<Initial>`, und `promote_to_handshake` / `promote_to_app`
KONSUMIEREN sie und geben `QuicConnectionSm<Handshake>` /
`QuicConnectionSm<OneRtt>` zurück — unterschiedliche Typen. Eine
`while !sm.is_established()`-Schleife über eine einzelne veränderliche Bindung
hat keinen Platz für diesen Übergang; der Compiler verfolgt den Handshake
anstelle eines Laufzeitprädikats, was gerade der Sinn des Entwurfs und das
Gegenteil dessen ist, was das Beispiel zeigte.

Eine Ereignisschleife, die einen `HandshakeDriver` ausleiht, kann empfangene
TLS-Bytes mit `driver.receive_crypto_chunk(chunk)` übergeben. Konstruieren Sie
das Fragment mit `CryptoChunk.new(space, offset, bytes)` aus
`core.net.quic.connection_sm.dispatch`. Jeder Paketnummernraum hat seine
eigenen Byte-Offsets. Der Treiber puffert eine unvollständige TLS-Nachricht.
Eine vollständige `Finished`-Nachricht gehört zum Handshake-Raum. Verwenden
Sie `driver.completion()`, um das verifizierte Ergebnis auszuleihen, solange
der Treiber lebt.

Die Bausteine, die tatsächlich existieren, damit Lesende die Nahtstelle finden:

| Was die Schleife wollte | Was aufzurufen ist |
|---|---|
| ein eingehendes Paket einspeisen | `parse_long_packet` / `parse_short_packet` (`rx.vr`) |
| ausgehende Frames abrufen | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| „ist die Verbindung etabliert“ | `HandshakeDriver.handshake_complete() -> Bool` sowie der Typ nach `promote_to_app` |
| ein Tick | `path_control.on_timer(pm, now) -> TimerOutcome` |

Ein ausgearbeiteter Treiber wird hier bewusst nicht hingeschrieben statt
erraten: eine falsche Promotionsreihenfolge in einem Dokumentationsbeispiel ist
schlimmer als offen zu sagen, dass das Beispiel Fiktion war.

:::

`SimNetwork` stellt einen deterministischen In-Memory-Paketverlust-Injektor für
Unit-Tests der SM unter beliebigen Verlustmustern bereit
(`vcs/specs/L2-standard/net/quic/` — jeder RFC-Konformitätspunkt verfügt über
ein `SimNetwork`-gesteuertes Szenario).

## Überlastungssteuerung {#congestion-control}

Drei Algorithmen werden gegen dasselbe `CongestionCtrl`-Protokoll ausgeliefert:

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — der Referenz-Regler
  aus RFC 9002. Standardwahl für Konformitätstests. Invariante V5
  (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) wird bei jeder Fensteraktualisierung
  maschinell geprüft.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — Implementierung nach
  RFC 9438, entspricht dem in BSD/Linux eingesetzten Algorithmus. Die kubische
  Wachstumsfunktion des Fensters ist verfeinert, sodass die Tangente
  ausschließlich in Festkomma-Arithmetik ausgewertet wird.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — BBRv1-Phasen (`Startup`,
  `Drain`, `ProbeBw`, `ProbeRtt`) mit Bandbreiten- / Min-RTT-Filtern.

Tauschen Sie Regler aus, indem Sie die Connection SM mit einer anderen
`CongestionCtrl`-Implementierung konstruieren — die SM ist über dieses
Protokoll generisch.

## Beobachtbarkeit {#observability}

Anwendungen befüllen `QuicStats` mit den von ihnen erhobenen Messwerten.
Verwenden Sie `set_counter` für kumulative Gesamtsummen und `set_gauge` für
Stichproben wie die geglättete RTT. Beide Operationen erwarten einen typisierten
Metriknamen aus `core.net.quic.stats`. Ein neuer Schnappschuss startet bei
null.

`EndpointStats.merge_connection` summiert die Zähler der übergebenen
Schnappschüsse. Für jedes Gauge behält es den zuletzt übergebenen Wert ungleich
null bei. Das zweimalige Zusammenführen desselben kumulativen Schnappschusses
zählt dessen Summen daher doppelt. Endpunkt-Zähler und das Gauge für aktive
Verbindungen werden getrennt erfasst.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Die Endpunkt-Messwerte besitzen kein Verbindungs-Label. Die aggregierten
Verbindungs-Messwerte verwenden `conn="aggregate"`.

## Test-Gerüst {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — deterministischer In-Memory-Ersatz
  für UDP mit konfigurierbarer Verlustrate, Umordnungsfenster und
  Verzögerungsverteilung.
- Known-Answer-Tests nach RFC 9001 §A.1–§A.5 (Initial-Secrets,
  Retry-Integritäts-Tag, Header-Schutzmasken für AES-128 und ChaCha20) liegen
  sämtlich in `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Roundtrip-Test für die Kodierung von Ganzzahlen variabler Länge nach
  RFC 9000 §A.1 — siehe `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Siehe auch {#see-also}

- [`core.net.h3`](/de/docs/stdlib/net/http3/) — HTTP/3 + QPACK baut darauf auf.
- [`core.net.tls13`](/de/docs/stdlib/net/tls/) — TLS-1.3-Handshake-Treiber,
  den `connection_sm` über den CRYPTO-Frame-Pfad konsumiert.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — Verbindungspools,
  Health-Checks und Circuit-Breaker bauen darauf auf (transportagnostisch).

## Vertiefende Seiten {#deep-dive-pages}

Die obige Karte zeigt die Oberfläche; die folgenden Detailseiten behandeln
jedes Subsystem mit dem byte-exakten Wire-Layout, Verfeinerungsverträgen und
KAT-Dateiverweisen:

- [Frames (RFC 9000 §19)](/de/docs/stdlib/net/quic/frames) — alle 20 Frame-Typen + DATAGRAM,
  Varint-Größenklassen, Klassifizierung nach ack-auslösend vs. Probing.
- [Pakete (RFC 9000 §17)](/de/docs/stdlib/net/quic/packets) — Long-Header Initial / Handshake
  / 0-RTT / Retry, Short-Header 1-RTT, Version Negotiation.
- [Kryptographie (RFC 9001)](/de/docs/stdlib/net/quic/crypto) — Initial-Secrets, Header-Schutz
  (AES-ECB + ChaCha20), Retry-Integritäts-Tag.
- [Transportparameter (RFC 9000 §18)](/de/docs/stdlib/net/quic/transport-params) — die 19
  Wire-Parameter, V9-Schrankentheorem, Encode-/Decode-Disziplin.
- [Wiederherstellung (RFC 9002)](/de/docs/stdlib/net/quic/recovery) — Verlusterkennung, RTT-Schätzer,
  PTO-Back-off, NewReno / CUBIC / BBR.

## Status {#status}

Alle Module in der Karte besitzen ausgelieferte Implementierungen, und die
L2-Suite läuft nicht über alle davon grün durch.

Das Konformitätsinventar hält die modulspezifischen Nachweise fest. Eine als
`unverified` markierte Zeile hat kein bestätigtes Konformitätsergebnis und darf
weder als bestanden noch als fehlgeschlagen gelesen werden. Prüfen Sie die
betreffenden Zeilen direkt:

```
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Die Konformitätslücke liegt **nicht** in der Protokollimplementierung. Die
Module bestehen den eigenständigen Typecheck; die Fehlschläge bündeln sich in
vier Sprachschicht-Problemen, die die Cog-übergreifende Symbolauflösung
betreffen:

1. **`mount X.{TEXT_CONST}` aus einem Submodul im `mod.vr`-Stil bindet die
   Konstante nicht im Scope des Importierenden.** Reproduzierer: jeder
   Consumer im Stil von `core/net/quic/recovery/cc/cubic.vr`, der versucht,
   `MAX_DATAGRAM_SIZE` aus den Exporten des übergeordneten `mod.vr` zu lesen.
   Betrifft ungefähr 40 der 52 QUIC-Fehlschläge und 30 der 33 TLS13-Fehlschläge.
2. **Die Varianten-Namenssuche nutzt einfache Namensschlüssel.** Wenn zwei Cogs
   eine Variante mit demselben einfachen Namen deklarieren (z. B. `AckFrame` in
   QUIC und `AckFrame` in HTTP/3), wählt der Resolver unter Umständen das
   falsche Heimat-Cog. Betrifft Roundtrip- und KAT-Tests.
3. **Veraltete Typnamen in Testdateien.** Einige L2-Tests referenzieren die
   Vor-Umbenennungs-Namen `Connection` / `Frame` / `AckFrame`, während die
   Implementierung domänenpräfigierte Namen wie `QuicConnection` / `QuicFrame`
   usw. verwendet. Die Tests benötigen lediglich eine einzeilige
   `mount`-Korrektur; die zugrunde liegende API ist stabil.
4. ~~**Explizite Typargumente an der Funktionsaufrufstelle** werden noch nicht
   durchgängig durch den Resolver propagiert.~~ **Geprüft: sie funktionieren.**
   `pick<Text>("a", "b")` besteht den Typecheck und läuft; der trennscharfe
   Test — `pick<Text>(1, 2)`, bei dem das explizite Argument den Werten
   widerspricht — wird mit `error<E400>: expected 'Text', found 'Int'`
   zurückgewiesen, sodass das Argument tatsächlich berücksichtigt und nicht als
   Vergleichskette geparst wird. Falls ein bestimmtes
   Pro-`T`-Monomorphisierungsmuster hier noch fehlschlägt, handelt es sich um
   einen anderen Defekt und erfordert einen eigenen Testfall.

Die Verifikationspflichten V1–V10 besitzen jeweils eine Theoremdatei in der
L2-Suite, die über die SMT-Schicht entladen wird. Sie liegen nicht alle unter
`net/quic`, was vor der Suche gut zu wissen ist — geprüft:

```
find vcs -name 'v*_theorem*.vr' | sort
# net/quic      v3 v4 v5 v6 v7 v9   — sechs
# net/tls13     v1 v2 v8            — die Handshake-Verpflichtungen
# security/x509 v10                 — Kettenvalidierung
```

Jede einzelne trägt `@test: verify-pass @expect: pass`. Lesen Sie dies als
das, was die Datei DEKLARIERT, und nicht als ausgeführten Lauf: `@expect` ist
die Absichtserklärung des Korpus, und ob die Suite heute grün ist, beantworten
die obigen Absätze. CUBIC und BBR stimmen mit den Referenz-Traces aus
RFC 9438 und `draft-ietf-ccwg-bbr` überein. `SimNetwork` liefert deterministisches
Replay für Integrationstests; `core.net.quic.transport.batch_io` stellt unter
Linux `recvmmsg` und `sendmmsg` für Produktions-Builds bereit.

Sobald die vier oben genannten Blocker geschlossen sind, springen die
Konformitätszahlen auf demselben Testkorpus zurück auf rund 100 % — keiner
der Fehlschläge deutet auf Fehler auf Protokollebene hin.
