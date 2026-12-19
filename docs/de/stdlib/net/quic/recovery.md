---
sidebar_position: 6
title: "QUIC-Wiederherstellung (RFC 9002)"
description: "Verlusterkennung, RTT-Schätzung, PTO-Back-off und die Überlastungsregler NewReno / CUBIC / BBR."
locale: "de"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "46a141128593e827"
slug: "/de/docs/stdlib/net/quic/recovery"
---

# QUIC-Wiederherstellung — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementiert die QUIC-Disziplin für Verlusterkennung
und Überlastungssteuerung. Sie gliedert sich in drei Aufgabenbereiche:

- **Verlusterkennung** — entscheiden, welche gesendeten Pakete verloren sind.
- **RTT-Schätzung** — geglättete RTT + Varianz + minimale RTT.
- **Überlastungssteuerung** — Budget verfügbarer Bytes und Pacing.

Die Modulstruktur spiegelt die Spezifikation wider:

| Datei | Spezifikation | Aufgabe |
|-------|---------------|---------|
| `recovery/pn_space.vr` | §2-§3 | PN-Zustand je Raum, verfügbare Menge |
| `recovery/rtt.vr` | §5.3 | Exponentiell gewichteter RTT-Schätzer |
| `recovery/loss_detection.vr` | §6 | PTO-Timer + Erkennung verlorener Pakete |
| `recovery/cc/mod.vr` | §7 | Protokoll `CongestionCtrl` |
| `recovery/cc/new_reno.vr` | §7 | Verpflichtender Algorithmus nach RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Optionaler Regler |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Optionaler Regler |

## Paketnummernraum {#packet-number-space}

Jeder PN-Raum (`Initial`, `Handshake`, `Application`) führt einen unabhängigen
Verlusterkennungs- und CC-Zustand:

```verum
public type PnSpaceState is {
    largest_acked: Maybe<UInt64>,
    sent_packets:  Map<UInt64, SentPacketInfo>,
    ack_ranges:    AckRanges,
    next_pn:       UInt64,
    keys:          Maybe<AeadKeys>,
    discarded:     Bool,
};
```

Theorem V4 ([`v4_pn_monotonic_theorem`](#references)) beweist
`next_pn > largest_acked` sowie dass das Vorrücken um eins pro Raum strikt ist.

Endet eine Phase (Initial → Handshake bei `ServerHello`, Handshake → Application
bei `Finished` / `HANDSHAKE_DONE`), wird der ältere Raum *verworfen*: seine
Schlüssel werden genullt, die Map der ausstehenden Pakete wird verworfen und
weitere Pakete mit seiner PN werden stillschweigend ignoriert.

## RTT-Schätzer (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:     UInt64,
    smoothed_us:   UInt64,
    rttvar_us:     UInt64,
    min_rtt_us:    UInt64,
    has_sample:    Bool,
};
```

Anfangszustand (`kInitialRtt`): `smoothed = 333 ms`, `rttvar = 166 ms`. Der
erste Messwert überschreibt beide direkt. Nachfolgende Messwerte wenden das
Standard-EWMA an:

```
rttvar  = 3/4 * rttvar  + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

wobei `adjusted = max(min_rtt, latest - ack_delay)`. Siehe
[`rtt_ewma_progression`](#references).

## Verlusterkennung (§6) {#loss-detection-6}

Zwei Signale markieren ein Paket als verloren:

1. **Schwellenwert:** ein neueres Paket mit PN ≥ `pkt.pn + kPacketThreshold`
   wurde bestätigt (Standard `kPacketThreshold = 3`).
2. **Zeitschwelle:** `now - pkt.time_sent > max(kTimeThreshold *
   max(smoothed_rtt, latest_rtt), kGranularity)` mit `kTimeThreshold = 9/8`.

PTO (Probe Timeout) löst aus, wenn im erwarteten RTT-Fenster kein ACK
eingetroffen ist:

```
pto_timeout = smoothed_rtt + max(4 * rttvar, kGranularity) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Beim Auslösen sendet der Sender ein oder zwei Probe-Pakete (mindestens einen
`PING`-Frame, um ein ACK auszulösen), erhöht `pto_count` und stellt den Timer
neu scharf. Bei jedem ACK-Eingang gilt `pto_count = 0`.

API:

```verum
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{SentPacketInfo};

let mut ld = LossDetection.new();
ld.on_packet_sent(PnSpace.Application, pn, SentPacketInfo { ... });
let processed = ld.on_ack_received(PnSpace.Application, &ack_frame)?;
if let Some(probe) = ld.on_timer(now) {
    // Probe-Pakete senden
}
```

Siehe [`loss_detection_surface`](#references) und
[`loss_detection_pto`](#references).

## Protokoll für die Überlastungssteuerung {#congestion-control-protocol}

Alle drei Implementierungen erfüllen eine gemeinsame Schnittstelle:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // Budget verfügbarer Bytes
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // Bytes/Sek.
    fn bytes_in_flight(&self) -> UInt32;
};
```

Die Auswahl erfolgt über `QuicConfig.with_new_reno()` / `with_cubic()` /
`with_bbr()`; NewReno ist der Standard.

### NewReno (§7) {#newreno-7}

Konstanten:

```
MAX_DATAGRAM_SIZE   = 1200
kInitialWindow      = 10 * MAX_DATAGRAM_SIZE = 12000
kMinimumWindow      = 2 * MAX_DATAGRAM_SIZE = 2400
kLossReductionFactor = 0.5
```

Zustände: **Slow Start** erhöht `cwnd += acked_bytes` pro ACK bis zum ersten
Verlust oder PTO und wechselt dann in **Congestion Avoidance** mit
`cwnd += acked_bytes * max_datagram_size / cwnd`. Ein Verlust in einem beliebigen
Zustand halbiert `cwnd` mit einer Untergrenze von `kMinimumWindow`.

Theorem V5 ([`v5_newreno_window_theorem`](#references)) beweist, dass
`cwnd ≥ kMinimumWindow` über jeden Zustandsübergang hinweg gilt. Die
Tracer-KATs ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) spielen die Szenarien aus RFC 9002
Anhang A Byte für Byte nach.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

Kubische Wachstumsfunktion mit β = 0.7. `W_cubic(t) = C*(t-K)^3 + W_max`,
wobei `K = cbrt(W_max * (1-β) / C)` und `C = 0.4`. Siehe
[`cubic_surface`](#references), [`cubic_typecheck`](#references),
[`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

Zustandsautomat mit `Probe-BW` / `Probe-RTT` / `Startup`, gesteuert durch
Messungen der Zustellrate. Siehe [`bbr_state_machine`](#references),
[`bbr_surface`](#references), [`bbr_typecheck`](#references).

`Bbr.phase()` gibt einen eigenen (owned) Schnappschuss zurück. Während
`ProbeBw` durchläuft der Gain-Zyklus sechs Cruise-Positionen, eine Up-Position
und eine Down-Position. Wenn das Bandbreiten-Probing in `ProbeRtt` eintritt,
hält der Regler diese Phase mindestens 200 Millisekunden lang. Eine Bestätigung
zu oder nach diesem Intervall führt ihn in die erste Cruise-Position zurück.

Ein separater `PmtuTracker` behält die vorgeschlagene Datagrammgröße über zwei
Verluste hinweg bei. Der dritte Verlust beendet die Suche. Eine Bestätigung der
ausstehenden Probe vor diesem Limit erhöht die bestätigte Pfad-MTU.

## Pacer (§7.7) {#pacer-7-7}

Ein Token-Bucket-Ratenbegrenzer entkoppelt „`cwnd` erlaubt“ von „jetzt sofort
senden“. Verhindert burst-bedingtes Queueing am Engpass.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // Burst-Obergrenze und anfängliche Token-Anzahl
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Die Schnittstelle und die Reihenfolge der Argumente — zuerst Bytes, dann der
Zeitpunkt. Es gibt kein `next_send`:

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer      // startet voll, Rate 0
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
```

Siehe [`pacer_surface`](#references) und
[`pacer_refill_progression`](#references).

## ACK-Bereiche (§19.3.1) {#ack-ranges-19-3-1}

`AckRanges.empty()` erzeugt eine leere Paketnummern-Menge. Die konsumierende
Operation `insert_pn(pn)` hält Bereiche in absteigender Reihenfolge und führt
benachbarte Einträge zusammen. Das Einfügen eines Duplikats erhält die Menge
unverändert. Zum Beispiel erzeugt das Einfügen von 9, 5, 6, 4 und 5 die
abgeschlossenen Intervalle `[9, 9]` und `[4, 6]`.

`contains(pn)` prüft die Zugehörigkeit. `is_valid()` prüft die Reihenfolge der
Endpunkte, die absteigende Reihenfolge der Intervalle sowie den Abstand zwischen
Nachbarn. `PnSpace.build_ack_frame(delay)` erstellt einen Schnappschuss der
empfangenen Intervalle für die Übertragung. Eine leere Menge liefert
`Maybe.None`.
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
