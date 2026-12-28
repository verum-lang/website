---
sidebar_position: 12
title: 模式比對
description: 建構一個小型表示式語言直譯器，實際體驗各種模式形式。
locale: "zh-tw"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/zh-tw/docs/tutorials/pattern-matching"
---

# 教學：模式比對 {#tutorial-pattern-matching}

Verum 的模式系統是其最具表達力的特性之一。本教學將帶您**建構一個類似 Scheme 的小型直譯器** — 包含詞法分析器、剖析器與求值器 — 讓每一種模式形式都在實際脈絡中登場，而非僅作為孤立範例。

**時間：30 分鐘。**

**先備知識：**[Hello, World](/zh-tw/docs/getting-started/hello-world)。

## 專案設定 {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

在 `src/main.vr` 中逐步實作詞法分析器、剖析器與求值器，並隨時透過 `verum run --interp src/main.vr` 進行測試。

## 步驟 0 — 我們要直譯的語言 {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; 若 x < 0 則為 "neg"，否則為 "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; 一個函式
```

一個包含整數、字串、符號、清單與 Lambda 的極簡 S-expression 語言。

## 步驟 1 — 語彙基元型別（或模式、變體模式） {#step-1-the-token-type-or-patterns-variant-patterns}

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

**變體模式**（Variant patterns）用於解構和型別。`Token.IntTok(n)` 會比對 `IntTok` 變體，並將其攜帶的整數值繫結至 `n`。

當 `match` 選取一個包含參考的值時，該參考會保留其原始生命週期。只要每個回傳分支的參考皆取自生命週期長於該次呼叫的資料，函式便能回傳該值。若任一此類分支包含對區域變數的參考，則會阻止該值逃逸。

## 步驟 2 — 詞法分析器（範圍模式、守衛） {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // 或模式 — ASCII 空白字元：
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // 範圍模式 — 十進位數字開頭：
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

            // 守衛 — 任何非空白的符號字元：
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // 萬用字元 — 略過其餘任何 Unicode 空白字元：
            _ => continue,
        }
    }
    tokens
}
```

**或模式**（`' ' | '\t' | '\n' | '\r'`）會比對多個字面值中的任一個。
**範圍模式**（`'0'..='9'`）會比對含端點範圍內的任一字元。
**守衛**（`c if !c.is_whitespace()`）會針對已繫結的變數測試述詞。
**萬用字元**（`_`）會比對所有剩餘情況。

## 步驟 3 — AST（遞迴變體） {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // 透過 Heap 實現遞迴
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` 屬於遞迴型別；`Heap<T>` 打破了型別大小計算時的循環相依。

## 步驟 4 — 剖析器（切片模式、巢狀模式） {#step-4-the-parser-slice-patterns-nested-patterns}

首先，為語彙基元列表建立一個游標（cursor）：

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
        Token.RParen    => Maybe.None,       // 非預期符號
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

**`match tokens.next()?`** — `?` 會自動傳播 `Maybe.None`。

## 步驟 5 — 求值器（記錄模式、`@` 繫結） {#step-5-the-evaluator-record-patterns-binding}

定義執行期值表示法與詞法環境：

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

接著實作求值器及其特殊形式輔助函式：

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

        // 切片模式 — 第一個元素決定形式：
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // 特殊形式：(+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // 特殊形式：(* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // 特殊形式：(if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // 特殊形式：(let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // 特殊形式：(lambda (x ...) body)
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

            // 函式呼叫：
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // 記錄模式 — 比對 Lambda 的欄位：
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

**切片模式**：`[op, rest @ ..]` 將第一個元素繫結至 `op`，其餘元素則作為名為 `rest` 的切片。**`rest @ ..`** 即為 `@` 繫結形式 — 它為原本匿名的 `..` 剩餘部分賦予名稱（Verum 亦接受簡寫 `[op, ..rest]`）。

**記錄模式**：`Expr.Lambda { params, body }` 會解構記錄變體的各個欄位。

## 步驟 6 — `is` 運算子與型別測試模式 {#step-6-the-is-operator-and-type-test-patterns}

Verum 的 `is` 運算子是一種簡潔的方式，無需完整的 `match` 即可測試模式：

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

請使用 `is` 進行布林模式檢查（在 `if`/`while` 條件以外，`is` 模式內導入的繫結不會跨越 `&&` 傳遞 — 當您需要解構後的負載內容時，請使用 `if let` 或 `match`）。

型別測試模式則依編譯期型別來限縮值：

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v 已限縮為 Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## 步驟 7 — `if let` 與 `while let` {#step-7-if-let-and-while-let}

針對單一變體的測試：

```verum
// 若比對成功則進行解構：
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// 當比對持續成功時執行迴圈：
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// 使用 && 串連進行多重繫結檢查：
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

`ref` 繫結會借用選取的負載內容以在成功分支中使用。當目標允許寫入時，請使用 `ref mut`。串連中的每個守衛都能看見先前成功守衛所產生的繫結。若某個守衛失敗，執行流程將進入 `else` 分支，此時可存取外層繫結以及在求值守衛期間已執行的任何移動（move）操作結果。

## 步驟 8 — 用於可反駁繫結的 `let else` {#step-8-let-else-for-refutable-bindings}

當某個模式**必須**比對成功，否則函式便無法繼續執行時：

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // 在此之後，我們確定剛好有 4 個元素，並已分別繫結為 cond/t/f。
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` 要求 `else` 區塊必須**發散**（例如 `return`、`panic`、`continue`、`break`）。

## 步驟 9 — 主動模式 {#step-9-active-patterns}

使用者自訂模式：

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

請參閱 [language/active-patterns](/zh-tw/docs/language/active-patterns) 以了解主動模式的完整介紹。

## 步驟 10 — 窮舉性 {#step-10-exhaustiveness}

針對此和型別，編譯器會檢查 `match` 是否涵蓋了每一個變體。嘗試移除其中一個分支：

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // 遺漏 Token.SymTok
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

## 您建構了什麼 {#what-you-built}

一個實際演練過各種模式形式的小型直譯器：

- **變體模式**：`Token.IntTok(n)`。
- **或模式**：`' ' | '\t' | '\n' | '\r'`。
- **範圍模式**：`'0'..='9'`。
- **守衛**：`c if !c.is_whitespace()`。
- **萬用字元**：`_`。
- **切片模式**：`[op, rest @ ..]`。
- **記錄模式**：`Expr.Lambda { params, body }`。
- **`@` 繫結**：`rest @ ..`。
- **型別測試模式**：`v is Int`。
- **`if let` / `while let` / `let else`**。
- **`if let` 串連**：`if let A = x && let B = y && …`。
- **主動模式**：`Even()`、`Even_Positive()`。

## 接下來去哪裡 {#where-to-go-next}

- **[language/patterns](/zh-tw/docs/language/patterns)** — 規範性的模式文法定義。
- **[language/active-patterns](/zh-tw/docs/language/active-patterns)** — 使用者自訂模式比對器。
- **[language/destructuring](/zh-tw/docs/language/destructuring)** — 在 `let`、指派與參數中的解構用法。
- **[tutorials/parser](/zh-tw/docs/tutorials/parser)** — 規模更大的組合子剖析器（最自然的下一步）。
