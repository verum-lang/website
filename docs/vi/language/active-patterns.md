---
sidebar_position: 33
title: Mẫu chủ động
description: "Các mẫu do người dùng định nghĩa theo phong cách F# — toàn phần, bán phần và tham số hóa."
locale: "vi"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/vi/docs/language/active-patterns"
---

# Mẫu chủ động {#active-patterns}

Một **mẫu chủ động (active pattern)** là một nhánh khớp (match arm) do người dùng định nghĩa. Nó có cú pháp và cảm giác như một mẫu hàm tạo (constructor pattern), nhưng logic khớp là một thân hàm thông thường — nghĩa là bộ khớp có thể tính toán, phân tích cú pháp hoặc thăm dò đầu vào trước khi quyết định có khớp hay không (và khớp như thế nào).

Trang này trình bày:

- Cách **khai báo** một mẫu chủ động (`pattern …`).
- Cách **sử dụng** mẫu chủ động trong các nhánh `match`.
- Sự khác biệt giữa mẫu **toàn phần (total)** và mẫu **bán phần (partial)**.
- Các toán tử kết hợp mẫu (`&`, `|`).

## Bắt đầu nhanh {#quick-start}

Chạy một bộ phân loại kiểu tổng toàn phần ngay hôm nay để mô hình hóa các góc nhìn mẫu tùy chỉnh một cách rõ ràng trong mã Verum thực thi được:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Ví dụ đầu tiên {#a-first-example}

Mẫu "số chẵn" đặc trưng theo phong cách F#:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

Khai báo `pattern Even(n: Int) -> Bool = n % 2 == 0;` được đọc là:
*"`Even` là một mẫu nhận vào một `Int` và khớp khi `n % 2 == 0`."*

Trong nhánh khớp, `Even()` không mang đối số trong dấu ngoặc đơn vì bản thân `n` chính là đối tượng được khớp. Cặp ngoặc đơn rỗng là dấu hiệu cho thấy đây là một mẫu **toàn phần** — nó luôn đưa ra quyết định có/không và không trích xuất các giá trị con.

## Văn phạm khai báo {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* các tham số cho mẫu *)
pattern_params      = [ param , { ',' , param } ] ;  (* (các) đối tượng được khớp *)
```

**Kiểu trả về** của mẫu quyết định phân loại của nó:

| Kiểu trả về  | Phân loại | Ý nghĩa                                       |
|--------------|-----------|-----------------------------------------------|
| `Bool`       | Toàn phần | Đối tượng có khớp không? Không trích xuất.    |
| `Maybe<T>`   | Bán phần  | Nếu đối tượng khớp, trích xuất một `T`.       |

## Mẫu toàn phần {#total-patterns}

Trả về `Bool`. Dùng chúng để kiểm tra một điều kiện dưới dạng mẫu:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

Khi kết hợp với toán tử VÀ mẫu `&`, chúng có thể ghép nối với nhau:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` khớp khi **cả hai** mẫu đều khớp. Khác với `|` (mẫu HOẶC), `&` không tạo ra phân nhánh nào; nó truyền cùng một đối tượng khớp đi qua cả hai điều kiện.

## Mẫu tham số hóa {#parameterised-patterns}

Một mẫu có thể nhận **các tham số mẫu** — những giá trị được cung cấp tại vị trí khớp — bên cạnh đối tượng được khớp. Văn phạm sử dụng hai nhóm dấu ngoặc đơn:

```verum
//                      các tham số mẫu        đối tượng khớp
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

Nhóm ngoặc đơn **đầu tiên** là các tham số mẫu; nhóm **thứ hai** là đối tượng khớp. Các mẫu toàn phần có tham số luôn dùng hai cặp ngoặc đơn trong các nhánh khớp: `InRange(0, 100)()`.

:::caution{title="Các tham số mẫu đã được phân tích cú pháp nhưng chưa được nối qua khâu kiểm tra kiểu"}

Bộ phân tích cú pháp chấp nhận cú pháp tham số hóa hai nhóm (`pattern Name(p: T)(subject: U)`),
nhưng hiện tại bỏ qua nhóm tham số đầu tiên khi dựng `PatternDecl`,
và `verum_types` chỉ đăng ký các tham số của đối tượng khớp. Cho đến khi việc ràng buộc tham số
được nối xuyên suốt khâu kiểm tra và hạ bậc, hãy dùng các mẫu chủ động toàn phần/bán phần không tham số
hoặc các biểu thức canh gác `if` trong `match` cho các vị từ được tham số hóa theo giá trị.

:::

## Mẫu bán phần {#partial-patterns}

Một mẫu trả về `Maybe<T>` là mẫu **bán phần**: khi khớp, nó tạo ra một giá trị `T` mà nhánh khớp có thể ràng buộc (bind):

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Cặp ngoặc đơn thứ hai `(n)` chứa một **mẫu ràng buộc (binding pattern)** — một mẫu thông thường dùng để ràng buộc bất cứ giá trị nào mà mẫu bán phần đã trích xuất.

Các mẫu bán phần tham số hóa hoạt động theo cách tương tự:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Hoặc dạng gọn hơn không có tham số:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Sử dụng mẫu ở các vị trí lồng nhau {#using-patterns-in-nested-positions}

Các mẫu chủ động có thể xuất hiện **ở bất kỳ đâu một mẫu có thể xuất hiện** — không chỉ ở cấp cao nhất trong `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Chúng kết hợp mượt mà với phân rã cấu trúc (destructuring), `let else`, chuỗi `if let` và mẫu luồng (stream patterns).

## Tương tác với biểu thức canh gác (guard) {#interaction-with-guards}

Các mẫu chủ động thay thế hầu hết các trường hợp sử dụng biểu thức canh gác `if` trong các nhánh khớp. Hai hình thức này có thể hoán đổi cho nhau nhưng thể hiện ý định khác nhau:

```verum
// Dạng canh gác: điều kiện mang tính tức thời, cục bộ trong nhánh này.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Dạng mẫu chủ động: điều kiện được đặt tên, tái sử dụng được, ghép nối được.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Hãy ưu tiên mẫu chủ động khi điều kiện có thể tái sử dụng hoặc xuất hiện ở nhiều nơi; ưu tiên biểu thức canh gác cho các kiểm tra dùng một lần.

## Tầm nhìn (Visibility) {#visibility}

Một `public pattern` được xuất ra ngoài giống như bất kỳ mục khai báo cấp cao nhất nào khác. Các mẫu riêng tư chỉ có phạm vi cục bộ trong mô-đun. Các mẫu chủ động luôn là khai báo cấp cao nhất — các khối `implement` chỉ chấp nhận hàm, kiểu liên kết, hằng số và mệnh đề chứng minh, chứ không phải mục `pattern` — vì vậy một mẫu gắn với một kiểu tổng quát phải tự khai báo tham số kiểu của chính nó:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Mẫu tổng quát {#generic-patterns}

Các mẫu có thể được tổng quát hóa theo kiểu của đối tượng khớp:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Tham số kiểu được khai báo bằng cú pháp tổng quát thông thường (dấu ngoặc nhọn).

## Tính đầy đủ (Exhaustiveness) {#exhaustiveness}

Các mẫu chủ động là **mờ đục (opaque)** đối với bộ kiểm tra tính đầy đủ — nhìn chung trình biên dịch không thể chứng minh rằng một tập hợp các mẫu chủ động bao phủ mọi trường hợp. Bạn **bắt buộc** phải thêm nhánh vét cạn `_ =>` khi các mẫu chủ động là những lựa chọn duy nhất:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // bắt buộc dù về mặt logic Even & Odd đã bao phủ Int
}
```

Thân `unreachable()` sẽ được tối ưu hóa loại bỏ nếu bộ giải có thể chứng minh các nhánh đã đầy đủ bên dưới một hàm `@verify(formal)` — xem [DSL Chứng minh](/vi/docs/language/proof-dsl).

## Bảng tóm tắt khai báo {#declaration-cheatsheet}

| Dạng                                 | Khai báo                                                                  | Cách dùng tại vị trí khớp |
|--------------------------------------|---------------------------------------------------------------------------|---------------------------|
| Toàn phần, không tham số             | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                  |
| Toàn phần, có tham số                | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`       |
| Bán phần, không tham số              | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`              |
| Bán phần, có tham số                 | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`      |
| Bán phần tổng quát                   | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`              |

## Văn phạm {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* toàn phần, không tham số *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* bán phần, không tham số *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* có tham số *)
```

## Xem thêm {#see-also}

- **[Mẫu (Patterns)](/vi/docs/language/patterns)** — toàn bộ văn phạm mẫu.
- **[Phân rã cấu trúc (Destructuring)](/vi/docs/language/destructuring)** — các dạng mẫu trong phép ràng buộc.
- **[Hằng văn bản gắn thẻ (Tagged Literals)](/vi/docs/language/tagged-literals)** — `rx#"..."`, đầu vào tự nhiên cho `RegexMatch`.
