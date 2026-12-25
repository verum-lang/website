---
sidebar_position: 6
title: Ripristino QUIC (RFC 9002)
description: Rilevamento delle perdite, stima dell'RTT, back-off PTO e controllori di congestione NewReno / CUBIC / BBR.
locale: "it"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/it/docs/stdlib/net/quic/recovery"
---

# Ripristino QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementa la disciplina di rilevamento delle
perdite e di controllo della congestione di QUIC. Si articola in tre ambiti:

- **Rilevamento delle perdite** — determinare quali pacchetti inviati sono andati persi.
- **Stima dell'RTT** — RTT smussato + varianza + RTT minimo.
- **Controllo della congestione** — budget di byte disponibili e pacing.

La struttura del modulo rispecchia la specifica:

| File | Specifica | Ruolo |
|------|-----------|-------|
| `recovery/pn_space.vr` | §2-§3 | Stato `PnSpace` per spazio, tracciamento inviati/ACK |
| `recovery/rtt.vr` | §5.3 | Stimatore RTT a media mobile esponenziale ponderata |
| `recovery/loss_detection.vr` | §6 | Timer PTO + rilevamento dei pacchetti persi |
| `recovery/cc/mod.vr` | §7 | Protocollo `CongestionCtrl` + costanti della finestra |
| `recovery/cc/new_reno.vr` | §7 | Algoritmo obbligatorio RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Controllore opzionale |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Controllore opzionale |

## Spazio dei numeri di pacchetto {#packet-number-space}

Ogni spazio PN (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) esegue un tracciamento indipendente dei numeri di
pacchetto e degli ACK in `PnSpace` (`core.net.quic.recovery.pn_space`):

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

`PnSpace.next_packet_number()` alloca numeri di pacchetto strettamente
crescenti e verifica `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Il
teorema V4 ([`v4_pn_monotonic_theorem`](#references)) verifica che
l'incremento di `next_pn` preservi la monotonicità stretta per ciascuno spazio.

Quando una fase dell'handshake viene completata (Initial → Handshake,
Handshake → Application), `LossDetection.on_keys_discarded(kind)` invoca
`PnSpace.discard()` — impostando `discarded = true`, svuotando
`sent_packets`, reimpostando `ack_ranges` a `AckRanges.empty()` e azzerando lo
stato del timer dello spazio — mentre la macchina a stati della connessione
scarta le corrispondenti chiavi di protezione dei pacchetti.

## Stimatore RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Stato iniziale (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) e
`rttvar_us = 166_500` (166,5 ms). La prima chiamata
`on_rtt_sample(latest_us, ack_delay_us)` imposta `smoothed_us = latest_us`,
`rttvar_us = latest_us >> 1` e `min_rtt_us = latest_us`. I campioni successivi
aggiornano `min_rtt_us` e applicano la EWMA standard:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

I getter `smoothed()`, `rttvar()`, `min_rtt()` e `latest()` convertono i
campi in microsecondi in `Duration`; `has_first_sample()` indica se è stato
registrato un campione. Vedere [`rtt_ewma_progression`](#references).

## Rilevamento delle perdite (§6) {#loss-detection-6}

Due segnali marcano come perso un pacchetto non riscontrato con
`packet_number <= largest_acked`:

1. **Soglia di pacchetti:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Soglia temporale:** il tempo trascorso da `packet.time_sent` è almeno
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` con `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8` e `K_GRANULARITY_US = 1_000` (1 ms).

Il PTO (Probe Timeout) scatta quando non arriva alcun ACK entro la finestra
RTT attesa:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Alla scadenza del timer, `on_timer` incrementa `pto_count` (limitato a
`MAX_PTO_BACKOFF = 8`), notifica il controllore di congestione tramite
`cc.on_pto(now)`, riarma il timer e restituisce `Maybe.Some(kind)` per lo
spazio che deve emettere pacchetti sonda (come un frame `PING`). Qualsiasi
ACK che riscontri per la prima volta un pacchetto ack-eliciting reimposta
`pto_count = 0`.

API (i chiamanti esterni costruiscono liste di intervalli ACK tramite
`AckRanges.empty().insert_pn(...)` e passano `ranges.as_list()` a
`on_ack_received`; i campi di `SentPacketInfo` sono privati per
`core.net.quic.recovery.pn_space`, e `on_packet_sent` è guidato da
`core.net.quic` tramite `SentPacketInfo.from_sent_frames`):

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
    // invia pacchetti sonda in `space`
}
```

Vedere [`loss_detection_surface`](#references) e
[`loss_detection_pto`](#references).

## Protocollo di controllo della congestione {#congestion-control-protocol}

Tutte e tre le implementazioni soddisfano il protocollo `CongestionCtrl` in
`core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // budget di byte disponibili
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // byte/sec; 0 = illimitato
};
```

`core.net.quic.connection_sm` istanzia `NewReno` in modo predefinito.
`NewReno.new()`, `Cubic.new()` e `Bbr.new()` implementano tutti
`CongestionCtrl` e possono essere forniti direttamente come
`&mut dyn CongestionCtrl` a `LossDetection` e `AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Costanti in `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Stati: **slow start** fa crescere `cwnd += acked_bytes` a ogni ACK finché
`cwnd < ssthresh`. La perdita di pacchetti dimezza `cwnd` con un minimo di
`MIN_WINDOW_BYTES`, imposta `ssthresh = cwnd` ed entra in **recovery**
(ignorando ulteriori riduzioni da perdita finché il ciclo esterno di ripristino
non chiama `exit_recovery_if_appropriate(acked_time_sent)`). Una volta uscito
dal ripristino, **congestion avoidance** incrementa `cwnd` di
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` per ogni ACK. `on_pto` non
modifica `cwnd`; la congestione persistente passa attraverso
`on_packets_lost`.

`NewReno.window_min_ok()` verifica `cwnd >= MIN_WINDOW_BYTES`. Il teorema V5
([`v5_newreno_window_theorem`](#references)) verifica che
`cwnd >= MIN_WINDOW_BYTES` valga durante la costruzione e il dimezzamento. I
KAT di traccia ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) esercitano gli scenari dell'Appendice
A della RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) implementa la funzione di crescita
cubica con `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` e fattore di convergenza
rapida `CUBIC_FAST_CONV_FACTOR = 0.85`: `W_cubic(t) = C*(t-K)^3 + W_max` dove
`K = cbrt(W_max * (1 - β) / C)`. Vedere [`cubic_surface`](#references),
[`cubic_typecheck`](#references) e [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) implementa una macchina a stati
`Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` guidata da stime
a finestra del tasso di consegna (`BandwidthFilter`) e dell'RTT minimo
(`RttFilter`), oltre alla contabilizzazione delle perdite per epoca RTT
(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`) che limita `inflight_hi`. Vedere
[`bbr_state_machine`](#references), [`bbr_surface`](#references) e
[`bbr_typecheck`](#references).

`Bbr.phase()` restituisce uno snapshot `BbrPhase` di proprietà;
`estimated_bandwidth()` ed `estimated_min_rtt()` espongono i valori correnti
dei filtri. Durante `ProbeBw`, il ciclo di guadagno a 8 passi visita sei
posizioni `Cruise(0..=5)`, una posizione `Up` e una posizione `Down`. Quando
il probing della banda entra in `ProbeRtt`, il controllore mantiene tale fase
per almeno 200 millisecondi (`PROBE_RTT_DURATION`). Un riscontro a o dopo
tale intervallo lo riporta a `ProbeBw(ProbeBwPhase.Cruise(0))`.

Un modulo separato `PmtuTracker` in `core.net.quic.path_mtu` implementa
DPLPMTUD secondo RFC 8899 (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`,
`RAISE_TIMER_SECS = 600`). Mantiene la dimensione proposta del datagramma
attraverso due perdite di sonda e passa a `PmtuState.ErrorDown` alla terza
perdita; il riscontro della sonda prima di tale limite aumenta la `plpmtu()`
confermata. `PmtuTracker` è una macchina a stati autonoma e non è ancora
collegata direttamente al ciclo di invio della connessione.

## Pacer (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (riesportato da `core.net.quic`) fornisce un limitatore
di frequenza a token-bucket che disaccoppia «cwnd lo consente» da «invia ora»
per prevenire code indotte da burst al collo di bottiglia.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // limite massimo di burst e token iniziali
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Metodi (notare l'ordine degli argomenti — prima i byte, poi `Instant`;
`check` non consuma token e `on_packet_sent` li scala):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // parte pieno, frequenza 0 (illimitato)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Vedere [`pacer_surface`](#references) e
[`pacer_refill_progression`](#references).

## Intervalli ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` fornisce `AckRanges`. `AckRanges.empty()` crea un
insieme vuoto di numeri di pacchetto. L'operazione consumante `insert_pn(pn)`
mantiene gli intervalli in ordine decrescente e fonde le voci adiacenti.
L'inserimento di un duplicato preserva l'insieme. Per esempio, inserire 9, 5,
6, 4 e 5 produce gli intervalli chiusi `[9, 9]` e `[4, 6]`.

`contains(pn)` verifica l'appartenenza, `largest()` restituisce
`Maybe<UInt64>` e `is_valid()` verifica l'ordine degli estremi, l'ordine
strettamente decrescente degli intervalli e il divario di almeno 2 tra
adiacenti. `PnSpace.build_ack_frame(delay)` acquisisce uno snapshot degli
intervalli ricevuti per la trasmissione; un insieme vuoto restituisce
`Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Riferimenti {#references}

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
