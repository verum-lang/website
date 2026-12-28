---
sidebar_position: 1
title: "Từ Rust"
description: "Ánh xạ từng khái niệm cho lập trình viên Rust chuyển sang Verum."
locale: "vi"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/vi/docs/migrating/from-rust"
---

# Chuyển đổi từ Rust {#migrating-from-rust}

Verum sẽ rất quen thuộc với các lập trình viên Rust. Bảng ánh xạ tổng quan
dưới đây giúp bạn viết mã nhanh chóng; các sắc thái tinh tế được đánh dấu bằng
**Điểm khác biệt**.

:::tip{title="5 lỗi trình biên dịch đầu tiên lập trình viên Rust hay gặp"}
1. **Literal chuỗi sang `&Text` (`E400`):** `"hello"` có kiểu sở hữu `Text`; hãy truyền `&"hello"` tại nơi hàm kỳ vọng `&Text`.
2. **Macro Rust dùng `!`:** không có cú pháp macro `!` — hãy viết `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"`, và `@derive(...)`.
3. **Các từ ngắn bị đặt trước/không thể gán tên (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` không thể dùng làm tên biến.
4. **Đường dẫn dùng `.` thay vì `::`:** viết `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (không bao giờ dùng `::` trong mã nguồn Verum).
5. **Hợp đồng không báo lỗi dưới `verum check`:** `verum check` chỉ kiểm tra kiểu; hãy chạy `verum verify` để gọi bộ giải SMT cho `requires`/`ensures`/kiểu tinh chỉnh.
:::

## Bắt đầu nhanh {#quick-start}

Chạy ví dụ gọn nhẹ này để cảm nhận các tương đương trực tiếp trong Verum cho `struct`, `impl`, `Vec`, `String` và `Option` của Rust:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Tra cứu nhanh {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (tương tự) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (đếm tham chiếu nguyên tử; không có `Rc` phi nguyên tử riêng) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — hàm + literal định dạng |
| `format!("x = {}", x)` | `f"x = {x}"` — literal, không phải macro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — toán tử, không phải macro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (tương tự) |
| toán tử `?` | toán tử `?` (tương tự) |
| `async fn f() -> T` | `async fn f() -> T` (tương tự) |
| `.await` | `.await` (tương tự) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (mô-đun con; dạng dấu chấm `module a.b;` khai báo đường dẫn mô-đun của tệp hiện tại) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` là từ đồng nghĩa được chấp nhận), `public(cog)`, `public(super)` |
| (không có tương đương) | `public(in path)` — giới hạn trong một cây con đặt tên |
| (không có tương đương) | `protected` — được trình kiểm tra truy cập giới hạn trong mô-đun định nghĩa |
| `unsafe { ... }` | `unsafe { ... }` (tương tự) |
| `&T` | `&T` (nhưng được kiểm tra bởi CBGR) |
| `&'a T` | `&T` — CBGR kiểm tra giải tham chiếu; `'a` vẫn phân tích cú pháp nhưng bị bỏ qua |
| (không có tương đương) | `&checked T` — tham chiếu đã chứng minh an toàn với chi phí bằng không |
| (không có tương đương) | `&unsafe T` — tham chiếu không kiểm tra với chi phí bằng không |
| `*const T`, `*mut T` | `*const T`, `*mut T` (tương tự) |

Cách viết phạm vi hiển thị (visibility) không hàm ý quy tắc truy cập giống hệt Rust.
`public(super)` (`pub(super)`) chỉ cấp quyền truy cập cho mô-đun cha trực tiếp.
`internal` khác với `public(cog)` và vẫn bị giới hạn trong
mô-đun định nghĩa; `protected` không cấp quyền truy cập cho các kiểu triển khai hoặc
mô-đun con thông qua trình kiểm tra truy cập. Đường dẫn import mã nguồn và tải dự án
cũng khác nhau ở cách bảo toàn các khai báo bị hạn chế. Xem
[Mô-đun → phạm vi hiển thị](/vi/docs/language/modules#visibility) trước khi dựa vào
các từ bổ nghĩa này như một ranh giới import.

---

## Quyền sở hữu và mượn {#ownership-borrowing}

Cùng mô hình cốt lõi. Các điểm khác biệt:

**Không có chú thích lifetime trong chữ ký hàm.** Kiểm tra thế hệ tại thời điểm chạy của CBGR (tham chiếu thế hệ dựa trên quyền năng)
đảm nhận phần mà phân tích lifetime của Rust theo dõi tĩnh.
Cú pháp này vẫn được chấp nhận — `fn f<'a>(x: &'a T)` vẫn phân tích cú pháp được — nhưng
chú thích lifetime bị bỏ qua và không ràng buộc điều gì, vì vậy nó không phải
lối thoát cho trường hợp CBGR không thể biểu đạt. Hãy dùng `&checked T` khi
bạn muốn trình biên dịch từ chối đoạn mã cần kiểm tra tại thời điểm chạy.

**Ba tầng tham chiếu.** `&T` được kiểm tra bởi CBGR (ngân sách thiết kế < 15 ns,
thông thường chỉ vài nano-giây ở mức một chữ số cho mỗi lần giải tham chiếu — chỉ
một phép so sánh generation+epoch nội bộ trong cacheline). Phân tích thoát (escape analysis)
nâng cấp hầu hết `&T` lên `&checked T` (chi phí bằng không) tại thời điểm biên dịch.
Hãy dùng `&checked T` **tường minh** khi bạn muốn trình biên dịch từ chối đoạn mã
vốn sẽ buộc phải kiểm tra tại thời điểm chạy. `&unsafe T` dành cho FFI và các thao tác cấp thấp.

**Không còn «vật lộn với borrow checker».** Hầu hết những gì lập trình viên Rust
từng phải cấu trúc lại vì lifetime, Verum chấp nhận trực tiếp — với một chi phí nhỏ
tại thời điểm chạy mà phân tích thoát (escape analysis) thường xuyên triệt tiêu được.

---

## Enum → kiểu tổng {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Cú pháp khởi tạo là `Shape.Circle { radius: 1.0 }` (dùng dấu chấm) —
các hàm tạo biến thể được đặt trong không gian tên dưới kiểu dữ liệu.

---

## Trait → giao thức {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Kiểu liên kết là `type Item;`
(tương tự). Phương thức mặc định được cung cấp ngay trong thân giao thức.

**Mở rộng giao thức**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Tính nhất quán (Coherence)**: cùng «quy tắc mồ côi» (orphan rule) như Rust — ít nhất một trong
giao thức hoặc kiểu phải thuộc về cog cung cấp phần `implement`. Các bản cài đặt
chồng lấn không có `@specialize` là lỗi cứng (`error<E405>`) dưới chế độ
`strict` mặc định, trong khi các bản cài đặt mồ côi không chồng lấn hiện phát ra
cảnh báo `[coherence]` thay vì làm thất bại quá trình biên dịch. Hãy coi cảnh báo
đó như một lỗi bạn nên giải quyết (dùng một lớp bọc newtype khi làm cầu nối giữa
các kiểu và giao thức ngoại lai).

---

## Xử lý lỗi {#error-handling}

- `Result<T, E>` — API giống hệt (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API giống hệt.
- Kiểu tổng lỗi theo phong cách `thiserror`: hãy cài đặt tường minh `Display` (và `Debug`)
  trên kiểu tổng của bạn (trên nhánh biên dịch thông thường, các derive tích hợp sẵn
  mở rộng `Clone`, `Hash`, `PartialEq`, `Eq`, cộng thêm `Ord`/`Default`
  trên kiểu bản ghi; `@derive(Debug, Display, Error)` hiện tại phát ra `W0507`).
- `anyhow::Error`: dùng `core.base.result.Error` (cũng được xuất dưới tên
  `core.base.Error` — kiểu bao quát gọn nhẹ mang `message: Text`)
  cùng các kiểu lỗi định kiểu riêng của bạn ở những chỗ cần thiết.

**`throws(E)`**: dành cho các hàm có thể ném một kiểu lỗi cụ thể —
tương tự Swift 6. Dùng `throw E` bên trong, `?` để lan truyền.

**`try { } recover { } finally { }`**: xử lý lỗi có cấu trúc.
Giống khối `match` nhưng ở cấp câu lệnh, với đảm bảo
dọn dẹp tài nguyên.

---

## Bộ lặp (Iterator) {#iterators}

Cùng mô hình tư duy. Mọi collection đều có `.iter()`, `.iter_mut()`,
`.into_iter()`. Tất cả các combinator (`map`, `filter`, `fold`, v.v.)
đều có mặt. Xem [stdlib → base → Iterator](/vi/docs/stdlib/base#iterator-and-adapters).

---

## Macro {#macros}

Không có `!`. Mọi thứ đều dùng `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // lời gọi hàm + literal định dạng
let s = f"hi {x}";             // Text qua literal định dạng
let xs = [1, 2, 3];            // literal danh sách, không cần macro
@derive(Clone)
type Foo is { ... };            // thuộc tính (attribute)
```

**Tự viết macro thủ tục của riêng bạn**: `meta fn` + `quote { ... }`.
Xem [siêu lập trình (metaprogramming)](/vi/docs/language/meta/overview).

---

## Bất đồng bộ (Async) {#async}

- `async fn`, `.await`, `Future<Output = T>` — tương tự.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — không phải macro, là biểu thức từ khóa.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (hoặc `channel<T>()` cho kênh không giới hạn).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → `nursery { ... }` tích hợp sẵn — đồng thời
  có cấu trúc hoàn chỉnh.
- Không cần bọc `Pin<Box<Future>>` cho async-trait — giao thức hỗ trợ
  phương thức bất đồng bộ nguyên bản.

---

## No-std / nhúng {#no-std-embedded}

`Verum.toml` (cũng chấp nhận `verum.toml`):

```toml
[language]
profile = "systems"          # cho phép unsafe + con trỏ thô

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # hoặc dùng @cfg(runtime = "embedded") trong mã
```

Thay vì `#![no_std]`, hãy khai báo hồ sơ `systems` và chặn điều kiện
mã yêu cầu bộ cấp phát bằng `@cfg(runtime = "embedded")`. Thư viện chuẩn của Verum
được hợp nhất dưới `core`; khi cấu hình runtime nhúng
được kích hoạt, các tầng runtime phụ thuộc hệ điều hành bị lược bỏ và
mã nhúng hướng tới bộ nhớ ngăn xếp hoặc bộ cấp phát tùy chỉnh.

---

## Unsafe {#unsafe}

Các khối `unsafe { ... }`, `unsafe fn`, khối `extern "C"` — cùng
hình thái. Bổ sung thêm: `&unsafe T` như một tầng tham chiếu tường minh (bạn
không cần bọc trong khối `unsafe` để nắm giữ nó; bạn chỉ cần `unsafe`
khi giải tham chiếu).

---

## Kiểm chứng — phần mới {#verification-the-new-part}

Đây là lý do tồn tại của Verum. Không có tính năng tương đương trong Rust.

**Kiểu tinh chỉnh**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Hệ thống kiểu từ chối những nơi gọi không thể chứng minh `b != 0`. Bộ máy
kiểm chứng hình thức chứng minh điều đó ở bất kỳ đâu có thể; phân tích luồng thu hẹp kiểu
qua các nhánh điều khiển; ở bất cứ nơi nào trình biên dịch không chứng minh được, bạn sẽ nhận được
thông báo chẩn đoán chi tiết kèm phản ví dụ (counter-example).

**Hợp đồng (Contract)**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // được kiểm chứng tĩnh
{ ... }
```

Nâng cấp theo từng bước:
1. Bắt đầu với `@verify(runtime)` — các tinh chỉnh hoạt động như khẳng định tại thời điểm chạy.
2. Thêm kiểu tinh chỉnh ở những nơi bất biến đóng vai trò quan trọng.
3. Nâng lên `@verify(formal)` — bộ máy kiểm chứng hình thức chứng minh các nghĩa vụ kiểm chứng.
4. Nâng cao lên `@verify(thorough)` để bắt buộc kiểm tra bất biến/khung (frame)/kết thúc (termination), `@verify(reliable)` để kiểm chứng chéo độc lập bằng hai bộ máy, hoặc `@verify(certified)` để xuất chứng chỉ chứng minh được kiểm tra bởi nhân chứng minh.

Xem [kiểm chứng tăng dần](/vi/docs/verification/gradual-verification).

---

## Công cụ {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (bộ cờ tương thích libtest; xem bên dưới) |
| `cargo bench` | `verum bench` (lấy mẫu theo ngân sách thời gian, đường cơ sở) |
| macro `proptest!` | thuộc tính `@property fn(args)` — tích hợp sẵn, không cần crate |
| `cargo-llvm-cov` | `verum test --coverage` (gắn bộ đếm hàm; tính năng xuất ra đĩa/`llvm-cov` hiện chưa được triển khai) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (cũng chấp nhận `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (cũng chấp nhận `verum.lock`) |
| `rustup` | không cần — `verum` là một tệp nhị phân đơn nhất tự hoàn chỉnh |

---

## Kiểm thử {#testing}

Bề mặt kiểm thử của Verum được tích hợp sẵn trong tệp nhị phân `verum` — không cần
cài đặt riêng các crate `proptest`, `criterion`, hay `insta`
(`verum test --coverage` cũng bổ sung bộ đếm hàm cơ bản, dù tính năng xuất ra
đĩa/`llvm-cov` hiện chưa được triển khai). Ánh xạ tư duy gần với phong cách
libtest, có sẵn kiểm thử tính chất nguyên bản:

```rust
// Rust — các crate riêng biệt
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — tích hợp sẵn
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Những điểm khác biệt đáng chú ý:

- **Không có `#[cfg(test)]`** — bài kiểm thử đặt trong `tests/`, không bao giờ viết nội tuyến. Cấu trúc
  theo tệp thay thế cho mã mẫu `mod tests`.
- **Không có khối `proptest!`** — `@property` là một thuộc tính thông thường trên
  một hàm `fn` thông thường. Kiểu tinh chỉnh cấp dữ liệu cho bộ sinh, loại bỏ
  hầu hết mã mẫu `Strategy`.
- **Cơ sở dữ liệu hồi quy tích hợp sẵn** — các seed thất bại được lưu vào
  `target/test/pbt-regressions.json` và phát lại trước tiên; hãy commit tệp này để
  bao phủ CI lâu dài. Không cần tệp riêng như `proptest-regressions/`.
- **Đường cơ sở tích hợp sẵn** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` đi kèm sẵn trong tệp nhị phân.
  Các định dạng đầu ra hỗ trợ `table`, `json`, `csv`, và `markdown`.
- **Định dạng đầu ra**: `--format pretty | terse | json | junit | tap | sarif`.
  Không cần các bộ chuyển đổi `cargo2junit` hay `tap-junit`.

Tài liệu tham chiếu đầy đủ tại **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)**;
bài hướng dẫn thực hành tại **[Hướng dẫn → Thực hành kiểm thử](/vi/docs/tutorials/testing-walkthrough)**
mô phỏng đúng chu trình phát triển hướng kiểm thử mà lập trình viên Rust kỳ vọng.

---

## Những bỡ ngỡ thường gặp ban đầu {#common-first-pain-points}

1. **«Tại sao không có lifetime?»** — CBGR xử lý hầu hết các trường hợp tại thời điểm chạy. Dùng
   `&checked T` khi bạn muốn trình biên dịch cam kết chi phí bằng không.
2. **«Tại sao hàm tạo lại dùng dấu chấm?»** — Các biến thể và hàm
   liên kết nằm trong không gian tên dưới kiểu (`Shape.Circle { ... }`,
   `List.new()`). Nhất quán trên các kiểu bản ghi, kiểu tổng và giao thức.
3. **«`cargo add` ở đâu?»** — `verum deps add <dep>`. Các
   lệnh phụ thuộc nằm dưới `deps` (`add` / `remove` / `update` /
   `list`) và các lệnh kho gói nằm dưới `package` (`publish` /
   `search` / `install`).
4. **«Làm sao để viết `Box<dyn Trait>`?»** — `Heap<dyn Protocol>`.
5. **«`mem::replace` / `mem::take` ở đâu?»** — `core.base.memory.replace`
   (cũng có ở `core.intrinsics.memory.replace`) thay thế một giá trị tại chỗ và
   trả về giá trị trước đó; `core.base.memory.take` thay thế một giá trị `Default`
   bằng `T.default()` và trả về giá trị trước đó. `Maybe<T>` cũng
   cung cấp `take(&mut self) -> Maybe<T>`. (Lưu ý `List.take(n)` không liên quan —
   nó trả về `n` phần tử đầu tiên.)
6. **«Tại sao lại là `f"{x}"` chứ không phải `format!("{x}")`?»** — chuỗi định dạng là
   literal, không phải macro. Trình biên dịch kiểm chứng chúng trực tiếp.

---

## Xem thêm {#see-also}

- **[Dạo quanh ngôn ngữ](/vi/docs/getting-started/tour)** — khóa học cấp tốc 10 phút.
- **[Nguyên lý kỹ thuật](/vi/docs/foundations/principles)** — lý do Verum đưa ra
  những lựa chọn thiết kế khác biệt.
- **[Phổ kiểm chứng](/vi/docs/verification/gradual-verification)**
  — tính năng mà Rust không có.
