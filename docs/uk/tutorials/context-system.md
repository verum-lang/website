---
locale: "uk"
sidebar_position: 9
title: "Система контекстів (DI)"
description: "Покроковий рефакторинг функції з хаотичним глобальним станом у чистий, тестований код на основі контекстів."
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/uk/docs/tutorials/context-system"
---

# Посібник: Система контекстів {#tutorial-context-system}

Система контекстів Verum замінює неявний глобальний стан, потоково-локальні
змінні (thread-locals) та фреймворки впровадження залежностей на **типізований,
явний механізм із перевіркою на етапі компіляції**.

У цьому посібнику ми візьмемо функцію, написану в стилі «неявних глобалів», і
крок за кроком проведемо її рефакторинг. Наприкінці ви отримаєте чисту функцію,
усі залежності якої зафіксовані в сигнатурі, а також тести, яким не потрібен
жоден фреймворк мокування.

**Час: 30 хвилин.**

**Передумови:** [Hello, World](/uk/docs/getting-started/hello-world).

## Початкова точка — знайомий безлад {#the-starting-point-a-familiar-mess}

```verum
// ПОГАНИЙ КОД — лише для ілюстрації

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // неявні глобальні змінні:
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

Проблеми:

- **`static mut`** — неявний стан, прихований від сигнатури, недружній до
  тестування.
- **`unsafe`** для доступу до нього — компілятор не має уявлення про те, що
  відбувається.
- **`.unwrap()`** — якщо глобальні змінні не ініціалізовано, функція панікує
  під час виконання.
- **Тестування потребує глобального скидання** — кожен тест ризикує зіпсувати
  спільний стан.

Виправмо це.

## Крок 1 — Визначте доменні типи та залежності {#step-1-define-the-domain-types-and-dependencies}

Почніть із доменних записів і помилок, спільних для всього застосунку:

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

Тепер оголосіть `Logger` і `Database` як контекстні протоколи, щоб застосунок
міг підставити конкретну реалізацію для кожного з них (еквівалентна форма
`context type Logger is protocol { ... };` має тотожну семантику). Зауважте, що
`core.context.standard` постачає універсальні контексти `Logger` і `Database`;
тут ми визначаємо доменно-орієнтовані контекстні протоколи спеціально для
записів `Order`.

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

Кожне оголошення задає контракт методів для реалізації та ім'я, яке викликачі
запитують за допомогою `using`. У точці `provide` компілятор перевіряє, що
передане значення реалізує обраний протокол.

## Крок 2 — Оголосіть залежності в сигнатурі {#step-2-declare-the-dependencies-in-the-signature}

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

Жодних глобальних змінних. Жодного `unsafe`. Жодного `.unwrap()`. Тепер
сигнатура функції повідомляє повну правду про те, що саме їй потрібно.

## Крок 3 — Реалізуйте контексти {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` є синхронним і повертає
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Доступ до внутрішнього
`Mutex` отримується через `Shared.get()`.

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

Дві конкретні реалізації — одна пише журнал у консоль, інша зберігає замовлення
в пам'яті. Так само легко можна реалізувати `Logger` для файлового журналу,
обробника syslog або приймача, який відкидає вивід.

## Крок 4 — Надайте контексти в точці входу {#step-4-provide-at-the-entry-point}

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

Мультиконтекстна форма `provide A = x, B = y { ... }` приймає зв'язування через
кому та обов'язковий блок. Для одного контексту можна писати
`provide Logger = logger;` (діє до кінця охопного блоку),
`provide Logger = logger { ... }` або `provide Logger = logger in { ... }`.
Усередині області видимості будь-яка функція, що оголошує `using [Context]`,
отримує надане значення.

## Крок 5 — Тести без фреймворку мокування {#step-5-tests-no-mocking-framework}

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

Жодного `when(x).thenReturn(y)`. Жодного `@MockBean`. Жодних ієрархій
успадкування тестових фікстур. Лише звичайні значення і `provide`.

## Крок 6 — Поглиблено: негативні контексти для доведення чистоти {#step-6-advanced-negative-contexts-for-purity-proofs}

Функції можуть **оголошувати, від яких оголошених контекстів вони відмовляються**,
використовуючи `!`:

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

Якщо `sum` викличе будь-яку функцію, чия клаузула `using` містить `IO`,
компілятор відхилить такий код. Кожне виключене ім'я має посилатися на
оголошений контекст в області видимості (неоголошене ім'я відхиляється з
помилкою `error<E605>: undefined context`), тож одруківка не зможе тихо
виглядати як гарантія. Зауважте, що `IO` вище — це контекст, оголошений
застосунком; обчислювальні властивості, які виводить компілятор (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`), відстежуються окремо й ніколи не фігурують у
`using`.

## Крок 7 — Поглиблено: умовні контексти {#step-7-advanced-conditional-contexts}

Увімкнення функціональності за допомогою прапорців компіляції:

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

Зберіть без `--features cache` — і вимога `Cache` зникне; зберіть із
`--features cache` — і викликачі будуть зобов'язані надати `Cache`.

## Крок 8 — Оберіть ідентичності контекстів {#step-8-choose-context-identities}

Припустімо, замовлення потрібно записати в основну базу даних і в репліку за
одну операцію. Задайте для кожної ролі окреме оголошення контексту й вимагайте
обидва в сигнатурі операції. Провайдер зможе підключити кожну роль до окремої
бази даних.

Використовуйте псевдонім на кшталт `Database as db` (або `db: Database`), щоб
обрати локальне ім'я для залежності. Два псевдоніми одного оголошення поділяють
один слот часу виконання.

## Чого ви навчилися {#what-you-learned}

- Як **виносити неявний стан** у типізовані контексти.
- Як `using [...]` робить залежності частиною сигнатури.
- Як `provide` підставляє конкретні реалізації.
- Як система контекстів робить **тести простими** — достатньо надати інші
  значення.
- Як негативні контексти (`!IO`) виключають конкретні контексти на етапі
  компіляції.
- Як умовні контексти (`X if cfg.flag`) забезпечують впровадження залежностей
  за прапорцями функціональності.
- Коли незалежні залежності потребують окремих оголошень контекстів.

## Куди рухатися далі {#where-to-go-next}

- **[language/context-system](/uk/docs/language/context-system)** — нормативний
  довідник.
- **[language/capability-types](/uk/docs/language/capability-types)** —
  звуження повноважень на рівні типів `Database with [Read]`.
- **[`stdlib/context`](/uk/docs/stdlib/context)** — типи `Provider`, `Scope`
  та `ContextError`.
- **[tutorials/async-pipeline](/uk/docs/tutorials/async-pipeline)** —
  поширення контекстів через асинхронні межі.
- **[tutorials/http-service](/uk/docs/tutorials/http-service)** — реальний
  сервіс, побудований на основі контекстів.
