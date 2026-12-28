---
sidebar_position: 12
title: Khớp mẫu
description: Xây dựng một trình thông dịch ngôn ngữ biểu thức nhỏ để thấy mọi dạng khớp mẫu trong thực tế.
locale: "vi"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/vi/docs/tutorials/pattern-matching"
---

# Hướng dẫn: Khớp mẫu {#tutorial-pattern-matching}

Hệ thống khớp mẫu của Verum là một trong những tính năng giàu sức biểu
đạt nhất của ngôn ngữ. Bài hướng dẫn này đi qua quá trình **xây dựng
một trình thông dịch nhỏ kiểu Scheme** — gồm bộ tách từ vựng (lexer), bộ
phân tích cú pháp (parser) và bộ đánh giá (evaluator) — để mọi dạng mẫu
đều xuất hiện trong ngữ cảnh thực tế, không phải như một ví dụ rời rạc.

**Thời gian: 30 phút.**

**Điều kiện tiên quyết:** [Xin chào thế giới](/vi/docs/getting-started/hello-world).

## Thiết lập dự án {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Xây dựng từng bước bộ tách từ vựng, bộ phân tích cú pháp và bộ đánh giá trong `src/main.vr`, đồng thời kiểm thử dần bằng lệnh `verum run --interp src/main.vr`.

## Bước 0 — Ngôn ngữ chúng ta sẽ thông dịch {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" nếu x < 0, ngược lại "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; một hàm
```

Một ngôn ngữ s-expression nhỏ với số nguyên, chuỗi, ký hiệu (symbol),
danh sách và lambda.

## Bước 1 — Kiểu token (mẫu `or`, mẫu biến thể) {#step-1-the-token-type-or-patterns-variant-patterns}

```verum
@derive(Clone, PartialEq, Eq)
type Token is
    | LParen
    | RParen
    | IntTok(Int)
    | StrTok(Text)
    | SymTok(Text);

fn display_token(t: &Token) -> Text {
    match t {
        Token.LParen     => "(".to_text(),
        Token.RParen     => ")".to_text(),
        Token.IntTok(n)  => f"{n}",
        Token.StrTok(s)  => f"\"{s}\"",
        Token.SymTok(s)  => s.clone(),
    }
}
```

**Mẫu biến thể** giải cấu trúc các kiểu tổng. `Token.IntTok(n)` khớp biến
thể `IntTok` và gắn giá trị số nguyên bên trong nó vào `n`.

Khi một biểu thức `match` chọn một giá trị chứa tham chiếu, tham chiếu
đó giữ nguyên thời gian sống (lifetime) gốc của nó. Một hàm có thể trả
về giá trị đó khi mọi nhánh trả về đều lấy tham chiếu từ dữ liệu tồn tại
lâu hơn lời gọi hàm. Một tham chiếu tới biến cục bộ trong bất kỳ nhánh
nào như vậy sẽ ngăn giá trị thoát ra ngoài.

## Bước 2 — Bộ tách từ vựng (mẫu khoảng, điều kiện canh) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Mẫu or — khoảng trắng ASCII:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Mẫu khoảng — bắt đầu chữ số thập phân:
            '0'..='9' => {
                let mut num_text = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_ascii_digit() { num_text.push(d); chars.next(); }
                    else { break; }
                }
                tokens.push(Token.IntTok(num_text.parse_int().unwrap()));
            }

            '"' => {
                let mut s = Text.new();
                while let Maybe.Some(d) = chars.next() {
                    if d == '"' { break; }
                    s.push(d);
                }
                tokens.push(Token.StrTok(s));
            }

            // Điều kiện canh — bất kỳ ký tự ký hiệu không phải khoảng trắng nào:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Ký tự đại diện — bỏ qua mọi khoảng trắng Unicode còn lại:
            _ => continue,
        }
    }
    tokens
}
```

**Mẫu `or`** (`' ' | '\t' | '\n' | '\r'`) khớp bất kỳ hằng nào trong số
các hằng đã liệt kê. **Mẫu khoảng** (`'0'..='9'`) khớp bất kỳ ký tự nào
nằm trong một khoảng đóng. **Điều kiện canh** (`c if !c.is_whitespace()`)
kiểm tra một vị từ trên biến vừa được gắn kết. **Ký tự đại diện** (`_`)
khớp mọi thứ còn lại.

## Bước 3 — AST (biến thể đệ quy) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // đệ quy qua Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` có tính đệ quy; `Heap<T>` ngắt vòng lặp cho phép tính
kích thước.

## Bước 4 — Bộ phân tích cú pháp (mẫu lát cắt, mẫu lồng nhau) {#step-4-the-parser-slice-patterns-nested-patterns}

Trước hết, một con trỏ (cursor) duyệt qua danh sách token:

```verum
type TokenCursor is {
    tokens: List<Token>,
    pos:    Int,
};

implement TokenCursor {
    fn new(tokens: List<Token>) -> Self {
        Self { tokens, pos: 0 }
    }

    fn peek(&self) -> Maybe<Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Maybe<Token> {
        if self.pos >= self.tokens.len() {
            return Maybe.None;
        }
        let tok = self.tokens[self.pos].clone();
        self.pos += 1;
        Maybe.Some(tok)
    }
}

fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // ngoài dự kiến
    }
}

fn parse_list(tokens: &mut TokenCursor) -> Maybe<Expr> {
    let mut items = List.new();
    while let Maybe.Some(t) = tokens.peek() {
        if t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — toán tử `?` lan truyền `Maybe.None`.

## Bước 5 — Bộ đánh giá (mẫu bản ghi, gắn kết `@`) {#step-5-the-evaluator-record-patterns-binding}

Định nghĩa biểu diễn giá trị thời gian chạy và môi trường từ vựng:

```verum
@derive(Clone)
type Value is
    | Int(Int)
    | Str(Text)
    | Nil
    | Function {
        params:       List<Text>,
        body:         Heap<Expr>,
        captured_env: Map<Text, Value>,
    };

implement Value {
    fn as_int(&self) -> Int {
        match self {
            Value.Int(n) => *n,
            _            => panic("expected Int value"),
        }
    }

    fn is_truthy(&self) -> Bool {
        match self {
            Value.Nil    => false,
            Value.Int(0) => false,
            _            => true,
        }
    }
}

type Env is {
    bindings: Map<Text, Value>,
};

implement Env {
    fn new() -> Self {
        Self { bindings: Map.new() }
    }

    fn from_map(bindings: Map<Text, Value>) -> Self {
        Self { bindings }
    }

    fn lookup(&self, name: &Text) -> Maybe<Value> {
        self.bindings.get(name.clone())
    }

    fn define(&mut self, name: Text, value: Value) {
        self.bindings.insert(name, value);
    }

    fn snapshot(&self) -> Map<Text, Value> {
        self.bindings.clone()
    }
}
```

Giờ triển khai bộ đánh giá và các hàm trợ giúp cho dạng đặc biệt:

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
    }
}

fn eval_let(bindings: &Expr, body: &Expr, env: &mut Env) -> Value {
    let mut local = Env.from_map(env.snapshot());
    if let Expr.List(pairs) = bindings {
        for pair in pairs.iter() {
            if let Expr.List(kv) = &**pair {
                if let [name_expr, val_expr] = kv.as_slice() {
                    if let Expr.Symbol(name) = &**name_expr {
                        let val = eval(&**val_expr, &mut local);
                        local.define(name.clone(), val);
                    }
                }
            }
        }
    }
    eval(body, &mut local)
}

fn eval_call(func: &Expr, args: &[Heap<Expr>], env: &mut Env) -> Value {
    match eval(func, env) {
        Value.Function { params, body, captured_env } => {
            let mut call_env = Env.from_map(captured_env);
            let mut i = 0;
            while i < params.len() && i < args.len() {
                let arg_val = eval(&**args[i], env);
                call_env.define(params[i].clone(), arg_val);
                i += 1;
            }
            eval(&*body, &mut call_env)
        }
        _ => panic("attempted to call a non-function value"),
    }
}

fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Mẫu lát cắt — phần tử đầu tiên chọn dạng biểu thức:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Dạng đặc biệt: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Dạng đặc biệt: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // Dạng đặc biệt: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // Dạng đặc biệt: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // Dạng đặc biệt: (lambda (x ...) body)
            [op, param_list, body] if is_symbol(op, &"lambda") => {
                let mut params = List.new();
                if let Expr.List(ps) = &**param_list {
                    for p in ps.iter() {
                        if let Expr.Symbol(name) = &**p {
                            params.push(name.clone());
                        }
                    }
                }
                Value.Function {
                    params,
                    body: body.clone(),
                    captured_env: env.snapshot(),
                }
            }

            // Lời gọi hàm:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // Mẫu bản ghi — khớp các trường của Lambda:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}

fn main() {
    let source = "(let ((x 5) (y 10)) (* x y))";
    let mut cursor = TokenCursor.new(lex(&source));
    let ast = parse(&mut cursor).unwrap();
    let mut env = Env.new();
    let result = eval(&ast, &mut env);
    print(f"result = {result.as_int()}");    // result = 50
}
```

**Mẫu lát cắt**: `[op, rest @ ..]` gắn phần tử đầu tiên vào `op` và phần
còn lại dưới dạng một lát cắt có tên `rest`. **`rest @ ..`** là dạng
gắn kết `@` — nó đặt tên cho phần còn lại `..` vốn vô danh (Verum cũng
chấp nhận cách viết gọn `[op, ..rest]`).

**Mẫu bản ghi**: `Expr.Lambda { params, body }` giải cấu trúc các trường
của biến thể bản ghi.

## Bước 6 — Toán tử `is` và mẫu kiểm tra kiểu {#step-6-the-is-operator-and-type-test-patterns}

Toán tử `is` của Verum là một cách gọn gàng để kiểm tra một mẫu mà không
cần cả khối `match`:

```verum
fn is_special_form(e: &Expr) -> Bool {
    if let Expr.List(items) = e {
        if items.len() > 0 {
            if let Expr.Symbol(name) = &*items[0] {
                return name is "if" | "let" | "lambda" | "+";
            }
        }
    }
    false
}
```

Sử dụng `is` cho các phép kiểm tra mẫu kiểu boolean (các gắn kết được giới
thiệu bên trong mẫu `is` không lan truyền qua `&&` bên ngoài điều kiện
`if`/`while` — hãy dùng `if let` hoặc `match` khi bạn cần phần dữ liệu
đã giải cấu trúc).

Và mẫu kiểm tra kiểu thu hẹp một giá trị theo kiểu tại thời điểm biên dịch của nó:

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v được thu hẹp kiểu thành Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Bước 7 — `if let` và `while let` {#step-7-if-let-and-while-let}

Dành cho kiểm tra đơn biến thể:

```verum
// Giải cấu trúc nếu khớp:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Lặp trong khi còn khớp:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Xâu chuỗi với && cho kiểm tra nhiều gắn kết:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Một gắn kết `ref` mượn phần dữ liệu được chọn để dùng trong nhánh thành
công. Dùng `ref mut` khi đối tượng cho phép ghi. Mỗi điều kiện canh trong
chuỗi đều nhìn thấy các gắn kết từ các điều kiện canh thành công trước
đó. Nếu một điều kiện canh thất bại, luồng thực thi đi vào nhánh `else`
với các gắn kết bên ngoài và mọi phép di chuyển (move) đã thực hiện
trong quá trình đánh giá các điều kiện canh.

## Bước 8 — `let else` cho gắn kết có thể bác bỏ {#step-8-let-else-for-refutable-bindings}

Khi một mẫu **bắt buộc phải** khớp, nếu không hàm không thể tiếp tục:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Bên dưới, ta biết chắc có đúng 4 phần tử, gắn vào cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` yêu cầu khối `else` phải **phân kỳ** (return, panic,
continue, break).

## Bước 9 — Mẫu chủ động (Active patterns) {#step-9-active-patterns}

Mẫu do người dùng tự định nghĩa:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;
pattern Even_Positive(n: Int) -> Bool = n > 0 && n % 2 == 0;

fn describe(v: Value) -> Text {
    match v {
        Value.Int(Even_Positive()) => "positive even",
        Value.Int(Even())          => "even",
        Value.Int(_)               => "odd",
        _                          => "non-integer",
    }
}
```

Xem [language/active-patterns](/vi/docs/language/active-patterns) để biết
đầy đủ về mẫu chủ động.

## Bước 10 — Tính đầy đủ (Exhaustiveness) {#step-10-exhaustiveness}

Với kiểu tổng này, trình biên dịch kiểm tra xem biểu thức `match` đã bao
phủ mọi biến thể hay chưa. Thử bỏ một nhánh:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // thiếu Token.SymTok
    }
}
```

```bash
$ verum check
error<E0601>: non-exhaustive patterns: `SymTok(_)` not covered
  --> src/main.vr:2:5
   │
 2 │     match t {
   │     ^
```

## Bạn đã xây dựng được gì {#what-you-built}

Một trình thông dịch nhỏ sử dụng mọi dạng mẫu:

- **Mẫu biến thể**: `Token.IntTok(n)`.
- **Mẫu `or`**: `' ' | '\t' | '\n' | '\r'`.
- **Mẫu khoảng**: `'0'..='9'`.
- **Điều kiện canh**: `c if !c.is_whitespace()`.
- **Ký tự đại diện**: `_`.
- **Mẫu lát cắt**: `[op, rest @ ..]`.
- **Mẫu bản ghi**: `Expr.Lambda { params, body }`.
- **Gắn kết `@`**: `rest @ ..`.
- **Mẫu kiểm tra kiểu**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Chuỗi `if let`**: `if let A = x && let B = y && …`.
- **Mẫu chủ động**: `Even()`, `Even_Positive()`.

## Đi đâu tiếp theo {#where-to-go-next}

- **[language/patterns](/vi/docs/language/patterns)** — văn phạm quy phạm
  cho các mẫu.
- **[language/active-patterns](/vi/docs/language/active-patterns)** —
  bộ khớp mẫu do người dùng định nghĩa.
- **[language/destructuring](/vi/docs/language/destructuring)** —
  giải cấu trúc trong `let`, phép gán, tham số.
- **[tutorials/parser](/vi/docs/tutorials/parser)** — trình phân tích cú
  pháp bộ tổ hợp lớn hơn (bước tiếp theo tự nhiên).
