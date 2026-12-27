---
sidebar_position: 3
title: Mô hình tư duy & Bảng đối chiếu
description: Chuyển từ Rust, TypeScript, Go hoặc C++ — bảng ánh xạ cú pháp song song và năm chuyển dịch mô hình cốt lõi trong Verum.
locale: "vi"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/vi/docs/getting-started/mental-model"
---

# Mô hình tư duy & Bảng đối chiếu {#mental-model-rosetta-stone}

Nếu bạn đã viết Rust, TypeScript, Go hoặc C++, bạn đã nắm gần như toàn bộ luồng điều khiển và mô hình hóa dữ liệu của Verum. Cách nhanh nhất để làm việc hiệu quả là ánh xạ cú pháp bề mặt một lần và hiểu năm điểm mà Verum chủ ý đưa ra sự đánh đổi thiết kế khác biệt.

## Bắt đầu nhanh {#quick-start}

Xem cú pháp thống nhất `type ... is` của Verum (kiểu bao đóng mới newtype, bản ghi, kiểu tổng), các tập hợp ngữ nghĩa (`List`, `Text`), phép kiểm tra mẫu `is`, và phép nội suy `f"..."` trong một chương trình có thể chạy trực tiếp:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Bảng đối chiếu cú pháp song song {#side-by-side-syntax-rosetta-stone}

Verum dùng **một dạng thống nhất `type ... is`** cho bản ghi, kiểu tổng, kiểu bao đóng mới (newtype), kiểu tinh chỉnh và giao thức, dùng **tên ngữ nghĩa** cho các tập hợp cốt lõi (`List`, `Map`, `Text`), **không có macro hậu tố `!`**, và **cấu trúc thời điểm biên dịch tiền tố `@`**.

| Khái niệm | Rust | TypeScript | Go | Verum |
|-----------|------|------------|----|-------|
| Bản ghi / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Kiểu tổng / hợp gắn thẻ | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | struct / interface gắn thẻ | `type Opt<T> is None \| Some(T);` |
| Giao thức / trait / interface | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Khối cài đặt | `impl Show for Point { ... }` | `class Point implements Show { ... }` | receiver ẩn `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Kiểu tổng quát & ràng buộc | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Danh sách, ánh xạ & văn bản | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Cấp phát heap | `Box::new(x)` | GC tự động | GC tự động / `&T{}` | `Heap.new(x)` |
| Nội suy chuỗi | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Giá trị tùy chọn & có thể lỗi | `Option<T>`, `Result<T, E>` | `T \| null`, ngoại lệ | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Nhập khẩu & gốc gói | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Phạm vi hiển thị | `pub fn`, `pub(crate)` | `export function` | viết hoa `Exported` | `public fn`, `public(cog)` |
| Thuộc tính thời điểm biên dịch | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | decorator / plugin dựng | thẻ struct / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| In & khẳng định | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Chuyển từ C++"}
Ánh xạ `struct` và `std::variant` sang `type ... is`, `std::vector` / `std::unordered_map` / `std::string` sang `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` sang `Heap<T>`, và `concept` của C++20 sang `protocol`. Việc dọn dẹp khi thoát phạm vi dùng các câu lệnh `defer` và `errdefer` tường minh; tham chiếu an toàn mặc định dùng `&T` có kiểm tra thế hệ, trong khi con trỏ thô (`*const T`, `*mut T`) vẫn dùng được bên trong khối `unsafe` dưới hồ sơ `systems`.
:::

## Năm chuyển dịch mô hình cốt lõi {#the-five-paradigm-shifts}

### 1. Mặc định sao chép, tùy chọn `affine` và `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Các giá trị thông thường trong Verum là **không hạn chế (unrestricted)** — truyền một bản ghi hay một con số qua lại không gây ra xung đột với bộ kiểm tra mượn ngay từ ngày đầu. Khi một kiểu mô hình hóa một tài nguyên dùng một lần thực sự như bộ mô tả tệp, khóa đồng bộ, socket hay giao dịch cơ sở dữ liệu, hãy bật các quy tắc cấu trúc con (substructural) ngay trên chính khai báo `type`:

```verum
type Point is { x: Float, y: Float };          // unrestricted: copy/use freely
type affine FileHandle is { fd: Int };         // at-most-once: move-only, may drop
type linear Transaction is { tx_id: Int };     // exactly-once: must be consumed
```

- **`affine`** ngăn ngừa việc sao chép ngoài ý muốn (giống các kiểu chỉ di chuyển của Rust) trong khi vẫn cho phép hủy bỏ giá trị.
- **`linear`** đi xa hơn một bước: trình biên dịch từ chối mọi nhánh điều khiển làm rơi giá trị mà không truyền nó vào một hàm tiêu thụ như `commit(tx)` hay `rollback(tx)`.
- Tính tuyến tính tự động lan truyền qua các kiểu bản ghi và kiểu tổng chứa nó, và việc mượn (`&handle`) không bao giờ tiêu thụ chủ sở hữu.

Xem [Kiểu Linear & Affine](/vi/docs/language/linearity) và
[Mô hình bộ nhớ](/vi/docs/language/memory-model).

### 2. Tham chiếu ba tầng (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

An toàn bộ nhớ trong Verum được xây dựng trên **CBGR (tham chiếu thế hệ dựa trên quyền năng)** thay vì ép buộc chú thích vòng đời trên mọi chữ ký hàm. Bạn tự chọn mức độ kiểm tra mà mỗi tham chiếu mang theo:

| Tầng | Cú pháp | Chi phí mục tiêu | Cách thiết lập an toàn |
|------|---------|------------------|------------------------|
| Tầng 0 (mặc định) | `&T`, `&mut T` | `< 15 ns` | Kiểm tra thế hệ khi giải tham chiếu; không cần chú thích vòng đời. |
| Tầng 1 | `&checked T` | `0 ns` | Phân tích thoát (escape analysis) chứng minh tĩnh rằng đối tượng được tham chiếu sống lâu hơn tham chiếu. |
| Tầng 2 | `&unsafe T` | `0 ns` | Đòi hỏi chứng minh an toàn thủ công bên trong mã `unsafe` (hồ sơ `systems`). |

Hãy viết `&T` thông thường trước. Khi đo hiệu năng xác định được một vòng lặp nóng, hãy nâng cấp các tham chiếu đã được chứng minh lên `&checked T` mà không cần viết lại cấu trúc dữ liệu xoay quanh tham số vòng đời, và chỉ dành `&unsafe T` cho các ranh giới FFI hoặc bộ cấp phát cấp thấp.

Xem [Tham chiếu & CBGR](/vi/docs/language/references) và
[Cấu trúc nội bộ CBGR](/vi/docs/architecture/cbgr-internals).

### 3. Ngữ cảnh (`using [...]`) so với thuộc tính tính toán {#3-contexts-using-vs-computational-properties}

Verum tách bạch **tiêm phụ thuộc khi chạy (runtime dependency injection)** khỏi **theo dõi tác dụng phụ tại thời điểm biên dịch** thành hai cơ chế riêng biệt:

| Cơ chế | Cú pháp | Theo dõi điều gì | Pha |
|--------|---------|------------------|-----|
| **Hệ thống ngữ cảnh** | `context`, `provide`, `using [...]` | Các phụ thuộc khi chạy có thể hoán đổi (`Database`, `Logger`, `Clock`, `FileSystem`, dịch vụ tùy chỉnh) | Thời gian chạy (DI tường minh) |
| **Thuộc tính tính toán** | Suy luận tự động (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Tác dụng phụ quan sát được trong thân hàm và các hàm nó gọi | Thời điểm biên dịch (`0 ns` chi phí khi chạy) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Bên gọi cung cấp cài đặt cụ thể thông qua `provide` (ví dụ, một trình ghi nhật ký có cấu trúc thật trong môi trường sản xuất hoặc một đối tượng giả trong bộ nhớ khi kiểm thử đơn vị). Các hàm dựng sẵn của trình biên dịch như `print`, `assert` và `panic` không yêu cầu mệnh đề `using [...]`.

:::info{title="Tại sao Verum không có hiệu ứng đại số"}
Verum chủ ý **không** có hiệu ứng đại số (algebraic effects) hay continuation giới hạn có thể tiếp tục lại, và không bao giờ gọi các thuộc tính tính toán là "hiệu ứng". Việc tách bạch DI tường minh khi chạy (`using [...]`) khỏi các thuộc tính tính toán được suy luận giúp ngăn xếp lời gọi luôn dự đoán được cho việc sinh mã AOT gốc, loại bỏ các bước nhảy điều khiển phi cục bộ ẩn, và mang lại cho nhóm phát triển một mô hình tư duy trực tiếp: `using [...]` liệt kê *những dịch vụ nào phải được cung cấp*, còn thuộc tính tính toán mô tả *hàm đó làm gì*.
:::

Xem [Hệ thống ngữ cảnh](/vi/docs/language/context-system).

### 4. Kiểm chứng tăng tiến (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

Kiểm chứng trong Verum là tùy chọn theo từng kiểu dữ liệu và từng hàm. Bạn không cần chứng minh hình thức để bắt đầu phát hành mã:

1. **Kiểm tra kiểu nhanh (`verum check`)** — lặp nhanh với bản ghi, kiểu tổng và giao thức thông thường.
2. **Thêm kiểu tinh chỉnh và hợp đồng (`verum verify`)** — ràng buộc bất biến miền nghiệp vụ bằng các tinh chỉnh `{ self > 0 }` hoặc mệnh đề `requires` / `ensures` và giải trừ chúng qua đường ống SMT của Verum ở những nơi tính đúng đắn là quan trọng.
3. **Chọn tầng thực thi (`verum run --tier`)** — chạy ngay trên trình thông dịch VBC (mã byte Verum) (Tầng 0) hoặc biên dịch thành mã máy gốc qua LLVM AOT (Tầng 1):

```bash
verum check app.vr                     # kiểm tra kiểu nhanh
verum verify app.vr                    # giải trừ kiểu tinh chỉnh & hợp đồng qua SMT
verum run --tier interpret app.vr      # Tầng 0: trình thông dịch VBC (viết tắt: --interp)
verum run --tier aot app.vr            # Tầng 1: tệp nhị phân gốc LLVM (viết tắt: --aot)
```

Bắt đầu với kiểm tra khi chạy trong hồ sơ `application`, nâng cấp các mô-đun quan trọng lên `@verify(static)` hoặc `@verify(formal)`, và chỉ leo thang lên `@verify(certified)` cho các ranh giới xứng đáng có chứng chỉ chứng minh.

Xem [Kiểm chứng tăng tiến](/vi/docs/verification/gradual-verification) và
[Các tầng thời gian chạy](/vi/docs/architecture/runtime-tiers).

### 5. Bẫy 54 từ khóa không thể gắn làm tên biến {#5-the-54-unbindable-keywords-gotcha}

Đặc tả ngôn ngữ của Verum chỉ dành riêng **3 từ khóa cốt lõi** (`let`, `fn`, `is`), giữ hầu hết từ vựng ngữ pháp mang tính phụ thuộc ngữ cảnh. Tuy nhiên, trên thực tế, trình phân tích cú pháp hiện từ chối **54** token từ khóa ở vị trí gắn kết tên biến.

Việc đặt tên biến bằng các từ tiếng Anh thông dụng như `view`, `checked`, `match`, `in`, `as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`, `unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`, `affine`, `linear`, `tensor`, `throws`, `finally`, hay các từ khóa luồng điều khiển (`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`) sẽ sinh ra `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Ngoài ra, `mut`, `ref`, `self`, `Self`, `true` và `false` cũng không thể dùng làm tên biến. Bất cứ khi nào bạn gặp `E071`, hãy đổi tên biến sang một danh từ cụ thể hơn hoặc thêm dấu gạch dưới ở cuối (`view_`).

Xem [Tham chiếu từ khóa](/vi/docs/reference/keywords) để biết phân loại ngữ pháp đầy đủ và [Chẩn đoán lỗi](/vi/docs/reference/diagnostics) để xem giải thích mã lỗi.

## Đi tiếp tới đâu {#where-to-go-next}

- **[Giờ đầu tiên với Verum](/vi/docs/getting-started/first-hour)** — mở Studio, chạy một chương trình và một tập lệnh, rồi kiểm chứng một hợp đồng bị chặn từ đầu đến cuối.
- **[Hello, World](/vi/docs/getting-started/hello-world)** — khởi tạo dự án bằng `verum new`, chứng minh một kiểu tinh chỉnh và chạy kiểm thử.
- **[Chuyến tham quan ngôn ngữ](/vi/docs/getting-started/tour)** — khảo sát kiểu dữ liệu, giao thức, ngữ cảnh, đồng thời, kiểm chứng và siêu lập trình.
- **Hướng dẫn chuyển đổi ngôn ngữ:**
  - [Chuyển từ Rust](/vi/docs/migrating/from-rust)
  - [Chuyển từ TypeScript](/vi/docs/migrating/from-typescript)
  - [Chuyển từ Go](/vi/docs/migrating/from-go)
- **[Tổng quan thư viện chuẩn](/vi/docs/stdlib/overview)** — khám phá các mô-đun tập hợp, I/O, mạng, đồng thời và kiểm chứng.
