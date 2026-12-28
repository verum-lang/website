---
sidebar_position: 2
title: Hướng dẫn phong cách
description: Đặt tên, định dạng, import, thành ngữ — các quy ước mà thư viện chuẩn tuân theo.
locale: "vi"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/vi/docs/guides/style-guide"
---

# Hướng dẫn phong cách {#style-guide}

Các quy ước được `core/` và chính trình biên dịch sử dụng. Được áp dụng tự động bởi
`verum fmt`; được cưỡng chế (có hỗ trợ ghi đè) bởi `verum lint`.

## Bắt đầu nhanh {#quick-start}

Đoạn mã tham chiếu tuân theo mọi quy tắc đặt tên và định dạng trong hướng dẫn này
(hằng số `SCREAMING_SNAKE_CASE`, kiểu và biến thể `UpperCamelCase`,
hàm `snake_case`, và khớp biến thể có định danh đầy đủ):

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Bảng tra nhanh phong cách {#style-cheat-sheet}

| Thành phần | Quy ước | Ví dụ |
|---|---|---|
| Kiểu dữ liệu, bản ghi, biến thể tổng, giao thức | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Hàm, phương thức, biến cục bộ, trường, mô-đun | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Hằng số & biến tĩnh | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Phạm vi hiển thị | `public`, `public(cog)`, `public(super)`, mặc định riêng tư | `public fn open(...)` |
| Định dạng (`verum.toml` `[fmt]`) | 4 dấu cách, `max_width = 100`, dấu phẩy cuối, sắp xếp `mount` | `verum fmt --check` |
| Kiểm thử | `@test` / `@property` cấp cao nhất dưới `tests/*.vr` | `verum test` |

## Đặt tên {#naming}

### Kiểu dữ liệu {#types}

`UpperCamelCase`. Các hàm tạo kiểu (biến thể) dùng cùng kiểu chữ hoa này.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Giao thức {#protocols}

`UpperCamelCase`, thường là một động từ hoặc tính từ.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Hàm, phương thức, biến {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Hằng số & biến tĩnh {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Mô-đun {#modules}

`lower_snake_case`, số ít cho các khái niệm, số nhiều khi mô-đun
tập hợp nhiều thực thể.

```
core.net.tcp           // khái niệm
core.collections       // tập hợp các kiểu dữ liệu
core.math.linalg       // phân ngành con
```

### Tham số generic {#generic-parameters}

Một chữ cái viết hoa, mang tính gợi ý khi có thể. Dùng `T` cho tham số kiểu đơn,
`K`/`V` cho khóa/giá trị, `E` cho lỗi, `F` cho
hàm, `S` cho trạng thái, `I` cho iterator.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Vòng đời {#lifetimes}

Verum không yêu cầu chú thích vòng đời trong chữ ký — CBGR và
phân tích thoát (escape analysis) quản lý an toàn tham chiếu. Các token vòng đời (`'a`, `'b`)
được trình phân tích cú pháp chấp nhận để tăng khả năng đọc hoặc khi di chuyển từ ngôn ngữ khác,
nhưng chúng bị loại bỏ và không cưỡng chế ràng buộc mượn.
Hãy bỏ qua chúng trong mã Verum chuẩn mực.

## Định dạng {#formatting}

`verum fmt` là trọng tài tối cao. Các quy tắc chính mà nó cưỡng chế:

- **Thụt lề 4 dấu cách.** Không dùng tab.
- **Độ rộng dòng 100 ký tự.** Ngoại lệ cho URL và literal dài.
- **Dấu phẩy cuối (trailing comma)** trong danh sách / tuple / bản ghi nhiều dòng.
- **Mỗi câu lệnh một dòng.** Ngoại lệ: luồng điều khiển một dòng
  (`if x { foo() } else { bar() }`) tối đa 80 ký tự.
- **Chú thích kiểu đi liền với ràng buộc**: `let x: Int = 42;`, không viết
  `let x = 42 : Int;`.

### Dấu ngoặc nhọn {#braces}

Dấu ngoặc nhọn mở nằm cùng dòng với khai báo:

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Không bao giờ viết:

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Bộ khởi tạo trường {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` cho cập nhật bản ghi nằm cuối cùng, không có dấu phẩy theo sau:

```verum
let v2 = User { name: "Bob", ..user };
```

## Import {#imports}

### Thứ tự {#ordering}

1. Thư viện chuẩn (`mount core.*`).
2. Các cog bên ngoài.
3. Cog hiện tại (`mount self.*`, `mount super.*`, `mount cog.*`, hoặc tương đối theo mô-đun con `mount .submod.*`).

Một dòng trống giữa các nhóm. Trong cùng một nhóm, sắp xếp theo bảng chữ cái.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Các cog ngoài minh họa
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Import dạng glob {#glob-imports}

Được phép cho các mô-đun kiểu prelude (`mount core.*`). Tránh dùng ở nơi khác;
hãy tường minh về những gì bạn đưa vào phạm vi.

## Khả năng hiển thị {#visibility}

- Mặc định là riêng tư. Dùng `public` (`pub` là từ đồng nghĩa được chấp nhận) cho
  API được xuất khẩu.
- Dùng `public(cog)` (hoặc `pub(cog)`) để biểu thị quyền truy cập trong phạm vi cog.
  `internal` là một bổ ngữ riêng biệt và vẫn bị giới hạn trong mô-đun định nghĩa
  trong trình kiểm tra quyền truy cập.
- Kiểm tra [các giới hạn về khả năng hiển thị khi import](/vi/docs/language/modules#visibility)
  trước khi phụ thuộc vào quyền truy cập bị hạn chế: import mã nguồn có thể từ chối các mục này,
  và một số đường nạp dự án không bảo toàn các ràng buộc của chúng.
- Các mục công khai có tài liệu đều có chú thích tài liệu `///`.

## Tài liệu {#documentation}

- Chú thích tài liệu `///` gắn với mục đứng ngay sau nó.
- Chú thích tài liệu bên trong `//!` gắn với mô-đun bao quanh.
- Ưu tiên chú thích tài liệu giàu ví dụ; thư viện chuẩn sử dụng chúng rất nhiều.

```verum
/// Nhân đôi giá trị, bão hòa tại `Int.MAX`.
///
/// # Ví dụ
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Lỗi {#errors}

- Ưu tiên kiểu tổng lỗi định kiểu thay cho lỗi dạng văn bản đối với các hàm không tầm thường:

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Dành `core.base.Error` (kiểu gom chung dựa trên văn bản) cho các kịch bản ngắn
  và lớp bọc ở tận cùng bên trong.
- Triển khai `Display` (và `Debug` khi hữu ích) một cách tường minh cho các
  kiểu lỗi của bạn để chuỗi lỗi hiển thị rõ ràng, và dùng `@derive(Clone, Eq)`
  cho phép so sánh bằng cấu trúc và nhân bản (tránh `@derive(Debug, Display, Error)`
  trên đường dẫn mã nguồn thông thường, vốn phát ra cảnh báo `W0507`).

## Quy ước tinh chỉnh {#refinement-conventions}

- Giữ các tinh chỉnh ngắn gọn và có thể quyết định được. Những tinh chỉnh dài nên đặt trong các hàm trợ giúp
  thuần túy có vị từ đặt tên.

  ```verum
  // Tốt
  type Positive is Int { self > 0 };

  // Tái cấu trúc
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Đừng thêm tinh chỉnh chỉ để trang trí. Nếu không có bên gọi hay bên được gọi nào hưởng lợi, hãy bỏ
  tinh chỉnh đó đi.

## Tham chiếu {#references}

- Mặc định dùng `&T`. Hãy để phân tích thoát (escape analysis) tự nâng cấp.
- Dùng `&checked T` khi bạn muốn có bảo đảm ở thời điểm biên dịch rằng bước kiểm tra
  đã được lược bỏ (các đường nóng trọng yếu).
- Chỉ dùng `&unsafe T` kèm theo chú thích `// SAFETY: ...` giải thích
  nghĩa vụ an toàn.

## Mệnh đề ngữ cảnh {#context-clauses}

- Liệt kê các phụ thuộc được tiêm theo thứ tự logic: tài nguyên dữ liệu trước,
  ngữ cảnh ghi nhật ký hoặc thông báo thứ hai, công cụ đo đạc/số liệu thứ ba.
  (Ngữ cảnh khai báo việc tiêm phụ thuộc lúc chạy qua `using [...]`;
  các thuộc tính tính toán do trình biên dịch suy luận như `Pure`, `IO`,
  `Async` hoặc `Mutates` được theo dõi riêng và không bao giờ xuất hiện trong
  `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Khai báo chính xác những gì bạn sử dụng — đừng thêm ngữ cảnh "để phòng hờ".
  Bộ phân tích tĩnh sẽ gắn cờ các ngữ cảnh không được sử dụng.

## Bất đồng bộ {#async}

- Đặt tên các future bất đồng bộ theo tác vụ, không theo trạng thái: `fetch_user`, chứ không phải
  `user_future`.
- Ưu tiên các chuỗi `.await` ngắn thay vì `match` lồng sâu trên `Poll`.
- Ưu tiên `nursery { }` hơn `spawn` đứng độc lập cho công việc đồng thời
  cần hoàn thành trước khi bên gọi trả về.

## Kiểm thử {#tests}

- Giữ các bài kiểm thử trong `tests/`, tách biệt khỏi `src/` — `verum test`
  tự động tìm các tệp `.vr` đệ quy trong `tests/`.
- Dùng `@test` cho kiểm thử đơn vị và tích hợp, `@test_case(...)` cho
  các ca tham số hóa, và `@property` cho kiểm thử dựa trên thuộc tính.
- Đặt tên bài kiểm thử theo dạng `fn test_<cai_gi>_<hoan_canh>()` hoặc `fn <cai_gi>_should_<ket_qua>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Thông điệp commit (quy ước chung toàn cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - tính năng mới
fix(area): ...        - sửa lỗi
perf(area): ...       - cải thiện hiệu năng
refactor(area): ...   - không thay đổi chức năng
docs(area): ...       - chỉ tài liệu
test(area): ...       - chỉ kiểm thử
build(area): ...      - hệ thống build
```

## Cấu hình trình định dạng {#formatter-configuration}

Cấu hình `verum fmt` trong `verum.toml` (hoặc `.verum.toml`):

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Dùng `verum fmt --check` trong CI và `verum fmt --stdin` cho các tích hợp
định dạng khi lưu trong trình soạn thảo. Các đánh dấu chú thích nội tuyến như `fmt: off`
không được `verum fmt` nhận diện; ghi đè cách xử lý lỗi phân tích cú pháp cho từng lần chạy
bằng `--on-parse-error fallback|skip|error`.

## Xem thêm {#see-also}

- **[Thực hành tốt nhất](/vi/docs/guides/best-practices)** — các mẫu ở tầm
  bao quát hơn.
- **[Câu hỏi thường gặp](/vi/docs/guides/faq)** — giải đáp nhanh các câu hỏi phổ biến.
