---
sidebar_position: 12
title: "Детерминированное симуляционное тестирование"
description: "Инженерия качества уровня TigerBeetle. Инициализируемые зерном часы, ГПСЧ, симулированная сеть с инъекцией хаоса, побитово точное воспроизведение по одному зерну. Выявляет логические ошибки, недоступные модульным тестам."
locale: "ru"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "d36f386a5196275c"
slug: "/ru/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Детерминированное симуляционное тестирование (DST) — недооценённый механизм
обеспечения качества, стоящий за 1000-ядерным симулятором VOPR в TigerBeetle, прогоняющим 2 симулированных
тысячелетия в день, почти нулевым количеством пропущенных к клиентам ошибок
в FoundationDB и коммерческим детерминированным гипервизором Antithesis.

Для такого верифицируемого по построению фреймворка, как Weft, SMT отлавливает
ошибки реализации, а DST отлавливает логические ошибки в спецификации.

Исходный код: `core/net/weft/dst.vr`.

## Зачем нужен DST? {#why-dst}

Модульные тесты доказывают, что реализация соответствует спецификации на тех случаях,
которые автор теста догадался написать. Они упускают:

- Состояния гонки в дереве супервизора (OneForAll перезапускает
  дочерние задачи в «неправильном» порядке при одновременном сбое).
- Утечку задач, когда льготный период отмены истекает при хаотичных
  задержках.
- OOM на пути обратного давления, когда вышестоящий узел очень медленный, а
  интенсивность поступления очень высока.
- Несогласованность при повторном использовании пула соединений при одновременных
  таймауте и закрытии.

DST заменяет три источника недетерминизма детерминированными
альтернативами на основе зерна:

1. **Время** — `TestClock` возвращает симуляционное время, а не настенные часы.
2. **Случайность** — `SeededRng` питает каждого потребителя случайных чисел (джиттер
   балансировщика, экспоненциальную выдержку, выбор субпротокола, решения HPACK).
3. **Сеть** — `SimNetwork` подменяет `TcpStream` симулированным
   каналом с ручками инъекции задержек, потерь, переупорядочивания и разделения.

Плюс `TaskSchedule`, который принудительно задаёт порядок каждого события poll / yield
в соответствии с инициализированным чередованием — два одинаковых зерна воспроизводят
в точности то же самое выполнение бит в бит.

## `TestClock` — время по зерну {#testclock-seeded-time}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Внутри DST-теста каждый вызов `Instant.now()` возвращает симуляционное
время. `TestClock.advance` продвигает симуляцию вперёд, срабатывая все
таймеры, чей крайний срок попадает в окно продвижения.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — детерминированная случайность {#seededrng-deterministic-randomness}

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

Гарантия воспроизводимости: одно и то же зерно даёт одинаковый поток байтов
между запусками, сборками и платформами. Симулятор использует единственный
экземпляр ГПСЧ и протягивает его через каждого потребителя, поэтому порядок
потребления случайных чисел является частью детерминированного расписания.

## `NetworkEvent` — примитивы хаоса {#networkevent-chaos-primitives}

```verum
// Событие — это то, что происходит с ОДНОЙ операцией, а не правило с
// привязанной вероятностью: вероятности живут в SimNetworkConfig, а
// поток событий уже их разыграл.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // отбросить эту отправку или приём
    | Reorder                         // поменять местами со следующей ожидающей операцией
    | LatencySpike(Duration)          // одноразовая длинная задержка
    | PeerPartition { until_ms: Int } // полностью изолировать от узла
    | PeerReset;                      // принудительный RST от узла
```

`PacketLoss` и `Reorder` не несут данных: к моменту существования события
жребий для этой операции уже брошен. `PeerPartition` изолирует
узел до крайнего срока, вместо того чтобы делить именованный набор конечных точек —
симулятор моделирует одно соединение, поэтому списков `side_a` / `side_b` нет.

Сетевые события подаются в симулятор потоком. Симулятор
применяет их к доступным байтам по порядку и детерминированно.

```verum
// Целые промилле, а не Float-доли: детерминированный симулятор,
// принимающий зерно, не должен сравнивать числа с плавающей точкой для решения о сбросе.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // тихая сеть: 100 мкс, без потерь
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0.5%
            mean_latency_us: 1_000,       // 1 мс
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0.1%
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

## Планировщики {#schedulers}

`TaskSchedule` определяет, какая задача получает следующий слот `poll`:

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

Тест может выбрать планировщик (round-robin для справедливости, случайный для
хаоса) плюс зерно, чтобы управлять всем чередованием задач.

## `WeftSimulator` — точка входа {#weftsimulator-the-entry-point}

```verum
// Поля `scheduler` нет — детерминизм обеспечивается часами и ГПСЧ с зерном,
// и передавать TaskSchedule внутрь не нужно.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // тихая сеть
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // сеть с хаосом
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // запустить приложение в симуляторе
    public fn advance(&self, by: Duration);              // шаг симуляции
    public fn check<F>(&self, predicate: F);             // записать свойство для проверки
    public fn invariants_ok(&self) -> Bool;              // все проверки выполнялись всё время
    public fn assert_invariant<F>(&self, predicate: F);  // одноразовое утверждение
}
```

## Шаблон тестирования свойств {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` имеет ровно три поля — clock, rng, network — и
    // одно зерно управляет всеми тремя, что и делает прогон воспроизводимым:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...или `SimConfig.chaos_from_seed(seed)` для пресета с потерями + задержкой +
    // переупорядочиванием + разделением. Для ручной настройки:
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
    // Здесь нет `run` и нет `assert_invariant`. ВЫЗЫВАЮЩИЙ управляет шагами:
    // `advance(by: Duration)` двигает часы по зерну и увеличивает счётчик
    // тиков, а `check` записывает нарушение без аварийного останова.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` принимает НУЛЬАРНОЕ
    // замыкание — симулятор в него не передаётся, поэтому предикат замыкает
    // любое нужное ему состояние.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` только ЗАПИСЫВАЕТ; проверьте в конце и выведите число тиков,
    // чтобы упавшее зерно можно было воспроизвести до конкретного шага.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

Конфигурация симулятора использует следующие типы и методы:

* поле сети принимает **`SimNetworkConfig`**, а не `SimNetwork`.
  `SimNetwork` — другой тип в другой подсистеме
  (`core/net/quic/transport/abstraction.vr`, симулятор дейтаграмм QUIC)
  и не имеет `with_events`. Параметр Weft DST — это
  `SimNetworkConfig` с пресетами `default()` / `chaos()` и
  построителями по каждому измерению;
* `SimConfig` **не имеет поля `scheduler`**. Политика планирования — это
  отдельный объект (`RoundRobinSchedule.new()` или
  `RandomSchedule.new(rng)`), и сгенерированный `TaskSchedule` передаётся
  запуску, а не конфигурации.

Каждая итерация:

1. Генерирует свежее зерно.
2. Генерирует список событий и расписание из этого зерна.
3. Запускает серверное приложение пользователя внутри симулятора.
4. Доводит симуляцию до завершения (опустошённые очереди, отсутствие ожидающих
   таймеров, все порождённые задачи завершены).
5. Оценивает инвариант. При сбое сохраняет зерно для воспроизведения.

## Каталог свойств {#property-catalogue}

Модуль DST предварительно регистрирует нормативные свойства фреймворка
по символьному имени, чтобы ферма CI могла агрегировать частоту сбоев:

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

Новый инвариант добавляется в каталог путём внесения сюда — в этом и
состоит шаг «регистрации».

## Воспроизведение по зерну {#replay-from-seed}

Когда свойство нарушается, симулятор выгружает:

- зерно,
- трассу расписания,
- поток сетевых событий,
- снимок конечного состояния.

Повторный запуск с тем же зерном воспроизводит сбой
бит в бит. Симулятор включает проход минимизации (shrinking), который
детерминированно сокращает список событий, сохраняя нарушение
свойства.

## Целевые масштабы CI {#ci-scale-targets}

Целевая периодичность:

| Конвейер | Итерации | Астрономическое время | Периодичность |
|---|---|---|---|
| На PR | 1 000 уникальных зёрен на свойство | ~10 минут | Каждый PR |
| Ночной | 1 000 000 зёрен на свойство | ~6 часов на 64-ядерной ферме | Ночью |
| Непрерывный | без ограничений, распределённо на 1000-ядерной ферме | 24/7 в фоне | Всегда включён |

Контрпримеры фиксируются в регрессионном корпусе, чтобы будущие сборки
запускали сбойные зёрна в первую очередь.

## Отличия от хаос-инжиниринга {#differences-from-chaos-engineering}

| Аспект | Реальный хаос (напр., Jepsen) | DST |
|---|---|---|
| Скорость | Реальное время | в 1000 раз быстрее (без ввода-вывода) |
| Детерминизм | Недетерминированный, трудно воспроизвести | Побитово точное воспроизведение |
| Стоимость ресурсов | Кластер узлов | Один процесс |
| Масштаб | Уровень распределённой системы | Корректность одного процесса |
| Лучше всего для | Эксплуатационное поведение, реальные задержки | Логические инварианты, состояния гонки |

Ценны оба подхода. DST работает раньше по потоку — он отлавливает то, что пропускают
модульные тесты, прежде чем на это будет потрачен прогон реального хаос-тестирования.

## Статус {#status}

- **Реализация**: примитивы симулятора завершены (TestClock,
  SeededRng, SimNetworkConfig, TaskSchedule, WeftSimulator).
- **Соответствие**: тест `dst_basic` проходит.
- **Фаза**: 6 закрыта для примитивов; 1000-ядерная ферма CI является
  целью развёртывания Фазы 7.
- **Далее**: автоматическое пополнение регрессионного корпуса по каждому свойству; проход
  минимизации (shrinking) для сокращения контрпримеров.

## Связанная документация {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Слушатель](./listener)
- [Обратное давление](./backpressure)
