---
sidebar_position: 12
title: Зіставлення зі зразком
description: "Побудуйте невеликий інтерпретатор мови виразів, щоб побачити всі форми зразків у дії."
locale: "uk"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "8e19dc3a242f136e"
slug: "/uk/docs/tutorials/pattern-matching"
---

# Посібник: зіставлення зі зразком {#tutorial-pattern-matching}

Система зразків у Verum — одна з її найвиразніших можливостей. Цей посібник проведе вас через **створення невеликого інтерпретатора у стилі Scheme** — лексера, парсера й обчислювача — щоб кожна форма зразка з’явилася в контексті, а не як ізольований приклад.

**Час: 30 хвилин.**

**Передумови:** [Hello, World](/uk/docs/getting-started/hello-world).

## Крок 0 — Мова, яку ми інтерпретуватимемо {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

Невелика мова S-виразів із цілими числами, рядками, символами, списками та лямбдами.

## Крок 1 — Тип токена (АБО-зразки, зразки варіантів) {#step-1-the-token-type-or-patterns-variant-patterns}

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

**Зразки варіантів** деструктурують типи-суми. `Token.IntTok(n)` зіставляється з варіантом `IntTok` і зв’язує його цілочисельне навантаження з `n`.

Коли `match` вибирає значення, що містить посилання, воно зберігає свій початковий час життя. Функція може повернути це значення, якщо кожна гілка повернення бере посилання з даних, які переживають виклик. Посилання на локальну змінну в будь-якій такій гілці не дає значенню вийти за межі функції.

## Крок 2 — Лексер (зразки діапазонів, обмежувачі) {#step-2-the-lexer-range-patterns-guards}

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

**АБО-зразки** (`' ' | '\t' | '\n' | '\r'`) збігаються з будь-яким із кількох літералів. **Зразки діапазонів** (`'0'..='9'`) збігаються з будь-яким символом у включному діапазоні. **Обмежувачі (guards)** (`c if !c.is_whitespace()`) перевіряють предикат на вже зв’язаній змінній. **Підстановочний знак** (`_`) збігається з усім іншим.

## Крок 3 — AST (рекурсивний варіант) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` є рекурсивним; `Heap<T>` розриває цикл під час обчислення розміру.

## Крок 4 — Парсер (зразки зрізів, вкладені зразки) {#step-4-the-parser-slice-patterns-nested-patterns}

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

**`match tokens.next()?`** — `?` прокидає `Maybe.None`.

## Крок 5 — Обчислювач (зразки записів, зв’язування `@`) {#step-5-the-evaluator-record-patterns-binding}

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

**Зразки зрізів**: `[op, rest @ ..]` зв’язує перший елемент з `op`, а решту — зі зрізом `rest`. **`rest @ ..`** — це форма зв’язування через `@`, яка дає ім’я анонімній решті `..` (Verum також підтримує скорочений запис `[op, ..rest]`).

**Зразки записів**: `Expr.Lambda { params, body }` деструктурує поля варіанта-запису.

## Крок 6 — Оператор `is` і зразки перевірки типу {#step-6-the-is-operator-and-type-test-patterns}

Оператор `is` у Verum дає компактний спосіб перевірити зразок без повного `match`:

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

Та зразки перевірки типу:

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

## Крок 7 — `if let` та `while let` {#step-7-if-let-and-while-let}

Для перевірки одного варіанта:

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

Зв’язування `ref` позичає вибране навантаження для використання в успішній гілці. Використовуйте `ref mut`, коли об’єкт дозволяє запис. Кожен обмежувач у ланцюжку бачить зв’язування з попередніх успішних обмежувачів. Якщо обмежувач не спрацьовує, виконання переходить в `else` із зовнішніми зв’язуваннями та всіма переміщеннями, уже виконаними під час обчислення обмежувачів.

## Крок 8 — `let else` для спростовних зв’язувань {#step-8-let-else-for-refutable-bindings}

Коли зразок **мусить** збігтися, інакше функція не може продовжити роботу:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` вимагає, щоб блок `else` **розходився** (`return`, `panic`, `continue`, `break`).

## Крок 9 — Активні зразки {#step-9-active-patterns}

Користувацькі зразки:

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

Повний опис активних зразків дивіться в [language/active-patterns](/uk/docs/language/active-patterns).

## Крок 10 — Вичерпність {#step-10-exhaustiveness}

Для цього типу-суми компілятор перевіряє, чи охоплює `match` кожен варіант. Приберіть одну гілку:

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

## Що ви побудували {#what-you-built}

Невеликий інтерпретатор, який задіює кожну форму зразка:

- **Зразки варіантів**: `Token.IntTok(n)`.
- **АБО-зразки**: `' ' | '\t' | '\n' | '\r'`.
- **Зразки діапазонів**: `'0'..='9'`.
- **Обмежувачі**: `c if !c.is_whitespace()`.
- **Підстановочний знак**: `_`.
- **Зразки зрізів**: `[op, rest @ ..]`.
- **Зразки записів**: `Expr.Lambda { params, body }`.
- **Зв’язування `@`**: `rest @ ..`.
- **Зразки перевірки типу**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Ланцюжки `if let`**: `if let A = x && let B = y && …`.
- **Активні зразки**: `Even()`, `Even_Positive()`.

## Куди рухатися далі {#where-to-go-next}

- **[language/patterns](/uk/docs/language/patterns)** — нормативна граматика зразків.
- **[language/active-patterns](/uk/docs/language/active-patterns)** — користувацькі зіставники зразків.
- **[language/destructuring](/uk/docs/language/destructuring)** — деструктуризація в `let`, присвоєннях і параметрах.
- **[tutorials/parser](/uk/docs/tutorials/parser)** — більший комбінаторний парсер як природний наступний крок.
