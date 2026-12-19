---
sidebar_position: 9
title: 上下文系统（依赖注入）
description: 将充斥着全局变量的混乱函数重构为清晰、可测试、上下文驱动的代码。
locale: "zh"
canonicalId: "tutorials/context-system"
canonicalSha256: "66f9366e1378a5fc"
slug: "/zh/docs/tutorials/context-system"
---

# 教程：上下文系统 {#tutorial-context-system}

Verum 的上下文系统用一种**带类型、显式且在编译期检查**的机制，取代了常见的全局状态、线程局部变量和依赖注入框架大杂烩。

本教程从一个按“隐式全局变量”风格编写的函数出发，逐步进行重构。到最后，你将得到一个所有依赖都明确写在签名中的干净函数——以及无需任何 mocking 框架的测试。

**预计用时：30 分钟。**

**前置要求：**[Hello, World](/zh/docs/getting-started/hello-world)。

## 起点——一团熟悉的乱麻 {#the-starting-point-a-familiar-mess}

```verum
// 糟糕的代码——仅供演示

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // 隐式全局变量：
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order  = db.find_order(order_id).unwrap();
    let total  = order.items.iter().map(|i| i.price * i.quantity).sum();
    logger.info(f"order {order_id} total = {total}");
    total
}
```

存在的问题：

- **`static mut`** — 隐式状态，隐藏在函数签名之外，对测试极不友好。
- 访问时必须使用 **`unsafe`** — 编译器根本不知道里面发生了什么。
- **`.unwrap()`** — 如果全局变量未初始化，函数会在运行时 panic。
- **测试需要全局重置** — 每个测试都可能互相污染状态。

让我们修复它。

## 第 1 步——识别依赖 {#step-1-identify-the-dependencies}

将 `Logger` 和 `Database` 声明为上下文协议，以便应用为它们各自提供具体实现。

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

每个声明都为实现方规定了方法契约，并为调用方提供了用于 `using` 请求的名称。在 `provide` 处，编译器会检查所提供的值是否实现了所选协议。

## 第 2 步——在签名中声明依赖 {#step-2-declare-the-dependencies-in-the-signature}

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

没有全局变量，没有 `unsafe`，没有 `.unwrap()`。现在函数签名如实地说明了该函数所需的一切。

## 第 3 步——实现上下文 {#step-3-implement-the-contexts}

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

两个具体实现——一个将日志输出到控制台，另一个在内存中存储订单。我们同样可以轻松地为文件日志记录器、syslog 处理器或 `/dev/null` 实现 `Logger`。

## 第 4 步——在入口点提供上下文 {#step-4-provide-at-the-entry-point}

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

`provide Context = value in { ... }` 会将上下文注入该代码块的作用域中。在块内部，任何声明了 `using [Context]` 的函数都能找到所提供的值。

## 第 5 步——无需 mocking 框架的测试 {#step-5-tests-no-mocking-framework}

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

没有 `when(x).thenReturn(y)`，没有 `@MockBean`，没有测试夹具继承地狱。只有普通的值和 `provide`。

## 第 6 步——进阶：用于纯度证明的否定上下文 {#step-6-advanced-negative-contexts-for-purity-proofs}

纯函数可以**声明它们拒绝使用哪些上下文**：

```verum
using Pure = [!IO, !State<_>, !Random];

fn sum(xs: &List<Int>) -> Int using Pure {
    xs.iter().sum()
}
```

向 `sum` 提供 `IO` 的调用方会在编译期被拒绝。Verum 正是通过这种方式编码“纯代码”，而无需把纯度做成第二套类型系统——纯就是“不存在 IO、State 和 Random”。

## 第 7 步——进阶：条件上下文 {#step-7-advanced-conditional-contexts}

通过编译期标志按需启用特性：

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

不带 `--features cache` 构建时，`Cache` 需求会自动消失；带上它构建时，调用方就必须提供 `Cache`。

## 第 8 步——选择上下文身份 {#step-8-choose-context-identities}

假设一笔订单必须在同一次操作中同时写入主数据库和副本库。为每个角色分别定义独立的上下文声明，并在操作签名中同时要求这两个上下文。提供方就可以将两个角色分别连接到不同的数据库。

可以使用诸如 `Database as db` 这样的别名为依赖选择本地名称。同一声明的两个别名共享同一个运行时槽位。

## 你学到了什么 {#what-you-learned}

- 如何将**隐式状态提取**为带类型的上下文。
- `using [...]` 如何将依赖纳入函数签名。
- `provide` 如何注入具体实现。
- 上下文系统如何让**测试变得极其简单**——只需提供不同的值即可。
- 否定上下文（`!IO`）如何编码纯度。
- 条件上下文（`X if cfg.flag`）如何实现特性开关级别的依赖注入。
- 何时独立的依赖需要各自单独的上下文声明。

## 下一步阅读 {#where-to-go-next}

- **[language/context-system](/zh/docs/language/context-system)** —
  规范性参考文档。
- **[language/capability-types](/zh/docs/language/capability-types)** —
  `Database with [Read]` 类型级能力衰减。
- **[`stdlib/context`](/zh/docs/stdlib/context)** — `Provider`、`Scope` 与 `ContextError` 类型。
- **[tutorials/async-pipeline](/zh/docs/tutorials/async-pipeline)** —
  跨越异步边界的上下文传播。
- **[tutorials/http-service](/zh/docs/tutorials/http-service)** — 一个上下文优先构建的真实服务。
