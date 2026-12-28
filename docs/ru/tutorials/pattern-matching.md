---
sidebar_position: 12
title: Сопоставление с образцом
description: "Постройте небольшой интерпретатор языка выражений, чтобы увидеть все формы шаблонов в действии."
locale: "ru"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/ru/docs/tutorials/pattern-matching"
---

# Руководство: сопоставление с образцом {#tutorial-pattern-matching}

Система шаблонов Verum — одна из его самых выразительных возможностей. В этом руководстве мы **напишем небольшой интерпретатор в стиле Scheme** — лексер, парсер и вычислитель — чтобы каждая форма шаблона встретилась в реальном контексте, а не в отрыве от задачи.

**Время: 30 минут.**

**Предварительные требования:** [Hello, World](/ru/docs/getting-started/hello-world).

## Настройка проекта {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Собирайте лексер, парсер и вычислитель шаг за шагом в `src/main.vr`, проверяя работу по мере написания командой `verum run --interp src/main.vr`.

## Шаг 0 — Язык, который мы будем интерпретировать {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

Небольшой язык S-выражений с целыми числами, строками, символами, списками и лямбдами.

## Шаг 1 — Тип токена (ИЛИ-шаблоны, шаблоны вариантов) {#step-1-the-token-type-or-patterns-variant-patterns}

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

**Шаблоны вариантов** деструктурируют типы-суммы. `Token.IntTok(n)` сопоставляется с вариантом `IntTok` и связывает его целочисленную нагрузку с `n`.

Когда `match` выбирает значение, содержащее ссылку, ссылка сохраняет своё исходное время жизни. Функция может вернуть это значение, если каждая возвращающая ветвь берёт ссылки из данных, переживающих вызов. Ссылка на локальную переменную в любой такой ветви не позволяет значению покинуть функцию.

## Шаг 2 — Лексер (шаблоны диапазонов, охранные условия) {#step-2-the-lexer-range-patterns-guards}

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

**ИЛИ-шаблоны** (`' ' | '\t' | '\n' | '\r'`) совпадают с любым из нескольких литералов. **Шаблоны диапазонов** (`'0'..='9'`) совпадают с любым символом во включительном диапазоне. **Охранные условия (guards)** (`c if !c.is_whitespace()`) проверяют предикат на уже связанной переменной. **Подстановочный знак** (`_`) совпадает со всем остальным.

## Шаг 3 — AST (рекурсивный вариант) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` рекурсивен; `Heap<T>` разрывает цикл при вычислении размера.

## Шаг 4 — Парсер (шаблоны срезов, вложенные шаблоны) {#step-4-the-parser-slice-patterns-nested-patterns}

Сначала — курсор по списку токенов:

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

**`match tokens.next()?`** — оператор `?` пробрасывает `Maybe.None`.

## Шаг 5 — Вычислитель (шаблоны записей, связывание `@`) {#step-5-the-evaluator-record-patterns-binding}

Определим представление значений во время выполнения и лексическое окружение:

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

Теперь реализуем вычислитель и его вспомогательные функции для особых форм:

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

**Шаблоны срезов**: `[op, rest @ ..]` связывает первый элемент с `op`, а остаток — со срезом `rest`. **`rest @ ..`** — форма связывания с `@`, дающая имя анонимному остатку `..` (Verum также принимает сокращённую запись `[op, ..rest]`).

**Шаблоны записей**: `Expr.Lambda { params, body }` деструктурирует поля варианта-записи.

## Шаг 6 — Оператор `is` и шаблоны проверки типа {#step-6-the-is-operator-and-type-test-patterns}

Оператор `is` в Verum позволяет кратко проверить шаблон без полного `match`:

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

Используйте `is` для булевых проверок по шаблону (связывания, введённые внутри
шаблона `is`, не распространяются через `&&` за пределами условий `if`/`while` —
используйте `if let` или `match`, когда вам нужно деструктурированное значение).

А также шаблоны проверки типа сужают значение по его типу времени компиляции:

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

## Шаг 7 — `if let` и `while let` {#step-7-if-let-and-while-let}

Для проверки одного варианта:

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

Связывание `ref` заимствует выбранную полезную нагрузку для использования в успешной ветви. Используйте `ref mut`, когда объект допускает запись. Каждое условие в цепочке видит связывания из предыдущих успешных условий. Если условие не срабатывает, выполнение переходит в `else` с внешними связываниями и любыми перемещениями, уже выполненными при вычислении условий.

## Шаг 8 — `let else` для опровержимых связываний {#step-8-let-else-for-refutable-bindings}

Когда шаблон **обязан** совпасть, иначе функция не может продолжать работу:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` требует, чтобы блок `else` **расходился** (`return`, `panic`, `continue`, `break`).

## Шаг 9 — Активные шаблоны {#step-9-active-patterns}

Пользовательские шаблоны:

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

Полное описание активных шаблонов см. в [language/active-patterns](/ru/docs/language/active-patterns).

## Шаг 10 — Исчерпываемость {#step-10-exhaustiveness}

Для этого типа-суммы компилятор проверяет, что `match` покрывает все варианты. Удалите одну ветвь:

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

## Что вы построили {#what-you-built}

Небольшой интерпретатор, задействующий каждую форму шаблонов:

- **Шаблоны вариантов**: `Token.IntTok(n)`.
- **ИЛИ-шаблоны**: `' ' | '\t' | '\n' | '\r'`.
- **Шаблоны диапазонов**: `'0'..='9'`.
- **Охранные условия**: `c if !c.is_whitespace()`.
- **Подстановочный знак**: `_`.
- **Шаблоны срезов**: `[op, rest @ ..]`.
- **Шаблоны записей**: `Expr.Lambda { params, body }`.
- **Связывание `@`**: `rest @ ..`.
- **Шаблоны проверки типа**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Цепочки `if let`**: `if let A = x && let B = y && …`.
- **Активные шаблоны**: `Even()`, `Even_Positive()`.

## Куда двигаться дальше {#where-to-go-next}

- **[language/patterns](/ru/docs/language/patterns)** — нормативная грамматика шаблонов.
- **[language/active-patterns](/ru/docs/language/active-patterns)** — пользовательские сопоставители шаблонов.
- **[language/destructuring](/ru/docs/language/destructuring)** — деструктуризация в `let`, присваиваниях и параметрах.
- **[tutorials/parser](/ru/docs/tutorials/parser)** — более крупный комбинаторный парсер как следующий шаг.
