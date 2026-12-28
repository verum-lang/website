---
sidebar_position: 3
title: "Toán tử"
description: "Bảng toán tử đầy đủ — độ ưu tiên, tính kết hợp và giao thức nạp chồng."
locale: "vi"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/vi/docs/reference/operators"
---

# Toán tử {#operators}

Mọi toán tử trong Verum, phân theo nhóm, kèm độ ưu tiên, tính kết hợp
và giao thức bạn nạp chồng để thay đổi hành vi của toán tử đó.

## Bắt đầu nhanh {#quick-start}

Thử nghiệm độ ưu tiên số học, mặt nạ bit, phép kết hợp rỗng (`??`), và
khoảng đóng (`..=`) trong một ví dụ chạy được:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Bảng độ ưu tiên {#precedence-table}

Từ **chặt nhất** (được định giá trước) đến **lỏng nhất**.

| Độ ưu tiên | Toán tử                                                                         | Tính kết hợp  | Giao thức nạp chồng                          |
|-----------:|---------------------------------------------------------------------------------|---------------|----------------------------------------------|
| 1          | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`                       | trái          | `Index`, `IndexMut`                          |
| 2          | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | tiền tố | `Neg`, `Not`, `Deref` |
| 3          | `as` (ép kiểu)                                                                  | trái          | — (ép kiểu do trình biên dịch kiểm tra)      |
| 4          | `**` (lũy thừa)                                                                 | phải          | — (phép toán số học tích hợp sẵn)            |
| 5          | `*`, `/`, `%`                                                                   | trái          | `Mul`, `Div`, `Rem`                          |
| 6          | `+`, `-`                                                                        | trái          | `Add`, `Sub`                                 |
| 7          | `<<`, `>>`                                                                      | trái          | `Shl`, `Shr`                                 |
| 8          | `&` (AND theo bit)                                                              | trái          | `BitAnd`                                     |
| 9          | `^` (XOR theo bit)                                                              | trái          | `BitXor`                                     |
| 10         | `\|` (OR theo bit)                                                              | trái          | `BitOr`                                      |
| 11         | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`                         | trái          | `Eq` / `PartialEq`, `Ord` / `PartialOrd`     |
| 12         | `&&` (AND logic)                                                                | trái          | đoản mạch (short-circuit)                    |
| 13         | `\|\|` (OR logic)                                                               | trái          | đoản mạch (short-circuit)                    |
| 14         | `..`, `..=` (khoảng)                                                            | trái          | —                                            |
| 15         | `??` (kết hợp rỗng), `->` / `implies`, `=>`, `<->` (kéo theo / tương đương hai chiều) | phải    | —                                            |
| 16         | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`              | phải          | `AddAssign`, `SubAssign`, …                  |
| 17         | `\|>` (đường ống)                                                               | trái          | —                                            |

**Số nhỏ hơn = gắn kết chặt hơn.** `a + b * c` được phân tích cú pháp thành
`a + (b * c)` vì `*` (5) gắn kết chặt hơn `+` (6).

**Khoảng gắn kết chặt hơn `??` và phép kéo theo, trong khi `??` và các
toán tử kéo theo dùng chung mức 15**: `..` / `..=` kết hợp theo chiều trái
ở mức 14, còn `??`, `->` / `implies`, `=>`, và `<->` đều dùng chung
mức 15 kết hợp theo chiều phải (`a ?? b implies c` được nhóm thành
`a ?? (b implies c)`, `a ?? b ?? c` được nhóm thành `a ?? (b ?? c)`, và
`P implies Q implies R` được nhóm thành `P implies (Q implies R)`). Từ
`iff` chỉ được chấp nhận làm quan hệ bước bên trong các chuỗi chứng minh
`calc { ... }`, không phải là toán tử biểu thức tổng quát.

**Ba toán tử theo bit nằm ở ba mức khác nhau, không phải một mức** — `&`
chặt hơn `^`, và `^` chặt hơn `|`, giống như trong C. Do đó `a | b & c` là
`a | (b & c)`, và `diff | a ^ b` tích lũy `a ^ b` vào `diff`
thay vì thực hiện XOR trên `diff | a`.

**Phép so sánh là một mức kết hợp trái duy nhất**, nên `a == b < c`
được nhóm thành `(a == b) < c`. Các phép so sánh nối chuỗi phân tích cú pháp được nhưng sau đó
bị trình kiểm tra kiểu từ chối (một giá trị `Bool` được so sánh với một số); hãy viết
`a < b && b < c` thay thế. `is` và `in` cũng nằm ở mức này.

**Phép gán lấy toàn bộ vế phải**: `x = a ?? b` là
`x = (a ?? b)`. Chỉ có toán tử đường ống `|>` (mức 17) là lỏng hơn, nên
`x = a |> f` được nhóm thành `(x = a) |> f` — hãy đặt ngoặc đơn nếu bạn
muốn truyền giá trị qua đường ống: `x = (a |> f)`.

**Toán tử tiền tố gắn kết chặt hơn `as`**: `-a as Int` là
`(-a) as Int`, và `-2 ** 2` là `(-2) ** 2`.

## Các toán tử có thể nạp chồng {#overloadable-operators}

Triển khai giao thức tương ứng được liệt kê để làm cho một toán tử hoạt động trên kiểu dữ liệu của bạn.

| Toán tử        | Giao thức                | Chữ ký phương thức                                    |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (tương tự cho `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Với `T: Neg<Output = Int>`, `-value` trả về một `Int` ngay cả khi `value`
là một bản ghi kiểu `T`. Một ràng buộc `Neg` kế thừa sẽ cung cấp cùng kiểu kết quả đó.
Một giao thức riêng trên `T` có thể khai báo `Output` riêng của nó.

Các toán tử nhị phân danh định được nhập khẩu (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-`, và
`Ord.cmp` — bao gồm các hàm tạo tổng viết trần và có đối số như
`Device.CPU == Device.CPU`, `GPUBackend.Metal`, và các lớp bọc biến thể tổng quát)
đều được phân giải thông qua chủ sở hữu danh định khai báo chính tắc của toán hạng trên cả
Tầng 0 và Tầng 1 AOT. Một kiểu dữ liệu trùng tên ở mô-đun khác không thể
chiếm quyền triển khai toán tử của mô-đun anh em.

## Ràng buộc đối tượng khả gọi {#closure-protocols}

Verum **không** định nghĩa các giao thức kiểu Rust `Fn` / `FnMut` / `FnOnce`.
Thay vào đó, các hàm bậc cao ràng buộc trực tiếp đối tượng khả gọi bằng
cú pháp kiểu hàm:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Kiểu hàm cũng kết hợp được với `async fn(...) -> ...`, mệnh đề ngữ cảnh
`using [...]`, và bộ gắn kết đa hình bậc 2 (`fn<R>(...) -> ...`).

## Các toán tử không thể nạp chồng {#non-overloadable-operators}

Các toán tử này có ngữ nghĩa cố định:

| Toán tử   | Ý nghĩa                                                 |
|-----------|---------------------------------------------------------|
| `&&`      | AND logic, đoản mạch (bỏ qua vế phải nếu vế trái sai).  |
| `\|\|`    | OR logic, đoản mạch.                                    |
| `**`      | Lũy thừa (phép toán số học tích hợp sẵn; kết hợp theo chiều phải). |
| `=`       | Phép gán.                                               |
| `..`      | Khoảng loại trừ cận trên.                               |
| `..=`     | Khoảng bao gồm cận trên.                                |
| `?`       | Lan truyền `Result.Err` / `Maybe.None`.                 |
| `.await`  | Tạm dừng future.                                        |
| `is`      | Kiểm tra mẫu (`value is Pattern`, `x is Type`).         |
| `as`      | Ép kiểu (`x as Int`, `&x as *mut T`).                   |
| `\|>`     | Đường ống — `a \|> f(args)` khử đường cú pháp thành `f(a, args)`. |
| `??`      | Kết hợp rỗng (null-coalesce) — `a ?? b` = `a.unwrap_or(b)`. |
| `.`       | Truy cập trường / phương thức.                          |
| `?.`      | Xâu chuỗi tùy chọn — `a?.b` = `a.and_then(\|x\| x.b)`.  |
| `..`      | Phần còn lại / cập nhật bản ghi (trong mẫu và biểu thức bản ghi). |
| `@`       | Ràng buộc bí danh mẫu; `x @ Pattern` vừa ràng buộc `x` *vừa* kiểm tra. |
| `->`      | Mũi tên kiểu hàm / kiểu trả về.                         |
| `=>`      | Mũi tên nhánh match / bao đóng / lambda.                |

## Toán tử khoảng {#range-operators}

Cả hai toán tử có cận đều tạo ra một `core.base.iterator.Range<T>`. Giá trị này
ghi nhận liệu phép lặp có bao gồm cận trên hay không. Một hàm nhận
`Range<Int>` có thể nhận bất kỳ cách viết nào trong hai cách.

| Biểu thức  | Các giá trị sinh ra |
|------------|---------------------|
| `1..4`     | 1, 2, 3             |
| `1..=4`    | 1, 2, 3, 4          |
| `2..2`     | Rỗng                |

Trong chỉ mục lát cắt (slice index), bạn có thể lược bỏ một trong hai cận. Ví dụ, `&bytes[1..]`
mượn phần hậu tố bắt đầu từ độ lệch 1 và `&bytes[0..=1]` mượn hai byte
đầu tiên. Việc lặp qua một khoảng đòi hỏi phải có triển khai trình lặp cho
kiểu phần tử của nó.

## Toán tử tham chiếu một ngôi {#unary-reference-operators}

```verum
&x              // quản lý tầng 0 (mục tiêu CBGR < 15 ns)
&checked x      // chứng minh bởi trình biên dịch tầng 1 (0 ns)
&unsafe x       // chứng minh bởi lập trình viên tầng 2 (0 ns), cần khối `unsafe`
&mut x          // tham chiếu khả biến
&checked mut x
&unsafe mut x
*x              // giải tham chiếu — an toàn cho &T/&checked T; không an toàn cho &unsafe T và con trỏ thô
```

Xem [language/references](/vi/docs/language/references).

## Phép gán kết hợp {#compound-assignment}

`a += b` là cú pháp rút gọn của `a = a + b`, nhưng trình biên dịch sẽ gọi
giao thức `AddAssign` khi được triển khai để tránh tạo bản sao tạm thời:

```verum
let mut total = 10;
total += 4;                     // khử đường thành total.add_assign(4)

let mut label = "hello";
label += " world";              // Text triển khai AddAssign<Text>
```

Mỗi toán tử số học/theo bit nhị phân đều có một toán tử `*Assign` tương ứng.

## Toán tử `is` {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // kiểm tra mẫu, ràng buộc x
while result is Pending()    { poll(); }             // điều kiện vòng lặp
if x is not None             { use(x); }             // phủ định
```

`is` có cùng độ ưu tiên với `==`/`<`/`>` (mức 11). Đây là một phép
**kiểm tra** mẫu; các biến ràng buộc được đưa vào bởi mẫu có phạm vi bên ngoài
biểu thức kiểm tra tại những nơi có thể truy cập được.

:::note{title="is không nhận điều kiện bảo vệ (guard), và phép kiểm tra kiểu là một mẫu"}

**Một điều kiện bảo vệ sau mẫu là lỗi phân tích cú pháp.** Không có dạng `is P if cond`;
một phép kiểm tra mẫu có điều kiện bảo vệ phải được viết dưới dạng `match` với nhánh có điều kiện bảo vệ.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**Phép kiểm tra kiểu là một MẪU (PATTERN), không phải biểu thức.** `let flag = value is Int;`
bị từ chối — "Pattern 'Int' is not a defined constant" — vì ngữ pháp
đặt `x is Type` vào nhóm các mẫu. Ở vị trí mẫu thì nó hoạt động:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

Phép kiểm tra kiểu so sánh kiểu thời điểm chạy của giá trị với kiểu đã khai báo.
Nó không so sánh chỉ mục chuỗi tên kiểu với thẻ biến thể (variant tag).

Xem [language/patterns](/vi/docs/language/patterns) và
[language/active-patterns](/vi/docs/language/active-patterns).

:::

## Toán tử `as` {#the-as-operator}

`as` thực hiện **một phép chuyển đổi được trình biên dịch kiểm tra** giữa
các kiểu nguyên thủy, số học, ký tự, boolean, con trỏ, tham chiếu và
đối tượng giao thức tương thích:

```verum
let n: Int = 3.7 as Int;        // cắt cụt về 0 thành 3 (kèm cảnh báo cắt cụt)
let code: Int = 'A' as Int;     // giá trị vô hướng Unicode (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **không** điều phối đến các giao thức `From` / `Into` và không thể
phân tích `Text` (viết `"42" as Int` là một lỗi kiểu). Để phân tích văn
bản, hãy dùng `Text.parse_int()` hoặc `FromStr.from_str` (ví dụ
`"42".parse_int()` hoặc `Int.from_str(&"42")`). Đối với các phép chuyển
đổi kiểu do người dùng định nghĩa, hãy gọi `From.from(...)`, `.into()`,
`TryFrom.try_from(...)`, hoặc `.try_into()`.

## Đường ống `|>` và đường ống phương thức `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// tương đương với:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Đối với các hàm thông thường:

```verum
value |> transform(extra_arg)
// khử đường thành:
transform(value, extra_arg)
```

Dạng đường ống phương thức (`|> .method(args)`) là đường cú pháp ở cấp ngữ pháp
dành cho các chuỗi đường ống nối tiếp; xem
[language/syntax](/vi/docs/language/syntax).

## Xâu chuỗi tùy chọn `?.` {#optional-chaining}

*Tương đương với:*

| | |
|---|---|
| `user?.address?.city?.name` | trả về `Maybe.None` nếu bất kỳ bước nào là None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Mỗi `?.method()` đoản mạch khi gặp `Maybe.None`; kiểu kết quả là
`Maybe<Final>`.

## Kết hợp rỗng `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred và default có kiểu Maybe<Text>; "anonymous" là phương án dự phòng cuối cùng
```

`a ?? b` trả về `a.unwrap()` nếu `a.is_some()`, ngược lại trả về `b`. Xâu chuỗi
kết hợp theo chiều phải (`a ?? b ?? c` được nhóm thành `a ?? (b ?? c)`).

## Lan truyền lỗi `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // lan truyền IoError → Error
    let cfg  = parse(&text)?;                        // lan truyền ParseError → Error
    Result.Ok(cfg)
}
```

`?` là toán tử hậu tố. Trên `Result.Ok(v)` nó định giá thành `v`; trên
`Result.Err(e)` nó trả về sớm với `Result.Err(From.from(e))`,
qua đó chuyển đổi kiểu lỗi bên trong thông qua `From`.

Cũng hoạt động trên `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None được lan truyền
    Maybe.Some(*head * 2)
}
```

## Ví dụ về độ ưu tiên {#precedence-examples}

```verum
a + b * c == b * c + a          // phân tích thành: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // phân tích thành: let v = (x ?? y) |> .foo();
a && b || c                     // phân tích thành: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // phân tích thành: match (x is Some(v) && v > 0)
-x.y                             // phân tích thành: -(x.y)
```

Với những đoạn mã dễ gây hiểu nhầm, hãy đặt ngoặc đơn.

## Xem thêm {#see-also}

- **[Cú pháp](/vi/docs/language/syntax)** — cách các toán tử khớp vào
  ngữ pháp.
- **[Giao thức](/vi/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Mẫu](/vi/docs/language/patterns)** — phép kiểm tra mẫu `is`.
- **[Xử lý lỗi](/vi/docs/language/error-handling)** — `?` trong
  ngữ cảnh thực tế.
- **[Tham chiếu](/vi/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
