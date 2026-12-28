---
sidebar_position: 9
title: "Hàm meta"
description: "Bảng đăng ký đầy đủ các hàm thời điểm biên dịch có tiền tố @ và các nguyên thủy trình biên dịch ở vị trí biểu thức."
locale: "vi"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/vi/docs/reference/meta-functions"
---

# Hàm meta {#meta-functions}

Verum sử dụng tiền tố `@` một cách nhất quán cho các cấu trúc thời điểm biên dịch
và nội tại trình biên dịch: thuộc tính khai báo (`@derive(Clone)`), macro do người dùng
định nghĩa (`@sql_query("...")`), và các **hàm meta** ở vị trí biểu thức được
tài liệu hóa tại đây. Không có hậu tố `!` kiểu Rust tồn tại ở bất kỳ đâu trong ngôn ngữ.

Trình biên dịch kiểm chứng mọi lời gọi `@name(...)` ở vị trí biểu thức dựa trên một
bảng đăng ký có thẩm quyền duy nhất (`crates/verum_ast/src/meta_fn.rs::REGISTRY`),
được dùng chung bởi trình phân tích cú pháp (`verum_fast_parser`), trình kiểm tra kiểu (`verum_types`), và
bộ sinh mã VBC (`verum_vbc`).

## Mô hình tư duy và ngữ pháp {#mental-model-and-grammar}

Ngữ pháp liệt kê trực tiếp hai mươi mốt tên hàm meta cốt lõi dưới
`meta_function_name`; các dạng ở vị trí biểu thức đã đăng ký còn lại đi vào
vị trí biểu thức thông qua `meta_call`:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Một ví dụ tối giản kết hợp cấu hình thời điểm biên dịch, chuỗi hóa token,
và các phép toán số đa hình:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Thực thi quy tắc bảng đăng ký và chẩn đoán lỗi {#registry-enforcement-and-diagnostics}

Mọi `@name(...)` ở vị trí biểu thức đều được kiểm tra với
`verum_ast::meta_fn::REGISTRY` (cộng thêm không gian tên mở `@builtin_*`) trước khi
suy luận kiểu gán kiểu kết quả. Không có gì âm thầm lọt xuống thành `Unit`
hay `nil`.

| Mã | Điều kiện | Ví dụ |
|----|-----------|-------|
| `E0410` | Hàm meta không xác định (lỗi biên dịch cứng): `@name` không có trong `verum_ast::meta_fn::REGISTRY`, không nằm trong `@builtin_*`, cũng không phải khai báo `meta` trong phạm vi. Bao gồm gợi ý "có phải bạn muốn nói" khi khoảng cách chỉnh sửa trong phạm vi 3. | `@zzznotathing(1)` |
| `E0441` | `@name` khớp với một macro `meta` được khai báo trong mô-đun, nhưng việc mở rộng macro ở cấp biểu thức chưa được hạ tầng hóa (lowered). | `@my_macro(1)` |
| `E0442` | `@name` được đăng ký với `Status::Unimplemented` (được ngôn ngữ dành riêng, chưa có bước hạ tầng hóa nào tồn tại). Bị từ chối đích danh thay vì trả về `nil`. | `@type_name(Int)` |
| `E0443` | Số lượng đối số vi phạm hợp đồng `Arity` đã đăng ký (`Exact`, `Range`, hoặc `AtLeast`). | `@abs(1, 2, 3)` hoặc `@abs()` |
| `E0444` | Loại đối số vi phạm hợp đồng `ArgKind` đã đăng ký (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), hoặc một điểm đánh dấu kiểu lập phương (cubical) bị dùng ở vị trí giá trị. | `@sqrt("text")` hoặc `@intrinsic(foo)` |
| `E0445` | Chẩn đoán thời điểm biên dịch do chính lời gọi `@error("...")` của chương trình phát ra. | `@error("unsupported target")` |
| `E0446` | Hàm meta có số lượng đối số khác không được gọi trần không có ngoặc đơn (không thể truyền như giá trị hạng nhất; hãy bọc trong lambda). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Viết trần @name so với @name()"}

Các hàm meta không đối số (`@file`, `@line`, `@column`, `@module`, `@function`,
`@builtin_i0`, `@builtin_i1`) có thể được viết có hoặc không có ngoặc đơn:
`@file` và `@file()` là giống hệt nhau.

Các hàm meta có số đối số chính xác khác không không thể truyền trần như giá trị
hàm. Hãy bọc chúng trong một lambda:

```verum
// Bị từ chối với E0446:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Hợp lệ:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Định giá thời điểm biên dịch và khoảng lập phương {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Số đối số:** `AtLeast(1)` (`[Any]`) · **Danh sách ngữ pháp:** có · **Trạng thái:** Đã triển khai

Ép buộc định giá thời điểm biên dịch cho một biểu thức trong các ngữ cảnh yêu cầu
định giá hằng (ví dụ: kích thước mảng hoặc khai báo hằng số).
`@const` đòi hỏi hạ tầng hóa giá trị ở thời điểm biên dịch; biểu thức nào không thể
hiện thực hóa trước khi sinh mã VBC sẽ bị từ chối.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Các nguyên thủy khoảng lập phương {#cubical-interval-primitives}

Sáu phép toán khoảng đã đăng ký được thực thi trong nhân kiểu lập phương với
các toán hạng `Interval` đã kiểm tra:

| Hàm | Số đối số | Đối số | Trả về | Trạng thái |
|-----|-----------|--------|--------|------------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Đã triển khai |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Đã triển khai |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Đã triển khai |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Đã triển khai |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Đã triển khai |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Đã triển khai |

- `@builtin_i0` và `@builtin_i1` tạo ra các đầu mút khoảng `0` và `1`.
- `@builtin_interval_rev(i)` tính phép đảo đầu mút (`1 - i`).
- `@builtin_interval_meet(i, j)` và `@builtin_interval_join(i, j)` tính phép
  gặp (`i ∧ j`) và hợp (`i ∨ j`) trên dàn De Morgan.
- `@builtin_interval_eq(i, j)` so sánh bằng hai hạng tử khoảng.

### `Glue` trên mặt rỗng {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` xây dựng một giá trị kiểu `Glue<A>(@builtin_i0, family, evidence)`. Hãy truyền trực tiếp đầu mút nguyên thủy. Một biến tên là `i0` không thể xác lập rằng mặt đó rỗng. Trình biên dịch kiểm tra `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (trong đó `core.math.hott.I` là bí danh thư viện chuẩn của `Interval`), và `base: A`. Không có các mặt tường (walls) trên mặt này, nên không có ánh xạ tương đương nào chạy.

Các phép chiếu lặp lại có thể trả về cùng một giá trị cơ sở `base`. Để bảo toàn quyền sở hữu, `@builtin_glue_empty` từ chối một `base` tuyến tính (affine) hoặc một phép mượn độc quyền với mã lỗi `E405`.

`@builtin_unglue(g)` trả về giá trị cơ sở toàn cục kiểu `A` được lưu trong giá trị đã kiểm tra `g`. Việc truyền một giá trị nằm ngoài `Glue` sẽ làm phát sinh `E0444`. Quy tắc thời điểm chạy này không xây dựng đồ thị trên các mặt khác rỗng hoặc chấp nhận các hạng tử `Glue` chưa kiểm tra trong nhân.

### Không gian tên mở `@builtin_*` {#the-open-builtin-namespace}

Không gian tên `@builtin_*` bao gồm các phép toán khoảng và `Glue` đã đăng ký ở trên. Với những tên chưa có mục nhập trong `REGISTRY`, trình biên dịch sử dụng khai báo trong thư viện chuẩn và bất kỳ quy tắc định kiểu chuyên biệt nào. Các phép toán lập phương sau đây có quy tắc riêng của chúng.

- `@builtin_hcomp(phi, walls, base)` — hợp thành đồng nhất trên một phạm vi
  khoảng `phi: Interval`, họ mặt tường `Interval -> A`, và bằng chứng cơ sở `base: A`
  (3 đối số).
- `@builtin_path_app(p, i)` — áp dụng một đường dẫn lập phương `Path` `p` tại `i: Interval`
  (2 đối số).
- `@builtin_transport(p, x)` — vận chuyển `x` dọc theo một đường dẫn các kiểu `p`
  (2 đối số).

Việc sử dụng một điểm đánh dấu **kiểu** lập phương (như một đích bí danh
`@builtin_*` ở cấp kiểu) ở vị trí giá trị sẽ bị từ chối với mã `E0444`.

## Chẩn đoán thời điểm biên dịch {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Số đối số:** `Exact(1)` (`[TextLiteral]`) · **Danh sách ngữ pháp:** có · **Trạng thái:** Đã triển khai

Phát ra lỗi thời điểm biên dịch (`E0445`) mang thông điệp chuỗi chữ nguyên bản và hủy
quá trình biên dịch. Đối số bắt buộc phải là một chuỗi văn bản nguyên bản (`TextLiteral`, ngược lại sẽ báo `E0444`).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Số đối số:** `Exact(1)` (`[TextLiteral]`) · **Danh sách ngữ pháp:** có · **Trạng thái:** Đã triển khai

Phát ra cảnh báo thời điểm biên dịch mang thông điệp chuỗi chữ nguyên bản và tiếp tục
biên dịch, định giá thành `()`. Đối số bắt buộc phải là một chuỗi văn bản nguyên bản.

```verum
@warning("deprecated configuration flag enabled");
```

## Thao tác với token {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Số đối số:** `Exact(1)` (`[Any]`) · **Danh sách ngữ pháp:** có · **Trạng thái:** Đã triển khai

Trả về văn bản mã nguồn đã định dạng của `expr` dưới dạng hằng `Text` tại thời điểm biên dịch
mà không định giá `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Số đối số:** `AtLeast(0)` (`[Any]`) · **Danh sách ngữ pháp:** có · **Trạng thái:** Đã triển khai

Gộp không hoặc nhiều đối số nguyên bản thành một hằng `Text` duy nhất tại thời điểm
biên dịch. `@concat()` không có đối số là hợp lệ và định giá thành chuỗi rỗng
`""`. Các đối số không phải giá trị nguyên bản bị từ chối tại thời điểm hạ tầng hóa.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Cấu hình bản dựng {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Số đối số:** `Exact(1)` (`[CfgPredicate]`) · **Danh sách ngữ pháp:** có · **Trạng thái:** Đã triển khai

Định giá một vị từ cấu hình thời điểm biên dịch thông qua `CfgEvaluator` và
tạo ra một hằng `Bool`. Các dạng vị từ được hỗ trợ:

- Cờ tính năng: `@cfg(feature = "async")`
- Hệ điều hành / kiến trúc / độ rộng con trỏ / thứ tự byte đích: `@cfg(target_os = "linux")`,
  `@cfg(target_arch = "aarch64")`, `@cfg(target_pointer_width = "64")`
- Họ nền tảng / chế độ: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Bộ tổ hợp: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Khi dùng làm thuộc tính khai báo hoặc thuộc tính khối, `@cfg` loại bỏ các mục, phương thức,
nhánh biến thể, trường tải trọng (payload fields), và khối câu lệnh không hoạt động trước khi kiểm tra kiểu. Xem
[Thuộc tính](/vi/docs/language/attributes#conditional-compilation-cfg) và
[Bảng đăng ký thuộc tính](/vi/docs/reference/attribute-registry#conditional-compilation).

## Vị trí mã nguồn {#source-location}

Cả năm hàm meta vị trí mã nguồn đều nhận không đối số (`Exact(0)`), được
liệt kê trong `meta_function_name`, và có thể viết trần (`@file`) hoặc gọi hàm
(`@file()`).

:::caution{title="Kết quả sinh mã hiện tại cho @file, @line và @column"}

`@module()` và `@function()` tạo ra đường dẫn mô-đun bao quanh và tên hàm.
`@line()` và `@column()` hiện định giá thành `0`, còn `@file()`
trả về tiền tố mô-đun bao quanh trong khi vị trí mã nguồn theo từng lời gọi hiện chưa
được truyền xuyên suốt vào quá trình sinh mã VBC.

:::

### `@file()` {#file}

Trả về định danh tệp vị trí mã nguồn hiện tại dưới dạng `Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Trả về số dòng mã nguồn dưới dạng `Int`.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Trả về số cột mã nguồn đánh số từ 1 dưới dạng `Int`.

### `@module()` {#module}

Trả về đường dẫn phân cách bằng dấu chấm của mô-đun hiện tại dưới dạng `Text` (ví dụ
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Trả về tên đơn giản của hàm bao quanh dưới dạng `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Số học {#numeric}

Mười bốn hàm meta số học được hạ tầng hóa trực tiếp thành các lệnh VBC đơn lẻ. Chúng
đi vào vị trí biểu thức thông qua `meta_call`, và mỗi hàm đều được triển khai
với số đối số cố định cùng các kiểm tra đối số kiểu số.

Năm hàm có tính **đa hình trên `Numeric`** (`Int` hoặc `Float`): nếu mọi đối số
đều là `Int`, kết quả là `Int`; nếu bất kỳ đối số nào là `Float`, kết quả được mở rộng
thành `Float`:

| Hàm | Số đối số | Đối số | Trả về | Trạng thái |
|-----|-----------|--------|--------|------------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` hoặc `Float` | Đã triển khai |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` hoặc `Float` | Đã triển khai |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` hoặc `Float` | Đã triển khai |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` hoặc `Float` | Đã triển khai |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` hoặc `Float` | Đã triển khai |

Chín hàm là **đầu vào số thực, đầu ra `Float`** (các đối số nguyên tự ép kiểu):

| Hàm | Số đối số | Đối số | Trả về | Trạng thái |
|-----|-----------|--------|--------|------------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Đã triển khai |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Công thức truy hồi Int đa hình:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Lối thoát hậu phương {#backend-escape-hatches}

Các dạng cấp thấp này nhắm mục tiêu trực tiếp đến VBC, hợp ngữ nội tuyến, LLVM, hoặc MLIR.
Mã ứng dụng nên ưu tiên các hàm thư viện chuẩn thông thường; các tên này
tồn tại chủ yếu cho `core/` và mã hệ thống cấp thấp.

| Hàm | Số đối số | Đối số | Trả về | Trạng thái | Ghi chú |
|-----|-----------|--------|--------|------------|---------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | suy luận từ nội tại | Đã triển khai | Điều phối một hàm nội tại VBC được đặt tên. Đối số đầu tiên phải là chuỗi văn bản nguyên bản (`E0444` đối với định danh trần). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | suy luận theo ngữ cảnh | Đã triển khai | Phát ra một nội tại VBC bằng định danh mã lệnh trần (dùng trong `core/math/`). Đối số đầu tiên phải là một định danh. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Đã triển khai | Câu lệnh hợp ngữ nội tuyến / hàng rào (ví dụ: `@asm("lfence")`). Định giá thành `()` như một lệnh không tác dụng (no-op) trong trình thông dịch tuần tự Tầng 0; phát mã gốc nhắm mục tiêu Tầng 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | suy luận theo ngữ cảnh / `()` | Đã triển khai | Lối thoát hậu phương LLVM ở vị trí biểu thức; định giá thành `()` ở Tầng 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | suy luận theo ngữ cảnh / `()` | Đã triển khai | Thường được viết như một thuộc tính khai báo (`@llvm_only(reason = "...")`); cũng được chấp nhận ở vị trí biểu thức với cùng cách hạ tầng hóa như `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Chưa triển khai** (`E0442`) | Dành riêng; bị từ chối tại thời điểm gọi. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Chưa triển khai** (`E0442`) | Dành riêng; bị từ chối tại thời điểm gọi. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Chưa triển khai** (`E0442`) | Dành riêng; bị từ chối tại thời điểm gọi. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Chưa triển khai** (`E0442`) | Dành riêng; bị từ chối tại thời điểm gọi. |

## Tự phản chiếu thời điểm chạy {#runtime-introspection}

| Hàm | Số đối số | Đối số | Trả về | Trạng thái | Ghi chú |
|-----|-----------|--------|--------|------------|---------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Đã triển khai | Trích xuất chỉ mục thẻ phân biệt của một giá trị kiểu tổng thông qua lệnh VBC `GetTag`. |
| `@has_gpu()` | `Exact(0)` | — | — | **Chưa triển khai** (`E0442`) | Dành riêng; bị từ chối tại thời điểm gọi. |

## Xử lý lỗi và bất đồng bộ {#error-handling-and-async}

| Hàm | Số đối số | Đối số | Trả về | Trạng thái | Ghi chú |
|-----|-----------|--------|--------|------------|---------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Đã triển khai | Định giá `expr` (gọi một bao đóng không đối số nếu được cung cấp) bên trong ranh giới `TryBegin`/`TryEnd` của VBC, trả về `Result.Ok(v)` hoặc `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Đã triển khai | Bắt các vi phạm an toàn bộ nhớ CBGR từ `expr` hoặc từ một bao đóng không đối số dưới dạng `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Đã triển khai | Chạy một biểu thức bất đồng bộ một cách đồng bộ ở Tầng 0 và tạo ra kết quả của nó. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Đã triển khai | Chấp nhận 1 hoặc 2 đối số (được dùng cả làm bổ trợ nursery 1 đối số như `nursery @timeout(100.ms) { ... }` và ở dạng lời gọi 2 đối số); trả về đối số thứ nhất đã được định giá. |

## Bộ nhớ và CBGR {#memory-and-cbgr}

| Hàm | Số đối số | Đối số | Trả về | Trạng thái | Ghi chú |
|-----|-----------|--------|--------|------------|---------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Đã triển khai | Chuyển giao quyền sở hữu `val` và triệt tiêu hàm hủy của nó. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Đã triển khai | Kiểm tra tính đồng nhất tham chiếu/con trỏ (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Đã triển khai | Đọc thế hệ CBGR được mang bởi một tham chiếu. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Đã triển khai | Đọc thế hệ CBGR được lưu trong phần đầu cấp phát (allocation header). |

## Tập hợp và mở bọc {#collections-and-unwrapping}

| Hàm | Số đối số | Đối số | Trả về | Trạng thái | Ghi chú |
|-----|-----------|--------|--------|------------|---------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Đã triển khai | Trích xuất trường tải trọng 0 của một `Maybe<T>` hoặc biến thể mang dữ liệu; hoảng loạn (panic) nếu vắng mặt. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Đã triển khai | Cấp phát một `List<T>` rỗng với gợi ý dung lượng tùy chọn. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Đã triển khai | Cấp phát một `List<Byte>` đóng gói byte rỗng (1 byte mỗi phần tử; mặc định dung lượng 16 khi lược bỏ). |

## Tự phản chiếu kiểu {#type-introspection}

:::caution{title="Được dành riêng và bị từ chối (E0442)"}

Tất cả mười ba hàm meta tự phản chiếu kiểu ở vị trí biểu thức dưới đây đều được
đăng ký trong `verum_ast::meta_fn::REGISTRY` với `Status::Unimplemented`.
Việc gọi bất kỳ hàm nào trong số chúng ở vị trí biểu thức đều bị từ chối với mã `E0442` nêu rõ tên
hàm meta thay vì trả về `nil`:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Đối với kích thước, căn lề, bước nhảy (stride), tên kiểu và ID kiểu, hãy dùng
[Thuộc tính kiểu](/vi/docs/language/type-properties) (`T.size`, `T.alignment`,
`T.stride`, `T.name`, `T.id`). Bên trong các khai báo `meta fn`, hãy dùng
ngữ cảnh meta `TypeInfo` (`core.meta.contexts.TypeInfo`).

:::

Mọi dạng nhận kiểu đều truyền kiểu đó dưới dạng **đối số theo vị trí** trong
ngoặc đơn (`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`), không phải dưới dạng
đối số kiểu tổng quát.

| Hàm | Số đối số | Đối số | Danh sách ngữ pháp | Kiểu trả về dự kiến | Trạng thái |
|-----|-----------|--------|--------------------|---------------------|------------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | có | `Text` (ưu tiên `T.name`) | **Chưa triển khai** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | có | `List<(Text, Type)>` | **Chưa triển khai** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | có | `Type` | **Chưa triển khai** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | có | `List<(Text, Type)>` | **Chưa triển khai** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | có | `List<(Text, Type)>` | **Chưa triển khai** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | có | biểu thức trường | **Chưa triển khai** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | có | `Bool` | **Chưa triển khai** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | có | `Bool` | **Chưa triển khai** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | có | `Bool` | **Chưa triển khai** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | có | `Bool` | **Chưa triển khai** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | không | `Int` (dùng `T.size`) | **Chưa triển khai** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | không | `Int` (dùng `T.alignment`) | **Chưa triển khai** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | không | `Int` (dùng `T.id`) | **Chưa triển khai** (`E0442`) |

### Chữ ký bề mặt dự kiến {#intended-surface-signatures}

- **`@type_name(T)`** — tên chính tắc của `T` dưới dạng `Text` (ví dụ
  `"cog.models.User"`). Tương đương với `T.name`.
- **`@type_of(expr)`** — giá trị kiểu tại thời điểm biên dịch của `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — bộ mô tả trường của một kiểu bản ghi
  theo thứ tự khai báo.
- **`@variants_of(T)`** — bộ mô tả biến thể của một kiểu tổng.
- **`@field_access(instance, "field")`** — truy cập trường tại thời điểm biên dịch theo tên trường
  chuỗi nguyên bản.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — các vị từ phân loại kiểu `Bool`.
- **`@implements(T, P)`** — phép kiểm tra tuân thủ giao thức kiểu `Bool`.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — được thay thế bởi các thuộc tính kiểu
  `T.size`, `T.alignment` và `T.id`.

```verum
// Dạng phản chiếu dự kiến bên trong một meta fn (sử dụng các phương thức của TypeInfo):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Hàm dựng sẵn meta về tài nguyên bản dựng và thông tin dự án {#build-asset-and-project-info-meta-builtins}

:::caution{title="Không nằm trong bảng đăng ký biểu thức @ (E0410 nếu gọi với @)"}

Các hàm trợ giúp tải tài nguyên và đóng dấu phiên bản dưới đây được đăng ký làm
hàm dựng sẵn của trình thông dịch meta thuộc `BuildAssets` và `ProjectInfo`
(`crates/verum_compiler/src/meta/builtins/build_assets.rs` và
`project_info.rs`), **không** nằm trong `verum_ast::meta_fn::REGISTRY`. Việc viết
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()`, hoặc `@project_build_time_ms()` ở vị trí biểu thức
thông thường sẽ thất bại với lỗi biên dịch cứng `E0410`.

Bên trong một `meta fn`, hãy truy cập tài nguyên bản dựng và siêu dữ liệu dự án thông qua
các ngữ cảnh `BuildAssets` và `ProjectInfo` (`core.meta.contexts`).

:::

### Hàm dựng sẵn hộp cát tài nguyên bản dựng (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Mọi đường dẫn đều được phân giải tương đối so với thư mục gốc dự án và các thư mục
tài nguyên đã cấu hình:

- Đường dẫn tuyệt đối (như `/etc/passwd`) bị từ chối trước bất kỳ lời gọi hệ thống tệp nào.
- Duyệt đường dẫn ngược (`..`) thất bại với một lỗi hộp cát (sandbox error).
- Liên kết tượng trưng (symlink) thoát ra ngoài thư mục gốc dự án thất bại ở bước kiểm tra phân giải đường dẫn.
- Đường dẫn là đường dẫn nguyên bản tương đối với dự án và không mở rộng biến môi trường.

| Hàm dựng sẵn | Chữ ký | Mô tả | Trạng thái biểu thức `@` |
|--------------|--------|-------|--------------------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Tải các byte của tệp tương đối với thư mục gốc dự án | `E0410` khi dùng `@embed` (chỉ là hàm dựng sẵn meta) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Khớp đệ quy các tệp dự án theo thứ tự từ điển (độ sâu duyệt tối đa 64; hỗ trợ `*`, `?`, và `**` đứng độc lập) | `E0410` khi dùng `@embed_glob` (chỉ là hàm dựng sẵn meta) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Đọc văn bản UTF-8 tương đối với thư mục gốc dự án | chỉ là hàm dựng sẵn meta |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Phân tích một tệp TOML bảng gốc thành một `Map` tại thời điểm biên dịch | chỉ là hàm dựng sẵn meta |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Phân tích một tệp TOML (`1` đối số trả về `Map<Text, Any>`); với `fn_name` (`2` đối số), gọi `meta fn` của người dùng `fn_name` trên map đó và trả về `Any` (thường là `List<Item>`) | `E0410` khi dùng `@codegen` (chỉ là hàm dựng sẵn meta) |
| `asset_exists(path)` | `(Text) -> Bool` | Kiểm tra xem một đường dẫn tài nguyên có tồn tại hay không | chỉ là hàm dựng sẵn meta |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Liệt kê các mục thư mục dưới thư mục gốc dự án | chỉ là hàm dựng sẵn meta |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Trả về `(size, mtime_ns, is_dir, is_file, is_symlink)` | chỉ là hàm dựng sẵn meta |

### Hàm dựng sẵn đóng dấu phiên bản (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

Đường ống biên dịch điền siêu dữ liệu dự án (phiên bản `Verum.toml`, bản sửa đổi git
và dấu thời gian bản dựng) vào ngữ cảnh meta. Khi không thể thu nhận bản sửa đổi git
hoặc đồng hồ hệ thống (hoặc chưa được điền vào ngữ cảnh meta), `project_git_revision()`
trả về giá trị dự phòng `""` và `project_build_time_ms()` trả về giá trị dự phòng `0`:

| Hàm dựng sẵn | Chữ ký | Giá trị dự phòng | Trạng thái biểu thức `@` |
|--------------|--------|------------------|--------------------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` khi dùng `@version_stamp` (chỉ là hàm dựng sẵn meta) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` khi dùng `@project_git_revision` (chỉ là hàm dựng sẵn meta) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` khi dùng `@project_build_time_ms` (chỉ là hàm dựng sẵn meta) |

## Tóm tắt bảng đăng ký đầy đủ {#complete-registry-summary-all-66-rows-builtin}

Tất cả 68 mục đã đăng ký dưới đây đều khớp nguyên văn với
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (cộng thêm không gian tên mở
`@builtin_*`). Các hàng được đánh dấu **Chưa triển khai** bị từ chối với mã
`E0442` tại thời điểm gọi.

| Hàm meta | Số đối số | Loại đối số | Danh sách ngữ pháp | Trả về | Trạng thái |
|----------|-----------|-------------|--------------------|--------|------------|
| `@const` | `AtLeast(1)` | `[Any]` | có | giá trị của expr | Đã triển khai |
| `@builtin_i0` | `Exact(0)` | `[]` | không | `Interval` | Đã triển khai |
| `@builtin_i1` | `Exact(0)` | `[]` | không | `Interval` | Đã triển khai |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | không | `Interval` | Đã triển khai |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | không | `Interval` | Đã triển khai |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | không | `Interval` | Đã triển khai |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | không | `Bool` | Đã triển khai |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | không | `Glue<A>(@builtin_i0, family, evidence)` | Đã triển khai |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | không | `A` | Đã triển khai |
| `@builtin_*` (không gian tên mở) | theo khai báo | theo khai báo | không | theo khai báo | theo khai báo |
| `@error` | `Exact(1)` | `[TextLiteral]` | có | `!` (`E0445`) | Đã triển khai |
| `@warning` | `Exact(1)` | `[TextLiteral]` | có | `()` | Đã triển khai |
| `@stringify` | `Exact(1)` | `[Any]` | có | `Text` | Đã triển khai |
| `@concat` | `AtLeast(0)` | `[Any]` | có | `Text` | Đã triển khai |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | có | `Bool` | Đã triển khai |
| `@file` | `Exact(0)` | `[]` | có | `Text` | Đã triển khai (tiền tố mô-đun) |
| `@line` | `Exact(0)` | `[]` | có | `Int` | Đã triển khai (trả về `0`) |
| `@column` | `Exact(0)` | `[]` | có | `Int` | Đã triển khai (trả về `0`) |
| `@module` | `Exact(0)` | `[]` | có | `Text` | Đã triển khai |
| `@function` | `Exact(0)` | `[]` | có | `Text` | Đã triển khai |
| `@type_name` | `Exact(1)` | `[TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | có | — | Chưa triển khai (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | có | — | Chưa triển khai (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | có | — | Chưa triển khai (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | không | — (dùng `T.size`) | Chưa triển khai (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | không | — (dùng `T.alignment`) | Chưa triển khai (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | không | — (dùng `T.id`) | Chưa triển khai (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | không | do nội tại định nghĩa | Đã triển khai |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | không | suy luận theo ngữ cảnh | Đã triển khai |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | không | — | Chưa triển khai (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | không | — | Chưa triển khai (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | không | — | Chưa triển khai (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | không | `()` | Đã triển khai |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | không | suy luận theo ngữ cảnh | Đã triển khai |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | không | suy luận theo ngữ cảnh | Đã triển khai |
| `@with_params` | `AtLeast(1)` | `[Any]` | không | — | Chưa triển khai (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | không | `Int` | Đã triển khai |
| `@has_gpu` | `Exact(0)` | `[]` | không | — | Chưa triển khai (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | không | `Int` hoặc `Float` | Đã triển khai |
| `@sqrt` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@sin` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@cos` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@tan` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@log` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@exp` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@floor` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@ceil` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@round` | `Exact(1)` | `[Float]` | không | `Float` | Đã triển khai |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | không | `Int` hoặc `Float` | Đã triển khai |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | không | `Int` hoặc `Float` | Đã triển khai |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | không | `Int` hoặc `Float` | Đã triển khai |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | không | `Int` hoặc `Float` | Đã triển khai |
| `@catch` | `Exact(1)` | `[Any]` | không | `Result<T, E>` | Đã triển khai |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | không | `Result<T, E>` | Đã triển khai |
| `@block_on` | `Exact(1)` | `[Any]` | không | `T` | Đã triển khai |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | không | `T` | Đã triển khai |
| `@forget` | `Exact(1)` | `[Any]` | không | `()` | Đã triển khai |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | không | `Bool` | Đã triển khai |
| `@get_generation` | `Exact(1)` | `[Any]` | không | `Int` | Đã triển khai |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | không | `Int` | Đã triển khai |
| `@unwrap` | `Exact(1)` | `[Any]` | không | `T` | Đã triển khai |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | không | `List<T>` | Đã triển khai |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | không | `List<Byte>` | Đã triển khai |

## Xem thêm {#see-also}

- **[Thuộc tính](/vi/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, và các quy tắc thuộc tính khai báo.
- **[Bảng đăng ký thuộc tính](/vi/docs/reference/attribute-registry)** — mọi
  thuộc tính khai báo đã đăng ký kèm đối tượng đích và ngữ nghĩa.
- **[Siêu lập trình](/vi/docs/language/meta/overview)** — `meta fn`,
  `quote`, và macro theo giai đoạn.
- **[Hàm tích hợp sẵn](/vi/docs/reference/builtins)** — các hàm tương ứng ở thời điểm chạy
  (`print`, `assert`, `panic`).
- **[Thuộc tính kiểu](/vi/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride`, và `T.id`.
