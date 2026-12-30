---
sidebar_position: 6
title: "Ripristino QUIC (RFC 9002)"
description: "Rilevamento delle perdite, stima dell'RTT, backoff PTO, controllori di congestione NewReno, CUBIC e BBR, pacing a token bucket, intervalli ACK e DPLPMTUD."
status: partial
status_detail: "Rilevamento delle perdite, tracciamento dello spazio PN, stima dell'RTT, intervalli ACK, controllori di congestione NewReno/CUBIC/BBR, pacing e PmtuTracker dispongono di copertura parziale di conformità nell'interprete in core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/it/docs/stdlib/net/quic/recovery"
---

# Ripristino QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementa il rilevamento delle perdite di QUIC, la stima dell'RTT, lo scheduling PTO e il controllo della congestione modulare, completato da `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` e `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Sottomodulo | Specifica | Ruolo |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Tracciamento inviati/ACK per spazio `PnSpace` e allocazione monotona di PN |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Stimatore `RttEstimator` con media ponderata esponenzialmente |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Soglie `LossDetection` e timer PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Protocollo `CongestionCtrl` e costanti della finestra |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Controllore di riferimento `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Controllore di congestione `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Controllore di congestione `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` a token bucket |
| `core.net.quic.path_mtu` | RFC 8899 | Macchina a stati autonoma DPLPMTUD `PmtuTracker` |

## Avvio rapido {#quick-start}

Fornisci campioni RTT allo stimatore `RttEstimator` RFC 9002 e ispeziona l'RTT smussato e minimo:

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

## Spazi dei numeri di pacchetto (`pn_space`) {#packet-number-spaces-pnspace}

Ciascuno spazio di cifratura (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) traccia indipendentemente pacchetti inviati, intervalli ACK ricevuti, contatori ECN e numeri di pacchetto monotoni:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Tutti i campi sono privati e accessibili tramite i metodi di `PnSpace`.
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

`PnSpace.next_packet_number()` alloca numeri di pacchetto strettamente crescenti (`pn_monotonic_ok()` verifica `next_pn > largest_acked_sent`). Quando le chiavi Initial o Handshake vengono ritirate, `LossDetection.on_keys_discarded(kind)` chiama `PnSpace.discard()`, svuotando `sent_packets`, reimpostando `ack_ranges` e rilasciando i timer di ripristino di quello spazio.

## Stimatore RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` inizializza `smoothed_us = 333_000` (333 ms) e `rttvar_us = 166_500` (166,5 ms). Il primo `on_rtt_sample(latest_us, ack_delay_us)` imposta `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` e `min_rtt_us = latest_us`. I campioni successivi aggiornano `min_rtt_us` e applicano la media EWMA RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Gli accessori `smoothed()`, `rttvar()`, `min_rtt()` e `latest()` restituiscono `Duration`; `has_first_sample()` indica se sia stato registrato almeno un campione.

## Rilevamento delle perdite e PTO (§6) {#loss-detection-and-pto-6}

Un pacchetto non confermato con `packet_number <= largest_acked` viene dichiarato perso quando vale una delle due soglie:

1. **Soglia sui pacchetti:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Soglia temporale:** il tempo trascorso da `time_sent` è almeno `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Probe Timeout (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Alla scadenza del timer, `on_timer` incrementa `pto_count` (limitato a `MAX_PTO_BACKOFF = 8`), invoca `cc.on_pto(now)`, riarma il timer e restituisce `Maybe.Some(space)` per emettere pacchetti sonda. La conferma di un nuovo pacchetto ack-eliciting reimposta `pto_count` a `0`.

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
        // Emette pacchetti sonda nello spazio dei numeri di pacchetto indicato.
    }
}
```

## Controllo della congestione (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` e `Bbr.new()` implementano tutti `CongestionCtrl`; passali come `&mut dyn CongestionCtrl` ai metodi di `LossDetection` e come `&dyn CongestionCtrl` condiviso ad `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Costanti in `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) e fattore di dimezzamento sulle perdite `1/2`. Lo slow start aggiunge `acked_bytes` finché `cwnd < ssthresh`; una perdita dimezza `cwnd` fino al pavimento `MIN_WINDOW_BYTES`, imposta `ssthresh = cwnd` ed entra in recovery finché `exit_recovery_if_appropriate(acked_time_sent)` non ne esce; la congestion avoidance fa crescere `cwnd` di `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` verifica l'invariante del limite inferiore RFC 9002 §7.2.

### `Cubic` (RFC 9438) e `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** implementa la crescita cubica RFC 9438 con `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` e `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** implementa `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (ciclo a 8 passi: sei `Cruise(0..=5)`, uno `Up`, uno `Down`) e `ProbeRtt` (mantenuto per almeno `PROBE_RTT_DURATION = 200` ms) utilizzando `BandwidthFilter` a finestra, `RttFilter` e contabilità delle perdite per epoca RTT al 2%. Interrogare lo stato tramite `phase()`, `estimated_bandwidth()` ed `estimated_min_rtt()`.

## Pacing (`core.net.quic.pacer`) e DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` disaccoppia l'idoneità della finestra di congestione dalla trasmissione a raffiche dei pacchetti:

```verum
// Tutti i campi sono privati e accessibili tramite i metodi di `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Costruire con `Pacer.new(capacity_bytes)` o `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), configurare il tasso tramite `set_rate(rate_bps)` (`0` = illimitato), verificare la prontezza senza consumare tramite `check(bytes_requested, now)` e addebitare i byte inviati tramite `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) implementa RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Mantiene una dimensione proposta attraverso due sonde perse, transita in `PmtuState.ErrorDown` alla terza perdita consecutiva e aumenta `plpmtu()` quando `on_probe_acked` ha successo. `PmtuTracker` è attualmente una macchina a stati autonoma non ancora collegata direttamente nella pompa di invio della connessione.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` traccia i numeri di pacchetto ricevuti in intervalli chiusi fusi, strettamente decrescenti e con divario ≥ 2. `AckRanges.empty().insert_pn(pn)` inserisce e fonde numeri adiacenti (i duplicati sono idempotenti); `contains(pn)`, `largest() -> Maybe<UInt64>` e `is_valid() -> Bool` ispezionano l'insieme, mentre `PnSpace.build_ack_frame(delay)` costruisce il frame su filo (restituendo `Maybe.None` quando è vuoto).

## Vedere anche {#see-also}

- [Panoramica di `core.net.quic`](/it/docs/stdlib/net/quic/) — mappa dei moduli e stato di conformità.
- [Frame QUIC](/it/docs/stdlib/net/quic/frames) — formato su filo del frame `ACK` e predicati ack-eliciting.
- [Pacchetti QUIC](/it/docs/stdlib/net/quic/packets) — troncamento e ripristino dei numeri di pacchetto.
