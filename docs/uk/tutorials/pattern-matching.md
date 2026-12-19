---
sidebar_position: 12
title: Зіставлення зі зразком
description: Створіть мініатюрний інтерпретатор мови виразів, щоб побачити кожну форму зразка в дії.
locale: "uk"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "49008b275a75c969"
slug: "/uk/docs/tutorials/pattern-matching"
---

# Посібник: Зіставлення зі зразком {#tutorial-pattern-matching}

Система зразків у Verum — одна з найвиразніших можливостей мови. У цьому посібнику ми крок за кроком **створимо мініатюрний інтерпретатор у стилі Scheme** — лексер, парсер та обчислювач — щоб кожна форма зразка поставала в контексті, а не як ізольований приклад.

**Час: 30 хвилин.**

**Передумови:** [Привіт, світе](/uk/docs/getting-started/hello-world).

## Крок 0 — Мова, яку ми інтерпретуватимемо {#step-0-the-language-we-ll-interpret}

```
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" якщо x < 0, інакше "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; функція
```

Невеличка мова S-виразів із цілими числами, рядками, символами, списками та лямбдами.

## Крок 1 — Тип токена (або-зразки, зразки варіантів) {#step-1-the-token-type-or-patterns-variant-patterns}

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

**Зразки варіантів** деструктурують сумарні типи. `Token.IntTok(n)` зіставляється з варіантом `IntTok` і зв'язує його цілочисельне навантаження зі змінною `n`.

Коли `match` вибирає значення, що містить посилання, посилання зберігає свій початковий час життя. Функція може повернути це значення, коли кожна гілка, що повертає результат, бере свої посилання з даних, які живуть довше за виклик. Посилання на локальну змінну в будь-якій такій гілці не дає значенню «втекти» назовні.

## Крок 2 — Лексер (діапазонні зразки, обмежувачі) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Або-зразок — будь-який пробільний символ:
            ' ' | '\t' | '\n' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Обмежувач — початок числа:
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

            // Випадок за замовчуванням — символ:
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

**Або-зразки** (`' ' | '\t' | '\n'`) зіставляються з будь-яким із кількох літералів.
**Обмежувачі** (`c if c.is_digit()`) перевіряють предикат на вже зв'язаній змінній. **Символ-заповнювач** (`_`) зіставляється з будь-чим.

## Крок 3 — AST (рекурсивний варіант) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // рекурсія через Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` є рекурсивним; `Heap<T>` розриває цикл для обчислення розміру.

## Крок 4 — Парсер (зразки зрізів, вкладені зразки) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // неочікувано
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

**`match tokens.next()?`** — `?` поширює `Maybe.None`.

## Крок 5 — Обчислювач (зразки записів, зв'язування `@`) {#step-5-the-evaluator-record-patterns-binding}

```verum
fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Зразок зрізу — перший елемент визначає форму:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Особлива форма: (+ a b c ...)
            [op, rest @ ..] if op.as_symbol() == "+" => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum<Int>()
                    |> Value.Int
            }

            // Особлива форма: (if cond then else)
            [op, cond, t, f] if op.as_symbol() == "if" => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Особлива форма: (let ((x 1) (y 2)) body)
            [op, bindings, body] if op.as_symbol() == "let" => {
                eval_let(bindings, body, env)
            }

            // Виклик функції:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Зразок запису — зіставлення з полями Lambda:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Зразки зрізів**: `[op, rest @ ..]` зв'язує перший елемент з `op`, а решту — як зріз під назвою `rest`. **`rest @ ..`** — це форма зв'язування `@`, яка дає ім'я інакше анонімному залишку `..`.

**Зразки записів**: `Expr.Lambda { params, body }` деструктурує поля варіанта-запису.

## Крок 6 — Оператор `is` та зразки перевірки типу {#step-6-the-is-operator-and-type-test-patterns}

Оператор `is` у Verum — це компактний спосіб перевірити зразок без повного `match`:

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

А також зразки перевірки типу:

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v звужено до &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Крок 7 — `if let` та `while let` {#step-7-if-let-and-while-let}

Для перевірки одного варіанта:

```verum
// Деструктурувати у разі збігу:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Цикл, доки є збіг:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Ланцюжок з && для перевірки кількох зв'язувань:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Зв'язування `ref` запозичує вибране навантаження для використання в успішній гілці. Використовуйте `ref mut`, коли суб'єкт допускає запис. Кожен обмежувач у ланцюжку бачить зв'язування з попередніх успішних обмежувачів. Якщо обмежувач не спрацьовує, виконання переходить у гілку `else` із зовнішніми зв'язуваннями та будь-якими переміщеннями, уже виконаними під час обчислення обмежувачів.

## Крок 8 — `let else` для спростовних зв'язувань {#step-8-let-else-for-refutable-bindings}

Коли зразок **повинен** збігтися, інакше функція не може продовжувати роботу:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Нижче ми точно знаємо, що маємо рівно 4 елементи, зв'язані як cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` вимагає, щоб блок `else` **розходився** (виконував `return`, `panic`, `continue` або `break`).

## Крок 9 — Активні зразки {#step-9-active-patterns}

Зразки, визначені користувачем:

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

Для цього сумарного типу компілятор перевіряє, чи `match` покриває кожен варіант. Приберемо одну гілку:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // пропущено Token.SymTok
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

## Що ви побудували {#what-you-built}

Невеличкий інтерпретатор, який задіює кожну форму зразка:

- **Зразки варіантів**: `Token.IntTok(n)`.
- **Або-зразки**: `' ' | '\t' | '\n'`.
- **Діапазонні зразки**: зіставлення з діапазонами літералів.
- **Обмежувачі**: `c if c.is_digit()`.
- **Символ-заповнювач**: `_`.
- **Зразки зрізів**: `[head, tail @ ..]`.
- **Зразки записів**: `Expr.Lambda { params, body }`.
- **Зв'язування `@`**: `rest @ ..`.
- **Зразки перевірки типу**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Ланцюжки `if let`**: `if let A = x && let B = y && …`.
- **Активні зразки**: `Even()`, `Even_Positive()`.

## Куди рухатися далі {#where-to-go-next}

- **[language/patterns](/uk/docs/language/patterns)** — нормативна граматика зразків.
- **[language/active-patterns](/uk/docs/language/active-patterns)** — визначені користувачем зіставлячі зразків.
- **[language/destructuring](/uk/docs/language/destructuring)** — деструктуризація в `let`, присвоєнні, параметрах.
- **[tutorials/parser](/uk/docs/tutorials/parser)** — більший комбінаторний парсер (природний наступний крок).
