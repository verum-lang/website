---
sidebar_position: 9
title: Context System (DI)
description: Refactor a dirty globals-soup function into clean, testable, context-driven code.
---

# Tutorial: Context System

Verum's context system replaces ambient global state, thread-locals, and
dependency-injection frameworks with a **typed, explicit, compile-time-checked**
mechanism.

This tutorial takes a function written in the "implicit globals"
style and refactors it step by step. By the end you'll have a clean
function whose dependencies are all in the signature — and tests
that don't need any mocking framework.

**Time: 30 minutes.**

**Prerequisites:** [Hello, World](/docs/getting-started/hello-world).

## The starting point — a familiar mess

```verum
// BAD CODE — illustrative only

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // implicit globals:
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

Problems:

- **`static mut`** — implicit state, hidden from the signature, hostile
  to testing.
- **`unsafe`** to access it — the compiler has no idea what's happening.
- **`.unwrap()`** — if the globals aren't initialised, the function
  panics at runtime.
- **Testing requires a global reset** — every test might clobber state.

Let's fix it.

## Step 1 — Define the domain types and dependencies

Start with the domain records and errors shared across the application:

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

Now declare `Logger` and `Database` as context protocols so the application can
supply a concrete implementation of each (the equivalent form
`context type Logger is protocol { ... };` has identical semantics). Note that
`core.context.standard` ships general-purpose `Logger` and `Database` contexts;
here we define domain-specific context protocols tailored to `Order` records.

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

Each declaration gives an implementation its method contract and gives
callers a name to request with `using`. At `provide`, the compiler
checks that the supplied value implements the selected protocol.

## Step 2 — Declare the dependencies in the signature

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

No globals. No `unsafe`. No `.unwrap()`. The function signature
now tells the whole truth about what the function needs.

## Step 3 — Implement the contexts

`core.sync.mutex.Mutex.lock()` is synchronous and returns a
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Access the inner `Mutex`
through `Shared.get()`.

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

Two concrete implementations — one that logs to the console, one
that stores orders in memory. You can just as easily implement
`Logger` for a file logger, a syslog handler, or a sink that discards output.

## Step 4 — Provide at the entry point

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

Multi-context `provide A = x, B = y { ... }` takes comma-separated bindings and
a mandatory block. For a single context you can write `provide Logger = logger;`
(active until the end of the enclosing block), `provide Logger = logger { ... }`,
or `provide Logger = logger in { ... }`. Inside the scope, any function that
declares `using [Context]` resolves the provided value.

## Step 5 — Tests, no mocking framework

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

No `when(x).thenReturn(y)`. No `@MockBean`. No test fixture
inheritance hierarchy. Just ordinary values and `provide`.

## Step 6 — Advanced: negative contexts for purity proofs

Functions can **declare which declared contexts they refuse** to use with `!`:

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

If `sum` calls any function whose `using` clause includes `IO`, the compiler
rejects it. Every excluded name must refer to a declared context in scope
(an undeclared name is rejected with `error<E605>: undefined context`), so a
typo cannot silently look like a guarantee. Note that `IO` above is an
application-declared context — compiler-inferred computational properties
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) are tracked separately and never
appear in `using`.

## Step 7 — Advanced: conditional contexts

Opt-in features via compile-time flags:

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

Build without `--features cache` and the `Cache` requirement
disappears; build with `--features cache`, and callers must provide a `Cache`.

## Step 8 — Choose context identities

Suppose an order must be written to a primary database and a replica in one
operation. Give each role its own context declaration and require both in
the operation's signature. The provider can connect each role to a
different database.

Use an alias such as `Database as db` (or `db: Database`) to choose the local
name for a dependency. Two aliases of the same declaration share one runtime
slot.

## What you learned

- How to **extract implicit state** into typed contexts.
- How `using [...]` makes dependencies part of the signature.
- How `provide` injects concrete implementations.
- How the context system makes **tests straightforward** — just provide
  different values.
- How negative contexts (`!IO`) exclude specific contexts at compile time.
- How conditional contexts (`X if cfg.flag`) give feature-flag DI.
- When independent dependencies need separate context declarations.

## Where to go next

- **[language/context-system](/docs/language/context-system)** — the
  normative reference.
- **[language/capability-types](/docs/language/capability-types)** —
  `Database with [Read]` type-level capability attenuation.
- **[`stdlib/context`](/docs/stdlib/context)** — the `Provider`,
  `Scope`, and `ContextError` types.
- **[tutorials/async-pipeline](/docs/tutorials/async-pipeline)** —
  context propagation across async boundaries.
- **[tutorials/http-service](/docs/tutorials/http-service)** — a real
  service built context-first.
