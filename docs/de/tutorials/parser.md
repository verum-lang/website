---
sidebar_position: 5
title: Einen Parser von Grund auf schreiben
description: "Kombinator-basiertes Parsing mit `&Text`-Slices und Ergebnissen mit Verfeinerungstypen."
locale: "de"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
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

- Den Parser als Funktionstyp `fn(&Text, Int) -> Maybe<(T, Int)>` darstellen.
- Kombinatoren bauen (`map`, `alt`, `seq`, `many`, `opt`).
- Verfeinerungstypen für den Cursor verwenden, sodass „Position innerhalb der Eingabe“
  stets beweisbar korrekt ist.
- Umfassende Tests und eine kleine REPL hinzufügen.

## 1. Die Typen {#1-the-types}

`src/parser/types.vr`:

```verum
/// Ein Parser konsumiert einen Slice ab `pos` und gibt entweder
/// `Some((value, new_pos))` oder `None` (kein Treffer an dieser Position) zurück.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Unser AST.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Parse-Fehler tragen Position + Erwartung.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Atomare Kombinatoren {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Genau ein einzelnes Zeichen matchen.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Jedes Zeichen matchen, das das Prädikat erfüllt.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Eine Whitespace-Sequenz (möglicherweise leer) matchen.
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Ein bestimmtes Schlüsselwort (nicht-leerer exakter Treffer) matchen.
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

### Zahlen-Parser {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Optionales Vorzeichen
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Ziffern vor dem Dezimalpunkt
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Optionaler Dezimalpunkt + weitere Ziffern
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

## 3. Kombinator-Kombinatoren {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Den geparsten Wert transformieren.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a` versuchen; schlägt es fehl, `b` an derselben Position versuchen.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Sequenz: `a` ausführen, danach `b` an dessen Endposition.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Sequenz, behält nur den linken Wert.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Sequenz, behält nur den rechten Wert.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Null- oder mehrmals.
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

/// Ein- oder mehrmals.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Optional.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Mit Token umschließen, Umgebung verwerfen.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `p` getrennt durch `sep` parsen, mindestens einmal.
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

## 4. Die Grammatik {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Ausdruck: term ((+|-) term)*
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

/// Term: factor ((*|/) factor)*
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

/// Faktor: number | '(' expr ')'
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

/// Oberste Ebene: vollständige Eingabe parsen; bei Fehler Position zurückgeben.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Nachfolgenden Whitespace konsumieren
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

## 5. Ein Evaluator für den AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL in `src/main.vr` {#6-repl-in-src-main-vr}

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

## 7. Tests {#7-tests}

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
        assert_eq(p("10 - 2 - 3"), 5.0);       // linksassoziativ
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
        // Eine formatierte Float-Zahl parsen; denselben Wert zurückerwarten.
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
}
```

## 8. Ausführen {#8-run-it}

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

## Entwurfshinweise {#design-notes}

### Warum Closures statt eines Traits? {#why-closures-not-a-trait}

Wir haben `Parser<T>` als Funktionstyp (`fn(&Text, Int) -> Maybe<(T, Int)>`) definiert.
Das bietet uns:
- Keinen Overhead — jeder Kombinator ist einfach eine Closure.
- Komponierbarkeit — Rückgabetypen sind gewöhnliche Funktionen, nichts muss
  in ein `Heap<dyn Parser>` verpackt werden.
- Keine Typ-Akrobatik — Kombinatoren setzen sich über reguläre
  generische Funktionen zusammen.

### Warum `pos` nicht mit Verfeinerungstypen verfolgen? {#why-not-track-pos-with-refinements}

Sie könnten `pos: Int { self <= input.len() }` verfeinern — der Solver
beweist dann, dass Indizes innerhalb der Grenzen bleiben, und `input[pos]` wird
ohne Laufzeitprüfungen sicher. Aus didaktischen Gründen haben wir dies übersprungen; für
produktive Parser lohnt es sich.

### Warum `Heap<Expr>` in rekursiven Varianten? {#why-heap-in-recursive-variants}

Summentypen sind getaggte Unions; eine Variante, die ein weiteres
`Expr` direkt enthält, wäre unendlich groß. `Heap<Expr>` ist die
Indirektion, welche die Rekursion aufbricht — exakt eine Heap-Allokation
pro AST-Knoten.

### Fehlermeldungen {#error-messages}

Echte Parser sammeln Fehlerkontext (erwartete Mengen, am weitesten entfernte
Fehlerposition, formatierter Quelltext mit Caret-Markierung). Diese Einstiegsversion
genügt für eine REPL; eine Fehler-verfolgende Monade im `combine`-Stil
ist der nächste Schritt.

## Was Sie gelernt haben {#what-you-learned}

- **Parser-Kombinatoren**: erstklassige Funktionen + Generics + Closures.
- **Rekursive AST-Form**: Summentypen + `Heap<T>`-Indirektion.
- **Musterbasierter Interpreter**: `match` über `Expr`-Varianten.
- **Eigenschaftsbasiertes Testen**: Round-Trip-Invarianten.

## Nächste Schritte {#next}

- **[Tutorial zu verifizierten Datenstrukturen](/de/docs/tutorials/verified-data-structure)** —
  versehen Sie diesen Parser mit Invarianten (z. B. `AST-Größe ≤ Eingabelänge`).
- Erweitern Sie die Grammatik um Variablen, `let`, Funktionen — dafür benötigen Sie
  einen `ParserCtx`, um Zustand durchzureichen. Das ist das Tor zu einem echten Compiler.

## Siehe auch {#see-also}

- **[Muster](/de/docs/language/patterns)** — das in
  `eval` und der Fehlerbehandlung verwendete Matching.
- **[base → Maybe](/de/docs/stdlib/base#maybe-optional-value)** —
  der `?`-Operator glänzt beim Kombinator-Parsing.
