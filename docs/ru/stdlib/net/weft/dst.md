---
sidebar_position: 12
title: "Детерминированное симуляционное тестирование"
description: "Детерминированные часы с зерном, детерминированный ГПСЧ, поток сетевых событий с инъекцией сбоев, детерминированные планировщики задач и проверка инвариантов для серверов Weft."
status: partial
status_detail: "core-tests/net/weft/dst проходит в интерпретаторе, покрывая продвижение TestClock, детерминированное воспроизведение SeededRng и строители SimNetworkConfig; полноценное многозадачное выполнение симуляции и паритет нативного AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/ru/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` предоставляет строительные блоки детерминированного
симуляционного тестирования (DST), позволяющие проверять логику протоколов и
серверов при воспроизводимом времени, случайности, инъекции сбоев и чередовании
задач.

## Быстрый старт {#quick-start}

Продвиньте детерминированные часы `TestClock` с заданным зерном и убедитесь, что два экземпляра `SeededRng` с одинаковым зерном выдают идентичные значения:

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

## Зачем нужен DST {#why-dst}

Модульные тесты проверяют ожидаемые сценарии, тогда как симуляция с зерном
исследует редкие чередования событий:

- Порядок перезапуска супервизора при одновременных сбоях дочерних задач.
- Взаимодействие истечения льготного периода отмены с зависшими нижестоящими узлами.
- Насыщение обратного давления при высокой частоте поступлений и медленных апстримах.
- Гонку вытеснения из пула соединений с таймаутами простоя и сбросами пира.

`core.net.weft.dst` заменяет четыре источника недетерминизма примитивами с зерном:

1. **Время** — `TestClock` продвигается детерминированно в наносекундах.
2. **Случайность** — `SeededRng` генерирует воспроизводимые последовательности целых чисел и подбрасываний монеты.
3. **Сетевые сбои** — `SimNetworkConfig` + `NetworkEventStream` порождают воспроизводимые потери пакетов, переупорядочивания, разделения сети (`until_ms: 500`) и события задержки с джиттером (варианты `NoEvent`, `LatencySpike` и `PeerReset` также определены в `NetworkEvent` для пользовательских тестовых стендов).
4. **Планирование** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) управляет порядком опроса готовых к выполнению задач.

## `TestClock` {#testclock}

```verum
// Реализует `Clone`.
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
// Реализует `Clone`.
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Одно зерно даёт одинаковую последовательность на всех запусках и платформах.

## `NetworkEvent`, `SimNetworkConfig` и `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` приватно за пределами `core.net.weft.dst`
    | PeerReset;

// Целые числа в промилле (тысячных долях) исключают расхождение с плавающей точкой между платформами.
// Все поля приватны; конструируйте и настраивайте через строители. Реализует `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // задержка 100 мкс, 0 потерь/переупорядочиваний/разделений
    public fn chaos() -> SimNetworkConfig;     // 0.5% потерь, задержка 1 мс, 1% переупорядочивания, 0.1% разделения
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Поля приватны; конструируйте через `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Обратите внимание, что `SimNetworkConfig` из Weft отличается от
`core.net.quic.transport.SimNetwork` (симулятора UDP-дейтаграмм QUIC в памяти).

## Детерминированные планировщики (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Оба типа реализуют `TaskSchedule`; поля приватны.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` и `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Поля приватны; передавайте `SimConfig` в `WeftSimulator.new(...)` и получайте
// клонированные дескрипторы через `sim.clock()` и `sim.rng()`.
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

`SimConfig` хранит `clock`, `rng` и `network` приватно (поля `scheduler` нет; создавайте
`RoundRobinSchedule` или `RandomSchedule` отдельно). `WeftSimulator` управляется
вызывающим кодом: продвигайте виртуальное время с помощью `advance(by)`,
регистрируйте инварианты через замыкания без аргументов, передаваемые в
`check(|| ...)`, и в конце проверяйте `sim.invariants_ok()`.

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

## Стандартные имена свойств {#standard-property-names}

`core.net.weft.dst` экспортирует канонические идентификаторы свойств для отчётности тестов:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST в сравнении с живой хаос-инженерией {#dst-vs-live-chaos-engineering}

| Аспект | Живое хаос-тестирование | Детерминированная симуляция (`dst`) |
| --- | --- | --- |
| Скорость часов | Реальное физическое время | Виртуальные `TestClock` (на порядки быстрее) |
| Воспроизводимость | Недетерминированная | Побитово точное воспроизведение по одному зерну `UInt64` |
| Потребление ресурсов | Многоузловой кластер | Один процесс |
| Основная ценность | Проверка эксплуатации и инфраструктуры | Инварианты протоколов, конкурентности и конечных автоматов |

## Известные ограничения {#known-limitations}

- Автоматическое сжатие контрпримеров (shrinking) и распределённая оркестрация
  прогона зёрен не реализованы в `core.net.weft.dst`; вызывающий код напрямую
  управляет циклами симуляции и сохраняет сбойные зёрна.

## См. также {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Обратное давление и сброс нагрузки](./backpressure)
