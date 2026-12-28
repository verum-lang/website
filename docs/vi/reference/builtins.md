---
sidebar_position: 8
title: "Hàm dựng sẵn"
description: "Danh mục chuẩn mực về các hàm dựng sẵn do trình biên dịch cung cấp, các kiểu nguyên thủy và các cấu trúc ngôn ngữ không dùng macro của Verum."
locale: "vi"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/vi/docs/reference/builtins"
---

# Hàm dựng sẵn {#built-in-functions}

Verum **không có macro hậu tố `!`**. Các thao tác hằng ngày như `print`, `assert`, `panic` và `join` được gọi bằng cú pháp lời gọi hàm thông thường, phép nội suy chuỗi sử dụng chuỗi định dạng `f"..."`, phép kiểm tra mẫu sử dụng toán tử `is`, và siêu lập trình tại thời điểm biên dịch sử dụng tiền tố `@` (`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Tham chiếu ngữ pháp (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## Nhập/Xuất (I/O) {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Định dạng `value` và ghi ra đầu ra chuẩn kèm theo một ký tự xuống dòng. Sử dụng chuỗi định dạng `f"..."` khi in nhiều giá trị hoặc các trường đã định dạng:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` là một hàm dựng sẵn của trình biên dịch có **Thuộc tính tính toán** `IO` tại thời điểm biên dịch (do đó việc gọi nó bên trong một `pure fn` bị từ chối khi biên dịch). Nó **không** yêu cầu mệnh đề ngữ cảnh runtime `using [...]` — các ngữ cảnh runtime do người dùng khai báo (`Logger`, `Database`, `Clock`, …) vẫn phải tường minh thông qua `using [...]` và `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Ghi `value` ra luồng lỗi chuẩn. Giống như `print`, nó mang thuộc tính tính toán `IO` và không yêu cầu mệnh đề ngữ cảnh `using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Để dùng các luồng cấp thấp hơn (`stdout()`, `stderr()`, `stdin()`, `read_line()`), hãy nạp `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Định dạng `value` bằng bản cài đặt `Debug` của nó, ghi ra luồng lỗi chuẩn
kèm theo một ký tự xuống dòng, và trả về `value` nguyên vẹn để có thể chèn
trực tiếp vào một biểu thức. Được xuất từ `core.base.panic` và nằm trong
`core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Khẳng định (Assertions) {#assertions}

Các phép khẳng định kiểm tra bất biến tại runtime và gọi `panic` khi thất bại. Dưới `@verify(static)` hoặc `@verify(formal)`, trình kiểm chứng cũng kiểm tra chúng tĩnh để một phản ví dụ có thể chứng minh được sẽ bị bắt ngay tại thời điểm biên dịch.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Gây panic trừ khi `condition` là `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Cả hai phép khẳng định đều ước lượng `left`, sau đó `right`, mỗi biểu thức một lần, sử dụng cùng phép so sánh bằng như `left == right`. `assert_eq` gây panic khi chúng khác nhau; `assert_ne` gây panic khi chúng bằng nhau. Truyền đối số `Text` thứ ba để ghi đè thông báo lỗi mặc định.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Giống hệt `assert` trong các bản dựng gỡ lỗi (debug), và **bị lược bỏ hoàn toàn trong các bản dựng phát hành (release)** (`verum build --release`) — bản thân điều kiện cũng không được ước lượng khi tắt khẳng định gỡ lỗi. Dùng cho các phép kiểm tra bất biến tốn kém trên các nhánh nóng.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Mô-đun `core.base.panic` (được xuất lại trong `core.prelude`) cũng cung cấp `debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`, `assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`, `catch_unwind_async`, `resume_unwind` và `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Ước lượng `condition` tại thời điểm biên dịch (gấp hằng số, số học, so sánh, `offset_of(T, field)` và các thuộc tính kiểu như `T.size`, `T.alignment` và `T.stride`). Không sinh mã runtime khi thành công và làm thất bại quá trình biên dịch nếu điều kiện là `false` hoặc không thể gấp hằng số tại thời điểm biên dịch.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Luồng điều khiển {#control-flow}

Các hàm dựng sẵn điều khiển luồng trả về **kiểu never** (`!`) và mang thuộc tính tính toán `Divergent`. Trình biên dịch coi mọi mã đứng sau lời gọi là không thể đạt tới.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Chấm dứt tác vụ hoặc tiến trình hiện tại với một thông báo lỗi (được định dạng qua `f"..."` khi cần). Trong môi trường runtime có hỗ trợ tháo ngăn xếp (unwinding), panic lan truyền tới ranh giới `nursery` hoặc `catch_unwind` bao quanh; trong cấu hình bare-metal (`@cfg(runtime = "embedded")` hoặc `@cfg(runtime = "no_runtime")`), `panic` gọi trình xử lý panic nhúng hoặc hủy tiến trình.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Đánh dấu một nhánh mà các bất biến của chương trình đảm bảo không thể thực thi, gây panic nếu đạt tới tại runtime.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Gây panic với `"not implemented"` (hoặc thông báo được cung cấp). Dùng cho các phần giữ chỗ giao thức hoặc giao diện cố ý chưa được triển khai.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Gây panic với thông báo mặc định `"not yet implemented"` (hoặc thông báo được cung cấp). Dùng làm phần giữ chỗ cho các nhánh chưa hoàn thiện trong quá trình phát triển; `verum lint` sẽ gắn cờ các lời gọi `todo()` còn sót lại.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Cấu trúc bất đồng bộ nguyên thủy {#async-primitives}

Các bộ tổ hợp bất đồng bộ yêu cầu một ngữ cảnh thực thi bất đồng bộ; xem [Bất đồng bộ & Đồng thời](/vi/docs/language/async-concurrency). Ngữ pháp định nghĩa sáu tên bất đồng bộ dựng sẵn (`join`, `try_join`, `join_all`, `select_any`, `ready`, `pin`), được hỗ trợ bởi trình biên dịch và `core.async` / `core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Compiler built-in supports 2+ futures; core.async also exports join3, join4, join_all (join5 lives in core.async.select).
```

`join(...)` là một hàm dựng sẵn **biến thiên (variadic)** do trình biên dịch xử lý:
nó nhận từ hai future trở lên, thăm dò đồng thời tất cả và giải quyết thành một
bộ giá trị (tuple) chứa các đầu ra của chúng với số lượng phần tử tương ứng khi mọi
future đều hoàn tất (khác với các hàm trợ giúp có số lượng đối số cố định `join3` và `join4`
được xuất lại bởi `core.async`, và `join5` nằm trong `core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Giống như `join`, nhưng ngắn mạch ngay tại `Result.Err` đầu tiên. `core.async.select` cũng cung cấp `try_join3` và `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Chạy đồng thời một danh sách động gồm các future đồng nhất và trả về đầu ra của chúng theo thứ tự đầu vào dưới dạng `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

Trong ngữ pháp, `select_any` dành riêng tên lời gọi cho phép đua động; trong `core.async`, phép đua động trên một danh sách các future được cung cấp bởi `select_all` (bên cạnh `select_either` và `race` cho hai future, và biểu thức dựng sẵn `select { ... }` cho các nhánh không đồng nhất):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` trả về `{ value, index, remaining }`, trong đó `remaining` giữ các future chưa hoàn thành. Một danh sách rỗng trả về `Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Bọc một giá trị đồng bộ vào một `Future<Output = T>` được giải quyết ngay lập tức ở lần thăm dò đầu tiên (xuất từ `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Prelude type in core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Ghim một giá trị tại một địa chỉ ổn định để các future và generator tự tham chiếu có thể được thăm dò an toàn. `Pin<T>` nằm trong `core.base.memory` (được bao gồm trong `core.prelude`); khởi tạo một giá trị được ghim bằng `Pin.new(value)`.

---

## Kiểu nguyên thủy và prelude {#primitive-types-and-prelude}

### Kiểu nguyên thủy trong ngữ pháp {#grammar-primitive-types}

Ngữ pháp (`grammar/verum.ebnf`) và bộ phân tích cú pháp định nghĩa trực tiếp các kiểu dựng sẵn sau:

| Kiểu | Ý nghĩa |
|---|---|
| `Int` | Số nguyên có dấu 64-bit mặc định (`Int64`). |
| `Float` | Số thực dấu phẩy động IEEE 754 64-bit mặc định (`Float64`). |
| `Bool` | Giá trị logic boolean (`true` / `false`). |
| `Char` | Giá trị vô hướng Unicode (`'a'`, `'λ'`). |
| `Text` | Kiểu văn bản ngữ nghĩa UTF-8 có quyền sở hữu. |
| `()` | Kiểu đơn vị (giá trị duy nhất `()`). |
| `!` | Kiểu never / đáy (các biểu thức phân kỳ; kiểu con của mọi kiểu). |
| `unknown` | Kiểu đỉnh (kiểu cha của mọi kiểu; yêu cầu thu hẹp qua `is` hoặc `match`). |
| `Interval` | Kiểu khoảng hình khối (cubical interval) với các điểm đầu mút `i0` và `i1`. |
| `Prop` | Vũ trụ của các mệnh đề bất biến theo chứng minh (`Prop : Type(1)`). |

### Kiểu số có độ rộng cố định (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Ngoài `Int` và `Float`, `core.base.primitives` (được bao gồm trong `core.prelude`) cung cấp các kiểu số nguyên và số thực dấu phẩy động có độ rộng tường minh:

- **Số nguyên có dấu**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Số nguyên không dấu**: `UInt8` (bí danh là `Byte`), `UInt16`, `UInt32`, `UInt64`, `UInt128`, `USize`
- **Số thực IEEE 754**: `Float32`, `Float64`

### Prelude được tuyển chọn (`core.prelude` trong `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Mọi mô-đun Verum đều tự động nạp `core.prelude`, vốn chỉ chứa các tên mà chính ngôn ngữ dựa vào:

- **Kiểu mang cốt lõi**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`), `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Tập hợp và văn bản ngữ nghĩa**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Bộ nhớ và ô chứa**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`, `drop`
- **Giao thức cốt lõi và phép lặp**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`, `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`, `range_inclusive`
- **Trợ giúp panic và khẳng định**: `panic`, `abort`, `exit`, `assert`, `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`, `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Mọi thứ khác — I/O hệ thống tệp, các cấu trúc đồng bộ hóa nguyên thủy, toán học, mạng, thời gian và các ngữ cảnh chuẩn — đều được nạp tường minh qua `mount`.

---

## Nội tại thời gian và hệ thống {#time-system-intrinsics}

Được khai báo trong `core.intrinsics.runtime.time` (và được xuất lại bởi `core.intrinsics`). Hãy nạp tường minh khi cần:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Các hàm này hạ bậc trực tiếp xuống các hàm nguyên thủy đồng hồ của hệ điều hành mà không phụ thuộc libc trên Linux (VDSO `clock_gettime`), macOS (`libSystem` `mach_absolute_time` / `gettimeofday`), và Windows (`kernel32` `QueryPerformanceCounter` / `GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Số nano giây từ một đồng hồ tăng đơn điệu không công khai cấu trúc. Chỉ sử dụng cho hiệu khoảng thời gian trôi qua — miễn nhiễm với các điều chỉnh đồng hồ tường (bước nhảy NTP, quy ước giờ mùa hè DST):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Số nano giây kể từ kỷ nguyên Unix (`1970-01-01T00:00:00Z` UTC). Sử dụng cho dấu thời gian và nhật ký; không dùng để đo khoảng thời gian vì đồng hồ tường có thể nhảy lùi.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Số giây nguyên kể từ kỷ nguyên Unix. Các lưu ý giống như `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Số lượng CPU logic do hệ điều hành báo cáo. Hữu ích khi định kích thước nhóm luồng xử lý (worker pool).

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Chặn luồng hệ điều hành hiện tại trong ít nhất khoảng thời gian được yêu cầu. Bên trong các hàm `async`, nên ưu tiên bộ đếm thời gian có thể hủy từ `core.async.timer` (`sleep_ms(...).await` / `sleep(...).await`) để luồng bộ thực thi không bị chặn.

---

## Chuỗi định dạng (`f"..."`) {#format-strings-f}

Verum cung cấp các hằng định dạng hạng nhất `f"..."` (và chuỗi thô nhiều dòng `f"""..."""`) có các biểu thức nội suy `{expr}` được phân tích cú pháp và kiểm tra kiểu trực tiếp. Xem [Hằng gắn thẻ](/vi/docs/language/tagged-literals) để biết đầy đủ cú pháp hằng.

Đặc tả định dạng nằm sau dấu hai chấm bên trong `{...}`:

```verum
f"{value:04}"                 // pad with zeros to width 4
f"{price:.2}"                 // 2 decimal places
f"{p:>10}"                    // right-align, width 10
f"{msg:^.20}"                 // center, truncate to 20
f"{bytes:#x}"                 // hex with 0x prefix
f"{value:?}"                  // debug form
```

Ngôn ngữ thu gọn của đặc tả định dạng:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Cấu trúc ngôn ngữ không dùng macro {#macro-less-language-constructs}

Một số cấu trúc vốn là macro trong các ngôn ngữ khác lại là dạng ngữ pháp bản địa hoặc hàm thời điểm biên dịch tiền tố `@` trong Verum:

| Nhu cầu | Cú pháp Verum | Loại |
|---|---|---|
| Chuỗi được định dạng | `f"x = {x}, y = {y}"` | Hằng chuỗi định dạng |
| Vị từ mẫu | `value is Some(x)` | Biểu thức so sánh `is` |
| Ghép kênh bất đồng bộ | `select { a = f1.await => ..., b = f2.await => ... }` | Biểu thức `select` |
| Đồng thời có cấu trúc | `nursery { spawn task_a(); spawn task_b(); }` | Biểu thức `nursery` |
| Hằng mảng / tập hợp | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Hằng & hàm khởi tạo |
| Hàm meta thời điểm biên dịch | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Hàm meta tiền tố `@` (`verum_ast::meta_fn::REGISTRY`) |
| Thuộc tính bố cục & định danh thời điểm biên dịch | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Thuộc tính kiểu |

Các lời gọi `@name(...)` ở vị trí biểu thức được kiểm tra hợp lệ dựa trên `verum_ast::meta_fn::REGISTRY` (cộng với không gian tên mở `@builtin_*`). Các tên phản xạ dành riêng có trạng thái `Status::Unimplemented` (như `@type_name`, `@type_fields`, `@type_of`, và `@size_of`) bị từ chối với mã `E0442` thay vì âm thầm trả về `nil`; hãy dùng các thuộc tính kiểu (`T.name`, `T.size`, `T.alignment`, `T.id`) để thay thế.

---

## Xem thêm {#see-also}

- **[Hàm Meta](/vi/docs/reference/meta-functions)** — các hàm tương ứng tại thời điểm biên dịch mang tiền tố `@` (`@const`, `@cfg`, `@stringify`, `@concat`, `@file`, `@line`) và bảng trạng thái đầy đủ của `meta_fn::REGISTRY`.
- **[Bất đồng bộ & Đồng thời](/vi/docs/language/async-concurrency)** — `select`, `nursery`, `spawn` và `core.async`.
- **[Hằng gắn thẻ](/vi/docs/language/tagged-literals)** — `f"..."` và các hằng gắn thẻ (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Ngữ pháp (EBNF)](/vi/docs/reference/grammar-ebnf)** — đặc tả cú pháp đầy đủ.