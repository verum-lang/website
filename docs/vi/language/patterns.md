---
sidebar_position: 9
title: Mẫu
description: "Tài liệu Verum: Mẫu."
locale: "vi"
canonicalId: "language/patterns"
canonicalSha256: "a78a727750eca339"
slug: "/vi/docs/language/patterns"
---

# Mẫu {#patterns}

Mẫu (pattern) xuất hiện trong các nhánh `match`, ràng buộc `let`, tham số hàm,
`if let`, `while let` và `for`.

## Mẫu đơn giản {#simple-patterns}

| Mẫu | Khớp với |
|-----|----------|
| `42`, `"str"`, `true`, `'c'` | hằng nguyên thủy chính xác |
| `x`, `name` | ràng buộc giá trị vào tên |
| `_` | bất kỳ giá trị nào, không ràng buộc |
| `..` | phần còn lại (trong tuple / mảng / bản ghi) |
| `mut x` | ràng buộc và đánh dấu là có thể thay đổi |
| `ref x` | mượn bất biến giá trị được khớp |
| `ref mut x` | mượn khả biến giá trị được khớp |

## Mượn tải trọng của biến thể {#borrowing-variant-payloads}

Hãy chọn đầu vào cho `match` tùy theo việc bạn cần kiểm tra hay thay đổi
giá trị gốc. Khớp `&value` sẽ mượn bất biến các tải trọng (payload) của nó; khớp
`&mut value` sẽ mượn khả biến chúng. Một phương thức được gọi trên ràng buộc tải trọng khả biến
sẽ cập nhật tải trọng gốc, kể cả khi biến thể là một trường của bản ghi.

Một tham chiếu tới tải trọng cũng có thể là kết quả của `match`. Nó tiếp tục mượn
nguồn của mình sau khi phạm vi của mẫu kết thúc: biến thể gốc không thể bị
thay thế trong khi tham chiếu đó vẫn còn sống. Mọi nhánh đi tới phần tiếp theo
đều đóng góp nguồn có thể có của nó; một nhánh trả về trực tiếp từ
hàm không đóng góp kết quả tại đó. Trả về một tham chiếu tới vùng lưu trữ cục bộ
không kéo dài thời gian sống của vùng lưu trữ đó.

Một số phép mượn được giữ bảo toàn một cách thận trọng cho tới khi khối bao quanh kết thúc.
Hãy dùng một khối trả về kết quả sở hữu (owned) khi mã phía sau cần thay đổi
giá trị gốc sau khi kiểm tra.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Một mẫu `ref mut` tường minh mượn từng trường tải trọng riêng lẻ. Cách này hoạt động
với cả biến thể dạng tuple lẫn biến thể có trường đặt tên. Gán giá trị qua tham chiếu
bằng `*binding = value`:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` làm cho ràng buộc cục bộ có thể gán lại; nó không yêu cầu một phép mượn
khả biến đối với trường gốc. Hãy dùng `ref mut` hoặc đầu vào match khả biến khi
thay đổi phải tác động tới giá trị gốc. Một phép mượn bất biến không cho phép
thay đổi dữ liệu. Các ví dụ trên thực thi thông qua trình thông dịch.

## Tuple và mảng {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Bản ghi {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Cũng hỗ trợ viết tắt tên trường
let User { id, email, .. } = user;
```

## Biến thể {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Khoảng giá trị {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` là khoảng nửa mở (loại trừ cận trên); `..=` là khoảng đóng (bao gồm cận trên).

## Mẫu Hoặc {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Mẫu Và {#and-patterns}

`&` yêu cầu mọi mẫu thành phần đều phải khớp. Một ràng buộc không loại bỏ
giới hạn của thành phần khác:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Biểu thức bảo vệ {#guards}

Biểu thức bảo vệ (guard) là một điều kiện boolean được ước lượng sau khi mẫu của nó khớp:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Một nhánh có điều kiện không cung cấp độ bao phủ vô điều kiện. Trình kiểm tra mã nguồn
thông thường không tự động chứng minh các biểu thức bảo vệ tùy ý: ngay cả các điều kiện
bù trừ nhau về mặt toán học vẫn đòi hỏi một nhánh bao phủ vô điều kiện,
trừ khi độ bao phủ của chúng được xác lập độc lập qua một đường dẫn chứng minh được hỗ trợ.

## Kiểm tra độ bao phủ {#coverage-checking}

Trình biên dịch kiểm tra độ bao phủ cho kiểu boolean, kiểu tổng, `Int` và `Float` trong cả
biểu thức có chú thích kiểu lẫn biểu thức được suy diễn. Các khoảng `Int` được kiểm tra trên toàn bộ
miền số nguyên có dấu 64-bit, với các điểm đầu mút đóng và mở chính xác. Ví dụ,
phân hoạch này không cần ký tự đại diện:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Các kiểu tinh chỉnh số nguyên có thể thu hẹp miền giá trị cần bao phủ. Trình kiểm tra
mã nguồn nhận diện các phép so sánh giữa đối tượng được khai báo và các hằng nguyên
số nguyên, kết hợp bằng `&&`, `||` và `!`, bao gồm cả các kiểu tinh chỉnh lồng nhau:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Các vị từ không được hỗ trợ sẽ không xác lập được miền hẹp hơn hay biện minh cho một
phản ví dụ. Ví dụ, ràng buộc chia lấy dư (modulo) cần có độ bao phủ vô điều kiện
khi trình kiểm tra độ bao phủ không thể xác lập tập giá trị hợp lệ của nó. Việc kiểm tra một vài
giá trị trong một khoảng không bao giờ xác lập độ bao phủ cho toàn bộ khoảng đó.

Mẫu hằng `Float` dùng phép bằng IEEE. Hãy luôn thêm một nhánh dự phòng: `NaN` không
bằng bất kỳ hằng số thực dấu phẩy động nào. Mẫu Hoặc hợp nhất độ bao phủ; mẫu Và
lấy giao của chúng.

Một trường hợp thiếu đã được xác lập sẽ phát sinh lỗi `E0601`. Khi các nhánh có điều kiện ngăn cản
việc xác lập độ bao phủ, chẩn đoán sẽ báo **độ bao phủ chưa được xác lập (coverage is not established)**;
nó không đưa ra một ứng viên chưa được chứng minh như là một phản ví dụ. Studio và LSP
giữ nguyên sự phân biệt đó.

Phân tích độ bao phủ chưa đầy đủ cho mọi mẫu phức hợp. Một số mẫu lồng nhau
của bản ghi, mảng, kiểm tra kiểu và view có thể phát sinh `W0601` khi không thể
xác lập độ bao phủ. Cảnh báo này không chứng nhận tính toàn phần. Nếu không có nhánh nào khớp lúc
chạy, trình thông dịch báo lỗi match không vét cạn; nó không tự động thực thi
nhánh cuối cùng một cách vô điều kiện.

## Kiểm tra kiểu {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` là một mẫu khớp với các giá trị có kiểu thời điểm chạy (runtime type) là `T`
và thu hẹp kiểu của ràng buộc. Nó cũng tồn tại dưới dạng biểu thức cho các vị từ
boolean:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Mẫu tham chiếu {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // giải tham chiếu rồi phân rã
    &(ref a, _)  => ...,     // giữ `a` dưới dạng tham chiếu
}
```

## Mẫu chủ động {#active-patterns}

Mẫu chủ động là các trình khớp có tên do người dùng định nghĩa. Chúng có hai dạng:

### Toàn phần (trả về boolean) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Bán phần (trả về `Maybe` — trích xuất giá trị) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## Phần còn lại {#rest}

`..` bỏ qua các trường hoặc phần tử:

```verum
let Point { x, .. } = p;              // bỏ qua các trường khác
let [first, .., last] = xs;           // lấy phần tử đầu và cuối, bỏ qua ở giữa
match tuple { (a, _, _, d) => ..., }  // theo vị trí (đối với tuple)
```

## Tính vét cạn {#exhaustiveness}

Các biểu thức `match` được kiểm tra độ bao phủ trên `Bool`, kiểu tổng
(`Variant`), `Int` và `Float` (bao gồm cả tham chiếu và các kiểu tinh chỉnh
số nguyên được nhận diện). Các trường hợp bị thiếu tạo ra lỗi `E0601`; các mẫu lồng nhau phức tạp mà ở đó không thể
xác lập độ bao phủ ma trận đầy đủ sẽ phát ra `W0601` (xem
[Kiểm tra độ bao phủ](#coverage-checking)).

### Cách quyết định tính vét cạn {#how-exhaustiveness-is-decided}

Mỗi nhánh trở thành một hàng trong ma trận độ bao phủ; mỗi cột tương ứng với
một thành phần của biểu thức đối chiếu (scrutinee). Thuật toán đặt hai câu hỏi:

1. **Mọi giá trị đều có thể tới được không?** — với mỗi hàm tạo của
   kiểu đối chiếu, kiểm tra xem có hàng nào bao phủ nó không. Các hàm tạo bị thiếu
   tạo ra lỗi `E0601`.
2. **Mọi nhánh đều hữu ích không?** — một hàng phía sau chỉ *hữu ích* khi nó
   khớp được điều gì đó mà không hàng nào phía trước khớp. Các hàng dư thừa
   tạo ra cảnh báo `W0602 unreachable pattern`.

Độ bao phủ cho từng loại mẫu:

| Loại mẫu | Cách xử lý |
|----------|------------|
| Ký tự đại diện / định danh | Bao phủ mọi thứ (kết thúc phân tích) |
| Hằng nguyên thủy | Bao phủ đúng một giá trị |
| Biến thể / bản ghi / tuple | Đệ quy: phân tách tích hoặc tổng |
| Khoảng giá trị | Số học khoảng — phát hiện khe hở và chồng lấn |
| Hoặc | Hợp của các nhánh thay thế |
| Và | Giao bảo toàn (ngặt hơn cả hai thành phần) |
| Biểu thức bảo vệ | **Bảo toàn** — coi như *có thể thất bại* |
| Chủ động (`Bool`) | Bảo toàn, giống như biểu thức bảo vệ |
| Chủ động (`Maybe<T>`) | Khớp hàm tạo, như `Some/None` |
| Chủ động (trả về biến thể) | Kiểm tra vét cạn đầy đủ trên các biến thể trả về |
| TypeTest (`x is T`) | Độ bao phủ trên các biến thể của kiểu được kiểm tra |
| Luồng (Stream) | Các trường hợp rỗng / một / hai phần tử trở lên |

### Biểu thức bảo vệ không bao giờ tự chứng minh tính vét cạn (mặc định) {#guards-never-prove-exhaustiveness-by-default}

Vì biểu thức bảo vệ có thể ước lượng thành sai, một biểu thức `match` mà mọi nhánh đều có
biểu thức bảo vệ là **không** vét cạn:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` not covered — both guards are false for x == 0
}
```

Hãy thêm một nhánh không có biểu thức bảo vệ (`0 => zero()` hoặc `_ => other()`) để khép kín
biểu thức `match`.

### Kiểm chứng biểu thức bảo vệ bằng SMT {#guard-verification-with-smt}

Bật tùy chọn kiểm chứng SMT hình thức cho các biểu thức bảo vệ boolean và số học bằng `@verify(formal)` khi tính năng kiểm chứng biểu thức bảo vệ bằng SMT được bật:

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT chứng minh ba biểu thức bảo vệ phân hoạch Int
    }
}
```

Bộ giải sẽ chứng minh (hoặc bác bỏ) rằng phép tuyển của các biểu thức bảo vệ bao phủ hết
kiểu đối chiếu. Các trường hợp không chứng minh được sẽ hạ cấp xuống `W0603 match with all
guarded patterns (may fail)` thay vì âm thầm cho qua.

### Mẫu chủ động trả về biến thể {#variant-returning-active-patterns}

Một mẫu chủ động tùy chỉnh trả về một *kiểu tổng* cho phép trình biên dịch
chứng minh tính vét cạn ngay cả khi phép khớp trông giống do người dùng tự định nghĩa:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // được chứng minh vét cạn — không cần ký tự đại diện
}
```

### Phát hiện khoảng chồng chéo {#range-overlap-detection}

Các khoảng chồng chéo kích hoạt cảnh báo `W0606`, và trình biên dịch gợi ý một
cách phân hoạch:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Mã lỗi và cảnh báo {#error-and-warning-codes}

| Mã | Mức độ | Ý nghĩa |
|----|--------|---------|
| E0601 | lỗi | khớp mẫu không vét cạn |
| W0602 | cảnh báo | mẫu không thể tới được (unreachable) |
| W0603 | cảnh báo | mọi nhánh đều có biểu thức bảo vệ — match có thể thất bại |
| E0604 | lỗi | mẫu không hợp lệ cho kiểu của biểu thức đối chiếu |
| W0605 | cảnh báo | `is T` trên một kiểu cụ thể (dư thừa) |
| W0606 | cảnh báo | các mẫu khoảng giá trị chồng chéo nhau |
| W0607 | cảnh báo | khoảng đã được bao phủ hoàn toàn bởi các nhánh trước đó |

### Các tùy chọn cấu hình {#configuration-knobs}

Bộ kiểm tra tính vét cạn cung cấp bốn bề mặt cấu hình, mà mỗi trường trên đó đều điều khiển trực tiếp hành vi phân tích. `ExhaustivenessConfig` chính và biến thể mẫu phụ thuộc chia sẻ cùng ngữ nghĩa phát sinh chẩn đoán — việc bật/tắt `warn_all_guarded` hoặc `max_witnesses` tạo ra hành vi quan sát được giống nhau thông qua cả hai bộ kiểm tra.

#### `ExhaustivenessConfig` (nhánh chính) {#exhaustivenessconfig-main-path}

| Trường | Mặc định | Điều khiển gì |
|--------|----------|---------------|
| `max_witnesses` | `3` | Cắt bớt danh sách liệt kê các trường hợp chưa được bao phủ sau khi bước kiểm tra chuẩn / có nhận thức kiểu tinh chỉnh điền vào danh sách. `0` nghĩa là "không giới hạn"; bất kỳ giá trị dương nào cũng giới hạn số lượng liệt kê để khống chế kích thước chẩn đoán trên các biểu thức đối chiếu có lực lượng bùng nổ. |
| `check_redundancy` | `true` | Bật/tắt lượt kiểm tra dư thừa trên ma trận. |
| `warn_all_guarded` | `true` | Khi mọi mẫu trong một `match` không rỗng đều mang biểu thức bảo vệ, phát ra cảnh báo W0603 `AllGuarded` vào danh sách `warnings` của kết quả. |
| `use_refinement` | `true` | Định tuyến các kiểu tinh chỉnh (`Int{x: x > 0}` v.v.) qua phân tích có nhận thức tinh chỉnh để loại bỏ các trường hợp bất khả thi. |
| `use_smt_guards` | `false` | Công tắc chính cho nhánh kiểm chứng biểu thức bảo vệ dùng SMT. Nhánh này cũng yêu cầu `guard_verifier` là `Some` (bên gọi truyền vào từ `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| Thời gian chờ truy vấn biểu thức bảo vệ | `100` ms | Được chuyển tiếp vào `SmtGuardConfig.timeout_ms` khi chạy kiểm chứng biểu thức bảo vệ hình thức. |
| `guard_verifier` | `None` | `&dyn GuardVerifier` tùy chọn được tiêm vào (trait Rust nội bộ của trình biên dịch nằm trong `verum_types`; các cài đặt bộ điều hợp cụ thể nằm trong `verum_smt`). |

#### `CacheConfig` {#cacheconfig}

| Trường | Mặc định | Điều khiển gì |
|--------|----------|---------------|
| `max_entries` | `10_000` | Ngưỡng kích hoạt loại bỏ kiểu LRU. |
| `max_age` | `5 min` | Thời hạn hết hiệu lực mỗi mục trước khi tính toán lại. |
| `enable_structural_cache` | `true` | Công tắc chính. Khi là `false`, `get` luôn trượt (miss) và `put` không làm gì — hữu ích để ghim tính đúng đắn hoặc gỡ lỗi bất biến bộ nhớ đệm. |
| `track_type_definitions` | `true` | Băm các định nghĩa kiểu vào khóa bộ nhớ đệm để việc định nghĩa lại một kiểu làm mất hiệu lực các mục phụ thuộc. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Trường | Mặc định | Điều khiển gì |
|--------|----------|---------------|
| `max_witnesses` | `3` | Giới hạn số lượng trường hợp chưa được bao phủ được liệt kê. |
| `check_redundancy` | `true` | Bật/tắt lượt kiểm tra dư thừa trên ma trận. |
| `warn_all_guarded` | `true` | Phát sinh chẩn đoán W0603 `AllGuarded` khi mọi mẫu đều mang biểu thức bảo vệ. Được bộc lộ qua `warn_all_guarded_enabled()`. |
| `use_smt_for_guards` | `false` | Được bộc lộ qua `use_smt_for_guards_enabled()`. Các trình điều phối hạ lưu bọc bộ kiểm tra với một `SmtGuardVerifier` (từ `verum_smt`) sẽ tham khảo cờ này để quyết định có đưa các mẫu có biểu thức bảo vệ qua SMT trước khi tuyên bố match là vét cạn hay không. |
| `track_index_refinements` | `true` | Theo dõi các tinh chỉnh chỉ mục theo từng mẫu cho các biểu thức đối chiếu phụ thuộc và được chỉ mục. |

#### `SmtGuardConfig` (giao diện verum_types, cài đặt verum_smt) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Trường | Mặc định | Điều khiển gì |
|--------|----------|---------------|
| `timeout_ms` | `100` | Thời gian chờ mỗi truy vấn được chuyển tiếp tới bộ điều hợp giải đang hoạt động. |
| `max_guards` | `10` | Bỏ qua phân tích SMT khi số lượng biểu thức bảo vệ vượt quá ngưỡng này — quay về kết luận chỉ dựa trên cú pháp với `skipped: true`. |
| `extract_witnesses` | `true` | Xác định có đưa các phản ví dụ SAT lên thành các mục `SmtWitness` hay không. |
| `max_witnesses` | `1` | Giới hạn số lượng chứng nhân phản ví dụ biểu thức bảo vệ SMT được trích xuất cho mỗi phép match. |
| `detect_redundancy` | `true` | Xác định có chạy lượt kiểm tra dư thừa song song với kiểm tra độ bao phủ hay không. |

## Sinh chứng nhân {#witness-generation}

Khi kiểm tra độ bao phủ xác lập được các trường hợp bị thiếu, `E0601` báo cáo trực tiếp các mẫu chứng nhân cụ thể
chưa được bao phủ (`non-exhaustive patterns: \`...\` not
covered`, bị chặn trên bởi `max_witnesses`). Khi các biểu thức bảo vệ có điều kiện hoặc các mẫu phức tạp
chưa được hỗ trợ ngăn cản việc xác lập một phản ví dụ cụ thể, chẩn đoán sẽ
báo cáo rõ ràng rằng độ bao phủ của match chưa được xác lập thay vì tự bịa ra
một chứng nhân.

IDE hiển thị các chẩn đoán này theo thời gian thực thông qua LSP.

## Hiệu năng {#performance}

Thuật toán kiểm tra tính hữu ích có độ phức tạp điển hình O(n²) và được ghi nhớ (memoise) qua các biểu thức
match bằng bộ nhớ đệm LRU. Ngân sách mục tiêu: dưới 10 ms cho các phép match
điển hình, dưới 100 ms cho các phép match lồng sâu với hàng chục
mẫu Hoặc.

## Mẫu bất khả bác {#irrefutable-patterns}

Trong `let` và tham số hàm, mẫu phải khớp với mọi giá trị
của kiểu (bất khả bác — irrefutable). `Point { x, y }` là bất khả bác (bản ghi
chỉ có một hình dạng duy nhất); `Shape.Circle { .. }` thì không (nó chỉ là một biến thể
trong số nhiều biến thể).

## Xem thêm {#see-also}

- **[Hàm](/vi/docs/language/functions)** — cách tính vét cạn
  tương tác với `ensures` và tính toàn phần.
- **[Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — thu hẹp kiểu của
  một ràng buộc thông qua mẫu bảo vệ của nó.
- **[Kiểu phụ thuộc](/vi/docs/language/dependent-types)** — khớp mẫu
  được chỉ mục theo độ dài và hình dạng.
- **[Sổ tay → mẫu tinh chỉnh](/vi/docs/cookbook/refinements)**.
