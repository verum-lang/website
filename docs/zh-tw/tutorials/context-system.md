---
sidebar_position: 9
title: 上下文系統（相依性注入）
description: 將混亂的全域狀態函式重構為乾淨、可測試且以上下文驅動的程式碼。
locale: "zh-tw"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/zh-tw/docs/tutorials/context-system"
---

# 教學：上下文系統 {#tutorial-context-system}

Verum 的上下文系統（context system）以**具型別、明確且於編譯時期檢查**的機制，取代環境全域狀態、執行緒區域變數與相依性注入框架。

本教學會從一個以「隱含全域變數」風格撰寫的函式開始，一步步進行重構。完成後，你將得到一個所有相依性都清楚列在簽章中的乾淨函式 —— 以及不需要任何模擬（mocking）框架的測試。

**時間：30 分鐘。**

**先備知識：**[Hello, World](/zh-tw/docs/getting-started/hello-world)。

## 起點 —— 常見的混亂程式碼 {#the-starting-point-a-familiar-mess}

```verum
// 不良示範 —— 僅供說明

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // 隱含全域變數：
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

問題所在：

- **`static mut`** —— 隱含狀態，隱藏在簽章之外，極難測試。
- 需要 **`unsafe`** 才能存取 —— 編譯器完全不知道發生了什麼事。
- **`.unwrap()`** —— 若全域變數尚未初始化，函式會在執行時期 panic。
- **測試需要重設全域狀態** —— 每個測試都可能互相覆寫狀態。

讓我們來修正它。

## 步驟 1 —— 定義領域型別與相依性 {#step-1-define-the-domain-types-and-dependencies}

先從跨應用程式共用的領域記錄與錯誤開始：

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

現在將 `Logger` 與 `Database` 宣告為上下文協定（context protocol），讓應用程式可以各自提供具體的實作（等價寫法 `context type Logger is protocol { ... };` 具有完全相同的語意）。請注意，`core.context.standard` 已內建通用的 `Logger` 與 `Database` 上下文；在此我們定義專屬於 `Order` 記錄的領域特定上下文協定。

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

每項宣告都賦予實作一個方法契約，並賦予呼叫端一個可用 `using` 請求的名稱。在 `provide` 處，編譯器會檢查所提供的值是否實作了指定的協定。

## 步驟 2 —— 在簽章中宣告相依性 {#step-2-declare-the-dependencies-in-the-signature}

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

沒有全域變數、沒有 `unsafe`，也沒有 `.unwrap()`。現在函式簽章完整揭露了該函式所需的一切相依性。

## 步驟 3 —— 實作上下文 {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` 為同步呼叫，並回傳 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`。透過 `Shared.get()` 存取內部的 `Mutex`。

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

兩個具體實作 —— 一個將日誌輸出至主控台，另一個將訂單儲存在記憶體中。你也可以同樣輕鬆地為檔案日誌器、syslog 處理器或捨棄輸出的接收端（sink）實作 `Logger`。

## 步驟 4 —— 在進入點提供上下文 {#step-4-provide-at-the-entry-point}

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

多上下文寫法 `provide A = x, B = y { ... }` 接受以逗號分隔的繫結以及一個必填區塊。針對單一上下文，你可以寫成 `provide Logger = logger;`（作用至外圍區塊結束）、`provide Logger = logger { ... }`，或 `provide Logger = logger in { ... }`。在該作用域內，任何宣告 `using [Context]` 的函式都會解析為所提供的值。

## 步驟 5 —— 無需模擬框架的測試 {#step-5-tests-no-mocking-framework}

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

沒有 `when(x).thenReturn(y)`、沒有 `@MockBean`，也沒有測試治具（test fixture）的繼承階層。只有普通的值與 `provide`。

## 步驟 6 —— 進階：用於純度證明的負向邏輯上下文 {#step-6-advanced-negative-contexts-for-purity-proofs}

函式可以使用 `!` 來**宣告拒絕使用的已宣告上下文**：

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

如果 `sum` 呼叫了任何 `using` 子句包含 `IO` 的函式，編譯器會拒絕它。每個被排除的名稱都必須指涉作用域內已宣告的上下文（未宣告的名稱會被拒絕並回報 `error<E605>: undefined context`），因此拼字錯誤不會悄悄地看似某種保證。請注意，上述 `IO` 是應用程式自行宣告的上下文 —— 編譯器推斷的計算屬性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）會分開追蹤，絕不會出現在 `using` 中。

## 步驟 7 —— 進階：條件式上下文 {#step-7-advanced-conditional-contexts}

透過編譯時期旗標選擇性啟用功能：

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

在不加 `--features cache` 的情況下建置，`Cache` 需求便會消失；加上 `--features cache` 建置時，呼叫端則必須提供 `Cache`。

## 步驟 8 —— 選擇上下文識別身分 {#step-8-choose-context-identities}

假設一筆訂單必須在單一操作中同時寫入主資料庫與複本資料庫。請為每個角色建立獨立的上下文宣告，並在該操作的簽章中同時要求兩者。提供端（provider）即可將每個角色連接到不同的資料庫。

使用諸如 `Database as db`（或 `db: Database`）的別名，為相依性選擇區域名稱。同一個宣告的兩個別名會共享同一個執行時期插槽。

## 你學到了什麼 {#what-you-learned}

- 如何將**隱含狀態抽離**為具型別的上下文。
- `using [...]` 如何讓相依性成為簽章的一部分。
- `provide` 如何注入具體實作。
- 上下文系統如何讓**測試變得直接明瞭** —— 只需提供不同的值即可。
- 負向邏輯上下文（`!IO`）如何在編譯時期排除特定上下文。
- 條件式上下文（`X if cfg.flag`）如何提供功能旗標相依性注入。
- 何時獨立的相依性需要各自獨立的上下文宣告。

## 下一步往哪裡走 {#where-to-go-next}

- **[language/context-system](/zh-tw/docs/language/context-system)** —— 規範性參考文件。
- **[language/capability-types](/zh-tw/docs/language/capability-types)** —— `Database with [Read]` 型別層級權能縮減（capability attenuation）。
- **[`stdlib/context`](/zh-tw/docs/stdlib/context)** —— `Provider`、`Scope` 與 `ContextError` 型別。
- **[tutorials/async-pipeline](/zh-tw/docs/tutorials/async-pipeline)** —— 跨越非同步邊界的上下文傳遞。
- **[tutorials/http-service](/zh-tw/docs/tutorials/http-service)** —— 以上下文優先（context-first）原則建置的實際服務。
