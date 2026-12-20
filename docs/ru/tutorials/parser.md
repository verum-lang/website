---
sidebar_position: 5
title: Напишите парсер с нуля
description: Комбинаторный разбор со срезами &Text и результатами с типами-уточнениями.
locale: "ru"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/ru/docs/tutorials/parser"
---

# Напишите парсер с нуля {#write-a-parser-from-scratch}

**Время: 45 минут. Предварительные требования: [Обзор языка](/ru/docs/getting-started/tour),
[Паттерны](/ru/docs/language/patterns).**

Мы создадим парсер для небольшого языка выражений:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

По ходу дела мы:

- Представим парсер как функциональный тип `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Реализуем комбинаторы (`map`, `alt`, `seq`, `many`, `opt`).
- Используем типы-уточнения для курсора, чтобы «позиция внутри входной строки»
  всегда оставалась корректной.
- Добавим подробные тесты и небольшой REPL.

## 1. Типы {#1-the-types}

`src/parser/types.vr`:

```verum
/// Парсер потребляет срез, начиная с `pos`, и возвращает либо
/// `Some((value, new_pos))`, либо `None` (нет совпадения в этой позиции).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Наше AST.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Ошибки разбора содержат позицию и ожидаемый токен.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Атомарные комбинаторы {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Точное сопоставление с одним символом.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Сопоставление с любым символом, удовлетворяющим предикату.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Сопоставление с последовательностью пробельных символов (возможно, пустой).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Сопоставление с конкретным ключевым словом (непустое точное совпадение).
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

        // Необязательный знак
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Цифры до десятичной точки
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Необязательная десятичная точка и последующие цифры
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

## 3. Комбинаторы {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Преобразовать разобранное значение.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Попробовать `a`; при неудаче попробовать `b` с той же позиции.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Последовательность: запустить `a`, затем `b` с позиции его окончания.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Последовательность, сохраняющая только левое значение.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Последовательность, сохраняющая только правое значение.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Ноль или более повторений.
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

/// Одно или более повторений.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Необязательный элемент.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Окружить токенами, отбросив обрамление.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Разобрать `p`, разделённые `sep`, хотя бы один раз.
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

## 4. Грамматика {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Выражение: term ((+|-) term)*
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

/// Слагаемое: factor ((*|/) factor)*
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

/// Множитель: number | '(' expr ')'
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

/// Верхний уровень: разобрать весь ввод; при неудаче вернуть ошибку с позицией.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Пропустить замыкающие пробелы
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

## 5. Вычислитель для AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL в `src/main.vr` {#6-repl-in-src-main-vr}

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

## 7. Тесты {#7-tests}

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
        assert_eq(p("10 - 2 - 3"), 5.0);       // левоассоциативность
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
        // Разобрать строковое представление float; ожидать исходное число.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // Равно с точностью до округления float.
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

## Заметки по архитектуре {#design-notes}

### Почему замыкания, а не протокол? {#why-closures-not-a-trait}

Мы определили `Parser<T>` как функциональный тип (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Это даёт нам:
- Нулевые накладные расходы — каждый комбинатор является простым замыканием.
- Композируемость — возвращаемые типы являются обычными функциями, ничего не
  нужно оборачивать в `Heap<dyn Parser>`.
- Никакой гимнастики на уровне типов — комбинаторы соединяются обычными
  обобщёнными функциями.

### Почему не отслеживать `pos` с помощью уточнений? {#why-not-track-pos-with-refinements}

Можно было бы уточнить `pos: Int { self <= input.len() }` — решатель
докажет, что индексы остаются в пределах границ, и `input[pos]` станет
безопасным без проверок во время выполнения. В учебных целях мы это опустили;
для промышленных парсеров это оправдано.

### Зачем `Heap<Expr>` в рекурсивных вариантах? {#why-heap-in-recursive-variants}

Суммарные типы являются тегированными объединениями; вариант, содержащий другой
`Expr` напрямую, имел бы бесконечный размер. `Heap<Expr>` обеспечивает
косвенную адресацию, разрывающую рекурсию — ровно по одному выделению памяти
в куче на узел AST.

### Сообщения об ошибках {#error-messages}

Настоящие парсеры накапливают контекст ошибки (множества ожидаемых токенов, самую
дальнюю позицию ошибки, красиво отформатированный исходник с кареткой). Этой
стартовой версии достаточно для REPL; следующим шагом будет монада
отслеживания ошибок в стиле `combine`.

## Что вы изучили {#what-you-learned}

- **Комбинаторы парсеров**: функции первого класса + обобщения + замыкания.
- **Рекурсивная форма AST**: суммы типов + косвенная адресация через `Heap<T>`.
- **Интерпретатор на сопоставлении с образцом**: `match` по вариантам `Expr`.
- **Тестирование свойств**: инварианты прямого и обратного преобразования (round-trip).

## Что дальше {#next}

- **[Руководство по верифицированным структурам данных](/ru/docs/tutorials/verified-data-structure)** —
  снабдите этот парсер аннотациями инвариантов (например, `AST size ≤ input length`).
- Расширьте грамматику переменными, `let`, функциями — вам понадобится
  `ParserCtx` для проброса состояния. Это путь к настоящему компилятору.

## См. также {#see-also}

- **[Паттерны](/ru/docs/language/patterns)** — сопоставление, используемое в
  `eval` и обработке ошибок.
- **[base → Maybe](/ru/docs/stdlib/base#maybe-optional-value)** —
  оператор `?` отлично подходит для комбинаторного разбора.
