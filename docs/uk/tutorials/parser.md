---
sidebar_position: 5
title: Напишіть парсер з нуля
description: "Комбінаторний розбір зі зрізами `&Text` та результатами з типами-уточненнями."
locale: "uk"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/uk/docs/tutorials/parser"
---

# Напишіть парсер з нуля {#write-a-parser-from-scratch}

**Час: 45 хвилин. Передумови: [Огляд мови](/uk/docs/getting-started/tour),
[Зразки](/uk/docs/language/patterns).**

Ми побудуємо парсер для невеликої мови виразів:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Попутно ми:

- Подамо парсер як функційний тип `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Створимо комбінатори (`map`, `alt`, `seq`, `many`, `opt`).
- Розглянемо використання типів-уточнень для курсора, щоб умова «позиція в межах входу» завжди була коректною.
- Додамо вичерпні тести та невеликий REPL.

## 1. Типи {#1-the-types}

`src/parser/types.vr`:

```verum
/// Парсер споживає зріз, починаючи з `pos`, і повертає або
/// `Some((value, new_pos))`, або `None` (збігу в цій позиції немає).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Наше AST.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Помилки розбору містять позицію та повідомлення.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Атомарні комбінатори {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Зіставити один конкретний символ.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Зіставити будь-який символ, що задовольняє предикат.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Зіставити послідовність пробільних символів (можливо, порожню).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Зіставити конкретне ключове слово (непорожній точний збіг).
fn keyword(k: &Text) -> Parser<Text> {
    let k = k.to_string();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && &input[pos..end] == &k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### Парсер чисел {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Необов'язковий знак
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Цифри перед десятковою крапкою
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Необов'язкова десяткова крапка + подальші цифри
        if p < input.len() && input.chars().nth(p).unwrap() == '.' {
            p += 1;
            while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
                p += 1;
            }
        }

        let text = &input[start..p];
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. Комбінатори комбінаторів {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Перетворити розібране значення.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Спробувати `a`; якщо не вдалося, спробувати `b` у тій самій позиції.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Послідовність: запустити `a`, потім `b` з позиції завершення `a`.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Послідовність зі збереженням лише лівого значення.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Послідовність зі збереженням лише правого значення.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Нуль або більше повторень.
fn many<T>(p: Parser<T>) -> Parser<List<T>> {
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

/// Одне або більше повторень.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Необов'язковий елемент.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Оточити токенами, відкинувши обгортку.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Розібрати `p`, розділений `sep`, щонайменше один раз.
fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}
```

## 4. Граматика {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Вираз: term ((+|-) term)*
fn expr() -> Parser<Expr> {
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

/// Терм: factor ((*|/) factor)*
fn term() -> Parser<Expr> {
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

/// Множник: number | '(' expr ')'
fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if p1 < input.len() && input.chars().nth(p1).unwrap() == '(' {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// Верхній рівень: розібрати весь вхід; у разі збою повернути помилку з позицією.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Спожити завершальні пробільні символи
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input".to_string() })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression".to_string() }),
    }
}
```

## 5. Обчислювач для AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

```verum
mount .super.types.Expr;

fn eval(e: &Expr) -> Float {
    match e {
        Expr.Num(n) => *n,
        Expr.Add { left, right } => eval(left) + eval(right),
        Expr.Sub { left, right } => eval(left) - eval(right),
        Expr.Mul { left, right } => eval(left) * eval(right),
        Expr.Div { left, right } => eval(left) / eval(right),
    }
}
```

## 6. REPL у `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount .self.parser.*;

fn main() {
    let stdin = stdin();
    loop {
        print(&"> ");
        let line = stdin.read_line().unwrap_or("".to_string());
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed.to_string()) {
            Result.Ok(e)  => print(&f"{eval(&e)}"),
            Result.Err(err) => eprint(&f"error at pos {err.pos}: expected {err.expected}"),
        }
    }
}
```

## 7. Тести {#7-tests}

```verum
@cfg(test)
module tests {
    mount .super.parser.*;

    fn p(s: &'static str) -> Float { eval(&parse(&s.to_string()).unwrap()) }

    @test fn numbers() {
        assert_eq(p("42"), 42.0);
        assert_eq(p("3.14"), 3.14);
        assert_eq(p("-7"), -7.0);
    }

    @test fn precedence() {
        assert_eq(p("2 + 3 * 4"), 14.0);
        assert_eq(p("(2 + 3) * 4"), 20.0);
        assert_eq(p("10 - 2 - 3"), 5.0);       // лівоасоціативність
    }

    @test fn whitespace_tolerance() {
        assert_eq(p("  1  +  2  *  3  "), 7.0);
    }

    @test fn parens() {
        assert_eq(p("(((42)))"), 42.0);
    }

    @test fn rejects_unbalanced() {
        assert(parse(&"(1 + 2".to_string()).is_err());
        assert(parse(&"1 + 2)".to_string()).is_err());
    }

    @property
    fn round_trip(n: Float) {
        // Розібрати відформатоване число; очікуємо отримати його назад.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // Рівні з точністю до округлення з рухомою комою.
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. Запуск {#8-run-it}

```bash
$ verum test
   test tests.numbers                 ... ok
   test tests.precedence               ... ok
   test tests.whitespace_tolerance     ... ok
   test tests.parens                   ... ok
   test tests.rejects_unbalanced       ... ok
   test tests.round_trip               ... ok (100 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## Проєктні нотатки {#design-notes}

### Чому замикання, а не трейт? {#why-closures-not-a-trait}

Ми визначили `Parser<T>` як функційний тип (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Це дає нам:
- Нульові накладні витрати — кожен комбінатор є просто замиканням.
- Композиційність — типи повернення є звичайними функціями, нічого не потрібно обгортати в `Heap<dyn Parser>`.
- Жодної гімнастики на рівні типів — комбінатори компонуються за допомогою звичайних узагальнених функцій.

### Чому не відстежувати `pos` за допомогою уточнень? {#why-not-track-pos-with-refinements}

Ви могли б уточнити `pos: Int { self <= input.len() }` — розв'язувач доводить, що індекси залишаються в межах, і `input[pos]` стає безпечним без перевірок під час виконання. З дидактичних міркувань ми це пропустили; для промислових парсерів це варто зробити.

### Чому `Heap<Expr>` у рекурсивних варіантах? {#why-heap-in-recursive-variants}

Сумарні типи є тегованими об'єднаннями; варіант, який безпосередньо містив би інший `Expr`, мав би нескінченний розмір. `Heap<Expr>` — це непряме посилання, яке розриває рекурсію: рівно одне виділення в купі на вузол AST.

### Повідомлення про помилки {#error-messages}

Справжні парсери накопичують контекст помилок (множини очікуваного, найдальшу позицію помилки, гарно відформатований початковий текст із кареткою). Цього початкового варіанта достатньо для REPL; наступним кроком є монада відстеження помилок у стилі `combine`.

## Чого ви навчилися {#what-you-learned}

- **Комбінатори парсерів**: функції першого класу + узагальнення + замикання.
- **Рекурсивна форма AST**: сумарні типи + непрямі посилання `Heap<T>`.
- **Інтерпретатор на зразках**: `match` за варіантами `Expr`.
- **Тестування властивостей**: інваріанти оборотного перетворення (round-trip).

## Далі {#next}

- **[Посібник із верифікованої структури даних](/uk/docs/tutorials/verified-data-structure)** —
  додайте до цього парсера анотації інваріантів (наприклад, `AST size ≤ input length`).
- Розширте граматику змінними, `let`, функціями — вам знадобиться `ParserCtx` для передавання стану. Це ворота до справжнього компілятора.

## Див. також {#see-also}

- **[Зразки](/uk/docs/language/patterns)** — зіставлення, використане в `eval` та обробці помилок.
- **[base → Maybe](/uk/docs/stdlib/base#maybe-optional-value)** — оператор `?` чудово працює в комбінаторному розборі.
