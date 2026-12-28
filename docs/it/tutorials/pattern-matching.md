---
sidebar_position: 12
title: Pattern Matching
description: Crea un piccolo interprete per un linguaggio di espressioni e osserva ogni forma di pattern in azione.
locale: "it"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/it/docs/tutorials/pattern-matching"
---

# Tutorial: Pattern Matching {#tutorial-pattern-matching}

Il sistema di pattern di Verum è una delle sue caratteristiche più
espressive. Questo tutorial ti guida nella **costruzione di un minuscolo
interprete in stile Scheme** — lexer, parser e valutatore — in modo che
ogni forma di pattern appaia nel proprio contesto d'uso, anziché come
esempio isolato.

**Tempo: 30 minuti.**

**Prerequisiti:** [Hello, World](/it/docs/getting-started/hello-world).

## Configurazione del progetto {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Costruisci il lexer, il parser e il valutatore passo dopo passo in `src/main.vr`, e verifica man mano con `verum run --interp src/main.vr`.

## Passo 0 — Il linguaggio che interpreteremo {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" se x < 0 altrimenti "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; una funzione
```

Un minuscolo linguaggio a S-espressioni con interi, stringhe, simboli,
liste e lambda.

## Passo 1 — Il tipo token (or-pattern, pattern di variante) {#step-1-the-token-type-or-patterns-variant-patterns}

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

I **pattern di variante** destrutturano i tipi somma. `Token.IntTok(n)`
corrisponde alla variante `IntTok` e associa il suo payload intero a `n`.

Quando un `match` seleziona un valore contenente un riferimento, il
riferimento mantiene il proprio lifetime originale. Una funzione può
restituire quel valore quando ogni ramo che ritorna ricava i propri
riferimenti da dati che sopravvivono alla chiamata. Un riferimento a una
variabile locale in uno qualsiasi di tali rami impedisce al valore di
sfuggire (escape).

## Passo 2 — Il lexer (pattern di intervallo, guardie) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Or-pattern — spazi bianchi ASCII:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Pattern di intervallo — inizio di cifra decimale:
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

            // Guardia — qualsiasi carattere simbolo diverso da uno spazio bianco:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Wildcard — salta ogni altro spazio bianco Unicode:
            _ => continue,
        }
    }
    tokens
}
```

Gli **or-pattern** (`' ' | '\t' | '\n' | '\r'`) riconoscono uno
qualsiasi tra più letterali. I **pattern di intervallo** (`'0'..='9'`)
riconoscono qualsiasi carattere in un intervallo inclusivo. Le
**guardie** (`c if !c.is_whitespace()`) verificano un predicato sulla
variabile già associata. I **wildcard** (`_`) riconoscono tutto ciò che
rimane.

## Passo 3 — L'AST (variante ricorsiva) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // ricorsivo tramite Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` è ricorsivo; `Heap<T>` spezza il ciclo per il
calcolo della dimensione.

## Passo 4 — Il parser (pattern di slice, pattern annidati) {#step-4-the-parser-slice-patterns-nested-patterns}

Prima, un cursore sulla lista di token:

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
        Token.RParen    => Maybe.None,       // inatteso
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

**`match tokens.next()?`** — `?` propaga `Maybe.None`.

## Passo 5 — Il valutatore (pattern di record, binding `@`) {#step-5-the-evaluator-record-patterns-binding}

Definisci la rappresentazione dei valori a runtime e l'ambiente lessicale:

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

Ora implementa il valutatore e i suoi helper per le forme speciali:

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

        // Pattern di slice — il primo elemento seleziona la forma:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Forma speciale: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Forma speciale: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // Forma speciale: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // Forma speciale: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // Forma speciale: (lambda (x ...) body)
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

            // Chiamata di funzione:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // Pattern di record — corrispondenza sui campi di Lambda:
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

**Pattern di slice**: `[op, rest @ ..]` associa il primo elemento a `op`
e gli elementi restanti come una slice chiamata `rest`. **`rest @ ..`** è
la forma di binding `@` — assegna un nome al resto `..` altrimenti
anonimo (Verum accetta anche la forma abbreviata `[op, ..rest]`).

**Pattern di record**: `Expr.Lambda { params, body }` destruttura i
campi della variante record.

## Passo 6 — L'operatore `is` e i pattern di test di tipo {#step-6-the-is-operator-and-type-test-patterns}

L'operatore `is` di Verum è un modo compatto per testare un pattern
senza scrivere un `match` completo:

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

Usa `is` per i controlli di pattern booleani (i binding introdotti
all'interno di un pattern `is` non si propagano oltre `&&` al di fuori
delle condizioni `if`/`while` — usa `if let` o `match` quando ti serve
il payload destrutturato).

E i pattern di test di tipo restringono un valore in base al suo tipo a tempo di compilazione:

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v ristretto a Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Passo 7 — `if let` e `while let` {#step-7-if-let-and-while-let}

Per test su singole varianti:

```verum
// Destruttura in caso di corrispondenza:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Cicla finché c'è corrispondenza:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Concatena con && per controlli su più binding:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Un binding `ref` prende in prestito il payload selezionato per l'uso
nel ramo positivo. Usa `ref mut` quando il soggetto consente scritture.
Ogni guardia in una catena vede i binding delle guardie precedenti
andate a buon fine. Se una guardia fallisce, l'esecuzione entra
nell'`else` con i binding esterni ed eventuali spostamenti (move) già
eseguiti durante la valutazione delle guardie.

## Passo 8 — `let else` per binding confutabili {#step-8-let-else-for-refutable-bindings}

Quando un pattern **deve** corrispondere altrimenti la funzione non può
proseguire:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Qui sotto sappiamo di avere esattamente 4 elementi, associati a cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` richiede che il blocco `else` **diverga** (`return`,
`panic`, `continue`, `break`).

## Passo 9 — Pattern attivi {#step-9-active-patterns}

Pattern definiti dall'utente:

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

Consulta [language/active-patterns](/it/docs/language/active-patterns)
per la descrizione completa dei pattern attivi.

## Passo 10 — Esaustività {#step-10-exhaustiveness}

Per questo tipo somma, il compilatore verifica che il `match` copra
ogni variante. Rimuovi un ramo:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // manca Token.SymTok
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

## Cosa hai costruito {#what-you-built}

Un piccolo interprete che esercita ogni forma di pattern:

- **Pattern di variante**: `Token.IntTok(n)`.
- **Or-pattern**: `' ' | '\t' | '\n' | '\r'`.
- **Pattern di intervallo**: `'0'..='9'`.
- **Guardie**: `c if !c.is_whitespace()`.
- **Wildcard**: `_`.
- **Pattern di slice**: `[op, rest @ ..]`.
- **Pattern di record**: `Expr.Lambda { params, body }`.
- **Binding `@`**: `rest @ ..`.
- **Pattern di test di tipo**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Catene `if let`**: `if let A = x && let B = y && …`.
- **Pattern attivi**: `Even()`, `Even_Positive()`.

## Dove andare dopo {#where-to-go-next}

- **[language/patterns](/it/docs/language/patterns)** — la grammatica
  normativa dei pattern.
- **[language/active-patterns](/it/docs/language/active-patterns)** —
  matcher di pattern definiti dall'utente.
- **[language/destructuring](/it/docs/language/destructuring)** —
  destrutturazione in `let`, assegnamenti e parametri.
- **[tutorials/parser](/it/docs/tutorials/parser)** — parser a
  combinatori più ampio (il passo successivo naturale).
