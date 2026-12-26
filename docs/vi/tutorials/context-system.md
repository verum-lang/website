---
sidebar_position: 9
title: Hệ thống ngữ cảnh (DI)
description: Tái cấu trúc một hàm lộn xộn dùng biến toàn cục thành mã nguồn sạch sẽ, dễ kiểm thử và hướng ngữ cảnh.
locale: "vi"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/vi/docs/tutorials/context-system"
---

# Hướng dẫn: Hệ thống ngữ cảnh {#tutorial-context-system}

Hệ thống ngữ cảnh của Verum thay thế trạng thái toàn cục ngầm định, biến cục bộ theo luồng (thread-local) và các framework tiêm phụ thuộc (dependency injection) bằng một cơ chế **có định kiểu, tường minh và được kiểm tra tại thời điểm biên dịch**.

Hướng dẫn này bắt đầu từ một hàm viết theo phong cách «biến toàn cục ngầm định» và tái cấu trúc nó từng bước một. Kết thúc bài học, bạn sẽ có một hàm sạch sẽ với mọi phụ thuộc đều nằm rõ trên chữ ký hàm — cùng các bài kiểm thử không cần bất kỳ framework giả lập (mocking) nào.

**Thời lượng: 30 phút.**

**Kiến thức nền:** [Hello, World](/vi/docs/getting-started/hello-world).

## Điểm xuất phát — một mớ hỗn độn quen thuộc {#the-starting-point-a-familiar-mess}

```verum
// MÃ TỆ — chỉ mang tính minh họa

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // biến toàn cục ngầm định:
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

Các vấn đề gặp phải:

- **`static mut`** — trạng thái ngầm định, bị che khuất khỏi chữ ký hàm, gây khó khăn cho việc kiểm thử.
- **`unsafe`** để truy cập — trình biên dịch không hề biết điều gì đang diễn ra.
- **`.unwrap()`** — nếu các biến toàn cục chưa được khởi tạo, hàm sẽ panic tại thời điểm chạy.
- **Kiểm thử đòi hỏi phải đặt lại trạng thái toàn cục** — mọi bài kiểm thử đều có nguy cơ ghi đè trạng thái của nhau.

Hãy khắc phục điều đó.

## Bước 1 — Định nghĩa các kiểu miền và các phụ thuộc {#step-1-define-the-domain-types-and-dependencies}

Bắt đầu với các bản ghi miền và lỗi dùng chung xuyên suốt ứng dụng:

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

Giờ hãy khai báo `Logger` và `Database` dưới dạng các giao thức ngữ cảnh để ứng dụng có thể cung cấp một triển khai cụ thể cho từng giao thức (dạng tương đương `context type Logger is protocol { ... };` có ngữ nghĩa hoàn toàn giống nhau). Lưu ý rằng `core.context.standard` cung cấp sẵn các ngữ cảnh `Logger` và `Database` dùng chung; ở đây chúng ta định nghĩa các giao thức ngữ cảnh đặc thù theo miền cho các bản ghi `Order`.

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

Mỗi khai báo quy định hợp đồng phương thức cho phần triển khai và cung cấp một cái tên để bên gọi yêu cầu thông qua `using`. Tại `provide`, trình biên dịch kiểm tra xem giá trị được cung cấp có triển khai giao thức đã chọn hay không.

## Bước 2 — Khai báo các phụ thuộc trong chữ ký hàm {#step-2-declare-the-dependencies-in-the-signature}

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

Không còn biến toàn cục. Không còn `unsafe`. Không còn `.unwrap()`. Chữ ký hàm giờ đây nói lên toàn bộ sự thật về những gì hàm cần.

## Bước 3 — Triển khai các ngữ cảnh {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` hoạt động đồng bộ và trả về `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Truy cập `Mutex` bên trong thông qua `Shared.get()`.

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

Hai triển khai cụ thể — một triển khai ghi nhật ký ra màn hình console, triển khai còn lại lưu đơn hàng trong bộ nhớ. Bạn cũng có thể dễ dàng triển khai `Logger` cho trình ghi tệp, trình xử lý syslog, hoặc một sink bỏ qua đầu ra.

## Bước 4 — Cung cấp tại điểm khởi đầu {#step-4-provide-at-the-entry-point}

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

Cú pháp đa ngữ cảnh `provide A = x, B = y { ... }` nhận các ràng buộc cách nhau bởi dấu phẩy và bắt buộc phải có một khối lệnh. Đối với một ngữ cảnh đơn lẻ, bạn có thể viết `provide Logger = logger;` (có hiệu lực cho đến hết khối lệnh bao quanh), `provide Logger = logger { ... }`, hoặc `provide Logger = logger in { ... }`. Bên trong phạm vi đó, bất kỳ hàm nào khai báo `using [Context]` sẽ phân giải được giá trị đã cung cấp.

## Bước 5 — Kiểm thử không cần framework giả lập {#step-5-tests-no-mocking-framework}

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

Không có `when(x).thenReturn(y)`. Không có `@MockBean`. Không có hệ thống phân cấp kế thừa cho bộ fixture kiểm thử. Chỉ có các giá trị thông thường và `provide`.

## Bước 6 — Nâng cao: ngữ cảnh phủ định cho chứng minh tính thuần khiết {#step-6-advanced-negative-contexts-for-purity-proofs}

Các hàm có thể **khai báo những ngữ cảnh đã được khai báo mà chúng từ chối** sử dụng bằng toán tử `!`:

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

Nếu `sum` gọi bất kỳ hàm nào có mệnh đề `using` chứa `IO`, trình biên dịch sẽ từ chối. Mọi tên bị loại trừ đều phải tham chiếu đến một ngữ cảnh đã khai báo trong phạm vi (tên chưa khai báo sẽ bị từ chối với `error<E605>: undefined context`), nhờ vậy một lỗi đánh máy không thể âm thầm trông giống như một bảo đảm. Lưu ý rằng `IO` ở trên là một ngữ cảnh do ứng dụng khai báo — các thuộc tính tính toán do trình biên dịch suy luận (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) được theo dõi riêng biệt và không bao giờ xuất hiện trong `using`.

## Bước 7 — Nâng cao: ngữ cảnh có điều kiện {#step-7-advanced-conditional-contexts}

Các tính năng chọn bật thông qua cờ thời điểm biên dịch:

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

Khi biên dịch mà không có `--features cache`, yêu cầu về `Cache` sẽ biến mất; khi biên dịch với `--features cache`, bên gọi bắt buộc phải cung cấp một `Cache`.

## Bước 8 — Chọn danh tính ngữ cảnh {#step-8-choose-context-identities}

Giả sử một đơn hàng phải được ghi vào cả cơ sở dữ liệu chính và bản sao (replica) trong cùng một thao tác. Hãy cấp cho mỗi vai trò một khai báo ngữ cảnh riêng và yêu cầu cả hai trong chữ ký của thao tác. Bên cung cấp có thể kết nối mỗi vai trò tới một cơ sở dữ liệu khác nhau.

Sử dụng bí danh như `Database as db` (hoặc `db: Database`) để chọn tên cục bộ cho một phụ thuộc. Hai bí danh của cùng một khai báo sẽ dùng chung một khe runtime.

## Những gì bạn đã học {#what-you-learned}

- Cách **tách trạng thái ngầm định** thành các ngữ cảnh có định kiểu.
- Cách `using [...]` biến các phụ thuộc thành một phần của chữ ký hàm.
- Cách `provide` tiêm các triển khai cụ thể.
- Cách hệ thống ngữ cảnh giúp **việc kiểm thử trở nên trực tiếp và đơn giản** — chỉ cần cung cấp các giá trị khác nhau.
- Cách các ngữ cảnh phủ định (`!IO`) loại trừ những ngữ cảnh cụ thể tại thời điểm biên dịch.
- Cách các ngữ cảnh có điều kiện (`X if cfg.flag`) mang lại cơ chế DI theo cờ tính năng.
- Khi nào các phụ thuộc độc lập cần những khai báo ngữ cảnh tách biệt.

## Đi tiếp tới đâu {#where-to-go-next}

- **[language/context-system](/vi/docs/language/context-system)** — tài liệu tham chiếu chuẩn tắc.
- **[language/capability-types](/vi/docs/language/capability-types)** — suy giảm quyền năng ở mức kiểu `Database with [Read]`.
- **[`stdlib/context`](/vi/docs/stdlib/context)** — các kiểu `Provider`, `Scope` và `ContextError`.
- **[tutorials/async-pipeline](/vi/docs/tutorials/async-pipeline)** — lan truyền ngữ cảnh qua các ranh giới bất đồng bộ.
- **[tutorials/http-service](/vi/docs/tutorials/http-service)** — một dịch vụ thực tế được xây dựng theo hướng ngữ cảnh trước tiên.
