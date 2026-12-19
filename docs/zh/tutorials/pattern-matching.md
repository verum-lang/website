---
sidebar_position: 12
title: 模式匹配
description: "构建一个微型表达式语言解释器，全面体验各种模式形式。"
locale: "zh"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "49008b275a75c969"
slug: "/zh/docs/tutorials/pattern-matching"
---

# 教程：模式匹配 {#tutorial-pattern-matching}

Verum 的模式系统是其最具表现力的特性之一。本教程将带你**构建一个微型的类 Scheme 解释器**——包含词法分析器、解析器和求值器——让每一种模式形式都在真实上下文中出场，而不是以孤立示例的形式出现。

**耗时：30 分钟。**

**前置条件：**[Hello, World](/zh/docs/getting-started/hello-world)。

## 第 0 步 — 我们将要解释的语言 {#step-0-the-language-we-ll-interpret}

```
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; x < 0 时为 "neg"，否则为 "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; 一个函数
```

一个支持整数、字符串、符号、列表与 lambda 的微型 S-表达式语言。

## 第 1 步 — Token 类型（或模式、变体模式） {#step-1-the-token-type-or-patterns-variant-patterns}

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

**变体模式**用于解构和类型。`Token.IntTok(n)` 匹配 `IntTok` 变体，并将其携带的整数载荷绑定到 `n`。

当 `match` 选出一个包含引用的值时，该引用会保留其原有的生命周期。只要每个返回分支都从生命周期长于本次调用的数据中获取引用，函数就可以返回该值；而如果任意返回分支引用了局部变量，就会阻止该值逃逸出函数。

## 第 2 步 — 词法分析器（范围模式、守卫） {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // 或模式——任意空白字符：
            ' ' | '\t' | '\n' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // 守卫——以数字开头：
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

            // 默认分支——符号：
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

**或模式**（`' ' | '\t' | '\n'`）可匹配多个字面量中的任意一个。**守卫**（`c if c.is_digit()`）对已绑定的变量检验谓词。**通配符**（`_`）匹配任意值。

## 第 3 步 — AST（递归变体） {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // 通过 Heap 实现递归
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` 是递归结构；`Heap<T>` 打破了尺寸计算中的循环依赖。

## 第 4 步 — 解析器（切片模式、嵌套模式） {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // 意外的右括号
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

**`match tokens.next()?`**——`?` 会向上传播 `Maybe.None`。

## 第 5 步 — 求值器（记录模式、`@` 绑定） {#step-5-the-evaluator-record-patterns-binding}

```verum
fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // 切片模式——由第一个元素决定形式：
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // 特殊形式：(+ a b c ...)
            [op, rest @ ..] if op.as_symbol() == "+" => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum<Int>()
                    |> Value.Int
            }

            // 特殊形式：(if cond then else)
            [op, cond, t, f] if op.as_symbol() == "if" => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // 特殊形式：(let ((x 1) (y 2)) body)
            [op, bindings, body] if op.as_symbol() == "let" => {
                eval_let(bindings, body, env)
            }

            // 函数调用：
            [func, args @ ..] => eval_call(func, args, env),
        }

        // 记录模式——匹配 Lambda 的字段：
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**切片模式**：`[op, rest @ ..]` 将第一个元素绑定到 `op`，并将剩余元素作为名为 `rest` 的切片进行绑定。**`rest @ ..`** 就是 `@` 绑定形式——它为原本匿名的 `..` 剩余部分赋予一个名字。

**记录模式**：`Expr.Lambda { params, body }` 解构记录变体的各个字段。

## 第 6 步 — `is` 运算符与类型测试模式 {#step-6-the-is-operator-and-type-test-patterns}

Verum 的 `is` 运算符无需写出完整的 `match`，即可紧凑地测试一个模式：

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

以及类型测试模式：

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v 被收窄为 &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## 第 7 步 — `if let` 与 `while let` {#step-7-if-let-and-while-let}

用于单个变体的测试：

```verum
// 若匹配则解构：
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// 匹配时持续循环：
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// 使用 && 串联多绑定检查：
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

`ref` 绑定会借用所选中的载荷，供成功分支内部使用；当被匹配对象允许写入时可使用 `ref mut`。链中的每一个守卫都可以访问前面已成功守卫所建立的绑定。如果某个守卫失败，执行流程将带着外层绑定以及在求值守卫过程中已发生的移动，进入 `else` 分支。

## 第 8 步 — 用于可反驳绑定的 `let else` {#step-8-let-else-for-refutable-bindings}

当模式**必须**匹配、否则函数无法继续执行时：

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // 在此之后，我们确定 items 恰好有 4 个元素，分别绑定为 cond/t/f。
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` 要求 `else` 代码块必须**发散**（`return`、`panic`、`continue`、`break`）。

## 第 9 步 — 主动模式 {#step-9-active-patterns}

用户自定义模式：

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

完整的主动模式说明请参阅 [language/active-patterns](/zh/docs/language/active-patterns)。

## 第 10 步 — 穷尽性检查 {#step-10-exhaustiveness}

对于这个和类型，编译器会检查 `match` 是否覆盖了所有变体。删去一个分支试试：

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // 缺少 Token.SymTok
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

## 你构建了什么 {#what-you-built}

一个用到了每一种模式形式的微型解释器：

- **变体模式**：`Token.IntTok(n)`。
- **或模式**：`' ' | '\t' | '\n'`。
- **范围模式**：字面量范围匹配。
- **守卫**：`c if c.is_digit()`。
- **通配符**：`_`。
- **切片模式**：`[head, tail @ ..]`。
- **记录模式**：`Expr.Lambda { params, body }`。
- **`@` 绑定**：`rest @ ..`。
- **类型测试模式**：`v is Int`。
- **`if let` / `while let` / `let else`**。
- **`if let` 链**：`if let A = x && let B = y && …`。
- **主动模式**：`Even()`、`Even_Positive()`。

## 下一步阅读 {#where-to-go-next}

- **[language/patterns](/zh/docs/language/patterns)**——规范的模式文法。
- **[language/active-patterns](/zh/docs/language/active-patterns)**——用户自定义模式匹配器。
- **[language/destructuring](/zh/docs/language/destructuring)**——`let`、赋值与参数中的解构。
- **[tutorials/parser](/zh/docs/tutorials/parser)**——更大型的组合子解析器（最自然的下一步）。
