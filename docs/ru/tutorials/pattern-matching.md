---
sidebar_position: 12
title: Сопоставление с образцом
description: Создайте небольшой интерпретатор языка выражений, чтобы увидеть все формы паттернов в действии.
locale: "ru"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "49008b275a75c969"
slug: "/ru/docs/tutorials/pattern-matching"
---

# Руководство: сопоставление с образцом {#tutorial-pattern-matching}

Система паттернов в Verum — одна из самых выразительных возможностей языка. В этом
руководстве мы **построим небольшой Scheme-подобный интерпретатор**
— лексер, парсер и вычислитель — чтобы каждая форма паттерна появилась в
контексте, а не как разрозненный пример.

**Время: 30 минут.**

**Предварительные требования:** [Hello, World](/ru/docs/getting-started/hello-world).

## Шаг 0 — Язык, который мы будем интерпретировать {#step-0-the-language-we-ll-interpret}

```
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg", если x < 0, иначе "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; функция
```

Крошечный язык S-выражений с целыми числами, строками, символами, списками
и лямбдами.

## Шаг 1 — Тип токена (или-паттерны, паттерны вариантов) {#step-1-the-token-type-or-patterns-variant-patterns}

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

**Паттерны вариантов** деструктурируют суммы типов. `Token.IntTok(n)` сопоставляется
с вариантом `IntTok` и связывает его целочисленное содержимое с `n`.

Когда `match` выбирает значение, содержащее ссылку, ссылка сохраняет
своё исходное время жизни. Функция может вернуть это значение, если каждая возвращающая
ветвь берёт свои ссылки из данных, переживающих вызов. Ссылка на
локальную переменную в любой из таких ветвей не позволяет значению ускользнуть наружу.

## Шаг 2 — Лексер (диапазонные паттерны, охранные условия) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Или-паттерн — любой пробельный символ:
            ' ' | '\t' | '\n' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Охранное условие — начало числа:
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

            // Ветвь по умолчанию — символ:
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

**Или-паттерны** (`' ' | '\t' | '\n'`) сопоставляются с любым из нескольких литералов.
**Охранные условия (guards)** (`c if c.is_digit()`) проверяют предикат на уже
связанной переменной. **Подстановочный паттерн (wildcard)** (`_`) сопоставляется с чем угодно.

## Шаг 3 — AST (рекурсивный вариант) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // рекурсия через Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` рекурсивен; `Heap<T>` разрывает цикл для вычисления
размера типа.

## Шаг 4 — Парсер (срезовые и вложенные паттерны) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // неожиданный токен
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

**`match tokens.next()?`** — `?` пробрасывает `Maybe.None`.

## Шаг 5 — Вычислитель (паттерны записей, связывание `@`) {#step-5-the-evaluator-record-patterns-binding}

```verum
fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Срезовый паттерн — первый элемент определяет форму:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Специальная форма: (+ a b c ...)
            [op, rest @ ..] if op.as_symbol() == "+" => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum<Int>()
                    |> Value.Int
            }

            // Специальная форма: (if cond then else)
            [op, cond, t, f] if op.as_symbol() == "if" => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Специальная форма: (let ((x 1) (y 2)) body)
            [op, bindings, body] if op.as_symbol() == "let" => {
                eval_let(bindings, body, env)
            }

            // Вызов функции:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Паттерн записи — сопоставление полей Lambda:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Срезовые паттерны**: `[op, rest @ ..]` связывает первый элемент с `op`,
а остаток — как срез с именем `rest`. **`rest @ ..`** — это форма
`@`-связывания, дающая имя анонимному в противном случае остатку `..`.

**Паттерны записей**: `Expr.Lambda { params, body }` деструктурирует поля
варианта-записи.

## Шаг 6 — Оператор `is` и паттерны проверки типа {#step-6-the-is-operator-and-type-test-patterns}

Оператор `is` в Verum — это компактный способ проверить паттерн без
полного `match`:

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

И паттерны проверки типа:

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v сужается до &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Шаг 7 — `if let` и `while let` {#step-7-if-let-and-while-let}

Для проверок одного варианта:

```verum
// Деструктурировать при совпадении:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Цикл, пока есть совпадение:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Цепочка с && для проверок с несколькими связываниями:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Связывание `ref` заимствует выбранное содержимое для использования в успешной ветви. Используйте `ref mut`, когда объект сопоставления допускает запись. Каждое условие в цепочке видит связывания из предыдущих успешных условий. Если проверка не удаётся, выполнение переходит в `else` с внешними связываниями и всеми перемещениями, уже выполненными при вычислении условий.

## Шаг 8 — `let else` для опровержимых связываний {#step-8-let-else-for-refutable-bindings}

Когда паттерн **обязан** совпасть, иначе функция не может продолжить:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Ниже мы точно знаем, что элементов ровно 4, связанных с cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` требует, чтобы блок `else` **расходился** (через `return`, `panic`,
`continue`, `break`).

## Шаг 9 — Активные паттерны {#step-9-active-patterns}

Пользовательские паттерны:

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

Полное описание активных паттернов см. в разделе
[language/active-patterns](/ru/docs/language/active-patterns).

## Шаг 10 — Полнота сопоставления {#step-10-exhaustiveness}

Для этого суммарного типа компилятор проверяет, что `match` покрывает каждый вариант. Уберите одну ветвь:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // отсутствует Token.SymTok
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

## Что вы построили {#what-you-built}

Небольшой интерпретатор, задействующий каждую форму паттерна:

- **Паттерны вариантов**: `Token.IntTok(n)`.
- **Или-паттерны**: `' ' | '\t' | '\n'`.
- **Диапазонные паттерны**: сопоставление с диапазонами литералов.
- **Охранные условия (guards)**: `c if c.is_digit()`.
- **Подстановочные символы (wildcards)**: `_`.
- **Срезовые паттерны**: `[head, tail @ ..]`.
- **Паттерны записей**: `Expr.Lambda { params, body }`.
- **Связывание `@`**: `rest @ ..`.
- **Паттерны проверки типа**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Цепочки `if let`**: `if let A = x && let B = y && …`.
- **Активные паттерны**: `Even()`, `Even_Positive()`.

## Что изучить дальше {#where-to-go-next}

- **[language/patterns](/ru/docs/language/patterns)** — нормативная
  грамматика паттернов.
- **[language/active-patterns](/ru/docs/language/active-patterns)** —
  пользовательские сопоставители паттернов.
- **[language/destructuring](/ru/docs/language/destructuring)** —
  деструктуризация в `let`, присваиваниях, параметрах.
- **[tutorials/parser](/ru/docs/tutorials/parser)** — более крупный комбинаторный
  парсер (естественный следующий шаг).
