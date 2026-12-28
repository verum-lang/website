---
sidebar_position: 5
title: "Напишите парсер с нуля"
description: "Комбинаторный разбор со срезами &Text и результатами с типами-уточнениями."
locale: "ru"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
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

- Представим парсер как функциональный тип `fn(&Text, Int) -> Maybe<(T, Int)>`,
  где курсор является байтовым смещением UTF-8.
- Реализуем комбинаторы (`map`, `alt`, `seq`, `many`, `opt`).
- Экспортируем чистую иерархию модулей `parser`.
- Добавим модульные тесты и property-тесты в `tests/`, а также небольшой REPL.

## 1. Типы и корень модуля {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Парсер потребляет входную строку начиная с байтового смещения UTF-8 `pos` и
/// возвращает `Maybe.Some((value, new_pos))` или `Maybe.None` при несовпадении.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Наш AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Ошибки разбора содержат байтовую позицию и описание ожидаемого элемента.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` реэкспортирует публичный интерфейс модуля `parser`:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Атомарные комбинаторы {#2-atomic-combinators}

`Text.len()` возвращает длину в байтах UTF-8, `Text.char_at(byte_pos)`
декодирует скалярное значение на границе символа UTF-8 (возвращая `Maybe.None`
в конце входа или в середине кодовой точки), `Char.len_utf8()` даёт его ширину
в байтах, а `Text.slice(start, end)` делает срез по диапазону байтов.
Последовательное ведение `pos` в байтах UTF-8 делает каждый комбинатор
корректным на произвольном входе Unicode.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Сопоставить один конкретный символ.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Сопоставить любой символ, удовлетворяющий предикату.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Сопоставить последовательность пробельных символов (возможно пустую).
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

/// Сопоставить конкретное ключевое слово (непустое точное совпадение).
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

Добавьте `number` в `src/parser/atoms.vr`:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Необязательный знак
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Цифры до десятичной точки
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Необязательная десятичная точка + остальные цифры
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

## 3. Комбинаторы комбинаторов {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Преобразовать разобранное значение.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Попробовать `a`; в случае неудачи попробовать `b` в той же позиции.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Последовательность: запустить `a`, затем `b` от его конца.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Последовательность с сохранением только левого значения.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Последовательность с сохранением только правого значения.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Ноль или более раз.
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

/// Один или более раз.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Необязательно.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Обрамить токенами, отбросив обрамление.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Разобрать `p`, разделённый `sep`, хотя бы один раз.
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

## 4. Грамматика {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Выражение: term ((+|-) term)*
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

/// Множитель: number | '(' expr ')'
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

/// Верхний уровень: разобрать весь ввод; при неудаче вернуть ошибку с байтовой позицией.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Поглотить хвостовые пробелы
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

## 5. Вычислитель для AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL в `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF или ошибка ввода-вывода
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

Для быстрых однострочных приглашений, где не требуется отличать EOF от пустой
строки, `core.io.stdio.read_line()` также предоставляет функцию без аргументов,
возвращающую `IoResult<Text>`.

## 7. Тесты {#7-tests}

`verum test` автоматически находит функции верхнего уровня `@test` и
`@property` в файлах каталога `tests/`. Поместите тесты парсера в
`tests/parser_test.vr`:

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // левоассоциативность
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
    // Разобрать отформатированное конечное число с плавающей точкой; ожидать его обратно.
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

## Заметки по архитектуре {#design-notes}

### Почему замыкания, а не протокол? {#why-closures-not-a-protocol}

Мы определили `Parser<T>` как функциональный тип (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Это даёт нам:
- Нулевые накладные расходы — каждый комбинатор является простым замыканием.
- Композируемость — возвращаемые типы являются обычными функциями, ничего не
  нужно оборачивать в `Heap<dyn Parser>`.
- Никакой гимнастики на уровне типов — комбинаторы соединяются обычными
  обобщёнными функциями.

### Почему не отслеживать `pos` с помощью уточнений? {#why-not-track-pos-with-refinements}

Можно было бы уточнить `pos: Int { 0 <= self && self <= input.len() }` —
решатель докажет, что индексы остаются в пределах границ, а проверки границ
в `input.slice(...)` могут быть сняты статически. В учебных целях мы это
опустили; для промышленных парсеров это оправдано.

### Зачем `Heap<Expr>` в рекурсивных вариантах? {#why-heap-in-recursive-variants}

Суммарные типы являются тегированными объединениями; вариант, содержащий другой
`Expr` напрямую, имел бы бесконечный размер. `Heap<Expr>` обеспечивает
косвенную адресацию, разрывающую рекурсию — ровно по одному выделению памяти
в куче на узел AST.

### Сообщения об ошибках {#error-messages}

Настоящие парсеры накапливают контекст ошибки (множества ожидаемых токенов,
самую дальнюю позицию ошибки, красиво отформатированный исходник с кареткой).
Этой стартовой версии достаточно для REPL; следующим шагом будет тип
результата комбинатора с накоплением ошибок.

## Что вы изучили {#what-you-learned}

- **Комбинаторы парсеров**: функции первого класса + обобщения + замыкания.
- **Корректное для UTF-8 отслеживание курсора**: `Text.char_at`,
  `Char.len_utf8` и `Text.slice`.
- **Рекурсивная форма AST**: суммы типов + косвенная адресация через `Heap<T>`.
- **Интерпретатор на сопоставлении с образцом**: `match` по вариантам `Expr`.
- **Тестирование свойств**: инварианты прямого и обратного преобразования
  в `tests/`.

## Что дальше {#next}

- **[Руководство по верифицированным структурам данных](/ru/docs/tutorials/verified-data-structure)** —
  снабдите этот парсер аннотациями инвариантов (например, `AST size ≤ input length`).
- Расширьте грамматику переменными, `let` и функциями — вам понадобится
  `ParserCtx` для проброса состояния. Это путь к настоящему компилятору.

## Смотрите также {#see-also}

- **[Паттерны](/ru/docs/language/patterns)** — сопоставление, используемое в
  `eval` и обработке ошибок.
- **[base → Maybe](/ru/docs/stdlib/base#maybe-optional-value)** —
  оператор `?` отлично подходит для комбинаторного разбора.
