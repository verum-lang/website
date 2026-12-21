---
sidebar_position: 6
title: "QUIC-Wiederherstellung (RFC 9002)"
description: "Verlusterkennung, RTT-Schätzung, PTO-Back-off und die Überlastungsregler NewReno / CUBIC / BBR."
locale: "de"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/de/docs/stdlib/net/quic/recovery"
---

# QUIC-Wiederherstellung — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementiert die Verlusterkennungs- und
Überlastungssteuerungsdisziplin von QUIC. Sie gliedert sich in drei Bereiche:

- **Verlusterkennung** — bestimmt, welche gesendeten Pakete verloren gegangen sind.
- **RTT-Schätzung** — geglättete RTT, Varianz und minimale RTT.
- **Überlastungssteuerung** — verfügbares Byte-Budget und Pacing.

Die Modulstruktur spiegelt die Spezifikation wider:

| Datei | Spezifikation | Aufgabe |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | Pro-Raum-`PnSpace`-Zustand, Sende-/ACK-Verfolgung |
| `recovery/rtt.vr` | §5.3 | Exponentiell gewichteter RTT-Schätzer |
| `recovery/loss_detection.vr` | §6 | PTO-Timer + Verlusterkennung |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl`-Protokoll + Fensterkonstanten |
| `recovery/cc/new_reno.vr` | §7 | Nach RFC 9002 vorgeschriebener Algorithmus |
| `recovery/cc/cubic.vr` | RFC 9438 | Optionaler Regler |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Optionaler Regler |

## Paketnummernraum {#packet-number-space}

Jeder PN-Raum (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) führt eine unabhängige Paketnummern- und
ACK-Verfolgung in `PnSpace` (`core.net.quic.recovery.pn_space`):

```verum
public type PnSpaceKind is Initial | Handshake | Application;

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
und prüft `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Das
V4-Theorem ([`v4_pn_monotonic_theorem`](#references)) verifiziert, dass das
Erhöhen von `next_pn` die strenge Monotonie pro Raum erhält.

Wenn eine Handshake-Phase endet (Initial → Handshake, Handshake →
Application), ruft `LossDetection.on_keys_discarded(kind)` die Methode
`PnSpace.discard()` auf — setzt `discarded = true`, leert `sent_packets`,
setzt `ack_ranges` auf `AckRanges.empty()` zurück und löscht den Timer-Zustand
des Raums — während die Verbindungs-Zustandsmaschine die zugehörigen
Paketschutzschlüssel verwirft.

## RTT-Schätzer (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Anfangszustand (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) und
`rttvar_us = 166_500` (166,5 ms). Der erste Aufruf von
`on_rtt_sample(latest_us, ack_delay_us)` setzt `smoothed_us = latest_us`,
`rttvar_us = latest_us >> 1` und `min_rtt_us = latest_us`. Weitere Stichproben
aktualisieren `min_rtt_us` und wenden die Standard-EWMA an:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Die Getter `smoothed()`, `rttvar()`, `min_rtt()` und `latest()` wandeln die
Mikrosekundenfelder in `Duration` um; `has_first_sample()` meldet, ob bereits
eine Stichprobe aufgezeichnet wurde. Siehe [`rtt_ewma_progression`](#references).

## Verlusterkennung (§6) {#loss-detection-6}

Zwei Signale markieren ein unbestätigtes Paket mit
`packet_number <= largest_acked` als verloren:

1. **Paketschwelle:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Zeitschwelle:** Die vergangene Zeit seit `packet.time_sent` beträgt
   mindestens `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` mit `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8` und `K_GRANULARITY_US = 1_000` (1 ms).

PTO (Probe Timeout) löst aus, wenn innerhalb des erwarteten RTT-Fensters kein
ACK eintrifft:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Bei Timer-Ablauf erhöht `on_timer` den Zähler `pto_count` (begrenzt auf
`MAX_PTO_BACKOFF = 8`), benachrichtigt den Überlastungsregler über
`cc.on_pto(now)`, setzt den Timer neu und liefert `Maybe.Some(kind)` für den
Raum, der Probe-Pakete (etwa einen `PING`-Frame) senden soll. Jedes ACK, das
ein ACK-auslösendes Paket neu bestätigt, setzt `pto_count = 0` zurück.

API (externe Aufrufer erstellen ACK-Bereichslisten über
`AckRanges.empty().insert_pn(...)` und übergeben `ranges.as_list()` an
`on_ack_received`; die Felder von `SentPacketInfo` sind privat in
`core.net.quic.recovery.pn_space`, und `on_packet_sent` wird innerhalb von
`core.net.quic` über `SentPacketInfo.from_sent_frames` angesteuert):

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

let mut ld = LossDetection.new();
let mut cc = NewReno.new();
let now = Instant.now();

let ranges = AckRanges.empty().insert_pn(1_u64);
let retransmit = ld.on_ack_received(
    PnSpaceKind.Application,
    1_u64,
    ranges.as_list(),
    0_u64,
    now.clone(),
    &mut cc,
);
if let Maybe.Some(space) = ld.on_timer(now, &mut cc) {
    // send probe packet(s) in `space`
}
```

Siehe [`loss_detection_surface`](#references) und
[`loss_detection_pto`](#references).

## Protokoll für die Überlastungssteuerung {#congestion-control-protocol}

Alle drei Implementierungen erfüllen das Protokoll `CongestionCtrl` in
`core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // bytes-available budget
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bytes/sec; 0 = unlimited
};
```

`core.net.quic.connection_sm` instanziiert standardmäßig `NewReno`.
`NewReno.new()`, `Cubic.new()` und `Bbr.new()` implementieren alle
`CongestionCtrl` und können direkt als `&mut dyn CongestionCtrl` an
`LossDetection` und `AssemblyBudget.from_caps` übergeben werden.

### NewReno (§7) {#newreno-7}

Konstanten in `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Zustände: **Slow Start** erhöht `cwnd += acked_bytes` pro ACK, solange
`cwnd < ssthresh`. Paketverlust halbiert `cwnd` mit einer Untergrenze von
`MIN_WINDOW_BYTES`, setzt `ssthresh = cwnd` und wechselt in **Recovery**
(wobei wiederholte Reduktionen ignoriert werden, bis die äußere
Wiederherstellungsschleife `exit_recovery_if_appropriate(acked_time_sent)`
aufruft). Nach Verlassen von Recovery erhöht **Congestion Avoidance** `cwnd`
pro ACK um `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `on_pto` ändert
`cwnd` nicht; anhaltende Überlastung läuft über `on_packets_lost`.

`NewReno.window_min_ok()` prüft `cwnd >= MIN_WINDOW_BYTES`. Das V5-Theorem
([`v5_newreno_window_theorem`](#references)) verifiziert, dass
`cwnd >= MIN_WINDOW_BYTES` bei Konstruktion und Halbierung gilt. Die
Trace-KATs ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) prüfen die Szenarien aus RFC 9002
Anhang A.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) implementiert die kubische
Wachstumsfunktion mit `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` und dem
Fast-Convergence-Faktor `CUBIC_FAST_CONV_FACTOR = 0.85`:
`W_cubic(t) = C*(t-K)^3 + W_max`, wobei `K = cbrt(W_max * (1 - β) / C)`. Siehe
[`cubic_surface`](#references), [`cubic_typecheck`](#references) und
[`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) implementiert eine Zustandsmaschine
mit `Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt`, gesteuert
durch gefensterte Zustellraten- (`BandwidthFilter`) und Min-RTT-Schätzungen
(`RttFilter`) sowie RTT-Epochen-Verlustbuchhaltung
(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`), die `inflight_hi` begrenzt. Siehe
[`bbr_state_machine`](#references), [`bbr_surface`](#references) und
[`bbr_typecheck`](#references).

`Bbr.phase()` liefert eine eigene `BbrPhase`-Momentaufnahme;
`estimated_bandwidth()` und `estimated_min_rtt()` liefern die aktuellen
Filterwerte. Während `ProbeBw` durchläuft der 8-stufige Verstärkungszyklus
sechs `Cruise(0..=5)`-Positionen, eine `Up`-Position und eine `Down`-Position.
Tritt die Bandbreitensondierung in `ProbeRtt` ein, hält der Regler diese Phase
mindestens 200 Millisekunden (`PROBE_RTT_DURATION`). Eine Bestätigung nach
oder ab diesem Intervall kehrt zu `ProbeBw(ProbeBwPhase.Cruise(0))` zurück.

Ein separater `PmtuTracker` in `core.net.quic.path_mtu` implementiert RFC 8899
DPLPMTUD (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`).
Er behält die vorgeschlagene Datagrammgröße über zwei Probe-Verluste bei und
wechselt beim dritten Verlust in `PmtuState.ErrorDown`; eine Bestätigung der
Probe vor diesem Limit erhöht die bestätigte `plpmtu()`. `PmtuTracker` ist
eine eigenständige Zustandsmaschine und noch nicht direkt in die
Verbindungs-Sendepumpe eingebunden.

## Pacer (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (re-exportiert über `core.net.quic`) stellt einen
Token-Bucket-Ratenbegrenzer bereit, der „cwnd erlaubt“ von „jetzt sofort
senden“ entkoppelt, um burst-bedingte Warteschlangenbildung am Engpass zu
verhindern.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Methoden (beachten Sie die Argumentreihenfolge — zuerst Bytes, dann `Instant`;
`check` verbraucht keine Tokens, `on_packet_sent` zieht sie ab):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Siehe [`pacer_surface`](#references) und
[`pacer_refill_progression`](#references).

## ACK-Bereiche (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` stellt `AckRanges` bereit. `AckRanges.empty()`
erzeugt eine leere Paketnummernmenge. Die konsumierende Operation
`insert_pn(pn)` hält Bereiche absteigend sortiert und verschmilzt benachbarte
Einträge. Das Einfügen eines Duplikats erhält die Menge unverändert. Das
Einfügen von 9, 5, 6, 4 und 5 erzeugt beispielsweise die abgeschlossenen
Intervalle `[9, 9]` und `[4, 6]`.

`contains(pn)` prüft die Zugehörigkeit, `largest()` gibt `Maybe<UInt64>`
zurück und `is_valid()` prüft Endpunktreihenfolge, streng absteigende
Intervallreihenfolge sowie den Mindestabstand von 2 zwischen Nachbarn.
`PnSpace.build_ack_frame(delay)` erstellt eine Momentaufnahme der empfangenen
Intervalle für den Versand; eine leere Menge ergibt `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Referenzen {#references}

- `vcs/specs/L2-standard/net/quic/recovery_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rtt_ewma_progression.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_surface.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_pto.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_monotonic.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_ack_path.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_discard.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_window_min.vr`
- `vcs/specs/L2-standard/net/quic/rfc9002_newreno_traces.vr`
- `vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr`
- `vcs/specs/L2-standard/net/quic/cubic_surface.vr`
- `vcs/specs/L2-standard/net/quic/cubic_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rfc9438_cubic_traces.vr`
- `vcs/specs/L2-standard/net/quic/bbr_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/bbr_surface.vr`
- `vcs/specs/L2-standard/net/quic/bbr_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/pacer_surface.vr`
- `vcs/specs/L2-standard/net/quic/pacer_refill_progression.vr`
- `vcs/specs/L2-standard/net/quic/pacer_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_invariant.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_insert_invariant.vr`
- `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
