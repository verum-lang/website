---
sidebar_position: 6
title: "Récupération QUIC (RFC 9002)"
description: "Détection de perte, estimation du RTT, temporisation PTO, contrôleurs de congestion NewReno, CUBIC et BBR, lissage par seau à jetons, plages ACK et DPLPMTUD."
status: partial
status_detail: "La détection de perte, le suivi des espaces de numéros de paquet (PN), l’estimation du RTT, les plages ACK, les contrôleurs de congestion NewReno/CUBIC/BBR, le lissage et PmtuTracker disposent d’une couverture partielle de conformité sous l’interpréteur dans core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu} ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/fr/docs/stdlib/net/quic/recovery"
---

# Récupération QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implémente la détection de perte, l’estimation du RTT, l’ordonnancement PTO et le contrôle de congestion enfichable de QUIC, complétés par `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` et `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Sous-module | Spécification | Rôle |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | `PnSpace` par espace, suivi des envois/ACK et allocation monotone des numéros de paquets |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Estimateur `RttEstimator` à moyenne mobile exponentielle |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Seuils `LossDetection` et temporisateur PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Protocole `CongestionCtrl` et constantes de fenêtre |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Contrôleur de référence `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Contrôleur de congestion `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Contrôleur de congestion `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` à seau à jetons |
| `core.net.quic.path_mtu` | RFC 8899 | Machine à états autonome `PmtuTracker` DPLPMTUD |

## Démarrage rapide {#quick-start}

Fournissez des échantillons de RTT à l’estimateur `RttEstimator` RFC 9002 et inspectez le RTT lissé et le RTT minimal :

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

## Espaces de numéros de paquets (`pn_space`) {#packet-number-spaces-pnspace}

Chaque espace de chiffrement (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) suit indépendamment les paquets envoyés, les plages d’ACK reçues, les compteurs ECN et les numéros de paquets monotones :

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Tous les champs sont privés et accessibles via les méthodes de `PnSpace`.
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

`PnSpace.next_packet_number()` alloue des numéros de paquets strictement croissants (`pn_monotonic_ok()` vérifie `next_pn > largest_acked_sent`). Lorsque les clés Initial ou Handshake sont retirées, `LossDetection.on_keys_discarded(kind)` appelle `PnSpace.discard()`, vidant `sent_packets`, réinitialisant `ack_ranges` et abandonnant les temporisateurs de récupération de cet espace.

## Estimateur de RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` initialise `smoothed_us = 333_000` (333 ms) et `rttvar_us = 166_500` (166,5 ms). Le premier `on_rtt_sample(latest_us, ack_delay_us)` fixe `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` et `min_rtt_us = latest_us`. Les échantillons suivants mettent à jour `min_rtt_us` et appliquent l’EWMA RFC 9002 §5.3 :

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Les accesseurs `smoothed()`, `rttvar()`, `min_rtt()` et `latest()` renvoient `Duration` ; `has_first_sample()` indique si au moins un échantillon a été enregistré.

## Détection de perte et PTO (§6) {#loss-detection-and-pto-6}

Un paquet non acquitté avec `packet_number <= largest_acked` est déclaré perdu lorsque l’un ou l’autre seuil est atteint :

1. **Seuil en paquets :** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Seuil temporel :** le temps écoulé depuis `time_sent` est au moins égal à `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Temporisation de sonde (PTO) :

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

À l’expiration du temporisateur, `on_timer` incrémente `pto_count` (plafonné à `MAX_PTO_BACKOFF = 8`), appelle `cc.on_pto(now)`, réarme le temporisateur et renvoie `Maybe.Some(space)` pour émettre des paquets de sonde. L’acquittement ultérieur d’un paquet sollicitant un ACK réinitialise `pto_count` à `0`.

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
        // Émettre des paquets de sonde dans l'espace de numéros de paquets indiqué.
    }
}
```

## Contrôle de congestion (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` et `Bbr.new()` implémentent tous `CongestionCtrl` ; passez-les en tant que `&mut dyn CongestionCtrl` aux méthodes de `LossDetection` et en tant que `&dyn CongestionCtrl` partagé à `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Constantes dans `core.net.quic.recovery.cc` : `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) et facteur de réduction de moitié à la perte `1/2`. Le démarrage lent ajoute `acked_bytes` tant que `cwnd < ssthresh` ; la perte divise `cwnd` par deux jusqu’au plancher `MIN_WINDOW_BYTES`, fixe `ssthresh = cwnd` et entre en récupération jusqu’à ce que `exit_recovery_if_appropriate(acked_time_sent)` en sorte ; l’évitement de congestion fait croître `cwnd` de `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` vérifie l’invariant de plancher RFC 9002 §7.2.

### `Cubic` (RFC 9438) et `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** implémente la croissance cubique RFC 9438 avec `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` et `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** implémente `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (cycle en 8 étapes : six `Cruise(0..=5)`, un `Up`, un `Down`) et `ProbeRtt` (maintenu pendant au moins `PROBE_RTT_DURATION = 200` ms) à l’aide de `BandwidthFilter`, `RttFilter` fenêtrés et d’une comptabilisation des pertes par époque RTT à 2 %. Interrogez l’état via `phase()`, `estimated_bandwidth()` et `estimated_min_rtt()`.

## Cadencement (`core.net.quic.pacer`) et DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` découple l’éligibilité de la fenêtre de congestion de l’émission en rafale de paquets :

```verum
// Tous les champs sont privés et accessibles via les méthodes de `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Construisez avec `Pacer.new(capacity_bytes)` ou `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), configurez le débit via `set_rate(rate_bps)` (`0` = non borné), testez la disponibilité sans consommer via `check(bytes_requested, now)` et débitez les octets envoyés via `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) implémente RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Il conserve une taille proposée à travers deux sondes perdues, bascule vers `PmtuState.ErrorDown` à la troisième perte consécutive et élève `plpmtu()` lorsque `on_probe_acked` réussit. `PmtuTracker` est actuellement une machine à états autonome non encore câblée directement dans la pompe d’envoi de connexion.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` suit les numéros de paquets reçus sous forme d’intervalles fermés fusionnés strictement décroissants avec écart ≥ 2. `AckRanges.empty().insert_pn(pn)` insère et fusionne les numéros adjacents (les doublons sont idempotents) ; `contains(pn)`, `largest() -> Maybe<UInt64>` et `is_valid() -> Bool` inspectent l’ensemble, et `PnSpace.build_ack_frame(delay)` construit la trame filaire (renvoyant `Maybe.None` lorsqu’il est vide).

## Voir aussi {#see-also}

- [Aperçu de `core.net.quic`](/fr/docs/stdlib/net/quic/) — carte des modules et statut de conformité.
- [Trames QUIC](/fr/docs/stdlib/net/quic/frames) — disposition filaire des trames `ACK` et prédicats sollicitant un ACK.
- [Paquets QUIC](/fr/docs/stdlib/net/quic/packets) — troncature des numéros de paquets et récupération.
