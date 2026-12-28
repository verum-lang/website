---
sidebar_position: 12
title: Зіставлення зі зразком
description: "Побудуйте невеликий інтерпретатор мови виразів, щоб побачити всі форми зразків у дії."
locale: "uk"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/uk/docs/tutorials/pattern-matching"
---

# Посібник: зіставлення зі зразком {#tutorial-pattern-matching}

Система зразків у Verum — одна з її найвиразніших можливостей. Цей посібник проведе вас через **створення невеликого інтерпретатора у стилі Scheme** — лексера, парсера й обчислювача — щоб кожна форма зразка з’явилася в контексті, а не як ізольований приклад.

**Час: 30 хвилин.**

**Передумови:** [Hello, World](/uk/docs/getting-started/hello-world).

## Налаштування проєкту {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Покроково реалізуйте лексер, парсер та обчислювач у `src/main.vr` і перевіряйте роботу в процесі за допомогою `verum run --interp src/main.vr`.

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
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` є рекурсивним; `Heap<T>` розриває цикл під час обчислення розміру.

## Крок 4 — Парсер (зразки зрізів, вкладені зразки) {#step-4-the-parser-slice-patterns-nested-patterns}

Спочатку курсор по списку токенів:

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

**`match tokens.next()?`** — `?` прокидає `Maybe.None`.

## Крок 5 — Обчислювач (зразки записів, зв’язування `@`) {#step-5-the-evaluator-record-patterns-binding}

Визначимо подання значень часу виконання та лексичне оточення:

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

Тепер реалізуємо обчислювач і допоміжні функції для особливих форм:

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

**Зразки зрізів**: `[op, rest @ ..]` зв’язує перший елемент з `op`, а решту — зі зрізом `rest`. **`rest @ ..`** — це форма зв’язування через `@`, яка дає ім’я анонімній решті `..` (Verum також підтримує скорочений запис `[op, ..rest]`).

**Зразки записів**: `Expr.Lambda { params, body }` деструктурує поля варіанта-запису.

## Крок 6 — Оператор `is` і зразки перевірки типу {#step-6-the-is-operator-and-type-test-patterns}

Оператор `is` у Verum дає компактний спосіб перевірити зразок без повного `match`:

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

Використовуйте `is` для булевих перевірок зразків (зв’язування, введені всередині
зразка `is`, не поширюються через `&&` поза умовами `if`/`while` —
використовуйте `if let` або `match`, коли потрібне деструктуроване навантаження).

А зразки перевірки типу звужують значення за його типом часу компіляції:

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
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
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
