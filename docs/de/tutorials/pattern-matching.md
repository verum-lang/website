---
sidebar_position: 12
title: Pattern Matching
description: "Bauen Sie einen kleinen Interpreter für eine Ausdruckssprache, um jede Musterform in Aktion zu sehen."
locale: "de"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/de/docs/tutorials/pattern-matching"
---

# Tutorial: Pattern Matching {#tutorial-pattern-matching}

Das Mustersystem von Verum gehört zu seinen ausdrucksstärksten Merkmalen. Dieses Tutorial führt Sie Schritt für Schritt durch den **Bau eines kleinen Scheme-ähnlichen Interpreters** — bestehend aus Lexer, Parser und Evaluator —, sodass jede Musterform im Zusammenhang statt isoliert auftritt.

**Zeitaufwand: 30 Minuten.**

**Voraussetzungen:** [Hallo Welt](/de/docs/getting-started/hello-world).

## Projekteinrichtung {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Erstellen Sie Lexer, Parser und Evaluator Schritt für Schritt in `src/main.vr` und testen Sie zwischendurch laufend mit `verum run --interp src/main.vr`.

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
@derive(Clone, PartialEq, Eq)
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
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` ist rekursiv; `Heap<T>` durchbricht den Zyklus für die Größenberechnung.

## Schritt 4 — Der Parser (Slice-Muster, verschachtelte Muster) {#step-4-the-parser-slice-patterns-nested-patterns}

Zunächst ein Cursor über die Token-Liste:

```verum
type TokenCursor is {
    tokens: List<Token>,
    pos:    Int,
};

implement TokenCursor {
    fn new(tokens: List<Token>) -> Self {
        Self { tokens, pos: 0 }
    }

    fn peek(&self) -> Maybe<Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Maybe<Token> {
        if self.pos >= self.tokens.len() {
            return Maybe.None;
        }
        let tok = self.tokens[self.pos].clone();
        self.pos += 1;
        Maybe.Some(tok)
    }
}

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
        if t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?` propagiert `Maybe.None`.

## Schritt 5 — Der Evaluator (Record-Muster, `@`-Bindung) {#step-5-the-evaluator-record-patterns-binding}

Definieren Sie die Laufzeit-Wertrepräsentation und die lexikalische Umgebung:

```verum
@derive(Clone)
type Value is
    | Int(Int)
    | Str(Text)
    | Nil
    | Function {
        params:       List<Text>,
        body:         Heap<Expr>,
        captured_env: Map<Text, Value>,
    };

implement Value {
    fn as_int(&self) -> Int {
        match self {
            Value.Int(n) => *n,
            _            => panic("expected Int value"),
        }
    }

    fn is_truthy(&self) -> Bool {
        match self {
            Value.Nil    => false,
            Value.Int(0) => false,
            _            => true,
        }
    }
}

type Env is {
    bindings: Map<Text, Value>,
};

implement Env {
    fn new() -> Self {
        Self { bindings: Map.new() }
    }

    fn from_map(bindings: Map<Text, Value>) -> Self {
        Self { bindings }
    }

    fn lookup(&self, name: &Text) -> Maybe<Value> {
        self.bindings.get(name.clone())
    }

    fn define(&mut self, name: Text, value: Value) {
        self.bindings.insert(name, value);
    }

    fn snapshot(&self) -> Map<Text, Value> {
        self.bindings.clone()
    }
}
```

Implementieren Sie nun den Evaluator und seine Hilfsfunktionen für Spezialformen:

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
    }
}

fn eval_let(bindings: &Expr, body: &Expr, env: &mut Env) -> Value {
    let mut local = Env.from_map(env.snapshot());
    if let Expr.List(pairs) = bindings {
        for pair in pairs.iter() {
            if let Expr.List(kv) = &**pair {
                if let [name_expr, val_expr] = kv.as_slice() {
                    if let Expr.Symbol(name) = &**name_expr {
                        let val = eval(&**val_expr, &mut local);
                        local.define(name.clone(), val);
                    }
                }
            }
        }
    }
    eval(body, &mut local)
}

fn eval_call(func: &Expr, args: &[Heap<Expr>], env: &mut Env) -> Value {
    match eval(func, env) {
        Value.Function { params, body, captured_env } => {
            let mut call_env = Env.from_map(captured_env);
            let mut i = 0;
            while i < params.len() && i < args.len() {
                let arg_val = eval(&**args[i], env);
                call_env.define(params[i].clone(), arg_val);
                i += 1;
            }
            eval(&*body, &mut call_env)
        }
        _ => panic("attempted to call a non-function value"),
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
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Special form: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // Special form: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // Special form: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // Special form: (lambda (x ...) body)
            [op, param_list, body] if is_symbol(op, &"lambda") => {
                let mut params = List.new();
                if let Expr.List(ps) = &**param_list {
                    for p in ps.iter() {
                        if let Expr.Symbol(name) = &**p {
                            params.push(name.clone());
                        }
                    }
                }
                Value.Function {
                    params,
                    body: body.clone(),
                    captured_env: env.snapshot(),
                }
            }

            // Function call:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // Record pattern — match on Lambda fields:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}

fn main() {
    let source = "(let ((x 5) (y 10)) (* x y))";
    let mut cursor = TokenCursor.new(lex(&source));
    let ast = parse(&mut cursor).unwrap();
    let mut env = Env.new();
    let result = eval(&ast, &mut env);
    print(f"result = {result.as_int()}");    // result = 50
}
```

**Slice-Muster**: `[op, rest @ ..]` bindet das erste Element an `op` und den Rest als Slice namens `rest`. **`rest @ ..`** ist die `@`-Bindungsform — sie gibt dem ansonsten anonymen Rest `..` einen Namen (Verum akzeptiert außerdem die Kurzform `[op, ..rest]`).

**Record-Muster**: `Expr.Lambda { params, body }` destrukturiert die Felder der Record-Variante.

## Schritt 6 — Der `is`-Operator und Typtest-Muster {#step-6-the-is-operator-and-type-test-patterns}

Verums `is`-Operator prüft ein Muster kompakt ohne vollständiges `match`:

```verum
fn is_special_form(e: &Expr) -> Bool {
    if let Expr.List(items) = e {
        if items.len() > 0 {
            if let Expr.Symbol(name) = &*items[0] {
                return name is "if" | "let" | "lambda" | "+";
            }
        }
    }
    false
}
```

Verwenden Sie `is` für boolesche Musterprüfungen (Bindungen, die innerhalb
eines `is`-Musters eingeführt werden, propagieren außerhalb von `if`/`while`-Bedingungen
nicht über `&&` hinweg — verwenden Sie `if let` oder `match`, wenn Sie die
destrukturierte Nutzlast benötigen).

Und Typtest-Muster grenzen einen Wert anhand seines Kompilierzeit-Typs ein:

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v narrowed to Int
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
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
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
