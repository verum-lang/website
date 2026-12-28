---
sidebar_position: 3
title: Thực hành tốt nhất
description: Các mẫu thiết kế mà thư viện chuẩn và mã nguồn Verum thực tế cùng hướng tới.
locale: "vi"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/vi/docs/guides/best-practices"
---

# Thực hành tốt nhất {#best-practices}

Các thành ngữ và nguyên tắc tổ chức mà người dùng giàu kinh nghiệm cùng hướng tới.
Ngắn gọn, có chính kiến rõ ràng, kèm lý do cụ thể.

## Bắt đầu nhanh {#quick-start}

Mô hình hóa các bất biến tại ranh giới bằng một kiểu tinh chỉnh gọn nhẹ (`PositiveLimit`), trả về một kiểu tổng lỗi miền định kiểu (`ParseFailure`), và xử lý lỗi tường minh mà không gây hoảng loạn (panic):

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Từ bài toán đến thành ngữ Verum {#problem-to-idiom}

| Bài toán | Thành ngữ Verum chuẩn mực | Xem thêm |
|---|---|---|
| Áp đặt bất biến miền tại ranh giới | Kiểu tinh chỉnh (`Int { self > 0 }`) + newtype | [Công thức → Tinh chỉnh](/vi/docs/cookbook/refinements) |
| Lan truyền lỗi định kiểu gọn gàng | `Result<T, E>` + `?` + `throws(...)` | [Ngôn ngữ → Xử lý lỗi](/vi/docs/language/error-handling) |
| Tiêm DB / Logger / Clock dễ giả lập | `context` + `using [...]` + `provide` | [Ngôn ngữ → Hệ thống ngữ cảnh](/vi/docs/language/context-system) |
| Chạy tác vụ đồng thời có dọn dẹp đảm bảo | `nursery { spawn ... }` + `join_all` | [Thư viện chuẩn → `core.async`](/vi/docs/stdlib/async) |
| Giữ trạng thái dùng chung an toàn không cần lifetime | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Công thức → Tham chiếu](/vi/docs/cookbook/references) |
| Kiểm thử quy luật & trường hợp biên có hệ thống | `@test`, `@test_case`, `@property` dưới `tests/` | [Công cụ → Kiểm thử](/vi/docs/tooling/testing) |
| Chứng minh triệt để các bất biến trọng yếu | `requires` / `ensures` / `invariant` + `verum verify` | [Kiểm chứng → Hợp đồng](/vi/docs/verification/contracts) |

## Mô hình hóa miền nghiệp vụ trước, dữ liệu sau {#model-your-domain-then-your-data}

Verum cung cấp cho bạn kiểu tinh chỉnh, kiểu tổng, kiểu bản ghi và newtype.
Hãy sử dụng chúng theo đúng thứ tự đó khi định hình một miền nghiệp vụ mới.

1. **Kiểu tinh chỉnh** nắm bắt các bất biến:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Kiểu tổng** nắm bắt các phương án thay thế phải được xử lý vét cạn:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Kiểu bản ghi** gộp các trường có tên:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Newtype** phân biệt các kiểu nguyên thủy giống nhau về cấu trúc:
   `type UserId is (Int) { self > 0 };`.

Đừng vội dùng `Int` / `Text` thuần túy khi một newtype có thể giải quyết rõ ràng hơn.

## Làm cho các trạng thái không hợp lệ không thể biểu diễn được {#make-invalid-states-unrepresentable}

Trình biên dịch chỉ có thể ngăn chặn những sai sót mà bạn đã mã hóa thành kiểu. Hãy đánh đổi
các bước kiểm tra phòng thủ lúc chạy lấy biểu diễn ở cấp độ kiểu:

```verum
// Yếu — mọi nơi gọi đều phải nhớ kiểm tra
fn process(user: User, is_authenticated: Bool) { ... }

// Mạnh — chính kiểu dữ liệu khẳng định việc kiểm tra đã diễn ra
fn process(user: AuthenticatedUser) { ... }
```

## Giữ các vị từ tinh chỉnh gọn nhẹ {#keep-refinements-small}

Một vị từ ngắn có thể quyết định được chỉ tốn của bộ giải SMT vài mili-giây; một vị từ
phức tạp với lượng từ, thao tác chuỗi và tham chiếu chéo giữa các tham số
có thể tốn hàng giây. Nếu một tinh chỉnh phình to, hãy tách thành một hàm
vị từ thuần túy có tên — nó tái sử dụng các mảnh chứng minh và giúp bộ giải chạy nhanh hơn.

## Bắt đầu với `@verify(static)`, nâng cấp khi thực sự đáng giá {#start-with-verify-static-upgrade-where-it-pays}

Các hồ sơ `application` và `systems` mặc định sử dụng `@verify(runtime)`
(và `[verify].default_strategy` mặc định là `"formal"` khi bạn gọi
`verum verify`), vì vậy hãy chủ động chọn `@verify(static)` ở những nơi bạn muốn
kiểm tra luồng dữ liệu/CBGR nhanh tại thời điểm biên dịch mà không cần SMT. Hãy dùng
`@verify(formal)` cho các hàm nơi hợp đồng thực sự lập luận về giá trị, và dùng
`@verify(thorough)` cho mã nguồn trọng yếu về an toàn: mật mã học, bất biến giao thức,
và nhân hệ thống.

## Ưu tiên đồng thời có cấu trúc {#prefer-structured-concurrency}

Mọi `spawn` cần hoàn thành trước khi hàm gọi trả về đều thuộc về
bên trong một `nursery`. Các tác vụ chạy nền kiểu "bắn và quên" (bộ đẩy metric,
vòng lặp chạy dài) thuộc về bên dưới một `Supervisor`. `spawn` trần chỉ dành cho
những việc rất ngắn kiểu "chạy ngay đi, chúng ta không cần chờ".

## Đưa ngữ cảnh vào chữ ký kiểu {#make-contexts-part-of-the-type-signature}

Nếu hàm của bạn dùng `Database`, hãy nói rõ: `using [Database]`. Đừng
giấu nó sau một "cấu hình toàn cục". Trình biên dịch lan truyền khai báo này
qua `spawn` và `.await`; các bài kiểm thử có thể `provide` một bản giả lập
mà không cần bất kỳ framework mock nào.

Nhóm các tập hợp phổ biến vào `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Ưu tiên `&T` hơn `&checked T`, và `&checked T` hơn `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **Mặc định dùng `&T`.** Phân tích thoát (escape analysis) sẽ nâng cấp phần lớn trong số đó.
- **Chỉ định rõ `&checked T`** khi ngay cả một phép kiểm tra CBGR `< 15 ns` cũng quan trọng và
  bạn muốn trình biên dịch chứng minh rằng có thể bỏ qua bước kiểm tra.
- **Chỉ dùng `&unsafe T`** khi bạn cần FFI hoặc các thao tác nguyên thủy; luôn đi kèm
  với một chú thích `// SAFETY: ...`.

## Trả về `Result<T, E>`, lan truyền bằng `?` {#return-result-propagate-with}

Đừng panic trước các lỗi có thể phục hồi. Một thư viện bị panic khi gặp đầu vào không hợp lệ
sẽ khó kết hợp hơn nhiều so với thư viện trả về `Result`.

## Dùng kiểu tổng lỗi định kiểu cho ranh giới thư viện {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Bên gọi có thể `match` một cách chính xác; các thay đổi ở tầng dưới không làm vỡ
logic xử lý tại điểm gọi.

## Ưu tiên `Maybe` thay cho các giá trị canh gác {#embrace-maybe-over-sentinel-values}

`Maybe.None` rõ ràng hơn nhiều so với `-1`, `""`, hay `List.new()` dùng làm
giá trị giữ chỗ. Trình biên dịch buộc phải xử lý; còn giá trị canh gác thì dễ mục nát theo thời gian.

## Giữ hàm ngắn gọn; tách nhỏ một cách dứt khoát {#keep-functions-short-extract-ruthlessly}

Chữ ký kiểu chi tiết của Verum khiến các hàm dài trở nên nặng nề. Đó là
một chủ ý thiết kế — nó thúc đẩy bạn hướng tới các đơn vị nhỏ gọn, dễ kết hợp. Hãy nhắm tới
các hàm có hợp đồng rõ ràng; để hệ thống kiểu tự làm tài liệu cho chúng.

## Ưu tiên iterator thay cho vòng lặp theo chỉ số {#prefer-iterators-to-index-based-loops}

```verum
// Không nên
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Nên
for x in xs.iter() {
    process(x);
}
```

Iterator dễ kết hợp, an toàn về giới hạn mảng, và cho phép chuyển sang các biến thể
song song / lười (lazy) mà không cần tái cấu trúc.

## Tổ chức các bộ `@test` dưới `tests/` {#write-test-near-the-code-under-test}

`verum test` tự động tìm các hàm `@test`, `@test_case` và `@property` cấp cao nhất
trong các tệp `.vr` theo đệ quy dưới `tests/` (các mô-đun `@cfg(test)` nội tuyến
bên trong `src/` không được `verum test` phát hiện). Hãy phản chiếu cấu trúc
mô-đun `src/` của bạn vào bên trong `tests/` — ví dụ `src/date.vr` đi cặp với
`tests/date_test.vr` — để các kiểm thử đơn vị vẫn dễ tìm mà không trộn lẫn mã
trợ giúp chỉ dùng cho kiểm thử vào mã nguồn sản phẩm.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Kiểm thử thuộc tính cho mọi thứ mang tính đại số {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Trình chạy kiểm thử của Verum tích hợp sẵn kiểm thử dựa trên thuộc tính. Hãy dùng nó cho
các bất biến cấu trúc dữ liệu, kiểm tra khứ hồi (round-trip) của trình phân tích cú pháp, và bất kỳ thứ gì khác
có đặc tả là một đồng nhất thức toán học.

## Giữ bộ khung `@bench` tập trung {#keep-bench-harnesses-focused}

`verum bench` tự động tìm các hàm `@bench` không tham số dưới `benches/`,
`tests/` và `src/` (đặt chúng trong `benches/` giúp tách biệt phần thiết lập
benchmark khỏi mã thư viện):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Chạy bằng `verum bench`. Giữ các bài benchmark có ý nghĩa: đừng so sánh
mã nặng về khởi tạo (constructor) trừ khi đó chính là thứ bạn đang muốn đo.

## Tài liệu là sản phẩm bàn giao hạng nhất {#documentation-is-a-first-class-deliverable}

Dùng `///` trên mọi mục `public`. Đưa vào một ví dụ ngắn khi chữ ký hàm
chưa tự giải thích hết ý nghĩa. Trình sinh tài liệu (`verum doc`) sẽ trích xuất chúng thành
một trang web có thể điều hướng được.

## Tổ chức một cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # tái xuất API công khai
│   ├── types.vr           # các kiểu cốt lõi
│   ├── parser.vr          # mỗi khái niệm một tệp
│   ├── serde.vr
│   └── internal/          # các hàm trợ giúp nội bộ (không công khai)
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Bề mặt đặt tên — theo thứ tự {#naming-surface-in-order}

1. **Danh từ** — `User`, `Request`, `Connection`.
2. **Tính từ** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Động từ** — `process`, `validate`, `connect`.
4. **Trạng từ** (hiếm gặp) — `eagerly_collect`, `lazily_map`. Chỉ dùng khi
   có cả biến thể rẻ lẫn biến thể tốn kém và cả hai đều đáng giữ lại.

## Đừng tham số hóa quá mức {#don-t-over-parameterise}

Một hàm nhận `Collection<Display + Hash + Ord>` có lẽ đang
ôm đồm quá nhiều việc. Hãy thiên về các kiểu cụ thể cho đến khi tính đa hình
thực sự xứng đáng với chi phí của nó. Chỉ thêm generic khi bạn đã có hai nơi gọi cụ thể.

## Tối ưu hóa sau khi đo hiệu năng {#optimise-after-profiling}

`verum profile` và `verum bench` là nguồn chân lý của bạn. Đừng
tối ưu hóa thủ công trước khi đo lường — phân tích thoát (escape analysis) của CBGR hoạt động tốt đến mức đáng kinh ngạc,
và LLVM còn làm tốt hơn thế nữa. Sự kết hợp này thường đánh bại mã viết tay được cho là
"tối ưu".

## Xem thêm {#see-also}

- **[Hướng dẫn phong cách](/vi/docs/guides/style-guide)** — các quy tắc ở mức
  chi tiết hơn.
- **[Các mẫu tinh chỉnh](/vi/docs/cookbook/refinements)**.
- **[Nursery](/vi/docs/cookbook/nursery)**.
