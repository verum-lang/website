---
sidebar_position: 12
title: Testing a simulazione deterministica
description: "Orologio con seed, PRNG deterministico, flusso di eventi di rete con fault injection, scheduler di task deterministici e verificatore di invarianti per server Weft."
status: partial
status_detail: "core-tests/net/weft/dst passa sotto l'interprete coprendo l'avanzamento di TestClock, il replay deterministico di SeededRng e i builder di SimNetworkConfig; l'esecuzione completa della simulazione multi-task e la parità AOT nativa richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/it/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` fornisce i mattoni fondamentali per il Deterministic
Simulation Testing (DST, testing a simulazione deterministica) affinché la
logica di protocollo e server possa essere esercitata sotto tempo, casualità,
fault injection e interleaving dei task riproducibili.

## Avvio rapido {#quick-start}

Far avanzare un `TestClock` inizializzato con seed e verificare che due istanze di `SeededRng` con lo stesso seed producano estrazioni identiche:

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

## Perché il DST {#why-dst}

Gli unit test coprono gli scenari previsti, mentre la simulazione con seed
esplora interleaving rari:

- Ordine di riavvio del supervisore in caso di guasti simultanei dei figli.
- Scadenza del periodo di grazia della cancellazione che interagisce con peer
  downstream bloccati.
- Saturazione della contropressione con frequenze di arrivo elevate e upstream
  lenti.
- Espulsione dal pool di connessioni in competizione con timeout di inattività e
  reset dei peer.

`core.net.weft.dst` sostituisce quattro fonti di non determinismo con primitive
basate su seed:

1. **Tempo** — `TestClock` avanza deterministicamente in nanosecondi.
2. **Casualità** — `SeededRng` genera sequenze riproducibili di interi e lanci
   di moneta.
3. **Guasti di rete** — `SimNetworkConfig` + `NetworkEventStream` emettono
   eventi riproducibili di perdita di pacchetti, riordinamento, partizione
   (`until_ms: 500`) e latenza con jitter (su `NetworkEvent` sono definite anche
   le varianti `NoEvent`, `LatencySpike` e `PeerReset` per harness
   personalizzati).
4. **Scheduling** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`)
   controlla l'ordine di poll dei task pronti.

## `TestClock` {#testclock}

```verum
// Implementa `Clone`.
public type TestClock is { /* opaco */ };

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
// Implementa `Clone`.
public type SeededRng is { /* opaco */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Un singolo seed produce la stessa sequenza su esecuzioni e piattaforme diverse.

## `NetworkEvent`, `SimNetworkConfig` e `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` è privato al di fuori di `core.net.weft.dst`
    | PeerReset;

// Gli interi per mille (parti su 1000) evitano derive in virgola mobile tra piattaforme.
// Tutti i campi sono privati; costruire e configurare tramite builder. Implementa `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us latenza, 0 perdite/riordinamento/partizione
    public fn chaos() -> SimNetworkConfig;     // 0,5% perdite, 1 ms latenza, 1% riordinamento, 0,1% partizione
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// I campi sono privati; costruire tramite `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Nota che `SimNetworkConfig` di Weft è distinto da
`core.net.quic.transport.SimNetwork` (il simulatore in memoria di datagrammi
UDP QUIC).

## Scheduler deterministici (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Entrambi i tipi implementano `TaskSchedule`; i campi sono privati.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` e `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// I campi sono privati; passare `SimConfig` a `WeftSimulator.new(...)` e leggere
// gli handle clonati tramite `sim.clock()` e `sim.rng()`.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* opaco */ };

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

`SimConfig` contiene privatamente `clock`, `rng` e `network` (non è presente alcun campo
`scheduler`; istanzia `RoundRobinSchedule` o `RandomSchedule` separatamente).
`WeftSimulator` è guidato dal chiamante: fai avanzare il tempo virtuale con
`advance(by)`, registra gli invarianti tramite closure nullarie passate a
`check(|| ...)` e asserisci `sim.invariants_ok()` alla fine.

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

## Nomi standard delle proprietà {#standard-property-names}

`core.net.weft.dst` esporta identificatori canonici delle proprietà per il
reporting dei test:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST vs chaos engineering dal vivo {#dst-vs-live-chaos-engineering}

| Aspetto | Chaos testing dal vivo | Simulazione deterministica (`dst`) |
| --- | --- | --- |
| Velocità dell'orologio | Orologio reale | `TestClock` virtuale (ordini di grandezza più veloce) |
| Riproducibilità | Non deterministica | Replay bit-esatto da un singolo seed `UInt64` |
| Impronta di risorse | Cluster multi-nodo | Singolo processo |
| Valore principale | Validazione operativa e dell'infrastruttura | Invarianti di protocollo, concorrenza e macchine a stati |

## Limitazioni note {#known-limitations}

- Lo shrinking automatico dei controesempi e l'orchestrazione distribuita di
  seed-runner non sono implementati in `core.net.weft.dst`; i chiamanti
  eseguono direttamente i cicli di simulazione e registrano i seed falliti.

## Voci correlate {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Contropressione e load shedding](./backpressure)
