---
sidebar_position: 12
title: Tests par simulation déterministe
description: Horloge initialisée par graine, PRNG déterministe, flux d’événements réseau avec injection de fautes, ordonnanceurs de tâches déterministes et vérificateur d’invariants pour serveurs Weft.
status: unverified
status_detail: "TestClock, SeededRng, SimNetworkConfig, NetworkEventStream, TaskSchedule, SimConfig et WeftSimulator sont implémentés dans core.net.weft.dst ; aucune ligne de conformité par sous-module dédiée n’existe dans INVENTORY.md."
locale: "fr"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "29491d4bb54a1307"
slug: "/fr/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` fournit des briques de test par simulation déterministe (DST — Deterministic Simulation Testing) afin d’exercer la logique protocolaire et serveur dans des conditions reproductibles de temps, d’aléa, d’injection de fautes et d’entrelacement des tâches.

## Démarrage rapide {#quick-start}

Faites avancer une `TestClock` initialisée par graine et vérifiez que deux instances de `SeededRng` partageant la même graine produisent des tirages identiques :

```verum
mount core.net.weft.dst.{SeededRng, TestClock};
mount core.time.duration.{Duration};

fn main() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);

    let r1 = SeededRng.new(42_u64);
    let r2 = SeededRng.new(42_u64);
    let a = r1.next_u64();
    let b = r2.next_u64();
    assert_eq(a, b);
    print(f"weft dst ok: now_ns={clk.now_ns()}, draw={a}\n");
}
```

## Pourquoi le DST {#why-dst}

Les tests unitaires couvrent les scénarios anticipés, tandis que la simulation initialisée par graine explore les entrelacements rares :

- Ordre de redémarrage du superviseur lors de défaillances simultanées d’enfants.
- Expiration du délai de grâce d’annulation interagissant avec des pairs en aval bloqués.
- Saturation de contre-pression sous forts taux d’arrivée et amonts lents.
- Éviction du pool de connexions en compétition avec les délais d’inactivité et les réinitialisations des pairs.

`core.net.weft.dst` remplace trois sources de non-déterminisme par des primitives initialisées par graine :

1. **Temps** — `TestClock` avance de manière déterministe en nanosecondes.
2. **Aléa** — `SeededRng` génère des suites d’entiers et de lancers à pile ou face reproductibles.
3. **Pannes réseau** — `SimNetworkConfig` + `NetworkEventStream` émettent des événements reproductibles de latence, perte de paquets, réordonnancement, partition et réinitialisation.
4. **Ordonnancement** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) contrôle l’ordre d’interrogation des tâches prêtes.

## `TestClock` {#testclock}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

```verum
mount core.net.weft.dst.{TestClock};
mount core.time.duration.{Duration};

fn advance_clock() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);
}
```

## `SeededRng` {#seededrng}

```verum
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Une même graine produit la même séquence d’une exécution à l’autre et d’une plateforme à l’autre.

## `NetworkEvent`, `SimNetworkConfig` et `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int }
    | PeerReset;

// Des entiers en pour mille évitent toute dérive flottante entre plateformes.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us de latence, 0 perte/réordonnancement/partition
    public fn chaos() -> SimNetworkConfig;     // 0,5 % perte, 1 ms latence, 1 % réordonnancement, 0,1 % partition
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Notez que `SimNetworkConfig` de Weft est distinct de `core.net.quic.transport.SimNetwork` (le simulateur de datagrammes UDP QUIC en mémoire).

## Ordonnanceurs déterministes (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` et `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(config: SimConfig) -> WeftSimulator;
    public fn clock(&self) -> TestClock;
    public fn rng(&self) -> SeededRng;
    public fn advance(&self, by: Duration);
    public fn check<F: fn() -> Bool>(&self, invariant: F);
    public fn invariants_ok(&self) -> Bool;
    public fn ticks(&self) -> Int;
}
```

`SimConfig` détient `clock`, `rng` et `network` (il n’y a pas de champ `scheduler` ; instanciez `RoundRobinSchedule` ou `RandomSchedule` séparément). `WeftSimulator` est piloté par l’appelant : faites avancer le temps virtuel avec `advance(by)`, enregistrez les invariants via des fermetures nullaires passées à `check(|| ...)` et vérifiez `sim.invariants_ok()` à la fin.

```verum
mount core.net.weft.dst.{SimConfig, WeftSimulator, NetworkEventStream, RandomSchedule};
mount core.time.duration.{Duration};

fn run_simulation_seed(seed: UInt64) {
    let cfg = SimConfig.chaos_from_seed(seed);
    let events = NetworkEventStream.new(cfg.rng.clone(), cfg.network.clone());
    let _sched = RandomSchedule.new(cfg.rng.clone());
    let sim = WeftSimulator.new(cfg);

    let mut step = 0;
    while step < 1_000 {
        let _ev = events.next_event();
        sim.advance(Duration.from_millis(1));
        sim.check(|| true);
        step = step + 1;
    }

    assert(sim.invariants_ok(), &f"invariant violé après {sim.ticks()} ticks (seed={seed})");
}
```

## Noms de propriétés standard {#standard-property-names}

`core.net.weft.dst` exporte des identifiants de propriétés canoniques pour les rapports de test :

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST vs ingénierie du chaos en conditions réelles {#dst-vs-live-chaos-engineering}

| Aspect | Tests de chaos en conditions réelles | Simulation déterministe (`dst`) |
| --- | --- | --- |
| Vitesse d’horloge | Horloge réelle | `TestClock` virtuelle (plusieurs ordres de grandeur plus rapide) |
| Reproductibilité | Non déterministe | Rejeu exact au bit près à partir d’une graine `UInt64` |
| Empreinte de ressources | Grappe multi-nœuds | Processus unique |
| Valeur principale | Validation opérationnelle et d’infrastructure | Invariants de protocole, de concurrence et de machine à états |

## Limitations connues {#known-limitations}

- La réduction automatique des contre-exemples et l’orchestration distribuée d’exécuteurs de graines ne sont pas implémentées dans `core.net.weft.dst` ; les appelants pilotent directement les boucles de simulation et consignent les graines en échec.

## Voir aussi {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Contre-pression et délestage](./backpressure)
