---
sidebar_position: 9
locale: "ru"
title: "Система контекстов (DI)"
description: "Пошаговый рефакторинг функции с неявными глобальными переменными в чистый, тестируемый код на основе системы контекстов."
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/ru/docs/tutorials/context-system"
---

# Руководство: система контекстов {#tutorial-context-system}

Система контекстов Verum заменяет неявное глобальное состояние, локальные
переменные потоков (thread-local) и фреймворки внедрения зависимостей
**типизированным, явным и проверяемым на этапе компиляции** механизмом.

В этом руководстве мы возьмём функцию, написанную в стиле «неявных глобальных
переменных», и шаг за шагом переработаем её. В итоге вы получите чистую
функцию, все зависимости которой перечислены в её сигнатуре, и тесты, которым
не нужен никакой фреймворк для моков.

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
    let order = db.find_order(order_id).unwrap();
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Проблемы такого подхода:

- **`static mut`** — неявное состояние, скрытое от сигнатуры и враждебное к
  тестированию.
- **`unsafe`** для доступа к нему — компилятор не имеет представления о том,
  что происходит.
- **`.unwrap()`** — если глобальные переменные не инициализированы, функция
  упадёт с паникой во время выполнения.
- **Тестирование требует глобального сброса** — каждый тест рискует испортить
  состояние других тестов.

Исправим это.

## Шаг 1 — Определение типов предметной области и зависимостей {#step-1-define-the-domain-types-and-dependencies}

Начните с записей предметной области и ошибок, общих для всего приложения:

```verum
// src/lib.vr
@derive(Clone, Debug)
public type Item is {
    price:    Float,
    quantity: Int,
};

@derive(Clone, Debug)
public type Order is {
    id:    Int,
    items: List<Item>,
};

@derive(Debug)
public type DbError is ConnectionLost | WriteFailed(Text);

@derive(Debug)
public type Error is OrderNotFound(Int) | Database(DbError);
```

Теперь объявите `Logger` и `Database` как контекстные протоколы, чтобы приложение
могло подставлять конкретную реализацию для каждого из них (эквивалентная форма
`context type Logger is protocol { ... };` обладает точно такой же семантикой).
Отметим, что в `core.context.standard` поставляются универсальные контексты
`Logger` и `Database`; здесь мы определяем предметные контекстные протоколы,
рассчитанные на записи `Order`.

```verum
public context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

public context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Каждое объявление задаёт контракт методов для реализации и даёт вызывающему
коду имя, которое можно запросить через `using`. В точке `provide` компилятор
проверяет, что переданное значение реализует выбранный протокол.

## Шаг 2 — Объявление зависимостей в сигнатуре {#step-2-declare-the-dependencies-in-the-signature}

```verum
public fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Никаких глобальных переменных. Никакого `unsafe`. Никакого `.unwrap()`. Теперь
сигнатура функции полностью раскрывает всё, что ей нужно для работы.

## Шаг 3 — Реализация контекстов {#step-3-implement-the-contexts}

Метод `core.sync.mutex.Mutex.lock()` является синхронным и возвращает
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Доступ к внутреннему
`Mutex` осуществляется через `Shared.get()`.

```verum
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

public type ConsoleLogger is { prefix: Text };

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

public type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement MemoryDatabase {
    public fn seeded_with(orders: List<Order>) -> MemoryDatabase {
        let mut map: Map<Int, Order> = Map.new();
        for order in orders {
            map.insert(order.id, order);
        }
        MemoryDatabase { orders: Shared.new(Mutex.new(map)) }
    }
}

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        let guard = self.orders.get().lock().unwrap();
        match (*guard).get(&id) {
            Maybe.Some(order) => Maybe.Some(order.clone()),
            Maybe.None => Maybe.None,
        }
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        let mut guard = self.orders.get().lock().unwrap();
        (*guard).insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

Две конкретные реализации: одна пишет журнал в консоль, другая хранит заказы в
памяти. Точно так же легко реализовать `Logger` для файлового журнала,
обработчика syslog или «глухого» приёмника, отбрасывающего вывод.

## Шаг 4 — Предоставление зависимостей в точке входа {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = logger,
            Database = db {
        match order_total(42) {
            Result.Ok(total) => print(f"total: {total}"),
            Result.Err(e)    => print(f"error: {e:?}"),
        }
    }
}
```

Форма для нескольких контекстов `provide A = x, B = y { ... }` принимает
привязки через запятую и обязательный блок. Для одного контекста можно написать
`provide Logger = logger;` (действует до конца охватывающего блока),
`provide Logger = logger { ... }` или `provide Logger = logger in { ... }`.
Внутри этой области видимости любая функция с объявлением `using [Context]`
получает предоставленное значение.

## Шаг 5 — Тесты без фреймворка для моков {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Clone for TestLog {
    fn clone(&self) -> TestLog {
        TestLog { messages: self.messages.clone() }
    }
}

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        let mut guard = self.messages.get().lock().unwrap();
        (*guard).push(f"INFO: {msg}");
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

    let messages = (*log.messages.get().lock().unwrap()).clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains("computing total"));
}
```

Никаких `when(x).thenReturn(y)`. Никаких `@MockBean`. Никакой иерархии
наследования тестовых фикстур. Только обычные значения и `provide`.

## Шаг 6 — Дополнительно: отрицательные контексты для доказательства чистоты {#step-6-advanced-negative-contexts-for-purity-proofs}

Функции могут с помощью `!` **объявлять, какие из объявленных контекстов они
отказываются использовать**:

```verum
context IO {
    fn write(msg: Text);
}

fn sum(xs: &List<Int>) -> Int using [!IO] {
    let mut total = 0;
    let mut i = 0;
    while i < xs.len() {
        total = total + xs[i];
        i = i + 1;
    }
    total
}
```

Если `sum` вызовет любую функцию, в предложении `using` которой указан `IO`,
компилятор отклонит такой код. Каждое исключаемое имя должно ссылаться на
объявленный в области видимости контекст (необъявленное имя отклоняется с
ошибкой `error<E605>: undefined context`), поэтому опечатка не может незаметно
превратиться в ложную гарантию. Обратите внимание, что `IO` выше — это
контекст, объявленный самим приложением; выводимые компилятором вычислительные
свойства (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) отслеживаются отдельно
и никогда не указываются в `using`.

## Шаг 7 — Дополнительно: условные контексты {#step-7-advanced-conditional-contexts}

Подключаемые возможности через флаги времени компиляции:

```verum
type Data  is { key: Text };
type Value is { body: Text };

context protocol QueryStore {
    fn query(&self, x: &Data) -> Value;
}

context protocol Cache {
    fn get(&self, key: &Text) -> Maybe<Value>;
}

context protocol Metrics {
    fn increment(&self, name: &Text);
}

fn fast_path(x: &Data) -> Value
    using [QueryStore,
           Cache if cfg.cache,
           Metrics if cfg.metrics]
{
    if cfg.cache {
        if let Maybe.Some(v) = Cache.get(&x.key) { return v; }
    }
    let result = QueryStore.query(x);
    if cfg.metrics {
        Metrics.increment(&"db_hits");
    }
    result
}
```

При сборке без `--features cache` требование к `Cache` исчезает; при сборке с
`--features cache` вызывающая сторона обязана предоставить `Cache`.

## Шаг 8 — Выбор идентичностей контекстов {#step-8-choose-context-identities}

Допустим, заказ нужно записать в основную базу данных и в реплику за одну
операцию. Выделите для каждой роли собственное объявление контекста и
потребуйте оба в сигнатуре операции. Поставщик контекста сможет подключить
каждую роль к своей базе данных.

Чтобы выбрать локальное имя для зависимости, используйте псевдоним вида
`Database as db` (или `db: Database`). Два псевдонима одного и того же
объявления разделяют один и тот же слот времени выполнения.

## Чему вы научились {#what-you-learned}

- Как **вынести неявное состояние** в типизированные контексты.
- Как `using [...]` делает зависимости частью сигнатуры функции.
- Как `provide` внедряет конкретные реализации.
- Почему система контекстов делает **тестирование простым** — достаточно
  предоставить другие значения.
- Как отрицательные контексты (`!IO`) исключают указанные контексты на этапе
  компиляции.
- Как условные контексты (`X if cfg.flag`) реализуют внедрение зависимостей по
  флагам возможностей.
- Когда независимым зависимостям требуются отдельные объявления контекстов.

## Куда двигаться дальше {#where-to-go-next}

- **[language/context-system](/ru/docs/language/context-system)** —
  нормативный справочник.
- **[language/capability-types](/ru/docs/language/capability-types)** —
  ослабление полномочий на уровне типов вида `Database with [Read]`.
- **[`stdlib/context`](/ru/docs/stdlib/context)** — типы `Provider`,
  `Scope` и `ContextError`.
- **[tutorials/async-pipeline](/ru/docs/tutorials/async-pipeline)** —
  распространение контекстов через асинхронные границы.
- **[tutorials/http-service](/ru/docs/tutorials/http-service)** — реальный
  сервис, построенный вокруг контекстов.
