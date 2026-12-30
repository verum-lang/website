---
sidebar_position: 12
title: "Deterministyczne testowanie symulacyjne"
description: "Zegar z ziarnem, deterministyczny generator PRNG, strumień zdarzeń sieciowych ze wstrzykiwaniem błędów, deterministyczne planisty zadań oraz weryfikator niezmienników dla serwerów Weft."
status: partial
status_detail: "core-tests/net/weft/dst przechodzi w interpreterze, obejmując przesuwanie TestClock, deterministyczne odtwarzanie SeededRng oraz budowniczych SimNetworkConfig; pełne wykonywanie wielozadaniowych symulacji oraz parytet natywnego AOT wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/pl/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` udostępnia elementy konstrukcyjne deterministycznego testowania symulacyjnego (DST, ang. *Deterministic Simulation Testing*), dzięki którym logikę protokołów i serwerów można badać przy odtwarzalnym upływie czasu, losowości, wstrzykiwaniu błędów oraz przeplataniu zadań.

## Szybki start {#quick-start}

Przesuń zegar `TestClock` z ziarnem i zweryfikuj, że dwie instancje `SeededRng` o tym samym ziarnie generują identyczne losowania:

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

## Dlaczego DST {#why-dst}

Testy jednostkowe obejmują przewidywane scenariusze, natomiast symulacja sterowana ziarnem bada rzadkie przeploty:

- Kolejność restartów nadzorcy przy jednoczesnych awariach dzieci.
- Wygaśnięcie okresu karencji anulowania kolidujące z zablokowanymi partnerami niższego poziomu.
- Nasycenie przeciwciśnienia przy wysokim tempie napływu i powolnych usługach nadrzędnych.
- Wyścig między usuwaniem z puli połączeń a limitami czasu bezczynności i resetami partnerów.

`core.net.weft.dst` zastępuje cztery źródła niedeterminizmu prymitywami sterowanymi ziarnem:

1. **Czas** — `TestClock` przesuwa się deterministycznie w nanosekundach.
2. **Losowość** — `SeededRng` generuje odtwarzalne sekwencje liczb całkowitych i rzutów monetą.
3. **Błędy sieciowe** — `SimNetworkConfig` + `NetworkEventStream` emitują odtwarzalne zdarzenia utraty pakietów, zmiany kolejności, partycji (`until_ms: 500`) oraz opóźnień z fluktuacją (warianty `NoEvent`, `LatencySpike` i `PeerReset` są również zdefiniowane w `NetworkEvent` na potrzeby własnych środowisk testowych).
4. **Szeregowanie** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) steruje kolejnością odpytywania gotowych zadań.

## `TestClock` {#testclock}

```verum
// Implementuje `Clone`.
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

## `SeededRng` {#seededrng}

```verum
// Implementuje `Clone`.
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Pojedyncze ziarno generuje dokładnie tę samą sekwencję w kolejnych uruchomieniach i na różnych platformach.

## `NetworkEvent`, `SimNetworkConfig` i `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` jest prywatne poza `core.net.weft.dst`
    | PeerReset;

// Liczby całkowite w promilach (części na 1000) eliminują dryf zmiennoprzecinkowy między platformami.
// Wszystkie pola są prywatne; konstruuj i konfiguruj przez buildery. Implementuje `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us opóźnienia, 0 utraty/zmian kolejności/partycji
    public fn chaos() -> SimNetworkConfig;     // 0,5% utraty, 1 ms opóźnienia, 1% zmian kolejności, 0,1% partycji
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Pola są prywatne; konstruuj przez `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Zauważ, że `SimNetworkConfig` w Weft jest odrębne od `core.net.quic.transport.SimNetwork` (symulatora datagramów UDP QUIC w pamięci).

## Deterministyczne planisty (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Oba typy implementują `TaskSchedule`; pola są prywatne.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` i `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Pola są prywatne; przekaż `SimConfig` do `WeftSimulator.new(...)` i odczytuj
// sklonowane uchwyty przez `sim.clock()` oraz `sim.rng()`.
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

`SimConfig` przechowuje `clock`, `rng` oraz `network` prywatnie (nie ma pola `scheduler`; utwórz `RoundRobinSchedule` lub `RandomSchedule` osobno). `WeftSimulator` jest sterowany przez wywołującego: przesuwaj wirtualny czas za pomocą `advance(by)`, rejestruj niezmienniki poprzez bezargumentowe domknięcia przekazywane do `check(|| ...)` i sprawdzaj na końcu `sim.invariants_ok()`.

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

## Standardowe nazwy własności {#standard-property-names}

`core.net.weft.dst` eksportuje kanoniczne identyfikatory własności do raportowania testów:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST a inżynieria chaosu na żywo {#dst-vs-live-chaos-engineering}

| Aspekt | Testowanie chaosu na żywo | Symulacja deterministyczna (`dst`) |
| --- | --- | --- |
| Prędkość zegara | Rzeczywisty zegar ścienny | Wirtualny `TestClock` (o rzędy wielkości szybszy) |
| Odtwarzalność | Niedeterministyczna | Bitowo dokładne odtwarzanie z pojedynczego ziarna `UInt64` |
| Zużycie zasobów | Klaster wielowęzłowy | Pojedynczy proces |
| Główna wartość | Walidacja operacyjna i infrastrukturalna | Niezmienniki protokołów, współbieżności i automatów stanów |

## Znane ograniczenia {#known-limitations}

- Automatyczne zmniejszanie kontrprzykładów (shrinking) oraz rozproszona orkiestracja uruchamiania ziaren nie są zaimplementowane w `core.net.weft.dst`; wywołujący sami napędzają pętle symulacji i zapisują nieudane ziarna.

## Zobacz też {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Przeciwciśnienie i zrzucanie obciążenia](./backpressure)
