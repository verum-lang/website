---
sidebar_position: 12
title: "Deterministisches Simulationstesting"
description: "Geseedeter Taktgeber, deterministischer PRNG, Event-Stream für fehlerinjiziertes Netzwerk, deterministische Task-Scheduler und Invarianten-Prüfer für Weft-Server."
status: partial
status_detail: "core-tests/net/weft/dst besteht unter dem Interpreter und deckt das Voranschreiten von TestClock, deterministisches Replay von SeededRng sowie SimNetworkConfig-Builder ab; vollständige Multitask-Simulationsausführung und native AOT-Parität erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/de/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` stellt Bausteine für Deterministisches Simulationstesting
(DST) bereit, sodass Protokoll- und Serverlogik unter reproduzierbarer Zeit,
Zufälligkeit, Fehlerinjektion und Task-Verzahnung ausgeführt werden kann.

## Schnellstart {#quick-start}

Lassen Sie eine geseedete `TestClock` voranschreiten und prüfen Sie, dass zwei `SeededRng`-Instanzen mit demselben Seed identische Ziehungen erzeugen:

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

## Warum DST {#why-dst}

Unit-Tests decken vorhergesehene Szenarien ab, während geseedete Simulationen
seltene Verzahnungen erkunden:

- Supervisor-Neustartreihenfolge bei gleichzeitigen Kindausfällen.
- Zusammenspiel von Abbruch-Schonfristablauf und hängenden Downstream-Peers.
- Backpressure-Sättigung bei hohen Ankunftsraten und langsamen Upstreams.
- Wettlauf zwischen Verbindungspool-Verdrängung, Leerlauf-Timeouts und Peer-Resets.

`core.net.weft.dst` ersetzt vier Quellen des Nichtdeterminismus durch geseedete
Primitive:

1. **Zeit** — `TestClock` schreitet deterministisch in Nanosekunden voran.
2. **Zufälligkeit** — `SeededRng` erzeugt reproduzierbare Ganzzahl- und Münzwurf-Folgen.
3. **Netzwerkfehler** — `SimNetworkConfig` + `NetworkEventStream` erzeugen reproduzierbare Paketverlust-, Umordnungs-, Partitions- (`until_ms: 500`) und gejitterte Latenzereignisse (die Varianten `NoEvent`, `LatencySpike` und `PeerReset` sind für eigene Test-Harnesses ebenfalls auf `NetworkEvent` definiert).
4. **Scheduling** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) steuert die Poll-Reihenfolge ausführbarer Tasks.

## `TestClock` {#testclock}

```verum
// Implementiert `Clone`.
public type TestClock is { /* opak */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, delta: Duration);
    public fn now_ns(&self) -> Int;
    public fn as_instant(&self) -> Instant;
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
// Implementiert `Clone`.
public type SeededRng is { /* opak */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Ein einziger Seed erzeugt über Läufe und Plattformen hinweg dieselbe Folge.

## `NetworkEvent`, `SimNetworkConfig` und `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` ist außerhalb von `core.net.weft.dst` privat
    | PeerReset;

// Promille-Ganzzahlen (Teile pro 1000) vermeiden Gleitkomma-Drift zwischen Plattformen.
// Alle Felder sind privat; Konstruktion und Konfiguration über Builder. Implementiert `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us Latenz, 0 Verlust/Umordnung/Partition
    public fn chaos() -> SimNetworkConfig;     // 0,5 % Verlust, 1 ms Latenz, 1 % Umordnung, 0,1 % Partition
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Felder sind privat; Konstruktion über `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Beachten Sie, dass sich Wefts `SimNetworkConfig` von
`core.net.quic.transport.SimNetwork` (dem In-Memory-QUIC-UDP-Datagramm-Simulator)
unterscheidet.

## Deterministische Scheduler (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Beide Typen implementieren `TaskSchedule`; Felder sind privat.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` und `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Felder sind privat; übergeben Sie `SimConfig` an `WeftSimulator.new(...)` und lesen
// Sie geklonte Handles über `sim.clock()` und `sim.rng()` aus.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* opak */ };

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

`SimConfig` hält `clock`, `rng` und `network` privat (es gibt kein `scheduler`-Feld;
instanziieren Sie `RoundRobinSchedule` oder `RandomSchedule` separat).
`WeftSimulator` wird vom Aufrufer gesteuert: Schreiten Sie in virtueller Zeit
mit `advance(by)` voran, erfassen Sie Invarianten über nullstellige Closures an
`check(|| ...)` und prüfen Sie am Ende `sim.invariants_ok()`.

```verum
mount core.net.weft.dst.{
    SimConfig, SimNetworkConfig, WeftSimulator, NetworkEventStream, RandomSchedule,
};
mount core.time.duration.{Duration};

fn run_simulation_seed(seed: UInt64) {
    let cfg = SimConfig.chaos_from_seed(seed);
    let sim = WeftSimulator.new(cfg);
    let events = NetworkEventStream.new(sim.rng(), SimNetworkConfig.chaos());
    let _sched = RandomSchedule.new(sim.rng());

    let mut step = 0;
    while step < 1_000 {
        let _ev = events.next_event();
        sim.advance(Duration.from_millis(1));
        sim.check(|| true);
        step = step + 1;
    }

    assert(sim.invariants_ok(), &f"invariant violated after {sim.ticks()} ticks (seed={seed})");
}
```

## Standard-Eigenschaftsnamen {#standard-property-names}

`core.net.weft.dst` exportiert kanonische Eigenschaftskennungen für Testberichte:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST vs. Live-Chaos-Engineering {#dst-vs-live-chaos-engineering}

| Aspekt | Live-Chaos-Testing | Deterministische Simulation (`dst`) |
| --- | --- | --- |
| Taktgeschwindigkeit | Echte Wanduhrzeit | Virtuelle `TestClock` (Größenordnungen schneller) |
| Reproduzierbarkeit | Nichtdeterministisch | Bitgenaues Replay aus einem `UInt64`-Seed |
| Ressourcenbedarf | Multi-Node-Cluster | Einzelner Prozess |
| Primärer Nutzen | Betriebs- und Infrastrukturvalidierung | Protokoll-, Nebenläufigkeits- und Zustandsautomaten-Invarianten |

## Bekannte Einschränkungen {#known-limitations}

- Automatisches Gegenbeispiel-Shrinking und verteilte Seed-Runner-Orchestrierung sind in `core.net.weft.dst` nicht implementiert; Aufrufer steuern Simulationsschleifen direkt und zeichnen fehlschlagende Seeds auf.

## Siehe auch {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Backpressure & Lastabwurf](./backpressure)
