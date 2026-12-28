---
sidebar_position: 4
title: "Kiểu tinh chỉnh"
description: "Tài liệu Verum: Kiểu tinh chỉnh."
locale: "vi"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/vi/docs/language/refinement-types"
---

# Kiểu tinh chỉnh {#refinement-types}

**Kiểu tinh chỉnh** (refinement type) là một kiểu dữ liệu đi kèm một vị từ mà mọi giá trị thuộc kiểu đó phải thỏa mãn. Các vị từ được viết trong phân mảnh tinh chỉnh của Verum — một tập con khả quyết (decidable subset) mà tầng SMT có thể suy luận trực tiếp.

## Bắt đầu nhanh {#quick-start}

Mã hóa trực tiếp các tiền điều kiện số dương và phép chia khác không thành các kiểu tinh chỉnh
(`Positive`, `NonZero`) được kiểm chứng tại thời điểm biên dịch:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## Cú pháp {#syntax}

Ba dạng tương đương:

```verum
// 1. Nội tuyến, ngay trên định nghĩa kiểu
type Positive is Int { self > 0 };

// 2. Trên biểu thức kiểu
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Trên trường của bản ghi
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Cả ba đều khử đường (desugar) về cùng một cấu trúc lõi: một kiểu cơ sở `B` cộng với vị từ `P(x)`, thường được ký hiệu trong tài liệu học thuật là `{x: B | P(x)}`.

## Những gì có thể đưa vào vị từ {#what-can-go-in-a-predicate}

Ngôn ngữ vị từ được giữ nhỏ gọn và khả quyết một cách có chủ đích:

- **Phép so sánh**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Phép nối logic**: `&&`, `||`, `!`.
- **Số học**: `+`, `-`, `*`, `/`, `%` (phần phi tuyến được định tuyến tới backend có nhân phi tuyến mạnh hơn).
- **Thao tác bit**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="Tên nào gắn với giá trị, và điều gì xảy ra khi gõ nhầm"}
Dạng của vị từ quyết định những tên nào gắn với giá trị:

- Kiểu tinh chỉnh nội tuyến chấp nhận `self` hoặc `it`, như trong `Int{ it >= 0 }`.
- Miền `meta` nội tuyến cũng chấp nhận tên tham số của nó:
  `N: meta USize {N > 0}`.
- Bộ gắn kết (binder) tường minh, chẳng hạn `T where |x| x > 0`, chỉ gắn `x`.
  Nó không đồng thời gắn `it` hay `self`.

**Mọi tên khác trong vị từ phải nằm trong phạm vi.** Một tên không xác định
sẽ tạo ra `error<E100>: unbound variable in refinement predicate`.
Ví dụ, `type P is Int { slef > 0 };` bị từ chối vì `slef`
không gắn tên cho giá trị đang được tinh chỉnh.

Kiểm tra này áp dụng cho vị từ **của chính khai báo kiểu**. Một
tinh chỉnh trên tham số có thể gọi tên một tham số cùng cấp — `fn
combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` là hợp lệ — và những
tên đó có phạm vi cục bộ trong hàm, nên vị trí đó được giữ nguyên không phán xét thay vì
đoán mò.
:::

- **Truy cập trường**: `self.field`, `self.field.subfield`.
- **Đánh chỉ mục**: `xs[i]`, `xs[i..j]`.
- **Lời gọi tới hàm được phản chiếu (reflected functions)**: một hàm người dùng thuần túy, gồm một biểu thức đơn, được phản chiếu vào bộ giải dưới dạng một định nghĩa (xem
  [Phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)).
- **Lượng từ** (bị chặn): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Vị từ dựng sẵn**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)`, v.v.

Lời gọi hàm tổng quát, đệ quy, đột biến trạng thái và I/O **không** được phép xuất hiện trong vị từ.

### Lời gọi phụ thuộc bảo toàn phạm vi từ vựng {#dependent-calls-preserve-lexical-scope}

Một vị từ có thể phụ thuộc vào các tham số hàm đứng trước. Tại điểm gọi, các tham số đó được thế đồng thời: một biểu thức từ bên gọi giữ nguyên ý nghĩa của nó ngay cả khi tên biến của nó cũng xuất hiện ở bên được gọi.
Chủ thể của chính vị từ vẫn được gắn kết tách biệt. Các gắn kết `let` cục bộ, bao đóng (closure), `match` và lượng từ không thể bắt lấy biến từ bên gọi; một bộ gắn kết nội bộ có thể được đổi tên để bảo toàn sự tách biệt đó.

Một cấu trúc đòi hỏi quy tắc phạm vi hoặc truyền tải kiểu phụ thuộc chưa được hỗ trợ sẽ tạo ra lỗi biên dịch. Riêng việc bảo toàn phạm vi không tự chứng minh vị từ là đúng. Đặc biệt, `W0500` có nghĩa là nghĩa vụ chưa được kiểm chứng và không được thực thi tại vị trí đó; việc biên dịch thành công kèm cảnh báo đó không phải là bằng chứng chứng minh hay cam kết có kiểm tra lúc chạy.

## Nơi kiểu tinh chỉnh được kiểm tra {#where-refinements-get-checked}

Bất cứ nơi nào một giá trị chảy từ một kiểu chưa tinh chỉnh sang một kiểu đã tinh chỉnh.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // một số chia khác không cụ thể
    if x != 0 {
        divide(10, x);  // OK: tinh chỉnh nhạy luồng tăng cường kiểu cho x
    }
}
```

Phân tích nhạy luồng (flow-sensitive analysis) của trình biên dịch thu hẹp kiểu của `x` bên trong nhánh `if` từ `Int` thành `Int { self != 0 }`, nhờ vậy lời gọi thứ hai thành công.

### Những vị trí nào mang kiểm tra {#which-positions-carry-a-check}

"Bất cứ nơi nào một giá trị chảy vào kiểu tinh chỉnh" là mục tiêu thiết kế. Những vị trí mang kiểm tra hiện nay gồm:

| Nơi viết tinh chỉnh | Được kiểm tra |
|---|---|
| Kiểu của tham số | có |
| Kiểu trả về | có |
| Kiểu trường của bản ghi | có |
| Chú thích `let`, bao gồm cả phân rã (destructuring) | có |
| Tải trọng biến thể — `Consistent(Int{it >= 0})` | có |
| Đằng sau một **kiểu có tên** — `type Positive is Int{it > 0}` | có |
| Bên trong một **đối số tổng quát** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **không** |

Dòng kiểu có tên rất đáng nêu rõ vì đó là cách viết các chương trình thực sự dùng — bạn đặt tên cho kiểu miền một lần (`Positive`, `Port`, `NonEmpty`) và viết tên đó ở mọi nơi sau này. Một giá trị mà trình biên dịch bác bỏ được sẽ bị từ chối ngay lúc biên dịch (`error<E500>: refinement constraint failed`), trong khi một nghĩa vụ chưa giải quyết xong đòi hỏi xem xét chẩn đoán và chế độ kiểm chứng; không được mặc nhiên cho rằng nó có bước kiểm tra lúc chạy.

Một kho lưu trữ thư viện giữ lại cả biểu diễn cơ sở được khai báo lẫn vị từ gốc của một kiểu tinh chỉnh có tên. Bố cục bộ nhớ và quyền sở hữu dùng kiểu cơ sở; kiểm tra kiểu và các bước kiểm tra lúc chạy được sinh ra dùng vị từ của khai báo được chọn. Nhập khẩu có tên đầy đủ và nhập khẩu đổi tên đều bảo toàn chủ sở hữu đó, ngay cả khi mô-đun khác khai báo một kiểu trùng tên. Biểu diễn cơ sở không chứng minh vị từ cũng không thiết lập sự tương đương ngữ nghĩa với kiểu cơ sở. Các truy vấn danh tính kiểu VBC từ chối các vật mang (carrier) tinh chỉnh khi vị từ của chúng không thể biểu diễn được, thay vì trả về danh tính của kiểu cơ sở.

Một khi quá trình sinh mã byte đã chọn một vị từ lúc chạy, việc không phân giải hoặc không biên dịch được vị từ đó sẽ là một lỗi; trình biên dịch không được âm thầm bỏ qua khẳng định (assertion) của nó. Kiểm tra tải trọng biến thể cũng đòi hỏi khai báo của kiểu được chọn: chỉ riêng tên hàm tạo và thẻ là chưa đủ. Kiểm tra lúc chạy bảo toàn cả hai tên chủ thể ngầm định (`it` và `self`), hoặc chỉ bộ gắn kết tường minh khi có khai báo.

Đối với các chú thích tham số, giá trị trả về và gắn kết có tên, hạ tầng lúc chạy đi theo chuỗi bí danh (alias) được khai báo và kiểm tra từng vị từ trong chính mô-đun của nó, dưới các đối số kiểu và giá trị đã khai báo. Biến cục bộ ở bên tiêu thụ và các hàm trợ giúp hoặc hằng số trùng tên không thể thay thế các gắn kết đó. Một vị từ đã biên dịch phải cho ra `Bool`; một số nguyên hay một iterator không phải giá trị chân lý. Vị từ tải trọng biến thể không tổng quát cũng giữ nguyên mô-đun khai báo của chúng.

Khởi tạo bản ghi và gán trường, bao gồm cả gán ghép, chọn trường từ phép áp dụng bản ghi hoàn chỉnh đã khai báo. Kiểm tra lúc chạy của chúng đi theo các bí danh trường đã tinh chỉnh trong mô-đun sở hữu. Các thư viện đã biên dịch giữ lại những khai báo và phụ thuộc trợ giúp cần thiết để thực hiện các kiểm tra đó ở bên tiêu thụ mới; một khai báo hoặc vị từ không khả dụng sẽ ngăn quá trình sinh mã byte.

Các vị từ phụ thuộc vào giá trị trường lưu trữ khác và tải trọng biến thể tổng quát được khởi tạo đầy đủ hiện vẫn thiếu truyền tải phạm vi khai báo hoàn chỉnh. Hỗ trợ cho chú thích có tên không thiết lập các bảo đảm đó.

Dòng cuối cùng trong bảng là điều cần biết, vì không có gì tại khai báo đánh dấu nó: tinh chỉnh được chấp nhận, đọc lên trông như một bảo đảm, nhưng không có kiểm tra nào được phát ra. Điều này xuất phát từ việc *khởi tạo* một kiểu tổng quát mà chính khai báo của nó (`Result<T, E>`) không mang tinh chỉnh nào, nên không có vị trí khai báo nào nắm giữ vị từ.

Nếu bạn cần bảo đảm tại đó, hãy đặt tinh chỉnh ở nơi mang kiểm tra — một kiểu có tên với trường đã tinh chỉnh, hoặc một kiểu trả về đã tinh chỉnh trên hàm tạo ra giá trị:

```verum
// Không được kiểm tra: tinh chỉnh đi kèm trên một đối số kiểu.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// tinh chỉnh nằm ở chính kiểu trả về.
fn count() -> Int{it >= 0} { 0 }
```

### Đọc và thay thế giá trị phức hợp {#reading-and-replacing-compound-values}

Một kiểu tinh chỉnh bảo toàn cấu trúc khả đọc của vật mang nó. Phép chiếu bộ (tuple projection) như `.0` và `.1` hoạt động xuyên qua các tinh chỉnh có tên, bí danh và tham chiếu thuộc cả ba tầng. Chỉ số và kiểu kết quả được kiểm tra dựa trên vật mang; một tinh chỉnh trên kiểu vô hướng không biến kiểu vô hướng đó thành bộ.

Đọc một trường không cấp quyền thay đổi giá trị bao bọc. Gán chiếu (projected assignment) và mượn trường khả biến bị từ chối khi chúng sẽ làm lộ một phần của vật mang đã tinh chỉnh để đột biến. Thay vào đó, hãy thay thế toàn bộ giá trị bằng một giá trị khác thỏa mãn kiểu đã khai báo của nó. Hạn chế này cũng áp dụng xuyên qua bí danh và tham chiếu do hàm trả về; trình biên dịch hiện chưa chứng minh được tính bảo toàn bất biến cho các cập nhật trường tùy ý.

Các phương thức được chọn qua bí danh vẫn giữ nguyên thuộc tính tính toán đã khai báo và các nghĩa vụ tổng quát của chúng. Một bên gọi thuần túy không thể giành được quyền gọi một phương thức không thuần túy bằng cách đi vòng qua một bí danh.

## Các mẫu phổ biến {#common-patterns}

### Khác không / dương {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Khoảng bị chặn {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Tập hợp tinh chỉnh độ dài {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### Tính có thứ tự / cấu trúc {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### Hình dạng văn bản {#textual-shape}

Hãy dùng một hàm kiểm tra hợp lệ tường minh trả về `Bool`. `Text.matches` là một bộ lặp chuỗi con, không phải vị từ biểu thức chính quy, và không thể thiết lập một tinh chỉnh trên văn bản. Các [định danh cấu hình](/vi/docs/stdlib/configuration#error-taxonomy) của thư viện chuẩn dùng một bộ kiểm tra hợp lệ theo byte cho một văn phạm đặt tên ASCII bị chặn.

## Chứng minh tinh chỉnh khi khởi tạo {#proving-the-refinement-at-construction}

Khi bạn tạo một giá trị đã tinh chỉnh, bộ giải SMT phải chứng minh được rằng vị từ thỏa mãn.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // an toàn: xs.len() > 0, nên xs[0] xác định
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Tinh chỉnh của xs được thăng cấp bên trong nhánh này.
        let nonempty: &NonEmpty<T> = xs;  // giải quyết: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Hậu điều kiện dưới dạng tinh chỉnh {#postconditions-as-refinements}

`where ensures P` là một tinh chỉnh trên kiểu trả về:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

`self` trong tinh chỉnh của kiểu trả về chỉ tới giá trị trả về; `result` cũng có thể được dùng trong mệnh đề `ensures`.

## Kiểm tra suy kéo tự động {#automatic-implication-checks}

Trình kiểm tra kiểu con (subtype checker) có thể chứng minh các phép suy kéo giữa các tinh chỉnh `Int` trực tiếp mà không cần gọi bộ giải. Nó hỗ trợ hằng literal Boolean, phép hội, phép tuyển và phép so sánh chủ thể của tinh chỉnh với một hằng literal số nguyên không hậu tố biểu diễn được bởi `Int`. Nó bảo toàn gắn kết đã ghi nhận: `self` và `it` đặt tên cho chủ thể ngầm định, trong khi một bộ gắn kết tường minh chỉ đặt tên cho chủ thể của riêng nó.

Một phép so sánh đứng đầu có thể lược bỏ chủ thể. Thứ tự ưu tiên toán tử thông thường được áp dụng, nên `== 1 || == 2 && > 1` có nghĩa là `it == 1 || (it == 2 && it > 1)`. Giá trị `1` thỏa mãn nhánh tuyển đầu tiên.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Trình kiểm tra này xây dựng một suy diễn Boolean bị chặn và kiểm tra chứng chỉ của nó dựa trên đúng biểu thức và chiều suy kéo. Việc làm yếu số học sử dụng các quy tắc so sánh số nguyên mà không bị tràn tại các giá trị đầu mút. Lời gọi hàm, biến tự do, phép toán số học trên chủ thể, phép so sánh tùy chỉnh và vị từ dấu phẩy động đòi hỏi các cơ chế kiểm chứng khác; chúng không trở nên hợp lệ chỉ vì văn bản nguồn trông tương tự.

Một phép suy kéo chưa được chứng minh hoặc ngân sách tìm kiếm đã cạn kiệt không cung cấp bằng chứng nào. Cụ thể, việc biết một giá trị có kiểu `Int` không thiết lập một tinh chỉnh tùy ý nào của `Int`. Đường dẫn tự động này tách biệt với các nghĩa vụ được hậu thuẫn bởi SMT và không khẳng định rằng mọi vị trí ngôn ngữ đều thực thi các tinh chỉnh của nó; các giới hạn bên dưới vẫn áp dụng.

## Bằng chứng giao thức {#protocol-evidence}

Một triển khai giao thức thuộc về kiểu receiver chính xác của nó. Phép chuyển đổi giá trị từ một kiểu tinh chỉnh sang vật mang của nó không chuyển giao chứng nhân giao thức. Ngược lại, một triển khai cho vật mang không chứng minh được rằng các hàm tạo giá trị hay phương thức đột biến bảo toàn tinh chỉnh. Hãy khai báo và kiểm tra triển khai cần thiết cho chính kiểu tinh chỉnh.

Triển khai của vật mang và của kiểu tinh chỉnh có thể có các đầu ra liên kết khác nhau; một nghĩa vụ kiểm tra đầu ra của triển khai khớp tương ứng. Một receiver ký hiệu (symbolic receiver) không thể mượn một chứng nhân tinh chỉnh cụ thể nếu thiếu bằng chứng từ các ràng buộc của chính nó.

## Quan hệ với SMT {#relation-to-smt}

Các kiểu tinh chỉnh được:
- **Viết** bằng cú pháp biểu thức của Verum;
- **Dịch** sang SMT-LIB lúc biên dịch;
- **Giải quyết** bởi tầng SMT (bộ định tuyến năng lực chọn bộ chuyển đổi phù hợp);
- **Xóa bỏ** khỏi tệp nhị phân cuối cùng.

Khi trình biên dịch bác bỏ một tinh chỉnh trực tiếp đối với một giá trị đã biết tĩnh (chẳng hạn truyền `0` cho `b: Int { self != 0 }`), `verum check` từ chối lời gọi với `error<E500>: refinement constraint failed`. Các mệnh đề khế ước hàm (`requires` / `ensures`) được giải quyết bởi `verum verify`, công cụ này báo cáo phán quyết theo từng hàm và chỉ ra nghĩa vụ bị vi phạm khi thất bại — ví dụ, gọi một hàm có `requires b != 0` với `0` khiến `verum verify` thất bại với `Violates: call to '...' requires b != 0 (precondition)`.

## Các giới hạn {#limitations}

- **Các vị từ nằm ngoài phân mảnh khả quyết được báo cáo, không bị từ chối.** Trình biên dịch phân tích cú pháp vị từ, phát ra `warning<W0500>` để thông báo rằng ràng buộc không được thực thi tại vị trí đó, và tiếp tục — phù hợp với mô hình kiểm chứng tiệm tiến (gradual verification) của Verum. Cả giá trị vi phạm lẫn giá trị thỏa mãn đều được trình bày bên dưới để phân biệt các kiểm tra đã quyết định được với các vị từ chưa quyết định được:

  | vị từ | vi phạm | thỏa mãn |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | sạch |
  | `Int{it * 2 >= 10}` | `error<E500>` | sạch |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | sạch |
  | `Int{f"{it}" == "…"}` | `error<E500>` | sạch |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  Bốn vị từ đầu là khả quyết: chúng từ chối giá trị vi phạm và chấp nhận giá trị thỏa mãn. Hai vị từ cuối thì không, và cảnh báo ở cả hai cực thay vì đoán mò — một vị từ gọi một hàm mà bộ giải không thể khai triển, hoặc đánh chỉ mục một danh sách, được phân tích cú pháp và để ở trạng thái không thực thi. Cùng cảnh báo `W0500` cũng xuất hiện cho các giá trị lúc biên dịch âm hoặc đặt trong ngoặc đơn (`-5`, `(5)`) và cho tên vị từ trần (`Int{is_positive}` hoặc `Int where is_positive`).

  Cảnh báo nêu tên vị từ và hướng dẫn cách xử lý:

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  Có hai hệ quả đối với bất kỳ ai dựa vào kiểu tinh chỉnh. Một vị từ biên dịch sạch đã được *kiểm tra*; một vị từ biên dịch với `W0500` mới chỉ được *phân tích cú pháp*. Và cảnh báo chỉ phát ra ở nơi giá trị được biết lúc biên dịch — bộ giải trả lời `unknown` cho mọi vị từ trên một giá trị mà nó chưa thấy, nên một tinh chỉnh trên tham số hàm không mang tín hiệu như vậy tại nơi khai báo.

- **Vị từ đệ quy không phản chiếu**: không có phép mã hóa đệ quy được kiểm tra `decreases`, nên một hàm tự gọi chính nó vẫn ở trạng thái không diễn giải (uninterpreted) và các mục tiêu của nó không bị ràng buộc.
- **Đột biến trạng thái không biểu diễn được**: vị từ tinh chỉnh là thuần túy; `self.is_sorted()` nói về một ảnh chụp tức thời, không phải một bất biến liên tục.

Đối với các bất biến kéo dài qua phép đột biến, hãy xem
**[Khế ước](/vi/docs/verification/contracts)** và bất biến vòng lặp trong
**[Hàm](/vi/docs/language/functions)**.

## Ví dụ minh họa {#worked-examples}

### Bản ghi tài khoản ngân hàng đã tinh chỉnh (ranh giới hệ thống) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Bộ giải SMT giải quyết các hậu điều kiện — miễn là bên gọi thiết lập được `from != to` và `from.balance >= amount`.

### Bất biến danh sách có thứ tự đã kiểm chứng {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[Hướng dẫn cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure)
trình bày trọn vẹn ví dụ này kèm các bất biến vòng lặp và phép gộp (merge).

## Quan hệ với nhân tin cậy {#relation-to-the-trusted-kernel}

Các kiểu tinh chỉnh đi tới nhân chứng minh dưới dạng hàm tạo `Refine { base, binder, predicate }` trong `verum_kernel::CoreTerm`. Quy tắc của nhân là:

> `base` thuộc về một `Universe(u)` nào đó; `predicate` có kiểu đúng dưới ngữ cảnh mở rộng ctx ∪ `binder : base`; kiểu tinh chỉnh cũng sống trong `Universe(u)`.

Khi vị từ không tầm thường về mặt cú pháp, việc giải quyết SMT diễn ra bên ngoài
cơ sở tin cậy (TCB). `SmtCertificate` được định nghĩa trong `verum_kernel::cert` (cùng một
bản ghi chứng chỉ đồng hành trong `verum_verification::cert_replay`); hàm `replay_smt_cert`
của `verum_kernel` hiện thất bại theo hướng đóng (`Err(KernelError::UnsupportedSmtCertificate)`)
thay vì âm thầm tin cậy đầu ra của bộ giải hoặc tái cấu trúc một chứng nhân `CoreTerm`
từ một chứng minh SMT bên ngoài.

Xem **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
để biết quy tắc `Refine` và bức tranh tin cậy xung quanh.

## Các tham số cấu hình trình biên dịch (nội bộ crate Rust) {#configuration-knobs}

Trong crate `verum_types` của trình biên dịch, `RefinementConfig` (truyền vào `RefinementChecker::new`) phơi bày bốn trường cấu hình, tất cả đều được trình kiểm tra tuân thủ:

| Trường           | Mặc định | Nó kiểm soát gì                                           |
|------------------|----------|---------------------------------------------------------|
| `enable_smt`     | `true`   | Công tắc tổng cho quan hệ bao hàm dựa trên SMT. Khi là `false`, chỉ trình kiểm tra cú pháp chạy; các nghĩa vụ chỉ giải được bằng SMT trả về `Unknown`. |
| `timeout_ms`     | `100`    | Giới hạn thời gian SMT cho mỗi truy vấn, chuyển tới backend qua `SmtBackend::set_timeout_ms(ms)` **trước mỗi lời gọi `check`**. Các backend truyền ngân sách thời gian mỗi truy vấn xuống bộ giải bên dưới. |
| `enable_cache`   | `true`   | Ghi nhớ (memoization) điều kiện kiểm chứng (VC). Khóa cache là `hash(predicate, value)`; các nghĩa vụ giống hệt nhau được trả kết quả tắt. |
| `max_cache_size` | `10000`  | Loại bỏ 1/10 số mục thấp nhất khi cache đạt số lượng mục này (cắt tỉa theo kiểu LRU). |

Các bộ điều hợp bộ giải tùy chỉnh bên trong trình biên dịch triển khai trait Rust `SmtBackend` trong `verum_smt` và có thể ghi đè `set_timeout_ms` để chuyển tiếp ngân sách cho mỗi truy vấn (nếu không ghi đè sẽ kế thừa triển khai mặc định không làm gì tương thích mã nguồn).

## Tham chiếu chéo {#cross-references}

- **[Sổ tay → mẫu tinh chỉnh](/vi/docs/cookbook/refinements)** —
  những thành ngữ bạn sẽ thực sự sử dụng.
- **[Sổ tay → kiểm tra hợp lệ](/vi/docs/cookbook/validation)** — kiểu tinh chỉnh
  tại ranh giới hệ thống.
- **[Sổ tay → vị từ thân thiện với phản chiếu](/vi/docs/cookbook/logic-functions)**
  — mở rộng vốn từ vựng tinh chỉnh.
- **[Sổ tay → gỡ lỗi SMT](/vi/docs/cookbook/smt-debug)** — khi bộ giải
  không thể chứng minh nghĩa vụ của bạn.
- **[Hướng dẫn cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure)**
  — sử dụng đầu cuối kèm bất biến vòng lặp.
- **[Kiểm chứng → kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**
  — chín chiến lược vận hành (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)
  và kiến trúc điều phối hai tầng.
- **[Kiểm chứng → phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)**
  — phân mảnh được phản chiếu, và cổng đóng giữ cho một nút lá lỗi không làm nhiễm độc cả mô-đun.
- **[Kiểm chứng → tiên đề khung](/vi/docs/verification/framework-axioms)**
  — đặt tiên đề cho các kết quả liên quan đến tinh chỉnh từ toán học bên ngoài
  (tính đơn điệu metric lượng tử Petz, chặn Bures, ...).
- **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
  — quy tắc `Refine` và cách quá trình giải quyết SMT đứng ngoài TCB.
