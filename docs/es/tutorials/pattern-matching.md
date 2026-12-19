---
sidebar_position: 12
title: Coincidencia de patrones
description: Construye un pequeño intérprete de lenguaje de expresiones para ver en acción cada forma de patrón.
locale: "es"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "49008b275a75c969"
slug: "/es/docs/tutorials/pattern-matching"
---

# Tutorial: Coincidencia de patrones {#tutorial-pattern-matching}

El sistema de patrones de Verum es una de sus características más expresivas. Este
tutorial te guía en la **construcción de un pequeño intérprete similar a Scheme**
— un analizador léxico, un analizador sintáctico y un evaluador — para que cada forma de patrón aparezca en
contexto, y no como un ejemplo aislado.

**Tiempo: 30 minutos.**

**Prerrequisitos:** [Hola, mundo](/es/docs/getting-started/hello-world).

## Paso 0 — El lenguaje que interpretaremos {#step-0-the-language-we-ll-interpret}

```
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" si x < 0, si no "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; una función
```

Un pequeño lenguaje de expresiones simbólicas con enteros, cadenas, símbolos, listas
y lambdas.

## Paso 1 — El tipo token (patrones disyuntivos, patrones de variante) {#step-1-the-token-type-or-patterns-variant-patterns}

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

Los **patrones de variante** desestructuran tipos suma. `Token.IntTok(n)` coincide
con la variante `IntTok` y vincula su carga entera a `n`.

Cuando un `match` selecciona un valor que contiene una referencia, la referencia conserva
su duración de vida original. Una función puede devolver ese valor cuando cada rama que retorna
toma sus referencias de datos que sobreviven a la llamada. Una referencia a una
variable local en cualquiera de esas ramas impide que el valor escape.

## Paso 2 — El analizador léxico (patrones de rango, guardas) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Patrón de rango — cualquier espacio en blanco:
            ' ' | '\t' | '\n' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Guarda — inicio numérico:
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

            // Caso por defecto — un símbolo:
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

Los **patrones disyuntivos** (`' ' | '\t' | '\n'`) coinciden con cualquiera de varios literales.
Las **guardas** (`c if c.is_digit()`) evalúan un predicado sobre la variable ya
vinculada. El **comodín** (`_`) coincide con cualquier cosa.

## Paso 3 — El AST (variante recursiva) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursivo mediante Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` es recursivo; `Heap<T>` rompe el ciclo para el
cálculo de tamaño.

## Paso 4 — El analizador sintáctico (patrones de porción, patrones anidados) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // inesperado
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

**`match tokens.next()?`** — `?` propaga `Maybe.None`.

## Paso 5 — El evaluador (patrones de registro, vinculación `@`) {#step-5-the-evaluator-record-patterns-binding}

```verum
fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Patrón de porción — el primer elemento elige la forma:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Forma especial: (+ a b c ...)
            [op, rest @ ..] if op.as_symbol() == "+" => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum<Int>()
                    |> Value.Int
            }

            // Forma especial: (if cond then else)
            [op, cond, t, f] if op.as_symbol() == "if" => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Forma especial: (let ((x 1) (y 2)) body)
            [op, bindings, body] if op.as_symbol() == "let" => {
                eval_let(bindings, body, env)
            }

            // Llamada a función:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Patrón de registro — coincide con los campos de Lambda:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Patrones de porción**: `[op, rest @ ..]` vincula el primer elemento a `op`
y el resto como una porción llamada `rest`. **`rest @ ..`** es la forma de
vinculación `@`: asigna un nombre al resto `..` que de otro modo sería anónimo.

**Patrones de registro**: `Expr.Lambda { params, body }` desestructura los
campos de la variante de registro.

## Paso 6 — El operador `is` y los patrones de comprobación de tipo {#step-6-the-is-operator-and-type-test-patterns}

El operador `is` de Verum es una forma compacta de comprobar un patrón sin un
`match` completo:

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

Y patrones de comprobación de tipo:

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v refinado a &Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Paso 7 — `if let` y `while let` {#step-7-if-let-and-while-let}

Para comprobaciones de una sola variante:

```verum
// Desestructurar si hay coincidencia:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Bucle mientras haya coincidencia:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Encadenar con && para comprobaciones con múltiples vinculaciones:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Una vinculación `ref` toma prestada la carga seleccionada para usarla en la rama exitosa. Usa `ref mut` cuando el sujeto permita escrituras. Cada guarda en una cadena ve las vinculaciones de las guardas exitosas anteriores. Si una guarda falla, la ejecución entra en `else` con las vinculaciones externas y cualquier movimiento ya realizado al evaluar las guardas.

## Paso 8 — `let else` para vinculaciones refutables {#step-8-let-else-for-refutable-bindings}

Cuando un patrón **debe** coincidir o la función no puede continuar:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // A continuación, sabemos que tenemos exactamente 4 elementos, vinculados como cond/t/f.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else` exige que el bloque `else` **diverja** (`return`, `panic`,
`continue`, `break`).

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

Consulta [language/active-patterns](/es/docs/language/active-patterns) para
conocer la historia completa de los patrones activos.

## Paso 10 — Exhaustividad {#step-10-exhaustiveness}

Para este tipo suma, el compilador comprueba que el `match` cubra cada variante. Elimina una rama:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // falta Token.SymTok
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

## Lo que construiste {#what-you-built}

Un pequeño intérprete que ejercita cada forma de patrón:

- **Patrones de variante**: `Token.IntTok(n)`.
- **Patrones disyuntivos**: `' ' | '\t' | '\n'`.
- **Patrones de rango**: coincidencias de rango literal.
- **Guardas**: `c if c.is_digit()`.
- **Comodines**: `_`.
- **Patrones de porción**: `[head, tail @ ..]`.
- **Patrones de registro**: `Expr.Lambda { params, body }`.
- **Vinculación `@`**: `rest @ ..`.
- **Patrones de comprobación de tipo**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Cadenas `if let`**: `if let A = x && let B = y && …`.
- **Patrones activos**: `Even()`, `Even_Positive()`.

## A dónde ir después {#where-to-go-next}

- **[language/patterns](/es/docs/language/patterns)** — la gramática
  normativa de patrones.
- **[language/active-patterns](/es/docs/language/active-patterns)** —
  comparadores de patrones definidos por el usuario.
- **[language/destructuring](/es/docs/language/destructuring)** —
  desestructuración en `let`, asignación y parámetros.
- **[tutorials/parser](/es/docs/tutorials/parser)** — un analizador sintáctico
  con combinadores más grande (el siguiente paso natural).
