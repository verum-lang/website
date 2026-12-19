---
sidebar_position: 12
title: Tests par simulation déterministe
description: Ingénierie qualité de classe TigerBeetle. Horloge initialisée par graine, PRNG, réseau simulé avec injection de chaos, rejeu exact au bit près à partir d'une seule graine. Détecte des bogues logiques hors de portée des tests unitaires.
locale: "fr"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "d36f386a5196275c"
slug: "/fr/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Les tests par simulation déterministe (DST — Deterministic Simulation Testing)
sont le mécanisme de qualité souvent sous-estimé à l'origine du VOPR sur
1 000 cœurs de TigerBeetle exécutant 2 millénaires simulés par jour, du taux
quasi nul de bogues échappés en clientèle de FoundationDB et de l'hyperviseur
déterministe commercial d'Antithesis.

Pour un framework vérifiable par construction comme Weft, SMT détecte les
bogues d'implémentation et le DST détecte les bogues logiques dans la
spécification.

Source : `core/net/weft/dst.vr`.

## Pourquoi le DST ? {#why-dst}

Les tests unitaires prouvent que l'implémentation correspond à la spécification
sur les cas auxquels l'auteur du test a pensé. Ils manquent :

- Les situations de compétition dans l'arbre de supervision (`OneForAll`
  redémarrant des enfants dans le « mauvais » ordre sous une défaillance
  simultanée).
- Les fuites de tâches lorsque la période de grâce d'annulation expire sous
  une latence chaotique.
- La saturation mémoire (OOM) sur le chemin de contre-pression lorsqu'un amont
  est très lent et le taux d'arrivée très élevé.
- Les incohérences dans la réutilisation d'un pool de connexions lors d'un
  délai expiré et d'une fermeture simultanés.

Le DST remplace trois sources de non-déterminisme par des équivalents
initialisés par graine :

1. **Temps** — `TestClock` renvoie le temps de simulation, pas l'horloge murale.
2. **Aléatoire** — `SeededRng` alimente chaque consommateur d'aléa (gigue de
   répartition de charge, temporisation exponentielle, choix de sous-protocole,
   décisions HPACK).
3. **Réseau** — `SimNetwork` remplace `TcpStream` par un tube simulé doté de
   boutons d'injection pour la latence, la perte, le réordonnancement et le
   partitionnement.

S'y ajoute un `TaskSchedule` qui force l'ordre de chaque événement
`poll` / `yield` à suivre un entrelacement initialisé par graine — deux graines
identiques reproduisent exactement la même exécution au bit près.

## `TestClock` — temps initialisé par graine {#testclock-seeded-time}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Dans un test DST, chaque appel à `Instant.now()` renvoie le temps de
simulation. `TestClock.advance` fait avancer la simulation et déclenche tous
les minuteurs dont l'échéance tombe dans la fenêtre d'avancement.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — aléatoire déterministe {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Garantie de reproductibilité : une même graine produit le même flux d'octets
d'une exécution, d'une compilation et d'une plateforme à l'autre. Le simulateur
utilise une unique instance de PRNG et la fait passer à travers chaque
consommateur, de sorte que l'ordre de consommation aléatoire fait partie de
l'ordonnancement déterministe.

## `NetworkEvent` — primitives de chaos {#networkevent-chaos-primitives}

```verum
// Un événement représente ce qui arrive à UNE opération, pas une règle
// assortie d'une probabilité — les probabilités vivent dans SimNetworkConfig
// et le flux les a déjà tirées au sort.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // abandonner cet envoi ou cette réception
    | Reorder                         // échanger avec la prochaine op en attente
    | LatencySpike(Duration)          // long délai ponctuel
    | PeerPartition { until_ms: Int } // isoler totalement du pair
    | PeerReset;                      // forcer un RST du pair
```

`PacketLoss` et `Reorder` ne transportent rien : au moment où un événement
existe, les dés ont déjà été jetés pour cette opération. `PeerPartition` isole
le pair jusqu'à une échéance plutôt que de scinder un ensemble nommé de points
de terminaison — le simulateur modélise une seule connexion, il n'y a donc
pas de listes `side_a` / `side_b`.

Les événements réseau sont transmis en flux au simulateur. Le simulateur les
applique dans l'ordre aux octets disponibles, de manière déterministe.

```verum
// Des entiers en pour-mille, pas des taux Float : un simulateur déterministe
// qui prend une graine ne doit pas comparer des flottants pour décider d'abandonner.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // calme : 100 us, sans perte
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0,5 %
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1 %
            partition_permille: 1,        // 0,1 %
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opaque */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Ordonnanceurs {#schedulers}

`TaskSchedule` définit quelle tâche obtient le prochain créneau `poll` :

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

Un test peut choisir l'ordonnanceur (tourniquet pour l'équité, aléatoire pour
le chaos) ainsi que la graine pour piloter l'intégralité de l'entrelacement.

## `WeftSimulator` — le point d'entrée {#weftsimulator-the-entry-point}

```verum
// Pas de champ `scheduler` — le déterminisme provient de l'horloge et du
// rng initialisés par graine, et il n'y a aucun TaskSchedule à fournir.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // réseau calme
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // réseau chaotique
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // exécuter l'app utilisateur dans le sim
    public fn advance(&self, by: Duration);              // faire avancer la simulation
    public fn check<F>(&self, predicate: F);             // enregistrer une propriété à vérifier
    public fn invariants_ok(&self) -> Bool;              // toutes les vérifications ont tenu
    public fn assert_invariant<F>(&self, predicate: F);  // assertion ponctuelle
}
```

## Motif de test de propriétés {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` possède exactement trois champs — clock, rng, network — et
    // une seule graine pilote les trois, ce qui rend une exécution rejouable :
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...ou `SimConfig.chaos_from_seed(seed)` pour le préréglage perte + latence +
    // réordonnancement + partition. Pour le régler manuellement :
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // Il n'y a ni `run` ni `assert_invariant`. L'APPELANT pilote :
    // `advance(by: Duration)` fait avancer l'horloge initialisée par graine et
    // incrémente le compteur de ticks, et `check` enregistre une violation sans interrompre.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` prend une fermeture NULLAIRE
    // — elle ne reçoit pas le simulateur, donc le prédicat capture tout l'état
    // dont il a besoin.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` ne fait qu'ENREGISTRER ; interrogez à la fin et signalez le nombre
    // de ticks afin qu'une graine en échec soit rejouable au pas près.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

La configuration du simulateur utilise ces types et méthodes :

* le champ `network` attend un **`SimNetworkConfig`**, et non un `SimNetwork`.
  `SimNetwork` est un type différent dans un sous-système différent
  (`core/net/quic/transport/abstraction.vr`, le simulateur de datagrammes
  QUIC) et n'a pas de `with_events`. Le réglage DST de Weft est
  `SimNetworkConfig`, avec les préréglages `default()` / `chaos()` et les
  constructeurs par dimension ;
* `SimConfig` n'a **aucun champ `scheduler`**. La politique d'ordonnancement
  est un objet séparé — `RoundRobinSchedule.new()` ou
  `RandomSchedule.new(rng)` — et le `TaskSchedule` généré est passé à
  l'exécution, pas à la configuration.

Chaque itération :

1. Génère une graine fraîche.
2. Génère une liste d'événements et un ordonnancement à partir de la graine.
3. Démarre l'application serveur de l'utilisateur dans le simulateur.
4. Conduit la simulation jusqu'à son terme (files vidées, aucun minuteur en
   attente, toutes les tâches lancées terminées).
5. Évalue l'invariant. Un échec produit la graine pour le rejeu.

## Catalogue des propriétés {#property-catalogue}

Le module DST pré-enregistre les propriétés normatives du framework par nom
symbolique afin que la ferme d'IC puisse agréger les taux d'échec :

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

Un nouvel invariant rejoint le catalogue en étant ajouté ici — c'est l'étape
d'« enregistrement ».

## Rejeu depuis une graine {#replay-from-seed}

Lorsqu'une propriété échoue, le simulateur journalise :

- la graine,
- la trace d'ordonnancement,
- le flux d'événements réseau,
- l'instantané d'état final.

Une seconde invocation avec la même graine reproduit l'échec au bit près. Le
simulateur inclut une passe de réduction qui minimise de manière déterministe
la liste d'événements tout en préservant la violation de propriété.

## Cibles d'échelle en IC {#ci-scale-targets}

Cadence visée :

| Pipeline | Itérations | Temps mural | Cadence |
|---|---|---|---|
| Par PR | 1 000 graines uniques par propriété | ~10 minutes | Chaque PR |
| Nocturne | 1 000 000 de graines par propriété | ~6 heures sur une ferme de 64 cœurs | Nocturne |
| Continu | non borné, réparti sur une ferme de 1 000 cœurs | 24/7 en arrière-plan | Toujours actif |

Les contre-exemples sont validés dans un corpus de régression afin que les
compilations futures ré-exécutent en premier les graines sujettes aux échecs.

## Différences par rapport à l'ingénierie du chaos {#differences-from-chaos-engineering}

| Aspect | Chaos réel (par ex. Jepsen) | DST |
|---|---|---|
| Vitesse | Horloge murale réelle | 1 000× plus rapide (sans E/S) |
| Déterminisme | Non déterministe, difficile à rejouer | Rejeu exact au bit près |
| Coût en ressources | Grappe de nœuds | Processus unique |
| Portée | Niveau système distribué | Correction d'un processus unique |
| Idéal pour | Comportement opérationnel, latence réelle | Invariants logiques, situations de compétition |

Les deux sont précieux. Le DST se situe en amont — il intercepte ce que les
tests unitaires manquent avant qu'une exécution de chaos réelle ne soit
gaspillée dessus.

## Statut {#status}

- **Implémentation** : primitives du simulateur complètes (`TestClock`,
  `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`).
- **Conformité** : test `dst_basic` réussi.
- **Phase** : 6 close pour les primitives ; la ferme d'IC de 1 000 cœurs est
  un objectif de déploiement de la phase 7.
- **Suite** : curation automatique du corpus de régression par propriété ;
  passe de réduction pour la minimisation des contre-exemples.

## Documentation connexe {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Écouteur](./listener)
- [Contre-pression](./backpressure)
