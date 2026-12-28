---
sidebar_position: 5
title: Напишіть парсер з нуля
description: "Комбінаторний розбір зі зрізами &Text та результатами з типами-уточненнями."
locale: "uk"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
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

- Подамо парсер як функційний тип `fn(&Text, Int) -> Maybe<(T, Int)>`,
  де курсор є байтовим зміщенням UTF-8.
- Створимо комбінатори (`map`, `alt`, `seq`, `many`, `opt`).
- Експортуємо охайну ієрархію модуля `parser`.
- Додамо модульні тести та тести властивостей у `tests/` і невеликий REPL.

## 1. Типи та корінь модуля {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Парсер споживає вхідні дані, починаючи з байтового зміщення UTF-8 `pos`,
/// і повертає `Maybe.Some((value, new_pos))` або `Maybe.None` при невідповідності.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Наше AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Помилки розбору містять байтову позицію + очікуваний опис.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` реекспортує публічну поверхню модуля `parser`:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Атомарні комбінатори {#2-atomic-combinators}

`Text.len()` повертає довжину в байтах UTF-8, `Text.char_at(byte_pos)`
декодує скаляр на межі байтів UTF-8 (повертаючи `Maybe.None` у кінці
вводу або посередині кодової точки), `Char.len_utf8()` дає його ширину
в байтах, а `Text.slice(start, end)` бере зріз за діапазоном байтів.
Послідовне ведення `pos` у байтах UTF-8 робить кожен комбінатор коректним
на довільному вході Unicode.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Зіставити один точний символ.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Зіставити будь-який символ, що задовольняє предикат.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Зіставити послідовність пробільних символів (можливо, порожню).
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

/// Зіставити конкретне ключове слово (непорожній точний збіг).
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

### Парсер чисел {#number-parser}

Додайте `number` у `src/parser/atoms.vr`:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Необов'язковий знак
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Цифри перед десятковою крапкою
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Необов'язкова десяткова крапка + додаткові цифри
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

## 3. Комбінатори комбінаторів {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Перетворити розібране значення.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Спробувати `a`; якщо не вдалося, спробувати `b` у тій самій позиції.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Послідовність: запустити `a`, потім `b` з місця її завершення.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Послідовність, що зберігає лише ліве значення.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Послідовність, що зберігає лише праве значення.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Нуль або більше разів.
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

/// Один або більше разів.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Необов'язково.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Оточити токенами, відкинувши оточення.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Розібрати `p`, розділені `sep`, щонайменше один раз.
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

## 4. Граматика {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Вираз: term ((+|-) term)*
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

/// Терм: factor ((*|/) factor)*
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

/// Фактор: number | '(' expr ')'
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

/// Верхній рівень: розібрати весь вхід; повернути помилку з байтовою позицією при збої.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Спожити кінцеві пробільні символи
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

## 5. Обчислювач для AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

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

## 6. REPL у `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF або помилка введення-виведення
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

Для швидких однорядкових запитів, де не потрібно розрізняти EOF та
порожній рядок, `core.io.stdio.read_line()` також надає допоміжну
функцію без аргументів, що повертає `IoResult<Text>`.

## 7. Тести {#7-tests}

`verum test` знаходить функції верхнього рівня з `@test` та `@property` у
файлах під `tests/`. Розмістіть тести парсера в `tests/parser_test.vr`:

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // лівоасоціативність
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
    // Розібрати відформатоване скінченне число; очікуємо отримати його назад.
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
```

## 8. Запуск {#8-run-it}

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

## Проєктні нотатки {#design-notes}

### Чому замикання, а не протокол? {#why-closures-not-a-protocol}

Ми визначили `Parser<T>` як функційний тип (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Це дає нам:
- Нульові накладні витрати — кожен комбінатор є просто замиканням.
- Композиційність — типи повернення є звичайними функціями, нічого не потрібно
  обгортати в `Heap<dyn Parser>`.
- Жодної гімнастики на рівні типів — комбінатори компонуються за допомогою звичайних
  узагальнених функцій.

### Чому не відстежувати `pos` за допомогою уточнень? {#why-not-track-pos-with-refinements}

Ви могли б уточнити `pos: Int { 0 <= self && self <= input.len() }` — розв'язувач
доводить, що індекси залишаються в межах, і перевірки меж у `input.slice(...)`
можна зняти статично. З дидактичних міркувань ми це пропустили; для промислових
парсерів це варто зробити.

### Чому `Heap<Expr>` у рекурсивних варіантах? {#why-heap-in-recursive-variants}

Сумарні типи є тегованими об'єднаннями; варіант, який безпосередньо містив би інший
`Expr`, мав би нескінченний розмір. `Heap<Expr>` — це непряме посилання, що розриває
рекурсію: рівно одне виділення в купі на вузол AST.

### Повідомлення про помилки {#error-messages}

Справжні парсери накопичують контекст помилок (множини очікуваного, найдальшу
позицію помилки, гарно відформатований початковий текст із кареткою). Цього
початкового варіанта достатньо для REPL; наступним кроком є тип результату
комбінатора з накопиченням помилок.

## Чого ви навчилися {#what-you-learned}

- **Комбінатори парсерів**: функції першого класу + узагальнення + замикання.
- **Коректне для UTF-8 відстеження курсора**: `Text.char_at`, `Char.len_utf8`
  та `Text.slice`.
- **Рекурсивна форма AST**: сумарні типи + непрямі посилання `Heap<T>`.
- **Інтерпретатор на зразках**: `match` за варіантами `Expr`.
- **Тестування властивостей**: інваріанти оборотного перетворення в `tests/`.

## Далі {#next}

- **[Посібник із верифікованої структури даних](/uk/docs/tutorials/verified-data-structure)** —
  додайте до цього парсера анотації інваріантів (наприклад, `AST size ≤ input length`).
- Розширте граматику змінними, `let` і функціями — вам знадобиться
  `ParserCtx` для передавання стану. Це ворота до справжнього компілятора.

## Див. також {#see-also}

- **[Зразки](/uk/docs/language/patterns)** — зіставлення, використане в
  `eval` та обробці помилок.
- **[base → Maybe](/uk/docs/stdlib/base#maybe-optional-value)** —
  оператор `?` чудово проявляє себе в комбінаторному розборі.
