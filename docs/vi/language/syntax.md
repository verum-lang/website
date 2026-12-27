---
sidebar_position: 2
title: "Cú pháp"
description: "Toàn bộ bề mặt từ vựng và cú pháp của Verum."
locale: "vi"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/vi/docs/language/syntax"
---

# Cú pháp {#syntax}

Cú pháp cụ thể của Verum được định nghĩa trong [tham chiếu ngữ pháp](/vi/docs/reference/grammar-ebnf). Trang này là phần giới thiệu thân thiện với người đọc, nằm dưới ngữ pháp EBNF một tầng và trên các trang tham chiếu từng tính năng một tầng.

Nếu bạn chuyển từ Rust, TypeScript, Go hoặc C++, hãy bắt đầu với **[Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model)** để xem bảng đối chiếu song song các quy ước bề mặt chính:

- **Một dạng kiểu duy nhất**: `type Name is ...;` định nghĩa kiểu bản ghi, kiểu tổng, kiểu mới (newtype), bí danh, tinh chỉnh và giao thức.
- **Dấu chấm ở mọi nơi**: `.` phân tách mô-đun, kiểu, biến thể và mục liên kết — Verum không bao giờ dùng `::`.
- **`@` cho thời điểm biên dịch, không bao giờ dùng `!`**: thuộc tính (`@derive(...)`), siêu hàm (`@cfg(...)`) và macro (`@sql_query(...)`) dùng `@`; các hàm tích hợp (`print(...)`, `assert(...)`, `panic(...)`) là lời gọi thông thường.
- **Khối định hướng biểu thức**: `if`, `match`, `loop` và `{ ... }` tạo ra giá trị; dấu `;` ở cuối loại bỏ giá trị của khối về `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Bảng tra cứu nhanh cú pháp {#syntax-quick-reference}

| Cấu trúc | Cú pháp Verum | Ghi chú |
|---|---|---|
| Bản ghi (struct) | `type Point is { x: Float, y: Float };` | Dấu chấm phẩy kết thúc khai báo `type` |
| Kiểu tổng (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Định danh bằng dấu `.` (`Result.Ok(v)`) |
| Giao thức (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Triển khai qua `implement Show for T { ... }` |
| Kiểu mới & tinh chỉnh | `type Port is Int { 1 <= self && self <= 65535 };` | Kiểm tra tĩnh hoặc qua SMT |
| Nhập mô-đun | `mount core.collections.{List, Map};` | Dùng dấu chấm ở mọi nơi — không bao giờ dùng `::` |
| Chuỗi định dạng | `f"x={x}, y={y:.2}"` | Không có macro `format!` |
| Hàm tích hợp & macro | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` cho thời điểm biên dịch; không bao giờ dùng `!` |
| Kiểm tra mẫu | `val is Maybe.Some(x)` | Thay thế `matches!` |

## Cấu trúc từ vựng {#lexical-structure}

### Từ khóa {#keywords}

Verum giữ tập từ vựng dành riêng cốt lõi ở mức tối thiểu: chỉ có **3 từ khóa cốt lõi** được dành riêng vô điều kiện trên toàn bộ ngữ pháp:

```
let   fn   is
```

Ngoài ra, **51 từ khóa khác** bị từ chối ở vị trí ràng buộc (`let <name> = ...`, tham số hàm và ràng buộc mẫu) — bao gồm các từ điều khiển luồng (`if`, `else`, `match`, `for`, `while`, `loop`, `return`, `break`, `continue`), các từ khai báo và bổ nghĩa (`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`, `public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`), và các literal boolean (`true`, `false`).

Các từ khóa còn lại mang tính **theo ngữ cảnh** — chúng đóng vai trò từ khóa chỉ tại nơi ngữ pháp kỳ vọng và làm định danh thông thường ở những nơi khác. Ví dụ, `protocol` giới thiệu một giao thức trong `type Show is protocol { ... };` và là tên biến thông thường trong `let protocol = "https";`.

Các nhóm từ khóa (xem **[Từ khóa](/vi/docs/reference/keywords)** để xem bảng phân tích quy chuẩn đầy đủ của 3 từ khóa dành riêng cốt lõi, 51 từ khóa bị từ chối ở vị trí ràng buộc, và tất cả các từ khóa theo ngữ cảnh):

| Nhóm                 | Thành viên tiêu biểu                                                                 |
|----------------------|--------------------------------------------------------------------------------------|
| **Dành riêng cốt lõi** | `let`, `fn`, `is`                                                                  |
| **Chính**            | `type`, `where`, `using`                                                             |
| **Điều khiển**       | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in`   |
| **Bất đồng bộ & lỗi** | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Bổ nghĩa**         | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Phạm vi hiển thị** | `public`, `pub`, `internal`, `protected`, `private`                                  |
| **Mô-đun & ngữ cảnh** | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Hợp đồng**         | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`                    |
| **Chứng minh**       | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Kiểu dữ liệu**     | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Giá trị**          | `true`, `false`                                                                      |

Verum không có từ khóa hay literal `null`; sự vắng mặt được biểu diễn bằng `Maybe.None`. Danh sách liệt kê đầy đủ mang tính quy chuẩn nằm tại **[Từ khóa](/vi/docs/reference/keywords)**.

### Định danh {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Định danh là chuỗi các chữ cái Unicode, chữ số và dấu gạch dưới, bắt đầu bằng một chữ cái hoặc dấu gạch dưới. Tên kiểu và hàm tạo theo quy ước dùng `UpperCamelCase`; hàm và biến dùng `snake_case`; hằng số dùng `SCREAMING_SNAKE_CASE`. Các quy ước này không bị trình biên dịch cưỡng chế.

### Literal số học {#numeric-literals}

Literal số nguyên và dấu phẩy động có thể chứa dấu gạch dưới để phân tách chữ số và hậu tố kiểu tùy chọn.

```verum
42             // Int (mặc định, có dấu 64-bit)
42i32          // Int32
42u64          // UInt64
1_000_000      // dấu gạch dưới phân tách
0xFF           // thập lục phân
0o77           // bát phân
0b1010         // nhị phân
0xDEAD_BEEF    // thập lục phân có dấu phân tách
0xFF_u8        // thập lục phân có hậu tố (gạch dưới tách chữ số hex khỏi hậu tố)

3.14           // Float (mặc định, Float64)
3.14f32        // Float32
2.7e-3         // ký pháp khoa học
1.5e10f64      // Float64 tường minh
```

Literal số nguyên thập phân, nhị phân và bát phân chấp nhận hậu tố trực tiếp (`42u64`, `0b1010u8`) hoặc hậu tố ngăn cách bằng gạch dưới (`42_u64`). Literal thập lục phân yêu cầu dấu gạch dưới trước hậu tố (`0xFF_u8`) để các chữ số hex `a–f` không bị nhập nhằng.

Hậu tố số nguyên:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Hậu tố dấu phẩy động:

```
f32  f64
```

### Literal chuỗi {#string-literals}

Bốn dạng:

```verum
"hello"                           // chuỗi thường, có xử lý chuỗi thoát
"""raw
multiline
no \n escapes"""                  // chuỗi thô nhiều dòng

b"bytes only, ASCII"              // chuỗi byte — tạo ra &[Byte]
f"interpolated {expr}"            // literal định dạng — tạo ra Text
```

Literal chuỗi byte tạo ra các giá trị `&[Byte]` bất biến. Độ dài của chúng bao gồm cả các byte 0 nhúng bên trong. Một chuỗi thoát `\xNN` mã hóa một byte. Khai báo ràng buộc khả biến cho phép thay thế tham chiếu trong khi vẫn bảo toàn vùng lưu trữ chỉ đọc của literal.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` là một **phép khử đường cú pháp tại thời điểm biên dịch** (compile-time desugar) viết lại thành literal chuỗi nội suy và dùng chung đường ống hạ bậc với `f"…"`. Cả hai dạng đều tạo ra một giá trị `Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (bộ chỉ định bị loại bỏ)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Các dạng giữ chỗ được hỗ trợ trong `format`:

| Dạng         | Ý nghĩa                                      |
|--------------|----------------------------------------------|
| `{}`         | ghép theo vị trí ẩn danh                     |
| `{:spec}`    | ẩn danh kèm bộ chỉ định (bộ chỉ định bị bỏ)  |
| `{{` / `}}`  | ký tự `{` / `}` nguyên văn đã thoát          |

Các giữ chỗ theo vị trí (`{0}`) và theo tên (`{x}`) **không** được hỗ trợ bởi phép khử đường `format(...)`. Hãy dùng trực tiếp `f"{x}"` cho các phép ghép theo tên.

Quy tắc số lượng đối số (arity): số lượng giữ chỗ `{…}` phải bằng số đối số được cung cấp sau `fmt`. Sự không khớp giữ nguyên lời gọi không đổi, và trình kiểm tra kiểu báo lỗi `undefined function: format`.

### Bộ chỉ định định dạng trong `f"…"` {#format-specifiers-in-f}

Khác với phép khử đường `format(...)` ở trên — vốn bỏ qua các bộ chỉ định — một **literal f-string kết xuất** chúng. Các dạng sau được áp dụng cho giá trị được nội suy:

| Bộ chỉ định      | Tác dụng                           | Ví dụ → đầu ra           |
|------------------|------------------------------------|--------------------------|
| `{:?}`           | Biểu diễn gỡ lỗi (Debug)           | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}`  | Thập lục phân, thường / hoa        | `f"{255:x}"` → `ff`      |
| `{:b}`           | Nhị phân                           | `f"{5:b}"` → `101`       |
| `{:o}`           | Bát phân                           | `f"{8:o}"` → `10`        |
| `{:N}`           | Độ rộng tối thiểu `N`              | `f"[{42:6}]"` → `[    42]` |
| `{:0N}`          | Độ rộng đệm số 0                   | `f"{42:06}"` → `000042`  |
| `{:<N}` / `{:>N}` | Căn lề trái / phải                | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}`          | Căn giữa                           | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}`          | Độ chính xác số thực (`N` chữ số thập phân) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}`           | Dấu tường minh                     | `f"{42:+}"` → `+42`      |

Các số mặc định căn phải; `<`, `>`, và `^` ghi đè căn lề. Độ chính xác và độ rộng có thể kết hợp (`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` được chấp nhận nhưng bị bỏ qua"}
`f"{31415.9:e}"` in ra `31415.9`, không phải `3.14159e4` — bộ chỉ định được phân tích cú pháp rồi bỏ qua thay vì bị từ chối, do đó chương trình yêu cầu ký pháp khoa học sẽ nhận được đầu ra thập phân thông thường mà không có thông báo chẩn đoán nào. Các giao thức `LowerExp` và `UpperExp` có tồn tại trong `core/text/format.vr` nhưng phần hạ bậc bộ chỉ định định dạng chưa điều phối tới chúng.
:::

Chuỗi thô nhiều dòng (`"""..."""`) không xử lý chuỗi thoát và không nội suy. Các dấu `"` và `""` nhúng bên trong không cần thoát; một chuỗi ba dấu `"` liên tiếp trở lên sẽ đóng literal, và mọi dấu nháy thừa vượt quá `"""` đóng sẽ được giữ lại làm các dấu nháy kép nguyên văn ở cuối:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 dấu nháy đóng -> 1 literal " + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 dấu nháy đóng -> 2 literal "" + """)
```

Đối với chuỗi nhiều dòng có nội suy, hãy dùng `f"""..."""` (với các phép ghép `{expr}` và các đoạn literal thô) hoặc literal gắn thẻ nhiều dòng như `sql#"""..."""` (hỗ trợ nội suy `${expr}`).

### Literal gắn thẻ {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Literal gắn thẻ mang một thẻ miền (domain tag) gán một kiểu định danh (`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`, `ShellCommand`, …) thay vì `Text` thông thường. Trong đường ống CLI mặc định, `json#` và `sh#` được kiểm tra cấu trúc tại thời điểm phân tích cú pháp và `sh#` hạ bậc trực tiếp thành `ShellCommand`; quá trình phân tích nội dung đầy đủ tại thời điểm biên dịch thông qua `LiteralRegistry` chạy trong `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`). Xem **[Literal gắn thẻ](/vi/docs/language/tagged-literals)** để biết danh mục đầy đủ và các ranh giới kiểm chứng hiện tại.

### Literal ký tự {#character-literals}

```verum
'a'          // giá trị vô hướng Unicode đơn giản
'\n'         // chuỗi thoát
'\\'         // dấu gạch chéo ngược
'\''         // dấu nháy đơn
'\x7F'       // byte thập lục phân
'\u{1F600}'  // giá trị vô hướng Unicode theo điểm mã hex
```

Literal ký tự đơn dạng byte dùng tiền tố `b` (`b'a'`, `b'\n'`, `b'\x41'`) và có kiểu `Byte`.

### Chuỗi thoát {#escape-sequences}

| Chuỗi thoát   | Ý nghĩa               |
|---------------|-----------------------|
| `\n`          | xuống dòng            |
| `\r`          | về đầu dòng           |
| `\t`          | tab                   |
| `\0`          | byte null             |
| `\a`          | chuông                |
| `\b`          | xóa lùi               |
| `\f`          | ngắt trang            |
| `\v`          | tab dọc               |
| `\\`          | gạch chéo ngược       |
| `\'`          | nháy đơn              |
| `\"`          | nháy kép              |
| `\xNN`        | byte thập lục phân    |
| `\u{NN..NN}`  | điểm mã Unicode       |

Chuỗi thoát được xử lý trong `"..."` và `f"..."` nhưng **không** xử lý trong `"""..."""`, `f"""..."""`, hoặc literal gắn thẻ thô (`tag#"""..."""`).

### Literal boolean {#boolean-literals}

```verum
true   false
```

### Literal thích ứng ngữ cảnh {#context-adaptive-literals}

Literal màu hex có cú pháp literal độc lập chuyên biệt:

```verum
#FF0000             // màu hex (RGB — 6 chữ số hex)
#FF0000FF           // màu hex (RGBA — 8 chữ số hex)
```

Literal màu hex nhận 6 (RGB) hoặc 8 (RGBA) chữ số hex và không có hậu tố kiểu.
Các dạng ký hiệu đầu (sigil) khác thuộc về những ngữ cảnh cú pháp cụ thể thay vì
là literal độc lập: `@name(...)` triệu gọi một siêu hàm (meta-function) ở thời điểm
biên dịch (tên không xác định gây lỗi `E0410`), còn `$ident` / `${expr}` là các
phép nối tầng (staging splice) chỉ hợp lệ bên trong thân `quote { ... }` / `meta`
(lỗi `M401` khi dùng bên ngoài).

### Chú thích {#comments}

```verum
// chú thích dòng
/* chú thích khối /* hỗ trợ chú thích khối lồng nhau */ */
/// chú thích tài liệu — gắn với mục theo sau
//! chú thích tài liệu bên trong — gắn với mục bao quanh
```

Chú thích khối (`/* ... */`) **lồng nhau sạch sẽ** ở độ sâu tùy ý, nên bạn có thể chú thích hóa các vùng vốn đã chứa chú thích khối.

### Toán tử {#operators}

Bảng độ ưu tiên đầy đủ và nạp chồng qua giao thức nằm tại **[Toán tử](/vi/docs/reference/operators)**. Các họ chính:

| Họ toán tử          | Các toán tử                                                      |
|---------------------|------------------------------------------------------------------|
| Số học              | `+` `-` `*` `/` `%` `**`                                         |
| So sánh             | `==` `!=` `<` `>` `<=` `>=`                                      |
| Logic               | `&&` `\|\|` `!`                                                  |
| Theo bit            | `&` `\|` `^` `<<` `>>` `~`                                       |
| Gán                 | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=`         |
| Khoảng              | `..` `..=`                                                       |
| Đường ống (Pipe)    | `\|>`                                                            |
| Mũi tên             | `->` `=>`                                                        |
| Đặc tả              | `implies` `<->`                                                  |
| Tùy chọn            | `?.` `??` `?`                                                    |
| Đường dẫn / thành viên | `.`                                                           |

Verum sử dụng `.` thống nhất cho đường dẫn mô-đun, mục liên kết, hàm tạo biến thể, truy cập trường và lời gọi phương thức — không bao giờ dùng `::`.

Các toán tử đặc biệt có hành vi giống từ khóa:

- `is` — kiểm tra mẫu và kiểu (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — chuyển đổi / ép kiểu (`x as Int`, `x as &T`).
- `in` — kiểm tra thuộc tập hợp (`k in keys`) và lặp vòng lặp / lượng từ.
- `.await` — chờ future (`fut.await`).

## Mục cấp cao nhất {#top-level-items}

Một tệp (mô-đun) là một chuỗi các mục (item). Một **mục** là bất kỳ thành phần nào sau đây:

```verum
mount core.io;                                           // nhập khẩu (mô-đun thư viện chuẩn)
public type Color is Red | Green | Blue;                 // định nghĩa kiểu
public const MAX: Int = 1024;                            // hằng số
public static mut LOG_LEVEL: Int = 0;                    // biến tĩnh khả biến
module net { /* mô-đun lồng nhau */ }                    // mô-đun con
fn main() { /* … */ }                                    // hàm
implement Display for Color { /* … */ }                  // triển khai giao thức
context Database { /* … */ }                             // định nghĩa ngữ cảnh
layer AppLayer { provide Database = Pool.new(); }        // tầng ngữ cảnh
type Serializable is protocol { /* … */ };               // giao thức (dưới dạng một loại kiểu)
extern "C" { fn c_fn(x: Int) -> Int; }                   // khối FFI extern
ffi OpenSSL extends Crypto { /* … */ }                   // ranh giới FFI
pattern Even(n: Int) -> Bool = n % 2 == 0;               // mẫu chủ động (active pattern)
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // siêu hàm (meta function)
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // định lý
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // tiên đề khuôn khổ
@verify(formal) fn critical() { /* … */ }                // mục có gắn thuộc tính
```

### Phạm vi hiển thị {#visibility}

`public` là từ khóa bổ nghĩa phạm vi hiển thị chuẩn (`pub` cũng được chấp nhận như dạng viết tắt tương đương). Bộ kiểm tra truy cập mô-đun phân biệt các dạng này khi một khai báo đi tới nó:

- `public` — hiển thị với mọi mô-đun.
- `public(cog)` — hiển thị bên trong cùng một cog.
- `public(super)` — chỉ hiển thị với mô-đun cha trực tiếp.
- `public(in path)` — hiển thị bên trong mô-đun được đặt tên và cây con của nó.
- *(không có)* hoặc `private` — riêng tư trong mô-đun định nghĩa.
- `internal` và `protected` — bị giới hạn trong mô-đun định nghĩa bởi bộ kiểm tra hiện tại. `internal` không phải là bí danh của `public(cog)`; `protected` không cấp quyền truy cập cho các kiểu triển khai hoặc mô-đun con.

Các lệnh nhập nguồn có thể từ chối các khai báo bị hạn chế trước khi các quy tắc này được áp dụng, và một số đường dẫn nạp dự án không bảo toàn các hạn chế của chúng. Xem **[Mô-đun → Phạm vi hiển thị](/vi/docs/language/modules#visibility)** để biết các giới hạn về nhập khẩu và truy cập định danh đầy đủ.

### Thuộc tính trên các mục {#attributes-on-items}

Các mục có thể được đặt tiền tố bằng một hoặc nhiều thuộc tính `@`:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Xem **[Thuộc tính](/vi/docs/language/attributes)** và **[Danh mục thuộc tính](/vi/docs/reference/attribute-registry)**.

## Định hướng biểu thức {#expression-oriented}

Hầu như mọi thứ đều là biểu thức. `if`, `match`, `{}`, `loop` và các cấu trúc điều khiển luồng đều tạo ra giá trị.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Một khối `{ s1; s2; expr }` trả về `expr`. Dấu `;` ở cuối chuyển đổi `expr` thành một câu lệnh có giá trị là `()`.

```verum
fn two() -> Int { 1 + 1 }       // trả về 2
fn unit() -> ()  { 1 + 1; }     // trả về ()
```

### Biểu thức phân kỳ {#divergent-expressions}

Các biểu thức không bao giờ trả về có kiểu `!` (never). Trình biên dịch coi mọi biểu thức đứng sau chúng là không thể chạm tới (unreachable).

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`, `continue` và `throw` đều là biểu thức phân kỳ.

## Câu lệnh {#statements}

```verum
let x = 42;                        // ràng buộc
let (a, b) = pair;                 // ràng buộc giải cấu trúc
let mut counter = 0;               // ràng buộc khả biến
let Some(user) = find(id) else {   // `let else` — phân kỳ khi mẫu thất bại
    return not_found();
};
counter += 1;                      // phép gán
(a, b) = (b, a);                   // phép gán giải cấu trúc
defer cleanup();                   // luôn chạy khi thoát phạm vi
errdefer log_error();              // chỉ chạy khi thoát do lỗi
provide Clock = SystemClock.new(); // cung cấp ngữ cảnh
foo();                             // câu lệnh biểu thức
```

Câu lệnh kết thúc bằng `;` ngoại trừ các biểu thức dạng khối ở vị trí câu lệnh (`if`, `match`, `loop`, `{}`), vốn tự động kết thúc.

### Vị trí mẫu {#pattern-positions}

Mẫu (pattern) xuất hiện trong:

- Các nhánh `match`
- Các ràng buộc `let`
- Tham số hàm
- Các điều kiện canh `if let` / `while let`
- Ràng buộc vòng lặp `for`
- `let else` (có thể bác bỏ — refutable)
- Đích của phép gán giải cấu trúc

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Xem **[Mẫu](/vi/docs/language/patterns)** để biết ngữ pháp đầy đủ.

## Kết thúc dòng và dấu chấm phẩy {#line-endings-and-semicolons}

Dấu chấm phẩy phân tách các câu lệnh. Biểu thức cuối cùng trong một khối là giá trị của khối đó và **không** theo sau bởi `;`. Thêm `;` sẽ biến nó thành một câu lệnh có giá trị là `()`.

```verum
fn two() -> Int { 1 + 1 }          // trả về 2
fn unit() -> ()  { 1 + 1; }        // trả về ()
```

Ký tự xuống dòng không mang ý nghĩa cú pháp — một chương trình Verum không phụ thuộc vào việc câu lệnh nằm trên một dòng hay nhiều dòng.

## Đường dẫn {#paths}

Một **đường dẫn** là chuỗi các định danh phân tách bởi dấu chấm dùng để đặt tên một mục:

| Đường dẫn | Vai trò |
|-----------|---------|
| `core.io.print` | Hàm thư viện chuẩn |
| `core.collections.Map` | Kiểu thư viện chuẩn |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Tiên đề khuôn khổ |
| `self.field` | Thực thể hiện tại hoặc mô-đun hiện tại |
| `super.function` | Mục của mô-đun cha |
| `cog.types.User` | Mục gốc của cog hiện tại |

Các gốc đường dẫn:

- `core` — gốc thư viện chuẩn đi kèm mọi bản cài đặt Verum (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`, `core.security`, …).
- `cog` — gốc của cog (gói) hiện tại.
- `self` — mô-đun hiện tại.
- `super` — mô-đun cha.

## Tổng quát hóa và đối số kiểu {#generics-and-type-arguments}

Tham số kiểu được viết trong dấu ngoặc nhọn sau tên mục:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

Lời gọi với kiểu tường minh sử dụng cùng cặp ngoặc nhọn đó — cả ở vị trí kiểu và làm đối số kiểu tại điểm gọi:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **không có turbofish kiểu Rust**: `::<T>` không phải cú pháp Verum hợp lệ trong [tham chiếu ngữ pháp](/vi/docs/reference/grammar-ebnf). Trình phân tích cú pháp phân giải nhập nhằng giữa `foo<T>(args)` và `foo < T` chỉ bằng nhìn trước (lookahead).

## Mệnh đề ngữ cảnh `using` {#using-context-clauses}

Mệnh đề `using [...]` khai báo các phụ thuộc thời điểm chạy (ngữ cảnh) và theo chuẩn xuất hiện sau kiểu trả về của hàm hoặc kiểu hàm:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Một ngữ cảnh đơn lẻ có thể lược bỏ dấu ngoặc vuông:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

Cú pháp đầy đủ hỗ trợ đặc tả ngữ cảnh **phủ định**, **có điều kiện**, **biến đổi** và **đặt bí danh**:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // phủ định — không được sử dụng
fn maybe_track() using [Analytics if cfg.prod]       // có điều kiện
fn tx() using [Database.transactional()]             // biến đổi
fn dual() using [Database as primary,                // đặt bí danh
                 Database as replica]
```

:::note{title="Ngữ pháp biến đổi ngữ cảnh so với các bộ biến đổi được phân phối sẵn"}
Dạng ngữ cảnh biến đổi được phân tích cú pháp qua `transformed_context = context_path, context_transform, { ... }` với `context_transform = '.', identifier, ['(', [transform_args], ')']` trong ngữ pháp. Vị trí biến đổi chấp nhận bất kỳ định danh nào; những tên như `transactional()` và `scoped()` chỉ minh họa hình dạng ngữ pháp và không phải là các bộ biến đổi tích hợp sẵn được phân phối trong `core/`.
:::

Xem **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)** để biết chi tiết.

## Mệnh đề `where` và hợp đồng {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Các ràng buộc chữ ký và mệnh đề hợp đồng tuân theo bốn dạng riêng biệt:

- **`where T: Bound`** / **`where type U.Item: Bound`** — ràng buộc kiểu tổng quát và kiểu liên kết.
- **`where meta ...`** — bất biến tại thời điểm biên dịch trên các tham số meta tổng quát.
- **`requires` / `ensures` / `decreases` trần** — các mệnh đề hợp đồng trên chữ ký hàm và định lý. Cả biểu thức nối bằng dấu phẩy (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) và các mệnh đề lặp lại trên nhiều dòng đều phân tích cú pháp và hội (conjoin) các vị từ của chúng. `decreases m, n` khai báo một thước đo dừng theo thứ tự từ điển.
- **`where ensures ...`** — dạng viết tắt hậu điều kiện gọn nhẹ (`where ensures result >= 0`, hoặc nối bằng dấu phẩy `where ensures p1, ensures p2`), thuận tiện trên chữ ký một dòng. Tiền điều kiện luôn dùng `requires` trần (`where requires` không phân tích cú pháp được).

Mọi mệnh đề hợp đồng có thể đặt tiền tố `@ghost` cho các đặc tả chỉ dùng cho chứng minh và bị xóa bỏ tại thời điểm chạy, đồng thời các literal hợp đồng `contract#"..."` / `contract#"""..."""` cũng được chấp nhận. Xem **[Kiểm chứng → Hợp đồng](/vi/docs/verification/contracts)** để biết ngữ nghĩa hợp đồng đầy đủ.

## Chú thích và tinh chỉnh {#annotations-and-refinements}

Kiểu và hàm có thể mang các tinh chỉnh (vị từ phải thỏa mãn):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Xem **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)**.

## Phép gán {#assignments}

Phép gán giải cấu trúc tái sử dụng ngữ pháp mẫu. Xem **[Giải cấu trúc](/vi/docs/language/destructuring)** để xem ma trận đầy đủ các dạng.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Những gì trang này lược bỏ {#what-this-page-omits}

Nhiều tính năng có trang tài liệu riêng. Trang này bao phủ bề mặt **cấu trúc** — hình dạng ngữ pháp và quy tắc cho các ký hiệu kết thúc. Ngữ nghĩa và chi tiết:

- Kiểu dữ liệu: **[Kiểu dữ liệu](/vi/docs/language/types)**
- Hàm: **[Hàm](/vi/docs/language/functions)**
- Mẫu: **[Mẫu](/vi/docs/language/patterns)**
- Bộ nhớ: **[Mô hình bộ nhớ](/vi/docs/language/memory-model)** và **[Tham chiếu](/vi/docs/language/references)**
- Bất đồng bộ: **[Bất đồng bộ & Đồng thời](/vi/docs/language/async-concurrency)**
- Ngữ cảnh: **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)**
- Chứng minh: **[DSL Chứng minh](/vi/docs/language/proof-dsl)**

## Xem thêm {#see-also}

- **[Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model)** — bảng đối chiếu cú pháp nhanh từ Rust, TypeScript, Go và C++.
- **[Ngữ pháp (EBNF)](/vi/docs/reference/grammar-ebnf)** — ngữ pháp quy chuẩn.
- **[Từ khóa](/vi/docs/reference/keywords)** — danh sách từ khóa đầy đủ.
- **[Toán tử](/vi/docs/reference/operators)** — bảng độ ưu tiên.
- **[Literal gắn thẻ](/vi/docs/language/tagged-literals)** — danh mục thẻ.
