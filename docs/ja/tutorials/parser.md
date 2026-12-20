---
sidebar_position: 5
title: "パーサーをゼロから書く"
description: "`&Text` スライスと篩型付きの結果を用いたコンビネータースタイルの構文解析。"
locale: "ja"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/ja/docs/tutorials/parser"
---

# パーサーをゼロから書く {#write-a-parser-from-scratch}

**所要時間: 45 分。前提知識: [言語ツアー](/ja/docs/getting-started/tour)、[パターン](/ja/docs/language/patterns)。**

ここでは小さな式言語用のパーサーを構築します。

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

実装を通じて次のことを学びます。

- パーサーを関数型 `fn(&Text, Int) -> Maybe<(T, Int)>` として表現する。
- コンビネーター（`map`、`alt`、`seq`、`many`、`opt`）を構築する。
- カーソルに篩型を使用し、「入力内の位置」が常に健全であることを保証する。
- 包括的なテストと小さな REPL を追加する。

## 1. 型定義 {#1-the-types}

`src/parser/types.vr`:

```verum
/// パーサーは `pos` から始まるスライスを消費し、
/// `Some((value, new_pos))` または `None`（この位置で一致しない場合）を返します。
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST（抽象構文木）。
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// パースエラーは位置とメッセージを保持します。
public type ParseError is { pos: Int, expected: Text };
```

## 2. 原子コンビネーター {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// 1 文字に厳密に一致します。
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// 述語を満たす任意の文字に一致します。
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// 空白文字の連続（空も可）に一致します。
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// 特定のキーワードに一致します（空でない厳密一致）。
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

### 数値パーサー {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // 省略可能な符号
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // 小数点より前の数字列
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // 省略可能な小数点とそれに続く数字列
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

## 3. コンビネーター群 {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// パースされた値を変換します。
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a` を試し、失敗したら同じ位置で `b` を試します。
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// 連接: `a` を実行し、その終了位置から `b` を実行します。
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// 連接し、左側の値のみを保持します。
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// 連接し、右側の値のみを保持します。
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// 0 回以上の繰り返し。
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

/// 1 回以上の繰り返し。
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// 省略可能（0 回または 1 回）。
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// トークンで囲み、周囲を破棄します。
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `sep` で区切られた `p` を少なくとも 1 回パースします。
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

## 4. 文法 {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// 式: term ((+|-) term)*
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

/// 項: factor ((*|/) factor)*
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

/// 因子: number | '(' expr ')'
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

/// トップレベル: 入力全体をパースし、失敗時は位置付きのエラーを返します。
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // 末尾の空白を消費する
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

## 5. AST の評価器 {#5-an-evaluator-for-the-ast}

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

## 6. `src/main.vr` での REPL {#6-repl-in-src-main-vr}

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

## 7. テスト {#7-tests}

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
        assert_eq(p("10 - 2 - 3"), 5.0);       // 左結合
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
        // 文字列化した浮動小数点数をパースし、元の値が返ることを期待します。
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // 浮動小数点の丸め誤差範囲内で一致すること。
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. 実行 {#8-run-it}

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

## 設計ノート {#design-notes}

### なぜトレイトではなくクロージャなのか？ {#why-closures-not-a-trait}

ここでは `Parser<T>` を関数型（`fn(&Text, Int) -> Maybe<(T, Int)>`）として定義しました。
これにより次の利点が得られます。
- ゼロオーバーヘッド — 各コンビネーターは単なるクロージャです。
- 合成可能 — 戻り値の型は通常の関数であり、`Heap<dyn Parser>` でラップする必要がありません。
- 型レベルの技巧が不要 — コンビネーターは通常のジェネリック関数で合成できます。

### なぜ `pos` を篩型で追跡しないのか？ {#why-not-track-pos-with-refinements}

`pos: Int { self <= input.len() }` のように篩型で制約することもできます。そうすればソルバーがインデックスの境界内であることを証明し、`input[pos]` が実行時チェックなしで安全になります。今回は教育的配慮から省略しましたが、本番用のパーサーでは採用する価値があります。

### なぜ再帰バリアントで `Heap<Expr>` を使うのか？ {#why-heap-in-recursive-variants}

直和型はタグ付き共用体です。別の `Expr` を直接含むバリアントは無限サイズになってしまいます。`Heap<Expr>` は再帰を断ち切る間接参照であり、AST ノード 1 つにつきちょうど 1 回のヒープ割り当てを行います。

### エラーメッセージ {#error-messages}

本格的なパーサーはエラーコンテキスト（期待されるトークン集合、最も進んだエラー位置、キャレット付きの見やすいソース表示）を蓄積します。今回の入門版は REPL 用途には十分ですが、`combine` スタイルのエラー追跡モナドが次のステップになります。

## 学んだこと {#what-you-learned}

- **パーサーコンビネーター**: 第一級関数 + ジェネリクス + クロージャ。
- **再帰的な AST の形状**: 直和型 + `Heap<T>` による間接参照。
- **パターンベースのインタプリター**: `Expr` バリアントに対する `match`。
- **プロパティベーステスト**: ラウンドトリップ不変条件。

## 次のステップ {#next}

- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)** — このパーサーに不変条件（例: `AST size ≤ input length`）を付与してみましょう。
- 変数、`let`、関数を追加して文法を拡張する — 状態を引き回す `ParserCtx` が必要になります。それが本格的なコンパイラへの入り口です。

## 関連項目 {#see-also}

- **[パターン](/ja/docs/language/patterns)** — `eval` やエラー処理で使われたマッチング。
- **[base → Maybe](/ja/docs/stdlib/base#maybe-optional-value)** — コンビネーター構文解析で威力を発揮する `?` 演算子。
