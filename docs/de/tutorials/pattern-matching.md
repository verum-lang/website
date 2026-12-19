---
sidebar_position: 12
title: Pattern Matching
description: "Bauen Sie einen kleinen Interpreter für eine Ausdruckssprache, um jede Musterform in Aktion zu sehen."
locale: "de"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "49008b275a75c969"
slug: "/de/docs/tutorials/pattern-matching"
---

# Tutorial: Pattern Matching {#tutorial-pattern-matching}

Das Mustersystem von Verum ist eines seiner ausdrucksstärksten Merkmale. Dieses
Tutorial führt Sie durch den **Bau eines winzigen Scheme-ähnlichen Interpreters**
— eines Lexers, Parsers und Evaluators — sodass jede Musterform im
Kontext erscheint und nicht als isoliertes Beispiel.

**Zeitaufwand: 30 Minuten.**

**Voraussetzungen:** [Hallo Welt](/de/docs/getting-started/hello-world).

## Schritt 0 — Die Sprache, die wir interpretieren {#step-0-the-language-we-ll-interpret}

```
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" wenn x < 0, sonst "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; eine Funktion
```

Eine winzige S-Expression-Sprache mit Ganzzahlen, Zeichenketten, Symbolen, Listen
und Lambdas.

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

**Variantenmuster** destrukturieren Summentypen. `Token.IntTok(n)` matcht
die Variante `IntTok` und bindet ihre Ganzzahl-Nutzlast an `n`.

Wenn ein `match` einen Wert auswählt, der eine Referenz enthält, behält die Referenz
ihre ursprüngliche Lebensdauer. Eine Funktion kann diesen Wert zurückgeben, wenn jeder
zurückgebende Zweig seine Referenzen aus Daten bezieht, die den Aufruf überleben. Eine
Referenz auf eine lokale Variable in einem solchen Zweig verhindert, dass der Wert entweichen kann.

## Schritt 2 — Der Lexer (Bereichsmuster, Guards) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Bereichsmuster — beliebiger Whitespace:
            ' ' | '\t' | '\n' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Guard — numerischer Beginn:
            c if c.is_digit() => {
                let mut num_text = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_digit() { num_text.push(d); chars.next(); }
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

            // Standardfall — ein Symbol:
            _ => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }
        }
    }
    tokens
}
```

**Oder-Muster** (`' ' | '\t' | '\n'`) matchen jedes aus mehreren Literalen.
**Guards** (`c if c.is_digit()`) prüfen ein Prädikat auf der bereits
gebundenen Variable. **Platzhalter** (`_`) matcht alles.

## Schritt 3 — Der AST (rekursive Variante) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // rekursiv über Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` ist rekursiv; `Heap<T>` bricht den Zyklus für die
Größenberechnung auf.

## Schritt 4 — Der Parser (Slice-Muster, verschachtelte Muster) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // unerwartet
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
fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Slice-Muster — das erste Element bestimmt die Form:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Spezialform: (+ a b c ...)
            [op, rest @ ..] if op.as_symbol() == "+" => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum<Int>()
                    |> Value.Int
            }

            // Spezialform: (if cond then else)
            [op, cond, t, f] if op.as_symbol() == "if" => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Spezialform: (let ((x 1) (y 2)) body)
            [op, bindings, body] if op.as_symbol() == "let" => {
                eval_let(bindings, body, env)
            }

            // Funktionsaufruf:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Record-Muster — auf Lambda-Felder matchen:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Slice-Muster**: `[op, rest @ ..]` bindet das erste Element an `op`
und den Rest als Slice namens `rest`. **`rest @ ..`** ist die `@`-Bindungsform —
sie gibt dem sonst anonymen `..`-Rest einen Namen.

**Record-Muster**: `Expr.Lambda { params, body }` destrukturiert die
Felder der Record-Variante.

## Schritt 6 — Der `is`-Operator und Typtest-Muster {#step-6-the-is-operator-and-type-test-patterns}

Der `is`-Operator von Verum ist eine kompakte Möglichkeit, ein Muster ohne ein
vollständiges `match` zu prüfen:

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
        v is Int         => f"int {v}",       // v eingeengt auf &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Schritt 7 — `if let` und `while let` {#step-7-if-let-and-while-let}

Für Tests einzelner Varianten:

```verum
// Destrukturieren bei Treffer:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Schleife solange ein Treffer vorliegt:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Verkettung mit && für Prüfungen mehrerer Bindungen:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Eine `ref`-Bindung leiht die ausgewählte Nutzlast zur Verwendung im Erfolgszweig aus. Verwenden Sie `ref mut`, wenn das Subjekt Schreibzugriffe erlaubt. Jeder Guard in einer Kette sieht die Bindungen aus den vorhergehenden erfolgreichen Guards. Schlägt ein Guard fehl, wechselt die Ausführung in `else` mit den äußeren Bindungen und allen Moves, die bereits bei der Auswertung der Guards durchgeführt wurden.

## Schritt 8 — `let else` für widerlegbare Bindungen {#step-8-let-else-for-refutable-bindings}

Wenn ein Muster matchen **muss**, da die Funktion sonst nicht fortfahren kann:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Ab hier wissen wir, dass wir genau 4 Elemente haben, gebunden als cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` verlangt, dass der `else`-Block **divergiert** (`return`, `panic`,
`continue`, `break`).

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

Siehe [language/active-patterns](/de/docs/language/active-patterns) für die
vollständige Beschreibung aktiver Muster.

## Schritt 10 — Vollständigkeit {#step-10-exhaustiveness}

Bei diesem Summentyp prüft der Compiler, ob das `match` jede Variante abdeckt. Entfernen Sie einen Zweig:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // Token.SymTok fehlt
    }
}
```

```bash
$ verum check
error[E0601]: non-exhaustive patterns
  --> src/main.vr:3:11
   |
 3 |     match t {
   |           ^ pattern `Token.SymTok(_)` not covered
   |
help: add an arm for `Token.SymTok`, or use `_ =>` to catch remaining variants.
```

## Was Sie gebaut haben {#what-you-built}

Einen winzigen Interpreter, der jede Musterform einsetzt:

- **Variantenmuster**: `Token.IntTok(n)`.
- **Oder-Muster**: `' ' | '\t' | '\n'`.
- **Bereichsmuster**: wörtliche Bereichs-Treffer.
- **Guards**: `c if c.is_digit()`.
- **Platzhalter**: `_`.
- **Slice-Muster**: `[head, tail @ ..]`.
- **Record-Muster**: `Expr.Lambda { params, body }`.
- **`@`-Bindung**: `rest @ ..`.
- **Typtest-Muster**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **If-let-Ketten**: `if let A = x && let B = y && …`.
- **Aktive Muster**: `Even()`, `Even_Positive()`.

## Wie es weitergeht {#where-to-go-next}

- **[language/patterns](/de/docs/language/patterns)** — die normative
  Mustergrammatik.
- **[language/active-patterns](/de/docs/language/active-patterns)** —
  benutzerdefinierte Muster-Matcher.
- **[language/destructuring](/de/docs/language/destructuring)** —
  Destrukturierung in `let`, Zuweisungen und Parametern.
- **[tutorials/parser](/de/docs/tutorials/parser)** — größerer Kombinator-Parser
  (der naheliegende nächste Schritt).
