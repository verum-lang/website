---
sidebar_position: 12
title: 模式匹配
description: "通过构建一个微型表达式语言解释器，在实战中掌握每一种模式形式。"
locale: "zh"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/zh/docs/tutorials/pattern-matching"
---

# 教程：模式匹配 {#tutorial-pattern-matching}

模式系统是 Verum 最具表现力的特性之一。本教程将带你**构建一个微型的类 Scheme 解释器** —— 包含词法分析器、语法分析器和求值器 —— 让你在真实上下文中而不是孤立示例里看到每一种模式形式。

**预计用时：30 分钟。**

**前置知识：**[Hello, World](/zh/docs/getting-started/hello-world)。

## 项目设置 {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

在 `src/main.vr` 中逐步构建词法分析器、语法分析器和求值器，并随时使用 `verum run --interp src/main.vr` 进行测试。

## 第 0 步 —— 我们要解释的语言 {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

一门包含整数、字符串、符号、列表与 lambda 的微型 S 表达式语言。

## 第 1 步 —— 词法记号类型（或模式、变体模式） {#step-1-the-token-type-or-patterns-variant-patterns}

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

**变体模式**用于解构和类型。`Token.IntTok(n)` 匹配 `IntTok` 变体，并将其整数载荷绑定到 `n`。

当 `match` 选出一个包含引用的值时，该引用保留其原始生命周期。只要每个返回分支的引用都来自存活期长于此次调用的数据，函数就可以返回该值；若任意返回分支包含指向局部变量的引用，则该值无法逃逸。

## 第 2 步 —— 词法分析器（范围模式、守卫） {#step-2-the-lexer-range-patterns-guards}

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

**或模式**（`' ' | '\t' | '\n' | '\r'`）匹配多个字面量中的任意一个。**范围模式**（`'0'..='9'`）匹配闭区间内的任意字符。**守卫**（`c if !c.is_whitespace()`）对已绑定的变量检验谓词。**通配符**（`_`）匹配其余所有情况。

## 第 3 步 —— 抽象语法树（递归变体） {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` 是递归定义；`Heap<T>` 打破了尺寸计算中的循环。

## 第 4 步 —— 语法分析器（切片模式、嵌套模式） {#step-4-the-parser-slice-patterns-nested-patterns}

首先，定义一个用于遍历词法记号列表的游标：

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

**`match tokens.next()?`** —— `?` 负责向上传播 `Maybe.None`。

## 第 5 步 —— 求值器（记录模式、`@` 绑定） {#step-5-the-evaluator-record-patterns-binding}

定义运行时值表示与词法环境：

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

现在实现求值器及其特殊形式辅助函数：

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

**切片模式**：`[op, rest @ ..]` 将第一个元素绑定为 `op`，将其余元素作为切片绑定为 `rest`。**`rest @ ..`** 是 `@` 绑定形式 —— 它为原本匿名的剩余部分 `..` 命名（Verum 也支持简写形式 `[op, ..rest]`）。

**记录模式**：`Expr.Lambda { params, body }` 解构记录变体的各个字段。

## 第 6 步 —— `is` 运算符与类型测试模式 {#step-6-the-is-operator-and-type-test-patterns}

Verum 的 `is` 运算符无需写出完整 `match` 即可紧凑地测试模式：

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

`is` 用于布尔模式检查（在 `if`/`while` 条件之外，`is` 模式内部引入的绑定不会跨越 `&&` 传播——当你需要使用解构后的载荷时，请使用 `if let` 或 `match`）。

以及按编译期类型收窄值的类型测试模式：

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

## 第 7 步 —— `if let` 与 `while let` {#step-7-if-let-and-while-let}

适用于单变体检测：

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

`ref` 绑定会借用选中的载荷供成功分支使用；当目标允许写入时请使用 `ref mut`。链式条件中的每个守卫都可以看到前面成功守卫建立的绑定。若某个守卫失败，执行会带着外层绑定以及求值守卫期间已经发生的移动进入 `else` 分支。

## 第 8 步 —— 用于可反驳绑定的 `let else` {#step-8-let-else-for-refutable-bindings}

当模式**必须**匹配，否则函数无法继续执行时：

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` 要求 `else` 代码块**发散**（`return`、`panic`、`continue`、`break`）。

## 第 9 步 —— 活动模式 {#step-9-active-patterns}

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

关于活动模式的完整介绍，请参阅 [language/active-patterns](/zh/docs/language/active-patterns)。

## 第 10 步 —— 穷尽性检查 {#step-10-exhaustiveness}

对于该和类型，编译器会检查 `match` 是否覆盖了全部变体。删去一个分支试试：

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

## 你的成果 {#what-you-built}

你已经构建了一个涵盖全部模式形式的微型解释器：

- **变体模式**：`Token.IntTok(n)`。
- **或模式**：`' ' | '\t' | '\n' | '\r'`。
- **范围模式**：`'0'..='9'`。
- **守卫**：`c if !c.is_whitespace()`。
- **通配符**：`_`。
- **切片模式**：`[op, rest @ ..]`。
- **记录模式**：`Expr.Lambda { params, body }`。
- **`@` 绑定**：`rest @ ..`。
- **类型测试模式**：`v is Int`。
- **`if let` / `while let` / `let else`**。
- **If-let 链**：`if let A = x && let B = y && …`。
- **活动模式**：`Even()`、`Even_Positive()`。

## 后续阅读 {#where-to-go-next}

- **[language/patterns](/zh/docs/language/patterns)** —— 规范的模式文法。
- **[language/active-patterns](/zh/docs/language/active-patterns)** —— 用户自定义模式匹配器。
- **[language/destructuring](/zh/docs/language/destructuring)** —— `let`、赋值与参数中的解构。
- **[tutorials/parser](/zh/docs/tutorials/parser)** —— 更大规模的组合子解析器（自然的下一步）。
