---
sidebar_position: 5
title: Tham quan ngôn ngữ
description: "Chuyến tham quan Verum trong mười phút — kiểu dữ liệu, giao thức, kiểu tinh chỉnh, tham chiếu, ngữ cảnh, đồng thời, kiểm chứng và siêu lập trình."
locale: "vi"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/vi/docs/getting-started/tour"
---

# Tham quan ngôn ngữ {#language-tour}

Mười phút. Mười một tính năng cốt lõi. Không rườm rà. Một bản khảo sát cú pháp nhanh —
mọi đoạn mã đều là mã Verum thực thụ, không phải mã giả, dù một số mục sau được
rút gọn để giữ trọng tâm vào từng tính năng.

## Thử ngay trong 30 giây {#try-it-in-30-seconds}

Sao chép chương trình độc lập này vào `tour.vr` và chạy `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Hãy xem mười một mục bên dưới như một tấm bản đồ; hãy theo liên kết chương tương ứng
ở cuối trang để xem phiên bản đầy đủ và hoàn chỉnh của từng tính năng.

## 1. Kiểu dữ liệu và hàm {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` khai báo một bản ghi.
- Thân hàm là các biểu thức; biểu thức cuối cùng được trả về.
- Không có dấu chấm phẩy ở cuối biểu thức trả về.

## 2. Kiểu tổng {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` khai báo một kiểu tổng.
- `Heap<T>` là một vùng cấp phát sở hữu trên heap. `Tree<T>` tự tham chiếu chính nó
  nên cần gián tiếp qua con trỏ heap.
- `match` trên kiểu tổng kèm gắn kết trường ký tự đại diện `..`.

## 3. Tham số hóa kiểu và giao thức {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` là một giao diện (giao thức).
- `implement<T: Bound> P for X { ... }` cung cấp phần triển khai.
- `&Self` là kiểu của đối tượng nhận (receiver); không cần cú pháp `self:` rườm rà.

## 4. Kiểu tinh chỉnh {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT giải phóng ràng buộc tinh chỉnh trên kết quả
}
```

Các vị từ tinh chỉnh là một phần của kiểu dữ liệu. Chúng được kiểm tra tại
các ranh giới nơi giá trị đi từ không ràng buộc sang được tinh chỉnh, và bị xóa bỏ
khi chạy nếu chứng minh thành công. Bộ định tuyến năng lực SMT
(`verum_smt::SmtBackendSwitcher`) chọn backend — một bộ điều hợp đơn lẻ hoặc
một tổ hợp (portfolio) — dựa trên tổ hợp lý thuyết của vị từ.

## 5. Tham chiếu ba tầng {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* mục tiêu kiểm tra CBGR < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — trình biên dịch đã kiểm chứng */ }
fn escape (x: &unsafe T)  { /* 0 ns — yêu cầu chứng minh an toàn thủ công */ }
```

Hãy bắt đầu với `&T`. Đo hiệu năng (profile). Khi phân tích thoát (escape analysis) chứng minh được một tham chiếu
không thể lơ lửng (dangle), hãy nâng cấp nó lên `&checked T`. Chỉ dùng `&unsafe T` khi
bạn có một nghĩa vụ an toàn mà trình biên dịch không thể kiểm chứng và bạn sẵn sàng
tự giải phóng nghĩa vụ đó bằng kiểm tra thủ công. Kiểm tra CBGR (tham chiếu thế hệ dựa trên quyền năng) nằm trong `verum_cbgr`
với ngân sách thiết kế `< 15 ns`.

## 6. Ngữ cảnh tường minh {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Không có biến toàn cục. Không có `@Autowired`. Các ngữ cảnh được khai báo trong chữ ký hàm,
lan truyền qua đồ thị lời gọi, và bị xóa bỏ khi được phân giải tĩnh.

## 7. Bất đồng bộ + đồng thời có cấu trúc {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` và `.await`.
- `nursery { ... }` là một phạm vi đồng thời có cấu trúc: mọi tác vụ được sinh ra (`spawn`)
  đều được chờ hoàn tất (join) hoặc hủy bỏ trước khi `nursery` trả về.
- Các ngữ cảnh tự động chảy xuyên qua `spawn`.

## 8. Kiểm chứng {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` là một hậu điều kiện.
- `invariant` và `decreases` giúp vòng lặp được chứng minh tự động.
- `@verify(formal)` yêu cầu kiểm chứng ở mức SMT. Verum cung cấp
  **13 chiến lược kiểm chứng** dọc theo một thang đơn điệu — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent`, và `synthesize` — cùng với lối thoát có theo dõi kiểm toán `assume`
  (kiểm tra bảng kê chứng minh và tiên đề với `verum audit --proof-honesty` và
  các định đề bên ngoài với `verum audit --framework-axioms`). Xem
  [Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification).

## 9. Kiểu phụ thuộc và định lý {#9-dependent-types-and-theorems}

Kiểu phụ thuộc cho phép kiểu dữ liệu phụ thuộc vào giá trị, và khai báo `theorem`
cho phép bạn phát biểu và kiểm tra các tính chất đại số ngay bên cạnh mã thông thường:

```verum
/// Cặp phụ thuộc (Σ-type): vectơ được lập chỉ mục theo độ dài.
type SizedVec is n: Int, data: [Int; n];

/// Hàm phụ thuộc (Π-type): kiểu trả về phụ thuộc vào giá trị của đối số.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Kiểu Σ (`n: Int, data: [Int; n]`) và kiểu Π (`[Int; n]`) cùng tồn tại
  với các kiểu tinh chỉnh và tham số hóa kiểu thông thường.
- `requires` / `ensures` gắn các hợp đồng được kiểm tra trực tiếp vào hàm
  và định lý.
- `proof by ...` gọi các chiến thuật tích hợp sẵn — bao gồm `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt`, và các chiến thuật miền bậc cao hơn
  (`cubical`, `category_simp`, `category_law`, `descent_check`). Xem
  [Danh mục chiến thuật](/vi/docs/reference/tactics).

## 10. Siêu lập trình {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` sinh các bản triển khai giao thức tất định cho
  `Clone`, `PartialEq`, `Eq`, `Hash`, và (đối với bản ghi không rỗng) `Ord`
  cùng `Default`. Xem [Triển khai dẫn xuất](/vi/docs/language/meta/derives).
- `meta fn` chạy tại thời điểm biên dịch với cùng cú pháp và hệ thống kiểu
  của Verum; `quote { ... }` xây dựng các phân mảnh AST một cách hợp vệ sinh (hygienic).
- Các siêu hàm tích hợp tại thời điểm biên dịch (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) đều dùng tiền tố `@`
  — không bao giờ dùng `!` kiểu Rust.

## 11. Nhân tin cậy {#11-the-trusted-kernel}

Mọi công việc chứng minh — chiến thuật, giải phóng qua SMT, phép rút gọn lập phương, và
các tiên đề `@framework(id, "citation")` được trích dẫn tường minh — đều tạo ra các hạng thức
chứng minh được kiểm tra bởi `verum_kernel`, nhân kiểu LCF đóng vai trò bộ kiểm tra
tin cậy **duy nhất** trong ngăn xếp của Verum. Nó được giữ trong ngân sách kiểm toán
một người rà soát / một phiên và đi kèm một bộ kiểm thử thư viện đồ sộ
ghim chặt từng quy tắc gán kiểu.

```bash
$ verum audit --framework-axioms    # liệt kê mọi tiên đề bên ngoài được giả định
$ cargo test -p verum_kernel        # chạy lại bộ kiểm thử của nhân tin cậy
```

Một lỗi ở bất kỳ đâu bên ngoài nhân chỉ biểu hiện thành "từ chối một chương trình
hợp lệ" hoặc "phát lại chứng chỉ thất bại", không bao giờ thành "định lý sai được
chấp nhận". Xem **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**.

## Đi sâu hơn: chứng minh hình thức & HoTT lập phương {#going-deeper-formal-proofs-cubical-hott}

Khi bạn đã quen với Verum thường ngày (bản ghi, giao thức,
kiểu tinh chỉnh, ngữ cảnh và các hợp đồng `requires` / `ensures`), bạn có thể
chọn sử dụng thêm các tầng kiểm chứng hình thức sâu hơn bất cứ khi nào bài toán đòi hỏi:

- **[Chứng minh hình thức](/vi/docs/verification/proofs)** — quy nạp có cấu trúc,
  chuỗi tính toán (`calc`), các bước `have` / `show`, và chiến thuật tùy chỉnh.
- **[Lập phương & HoTT](/vi/docs/verification/cubical-hott)** — kiểu đường dẫn
  (`HottPath<T>(a, b)`), `transport`, `hcomp`, và tính đẳng cấu đơn trị tính toán được
  (computational univalence) cho suy luận đẳng thức bậc cao.
- **[Tiên đề khung](/vi/docs/verification/framework-axioms)** —
  các định đề toán học bên ngoài gắn thẻ trích dẫn được kiểm toán bằng
  `verum audit --framework-axioms`.

## Bước tiếp theo {#where-to-next}

Mỗi tính năng trên đều có một chương chuyên biệt:

- **Mô hình tư duy & Phiến đá Rosetta**: [/docs/getting-started/mental-model](/vi/docs/getting-started/mental-model)
- **Kiểu dữ liệu**: [/docs/language/types](/vi/docs/language/types)
- **Kiểu tinh chỉnh**: [/docs/language/refinement-types](/vi/docs/language/refinement-types)
- **Kiểu phụ thuộc**: [/docs/language/dependent-types](/vi/docs/language/dependent-types)
- **Tham chiếu & bộ nhớ**: [/docs/language/memory-model](/vi/docs/language/memory-model)
- **Hệ thống ngữ cảnh**: [/docs/language/context-system](/vi/docs/language/context-system)
- **Bất đồng bộ**: [/docs/language/async-concurrency](/vi/docs/language/async-concurrency)
- **Kiểm chứng tiệm tiến** (13 chiến lược + `assume`, điều phối 2 tầng): [/docs/verification/gradual-verification](/vi/docs/verification/gradual-verification)
- **Chứng minh hình thức**: [/docs/verification/proofs](/vi/docs/verification/proofs)
- **Lập phương & HoTT**: [/docs/verification/cubical-hott](/vi/docs/verification/cubical-hott)
- **Tiên đề khung** (ranh giới tin cậy): [/docs/verification/framework-axioms](/vi/docs/verification/framework-axioms)
- **Nhân tin cậy** (TCB kiểu LCF): [/docs/architecture/trusted-kernel](/vi/docs/architecture/trusted-kernel)
- **Siêu lập trình**: [/docs/language/meta/overview](/vi/docs/language/meta/overview)
