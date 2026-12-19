---
sidebar_position: 6
title: Récupération QUIC (RFC 9002)
description: "Détection de perte, estimation du RTT, temporisation PTO et contrôleurs de congestion NewReno / CUBIC / BBR."
locale: "fr"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "46a141128593e827"
slug: "/fr/docs/stdlib/net/quic/recovery"
---

# Récupération QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implémente la discipline de détection de perte et de
contrôle de congestion de QUIC. Elle se divise en trois volets :

- **Détection de perte** — décider quels paquets envoyés sont perdus.
- **Estimation du RTT** — RTT lissé + variance + RTT minimal.
- **Contrôle de congestion** — budget d’octets disponibles et régulation d’envoi.

La structure des modules reflète la spécification :

| Fichier | Spécification | Rôle |
|---------|---------------|------|
| `recovery/pn_space.vr` | §2-§3 | État PN par espace, ensemble disponible |
| `recovery/rtt.vr` | §5.3 | Estimateur RTT à moyenne exponentielle pondérée |
| `recovery/loss_detection.vr` | §6 | Temporisateur PTO + détection des paquets perdus |
| `recovery/cc/mod.vr` | §7 | Protocole `CongestionCtrl` |
| `recovery/cc/new_reno.vr` | §7 | Algorithme obligatoire RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Contrôleur optionnel |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Contrôleur optionnel |

## Espace de numéros de paquet {#packet-number-space}

Chaque espace PN (Initial, Handshake, Application) maintient un état indépendant
de détection de perte + contrôle de congestion :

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

Le théorème V4 ([`v4_pn_monotonic_theorem`](#references)) prouve que
`next_pn > largest_acked` et que l’incrément par pas de un est strict pour
chaque espace.

Lorsqu’une étape se termine (Initial → Handshake sur ServerHello, Handshake →
Application sur Finished / HANDSHAKE_DONE), l’ancien espace est *abandonné* :
ses clés sont mises à zéro, sa table de paquets en attente est supprimée et
les paquets ultérieurs portant son PN sont silencieusement ignorés.

## Estimateur de RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:     UInt64,
    smoothed_us:   UInt64,
    rttvar_us:     UInt64,
    min_rtt_us:    UInt64,
    has_sample:    Bool,
};
```

État initial (`kInitialRtt`) : smoothed = 333 ms, rttvar = 166 ms. Le premier
échantillon écrase directement les deux valeurs. Les échantillons suivants
appliquent la moyenne EWMA standard :

```
rttvar  = 3/4 * rttvar  + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

où `adjusted = max(min_rtt, latest - ack_delay)`. Voir
[`rtt_ewma_progression`](#references).

## Détection de perte (§6) {#loss-detection-6}

Deux signaux déclarent un paquet perdu :

1. **Seuil de paquet :** un paquet plus récent avec PN ≥
   `pkt.pn + kPacketThreshold` a été acquitté (par défaut
   `kPacketThreshold = 3`).
2. **Seuil temporel :** `now - pkt.time_sent > max(kTimeThreshold *
   max(smoothed_rtt, latest_rtt), kGranularity)` avec
   `kTimeThreshold = 9/8`.

Le PTO (Probe Timeout) se déclenche lorsqu’aucun ACK n’est arrivé dans la
fenêtre RTT attendue :

```
pto_timeout = smoothed_rtt + max(4 * rttvar, kGranularity) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Lors du déclenchement, l’expéditeur émet un ou deux paquets sonde (au moins une
trame `PING` pour solliciter un ACK), incrémente `pto_count` et réarme le
temporisateur. À réception de tout ACK, `pto_count = 0`.

API :

```verum
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{SentPacketInfo};

let mut ld = LossDetection.new();
ld.on_packet_sent(PnSpace.Application, pn, SentPacketInfo { ... });
let processed = ld.on_ack_received(PnSpace.Application, &ack_frame)?;
if let Some(probe) = ld.on_timer(now) {
    // envoyer les paquets sonde
}
```

Voir [`loss_detection_surface`](#references) et
[`loss_detection_pto`](#references).

## Protocole de contrôle de congestion {#congestion-control-protocol}

Les trois implémentations satisfont une interface commune :

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // budget d’octets disponibles
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // octets/sec
    fn bytes_in_flight(&self) -> UInt32;
};
```

La sélection s’effectue via `QuicConfig.with_new_reno()` / `with_cubic()` /
`with_bbr()` ; NewReno est l’algorithme par défaut.

### NewReno (§7) {#newreno-7}

Constantes :

```
MAX_DATAGRAM_SIZE   = 1200
kInitialWindow      = 10 * MAX_DATAGRAM_SIZE = 12000
kMinimumWindow      = 2 * MAX_DATAGRAM_SIZE = 2400
kLossReductionFactor = 0.5
```

États : le **démarrage lent (slow start)** augmente `cwnd += acked_bytes` à
chaque ACK jusqu’à la première perte ou PTO, puis bascule en **évitement de
congestion (congestion avoidance)** avec
`cwnd += acked_bytes * max_datagram_size / cwnd`. Une perte dans n’importe quel
état divise `cwnd` par deux avec un plancher égal à `kMinimumWindow`.

Le théorème V5 ([`v5_newreno_window_theorem`](#references)) prouve que
`cwnd ≥ kMinimumWindow` est vérifié à chaque transition d’état. Les KAT de
trace ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) rejouent les scénarios de la RFC 9002
Annexe A octet pour octet.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

Fonction de croissance cubique avec β = 0.7. `W_cubic(t) = C*(t-K)^3 + W_max`
où `K = cbrt(W_max * (1-β) / C)` et `C = 0.4`. Voir
[`cubic_surface`](#references), [`cubic_typecheck`](#references),
[`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

Machine à états Probe-BW / Probe-RTT / Startup pilotée par les mesures de
débit de livraison. Voir [`bbr_state_machine`](#references),
[`bbr_surface`](#references), [`bbr_typecheck`](#references).

`Bbr.phase()` renvoie un instantané possédé. Durant `ProbeBw`, le cycle de gain
visite six positions de croisière, une position haute et une position basse.
Lorsque le sondage de bande passante entre en `ProbeRtt`, le contrôleur
maintient cette phase pendant au moins 200 millisecondes. Un acquittement à
l’issue de cet intervalle ou après le ramène à la première position de
croisière.

Un `PmtuTracker` distinct conserve la taille de datagramme proposée à travers
deux pertes. La troisième perte met fin à la recherche. Un acquittement de la
sonde en attente avant cette limite élève le MTU de chemin confirmé.

## Régulateur d’envoi (§7.7) {#pacer-7-7}

Un limiteur de débit à seau à jetons découple « cwnd l’autorise » de « envoyer
tout de suite ». Il évite la mise en file d’attente par rafales au goulot
d’étranglement.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // plafond de rafale, et jetons initiaux
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

La surface, et l’ORDRE des arguments — les octets d’abord, puis l’instant. Il
n’y a pas de `next_send` :

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer      // démarre plein, débit 0
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
```

Voir [`pacer_surface`](#references) et
[`pacer_refill_progression`](#references).

## Plages d’acquittement (§19.3.1) {#ack-ranges-19-3-1}

`AckRanges.empty()` crée un ensemble vide de numéros de paquet. L’opération
consommante `insert_pn(pn)` maintient les plages par ordre décroissant et
fusionne les entrées adjacentes. L’insertion d’un doublon préserve l’ensemble.
Par exemple, insérer 9, 5, 6, 4 puis 5 produit les intervalles fermés `[9, 9]`
et `[4, 6]`.

`contains(pn)` teste l’appartenance. `is_valid()` vérifie l’ordre des bornes,
l’ordre décroissant des intervalles et l’écart entre voisins.
`PnSpace.build_ack_frame(delay)` prend un instantané des intervalles reçus pour
transmission. Un ensemble vide renvoie `Maybe.None`.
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
