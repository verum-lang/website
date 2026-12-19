---
sidebar_position: 12
title: "Детерміноване симуляційне тестування"
description: "Інженерія якості класу TigerBeetle. Годинник із початковим значенням, ГВЧ, симульована мережа з ін'єкцією хаосу, побітово точне відтворення з одного початкового значення. Виявляє логічні помилки, яких не знаходять модульні тести."
locale: "uk"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "d36f386a5196275c"
slug: "/uk/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Детерміноване симуляційне тестування (DST) — недооцінений механізм забезпечення
якості, що стоїть за 1000-ядерним VOPR у TigerBeetle, який моделює 2
тисячоліття на день, майже нульовою кількістю пропущених до користувачів помилок у FoundationDB
та комерційним детермінованим гіпервізором Antithesis.

Для верифікованого за самою конструкцією фреймворку на кшталт Weft SMT виявляє
помилки реалізації, а DST виявляє логічні помилки у специфікації.

Джерело: `core/net/weft/dst.vr`.

## Навіщо DST? {#why-dst}

Модульні тести доводять, що реалізація відповідає специфікації у випадках,
які автор тесту здогадався написати. Вони пропускають:

- Стани гонитви в дереві супервізорів (OneForAll перезапускає
  дочірні задачі в «неправильному» порядку за одночасного збою).
- Витік задач, коли пільговий період скасування спливає під хаотичною
  затримкою.
- OOM на шляху зворотного тиску, коли висхідний вузол дуже повільний, а
  інтенсивність надходження запитів дуже висока.
- Неузгодженість повторного використання пулу з'єднань за одночасного тайм-ауту
  та закриття.

DST замінює три джерела недетермінованості альтернативами з початковим значенням (seed):

1. **Час** — `TestClock` повертає час симуляції, а не реальний годинник.
2. **Випадковість** — `SeededRng` живить кожного споживача випадкових чисел (джиттер
   балансувальника, затримку повтору, вибір підпротоколу, рішення HPACK).
3. **Мережа** — `SimNetwork` підміняє `TcpStream` симульованим
   каналом із регуляторами ін'єкції затримок, втрат, перестановки та розділення мережі.

Плюс `TaskSchedule`, що примусово задає порядок кожної події `poll` / `yield`
відповідно до згенерованого чергування — два однакові значення seed відтворюють
ту саму трасу виконання побітово точно.

## `TestClock` — час із початковим значенням {#testclock-seeded-time}

```verum
public type TestClock is { /* непрозорий */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Усередині DST-тесту кожен виклик `Instant.now()` повертає час
симуляції. `TestClock.advance` просуває симуляцію вперед, спрацьовуючи всі
таймери, крайній термін яких потрапляє у вікно просування.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — детермінована випадковість {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* непрозорий */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Гарантія відтворюваності: однакове значення seed дає той самий потік байтів
між запусками, збірками та платформами. Симулятор використовує єдиний
екземпляр ГВЧ і протягує його через кожного споживача, тож порядок
споживання випадкових чисел є частиною детермінованого розкладу.

## `NetworkEvent` — примітиви хаосу {#networkevent-chaos-primitives}

```verum
// Подія — це те, що відбувається з ОДНІЄЮ операцією, а не правило з
// прикріпленою ймовірністю — ймовірності живуть у SimNetworkConfig, і
// потік уже розіграв їх.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // відкинути це надсилання або отримання
    | Reorder                         // поміняти місцями з наступною очікуваною операцією
    | LatencySpike(Duration)          // одноразова тривала затримка
    | PeerPartition { until_ms: Int } // повністю ізолювати від вузла
    | PeerReset;                      // примусовий RST від вузла
```

`PacketLoss` і `Reorder` не несуть додаткових даних: на момент створення події
жереб для цієї операції вже кинуто. `PeerPartition` ізолює
вузол до певного терміну замість розбиття іменованої множини кінцевих точок —
симулятор моделює одне з'єднання, тому списків `side_a` / `side_b` немає.

Мережеві події подаються до симулятора потоком. Симулятор
застосовує їх до доступних байтів по черзі, детерміновано.

```verum
// Цілі числа в проміле, а не частки Float: детермінований симулятор, що
// приймає seed, не повинен порівнювати числа з рухомою комою для рішення про втрату.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // спокійна: 100 мкс, без втрат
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

public type NetworkEventStream is { /* непрозорий */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Планувальники {#schedulers}

`TaskSchedule` визначає, яка задача отримає наступний слот `poll`:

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

Тест може вибрати розклад (round-robin для справедливості, random для
хаосу) разом із seed, щоб керувати всім чергуванням виконання.

## `WeftSimulator` — точка входу {#weftsimulator-the-entry-point}

```verum
// Поля `scheduler` немає — детермінованість забезпечується сіяним годинником і
// ГВЧ, і передавати TaskSchedule не потрібно.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // спокійна мережа
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // хаотична мережа
}

public type WeftSimulator is { /* непрозорий */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // запустити застосунок користувача в симуляторі
    public fn advance(&self, by: Duration);              // просунути симуляцію на крок
    public fn check<F>(&self, predicate: F);             // зафіксувати властивість для перевірки
    public fn invariants_ok(&self) -> Bool;              // усі перевірки виконувались весь час
    public fn assert_invariant<F>(&self, predicate: F);  // одноразове твердження
}
```

## Патерн тестування властивостей {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` має рівно три поля — clock, rng, network — і
    // одне значення seed керує всіма трьома, завдяки чому запуск можна відтворити:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...або `SimConfig.chaos_from_seed(seed)` для пресету втрат + затримок +
    // перестановок + розділення. Щоб налаштувати вручну:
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
    // Немає ані `run`, ані `assert_invariant`. Керує ВИКЛИКАЧ:
    // `advance(by: Duration)` просуває сіяний годинник і збільшує лічильник
    // тактів, а `check` фіксує порушення без аварійного зупинення.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` приймає НУЛЬАРНЕ
    // замикання — симулятор у нього не передається, тож предикат замикає
    // потрібний стан із контексту.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` лише ФІКСУЄ; запитайте результат наприкінці й повідомте кількість тактів,
    // щоб невдалий seed можна було відтворити до конкретного кроку.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

Конфігурація симулятора використовує такі типи та методи:

* поле `network` приймає **`SimNetworkConfig`**, а не `SimNetwork`.
  `SimNetwork` — це інший тип в іншій підсистемі
  (`core/net/quic/transport/abstraction.vr`, симулятор дейтаграм QUIC)
  і не має `with_events`. Параметром DST у Weft є
  `SimNetworkConfig` із пресетами `default()` / `chaos()` та
  побудовниками для окремих вимірів;
* `SimConfig` **не має поля `scheduler`**. Політика планування — це
  окремий об'єкт (`RoundRobinSchedule.new()` або
  `RandomSchedule.new(rng)`), і згенерований `TaskSchedule` передається
  в запуск, а не в конфігурацію.

Кожна ітерація:

1. Генерує свіже значення seed.
2. Генерує список подій і розклад із цього seed.
3. Запускає серверний застосунок користувача всередині симулятора.
4. Доводить симуляцію до завершення (спорожнілі черги, відсутні очікувані
   таймери, усі породжені задачі завершено).
5. Оцінює інваріант. У разі збою виводить seed для відтворення.

## Каталог властивостей {#property-catalogue}

Модуль DST заздалегідь реєструє нормативні властивості фреймворку
за символічними іменами, щоб ферма CI могла агрегувати частоту збоїв:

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

Новий інваріант додається до каталогу внесенням його сюди — це і є
крок «реєстрації».

## Відтворення за seed {#replay-from-seed}

Коли властивість порушується, симулятор виводить:

- значення seed,
- трасу розкладу,
- потік мережевих подій,
- фінальний знімок стану.

Повторний запуск із тим самим seed відтворює збій
побітово точно. Симулятор містить прохід звуження (shrinking), який
детерміновано мінімізує список подій, зберігаючи
порушення властивості.

## Цільові масштаби CI {#ci-scale-targets}

Запланований ритм:

| Конвеєр | Ітерації | Стінний час | Періодичність |
|---|---|---|---|
| На PR | 1 000 унікальних seed на властивість | ~10 хвилин | Кожен PR |
| Нічний | 1 000 000 seed на властивість | ~6 годин на 64-ядерній фермі | Щоночі |
| Безперервний | необмежено, розподілено по 1000-ядерній фермі | 24/7 у фоні | Постійно |

Контрприклади фіксуються в регресійному корпусі, щоб майбутні збірки
спершу повторно запускали схильні до збоїв значення seed.

## Відмінності від хаос-інженерії {#differences-from-chaos-engineering}

| Аспект | Реальний хаос (напр., Jepsen) | DST |
|---|---|---|
| Швидкість | Реальний стінний час | У 1000 разів швидше (без вводу-виводу) |
| Детермінованість | Недетерміновано, важко відтворити | Побітово точне відтворення |
| Вартість ресурсів | Кластер вузлів | Один процес |
| Масштаб | Рівень розподіленої системи | Коректність одного процесу |
| Найкраще для | Експлуатаційної поведінки, реальної затримки | Логічних інваріантів, станів гонитви |

Обидва підходи цінні. DST іде попереду — він виловлює те, що пропускають модульні тести,
перш ніж на це буде витрачено реальний хаос-прогін.

## Статус {#status}

- **Реалізація**: примітиви симулятора завершено (`TestClock`,
  `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`).
- **Відповідність**: тест `dst_basic` проходить.
- **Фаза**: 6 закрито для примітивів; 1000-ядерна ферма CI є
  ціллю розгортання Фази 7.
- **Далі**: автоматичне курування регресійного корпусу за властивостями; прохід
  звуження для мінімізації контрприкладів.

## Пов'язана документація {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Слухач](./listener)
- [Зворотний тиск](./backpressure)
