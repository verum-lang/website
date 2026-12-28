---
sidebar_position: 5
title: Viết trình phân tích cú pháp từ đầu
description: "Phân tích cú pháp theo kiểu bộ tổ hợp với lát cắt &Text và kết quả mang kiểu tinh chỉnh."
locale: "vi"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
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

- Biểu diễn trình phân tích cú pháp dưới dạng một kiểu hàm `fn(&Text, Int) -> Maybe<(T, Int)>`
  trong đó con trỏ vị trí là một độ lệch byte UTF-8.
- Xây dựng các bộ tổ hợp (`map`, `alt`, `seq`, `many`, `opt`).
- Xuất ra một cấu trúc phân cấp mô-đun `parser` gọn gàng.
- Thêm các bài kiểm thử đơn vị và kiểm thử tính chất dưới `tests/` cùng một REPL nhỏ.

## 1. Các kiểu dữ liệu và gốc mô-đun {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Một trình phân tích cú pháp tiêu thụ đầu vào bắt đầu tại độ lệch byte UTF-8 `pos`
/// và trả về `Maybe.Some((value, new_pos))` hoặc `Maybe.None` nếu không khớp.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST của chúng ta.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Lỗi phân tích cú pháp mang theo vị trí byte + mô tả kỳ vọng.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` tái xuất bề mặt công khai của mô-đun `parser`:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Các bộ tổ hợp nguyên tử {#2-atomic-combinators}

`Text.len()` trả về độ dài tính bằng byte UTF-8, `Text.char_at(byte_pos)`
giải mã giá trị vô hướng Unicode tại ranh giới byte UTF-8 (trả về `Maybe.None`
ở cuối đầu vào hoặc giữa một điểm mã), `Char.len_utf8()` cho biết bề rộng byte
của ký tự đó, và `Text.slice(start, end)` cắt theo khoảng byte. Việc giữ `pos`
nhất quán theo byte UTF-8 bảo đảm mọi bộ tổ hợp đều đúng đắn trên đầu vào
Unicode tùy ý.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Khớp chính xác một ký tự đơn.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Khớp bất kỳ ký tự nào thỏa mãn vị từ.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Khớp một dãy khoảng trắng (có thể rỗng).
public fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while let Maybe.Some(ch) = input.char_at(p) {
            if !ch.is_whitespace() { break; }
            p += ch.len_utf8();
        }
        Maybe.Some(((), p))
    }
}

/// Khớp một từ khóa cụ thể (khớp chính xác, không rỗng).
public fn keyword(k: &Text) -> Parser<Text> {
    let k = k.clone();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && input.slice(pos, end) == k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### Bộ phân tích số {#number-parser}

Thêm `number` vào `src/parser/atoms.vr`:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Dấu tùy chọn
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Các chữ số trước dấu chấm thập phân
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Dấu chấm thập phân tùy chọn + các chữ số tiếp theo
        if input.char_at(p) == Maybe.Some('.') {
            p += 1;
            while let Maybe.Some(c) = input.char_at(p) {
                if !c.is_ascii_digit() { break; }
                p += c.len_utf8();
            }
        }

        let text = input.slice(start, p);
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. Các bộ tổ hợp ghép nối {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Biến đổi giá trị đã phân tích.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Thử `a`; nếu thất bại, thử `b` tại cùng vị trí.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Tuần tự: chạy `a`, sau đó chạy `b` tại điểm kết thúc của `a`.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Tuần tự, chỉ giữ lại giá trị bên trái.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Tuần tự, chỉ giữ lại giá trị bên phải.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Không hoặc nhiều lần.
public fn many<T>(p: Parser<T>) -> Parser<List<T>> {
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
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Tùy chọn.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Bao quanh bằng cặp token, bỏ qua phần bao quanh.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Phân tích `p` phân tách bởi `sep`, ít nhất một lần.
public fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}
```

## 4. Văn phạm {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Biểu thức: term ((+|-) term)*
public fn expr() -> Parser<Expr> {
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

/// Hạng tử: factor ((*|/) factor)*
public fn term() -> Parser<Expr> {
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
public fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if input.char_at(p1) == Maybe.Some('(') {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// Cấp cao nhất: phân tích toàn bộ đầu vào; trả về lỗi kèm vị trí byte khi thất bại.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Tiêu thụ khoảng trắng ở cuối
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input" })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression" }),
    }
}
```

## 5. Bộ đánh giá cho AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

```verum
mount super.types.Expr;

public fn eval(e: &Expr) -> Float {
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
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF hoặc lỗi I/O
            Result.Ok(_) => {}
        }

        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed) {
            Result.Ok(e)    => println(&f"{eval(&e)}"),
            Result.Err(err) => eprintln(&f"error at byte {err.pos}: expected {err.expected}"),
        }
    }
}
```

Đối với các lời nhắc một dòng nhanh mà bạn không cần phân biệt EOF với một dòng trống, `core.io.stdio.read_line()` cũng cung cấp một hàm trợ giúp không đối số trả về `IoResult<Text>`.

## 7. Kiểm thử {#7-tests}

`verum test` tự động phát hiện các hàm `@test` và `@property` cấp cao nhất trong các tệp dưới `tests/`. Hãy đặt các bài kiểm thử trình phân tích cú pháp vào `tests/parser_test.vr`:

```verum
mount cog.parser.{Expr, eval, parse};

fn p(s: &Text) -> Float { eval(&parse(s).unwrap()) }

@test fn numbers() {
    assert_eq(p(&"42"), 42.0);
    assert_eq(p(&"3.14"), 3.14);
    assert_eq(p(&"-7"), -7.0);
}

@test fn precedence() {
    assert_eq(p(&"2 + 3 * 4"), 14.0);
    assert_eq(p(&"(2 + 3) * 4"), 20.0);
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // kết hợp trái
}

@test fn whitespace_tolerance() {
    assert_eq(p(&"  1  +  2  *  3  "), 7.0);
}

@test fn parens() {
    assert_eq(p(&"(((42)))"), 42.0);
}

@test fn rejects_unbalanced() {
    assert(parse(&"(1 + 2").is_err());
    assert(parse(&"1 + 2)").is_err());
}

@property
fn round_trip(n: Float) {
    if !n.is_finite() { return; }
    // Phân tích một số thực hữu hạn đã kết xuất; kỳ vọng thu lại được giá trị đó.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // Bằng nhau trong phạm vi sai số làm tròn của số thực dấu phẩy động.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. Chạy thử {#8-run-it}

```bash
$ verum test
   test parser_test::numbers                 ... ok
   test parser_test::precedence              ... ok
   test parser_test::whitespace_tolerance    ... ok
   test parser_test::parens                  ... ok
   test parser_test::rejects_unbalanced      ... ok
   test parser_test::round_trip              ... ok (256 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## Ghi chú thiết kế {#design-notes}

### Tại sao dùng closure, không dùng protocol? {#why-closures-not-a-protocol}

Chúng ta đã định nghĩa `Parser<T>` như một kiểu hàm (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Điều này mang lại:
- Chi phí phụ trội bằng không — mỗi bộ tổ hợp chỉ là một closure.
- Dễ kết hợp — kiểu trả về là các hàm thuần túy, không cần phải bọc trong `Heap<dyn Parser>`.
- Không cần kỹ thuật phức tạp ở mức kiểu — các bộ tổ hợp kết hợp thông qua các hàm generic thông thường.

### Tại sao không theo dõi `pos` bằng kiểu tinh chỉnh? {#why-not-track-pos-with-refinements}

Bạn có thể tinh chỉnh `pos: Int { 0 <= self && self <= input.len() }` — bộ giải chứng minh rằng chỉ số luôn nằm trong cận hợp lệ, và các kiểm tra biên của `input.slice(...)` có thể được giải tỏa tĩnh. Để dễ tiếp cận về mặt sư phạm, chúng ta đã bỏ qua phần này; đối với các trình phân tích cú pháp sản xuất, điều đó rất đáng giá.

### Tại sao dùng `Heap<Expr>` trong các biến thể đệ quy? {#why-heap-in-recursive-variants}

Kiểu tổng (sum type) là hợp gắn thẻ (tagged union); một biến thể chứa trực tiếp một `Expr` khác sẽ có kích thước vô hạn. `Heap<Expr>` là lớp gián tiếp giúp ngắt vòng đệ quy — chính xác một lần cấp phát heap cho mỗi nút AST.

### Thông báo lỗi {#error-messages}

Các trình phân tích cú pháp thực tế tích lũy ngữ cảnh lỗi (tập hợp kỳ vọng, vị trí lỗi xa nhất, mã nguồn in đẹp kèm dấu mũ chỉ vị trí). Phiên bản khởi đầu này đủ dùng cho một REPL; một kiểu kết quả bộ tổ hợp có tích lũy lỗi là bước tiếp theo.

## Những gì bạn đã học {#what-you-learned}

- **Các bộ tổ hợp phân tích cú pháp**: hàm bậc nhất + generic + closure.
- **Theo dõi con trỏ an toàn UTF-8**: `Text.char_at`, `Char.len_utf8`, và `Text.slice`.
- **Hình dạng AST đệ quy**: kiểu tổng + lớp gián tiếp `Heap<T>`.
- **Trình thông dịch dựa trên mẫu**: `match` trên các biến thể của `Expr`.
- **Kiểm thử tính chất**: các bất biến khứ hồi dưới `tests/`.

## Tiếp theo {#next}

- **[Hướng dẫn cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure)** — chú thích trình phân tích cú pháp này bằng các bất biến (ví dụ `kích thước AST ≤ độ dài đầu vào`).
- Mở rộng văn phạm với biến, `let`, và hàm — bạn sẽ cần một `ParserCtx` để truyền trạng thái xuyên suốt. Đó chính là cánh cửa dẫn tới một trình biên dịch thực thụ.

## Xem thêm {#see-also}

- **[Mẫu](/vi/docs/language/patterns)** — khớp mẫu được dùng trong `eval` và xử lý lỗi.
- **[base → Maybe](/vi/docs/stdlib/base#maybe-optional-value)** — toán tử `?` phát huy thế mạnh trong phân tích cú pháp kiểu bộ tổ hợp.
