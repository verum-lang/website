---
sidebar_position: 5
title: 从零编写解析器
description: "使用 &Text 切片与精化类型结果实现组合子风格解析。"
locale: "zh"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
slug: "/zh/docs/tutorials/parser"
---

# 从零编写解析器 {#write-a-parser-from-scratch}

**耗时：45 分钟。前置条件：[语言概览](/zh/docs/getting-started/tour)、[模式匹配](/zh/docs/language/patterns)。**

我们将为一个微型表达式语言编写解析器：

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

在此过程中，我们将完成以下内容：

- 将解析器表示为函数类型 `fn(&Text, Int) -> Maybe<(T, Int)>`，其中游标为 UTF-8 字节偏移量。
- 构建组合子（`map`、`alt`、`seq`、`many`、`opt`）。
- 导出清晰的 `parser` 模块层级。
- 在 `tests/` 下添加单元测试和属性测试，并编写一个小型 REPL。

## 1. 类型与模块根 {#1-the-types-and-module-root}

`src/parser/types.vr`：

```verum
/// 解析器从 UTF-8 字节偏移量 `pos` 开始消费输入，返回
/// `Maybe.Some((value, new_pos))` 或 `Maybe.None`（当前位置不匹配）。
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// 我们的 AST。
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// 解析错误携带字节位置与期望描述。
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` 重新导出 `parser` 模块的公开接口：

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. 原子组合子 {#2-atomic-combinators}

`Text.len()` 返回 UTF-8 字节长度，`Text.char_at(byte_pos)` 解码位于 UTF-8 字节边界处的标量值（在输入末尾或码位中间返回 `Maybe.None`），`Char.len_utf8()` 给出该字符的字节宽度，而 `Text.slice(start, end)` 按字节范围切片。始终以 UTF-8 字节为单位维护 `pos`，可使每个组合子在任意 Unicode 输入上均保持正确性。

`src/parser/atoms.vr`：

```verum
mount super.types.Parser;

/// 精确匹配单个字符。
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 匹配满足谓词的任意字符。
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// 匹配一段空白符（可以为空）。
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

/// 匹配特定关键字（非空精确匹配）。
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

### 数字解析器 {#number-parser}

将 `number` 添加到 `src/parser/atoms.vr`：

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // 可选符号位
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // 小数点前的数字
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // 可选小数点 + 更多数字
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

## 3. 高阶组合子 {#3-combinator-combinators}

`src/parser/combinators.vr`：

```verum
mount super.types.Parser;

/// 转换已解析的值。
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// 先尝试 `a`；若失败，则在同一位置尝试 `b`。
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// 顺序组合：先运行 `a`，再从其结束位置运行 `b`。
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// 顺序组合，仅保留左侧值。
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// 顺序组合，仅保留右侧值。
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// 匹配零次或多次。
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

/// 匹配一次或多次。
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// 可选匹配。
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// 使用包裹标记定界，并丢弃两侧包裹标记。
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// 解析由 `sep` 分隔的 `p`，至少匹配一次。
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

`src/parser/grammar.vr`：

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// 表达式：term ((+|-) term)*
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

/// 项：factor ((*|/) factor)*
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

/// 顶层入口：解析完整输入；失败时返回包含字节位置的错误。
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // 消费尾部空白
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
            Result.Ok(0) | Result.Err(_) => break,   // EOF 或 I/O 错误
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

对于无需区分 EOF 与空行的单行快速提示，`core.io.stdio.read_line()` 也提供了一个无参辅助函数，返回 `IoResult<Text>`。

## 7. 测试 {#7-tests}

`verum test` 会自动发现 `tests/` 目录下文件中的顶层 `@test` 和 `@property` 函数。将解析器测试放入 `tests/parser_test.vr`：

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // 左结合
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
    // 解析格式化后的有限浮点数；期望还原出相同数值。
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // 在浮点舍入误差范围内相等。
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. 运行 {#8-run-it}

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

## 设计说明 {#design-notes}

### 为什么使用闭包而非协议？ {#why-closures-not-a-protocol}

我们将 `Parser<T>` 定义为函数类型（`fn(&Text, Int) -> Maybe<(T, Int)>`）。
这为我们带来了以下优势：
- 零开销——每个组合子只是一个闭包。
- 易于组合——返回类型是普通函数，无需包装在 `Heap<dyn Parser>` 中。
- 无需复杂的类型体操——组合子通过常规泛型函数即可组合。

### 为什么不用精化类型追踪 `pos`？ {#why-not-track-pos-with-refinements}

你完全可以将位置精化为 `pos: Int { 0 <= self && self <= input.len() }`——求解器会证明索引始终保持在边界内，从而使 `input.slice(...)` 的边界检查可以在静态阶段消解。出于教学简明考虑，这里略去了这一步；但在生产级解析器中这是非常值得的做法。

### 为什么在递归变体中使用 `Heap<Expr>`？ {#why-heap-in-recursive-variants}

和类型本质上是带标签的联合体；如果某个变体直接包含另一个 `Expr`，其大小将会是无限的。`Heap<Expr>` 提供了打破递归的间接引用——每个 AST 节点恰好对应一次堆分配。

### 错误消息 {#error-messages}

真正的解析器会累积错误上下文（期望的 token 集合、最远错误位置、带有插入符标注的格式化源码）。当前这个入门版本已经足以支撑一个 REPL；下一步可以实现一个能够累积错误信息的组合子结果类型。

## 你学到了什么 {#what-you-learned}

- **解析器组合子**：一等函数 + 泛型 + 闭包。
- **UTF-8 安全的游标追踪**：`Text.char_at`、`Char.len_utf8` 与 `Text.slice`。
- **递归 AST 形态**：和类型 + `Heap<T>` 间接引用。
- **基于模式的解释器**：对 `Expr` 变体使用 `match`。
- **基于属性的测试**：`tests/` 目录下的往返（round-trip）不变量测试。

## 下一步 {#next}

- **[已验证数据结构教程](/zh/docs/tutorials/verified-data-structure)**——为该解析器标注不变量（例如 `AST 大小 ≤ 输入长度`）。
- 用变量、`let`、函数扩展文法——届时你需要一个 `ParserCtx` 来串联状态。这就是通往真正编译器的起点。

## 另请参阅 {#see-also}

- **[模式匹配](/zh/docs/language/patterns)**——`eval` 与错误处理中使用的模式匹配。
- **[base → Maybe](/zh/docs/stdlib/base#maybe-optional-value)**——`?` 运算符在组合子解析中大放异彩。
