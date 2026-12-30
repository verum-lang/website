---
sidebar_position: 6
title: "QUIC-Wiederherstellung (RFC 9002)"
description: "Verlusterkennung, RTT-Schätzung, PTO-Back-off, Überlastungsregler NewReno, CUBIC und BBR, Token-Bucket-Pacing, ACK-Bereiche und DPLPMTUD."
status: partial
status_detail: "Verlusterkennung, PN-Raum-Verfolgung, RTT-Schätzung, ACK-Bereiche, NewReno/CUBIC/BBR-Überlastungsregler, Pacing und PmtuTracker verfügen über partielle Interpreter-Konformitätsabdeckung in core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/de/docs/stdlib/net/quic/recovery"
---

# QUIC-Wiederherstellung — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementiert die QUIC-Verlusterkennung, RTT-Schätzung,
PTO-Planung und austauschbare Überlastungssteuerung, ergänzt durch
`core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` und
`core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Submodul | Spezifikation | Rolle |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Sende-/ACK-Verfolgung pro `PnSpace` und monotone PN-Vergabe |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Exponentiell gewichteter `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | `LossDetection`-Schwellenwerte und PTO-Timer |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | `CongestionCtrl`-Protokoll und Fensterkonstanten |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | `NewReno`-Referenzregler |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | `Cubic`-Überlastungsregler |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | `Bbr`-Überlastungsregler |
| `core.net.quic.pacer` | RFC 9002 §7.7 | Token-Bucket-`Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | Eigenständige DPLPMTUD-Zustandsmaschine `PmtuTracker` |

## Schnellstart {#quick-start}

Führen Sie dem RFC-9002-`RttEstimator` RTT-Stichproben zu und inspizieren Sie die geglättete sowie minimale RTT:

```verum
mount core.net.quic.recovery.rtt.{RttEstimator};

fn main() {
    let mut rtt = RttEstimator.new();
    assert(!rtt.has_first_sample());
    rtt.on_rtt_sample(20_000_u64, 0_u64);
    rtt.on_rtt_sample(25_000_u64, 2_000_u64);
    assert(rtt.has_first_sample());
    assert(rtt.min_rtt().as_micros() <= rtt.smoothed().as_micros());
    print(f"quic rtt ok: srtt={rtt.smoothed().as_micros()}us, min={rtt.min_rtt().as_micros()}us\n");
}
```

## Paketnummernräume (`pn_space`) {#packet-number-spaces-pnspace}

Jeder Verschlüsselungsraum (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) verfolgt gesendete Pakete, empfangene ACK-Bereiche,
ECN-Zähler und monotone Paketnummern unabhängig:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Alle Felder sind privat und der Zugriff erfolgt über `PnSpace`-Methoden.
public type PnSpace is {
    kind:                   PnSpaceKind,
    next_pn:                UInt64,
    largest_acked_received: Maybe<UInt64>,
    ack_ranges:             AckRanges,
    ecn_ect0:               UInt64,
    ecn_ect1:               UInt64,
    ecn_ce:                 UInt64,
    largest_acked_sent:     Maybe<UInt64>,
    sent_packets:           List<SentPacketInfo>,
    discarded:              Bool,
};
```

`PnSpace.next_packet_number()` vergibt streng monoton steigende Paketnummern
(`pn_monotonic_ok()` prüft `next_pn > largest_acked_sent`). Werden Initial-
oder Handshake-Schlüssel verworfen, ruft `LossDetection.on_keys_discarded(kind)`
`PnSpace.discard()` auf, leert `sent_packets`, setzt `ack_ranges` zurück und
lässt die Wiederherstellungs-Timer dieses Raums fallen.

## RTT-Schätzer (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` initialisiert `smoothed_us = 333_000` (333 ms) und
`rttvar_us = 166_500` (166,5 ms). Das erste
`on_rtt_sample(latest_us, ack_delay_us)` setzt `smoothed_us = latest_us`,
`rttvar_us = latest_us >> 1` und `min_rtt_us = latest_us`. Nachfolgende
Stichproben aktualisieren `min_rtt_us` und wenden die EWMA nach RFC 9002 §5.3
an:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Die Zugriffsmethoden `smoothed()`, `rttvar()`, `min_rtt()` und `latest()`
geben `Duration` zurück; `has_first_sample()` meldet, ob bereits eine
Stichprobe aufgezeichnet wurde.

## Verlusterkennung und PTO (§6) {#loss-detection-and-pto-6}

Ein unbestätigtes Paket mit `packet_number <= largest_acked` wird als verloren
erklärt, sobald eine der beiden Schwellen greift:

1. **Paketschwelle**: `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Zeitschwelle**: die seit `time_sent` verstrichene Zeit beträgt mindestens `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Probe Timeout (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Bei Timer-Ablauf erhöht `on_timer` `pto_count` (gedeckelt bei
`MAX_PTO_BACKOFF = 8`), ruft `cc.on_pto(now)` auf, stellt den Timer neu scharf
und gibt `Maybe.Some(space)` zurück, um Probe-Pakete auszusenden. Das neue
Bestätigen eines ACK-auslösenden Pakets setzt `pto_count` auf `0` zurück.

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

fn step_recovery() {
    let mut ld = LossDetection.new();
    let mut cc = NewReno.new();
    let now = Instant.now();

    let ranges = AckRanges.empty().insert_pn(1_u64);
    let _retransmit = ld.on_ack_received(
        PnSpaceKind.Application,
        1_u64,
        ranges.as_list(),
        0_u64,
        now.clone(),
        &mut cc,
    );
    if let Maybe.Some(_space) = ld.on_timer(now, &mut cc) {
        // Probe-Pakete im angegebenen Paketnummernraum aussenden.
    }
}
```

## Überlastungssteuerung (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` und `Bbr.new()` implementieren allesamt
`CongestionCtrl`; übergeben Sie sie als `&mut dyn CongestionCtrl` an Methoden
von `LossDetection` und als gemeinsam genutztes `&dyn CongestionCtrl` an
`AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Konstanten in `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`,
`INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`),
`MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) und Verlust-Halbierungsfaktor
`1/2`. Slow Start addiert `acked_bytes`, solange `cwnd < ssthresh`; ein Verlust
halbiert `cwnd` bis zur Untergrenze `MIN_WINDOW_BYTES`, setzt `ssthresh = cwnd`
und geht in Recovery über, bis `exit_recovery_if_appropriate(acked_time_sent)`
diese wieder verlässt; Congestion Avoidance lässt `cwnd` um
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` wachsen. `NewReno.window_min_ok()`
prüft die Untergrenzen-Invariante nach RFC 9002 §7.2.

### `Cubic` (RFC 9438) und `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** implementiert kubisches Wachstum gemäß RFC 9438 mit `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` und `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** implementiert `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (8-Schritt-Zyklus: sechsmal `Cruise(0..=5)`, einmal `Up`, einmal `Down`) sowie `ProbeRtt` (gehalten für mindestens `PROBE_RTT_DURATION = 200` ms) mittels fensterbasiertem `BandwidthFilter`, `RttFilter` und 2-%-RTT-Epochen-Verlustbuchführung. Fragen Sie den Zustand über `phase()`, `estimated_bandwidth()` und `estimated_min_rtt()` ab.

## Pacing (`core.net.quic.pacer`) und DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` entkoppelt die Überlastungsfenster-Berechtigung vom stoßweisen
Paketversand:

```verum
// Alle Felder sind privat und der Zugriff erfolgt über `Pacer`-Methoden.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Konstruieren Sie mit `Pacer.new(capacity_bytes)` oder
  `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), konfigurieren Sie
  die Rate über `set_rate(rate_bps)` (`0` = unbegrenzt), prüfen Sie Bereitschaft
  ohne Verbrauch über `check(bytes_requested, now)` und buchen Sie gesendete
  Bytes über `on_packet_sent(bytes_sent, now)` ab.
- `PmtuTracker` (`core.net.quic.path_mtu`) implementiert DPLPMTUD nach RFC 8899
  (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`,
  `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Es behält
  eine vorgeschlagene Größe über zwei verlorene Probes hinweg bei, wechselt beim
  dritten aufeinanderfolgenden Verlust in `PmtuState.ErrorDown` und erhöht
  `plpmtu()`, wenn `on_probe_acked` erfolgreich ist. `PmtuTracker` ist derzeit
  eine eigenständige Zustandsmaschine und noch nicht direkt in die
  Verbindungs-Sendepumpe verdrahtet.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` verfolgt empfangene Paketnummern in streng
absteigenden, zusammengeführten abgeschlossenen Intervallen mit Lücke ≥ 2.
`AckRanges.empty().insert_pn(pn)` fügt ein und verschmilzt benachbarte Nummern
(Duplikate sind idempotent); `contains(pn)`, `largest() -> Maybe<UInt64>` und
`is_valid() -> Bool` inspizieren die Menge, und `PnSpace.build_ack_frame(delay)`
baut den Wire-Frame (gibt bei Leerheit `Maybe.None` zurück).

## Siehe auch {#see-also}

- [`core.net.quic`-Übersicht](/de/docs/stdlib/net/quic/) — Modulkarte und Konformitätsstatus.
- [QUIC-Frames](/de/docs/stdlib/net/quic/frames) — Wire-Layout von `ACK`-Frames und ACK-auslösende Prädikate.
- [QUIC-Pakete](/de/docs/stdlib/net/quic/packets) — Paketnummern-Kürzung und Wiederherstellung.
