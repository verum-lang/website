---
sidebar_position: 12
title: "パターンマッチング"
description: "小さな式言語インタプリタを構築しながら、すべてのパターン構文の実践的な使い方を学びます。"
locale: "ja"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/ja/docs/tutorials/pattern-matching"
---

# チュートリアル: パターンマッチング {#tutorial-pattern-matching}

Verum のパターンシステムは最も表現力の高い機能の 1 つです。このチュートリアルでは、字句解析器・構文解析器・評価器からなる**小さな Scheme 風インタプリタを構築**しながら、すべてのパターン形式を独立した断片ではなく文脈の中で体験します。

**所要時間: 30 分。**

**前提条件:** [Hello, World](/ja/docs/getting-started/hello-world)。

## プロジェクトのセットアップ {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

`src/main.vr` に字句解析器・構文解析器・評価器を順を追って構築し、途中で `verum run --interp src/main.vr` を実行して動作を確認します。

## ステップ 0 — 解釈する言語 {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

整数・文字列・シンボル・リスト・ラムダを備えた小さな S 式言語です。

## ステップ 1 — トークン型（OR パターン、バリアントパターン） {#step-1-the-token-type-or-patterns-variant-patterns}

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

**バリアントパターン**は直和型を分解します。`Token.IntTok(n)` は `IntTok` バリアントに一致し、その整数ペイロードを `n` に束縛します。

`match` が参照を含む値を選択すると、その参照は元のライフタイムを保持します。値を返す各アームがすべて呼び出しより長生きするデータから参照を得ている場合、関数はその値を返すことができます。いずれかのアームにローカル変数への参照があると、その値は外へエスケープできません。

## ステップ 2 — 字句解析器（範囲パターン、ガード） {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Or-pattern — ASCII whitespace:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Range pattern — decimal digit start:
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

            // Guard — any non-whitespace symbol character:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Wildcard — skip any remaining Unicode whitespace:
            _ => continue,
        }
    }
    tokens
}
```

**OR パターン**（`' ' | '\t' | '\n' | '\r'`）は複数のリテラルのいずれかに一致します。**範囲パターン**（`'0'..='9'`）は閉区間内の任意の文字に一致します。**ガード**（`c if !c.is_whitespace()`）はすでに束縛された変数に対して述語を検査します。**ワイルドカード**（`_`）は残りのすべての値に一致します。

## ステップ 3 — AST（再帰的バリアント） {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` は再帰的です。`Heap<T>` がサイズ計算の循環を断ち切ります。

## ステップ 4 — 構文解析器（スライスパターン、ネストしたパターン） {#step-4-the-parser-slice-patterns-nested-patterns}

まず、トークンリスト上のカーソルを定義します。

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
        Token.RParen    => Maybe.None,       // unexpected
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

**`match tokens.next()?`** — `?` は `Maybe.None` を伝播します。

## ステップ 5 — 評価器（レコードパターン、`@` 束縛） {#step-5-the-evaluator-record-patterns-binding}

実行時の値表現とレキシカル環境を定義します。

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

次に、評価器とその特殊形式ヘルパーを実装します。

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

        // Slice pattern — the first element chooses the form:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Special form: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Special form: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // Special form: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // Special form: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // Special form: (lambda (x ...) body)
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

            // Function call:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // Record pattern — match on Lambda fields:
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

**スライスパターン**: `[op, rest @ ..]` は先頭要素を `op` に、残りを `rest` というスライスに束縛します。**`rest @ ..`** は `@` 束縛形式で、無名の残り `..` に名前を与えます（Verum は省略形 `[op, ..rest]` も受け付けます）。

**レコードパターン**: `Expr.Lambda { params, body }` はレコードバリアントのフィールドを分解します。

## ステップ 6 — `is` 演算子と型テストパターン {#step-6-the-is-operator-and-type-test-patterns}

Verum の `is` 演算子を使うと、完全な `match` を書かずにパターンを簡潔にテストできます。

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

真偽値のパターン検査には `is` を使用してください（`is` パターン内で導入された束縛は、`if` / `while` 条件の外側にある `&&` をまたいで伝播しません。分解されたペイロードが必要な場合は `if let` または `match` を使用してください）。

型テストパターンも同様に、コンパイル時の型によって値を絞り込みます。

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v narrowed to Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## ステップ 7 — `if let` と `while let` {#step-7-if-let-and-while-let}

単一バリアントの検査向け構文です。

```verum
// Destructure if a match:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Loop while a match:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Chain with && for multi-binding checks:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

`ref` 束縛は成功分岐で使うために選択されたペイロードを借用します。対象が書き込みを許す場合は `ref mut` を使います。チェーン内の各ガードは先行する成功ガードの束縛を参照できます。ガードが失敗すると、外側の束縛とガード評価中にすでに行われたムーブを伴って `else` 分岐へ入ります。

## ステップ 8 — 反駁可能束縛のための `let else` {#step-8-let-else-for-refutable-bindings}

パターンが**必ず**一致する必要があり、失敗したら関数を続行できない場合に使います。

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` では、`else` ブロックが**発散**（`return`、`panic`、`continue`、`break`）する必要があります。

## ステップ 9 — アクティブパターン {#step-9-active-patterns}

ユーザー定義パターンです。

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

アクティブパターンの詳細は [language/active-patterns](/ja/docs/language/active-patterns) を参照してください。

## ステップ 10 — 網羅性 {#step-10-exhaustiveness}

この直和型に対して、コンパイラは `match` がすべてのバリアントを網羅していることを検査します。アームを 1 つ外してみましょう。

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // missing Token.SymTok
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

## 構築したもの {#what-you-built}

すべてのパターン構文を網羅する小さなインタプリタが完成しました。

- **バリアントパターン**: `Token.IntTok(n)`。
- **OR パターン**: `' ' | '\t' | '\n' | '\r'`。
- **範囲パターン**: `'0'..='9'`。
- **ガード**: `c if !c.is_whitespace()`。
- **ワイルドカード**: `_`。
- **スライスパターン**: `[op, rest @ ..]`。
- **レコードパターン**: `Expr.Lambda { params, body }`。
- **`@` 束縛**: `rest @ ..`。
- **型テストパターン**: `v is Int`。
- **`if let` / `while let` / `let else`**。
- **If-let チェーン**: `if let A = x && let B = y && …`。
- **アクティブパターン**: `Even()`, `Even_Positive()`。

## 次のステップ {#where-to-go-next}

- **[language/patterns](/ja/docs/language/patterns)** — 規範的なパターン文法。
- **[language/active-patterns](/ja/docs/language/active-patterns)** — ユーザー定義パターンマッチャー。
- **[language/destructuring](/ja/docs/language/destructuring)** — `let`・代入・引数における分解。
- **[tutorials/parser](/ja/docs/tutorials/parser)** — 次のステップとなるより大きなコンビネータパーサ。
