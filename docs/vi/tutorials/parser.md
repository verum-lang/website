---
sidebar_position: 5
title: Viết trình phân tích cú pháp từ đầu
description: "Phân tích cú pháp theo kiểu bộ tổ hợp với lát cắt `&Text` và kết quả mang kiểu tinh chỉnh."
locale: "vi"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/vi/docs/tutorials/parser"
---

# Viết trình phân tích cú pháp từ đầu {#write-a-parser-from-scratch}

**Thời gian: 45 phút. Điều kiện tiên quyết: [Dạo quanh ngôn ngữ](/vi/docs/getting-started/tour),
[Mẫu](/vi/docs/language/patterns).**

Chúng ta sẽ xây dựng một trình phân tích cú pháp cho một ngôn ngữ biểu thức nhỏ:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Trên đường đi chúng ta sẽ:

- Biểu diễn trình phân tích cú pháp dưới dạng một kiểu hàm `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Xây dựng các bộ tổ hợp (`map`, `alt`, `seq`, `many`, `opt`).
- Dùng kiểu tinh chỉnh trên con trỏ để "vị trí bên trong đầu vào" luôn
  đảm bảo hợp lệ.
- Thêm bộ kiểm thử đầy đủ và một REPL nhỏ.

## 1. Các kiểu dữ liệu {#1-the-types}

`src/parser/types.vr`:

```verum
/// Một trình phân tích cú pháp tiêu thụ một lát cắt bắt đầu tại `pos` và trả về
/// `Some((value, new_pos))` hoặc `None` (không khớp tại vị trí này).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST của chúng ta.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Lỗi phân tích cú pháp mang theo vị trí + thông báo.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Các bộ tổ hợp nguyên tử {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Khớp chính xác một ký tự đơn.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Khớp bất kỳ ký tự nào thỏa mãn vị từ.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Khớp một dãy khoảng trắng (có thể rỗng).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Khớp một từ khóa cụ thể (khớp chính xác, không rỗng).
fn keyword(k: &Text) -> Parser<Text> {
    let k = k.to_string();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && &input[pos..end] == &k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### Trình phân tích số {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Dấu tùy chọn
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Các chữ số trước dấu thập phân
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Dấu thập phân tùy chọn + thêm các chữ số
        if p < input.len() && input.chars().nth(p).unwrap() == '.' {
            p += 1;
            while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
                p += 1;
            }
        }

        let text = &input[start..p];
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. Các bộ tổ hợp (Combinator) {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Biến đổi giá trị đã phân tích.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Thử `a`; nếu thất bại, thử `b` tại cùng vị trí.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Tuần tự: chạy `a`, rồi `b` tại điểm kết thúc của `a`.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Tuần tự, chỉ giữ lại giá trị bên trái.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Tuần tự, chỉ giữ lại giá trị bên phải.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Không hoặc nhiều lần.
fn many<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, mut pos| {
        let mut out = [];
        loop {
            match p(input, pos) {
                Maybe.Some((v, new_pos)) => {
                    out.push(v);
                    pos = new_pos;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((out, pos))
    }
}

/// Một hoặc nhiều lần.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Tùy chọn.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Bao quanh bởi token, bỏ qua phần bao quanh.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Phân tích `p` phân tách bởi `sep`, ít nhất một lần.
fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}
```

## 4. Văn phạm {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Biểu thức: term ((+|-) term)*
fn expr() -> Parser<Expr> {
    let add_op = map(right(whitespace(), char('+')), |_| "add");
    let sub_op = map(right(whitespace(), char('-')), |_| "sub");
    let op     = alt(add_op, sub_op);

    move |input, pos| {
        let (first, mut p) = term()(input, pos)?;
        let mut acc = first;
        loop {
            let ws = whitespace()(input, p).unwrap();
            p = ws.1;
            match op(input, p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = term()(input, np)?;
                    acc = match which.as_str() {
                        "add" => Expr.Add { left: Heap.new(acc), right: Heap.new(rhs) },
                        "sub" => Expr.Sub { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Số hạng: factor ((*|/) factor)*
fn term() -> Parser<Expr> {
    move |input, pos| {
        let (first, mut p) = factor()(input, pos)?;
        let mut acc = first;
        loop {
            let (_, ws_p) = whitespace()(input, p).unwrap();
            let mul_op = char('*');
            let div_op = char('/');
            match alt(map(mul_op, |_| "mul"), map(div_op, |_| "div"))(input, ws_p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = factor()(input, np)?;
                    acc = match which.as_str() {
                        "mul" => Expr.Mul { left: Heap.new(acc), right: Heap.new(rhs) },
                        "div" => Expr.Div { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Nhân tử: number | '(' expr ')'
fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if p1 < input.len() && input.chars().nth(p1).unwrap() == '(' {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// Cấp cao nhất: phân tích toàn bộ đầu vào; trả về lỗi kèm vị trí khi thất bại.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Tiêu thụ khoảng trắng ở cuối
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input".to_string() })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression".to_string() }),
    }
}
```

## 5. Bộ đánh giá cho AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

```verum
mount .super.types.Expr;

fn eval(e: &Expr) -> Float {
    match e {
        Expr.Num(n) => *n,
        Expr.Add { left, right } => eval(left) + eval(right),
        Expr.Sub { left, right } => eval(left) - eval(right),
        Expr.Mul { left, right } => eval(left) * eval(right),
        Expr.Div { left, right } => eval(left) / eval(right),
    }
}
```

## 6. REPL trong `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount .self.parser.*;

fn main() {
    let stdin = stdin();
    loop {
        print(&"> ");
        let line = stdin.read_line().unwrap_or("".to_string());
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed.to_string()) {
            Result.Ok(e)  => print(&f"{eval(&e)}"),
            Result.Err(err) => eprint(&f"error at pos {err.pos}: expected {err.expected}"),
        }
    }
}
```

## 7. Kiểm thử {#7-tests}

```verum
@cfg(test)
module tests {
    mount .super.parser.*;

    fn p(s: &'static str) -> Float { eval(&parse(&s.to_string()).unwrap()) }

    @test fn numbers() {
        assert_eq(p("42"), 42.0);
        assert_eq(p("3.14"), 3.14);
        assert_eq(p("-7"), -7.0);
    }

    @test fn precedence() {
        assert_eq(p("2 + 3 * 4"), 14.0);
        assert_eq(p("(2 + 3) * 4"), 20.0);
        assert_eq(p("10 - 2 - 3"), 5.0);       // kết hợp trái
    }

    @test fn whitespace_tolerance() {
        assert_eq(p("  1  +  2  *  3  "), 7.0);
    }

    @test fn parens() {
        assert_eq(p("(((42)))"), 42.0);
    }

    @test fn rejects_unbalanced() {
        assert(parse(&"(1 + 2".to_string()).is_err());
        assert(parse(&"1 + 2)".to_string()).is_err());
    }

    @property
    fn round_trip(n: Float) {
        // Phân tích một số thực đã kết xuất; kỳ vọng nhận lại chính nó.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // Bằng nhau trong sai số làm tròn số thực.
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. Chạy thử {#8-run-it}

```bash
$ verum test
   test tests.numbers                 ... ok
   test tests.precedence               ... ok
   test tests.whitespace_tolerance     ... ok
   test tests.parens                   ... ok
   test tests.rejects_unbalanced       ... ok
   test tests.round_trip               ... ok (100 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## Ghi chú thiết kế {#design-notes}

### Tại sao dùng closure chứ không phải giao thức? {#why-closures-not-a-trait}

Chúng ta định nghĩa `Parser<T>` là một kiểu hàm (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Cách này mang lại:
- Không phụ phí — mỗi bộ tổ hợp chỉ là một closure.
- Dễ tổ hợp — kiểu trả về là các hàm thuần túy, không cần bọc
  trong `Heap<dyn Parser>`.
- Không phải uốn éo ở mức kiểu — các bộ tổ hợp ghép nối qua các
  hàm tổng quát thông thường.

### Tại sao không theo dõi `pos` bằng kiểu tinh chỉnh? {#why-not-track-pos-with-refinements}

Bạn hoàn toàn có thể tinh chỉnh `pos: Int { self <= input.len() }` — bộ
giải sẽ chứng minh các chỉ số luôn nằm trong biên, và `input[pos]` trở
nên an toàn mà không cần kiểm tra khi chạy. Để phục vụ mục đích sư phạm
chúng ta đã bỏ qua phần này; với các trình phân tích cú pháp sản xuất,
điều đó rất đáng làm.

### Tại sao dùng `Heap<Expr>` trong các biến thể đệ quy? {#why-heap-in-recursive-variants}

Kiểu tổng là hợp có gắn thẻ; một biến thể chứa trực tiếp một `Expr` khác
sẽ có kích thước vô hạn. `Heap<Expr>` là tầng gián tiếp giúp ngắt vòng đệ
quy — chính xác một lần cấp phát heap cho mỗi nút AST.

### Thông báo lỗi {#error-messages}

Các trình phân tích cú pháp thực tế tích lũy ngữ cảnh lỗi (tập hợp kỳ
vọng, vị trí lỗi xa nhất, mã nguồn in đẹp kèm dấu mũ chỉ vị trí). Phiên
bản khởi đầu này đủ dùng cho một REPL; một monad theo dõi lỗi kiểu
`combine` là bước tiếp theo.

## Bạn đã học được gì {#what-you-learned}

- **Bộ tổ hợp phân tích cú pháp**: hàm bậc nhất + kiểu tổng quát + closure.
- **Hình dạng AST đệ quy**: kiểu tổng + tầng gián tiếp `Heap<T>`.
- **Trình thông dịch dựa trên mẫu**: `match` trên các biến thể `Expr`.
- **Kiểm thử thuộc tính**: bất biến khứ hồi (round-trip).

## Bước tiếp theo {#next}

- **[Hướng dẫn cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure)** —
  chú thích trình phân tích cú pháp này với các bất biến (ví dụ `kích thước AST ≤ độ dài đầu vào`).
- Mở rộng văn phạm với biến, `let`, hàm — bạn sẽ cần một `ParserCtx`
  để luồn trạng thái. Đó là cánh cửa dẫn tới một trình biên dịch thực thụ.

## Xem thêm {#see-also}

- **[Mẫu](/vi/docs/language/patterns)** — cách khớp được dùng trong
  `eval` và xử lý lỗi.
- **[base → Maybe](/vi/docs/stdlib/base#maybe-optional-value)** —
  toán tử `?` tỏa sáng trong phân tích cú pháp kiểu bộ tổ hợp.
