---
sidebar_position: 5
title: "Pisanie parsera od podstaw"
description: "Parsowanie w stylu kombinatorów z wycinkami &Text i wynikami z typami uściślającymi."
locale: "pl"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
slug: "/pl/docs/tutorials/parser"
---

# Pisanie parsera od podstaw {#write-a-parser-from-scratch}

**Czas: 45 minut. Wymagania wstępne: [Przegląd języka](/pl/docs/getting-started/tour),
[Wzorce](/pl/docs/language/patterns).**

Zbudujemy parser dla niewielkiego języka wyrażeń:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Po drodze:

- Przedstawimy parser jako typ funkcyjny `fn(&Text, Int) -> Maybe<(T, Int)>`,
  w którym kursor jest przesunięciem bajtowym UTF-8.
- Zbudujemy kombinatory (`map`, `alt`, `seq`, `many`, `opt`).
- Wyeksportujemy czytelną hierarchię modułu `parser`.
- Dodamy testy jednostkowe i własnościowe w `tests/` oraz mały REPL.

## 1. Typy i korzeń modułu {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Parser pobiera wejście od przesunięcia bajtowego UTF-8 `pos` i zwraca
/// `Maybe.Some((value, new_pos))` albo `Maybe.None` w razie niedopasowania.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Nasze AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Błędy parsowania niosą pozycję bajtową oraz opis oczekiwanego elementu.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` reeksportuje publiczną powierzchnię modułu `parser`:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Kombinatory atomowe {#2-atomic-combinators}

`Text.len()` zwraca długość w bajtach UTF-8, `Text.char_at(byte_pos)`
dekoduje wartość skalarną na granicy bajtu UTF-8 (zwracając `Maybe.None` na
końcu wejścia lub w środku punktu kodowego), `Char.len_utf8()` podaje jej
szerokość w bajtach, a `Text.slice(start, end)` wycina zakres bajtowy.
Utrzymywanie `pos` konsekwentnie w bajtach UTF-8 sprawia, że każdy kombinator
jest poprawny na dowolnym wejściu Unicode.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Dopasuj dokładnie jeden znak.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Dopasuj dowolny znak spełniający predykat.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Dopasuj ciąg białych znaków (może być pusty).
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

/// Dopasuj konkretne słowo kluczowe (niepuste dokładne dopasowanie).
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

### Parser liczb {#number-parser}

Dodaj `number` do `src/parser/atoms.vr`:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Opcjonalny znak
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Cyfry przed kropką dziesiętną
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Opcjonalna kropka dziesiętna + dalsze cyfry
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

## 3. Kombinatory kombinatorów {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Przekształć sparsowaną wartość.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Spróbuj `a`; jeśli zawiedzie, spróbuj `b` na tej samej pozycji.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Sekwencja: uruchom `a`, a potem `b` od miejsca zakończenia `a`.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Sekwencja zachowująca wyłącznie lewą wartość.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Sekwencja zachowująca wyłącznie prawą wartość.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Zero lub więcej wystąpień.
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

/// Jedno lub więcej wystąpień.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Opcjonalnie.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Otocz tokenami, odrzuć otoczenie.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Parsuj `p` oddzielone przez `sep`, co najmniej raz.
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

## 4. Gramatyka {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Wyrażenie: term ((+|-) term)*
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

/// Składnik: factor ((*|/) factor)*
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

/// Czynnik: number | '(' expr ')'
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

/// Najwyższy poziom: parsuj całe wejście; w razie błędu zwróć błąd z pozycją bajtową.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Pochłoń końcowe białe znaki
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

## 5. Ewaluator dla AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL w `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF lub błąd I/O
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

Dla prostych jednolinijkowych zapytań, w których nie trzeba odróżniać EOF
od pustego wiersza, `core.io.stdio.read_line()` udostępnia także bezargumentową
funkcję pomocniczą zwracającą `IoResult<Text>`.

## 7. Testy {#7-tests}

Polecenie `verum test` wyszukuje funkcje najwyższego poziomu `@test` oraz
`@property` w plikach pod `tests/`. Umieść testy parsera w `tests/parser_test.vr`:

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // łączność lewostronna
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
    // Parsuj sformatowaną skończoną liczbę zmiennoprzecinkową; oczekuj tej samej wartości.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // Równe w granicach zaokrąglenia zmiennoprzecinkowego.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. Uruchomienie {#8-run-it}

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

## Uwagi projektowe {#design-notes}

### Dlaczego domknięcia, a nie protokół? {#why-closures-not-a-protocol}

Zdefiniowaliśmy `Parser<T>` jako typ funkcyjny (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Daje nam to:
- Zerowy narzut — każdy kombinator to po prostu domknięcie.
- Komponowalność — zwracanymi typami są zwykłe funkcje, niczego nie
  trzeba opakowywać w `Heap<dyn Parser>`.
- Brak gimnastyki na poziomie typów — kombinatory łączą się za pomocą
  zwykłych funkcji generycznych.

### Dlaczego nie śledzić `pos` za pomocą uściśleń? {#why-not-track-pos-with-refinements}

Można uściślić `pos: Int { 0 <= self && self <= input.len() }` — solver
udowadnia, że indeksy pozostają w granicach, a sprawdzenia granic w
`input.slice(...)` można rozstrzygnąć statycznie. Ze względów dydaktycznych
to pominęliśmy; w parserach produkcyjnych warto z tego skorzystać.

### Dlaczego `Heap<Expr>` w wariantach rekurencyjnych? {#why-heap-in-recursive-variants}

Typy sumaryczne to unie ze znacznikiem; wariant zawierający bezpośrednio
kolejne `Expr` miałby nieskończony rozmiar. `Heap<Expr>` jest
pośrednictwem przerywającym rekurencję — dokładnie jedna alokacja na
stercie na węzeł AST.

### Komunikaty o błędach {#error-messages}

Prawdziwe parsery gromadzą kontekst błędu (zbiory oczekiwanych symboli,
najdalszą pozycję błędu, ładnie sformatowany kod źródłowy ze wskaźnikiem).
Ta wersja startowa wystarcza do REPL-a; kolejnym krokiem jest typ wyniku
kombinatora gromadzący błędy.

## Czego się nauczyłeś {#what-you-learned}

- **Kombinatory parserów**: funkcje pierwszej kategorii + typy generyczne + domknięcia.
- **Poprawne śledzenie kursora UTF-8**: `Text.char_at`, `Char.len_utf8`
  oraz `Text.slice`.
- **Kształt rekurencyjnego AST**: typy sumaryczne + pośrednictwo `Heap<T>`.
- **Interpreter oparty na wzorcach**: `match` po wariantach `Expr`.
- **Testowanie właściwościowe**: niezmienniki cyklu tam i z powrotem (round-trip) w `tests/`.

## Co dalej {#next}

- **[Samouczek zweryfikowanej struktury danych](/pl/docs/tutorials/verified-data-structure)** —
  opatrz ten parser adnotacjami niezmienników (np. `rozmiar AST ≤ długość wejścia`).
- Rozszerz gramatykę o zmienne, `let` i funkcje — przyda się `ParserCtx`
  do przekazywania stanu. To brama do prawdziwego kompilatora.

## Zobacz także {#see-also}

- **[Wzorce](/pl/docs/language/patterns)** — dopasowywanie używane w
  `eval` oraz obsłudze błędów.
- **[base → Maybe](/pl/docs/stdlib/base#maybe-optional-value)** —
  operator `?` błyszczy w parsowaniu kombinatorowym.
