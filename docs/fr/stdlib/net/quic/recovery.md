---
sidebar_position: 6
title: Récupération QUIC (RFC 9002)
description: "Détection de perte, estimation du RTT, temporisation PTO et contrôleurs de congestion NewReno / CUBIC / BBR."
locale: "fr"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/fr/docs/stdlib/net/quic/recovery"
---

# Récupération QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implémente la discipline de détection de perte et de
contrôle de congestion de QUIC. Elle se découpe en trois volets :

- **Détection de perte** — détermine quels paquets envoyés sont perdus.
- **Estimation du RTT** — RTT lissé, variance et RTT minimal.
- **Contrôle de congestion** — budget d'octets disponibles et cadence d'envoi (pacing).

La structure des modules reflète la spécification :

| Fichier | Spécification | Rôle |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | État `PnSpace` par espace, suivi des envois et ACK |
| `recovery/rtt.vr` | §5.3 | Estimateur de RTT à moyenne mobile exponentielle |
| `recovery/loss_detection.vr` | §6 | Temporisateur PTO et détection des paquets perdus |
| `recovery/cc/mod.vr` | §7 | Protocole `CongestionCtrl` et constantes de fenêtre |
| `recovery/cc/new_reno.vr` | §7 | Algorithme obligatoire selon RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Contrôleur optionnel |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Contrôleur optionnel |

## Espace de numéros de paquet {#packet-number-space}

Chaque espace de numéros de paquet (`PnSpaceKind.Initial`,
`PnSpaceKind.Handshake`, `PnSpaceKind.Application`) gère son propre suivi des
numéros de paquet et des ACK dans `PnSpace` (`core.net.quic.recovery.pn_space`) :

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

`PnSpace.next_packet_number()` alloue des numéros strictement croissants et
vérifie `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Le théorème V4
([`v4_pn_monotonic_theorem`](#references)) vérifie que l'incrémentation de
`next_pn` préserve la monotonie stricte dans chaque espace.

Lorsqu'une étape de poignée de main s'achève (Initial → Handshake, Handshake →
Application), `LossDetection.on_keys_discarded(kind)` appelle
`PnSpace.discard()` — mettant `discarded = true`, vidant `sent_packets`,
réinitialisant `ack_ranges` à `AckRanges.empty()` et effaçant l'état du
temporisateur de l'espace — tandis que la machine à états de connexion
supprime les clés de protection de paquets associées.

## Estimateur de RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

État initial (`RttEstimator.new()`) : `smoothed_us = 333_000` (333 ms) et
`rttvar_us = 166_500` (166,5 ms). Le premier appel à
`on_rtt_sample(latest_us, ack_delay_us)` affecte `smoothed_us = latest_us`,
`rttvar_us = latest_us >> 1` et `min_rtt_us = latest_us`. Les échantillons
suivants mettent à jour `min_rtt_us` et appliquent la moyenne EWMA standard :

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Les accesseurs `smoothed()`, `rttvar()`, `min_rtt()` et `latest()` convertissent
les champs en microsecondes en `Duration` ; `has_first_sample()` indique si un
échantillon a déjà été enregistré. Voir [`rtt_ewma_progression`](#references).

## Détection de perte (§6) {#loss-detection-6}

Deux signaux marquent comme perdu un paquet non acquitté tel que
`packet_number <= largest_acked` :

1. **Seuil de paquets :** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Seuil temporel :** la durée écoulée depuis `packet.time_sent` est au
   moins `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` avec `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8` et `K_GRANULARITY_US = 1_000` (1 ms).

Le PTO (Probe Timeout) expire lorsqu'aucun ACK n'arrive dans la fenêtre RTT
attendue :

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

À l'expiration, `on_timer` incrémente `pto_count` (plafonné à
`MAX_PTO_BACKOFF = 8`), informe le contrôleur de congestion via
`cc.on_pto(now)`, réarme le temporisateur et renvoie `Maybe.Some(kind)` pour
l'espace devant émettre des paquets sonde (par exemple une trame `PING`). Tout
ACK acquittant nouvellement un paquet sollicitant un ACK réinitialise
`pto_count = 0`.

API (les appelants externes construisent les listes de plages ACK avec
`AckRanges.empty().insert_pn(...)` et passent `ranges.as_list()` à
`on_ack_received` ; les champs de `SentPacketInfo` sont privés dans
`core.net.quic.recovery.pn_space`, et `on_packet_sent` est piloté par
`core.net.quic` via `SentPacketInfo.from_sent_frames`) :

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

Voir [`loss_detection_surface`](#references) et
[`loss_detection_pto`](#references).

## Protocole de contrôle de congestion {#congestion-control-protocol}

Les trois implémentations satisfont le protocole `CongestionCtrl` dans
`core.net.quic.recovery.cc` :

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

`core.net.quic.connection_sm` instancie `NewReno` par défaut. `NewReno.new()`,
`Cubic.new()` et `Bbr.new()` implémentent tous `CongestionCtrl` et peuvent
être fournis directement en `&mut dyn CongestionCtrl` à `LossDetection` et
`AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Constantes dans `core.net.quic.recovery.cc` :

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

États : le **démarrage lent (slow start)** augmente `cwnd += acked_bytes` à
chaque ACK tant que `cwnd < ssthresh`. Une perte de paquet divise `cwnd` par
deux avec un plancher à `MIN_WINDOW_BYTES`, fixe `ssthresh = cwnd` et entre en
**récupération** (en ignorant les réductions répétées tant que la boucle de
récupération externe n'a pas appelé
`exit_recovery_if_appropriate(acked_time_sent)`). Une fois sorti de
récupération, l'**évitement de congestion** augmente `cwnd` de
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` par ACK. `on_pto` ne modifie
pas `cwnd` ; la congestion persistante passe par `on_packets_lost`.

`NewReno.window_min_ok()` vérifie `cwnd >= MIN_WINDOW_BYTES`. Le théorème V5
([`v5_newreno_window_theorem`](#references)) vérifie que
`cwnd >= MIN_WINDOW_BYTES` est maintenu à la construction et lors de la
réduction de moitié. Les vecteurs KAT de traces
([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) rejouent les scénarios de l'annexe A
de RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) implémente la fonction de
croissance cubique avec `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` et le facteur de
convergence rapide `CUBIC_FAST_CONV_FACTOR = 0.85` :
`W_cubic(t) = C*(t-K)^3 + W_max` où `K = cbrt(W_max * (1 - β) / C)`. Voir
[`cubic_surface`](#references), [`cubic_typecheck`](#references) et
[`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) implémente une machine à états
`Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` pilotée par des
estimations fenêtrées du débit de livraison (`BandwidthFilter`) et du RTT
minimal (`RttFilter`), complétées par une comptabilisation des pertes par
époque de RTT (`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`) plafonnant
`inflight_hi`. Voir [`bbr_state_machine`](#references),
[`bbr_surface`](#references) et [`bbr_typecheck`](#references).

`Bbr.phase()` renvoie un instantané possédé de `BbrPhase` ;
`estimated_bandwidth()` et `estimated_min_rtt()` exposent les valeurs
courantes des filtres. Durant `ProbeBw`, le cycle de gain en 8 étapes parcourt
six positions `Cruise(0..=5)`, une position `Up` et une position `Down`.
Lorsque le sondage de bande passante entre dans `ProbeRtt`, le contrôleur
maintient cette phase pendant au moins 200 millisecondes
(`PROBE_RTT_DURATION`). Un acquittement à partir de cet intervalle revient à
`ProbeBw(ProbeBwPhase.Cruise(0))`.

Un `PmtuTracker` distinct dans `core.net.quic.path_mtu` implémente RFC 8899
DPLPMTUD (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`).
Il conserve la taille de datagramme proposée sur deux pertes de sonde et passe
à `PmtuState.ErrorDown` à la troisième perte ; l'acquittement de la sonde
avant cette limite relève la `plpmtu()` confirmée. `PmtuTracker` est une
machine à états autonome qui n'est pas encore reliée directement à la pompe
d'émission de la connexion.

## Régulateur de cadence / Pacer (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (réexporté par `core.net.quic`) fournit un limiteur de
débit à seau à jetons qui dissocie « cwnd l'autorise » d'« envoyer
immédiatement » afin d'éviter la mise en file provoquée par les rafales au
goulot d'étranglement.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Méthodes (notez l'ordre des arguments — octets en premier, puis `Instant` ;
`check` ne consomme pas de jetons et `on_packet_sent` les déduit) :

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Voir [`pacer_surface`](#references) et
[`pacer_refill_progression`](#references).

## Plages ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` fournit `AckRanges`. `AckRanges.empty()` crée un
ensemble vide de numéros de paquet. L'opération consommatrice `insert_pn(pn)`
maintient les plages en ordre décroissant et fusionne les entrées adjacentes.
L'insertion d'un doublon laisse l'ensemble intact. Par exemple, insérer 9, 5,
6, 4 puis 5 produit les intervalles fermés `[9, 9]` et `[4, 6]`.

`contains(pn)` teste l'appartenance, `largest()` renvoie `Maybe<UInt64>` et
`is_valid()` contrôle l'ordre des bornes, l'ordre strictement décroissant des
intervalles et l'écart minimal de 2 entre voisins.
`PnSpace.build_ack_frame(delay)` capture un instantané des intervalles reçus
pour émission ; un ensemble vide renvoie `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Références {#references}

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
