---
sidebar_position: 12
title: Coincidencia de patrones
description: "Construye un pequeño intérprete de un lenguaje de expresiones para ver cada forma de patrón en acción."
locale: "es"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/es/docs/tutorials/pattern-matching"
---

# Tutorial: Coincidencia de patrones {#tutorial-pattern-matching}

El sistema de patrones de Verum es una de sus características más expresivas. Este tutorial te guía por **la construcción de un pequeño intérprete parecido a Scheme** — analizador léxico, analizador sintáctico y evaluador — para que cada forma de patrón aparezca en contexto y no como un ejemplo aislado.

**Tiempo: 30 minutos.**

**Requisitos previos:** [Hola, mundo](/es/docs/getting-started/hello-world).

## Configuración del proyecto {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Construye el analizador léxico, el analizador sintáctico y el evaluador paso a paso en `src/main.vr`, y ve probando sobre la marcha con `verum run --interp src/main.vr`.

## Paso 0 — El lenguaje que vamos a interpretar {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

Un pequeño lenguaje de s-expresiones con enteros, cadenas, símbolos, listas y lambdas.

## Paso 1 — El tipo de token (patrones disyuntivos, patrones de variante) {#step-1-the-token-type-or-patterns-variant-patterns}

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

Los **patrones de variante** desestructuran tipos suma. `Token.IntTok(n)` coincide con la variante `IntTok` y enlaza su carga entera a `n`.

Cuando un `match` selecciona un valor que contiene una referencia, esta conserva su tiempo de vida original. Una función puede devolver ese valor si todas las ramas que retornan toman sus referencias de datos que sobreviven a la llamada. Una referencia a una variable local en cualquiera de esas ramas impide que el valor escape.

## Paso 2 — El analizador léxico (patrones de rango, guardas) {#step-2-the-lexer-range-patterns-guards}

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

Los **patrones disyuntivos** (`' ' | '\t' | '\n' | '\r'`) coinciden con cualquiera de varios literales. Los **patrones de rango** (`'0'..='9'`) coinciden con cualquier carácter en un rango inclusivo. Las **guardas** (`c if !c.is_whitespace()`) comprueban un predicado sobre la variable ya enlazada. El **comodín** (`_`) coincide con cualquier otro valor.

## Paso 3 — El AST (variante recursiva) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursive via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` es recursivo; `Heap<T>` rompe el ciclo para el cálculo del tamaño.

## Paso 4 — El analizador sintáctico (patrones de slice, patrones anidados) {#step-4-the-parser-slice-patterns-nested-patterns}

Primero, un cursor sobre la lista de tokens:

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

**`match tokens.next()?`** — `?` propaga `Maybe.None`.

## Paso 5 — El evaluador (patrones de registro, enlace `@`) {#step-5-the-evaluator-record-patterns-binding}

Define la representación de valores en tiempo de ejecución y el entorno léxico:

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

Ahora implementa el evaluador y sus auxiliares para formas especiales:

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

**Patrones de slice**: `[op, rest @ ..]` enlaza el primer elemento a `op` y el resto como un slice llamado `rest`. **`rest @ ..`** es la forma de enlace con `@` — da un nombre al resto anónimo `..` (Verum también acepta la abreviatura `[op, ..rest]`).

**Patrones de registro**: `Expr.Lambda { params, body }` desestructura los campos de la variante de registro.

## Paso 6 — El operador `is` y los patrones de comprobación de tipo {#step-6-the-is-operator-and-type-test-patterns}

El operador `is` de Verum permite probar un patrón de forma compacta sin un `match` completo:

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

Usa `is` para comprobaciones de patrones booleanas (los enlaces introducidos dentro
de un patrón `is` no se propagan a través de `&&` fuera de condiciones `if`/`while` —
usa `if let` o `match` cuando necesites la carga útil desestructurada).

Y los patrones de comprobación de tipo restringen un valor por su tipo en tiempo de compilación:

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

## Paso 7 — `if let` y `while let` {#step-7-if-let-and-while-let}

Para comprobaciones de una sola variante:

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

Un enlace `ref` toma prestada la carga seleccionada para usarla en la rama exitosa. Usa `ref mut` cuando el sujeto permite escrituras. Cada guarda en una cadena ve los enlaces de las guardas previas que tuvieron éxito. Si una guarda falla, la ejecución entra en `else` con los enlaces externos y cualquier movimiento ya realizado durante la evaluación de las guardas.

## Paso 8 — `let else` para enlaces refutables {#step-8-let-else-for-refutable-bindings}

Cuando un patrón **debe** coincidir o la función no puede continuar:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Below, we know we have exactly 4 elements, bound as cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` exige que el bloque `else` **diverja** (`return`, `panic`, `continue`, `break`).

## Paso 9 — Patrones activos {#step-9-active-patterns}

Patrones definidos por el usuario:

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

Consulta [language/active-patterns](/es/docs/language/active-patterns) para conocer a fondo los patrones activos.

## Paso 10 — Exhaustividad {#step-10-exhaustiveness}

Para este tipo suma, el compilador comprueba que el `match` cubra todas las variantes. Elimina una rama:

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

## Lo que construiste {#what-you-built}

Un pequeño intérprete que ejercita cada forma de patrón:

- **Patrones de variante**: `Token.IntTok(n)`.
- **Patrones disyuntivos**: `' ' | '\t' | '\n' | '\r'`.
- **Patrones de rango**: `'0'..='9'`.
- **Guardas**: `c if !c.is_whitespace()`.
- **Comodines**: `_`.
- **Patrones de slice**: `[op, rest @ ..]`.
- **Patrones de registro**: `Expr.Lambda { params, body }`.
- **Enlace `@`**: `rest @ ..`.
- **Patrones de comprobación de tipo**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Cadenas `if let`**: `if let A = x && let B = y && …`.
- **Patrones activos**: `Even()`, `Even_Positive()`.

## Dónde ir a continuación {#where-to-go-next}

- **[language/patterns](/es/docs/language/patterns)** — la gramática normativa de patrones.
- **[language/active-patterns](/es/docs/language/active-patterns)** — emparejadores de patrones definidos por el usuario.
- **[language/destructuring](/es/docs/language/destructuring)** — desestructuración en `let`, asignaciones y parámetros.
- **[tutorials/parser](/es/docs/tutorials/parser)** — un analizador por combinadores más completo como siguiente paso.
