---
sidebar_position: 9
title: "上下文系统（依赖注入）"
description: "将充斥隐式全局状态的杂乱函数逐步重构为清晰、可测试、由上下文驱动的代码。"
locale: "zh"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/zh/docs/tutorials/context-system"
---

# 教程：上下文系统 {#tutorial-context-system}

Verum 的上下文系统用一套**有类型、显式声明、编译期检查**的机制，取代了隐式全局状态、线程局部存储以及传统的依赖注入框架。

本教程将从一个采用“隐式全局变量”风格编写的函数出发，一步步完成重构。学完后，你将得到一个所有依赖都清晰写在签名中的干净函数——并且无需任何 Mock 框架即可轻松测试。

**预计用时：30 分钟。**

**前置要求：**[Hello, World](/zh/docs/getting-started/hello-world)。

## 起点 — 熟悉的混乱局面 {#the-starting-point-a-familiar-mess}

```verum
// BAD CODE — 仅作示例说明

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // 隐式全局变量：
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

这段代码存在诸多问题：

- **`static mut`** — 隐式状态，隐藏在函数签名之外，极难测试。
- **需要 `unsafe` 访问** — 编译器无从得知背后发生了什么。
- **`.unwrap()`** — 若全局变量尚未初始化，函数将在运行时直接 panic。
- **测试必须重置全局状态** — 任意测试都可能污染其他测试的状态。

下面我们来逐一解决这些问题。

## 第 1 步 — 定义领域类型与依赖 {#step-1-define-the-domain-types-and-dependencies}

首先定义在整个应用中共享的领域记录与错误类型：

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

现在将 `Logger` 和 `Database` 声明为上下文协议，以便应用程序为它们分别提供具体实现（等价写法 `context type Logger is protocol { ... };` 具有完全相同的语义）。注意，`core.context.standard` 已经内置了通用的 `Logger` 与 `Database` 上下文；这里我们为 `Order` 记录定义领域专用的上下文协议。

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

每条声明既为实现方规定了方法契约，也为调用方提供了可用于 `using` 子句的名称。在 `provide` 处，编译器会校验所提供的值是否实现了对应的协议。

## 第 2 步 — 在函数签名中声明依赖 {#step-2-declare-the-dependencies-in-the-signature}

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

没有全局变量，没有 `unsafe`，没有 `.unwrap()`。现在，函数签名本身就完整呈现了它的全部依赖。

## 第 3 步 — 实现上下文 {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` 是同步方法，返回 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`。通过 `Shared.get()` 访问内层的 `Mutex`。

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

这里有两个具体实现——一个向控制台输出日志，另一个在内存中存储订单。你也可以同样轻松地为文件日志记录器、syslog 处理器或直接丢弃输出的空日志器实现 `Logger`。

## 第 4 步 — 在程序入口提供上下文 {#step-4-provide-at-the-entry-point}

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

多上下文形式 `provide A = x, B = y { ... }` 接受逗号分隔的绑定列表，并且必须附带作用域块。对于单个上下文，你可以写 `provide Logger = logger;`（在所在代码块的剩余部分生效）、`provide Logger = logger { ... }`，或 `provide Logger = logger in { ... }`。在该作用域内，任何声明了 `using [Context]` 的函数都会解析到此处提供的值。

## 第 5 步 — 无需 Mock 框架即可测试 {#step-5-tests-no-mocking-framework}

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

不需要 `when(x).thenReturn(y)`，不需要 `@MockBean`，也不需要层层继承的测试夹具体系。只需要普通值和 `provide`。

## 第 6 步 — 进阶：用负向上下文证明纯度 {#step-6-advanced-negative-contexts-for-purity-proofs}

函数可以通过 `!` **显式声明禁止使用哪些已声明的上下文**：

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

只要 `sum` 调用了任何 `using` 子句包含 `IO` 的函数，编译器就会拒绝编译。每个被排除的名称都必须指向作用域内已声明的上下文（未声明的名称会触发 `error<E605>: undefined context`），因此拼写错误绝不会悄无声息地伪装成有效保证。请注意，这里的 `IO` 是应用层声明的上下文——由编译器推导的计算属性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）是独立追踪的，绝不会出现在 `using` 中。

## 第 7 步 — 进阶：条件上下文 {#step-7-advanced-conditional-contexts}

借助编译期特性标志按需启用依赖：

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

编译时不带 `--features cache`，对 `Cache` 的依赖就会自动消失；带上 `--features cache` 编译时，调用方就必须提供 `Cache` 上下文。

## 第 8 步 — 选择上下文标识 {#step-8-choose-context-identities}

假设一次操作需要同时将订单写入主库和从库。只需为这两个角色分别声明独立的上下文，并在操作签名中同时要求它们，提供方即可将每个角色连接到不同的数据库实例。

使用诸如 `Database as db`（或 `db: Database`）之类的别名可以为依赖选择局部名称。指向同一声明的两个别名共享同一个运行时槽位。

## 你学到了什么 {#what-you-learned}

- 如何将**隐式状态抽离**为带类型的上下文。
- `using [...]` 如何使依赖成为函数签名的一部分。
- 如何使用 `provide` 注入具体实现。
- 上下文系统如何让**测试变得直观简单**——只需提供不同的实现值。
- 负向上下文（`!IO`）如何在编译期排除特定上下文。
- 条件上下文（`X if cfg.flag`）如何实现按特性开关控制的依赖注入。
- 何时应为相互独立的依赖定义各自的上下文声明。

## 下一步 {#where-to-go-next}

- **[language/context-system](/zh/docs/language/context-system)** — 上下文系统的规范参考。
- **[language/capability-types](/zh/docs/language/capability-types)** — `Database with [Read]` 类型级能力衰减。
- **[`stdlib/context`](/zh/docs/stdlib/context)** — `Provider`、`Scope` 与 `ContextError` 类型。
- **[tutorials/async-pipeline](/zh/docs/tutorials/async-pipeline)** — 跨异步边界的上下文传播。
- **[tutorials/http-service](/zh/docs/tutorials/http-service)** — 以上下文优先的方式构建真实服务。
