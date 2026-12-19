---
sidebar_position: 9
title: Система контекстів (DI)
description: Перетворіть брудну функцію з нагромадженням глобальних змінних на чистий, тестований код на основі контекстів.
locale: "uk"
canonicalId: "tutorials/context-system"
canonicalSha256: "66f9366e1378a5fc"
slug: "/uk/docs/tutorials/context-system"
---

# Посібник: система контекстів {#tutorial-context-system}

Система контекстів Verum замінює звичну мішанину з глобального стану,
локальних змінних потоку та фреймворків впровадження залежностей на **типізований,
явний механізм, що перевіряється під час компіляції**.

Цей посібник бере функцію, написану в стилі «неявних глобальних змінних»,
і крок за кроком проводить її рефакторинг. Наприкінці ви отримаєте чисту
функцію, усі залежності якої вказані в сигнатурі — і тести, які не
потребують жодного фреймворку моків.

**Час: 30 хвилин.**

**Передумови:** [Привіт, світе](/uk/docs/getting-started/hello-world).

## Відправна точка — знайомий безлад {#the-starting-point-a-familiar-mess}

```verum
// ПОГАНИЙ КОД — лише для ілюстрації

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // неявні глобальні змінні:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order  = db.find_order(order_id).unwrap();
    let total  = order.items.iter().map(|i| i.price * i.quantity).sum();
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Проблеми:

- **`static mut`** — неявний стан, прихований від сигнатури, ворожий до
  тестування.
- **`unsafe`** для доступу до нього — компілятор не має уявлення, що відбувається.
- **`.unwrap()`** — якщо глобальні змінні не ініціалізовано, функція
  падає під час виконання.
- **Тестування вимагає глобального скидання стану** — кожен тест може зіпсувати стан.

Виправмо це.

## Крок 1 — Визначте залежності {#step-1-identify-the-dependencies}

Оголосіть `Logger` і `Database` як контекстні протоколи, щоб застосунок міг надати конкретну реалізацію для кожного з них.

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

Кожне оголошення задає контракт методів для реалізації та дає
викликачам ім'я для запиту через `using`. У місці `provide` компілятор
перевіряє, чи передане значення реалізує вибраний протокол.

## Крок 2 — Оголосіть залежності в сигнатурі {#step-2-declare-the-dependencies-in-the-signature}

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

Жодних глобальних змінних. Жодного `unsafe`. Жодного `.unwrap()`. Сигнатура
функції тепер розкриває всю правду про те, що їй потрібно.

## Крок 3 — Реалізуйте контексти {#step-3-implement-the-contexts}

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

Дві конкретні реалізації — одна записує журнали в консоль, інша
зберігає замовлення в пам'яті. Так само легко ми могли б реалізувати
`Logger` для файлового журналу, обробника syslog або `/dev/null`.

## Крок 4 — Надайте контексти у точці входу {#step-4-provide-at-the-entry-point}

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

`provide Context = value in { ... }` впроваджує контекст в область видимості
блоку. Усередині будь-яка функція, що оголошує `using [Context]`,
знаходить надане значення.

## Крок 5 — Тести без фреймворку моків {#step-5-tests-no-mocking-framework}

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

Жодного `when(x).thenReturn(y)`. Жодного `@MockBean`. Жодного пекла
спадкування тестових фікстур. Лише звичайні значення та `provide`.

## Крок 6 — Просунутий рівень: негативні контексти для доведень чистоти {#step-6-advanced-negative-contexts-for-purity-proofs}

Чисті функції можуть **оголошувати, від чого вони відмовляються**:

```verum
using Pure = [!IO, !State<_>, !Random];

fn sum(xs: &List<Int>) -> Int using Pure {
    xs.iter().sum()
}
```

Викликач, який надає `IO` функції `sum`, буде відхилений під час компіляції.
Так Verum кодує «чистий код», не перетворюючи чистоту на другу
систему типів — чистий означає просто «без IO, State, Random».

## Крок 7 — Просунутий рівень: умовні контексти {#step-7-advanced-conditional-contexts}

Увімкнення можливостей через прапорці часу компіляції:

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

Зберіть без `--features cache`, і вимога `Cache` зникне;
зберіть із ним — і викликачі будуть зобов'язані надати `Cache`.

## Крок 8 — Обирайте ідентичності контекстів {#step-8-choose-context-identities}

Припустімо, замовлення потрібно записати до основної бази даних та репліки за одну
операцію. Дайте кожній ролі власне оголошення контексту й вимагайте обидва у
сигнатурі операції. Постачальник зможе під'єднати кожну роль до окремої бази даних.

Використовуйте псевдонім на кшталт `Database as db`, щоб обрати локальне ім'я для
залежності. Два псевдоніми одного й того самого оголошення поділяють один слот часу виконання.

## Чого ви навчилися {#what-you-learned}

- Як **виносити неявний стан** у типізовані контексти.
- Як `using [...]` робить залежності частиною сигнатури.
- Як `provide` впроваджує конкретні реалізації.
- Як система контекстів робить **тести тривіальними** — достатньо надати
  інші значення.
- Як негативні контексти (`!IO`) кодують чистоту.
- Як умовні контексти (`X if cfg.flag`) забезпечують DI через прапорці можливостей.
- Коли незалежні залежності потребують окремих оголошень контексту.

## Куди рухатися далі {#where-to-go-next}

- **[language/context-system](/uk/docs/language/context-system)** —
  нормативний довідник.
- **[language/capability-types](/uk/docs/language/capability-types)** —
  обмеження повноважень на рівні типів `Database with [Read]`.
- **[`stdlib/context`](/uk/docs/stdlib/context)** — типи `Provider`,
  `Scope` та `ContextError`.
- **[tutorials/async-pipeline](/uk/docs/tutorials/async-pipeline)** —
  поширення контекстів крізь асинхронні межі.
- **[tutorials/http-service](/uk/docs/tutorials/http-service)** — реальний
  сервіс, побудований за підходом «спершу контексти».
