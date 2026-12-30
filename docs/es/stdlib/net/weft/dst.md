---
sidebar_position: 12
title: "Pruebas de simulación determinista"
description: "Reloj con semilla, PRNG determinista, flujo de eventos de red con inyección de fallos, planificadores de tareas deterministas y comprobador de invariantes para servidores Weft."
status: partial
status_detail: "core-tests/net/weft/dst pasa bajo el intérprete cubriendo el avance de TestClock, la reproducción determinista de SeededRng y los constructores de SimNetworkConfig; la ejecución completa de simulaciones multitarea y la paridad nativa AOT requieren validación por separado."
locale: "es"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/es/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` proporciona bloques constructivos de Pruebas de Simulación Determinista (DST, *Deterministic Simulation Testing*) para ejercitar la lógica de protocolos y servidores bajo tiempo, aleatoriedad, inyección de fallos e intercalado de tareas reproducibles.

## Inicio rápido {#quick-start}

Avance un `TestClock` con semilla y verifique que dos instancias de `SeededRng` con la misma semilla produzcan extracciones idénticas:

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

## Por qué DST {#why-dst}

Las pruebas unitarias cubren escenarios previstos, mientras que la simulación con semilla explora intercalados poco frecuentes:

- Orden de reinicio de supervisores ante fallos simultáneos de hijos.
- Expiración de gracia de cancelación interactuando con pares aguas abajo bloqueados.
- Saturación de contrapresión bajo altas tasas de llegada y servidores ascendentes lentos.
- Desalojo del grupo de conexiones compitiendo con tiempos de espera inactivos y reinicios del par.

`core.net.weft.dst` sustituye cuatro fuentes de no determinismo por primitivas con semilla:

1. **Tiempo** — `TestClock` avanza de forma determinista en nanosegundos.
2. **Aleatoriedad** — `SeededRng` genera secuencias reproducibles de enteros y lanzamientos de moneda.
3. **Fallos de red** — `SimNetworkConfig` + `NetworkEventStream` emiten eventos reproducibles de pérdida de paquetes, reordenamiento, partición (`until_ms: 500`) y latencia con fluctuación (las variantes `NoEvent`, `LatencySpike` y `PeerReset` también están definidas en `NetworkEvent` para arneses personalizados).
4. **Planificación** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) controla el orden de sondeo de las tareas listas.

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

Una misma semilla produce exactamente la misma secuencia entre ejecuciones y plataformas.

## `NetworkEvent`, `SimNetworkConfig` y `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` es privado fuera de `core.net.weft.dst`
    | PeerReset;

// Los enteros en permilles (partes por 1000) evitan derivas de coma flotante entre plataformas.
// Todos los campos son privados; constrúyase y configúrese mediante constructores. Implementa `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us de latencia, 0 pérdida/reordenamiento/partición
    public fn chaos() -> SimNetworkConfig;     // 0.5% pérdida, 1 ms latencia, 1% reordenamiento, 0.1% partición
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Los campos son privados; constrúyase mediante `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Tenga en cuenta que `SimNetworkConfig` de Weft es distinto de `core.net.quic.transport.SimNetwork` (el simulador en memoria de datagramas UDP de QUIC).

## Planificadores deterministas (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Ambos tipos implementan `TaskSchedule`; los campos son privados.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` y `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Los campos son privados; pase `SimConfig` a `WeftSimulator.new(...)` y lea
// los manejadores clonados mediante `sim.clock()` y `sim.rng()`.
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

`SimConfig` contiene `clock`, `rng` y `network` de forma privada (no existe campo `scheduler`; instancie `RoundRobinSchedule` o `RandomSchedule` por separado). `WeftSimulator` es dirigido por el llamador: avance el tiempo virtual con `advance(by)`, registre invariantes mediante clausuras nulas pasadas a `check(|| ...)` y afirme `sim.invariants_ok()` al final.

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

## Nombres de propiedades estándar {#standard-property-names}

`core.net.weft.dst` exporta identificadores canónicos de propiedades para el reporte de pruebas:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST frente a ingeniería del caos en vivo {#dst-vs-live-chaos-engineering}

| Aspecto | Pruebas de caos en vivo | Simulación determinista (`dst`) |
| --- | --- | --- |
| Velocidad del reloj | Reloj de pared real | `TestClock` virtual (órdenes de magnitud más rápido) |
| Reproducibilidad | No determinista | Reproducción exacta bit a bit a partir de una semilla `UInt64` |
| Huella de recursos | Clúster multinodo | Un solo proceso |
| Valor principal | Validación operativa y de infraestructura | Invariantes de protocolo, concurrencia y máquinas de estado |

## Limitaciones conocidas {#known-limitations}

- La reducción automática de contraejemplos (*shrinking*) y la orquestación distribuida de ejecución de semillas no están implementadas en `core.net.weft.dst`; quienes invocan impulsan directamente los bucles de simulación y registran las semillas que fallan.

## Véase también {#see-also}

- [Servicio / Capa / ServiceBuilder](./service)
- [Escuchador](./listener)
- [Contrapresión y descarte de carga](./backpressure)
