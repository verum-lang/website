---
title: "Các mẫu kiểu tinh chỉnh thực tế bạn sẽ dùng"
description: "Mô hình hóa miền với kiểu tinh chỉnh — các thành ngữ phổ biến và sự đánh đổi của chúng."
locale: "vi"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/vi/docs/cookbook/refinements"
---

# Các mẫu tinh chỉnh {#refinement-patterns}

Kiểu tinh chỉnh gắn một vị từ vào một kiểu dữ liệu: mọi giá trị thuộc kiểu
tinh chỉnh đều phải thỏa mãn vị từ đó. Bộ máy kiểm chứng hình thức kiểm tra
điều này tại thời điểm biên dịch; không có chi phí lúc chạy trừ khi tinh
chỉnh được kiểm tra hợp lệ tại một ranh giới động (giải tuần tự hóa, FFI).

Để biết văn phạm và chi tiết hình thức, xem
[language/refinement-types](/vi/docs/language/refinement-types). Trang này
là danh mục các công thức thường dùng.

## Bắt đầu nhanh {#quick-start}

Định nghĩa các bí danh miền có cận (`Port`, `Percentage`) và một vị từ tham số
tinh chỉnh được kiểm tra trực tiếp bởi hệ thống kiểu:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Chọn dạng tinh chỉnh phù hợp {#choosing-a-refinement-form}

| Dạng | Cú pháp | Phạm vi | Phù hợp nhất cho |
|---|---|---|---|
| Tinh chỉnh kiểu nội tuyến | `Int { self > 0 }` | Một giá trị đơn hoặc bí danh | Các kiểu vô hướng miền dùng lại được (`Port`, `Percentage`, `NonEmpty<T>`) |
| `where` trên toàn bộ bản ghi | `type R is { ... } where self.head < self.capacity;` | Bất biến liên trường | Các bản ghi có trường ràng buộc lẫn nhau (bộ đệm vòng, khoảng giá trị) |
| `requires` của hàm | `fn f(a: Int, b: Int) where requires b != 0` | Tiền điều kiện liên tham số | Mối quan hệ giữa hai hay nhiều đối số |
| `ensures` của hàm | `where ensures result >= lo && result <= hi` | Hậu điều kiện trên `result` | Đảm bảo tính chất đầu ra cho các bên gọi xuôi dòng |
| Tham số `meta` phụ thuộc | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Tham số kích thước tại thời điểm biên dịch | Ràng buộc độ dài/chiều có tham số hóa mà không cần mảng kích thước cố định |

## Giới hạn số học {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Các phép toán số học bảo toàn kiểu tinh chỉnh ở những nơi bộ máy kiểm chứng
có thể chứng minh được:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // vẫn dương; trình biên dịch tự kiểm chứng
}
```

Với những phép toán không bảo toàn vị từ một cách hiển nhiên, trình biên
dịch sẽ yêu cầu chứng minh — thường thông qua `@verify(formal)` hoặc mệnh
đề `ensures` tường minh.

## Bộ sưu tập đánh chỉ số theo độ dài {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // truy cập chỉ số an toàn — tinh chỉnh đã chứng minh điều đó
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // phép chia an toàn — len > 0
}
```

### Vectơ đánh chỉ số theo độ dài {#length-indexed-vectors}

Đối với vectơ có kích thước tĩnh, hãy dùng kiểu mảng thay vì danh sách tinh chỉnh:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // không cần kiểm tra độ dài
}
```

`[Float; 3]` là một kiểu riêng biệt với `List<Float>`; độ dài nằm ngay
trong kiểu, không phải trong vị từ.

## Bất biến cấu trúc {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Các vị từ được biểu diễn qua hàm do người dùng định nghĩa thay vì phép toán
số học có sẵn hoặc lượng từ bị chặn đòi hỏi cơ chế phản chiếu (reflection);
xem [verification/refinement-reflection](/vi/docs/verification/refinement-reflection).

## Văn bản kiểm tra theo mẫu {#pattern-validated-text}

Đối với các bất biến về độ dài và lớp ký tự, hãy tinh chỉnh trực tiếp `Text`
bằng các vị từ có thể quyết định:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Đối với các định dạng biểu thức chính quy đầy đủ (email, slug, UUID),
**không** gọi `self.matches(...)` trong vị từ tinh chỉnh: `Text.matches`
duyệt các lần xuất hiện chuỗi con nguyên văn thay vì đánh giá biểu thức chính
quy, và bước kiểm tra tinh chỉnh tại thời điểm biên dịch cũng không giải
quyết các lời gọi regex tùy ý lúc chạy. Hãy kiểm tra hợp lệ các định dạng
này một lần tại ranh giới hệ thống bằng `core.text.regex.Regex.new` rồi
bọc giá trị đã kiểm tra vào một kiểu mới danh nghĩa (nominal newtype):

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Xem [cookbook/regex](/vi/docs/cookbook/regex) và
[cookbook/validation](/vi/docs/cookbook/validation) để biết đầy đủ các mẫu
kiểm tra hợp lệ tại ranh giới.

## Tinh chỉnh liên tham số {#cross-parameter-refinements}

Khi một tham số ràng buộc một tham số khác:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` có nghĩa là "`hi` không được nhỏ hơn `lo`". Tinh
chỉnh kiểu trả về biểu thị kết quả đã được kẹp trong khoảng.

Đối với các ràng buộc liên tham số phức tạp, hãy dùng `requires`:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

Nghĩa vụ kiểm chứng tại mỗi điểm gọi hàm là
`0 <= start && 0 <= len && start + len <= s.len()`; nếu không thỏa mãn bất
kỳ mệnh đề nào, trình biên dịch sẽ từ chối lời gọi.

## Bất biến cấp bản ghi {#record-level-invariants}

Một tinh chỉnh trên kiểu bản ghi ràng buộc toàn bộ giá trị, gắn kết các
trường lại với nhau:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Mệnh đề `where` ở cuối là vị từ trên toàn bộ bản ghi: "bất cứ khi nào
`balance` khác không, dấu thời gian `last_activity` phải được ghi nhận" —
dạng bất biến chỉ có thể phát biểu xuyên suốt nhiều trường.

### Tinh chỉnh bộ giá trị {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // không âm nhờ kiểu tinh chỉnh
}
```

## Bất biến được bảo toàn qua các phép toán {#invariants-that-survive-operations}

Dùng mệnh đề `ensures` trên các hàm biến đổi để bảo toàn kiểu tinh chỉnh:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Bộ máy kiểm chứng hình thức sẽ giải quyết các hậu điều kiện: việc chèn tại
`partition_point` bảo toàn tính đã sắp xếp, và độ dài tăng thêm 1.

### Quan sát chỉ đọc {#read-only-observation}

Các phương thức chỉ *quan sát* một giá trị tinh chỉnh hoàn toàn miễn phí:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // phần tử cuối là lớn nhất (đã sắp xếp)
    }
}
```

## Tinh chỉnh trên kết quả hàm {#refinement-on-function-results}

Gắn nhãn tinh chỉnh cho kiểu trả về:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

Tinh chỉnh `{ self implies u.email.is_some() }` trên giá trị trả về `Bool`
nói rằng: "nếu kết quả là true, `u.email.is_some()` chắc chắn đúng." Rất
hữu ích cho *vị từ tinh chỉnh* — trả về vừa cờ báo vừa bất biến.

## Sử dụng các tinh chỉnh mà bộ kiểm chứng đã hiểu sẵn {#using-refinements-the-engine-already-understands}

Đôi khi vị từ nằm trực tiếp trong các lý thuyết có thể quyết định tích hợp
sẵn — số học, phép toán bit, đánh chỉ số, lượng từ bị chặn — và hoàn toàn
không cần phản chiếu:

```verum
type NonNegative is Float { self >= 0.0 };               // số học có thể quyết định
type Bounded     is Int   { 0 <= self && self <= 100 };  // số học có thể quyết định
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // phép toán bit
```

Các hàm trợ giúp cấu trúc tùy chỉnh cần cơ chế phản chiếu — hãy viết hàm
trợ giúp sao cho đủ điều kiện (thuần túy, một biểu thức duy nhất):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Xem [verification/refinement-reflection](/vi/docs/verification/refinement-reflection).

## Chuyển đổi và ép kiểu {#conversion-and-coercion}

Kiểu tinh chỉnh là **kiểu con** (subtype) của kiểu cơ sở của nó. Việc mở
rộng từ kiểu tinh chỉnh lên kiểu cơ sở diễn ra tự động:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // tự động mở rộng kiểu
}
```

Để thu hẹp (`Int` → `Positive<Int>`), bạn phải chứng minh vị từ:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // điều kiện nhánh chứng minh self > 0
    else     { Maybe.None }
}
```

Nhánh `if x > 0` cung cấp cho bộ máy kiểm chứng dữ kiện cần thiết để chứng
minh `x` thỏa mãn `self > 0`. Lưu ý rằng kiểm tra tinh chỉnh được thực thi
trên tham số, giá trị trả về, trường dữ liệu, liên kết `let`, tải trọng
biến thể và các kiểu tinh chỉnh có tên — không áp dụng trên vị từ nội tuyến
đặt trần bên trong đối số kiểu tổng quát (chẳng hạn `Result<Int { self >= 0 }, E>`).
Hãy đặt tinh chỉnh trên một kiểu miền có tên hoặc trực tiếp trên kiểu trả về.

## Cạm bẫy thường gặp {#pitfalls}

### Ràng buộc quá mức rất tốn kém {#overconstraining-is-expensive}

Một hàm nhận `NonEmpty<T>` đòi hỏi mọi nơi gọi phải chứng minh danh sách
không rỗng tại thời điểm biên dịch. Hãy dành kiểu tinh chỉnh cho các bất biến
thực sự gánh vác tính đúng đắn cốt lõi.

Ưu tiên dùng tinh chỉnh khi:
- Bất biến là tiền điều kiện cho tính an toàn (đánh chỉ số, phép chia).
- Bất biến mang tính sống còn cho tính đúng đắn (số dư ≥ 0).
- Ranh giới kiểu là nơi bất biến thực sự có ý nghĩa.

Tránh dùng tinh chỉnh khi:
- Bất biến chỉ mang tính cơ hội (gợi ý tối ưu hiệu năng).
- Bất biến dễ chứng minh cục bộ nhưng khó chứng minh toàn cục.
- Chi phí kiểm tra lúc chạy không đáng kể (`if` + trả về sớm).

### Tinh chỉnh không đơn điệu {#non-monotone-refinements}

`Sorted<T>` chỉ được bảo toàn qua `.push` nếu phần tử mới `>=` phần tử cuối.
Nếu bạn thường xuyên thêm phần tử tùy ý, hãy dùng `List<T>` và chỉ chuyển
đổi bằng `.sort()` khi cần tính đã sắp xếp.

### Tinh chỉnh trên trạng thái chia sẻ có thể thay đổi {#refinements-on-mutable-shared-state}

Tinh chỉnh trên `&mut T` theo dõi bất biến qua các lần quan sát, nhưng một
`Shared<Mutex<T>>` chứa giá trị tinh chỉnh `T` chỉ cưỡng chế bất biến tại
ranh giới khóa — giữa thời điểm giữ bảo vệ khóa qua `lock()` và `drop(guard)`,
các phép biến đổi trung gian có thể tạm thời đưa giá trị bên trong ra ngoài
đặc tả. Hãy thiết kế tinh chỉnh để thỏa mãn tại **các điểm giải phóng khóa**,
không phải ở giữa quá trình biến đổi.

### Chi phí tại thời điểm biên dịch {#cost-at-compile-time}

Các tinh chỉnh phức tạp làm tăng thời gian kiểm chứng. Nếu thời gian dựng
(build) tăng cao, hãy gắn chú thích `@verify(fast)` ở các điểm nóng hoặc dùng
`@verify(runtime)` trên các nhánh không thiết yếu.

## Xem thêm {#see-also}

- **[language/refinement-types](/vi/docs/language/refinement-types)** —
  tài liệu tham khảo cú pháp.
- **[verification/refinement-reflection](/vi/docs/verification/refinement-reflection)** —
  những hàm nào được phản chiếu và chúng trở thành gì.
- **[language/dependent-types](/vi/docs/language/dependent-types)** —
  khi một tinh chỉnh cần mang giá trị trong kiểu.
- **[verification/smt-routing](/vi/docs/verification/smt-routing)** —
  cách điều phối các tinh chỉnh khó.
- **[tutorials/refinement-types](/vi/docs/tutorials/refinement-types)** —
  ví dụ hướng dẫn chi tiết.
- **[tutorials/verified-data-structure](/vi/docs/tutorials/verified-data-structure)** —
  tinh chỉnh được bảo toàn qua các phép biến đổi.
