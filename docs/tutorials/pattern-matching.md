---
sidebar_position: 12
title: Pattern Matching
description: Build a tiny expression-language interpreter to see every pattern form in action.
---

# Tutorial: Pattern Matching

Verum's pattern system is one of its most expressive features. This
tutorial walks through **building a tiny Scheme-like interpreter**
— a lexer, parser, and evaluator — so every pattern form appears in
context, not as a standalone example.

**Time: 30 minutes.**

**Prerequisites:** [Hello, World](/docs/getting-started/hello-world).

## Step 0 — The language we'll interpret

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

A tiny s-expression language with integers, strings, symbols, lists,
and lambdas.

## Step 1 — The token type (or-patterns, variant patterns)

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

**Variant patterns** destructure sum types. `Token.IntTok(n)` matches
the `IntTok` variant and binds its integer payload to `n`.

When a `match` selects a value containing a reference, the reference keeps
its original lifetime. A function can return that value when every returning
arm takes its references from data that outlives the call. A reference to a
local variable in any such arm prevents the value from escaping.

## Step 2 — The lexer (range patterns, guards)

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

**Or-patterns** (`' ' | '\t' | '\n' | '\r'`) match any of several literals.
**Range patterns** (`'0'..='9'`) match any character in an inclusive range.
**Guards** (`c if !c.is_whitespace()`) test a predicate on the already-bound
variable. **Wildcards** (`_`) match anything left over.

## Step 3 — The AST (recursive variant)

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` is recursive; `Heap<T>` breaks the cycle for the
size calculation.

## Step 4 — The parser (slice patterns, nested patterns)

```verum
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
        if *t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?` propagates `Maybe.None`.

## Step 5 — The evaluator (record patterns, `@` binding)

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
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
                    .map(|e| eval(&*e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Special form: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Special form: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(bindings, body, env)
            }

            // Function call:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Record pattern — match on Lambda fields:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Slice patterns**: `[op, rest @ ..]` binds the first element to `op`
and the rest as a slice named `rest`. **`rest @ ..`** is the `@`-binding
form — it gives the otherwise-anonymous `..` rest a name (Verum also
accepts the shorthand `[op, ..rest]`).

**Record patterns**: `Expr.Lambda { params, body }` destructures the
record variant's fields.

## Step 6 — The `is` operator and type-test patterns

Verum's `is` operator is a compact way to test a pattern without a
full `match`:

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

And type-test patterns:

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v narrowed to &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Step 7 — `if let` and `while let`

For single-variant tests:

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

A `ref` binding borrows the selected payload for use in the successful branch. Use `ref mut` when the subject permits writes. Each guard in a chain sees the bindings from the preceding successful guards. If a guard fails, execution enters `else` with the outer bindings and any moves already performed while evaluating the guards.

## Step 8 — `let else` for refutable bindings

When a pattern **must** match or the function cannot proceed:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` requires the `else` block to **diverge** (return, panic,
continue, break).

## Step 9 — Active patterns

User-defined patterns:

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

See [language/active-patterns](/docs/language/active-patterns) for
the full active-pattern story.

## Step 10 — Exhaustiveness

For this sum type, the compiler checks that the match covers every variant. Remove an arm:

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

## What you built

A tiny interpreter that exercises every pattern form:

- **Variant patterns**: `Token.IntTok(n)`.
- **Or-patterns**: `' ' | '\t' | '\n' | '\r'`.
- **Range patterns**: `'0'..='9'`.
- **Guards**: `c if !c.is_whitespace()`.
- **Wildcards**: `_`.
- **Slice patterns**: `[op, rest @ ..]`.
- **Record patterns**: `Expr.Lambda { params, body }`.
- **`@` binding**: `rest @ ..`.
- **Type-test patterns**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **If-let chains**: `if let A = x && let B = y && …`.
- **Active patterns**: `Even()`, `Even_Positive()`.

## Where to go next

- **[language/patterns](/docs/language/patterns)** — the normative
  pattern grammar.
- **[language/active-patterns](/docs/language/active-patterns)** —
  user-defined pattern matchers.
- **[language/destructuring](/docs/language/destructuring)** —
  destructuring in `let`, assignment, parameters.
- **[tutorials/parser](/docs/tutorials/parser)** — bigger combinator
  parser (the natural next step).
