---
sidebar_position: 12
title: Pattern Matching
description: "Bauen Sie einen kleinen Interpreter für eine Ausdruckssprache, um jede Musterform in Aktion zu sehen."
locale: "de"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "8e19dc3a242f136e"
slug: "/de/docs/tutorials/pattern-matching"
---

# Tutorial: Pattern Matching {#tutorial-pattern-matching}

Das Mustersystem von Verum gehört zu seinen ausdrucksstärksten Merkmalen. Dieses Tutorial führt Sie Schritt für Schritt durch den **Bau eines kleinen Scheme-ähnlichen Interpreters** — bestehend aus Lexer, Parser und Evaluator —, sodass jede Musterform im Zusammenhang statt isoliert auftritt.

**Zeitaufwand: 30 Minuten.**

**Voraussetzungen:** [Hallo Welt](/de/docs/getting-started/hello-world).

## Schritt 0 — Die Sprache, die wir interpretieren {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

Eine kleine S-Expression-Sprache mit Ganzzahlen, Zeichenketten, Symbolen, Listen und Lambdas.

## Schritt 1 — Der Token-Typ (Oder-Muster, Variantenmuster) {#step-1-the-token-type-or-patterns-variant-patterns}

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

**Variantenmuster** destrukturieren Summentypen. `Token.IntTok(n)` passt auf die Variante `IntTok` und bindet ihre Ganzzahl-Nutzlast an `n`.

Wenn ein `match` einen Wert auswählt, der eine Referenz enthält, behält die Referenz ihre ursprüngliche Lebensdauer. Eine Funktion kann diesen Wert zurückgeben, wenn jeder zurückgebende Zweig seine Referenzen aus Daten bezieht, die den Aufruf überleben. Eine Referenz auf eine lokale Variable in einem dieser Zweige verhindert, dass der Wert entkommen darf.

## Schritt 2 — Der Lexer (Bereichsmuster, Guards) {#step-2-the-lexer-range-patterns-guards}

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

**Oder-Muster** (`' ' | '\t' | '\n' | '\r'`) passen auf eines von mehreren Literalen. **Bereichsmuster** (`'0'..='9'`) passen auf jedes Zeichen in einem inklusiven Bereich. **Guards** (`c if !c.is_whitespace()`) prüfen ein Prädikat auf der bereits gebundenen Variablen. **Platzhalter** (`_`) fangen alles Übrige auf.

## Schritt 3 — Der AST (rekursive Variante) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` ist rekursiv; `Heap<T>` durchbricht den Zyklus für die Größenberechnung.

## Schritt 4 — Der Parser (Slice-Muster, verschachtelte Muster) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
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
        if *t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?` propagiert `Maybe.None`.

## Schritt 5 — Der Evaluator (Record-Muster, `@`-Bindung) {#step-5-the-evaluator-record-patterns-binding}

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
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
                    .map(|e| eval(&*e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Special form: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Special form: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(bindings, body, env)
            }

            // Function call:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Record pattern — match on Lambda fields:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Slice-Muster**: `[op, rest @ ..]` bindet das erste Element an `op` und den Rest als Slice namens `rest`. **`rest @ ..`** ist die `@`-Bindungsform — sie gibt dem ansonsten anonymen Rest `..` einen Namen (Verum akzeptiert außerdem die Kurzform `[op, ..rest]`).

**Record-Muster**: `Expr.Lambda { params, body }` destrukturiert die Felder der Record-Variante.

## Schritt 6 — Der `is`-Operator und Typtest-Muster {#step-6-the-is-operator-and-type-test-patterns}

Verums `is`-Operator prüft ein Muster kompakt ohne vollständiges `match`:

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

Und Typtest-Muster:

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v narrowed to &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Schritt 7 — `if let` und `while let` {#step-7-if-let-and-while-let}

Für Prüfungen einzelner Varianten:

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

Eine `ref`-Bindung leiht die ausgewählte Nutzlast für den Erfolgszweig aus. Verwenden Sie `ref mut`, wenn der Gegenstand Schreibzugriffe erlaubt. Jeder Guard in einer Kette sieht die Bindungen der vorangehenden erfolgreichen Guards. Schlägt ein Guard fehl, betritt die Ausführung den `else`-Zweig mit den äußeren Bindungen und allen Verschiebungen, die bei der Auswertung der Guards bereits stattgefunden haben.

## Schritt 8 — `let else` für widerlegbare Bindungen {#step-8-let-else-for-refutable-bindings}

Wenn ein Muster **passen muss** oder die Funktion nicht fortfahren kann:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` verlangt, dass der `else`-Block **divergiert** (`return`, `panic`, `continue`, `break`).

## Schritt 9 — Aktive Muster {#step-9-active-patterns}

Benutzerdefinierte Muster:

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

Siehe [language/active-patterns](/de/docs/language/active-patterns) für die vollständige Darstellung aktiver Muster.

## Schritt 10 — Vollständigkeit {#step-10-exhaustiveness}

Für diesen Summentyp prüft der Compiler, ob das `match` jede Variante abdeckt. Entfernen Sie einen Zweig:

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

## Was Sie gebaut haben {#what-you-built}

Einen kleinen Interpreter, der jede Musterform einsetzt:

- **Variantenmuster**: `Token.IntTok(n)`.
- **Oder-Muster**: `' ' | '\t' | '\n' | '\r'`.
- **Bereichsmuster**: `'0'..='9'`.
- **Guards**: `c if !c.is_whitespace()`.
- **Platzhalter**: `_`.
- **Slice-Muster**: `[op, rest @ ..]`.
- **Record-Muster**: `Expr.Lambda { params, body }`.
- **`@`-Bindung**: `rest @ ..`.
- **Typtest-Muster**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **If-let-Ketten**: `if let A = x && let B = y && …`.
- **Aktive Muster**: `Even()`, `Even_Positive()`.

## Wie es weitergeht {#where-to-go-next}

- **[language/patterns](/de/docs/language/patterns)** — die normative Mustergrammatik.
- **[language/active-patterns](/de/docs/language/active-patterns)** — benutzerdefinierte Muster-Matcher.
- **[language/destructuring](/de/docs/language/destructuring)** — Destrukturierung in `let`, Zuweisungen und Parametern.
- **[tutorials/parser](/de/docs/tutorials/parser)** — ein größerer Kombinator-Parser als nächster Schritt.
