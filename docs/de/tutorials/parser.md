---
sidebar_position: 5
title: Einen Parser von Grund auf schreiben
description: "Kombinator-basiertes Parsing mit &Text-Slices und Ergebnissen mit Verfeinerungstypen."
locale: "de"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
slug: "/de/docs/tutorials/parser"
---

# Einen Parser von Grund auf schreiben {#write-a-parser-from-scratch}

**Zeitaufwand: 45 Minuten. Voraussetzungen: [Sprachtour](/de/docs/getting-started/tour),
[Muster](/de/docs/language/patterns).**

Wir bauen einen Parser für eine winzige Ausdruckssprache:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Dabei werden wir:

- Den Parser als Funktionstyp `fn(&Text, Int) -> Maybe<(T, Int)>` darstellen,
  bei dem der Cursor ein UTF-8-Byte-Offset ist.
- Kombinatoren bauen (`map`, `alt`, `seq`, `many`, `opt`).
- Eine saubere `parser`-Modulhierarchie exportieren.
- Unit- und Property-Tests unter `tests/` sowie eine kleine REPL hinzufügen.

## 1. Die Typen und die Modulwurzel {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Ein Parser konsumiert Eingabe ab dem UTF-8-Byte-Offset `pos` und gibt
/// bei einem Treffer `Maybe.Some((value, new_pos))` oder sonst `Maybe.None` zurück.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Unser AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Parse-Fehler tragen Byte-Position + Beschreibung des Erwarteten.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` re-exportiert die öffentliche Oberfläche des
`parser`-Moduls:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Atomare Kombinatoren {#2-atomic-combinators}

`Text.len()` gibt die Länge in UTF-8-Bytes zurück, `Text.char_at(byte_pos)`
dekodiert den Skalar an einer UTF-8-Byte-Grenze (und liefert `Maybe.None` am
Eingabeende oder mitten in einem Codepoint), `Char.len_utf8()` liefert seine
Byte-Breite und `Text.slice(start, end)` schneidet nach Byte-Bereich zu.
`pos` durchgängig in UTF-8-Bytes zu führen macht jeden Kombinator für
beliebige Unicode-Eingaben korrekt.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Genau ein einzelnes Zeichen matchen.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Jedes Zeichen matchen, das das Prädikat erfüllt.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Eine Whitespace-Sequenz (möglicherweise leer) matchen.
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

/// Ein bestimmtes Schlüsselwort (nicht-leerer exakter Treffer) matchen.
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

### Zahlen-Parser {#number-parser}

Fügen Sie `number` zu `src/parser/atoms.vr` hinzu:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Optionales Vorzeichen
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Ziffern vor dem Dezimalpunkt
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Optionaler Dezimalpunkt + weitere Ziffern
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

## 3. Kombinator-Kombinatoren {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Den geparsten Wert transformieren.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a` versuchen; schlägt es fehl, `b` an derselben Position versuchen.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Sequenz: `a` ausführen, danach `b` an dessen Endposition.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Sequenz, behält nur den linken Wert.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Sequenz, behält nur den rechten Wert.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Null- oder mehrmals.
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

/// Ein- oder mehrmals.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Optional.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Mit Token umschließen, Umgebung verwerfen.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `p` getrennt durch `sep` parsen, mindestens einmal.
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

## 4. Die Grammatik {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Ausdruck: term ((+|-) term)*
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

/// Term: factor ((*|/) factor)*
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

/// Faktor: number | '(' expr ')'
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

/// Oberste Ebene: vollständige Eingabe parsen; bei Fehler Byte-Position zurückgeben.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Nachfolgenden Whitespace konsumieren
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

## 5. Ein Evaluator für den AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL in `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF oder E/A-Fehler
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

Für schnelle einzeilige Abfragen, bei denen Sie EOF nicht von einer
Leerzeile unterscheiden müssen, bietet `core.io.stdio.read_line()` zudem
einen parameterlosen Helfer, der `IoResult<Text>` zurückgibt.

## 7. Tests {#7-tests}

`verum test` erkennt Top-Level-Funktionen mit `@test` und `@property` in
Dateien unter `tests/`. Legen Sie die Parser-Tests in `tests/parser_test.vr`
ab:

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // linksassoziativ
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
    // Eine formatierte endliche Float-Zahl parsen; denselben Wert zurückerwarten.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // Gleich bis auf Gleitkomma-Rundung.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. Ausführen {#8-run-it}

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

## Entwurfshinweise {#design-notes}

### Warum Closures statt eines Protokolls? {#why-closures-not-a-protocol}

Wir haben `Parser<T>` als Funktionstyp (`fn(&Text, Int) -> Maybe<(T, Int)>`)
definiert. Das bietet uns:
- Keinen Overhead — jeder Kombinator ist einfach eine Closure.
- Komponierbarkeit — Rückgabetypen sind gewöhnliche Funktionen, nichts muss
  in ein `Heap<dyn Parser>` verpackt werden.
- Keine Typ-Akrobatik — Kombinatoren setzen sich über reguläre
  generische Funktionen zusammen.

### Warum `pos` nicht mit Verfeinerungstypen verfolgen? {#why-not-track-pos-with-refinements}

Sie könnten `pos: Int { 0 <= self && self <= input.len() }` verfeinern —
der Solver beweist dann, dass Indizes innerhalb der Grenzen bleiben, und die
Bereichsprüfungen von `input.slice(...)` können statisch entladen werden.
Aus didaktischen Gründen haben wir dies übersprungen; für produktive Parser
lohnt es sich.

### Warum `Heap<Expr>` in rekursiven Varianten? {#why-heap-in-recursive-variants}

Summentypen sind getaggte Unions; eine Variante, die ein weiteres
`Expr` direkt enthält, wäre unendlich groß. `Heap<Expr>` ist die
Indirektion, welche die Rekursion aufbricht — exakt eine Heap-Allokation
pro AST-Knoten.

### Fehlermeldungen {#error-messages}

Echte Parser sammeln Fehlerkontext (erwartete Mengen, am weitesten entfernte
Fehlerposition, formatierter Quelltext mit Caret-Markierung). Diese Einstiegsversion
genügt für eine REPL; ein fehlerakkumulierender Kombinator-Ergebnistyp ist
der nächste Schritt.

## Was Sie gelernt haben {#what-you-learned}

- **Parser-Kombinatoren**: erstklassige Funktionen + Generics + Closures.
- **UTF-8-sichere Cursor-Verfolgung**: `Text.char_at`, `Char.len_utf8` und
  `Text.slice`.
- **Rekursive AST-Form**: Summentypen + `Heap<T>`-Indirektion.
- **Musterbasierter Interpreter**: `match` über `Expr`-Varianten.
- **Eigenschaftsbasiertes Testen**: Round-Trip-Invarianten unter `tests/`.

## Nächste Schritte {#next}

- **[Tutorial zu verifizierten Datenstrukturen](/de/docs/tutorials/verified-data-structure)** —
  versehen Sie diesen Parser mit Invarianten (z. B. `AST-Größe ≤ Eingabelänge`).
- Erweitern Sie die Grammatik um Variablen, `let` und Funktionen — dafür
  benötigen Sie einen `ParserCtx`, um Zustand durchzureichen. Das ist das Tor
  zu einem echten Compiler.

## Siehe auch {#see-also}

- **[Muster](/de/docs/language/patterns)** — das in
  `eval` und der Fehlerbehandlung verwendete Matching.
- **[base → Maybe](/de/docs/stdlib/base#maybe-optional-value)** —
  der `?`-Operator glänzt beim Kombinator-Parsing.
