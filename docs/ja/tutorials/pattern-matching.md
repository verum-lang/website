---
sidebar_position: 12
title: "パターンマッチング"
description: "小さな式言語インタプリターを構築し、あらゆるパターン構文の動作を確認します。"
locale: "ja"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "49008b275a75c969"
slug: "/ja/docs/tutorials/pattern-matching"
---

# チュートリアル: パターンマッチング {#tutorial-pattern-matching}

Verum のパターンシステムは、最も表現力の高い機能の 1 つです。このチュートリアルでは、**Scheme 風の小さなインタプリター**（字句解析器、構文解析器、評価器）を構築しながら、すべてのパターン構文を独立した断片ではなく文脈の中で順番に見ていきます。

**所要時間: 30 分。**

**前提知識:** [Hello, World](/ja/docs/getting-started/hello-world)。

## ステップ 0 — インタプリタで扱う言語 {#step-0-the-language-we-ll-interpret}

```
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; x < 0 なら "neg"、そうでなければ "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; 関数
```

整数、文字列、シンボル、リスト、およびラムダ式を備えた小さな S 式言語です。

## ステップ 1 — トークン型（OR パターン、バリアントパターン） {#step-1-the-token-type-or-patterns-variant-patterns}

```verum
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

**バリアントパターン**は直和型を分配束縛します。`Token.IntTok(n)` は `IntTok` バリアントに一致し、その整数ペイロードを `n` に束縛します。

`match` が参照を含む値を選択すると、その参照は元のライフタイムを保持します。関数がその値を返せるのは、値を返す各アームが呼び出しより長く生存するデータから参照を取得している場合に限られます。いずれかのアームにローカル変数への参照が含まれていると、その値がエスケープすることはできません。

## ステップ 2 — 字句解析器（範囲パターン、ガード） {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // 範囲（選択）パターン — 任意の空白文字:
            ' ' | '\t' | '\n' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // ガード — 数字の開始:
            c if c.is_digit() => {
                let mut num_text = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_digit() { num_text.push(d); chars.next(); }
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

            // デフォルトケース — シンボル:
            _ => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }
        }
    }
    tokens
}
```

**OR パターン**（`' ' | '\t' | '\n'`）は複数のリテラルのいずれかに一致します。**ガード**（`c if c.is_digit()`）はすでに束縛された変数に対して述語をテストします。**ワイルドカード**（`_`）はあらゆる値に一致します。

## ステップ 3 — AST（再帰バリアント） {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // Heap を介した再帰
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` は再帰的です。`Heap<T>` がサイズ計算のための循環を断ち切ります。

## ステップ 4 — 構文解析器（スライスパターン、ネストされたパターン） {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // 予期しない閉じ括弧
    }
}

fn parse_list(tokens: &mut TokenCursor) -> Maybe<Expr> {
    let mut items = List.new();
    while let Maybe.Some(t) = tokens.peek() {
        if *t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?` は `Maybe.None` を伝播します。

## ステップ 5 — 評価器（レコードパターン、`@` 束縛） {#step-5-the-evaluator-record-patterns-binding}

```verum
fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // スライスパターン — 先頭要素で形式を選択:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // 特殊形式: (+ a b c ...)
            [op, rest @ ..] if op.as_symbol() == "+" => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum<Int>()
                    |> Value.Int
            }

            // 特殊形式: (if cond then else)
            [op, cond, t, f] if op.as_symbol() == "if" => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // 特殊形式: (let ((x 1) (y 2)) body)
            [op, bindings, body] if op.as_symbol() == "let" => {
                eval_let(bindings, body, env)
            }

            // 関数呼び出し:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // レコードパターン — Lambda のフィールドにマッチ:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**スライスパターン**: `[op, rest @ ..]` は先頭要素を `op` に、残りを `rest` という名前のスライスに束縛します。**`rest @ ..`** は `@` 束縛構文であり、本来無名の残り部分 `..` に名前を付けます。

**レコードパターン**: `Expr.Lambda { params, body }` はレコードバリアントのフィールドを分配束縛します。

## ステップ 6 — `is` 演算子と型テストパターン {#step-6-the-is-operator-and-type-test-patterns}

Verum の `is` 演算子は、完全な `match` を書かずにパターンをテストする簡潔な方法です。

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

さらに型テストパターンもあります。

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v は &Int に絞り込まれる
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## ステップ 7 — `if let` と `while let` {#step-7-if-let-and-while-let}

単一バリアントのテストには次のように書きます。

```verum
// マッチした場合に分配束縛:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// マッチする間ループ:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// 複数の束縛チェックを && で連結:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

`ref` 束縛は、成功分岐内で使用するために選択されたペイロードを借用します。対象が書き込みを許可する場合は `ref mut` を使用します。チェーン内の各ガードは、先行する成功済みガードからの束縛を参照できます。いずれかのガードが失敗した場合、外側の束縛およびガード評価中にすでに実行されたムーブを保持したまま `else` に入ります。

## ステップ 8 — 失敗しうる束縛のための `let else` {#step-8-let-else-for-refutable-bindings}

パターンが**必ず**マッチしなければ関数が続行できない場合には次のように書きます。

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // 以降では、要素がちょうど 4 つあり cond/t/f に束縛されていることが保証される。
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` では、`else` ブロックが**発散（diverge）**（`return`、`panic`、`continue`、`break`）する必要があります。

## ステップ 9 — アクティブパターン {#step-9-active-patterns}

ユーザー定義パターンも使えます。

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

## ステップ 10 — 網羅性検査 {#step-10-exhaustiveness}

このような直和型では、コンパイラが `match` であらゆるバリアントがカバーされているかを検査します。1 つアームを削除してみましょう。

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // Token.SymTok が欠落している
    }
}
```

```bash
$ verum check
error[E0601]: non-exhaustive patterns
  --> src/main.vr:3:11
   |
 3 |     match t {
   |           ^ pattern `Token.SymTok(_)` not covered
   |
help: add an arm for `Token.SymTok`, or use `_ =>` to catch remaining variants.
```

## 構築したもの {#what-you-built}

すべてのパターン構文を実践する小さなインタプリターが完成しました。

- **バリアントパターン**: `Token.IntTok(n)`。
- **OR パターン**: `' ' | '\t' | '\n'`。
- **範囲パターン**: リテラル範囲の一致。
- **ガード**: `c if c.is_digit()`。
- **ワイルドカード**: `_`。
- **スライスパターン**: `[head, tail @ ..]`。
- **レコードパターン**: `Expr.Lambda { params, body }`。
- **`@` 束縛**: `rest @ ..`。
- **型テストパターン**: `v is Int`。
- **`if let` / `while let` / `let else`**。
- **If-let チェーン**: `if let A = x && let B = y && …`。
- **アクティブパターン**: `Even()`、`Even_Positive()`。

## 次のステップ {#where-to-go-next}

- **[language/patterns](/ja/docs/language/patterns)** — 規範的なパターン文法。
- **[language/active-patterns](/ja/docs/language/active-patterns)** — ユーザー定義パターンマッチャー。
- **[language/destructuring](/ja/docs/language/destructuring)** — `let`、代入、引数での分配束縛。
- **[tutorials/parser](/ja/docs/tutorials/parser)** — より本格的なコンビネーターパーサー（自然な次のステップです）。
