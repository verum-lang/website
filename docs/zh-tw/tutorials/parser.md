---
sidebar_position: 5
title: 從頭撰寫剖析器
description: "使用 `&Text` 切片與精化型別結果進行組合子風格剖析。"
locale: "zh-tw"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/zh-tw/docs/tutorials/parser"
---

# 從頭撰寫剖析器 {#write-a-parser-from-scratch}

**時間：45 分鐘。先備知識：[語言導覽](/zh-tw/docs/getting-started/tour)、[模式比對](/zh-tw/docs/language/patterns)。**

我們將為一個小型表示式語言建構剖析器：

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

在實作過程中，我們會：

- 將剖析器表示為函式型別 `fn(&Text, Int) -> Maybe<(T, Int)>`。
- 建構組合子（`map`、`alt`、`seq`、`many`、`opt`）。
- 在游標上使用精化型別，確保「輸入範圍內的位置」始終安全可靠。
- 加入完整的測試與一個小型 REPL。

## 1. 型別定義 {#1-the-types}

`src/parser/types.vr`：

```verum
/// 剖析器從 `pos` 開始消耗切片，並回傳
/// `Some((value, new_pos))` 或 `None`（此位置無比對成功）。
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// 我們的 AST。
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// 剖析錯誤會攜帶位置與預期內容訊息。
public type ParseError is { pos: Int, expected: Text };
```

## 2. 原子組合子 {#2-atomic-combinators}

`src/parser/atoms.vr`：

```verum
mount .super.types.*;

/// 精確比對單一字元。
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// 比對任何滿足述詞的字元。
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// 比對一段空白字元（可為空）。
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// 比對特定關鍵字（非空精確比對）。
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

### 數字剖析器 {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // 選擇性正負號
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // 小數點前的數字
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // 選擇性小數點加上後續數字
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

## 3. 組合子複合 {#3-combinator-combinators}

`src/parser/combinators.vr`：

```verum
mount .super.types.*;

/// 轉換剖析出的值。
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// 嘗試 `a`；若失敗，則在相同位置嘗試 `b`。
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// 循序：執行 `a`，接著從其結束位置執行 `b`。
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// 循序執行，僅保留左側值。
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// 循序執行，僅保留右側值。
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// 零次或多次。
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

/// 一次或多次。
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// 選擇性（零次或一次）。
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// 以開頭與結尾標記包圍，並捨棄前後標記。
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// 解析由 `sep` 分隔的 `p`，至少一次。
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

## 4. 文法規則 {#4-the-grammar}

`src/parser/grammar.vr`：

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// 表示式：term ((+|-) term)*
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

/// 項：factor ((*|/) factor)*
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

/// 因子：number | '(' expr ')'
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

/// 頂層函式：剖析完整輸入；失敗時回傳包含位置的錯誤。
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // 消耗尾隨空白字元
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

## 5. AST 求值器 {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`：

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

## 6. `src/main.vr` 中的 REPL {#6-repl-in-src-main-vr}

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

## 7. 測試 {#7-tests}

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
        // 剖析格式化後的浮點數；預期能還原為相同數值。
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // 在浮點數捨入誤差範圍內相等。
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. 執行程式 {#8-run-it}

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

## 設計說明 {#design-notes}

### 為何使用閉包而非 Trait？ {#why-closures-not-a-trait}

我們將 `Parser<T>` 定義為函式型別（`fn(&Text, Int) -> Maybe<(T, Int)>`）。這為我們帶來以下優勢：
- 零額外開銷 — 每個組合子只是一個閉包。
- 可複合性 — 回傳型別是純粹的函式，無須包裝在 `Heap<dyn Parser>` 中。
- 無須型別層級的繁複技巧 — 組合子可透過一般泛型函式直接複合。

### 為何不用精化型別追蹤 `pos`？ {#why-not-track-pos-with-refinements}

您確實可以將其精化為 `pos: Int { self <= input.len() }` — 求解器能證明索引始終維持在邊界內，讓 `input[pos]` 在無需執行期檢查的情況下變得安全。為了教學簡潔起見我們略過了這部分；但在生產級剖析器中這非常值得採用。

### 為何在遞迴變體中使用 `Heap<Expr>`？ {#why-heap-in-recursive-variants}

和型別是帶有標籤的聯合體（tagged union）；若某個變體直接包含另一個 `Expr`，其大小將會是無限大。`Heap<Expr>` 提供了打破遞迴的間接層 — 每個 AST 節點正好對應一次堆積配置。

### 錯誤訊息 {#error-messages}

真實的剖析器會累積錯誤上下文（預期符號集合、最遠錯誤位置、帶有插入符號指示的美化原始碼輸出）。這個入門版本已足夠應付 REPL；下一步則是建構類似 `combine` 風格的錯誤追蹤單子（monad）。

## 您學到了什麼 {#what-you-learned}

- **剖析器組合子**：一級函式 + 泛型 + 閉包。
- **遞迴 AST 結構**：和型別 + `Heap<T>` 間接層。
- **基於模式的直譯器**：針對 `Expr` 變體進行 `match`。
- **屬性測試**：往返（round-trip）不變式驗證。

## 下一步 {#next}

- **[經過驗證的資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** — 為此剖析器加上不變式標註（例如 `AST 大小 ≤ 輸入長度`）。
- 擴展文法以支援變數、`let` 與函式 — 您將會需要一個 `ParserCtx` 來貫穿傳遞狀態。這正是邁向真實編譯器的起點。

## 延伸閱讀 {#see-also}

- **[模式比對](/zh-tw/docs/language/patterns)** — 用於 `eval` 與錯誤處理的比對機制。
- **[base → Maybe](/zh-tw/docs/stdlib/base#maybe-optional-value)** — `?` 運算子在組合子剖析中大放異彩。
