---
sidebar_position: 1
title: "Ngữ cảnh (context)"
description: "Phạm vi, bộ cung cấp, tầng kết nối, 10 ngữ cảnh chuẩn, lan truyền bất đồng bộ — phía runtime của using / provide."
status: partial
status_detail: "Kiểm thử tuân thủ trên trình thông dịch bao phủ core.context.{scope,error,provider,random,standard,mod} (với các trường hợp provider và mod được chọn đã xác minh hai tầng); việc kết hợp tầng kết nối (layer) được hạ bậc bởi trình biên dịch và kiểm thử trong bộ kiểm thử tuân thủ ngôn ngữ."
locale: "vi"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/vi/docs/stdlib/context"
---

# `core.context` — Các thành phần gốc của tiêm phụ thuộc {#core-context-dependency-injection-primitives}

Phía runtime của hệ thống ngữ cảnh ở cấp độ ngôn ngữ. Người dùng tương tác
thông qua `using [...]` và `provide ... = ... in { ... }`; các kiểu dữ liệu tại đây
là đích hạ bậc (lowering) mà trình biên dịch chuyển các cấu trúc đó thành, cùng với một API có định kiểu
để xây dựng các bộ cung cấp (provider), tầng kết nối (layer) và phạm vi (scope).

Mô-đun bao (`core.context`, Vành 3) tái xuất khẩu các phạm vi, bộ cung cấp, lỗi ngữ cảnh và
các kiểu ngữ cảnh chuẩn. Việc kết hợp tầng kết nối (layer) được xử lý bởi trình biên dịch.

### Phân tầng vành: Vành 0.5 so với Vành 3 {#ring-layering-ring-0-5-vs-ring-3}

Thư viện chuẩn tách riêng hợp đồng `Random` không phụ thuộc ra khỏi các
ngữ cảnh chuẩn còn lại để các mô-đun ở vành thấp hơn có thể yêu cầu tính
ngẫu nhiên mà không tạo ra phụ thuộc ngược chiều lên trên:

| Mô-đun | Vành | Thành phần phụ thuộc | Nội dung |
|---|---|---|---|
| `core.context.random` | **Vành 0.5 (`contract`)** | Chỉ các kiểu nền tảng (`Int`, `Float`, `Bool`, `List<Byte>`) | Hợp đồng ngữ cảnh `Random`. Cho phép các mô-đun Vành 2 (như `core.math`) khai báo `using [Random]`. |
| `core.context` / `core.context.standard` | **Vành 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, 9 ngữ cảnh chuẩn có nhận biết nền tảng, và phần tái xuất khẩu `Random` từ `core.context.random`. |

Xem **[Ngôn ngữ → hệ thống ngữ cảnh](/vi/docs/language/context-system)** để đọc
hướng dẫn dành cho người dùng. Để biết các ngữ cảnh meta tại thời điểm biên dịch, xem
**[stdlib → meta](/vi/docs/stdlib/meta)**.

## Trạng thái mô-đun {#module-status}

Hỗ trợ ngữ cảnh mới ở mức một phần. Một hàm gọi lại có phạm vi (scoped callback) chạy đồng bộ.
Trình biên dịch có thể từ chối một hàm gọi lại nếu không thể xác định được rằng mọi lời gọi
và bước dọn dẹp trong thân hàm đều kết thúc mà không tạm dừng. Điều này bao gồm một số
nhánh báo lỗi.

Một bộ cung cấp cũng có thể bị từ chối nếu trình biên dịch không thể xác định được
thời gian sống của các tham chiếu được lưu trữ sau một phép ghi. Hãy giữ các thao tác đọc qua
`get_ref()` nằm gọn trong thời gian sống của giá trị đang được đệm hiện tại.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## Hai cấp độ DI {#two-levels-of-di}

| Cấp độ | Phân giải | Chi phí phụ trội | Trường hợp sử dụng |
|---|---|---|---|
| **Tĩnh** (`@injectable` / `inject`) | thời điểm biên dịch | 0 ns | singleton, các backend đã biết rõ |
| **Động** (`context Name` / `provide` / `using`) | khe cục bộ tác vụ | ~2–30 ns | theo phạm vi yêu cầu, gắn kết muộn, giả lập kiểm thử |

### Chọn DI tĩnh hay động {#choosing-di-mode}

- Hãy chọn **`context` + `using [...]` + `provide` động** bất cứ khi nào bài kiểm thử cần thay bằng bản giả/mock, khi trạng thái gắn theo phạm vi yêu cầu/tác vụ, hoặc khi mã thư viện cần tách rời khỏi các cài đặt cụ thể.
- Hãy chọn **`@injectable` + `inject` tĩnh** cho các singleton toàn tiến trình (nhóm kết nối, bản chụp cấu hình, sổ đăng ký chỉ số đo) nơi việc phân giải tại thời điểm biên dịch và chi phí phụ trội 0 ns quan trọng hơn khả năng thay thế theo từng yêu cầu.
- Để biết cơ chế cục bộ luồng / khe tác vụ bên dưới `using [...]`, hãy xem [`core.runtime.ctx_bridge`](./runtime.md).

### Tĩnh — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — được phân giải tại thời điểm biên dịch
}
```

### Động — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## Phạm vi (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // một thực thể cho toàn chương trình
    | Request       // một thực thể cho mỗi cây tác vụ
    | Transient;    // thực thể mới tại mỗi vị trí tiêm
```

### Các quy tắc phân cấp phạm vi {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>sống lâu nhất · một thực thể cho toàn chương trình</i>"]
    R["<b>Request</b><br/><i>một thực thể cho mỗi cây tác vụ</i>"]
    T["<b>Transient</b><br/><i>tạo mới tại mỗi vị trí tiêm</i>"]
    S --> R --> T
```

Một phạm vi chỉ có thể phụ thuộc vào các phạm vi có thời gian sống bằng hoặc dài hơn:

| Phạm vi phụ thuộc | Có thể phụ thuộc vào |
|---|---|
| `Singleton` | chỉ `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | bất kỳ |

Vi phạm quy tắc này là một lỗi thời điểm biên dịch. `ScopeViolation` ở bên dưới là một
biến thể `ContextError` thời điểm chạy, tách biệt với các mã chẩn đoán của trình biên dịch.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Bản ghi theo dõi độ sâu tại thời điểm chạy cho lồng ghép từ vựng `provide ... in { ... }`.
// `root()` có độ sâu 0; `enter()` trả về một phạm vi MỚI ở độ sâu depth+1
// (nó không làm biến đổi đối tượng nhận).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // độ sâu cha (để dọn dẹp theo LIFO)
}
```

---

## Kiểu lỗi (`error.vr`) {#error-type-error-vr}

Năm biến thể đều có các trường công khai. Gọi `message()` để lấy mô tả về một lỗi. `ContextError` triển khai `Display`, `Debug`, `PartialEq` và `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` là kiểu lỗi **thời điểm chạy** (được trả về/lan truyền khi một
ngữ cảnh không thể được phân giải hoặc cung cấp):

| Biến thể | Khi nào |
|---|---|
| `NotFound` | ngữ cảnh không có mặt trong môi trường hiện tại |
| `NotProvided` | đã khai báo `using [X]` nhưng không có `provide X` nào đi tới lời gọi này |
| `TypeMismatch` | kiểu của giá trị được cung cấp không khớp với kiểu ngữ cảnh đã khai báo |
| `CircularDependency` | đồ thị phụ thuộc giữa các bộ cung cấp có chu trình |
| `ScopeViolation` | một phạm vi sống lâu hơn phụ thuộc vào một phạm vi có thời gian sống ngắn hơn |

Các biến thể này tách biệt với các mã chẩn đoán **thời điểm biên dịch** mà trình kiểm tra kiểu
phát ra cho phân tích tĩnh `@injectable` / `using` (trong
`crates/verum_types`): vi phạm *ngữ cảnh phủ định* `!Ctx` **E611** (trực tiếp) và **E609** (bắc cầu),
**E608** (một ngữ cảnh bị loại trừ được sử dụng), và **E808** (`provide` trùng lặp cho cùng một ngữ cảnh trong một
phạm vi). Các mã này nằm trong `crates/verum_error/src/registry.rs`,
vốn là nguồn chuẩn xác thực. Không có ánh xạ 1:1 nào
giữa các biến thể `ContextError` thời điểm chạy và các mã thời điểm biên dịch này —
chúng tồn tại ở các tầng khác nhau.

---

## Bộ cung cấp (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — bộ khởi tạo lười có bộ nhớ đệm {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // tạo từ hàm khởi tạo (factory)
    fn of(value: T) -> Self;              // tạo từ giá trị đã tính trước
    fn get(@noescape &mut self) -> T;     // phân giải (lười; lưu đệm kết quả)
    fn get_ref(&mut self) -> &T;          // phân giải + mượn mà không sao chép
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Kết hợp functor / monad (háo hức: phân giải self, rồi áp dụng f).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — bí danh tương thích {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` là một bí danh kiểu công khai cho `Provider<T>` được tái xuất khẩu từ cả `core.context.provider` lẫn mô-đun bao `core.context`. Nó bộc lộ chính xác cùng API hàm khởi tạo, bộ nhớ đệm và đặt lại như `Provider<T>`.

`reset()` đánh dấu bộ cung cấp là chưa phân giải. Đối với `Provider.new(factory)`, nó giải phóng giá trị đã đệm và lần đọc tiếp theo sẽ gọi lại hàm khởi tạo. Đối với `Provider.of(value)`, nó giữ lại giá trị đã cung cấp và lần đọc tiếp theo đánh dấu lại là đã phân giải. `get()` trả về một bản sao có quyền sở hữu. Một giá trị được mượn qua `get_ref()` phải kết thúc việc sử dụng trước khi bộ cung cấp có thể được đặt lại.

`map` / `flat_map` hoạt động **háo hức (eager)**: chúng phân giải `self` (chạy hàm khởi tạo của nó)
và áp dụng `f` ngay lập tức, trả về một `Provider<U>` đã được phân giải sẵn. Một biến thể lười
trì hoãn `f` cho đến khi bộ cung cấp dẫn xuất được truy cập lần đầu cần đến các bao đóng bắt giữ môi trường
và hiện chưa khả dụng.

### `ScopedProvider<T>` — cung cấp và dọn dẹp trong một phạm vi {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // cài đặt giá trị trong suốt thời gian chạy của body
    // Thân hàm có thể thất bại: khe được đẩy ra TRƯỚC khi trả về Result,
    // nên việc dọn dẹp xảy ra trên cả Ok và Err (an toàn để lan truyền bằng `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Dùng `ScopedProvider.new` để tạo một gắn kết. Các lần chạy lồng nhau sẽ tạm thời
che khuất giá trị bên ngoài trong cùng khe đó. Giá trị cha trở nên hiển thị trở lại
khi hàm gọi lại trả về, phát sinh lỗi hoặc tháo ngăn xếp (unwind). Cầu nối khe
mang một từ máy (machine word). Hãy sử dụng các tải trọng số nguyên và truy xuất từng giá trị bằng
đúng kiểu đã dùng để cung cấp nó. Việc chuyển giao quyền sở hữu tổng quát các đối tượng qua
giao diện này hiện chưa được hỗ trợ.

### Các hàm truy cập runtime {#runtime-accessors}

Đây là những gì trình biên dịch phát ra cho các lời gọi như `Logger.info(...)`
bên trong `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // đọc khe O(1), ~2 ns
has_context(slot_id: Int) -> Bool
```

Cầu nối ngữ cảnh của ngôn ngữ sử dụng các khe thời điểm chạy. Các ứng dụng tự
tạo tường minh một `core.runtime.env.CapabilityContext` sẽ có bảng gắn kết riêng của chúng.

---

## `Layer` — kết nối khai báo (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Các tầng (`layer`) nhóm nhiều gắn kết `provide` để lắp ráp ứng dụng
theo mô-đun. Trình biên dịch phân giải các phụ thuộc liên tầng và
sinh ra thứ tự khởi tạo tối ưu.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="Tên tầng thuộc về ứng dụng, còn ngữ cảnh thuộc về thư viện"}
`core/context/standard.vr` khai báo chín ngữ cảnh — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — và
`layer` là cú pháp thực thụ (`grammar/verum.ebnf`, `layer_def`). Những gì
ví dụ gắn kết VÀO chúng là của bạn: `QueryExecutor`, `Migrations`,
`PrometheusMetrics` và `ConsoleLogger` không nằm trong `core/`, và một tầng
chính là nơi để đặt tên cho các thành phần riêng của bạn.

```verum
// Do ứng dụng khai báo, không phải do core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Kết hợp bằng `+` (từ trái sang phải; trình biên dịch phân giải thứ tự
phụ thuộc và phát hiện chu trình tại thời điểm biên dịch):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // mở rộng mọi `provide` theo thứ tự phụ thuộc
    run_server();
}
```

:::note{title="Mô-đun chỉ dành cho tài liệu"}
`core/context/layer.vr` không cung cấp **kiểu Verum nào** — `layer { … }` và
`layer A = B + C;` là các cấu trúc của *trình biên dịch* (văn phạm `layer_def` /
`layer_expr`), được hạ bậc trong `crates/verum_compiler`. Không có kiểu trình dựng
`Layer.new().with_singleton(...).run(...)` tại thời điểm chạy trong thư viện chuẩn; một
trình dựng `Layer` ở mức giá trị hiện chưa được cung cấp (xem
[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## 10 ngữ cảnh chuẩn {#the-10-standard-contexts}

Cả mười ngữ cảnh đều được khai báo dưới dạng ngữ cảnh thuần có thể tiêm (`public context Name { ... }`, không có tham số `self` — tách biệt với các khai báo `context protocol` hai dạng). Mỗi ngữ cảnh tuân theo cùng một mẫu: khai báo bằng `using [Name]`, cung cấp bằng `provide Name = impl`.

Chín ngữ cảnh được khai báo trong `core/context/standard.vr`; `Random` nằm trong
`core/context/random.vr`.

### `Logger` — ghi nhật ký có cấu trúc (9 phương thức) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` là mức độ nghiêm trọng nhật ký của hệ thống ngữ cảnh (`Trace | Debug |
Info | Warn | Error | Fatal`, triển khai `PartialEq`, `Eq`, `Ord`,
`Clone`, `Copy`, `Debug` và `Display`) — tách biệt với `core.base.log.LogLevel`
(vốn không có `Fatal`). Sự trùng lặp này là có chủ đích: khác đối tượng sử dụng,
khác tập biến thể.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // hàm nghịch đảo của severity()
}
```

`from_severity` khép vòng khứ hồi với `severity()` trên `0..=5`
(`from_severity(l.severity()) == Some(l)`), và trả về `Maybe.None` cho
bất kỳ số thứ tự nào nằm ngoài phạm vi — rất tiện để tuần tự hóa một mức dưới dạng số thứ tự của nó
(ví dụ: một nhãn Prometheus).

`ContextLogRecord` mang siêu dữ liệu có cấu trúc cho `Logger.log_record` và triển khai `Debug` cùng `Display`:

| Trường | Kiểu | Mô tả |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Mức độ nghiêm trọng (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Thông điệp nhật ký dễ đọc cho người. |
| `target` | `public target: Text` | Nhãn phân hệ hoặc mô-đun đích. |
| `timestamp` | `public timestamp: SystemTime` | Dấu thời gian đồng hồ thực của bản ghi. |
| `fields` | `public fields: List<(Text, Text)>` | Danh sách có thứ tự các cặp khóa–giá trị đính kèm với mục nhật ký. |

### `Database` — truy cập quan hệ (6 phương thức) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` và `QueryResult` mang kết quả truy vấn dạng bảng (cả hai đều triển khai `Debug` và `Display`):

| Kiểu | Thành phần | Chữ ký / Kiểu | Mô tả |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Tên các cột theo thứ tự kết quả. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Các giá trị ô (`Maybe.None` biểu thị SQL `NULL`). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Mượn giá trị của cột đầu tiên khớp với `column`, hoặc `Maybe.None` nếu thiếu hoặc là `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Mượn giá trị tại `index`, hoặc `Maybe.None` nếu vượt biên hoặc là `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Các hàng đã được hiện thực hóa trả về bởi `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Số hàng bị thay đổi bởi câu lệnh. |

### `Auth` — xác thực & phân quyền (4 phương thức) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` mô tả thực thể đã xác thực (triển khai `Debug` và `Display`):

| Thành phần | Chữ ký / Kiểu | Mô tả |
|---|---|---|
| `id` | `public id: Text` | Định danh thực thể ổn định. |
| `name` | `public name: Text` | Tên hiển thị của người dùng đã xác thực. |
| `roles` | `public roles: List<Text>` | Các vai trò phân quyền được gán. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Trả về `true` nếu `roles` chứa `role`. |

### `Config` — cấu hình ứng dụng (5 phương thức) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — bộ nhớ đệm khóa–giá trị (5 phương thức) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — bộ đếm, đồng hồ đo, biểu đồ phân phối (5 phương thức) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — truy vết phân tán (5 phương thức) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — thời gian có thể kiểm thử (3 phương thức) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Có thể giả lập: trong các bài kiểm thử, `provide Clock = FakeClock.at(epoch())`.

### `Random` — tính ngẫu nhiên có thể kiểm thử (5 phương thức, Vành 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Được định nghĩa trong `core.context.random` (Vành 0.5) để các thư viện số học ở vành thấp hơn có thể phụ thuộc vào `Random` mà không kéo theo `core.time` hay `core.io`; được tái xuất khẩu bởi `core.context.standard` và `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — thao tác tệp có thể kiểm thử (8 phương thức) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Quy tắc lan truyền bất đồng bộ {#async-propagation-rules}

Khi một tác vụ được sinh ra hoặc tạm dừng, điều gì xảy ra với ngăn xếp ngữ cảnh của nó?

| Sự kiện | Hành vi |
|---|---|
| `spawn task` | tác vụ con nhân bản ngăn xếp ngữ cảnh của tác vụ cha |
| `.await` | ngăn xếp ngữ cảnh được bảo toàn qua trạng thái tạm dừng |
| trình sinh `yield` / tiếp tục | ngăn xếp được chụp nhanh tại `yield`, khôi phục khi tiếp tục |
| kênh `send` / `recv` | **không** lan truyền — kênh là đường ống dữ liệu |
| `nursery { spawn ... }` | mỗi tác vụ con kế thừa ngăn xếp của nursery |
| `provide X = v in { ... }` | `v` được cài đặt cho khối lệnh, gỡ bỏ khi thoát |

Được triển khai trong `runtime.ctx_bridge` thông qua `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Ngữ cảnh phủ định và ngữ cảnh biến đổi {#negative-and-transformed-contexts}

Các dạng nâng cao của `using [...]`:

```verum
// Phủ định — cấm tường minh IO trong phạm vi này
fn pure_compute() using [!IO] { ... }

// Biến đổi — thu hẹp các quyền năng
fn audit() using [Database.readonly()] { ... }

// Có điều kiện — chỉ được yêu cầu nếu một cờ cfg được bật
fn optionally_log() using [Logger if cfg.debug] { ... }

// Đặt bí danh — nhiều ngữ cảnh cùng kiểu
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Ngữ cảnh phủ định được cưỡng chế tại thời điểm biên dịch: một hàm
khai báo `using [!IO]` không thể gọi bắc cầu bất kỳ hàm nào mà mệnh đề
`using` của nó có chứa `IO`. Vi phạm tạo ra lỗi **E611** (trực tiếp) hoặc
**E609** (bắc cầu).

---

## Chi tiết nội bộ của CapabilityContext {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` sở hữu một bảng cho các khe được đánh số và một
bảng thứ hai được đánh khóa theo `TypeId`. Mỗi mục mượn một `CapabilityLoan` có định kiểu.
Bộ giữ và giá trị gốc của nó phải duy trì trạng thái sống xuyên suốt mọi thao tác đọc.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Ngữ nghĩa rẽ nhánh (fork) {#fork-semantics}

`parent.fork()` sao chép cả hai bảng. Gọi `provide(&loan)` trên đối tượng con
sẽ trả về một đối tượng con với gắn kết mới. `get<T>()` đọc một mục động có định kiểu,
và `get_slot<T>(slot)` đọc một mục được cài đặt bằng `set_slot`.
Kiểu yêu cầu không khớp sẽ trả về `Maybe.None`. Đối tượng cha giữ nguyên các gắn kết
của riêng nó. Một [ví dụ minh họa hoàn chỉnh](/vi/docs/stdlib/runtime#execution-environment-runtime-env)
đọc hai hạn mức khác nhau thông qua đối tượng cha và đối tượng con.

---

## Tham chiếu chéo {#cross-references}

- **[Ngôn ngữ → hệ thống ngữ cảnh](/vi/docs/language/context-system)** — giao diện mức người dùng.
- **[Ngôn ngữ → hệ thống ngữ cảnh → ngữ cảnh meta](/vi/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — bản phản chiếu thời điểm biên dịch.
- **[Stdlib → meta](/vi/docs/stdlib/meta)** — 14 ngữ cảnh quyền năng meta.
- **[Stdlib → runtime](/vi/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Kiến trúc → môi trường thực thi](/vi/docs/architecture/execution-environment)** — cách bốn trụ cột kết hợp với nhau.
