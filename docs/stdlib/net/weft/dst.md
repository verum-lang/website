---
sidebar_position: 12
title: Deterministic Simulation Testing
description: Seeded clock, deterministic PRNG, fault-injected network event stream, deterministic task schedulers, and invariant checker for Weft servers.
status: partial
status_detail: "core-tests/net/weft/dst passes under the interpreter covering TestClock advancement, SeededRng deterministic replay, and SimNetworkConfig builders; full multi-task simulation execution and native AOT parity require separate validation."
---

# `core.net.weft.dst`

`core.net.weft.dst` provides Deterministic Simulation Testing (DST) building blocks so protocol and server logic can be exercised under reproducible time, randomness, fault injection, and task interleaving.

## Quick start {#quick-start}

Advance a seeded `TestClock` and verify that two `SeededRng` instances with the same seed produce identical draws:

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

## Why DST

Unit tests cover anticipated scenarios, whereas seeded simulation explores rare interleavings:

- Supervisor restart ordering under simultaneous child failures.
- Cancellation grace expiry interacting with stalled downstream peers.
- Backpressure saturation under high arrival rates and slow upstreams.
- Connection-pool eviction racing with idle timeouts and peer resets.

`core.net.weft.dst` replaces four sources of nondeterminism with seeded primitives:

1. **Time** — `TestClock` advances deterministically in nanoseconds.
2. **Randomness** — `SeededRng` generates reproducible integer and coin-flip sequences.
3. **Network faults** — `SimNetworkConfig` + `NetworkEventStream` emit reproducible packet loss, reordering, partition (`until_ms: 500`), and jittered latency events (`NoEvent`, `LatencySpike`, and `PeerReset` variants are also defined on `NetworkEvent` for custom harnesses).
4. **Scheduling** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) controls runnable task poll ordering.

## `TestClock`

```verum
// Implements `Clone`.
public type TestClock is { /* opaque */ };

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

## `SeededRng`

```verum
// Implements `Clone`.
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

A single seed produces the same sequence across runs and platforms.

## `NetworkEvent`, `SimNetworkConfig`, and `NetworkEventStream`

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` is private outside `core.net.weft.dst`
    | PeerReset;

// Permille integers (parts per 1000) avoid floating-point drift across platforms.
// All fields are private; construct and configure via builders. Implements `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us latency, 0 loss/reorder/partition
    public fn chaos() -> SimNetworkConfig;     // 0.5% loss, 1 ms latency, 1% reorder, 0.1% partition
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Fields are private; construct via `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Note that Weft's `SimNetworkConfig` is distinct from `core.net.quic.transport.SimNetwork` (the in-memory QUIC UDP datagram simulator).

## Deterministic schedulers (`TaskSchedule`)

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Both types implement `TaskSchedule`; fields are private.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` and `WeftSimulator`

```verum
// Fields are private; pass `SimConfig` into `WeftSimulator.new(...)` and read
// cloned handles via `sim.clock()` and `sim.rng()`.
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

`SimConfig` holds `clock`, `rng`, and `network` privately (there is no `scheduler` field; instantiate `RoundRobinSchedule` or `RandomSchedule` separately). `WeftSimulator` is caller-driven: advance virtual time with `advance(by)`, record invariants via nullary closures passed to `check(|| ...)`, and assert `sim.invariants_ok()` at the end.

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

## Standard property names

`core.net.weft.dst` exports canonical property identifiers for test reporting:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST vs live chaos engineering

| Aspect | Live chaos testing | Deterministic simulation (`dst`) |
| --- | --- | --- |
| Clock speed | Real wall clock | Virtual `TestClock` (orders of magnitude faster) |
| Reproducibility | Nondeterministic | Bit-exact replay from one `UInt64` seed |
| Resource footprint | Multi-node cluster | Single process |
| Primary value | Operational and infrastructure validation | Protocol, concurrency, and state-machine invariants |

## Known limitations

- Automated counterexample shrinking and distributed seed-runner orchestration are not implemented in `core.net.weft.dst`; callers drive simulation loops directly and record failing seeds.

## See also

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Backpressure & load shedding](./backpressure)
