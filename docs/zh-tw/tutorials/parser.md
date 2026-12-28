---
sidebar_position: 5
title: 從頭撰寫剖析器
description: "使用 &Text 切片與精化型別結果進行組合子風格剖析。"
locale: "zh-tw"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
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

- 將剖析器表示為函式型別 `fn(&Text, Int) -> Maybe<(T, Int)>`，其中游標為 UTF-8 位元組偏移量。
- 建構組合子（`map`、`alt`、`seq`、`many`、`opt`）。
- 匯出簡潔的 `parser` 模組階層結構。
- 在 `tests/` 下加入單元測試與性質測試，並實作一個小型 REPL。

## 1. 型別與模組根目錄 {#1-the-types-and-module-root}

`src/parser/types.vr`：

```verum
/// 剖析器從 UTF-8 位元組偏移量 `pos` 開始消耗輸入，
/// 成功時回傳 `Maybe.Some((value, new_pos))`，不匹配時回傳 `Maybe.None`。
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// 我們的 AST。
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// 剖析錯誤會攜帶位元組位置與預期內容說明。
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` 會重新匯出 `parser` 模組的公開介面：

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. 原子組合子 {#2-atomic-combinators}

`Text.len()` 回傳以 UTF-8 位元組計算的長度，`Text.char_at(byte_pos)` 會在 UTF-8 位元組邊界解碼純量字元（於輸入結尾或碼位中間回傳 `Maybe.None`），`Char.len_utf8()` 回傳其位元組寬度，而 `Text.slice(start, end)` 則依位元組範圍進行切片。始終以 UTF-8 位元組維護 `pos`，能讓每個組合子在任意 Unicode 輸入上皆保持健全。

`src/parser/atoms.vr`：

```verum
mount super.types.Parser;

/// 精確匹配單一字元。
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 匹配任何滿足述詞的字元。
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 匹配一段空白字元（可為空）。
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

/// 匹配特定關鍵字（非空精確匹配）。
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

### 數字剖析器 {#number-parser}

將 `number` 加入 `src/parser/atoms.vr`：

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // 選用的正負號
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // 小數點前的數字
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // 選用的小數點與後續數字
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

## 3. 組合子運算子 {#3-combinator-combinators}

`src/parser/combinators.vr`：

```verum
mount super.types.Parser;

/// 轉換剖析出的值。
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// 嘗試 `a`；若失敗則在同一位置嘗試 `b`。
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// 循序執行：先執行 `a`，再從其結束位置執行 `b`。
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// 循序執行，僅保留左側的值。
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// 循序執行，僅保留右側的值。
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// 零次或多次。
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

/// 一次或多次。
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// 選擇性（零次或一次）。
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// 以開頭與結尾標記包圍，並捨棄前後標記。
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// 解析由 `sep` 分隔的 `p`，至少一次。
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

## 4. 文法規則 {#4-the-grammar}

`src/parser/grammar.vr`：

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// 表示式：term ((+|-) term)*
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

/// 項：factor ((*|/) factor)*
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

/// 因子：number | '(' expr ')'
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

/// 頂層函式：剖析完整輸入；失敗時回傳包含位元組位置的錯誤。
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // 消耗尾隨空白字元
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

## 5. AST 求值器 {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`：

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

## 6. `src/main.vr` 中的 REPL {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF 或 I/O 錯誤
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

若僅需讀取單行提示輸入而無須區分 EOF 與空行，`core.io.stdio.read_line()` 亦提供回傳 `IoResult<Text>` 的無參數輔助函式。

## 7. 測試 {#7-tests}

`verum test` 會探索 `tests/` 目錄下檔案中的頂層 `@test` 與 `@property` 函式。請將剖析器測試放在 `tests/parser_test.vr`：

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
    // 剖析格式化後的有限浮點數；預期能還原為相同數值。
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
```

## 8. 執行程式 {#8-run-it}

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

## 設計說明 {#design-notes}

### 為何使用閉包而非協定？ {#why-closures-not-a-protocol}

我們將 `Parser<T>` 定義為函式型別（`fn(&Text, Int) -> Maybe<(T, Int)>`）。這為我們帶來以下優勢：
- 零額外開銷 — 每個組合子只是一個閉包。
- 可複合性 — 回傳型別是純粹的函式，無須包裝在 `Heap<dyn Parser>` 中。
- 無須型別層級的繁複技巧 — 組合子可透過一般泛型函式直接複合。

### 為何不用精化型別追蹤 `pos`？ {#why-not-track-pos-with-refinements}

您確實可以精化 `pos: Int { 0 <= self && self <= input.len() }` — 求解器能證明索引始終維持在邊界內，讓 `input.slice(...)` 的邊界檢查得以在靜態時期完成消解。為了教學簡潔起見我們略過了這部分；但在生產級剖析器中這非常值得採用。

### 為何在遞迴變體中使用 `Heap<Expr>`？ {#why-heap-in-recursive-variants}

和型別是帶有標籤的聯合體（tagged union）；若某個變體直接包含另一個 `Expr`，其大小將會是無限大。`Heap<Expr>` 提供了打破遞迴的間接層 — 每個 AST 節點正好對應一次堆積配置。

### 錯誤訊息 {#error-messages}

真實的剖析器會累積錯誤上下文（預期符號集合、最遠錯誤位置、帶有插入符號指示的美化原始碼輸出）。這個入門版本已足夠應付 REPL；下一步則是建構能累積錯誤的組合子結果型別。

## 您學到了什麼 {#what-you-learned}

- **剖析器組合子**：一級函式 + 泛型 + 閉包。
- **UTF-8 健全的游標追蹤**：`Text.char_at`、`Char.len_utf8` 與 `Text.slice`。
- **遞迴 AST 結構**：和型別 + `Heap<T>` 間接層。
- **基於模式的直譯器**：針對 `Expr` 變體進行 `match`。
- **性質測試**：在 `tests/` 下驗證往返（round-trip）不變量。

## 下一步 {#next}

- **[經過驗證的資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** — 為此剖析器加上不變式標註（例如 `AST 大小 ≤ 輸入長度`）。
- 擴展文法以支援變數、`let` 與函式 — 您將會需要一個 `ParserCtx` 來貫穿傳遞狀態。這正是邁向真實編譯器的起點。

## 延伸閱讀 {#see-also}

- **[模式比對](/zh-tw/docs/language/patterns)** — 用於 `eval` 與錯誤處理的比對機制。
- **[base → Maybe](/zh-tw/docs/stdlib/base#maybe-optional-value)** — `?` 運算子在組合子剖析中大放異彩。
