---
sidebar_position: 12
title: "Детерміноване симуляційне тестування"
description: "Годинник із початковим значенням, детермінований ГВЧ, потік мережевих подій з ін'єкцією збоїв, детерміновані планувальники задач та перевіряльник інваріантів для серверів Weft."
status: partial
status_detail: "core-tests/net/weft/dst проходить в інтерпретаторі, охоплюючи просування TestClock, детерміністичне відтворення SeededRng і будівники SimNetworkConfig; повноцінне багатозадачне виконання симуляції та паритет нативного AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/uk/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` надає будівельні блоки для детермінованого симуляційного тестування (DST), щоб логіку протоколів і серверів можна було перевіряти за відтворюваного часу, випадковості, ін'єкції збоїв та чергування задач.

## Швидкий старт {#quick-start}

Просуньте ініціалізований початковим значенням `TestClock` і переконайтеся, що два екземпляри `SeededRng` з однаковим початковим значенням генерують ідентичні вибірки:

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

## Навіщо DST {#why-dst}

Модульні тести перевіряють передбачені сценарії, тоді як симуляція з початковим значенням (seed) досліджує рідкісні чергування:

- Порядок перезапуску супервізора за одночасних збоїв дочірніх задач.
- Взаємодія спливання пільгового періоду скасування із завислими вузлами-отримувачами.
- Насичення зворотного тиску за високої частоти надходження запитів і повільних висхідних вузлів.
- Перегони між витісненням із пулу з'єднань, тайм-аутами простою та скиданнями з'єднань вузлами.

`core.net.weft.dst` замінює чотири джерела недетермінованості примітивами з початковим значенням:

1. **Час** — `TestClock` просувається детерміновано в наносекундах.
2. **Випадковість** — `SeededRng` генерує відтворювані послідовності цілих чисел і підкидань монети.
3. **Мережеві збої** — `SimNetworkConfig` + `NetworkEventStream` формують відтворювані події втрати пакетів, перевпорядкування, поділу мережі (`until_ms: 500`) та затримки з джитером (варіанти `NoEvent`, `LatencySpike` і `PeerReset` також визначені в `NetworkEvent` для користувацьких тестових обв’язок).
4. **Планування** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) керує порядком опитування готових до виконання задач.

## `TestClock` {#testclock}

```verum
// Реалізує `Clone`.
public type TestClock is { /* непрозорий тип */ };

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
// Реалізує `Clone`.
public type SeededRng is { /* непрозорий тип */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Одне й те саме початкове значення дає ідентичну послідовність у різних запусках і на різних платформах.

## `NetworkEvent`, `SimNetworkConfig` та `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` приватне за межами `core.net.weft.dst`
    | PeerReset;

// Цілі значення у проміле (частки на 1000) запобігають розходженню рухомої коми між платформами.
// Усі поля приватні; створюйте та налаштовуйте через будівельники. Реалізує `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // затримка 100 мкс, 0 втрат/перевпорядкувань/поділів
    public fn chaos() -> SimNetworkConfig;     // 0.5% втрат, затримка 1 мс, 1% перевпорядкування, 0.1% поділу
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Поля приватні; створюйте через `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Зверніть увагу, що `SimNetworkConfig` із Weft відрізняється від `core.net.quic.transport.SimNetwork` (симулятора дейтаграм UDP QUIC у пам'яті).

## Детерміновані планувальники (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Обидва типи реалізують `TaskSchedule`; поля приватні.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` і `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Поля приватні; передавайте `SimConfig` у `WeftSimulator.new(...)` та читайте
// клоновані дескриптори через `sim.clock()` і `sim.rng()`.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* непрозорий тип */ };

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

`SimConfig` приватно містить `clock`, `rng` і `network` (поля `scheduler` немає; створюйте `RoundRobinSchedule` або `RandomSchedule` окремо). `WeftSimulator` керується викликачем: просувайте віртуальний час через `advance(by)`, реєструйте інваріанти через нульарні замикання, передані в `check(|| ...)`, і перевіряйте `sim.invariants_ok()` наприкінці.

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

## Стандартні назви властивостей {#standard-property-names}

`core.net.weft.dst` експортує канонічні ідентифікатори властивостей для звітування в тестах:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST проти живого хаос-інжинірингу {#dst-vs-live-chaos-engineering}

| Аспект | Живе хаос-тестування | Детермінована симуляція (`dst`) |
| --- | --- | --- |
| Швидкість годинника | Реальний астрономічний час | Віртуальний `TestClock` (на порядки швидший) |
| Відтворюваність | Недетермінована | Побітово точне відтворення з одного `UInt64`-початкового значення |
| Слід за ресурсами | Багатовузловий кластер | Один процес |
| Основна цінність | Перевірка експлуатації та інфраструктури | Інваріанти протоколу, конкурентності та скінченних автоматів |

## Відомі обмеження {#known-limitations}

- Автоматичне зменшення контрприкладів (shrinking) і розподілена оркестрація запуску початкових значень не реалізовані в `core.net.weft.dst`; викликачі керують циклами симуляції напряму та зберігають початкові значення, що призвели до збою.

## Див. також {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Зворотний тиск і скидання навантаження](./backpressure)
