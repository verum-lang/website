---
sidebar_position: 5
title: Scrivere un parser da zero
description: "Parsing a combinatori con slice `&Text` e risultati con tipi di raffinamento."
locale: "it"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/it/docs/tutorials/parser"
---

# Scrivere un parser da zero {#write-a-parser-from-scratch}

**Tempo: 45 minuti. Prerequisiti: [Tour del linguaggio](/it/docs/getting-started/tour),
[Pattern](/it/docs/language/patterns).**

Costruiremo un parser per un piccolo linguaggio di espressioni:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Lungo il percorso vedremo come:

- Rappresentare il parser come tipo funzione `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Costruire combinatori (`map`, `alt`, `seq`, `many`, `opt`).
- Usare i tipi di raffinamento sul cursore in modo che la "posizione
  all'interno dell'input" sia sempre valida.
- Aggiungere una suite di test completa e un piccolo REPL.

## 1. I tipi {#1-the-types}

`src/parser/types.vr`:

```verum
/// Un parser consuma una slice a partire da `pos` e restituisce
/// `Some((value, new_pos))` oppure `None` (nessuna corrispondenza in questa posizione).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Il nostro AST.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Gli errori di parsing contengono posizione e messaggio.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Combinatori atomici {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Riconosce un singolo carattere esatto.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Riconosce qualsiasi carattere che soddisfa il predicato.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Riconosce una sequenza di spazi bianchi (eventualmente vuota).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Riconosce una parola chiave specifica (corrispondenza esatta non vuota).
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

### Parser per i numeri {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Segno opzionale
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Cifre prima del punto decimale
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Punto decimale opzionale + altre cifre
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

## 3. Combinatori di combinatori {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Trasforma il valore estratto.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Prova `a`; se fallisce, prova `b` nella stessa posizione.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Sequenza: esegue `a`, poi `b` alla sua fine.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Sequenza, mantenendo solo il valore di sinistra.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Sequenza, mantenendo solo il valore di destra.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Zero o più occorrenze.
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

/// Una o più occorrenze.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Opzionale.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Racchiude con un token, scartando i delimitatori.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Esegue il parsing di `p` separato da `sep`, almeno una volta.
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

## 4. La grammatica {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Espressione: term ((+|-) term)*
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

/// Termine: factor ((*|/) factor)*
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

/// Fattore: number | '(' expr ')'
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

/// Livello principale: analizza un input completo; restituisce un errore con la posizione in caso di fallimento.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Consuma gli spazi bianchi finali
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

## 5. Un valutatore per l'AST {#5-an-evaluator-for-the-ast}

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

## 7. Test {#7-tests}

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
        assert_eq(p("10 - 2 - 3"), 5.0);       // associativo a sinistra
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
        // Analizza un float formattato; ci si aspetta lo stesso valore.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // Uguale entro l'arrotondamento dei numeri in virgola mobile.
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. Esecuzione {#8-run-it}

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

## Note di progettazione {#design-notes}

### Perché le closure e non un trait? {#why-closures-not-a-trait}

Abbiamo definito `Parser<T>` come tipo funzione (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Questo ci garantisce:
- Zero overhead — ogni combinatore è semplicemente una closure.
- Componibilità — i tipi di ritorno sono semplici funzioni, nulla da
  incapsulare in `Heap<dyn Parser>`.
- Nessuna ginnastica a livello di tipi — i combinatori si compongono
  tramite normali funzioni generiche.

### Perché non tracciare `pos` con i raffinamenti? {#why-not-track-pos-with-refinements}

Potresti raffinare `pos: Int { self <= input.len() }`: il risolutore
dimostra che gli indici restano entro i limiti e `input[pos]` diventa
sicuro senza controlli a runtime. Per semplicità didattica abbiamo
omesso questo aspetto; per parser di produzione vale invece la pena
adottarlo.

### Perché `Heap<Expr>` nelle varianti ricorsive? {#why-heap-in-recursive-variants}

I tipi somma sono unioni etichettate (tagged union); una variante che
contenesse direttamente un altro `Expr` avrebbe dimensione infinita.
`Heap<Expr>` è l'indirezione che spezza la ricorsione — esattamente
un'allocazione sullo heap per ogni nodo dell'AST.

### Messaggi di errore {#error-messages}

I parser reali accumulano il contesto dell'errore (insiemi attesi,
posizione di errore più avanzata, sorgente formattato con un cursore
`^`). Questa versione iniziale è sufficiente per un REPL; una monade
con tracciamento degli errori in stile `combine` è il passo successivo.

## Cosa hai imparato {#what-you-learned}

- **Combinatori di parser**: funzioni di prima classe + generici + closure.
- **Forma ricorsiva dell'AST**: tipi somma + indirezione `Heap<T>`.
- **Interprete basato su pattern**: `match` sulle varianti di `Expr`.
- **Property testing**: invarianti di andata e ritorno (round-trip).

## Prossimi passi {#next}

- **[Tutorial sulle strutture dati verificate](/it/docs/tutorials/verified-data-structure)** —
  annota questo parser con invarianti (ad es. `AST size ≤ input length`).
- Estendi la grammatica con variabili, `let`, funzioni: avrai bisogno
  di un `ParserCtx` per propagare lo stato. È la porta d'accesso a un
  vero compilatore.

## Vedi anche {#see-also}

- **[Pattern](/it/docs/language/patterns)** — il pattern matching usato
  in `eval` e nella gestione degli errori.
- **[base → Maybe](/it/docs/stdlib/base#maybe-optional-value)** —
  l'operatore `?` dà il meglio di sé nel parsing a combinatori.
