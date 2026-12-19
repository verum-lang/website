---
sidebar_position: 9
title: Система контекстов (DI)
description: Пошаговый рефакторинг функции с глобальным состоянием в чистый, тестируемый код на основе контекстов.
locale: "ru"
canonicalId: "tutorials/context-system"
canonicalSha256: "66f9366e1378a5fc"
slug: "/ru/docs/tutorials/context-system"
---

# Руководство: Система контекстов {#tutorial-context-system}

Система контекстов Verum заменяет привычную мешанину из глобального состояния, локальных переменных потоков и фреймворков внедрения зависимостей (DI) на **типизированный, явный и проверяемый на этапе компиляции** механизм.

В этом руководстве мы возьмём функцию, написанную в стиле «неявных глобальных переменных», и шаг за шагом проведём её рефакторинг. В итоге вы получите чистую функцию, все зависимости которой видны прямо в сигнатуре, и тесты, которым не нужен никакой фреймворк мокирования.

**Время: 30 минут.**

**Предварительные требования:** [Hello, World](/ru/docs/getting-started/hello-world).

## Исходная точка — знакомый беспорядок {#the-starting-point-a-familiar-mess}

```verum
// ПЛОХОЙ КОД — только для иллюстрации

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // неявные глобальные переменные:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order  = db.find_order(order_id).unwrap();
    let total  = order.items.iter().map(|i| i.price * i.quantity).sum();
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Проблемы такого кода:

- **`static mut`** — неявное состояние, скрытое от сигнатуры и крайне неудобное для тестирования.
- **`unsafe`** для доступа к нему — компилятор понятия не имеет, что там происходит.
- **`.unwrap()`** — если глобальные переменные не инициализированы, функция упадёт с паникой во время выполнения.
- **Тестирование требует глобального сброса** — каждый тест может затереть общее состояние.

Исправим это.

## Шаг 1 — Выделите зависимости {#step-1-identify-the-dependencies}

Объявите `Logger` и `Database` как контекстные протоколы, чтобы приложение могло передавать конкретную реализацию каждого из них.

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Каждое объявление задаёт контракт методов для реализации и даёт вызывающим сторонам имя, которое можно запросить через `using`. В точке `provide` компилятор проверяет, что переданное значение реализует выбранный протокол.

## Шаг 2 — Укажите зависимости в сигнатуре {#step-2-declare-the-dependencies-in-the-signature}

```verum
fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order  = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let total  = order.items.iter()
        .map(|i| i.price * i.quantity)
        .sum();
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Никаких глобальных переменных. Никакого `unsafe`. Никаких `.unwrap()`. Сигнатура функции теперь говорит всю правду о том, что ей нужно для работы.

## Шаг 3 — Реализуйте контексты {#step-3-implement-the-contexts}

```verum
type ConsoleLogger is { prefix: Text };

implement Logger for ConsoleLogger {
    fn info(&self, msg: Text) {
        print(f"[{self.prefix} INFO] {msg}");
    }
    fn warn(&self, msg: Text) {
        print(f"[{self.prefix} WARN] {msg}");
    }
    fn error(&self, msg: Text) {
        print(f"[{self.prefix} ERR] {msg}");
    }
}

type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        self.orders.lock().await.get(&id).cloned()
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        self.orders.lock().await.insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

Две конкретные реализации: одна пишет логи в консоль, другая хранит заказы в памяти. С тем же успехом мы могли бы реализовать `Logger` для записи в файл, обработчика syslog или `/dev/null`.

## Шаг 4 — Предоставьте реализации в точке входа {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase {
        orders: Shared.new(Mutex.new(Map.new())),
    };

    provide Logger = logger,
            Database = db {
        seed_test_data();
        match order_total(42) {
            Result.Ok(total)  => print(f"total: {total}"),
            Result.Err(e)     => print(f"error: {e}"),
        }
    }
}
```

Конструкция `provide Context = value in { ... }` внедряет контекст в область видимости блока. Внутри него любая функция, объявившая `using [Context]`, получает предоставленное значение.

## Шаг 5 — Тесты без фреймворка мокирования {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        self.messages.lock().await.push(f"INFO: {msg}");
    }
    fn warn(&self, msg: Text) { }
    fn error(&self, msg: Text) { }
}

@test
fn test_order_total() {
    let log = TestLog { messages: Shared.new(Mutex.new(List.new())) };
    let db  = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = log.clone(),
            Database = db {
        let total = order_total(42).unwrap();
        assert_eq(total, 35.0);
    }

    let messages = log.messages.lock().await.clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains(&Text.from("computing total")));
}
```

Никаких `when(x).thenReturn(y)`. Никаких `@MockBean`. Никакого ада с наследованием тестовых фикстур. Только обычные значения и `provide`.

## Шаг 6 — Дополнительно: негативные контексты для доказательства чистоты {#step-6-advanced-negative-contexts-for-purity-proofs}

Чистые функции могут **явно объявить, от чего они отказываются**:

```verum
using Pure = [!IO, !State<_>, !Random];

fn sum(xs: &List<Int>) -> Int using Pure {
    xs.iter().sum()
}
```

Вызывающий код, который предоставляет `IO` функции `sum`, будет отклонён на этапе компиляции. Так в Verum выражается «чистый код» без создания второй системы типов — чистота означает просто «отсутствие IO, State и Random».

## Шаг 7 — Дополнительно: условные контексты {#step-7-advanced-conditional-contexts}

Опциональные возможности через флаги времени компиляции:

```verum
fn fast_path(x: &Data)
    using [Database,
           Cache if cfg.enable_cache,
           Metrics if cfg.metrics]
{
    if cfg.enable_cache {
        if let Maybe.Some(v) = Cache.get(x.key) { return v; }
    }
    let result = Database.query(x);
    if cfg.metrics {
        Metrics.increment("db_hits");
    }
    result
}
```

Если собрать проект без `--features cache`, требование `Cache` исчезает; если собрать с ним — вызывающий код обязан предоставить `Cache`.

## Шаг 8 — Выбор идентичности контекстов {#step-8-choose-context-identities}

Предположим, заказ нужно записать одновременно в основную базу данных и в реплику в рамках одной операции. Задайте для каждой роли собственное объявление контекста и укажите оба в сигнатуре операции. Тогда сторона `provide` сможет подключить к каждой роли свою базу данных.

Используйте псевдоним вроде `Database as db`, чтобы задать локальное имя зависимости. Два псевдонима одного и того же объявления разделяют один и тот же слот времени выполнения.

## Что вы узнали {#what-you-learned}

- Как **выносить неявное состояние** в типизированные контексты.
- Как `using [...]` делает зависимости частью сигнатуры.
- Как `provide` внедряет конкретные реализации.
- Как система контекстов делает **тестирование тривиальным** — достаточно подставить другие значения.
- Как негативные контексты (`!IO`) выражают чистоту функций.
- Как условные контексты (`X if cfg.flag`) реализуют DI на основе фича-флагов.
- В каких случаях независимым зависимостям нужны отдельные объявления контекстов.

## Куда двигаться дальше {#where-to-go-next}

- **[language/context-system](/ru/docs/language/context-system)** — нормативный справочник.
- **[language/capability-types](/ru/docs/language/capability-types)** — ограничение возможностей на уровне типов через `Database with [Read]`.
- **[`stdlib/context`](/ru/docs/stdlib/context)** — типы `Provider`, `Scope` и `ContextError`.
- **[tutorials/async-pipeline](/ru/docs/tutorials/async-pipeline)** — проброс контекстов через асинхронные границы.
- **[tutorials/http-service](/ru/docs/tutorials/http-service)** — реальный сервис, построенный вокруг системы контекстов.
