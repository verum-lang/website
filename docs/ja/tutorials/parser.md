---
sidebar_position: 5
title: "パーサーをゼロから書く"
description: "&Text スライスと篩型付きの結果を用いたコンビネータースタイルの構文解析。"
locale: "ja"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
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

- カーソルを UTF-8 バイトオフセットとする関数型 `fn(&Text, Int) -> Maybe<(T, Int)>` としてパーサーを表現する。
- コンビネーター（`map`、`alt`、`seq`、`many`、`opt`）を構築する。
- クリーンな `parser` モジュール階層をエクスポートする。
- `tests/` 配下にユニットテストとプロパティテストを追加し、小さな REPL を構築する。

## 1. 型定義とモジュールルート {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// パーサーは UTF-8 バイトオフセット `pos` から入力を消費し、
/// `Maybe.Some((value, new_pos))` または不一致時に `Maybe.None` を返します。
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST の定義。
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// 構文解析エラーはバイト位置と期待された記述を保持します。
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` は `parser` モジュールの公開サーフェスを再エクスポートします：

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. アトミックコンビネーター {#2-atomic-combinators}

`Text.len()` は UTF-8 バイト単位の長さを返し、`Text.char_at(byte_pos)` は UTF-8 バイト境界にあるスカラー値をデコードします（入力末尾またはコードポイント途中では `Maybe.None` を返します）。`Char.len_utf8()` はそのバイト幅を返し、`Text.slice(start, end)` はバイト範囲でスライスします。`pos` を一貫して UTF-8 バイト単位で扱うことで、あらゆるコンビネーターが任意の Unicode 入力に対して健全に動作します。

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// 単一の文字に厳密に一致させます。
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 述語を満たす任意の文字に一致させます。
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 空白文字の連続に一致させます（空も許容）。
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

/// 特定のキーワードに一致させます（空でない完全一致）。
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

### 数値パーサー {#number-parser}

`number` を `src/parser/atoms.vr` に追加します：

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // 省略可能な符号
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // 小数点より前の数字列
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // 省略可能な小数点 + 後続の数字列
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

## 3. コンビネーター群 {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// パースされた値を変換します。
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a` を試し、失敗したら同じ位置から `b` を試します。
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// 連接: `a` を実行し、その終了位置から `b` を実行します。
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// 連接し、左側の値のみを保持します。
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// 連接し、右側の値のみを保持します。
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// 0 回以上の繰り返し。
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

/// 1 回以上の繰り返し。
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// 省略可能。
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// トークンで囲み、周囲のトークンを破棄します。
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `sep` で区切られた `p` を少なくとも 1 回パースします。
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

## 4. 文法 {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// 式: term ((+|-) term)*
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

/// 項: factor ((*|/) factor)*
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

/// 因子: number | '(' expr ')'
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

/// トップレベル: 入力全体をパースし、失敗時はバイト位置付きでエラーを返します。
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // 末尾の空白を消費する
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

## 5. AST の評価器 {#5-an-evaluator-for-the-ast}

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

## 6. `src/main.vr` の REPL {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF または I/O エラー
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

EOF と空行を区別する必要がない簡単な 1 行プロンプトには、`core.io.stdio.read_line()` も `IoResult<Text>` を返す引数なしのヘルパーとして利用できます。

## 7. テスト {#7-tests}

`verum test` は `tests/` 配下のファイルにあるトップレベルの `@test` および `@property` 関数を検出します。パーサーのテストを `tests/parser_test.vr` に配置します：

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // 左結合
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
    // 文字列化した有限浮動小数点数をパースし、元の値が返ることを期待する。
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // 浮動小数点の丸め誤差の範囲内で等しい。
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. 実行 {#8-run-it}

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

## 設計上の注意点 {#design-notes}

### なぜプロトコルではなくクロージャなのか？ {#why-closures-not-a-protocol}

`Parser<T>` を関数型（`fn(&Text, Int) -> Maybe<(T, Int)>`）として定義しました。これにより次の利点が得られます：
- ゼロオーバーヘッド — 各コンビネーターは単なるクロージャです。
- 高い合成性 — 戻り値の型がプレーンな関数であり、`Heap<dyn Parser>` でラップする必要がありません。
- 型レベルの複雑な技巧が不要 — コンビネーターは通常のジェネリック関数で合成できます。

### なぜ `pos` を篩型で追跡しないのか？ {#why-not-track-pos-with-refinements}

`pos: Int { 0 <= self && self <= input.len() }` のように篩を付けることも可能です。この場合、ソルバーがインデックスが境界内に収まることを証明し、`input.slice(...)` の境界チェックを静的に解消できます。ここでは説明を簡単にするため省略していますが、本番品質のパーサーでは導入する価値があります。

### なぜ再帰的バリアントに `Heap<Expr>` を使うのか？ {#why-heap-in-recursive-variants}

直和型はタグ付き共用体（tagged union）であるため、別の `Expr` を直接保持するバリアントは無限サイズになってしまいます。`Heap<Expr>` は再帰を断ち切る間接参照であり、AST ノードごとにちょうど 1 回のヒープ割り当てが発生します。

### エラーメッセージ {#error-messages}

実際のパーサーではエラーコンテキスト（期待されるトークンの集合、最も遠くまで進んだエラー位置、キャレット付きで整形表示されたソース）を蓄積します。この入門版は REPL 用としては十分ですが、エラーを蓄積するコンビネーター結果型を導入するのが次のステップになります。

## 学んだこと {#what-you-learned}

- **パーサーコンビネーター**: 第一級関数 + ジェネリクス + クロージャ。
- **UTF-8 健全なカーソル追跡**: `Text.char_at`、`Char.len_utf8`、および `Text.slice`。
- **再帰的 AST の形状**: 直和型 + `Heap<T>` による間接参照。
- **パターンベースのインタプリタ**: `Expr` バリアントに対する `match`。
- **プロパティテスト**: `tests/` 配下でのラウンドトリップ不変条件。

## 次のステップ {#next}

- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)** — このパーサーに不変条件（例: `AST サイズ ≤ 入力長`）を注釈付けします。
- 変数、`let`、関数へと文法を拡張します — 状態を引き回すために `ParserCtx` が必要になるでしょう。これが本物のコンパイラへの入り口です。

## 関連項目 {#see-also}

- **[パターン](/ja/docs/language/patterns)** — `eval` やエラー処理で使用しているマッチング。
- **[base → Maybe](/ja/docs/stdlib/base#maybe-optional-value)** — コンビネーター構文解析で威力を発揮する `?` 演算子。
