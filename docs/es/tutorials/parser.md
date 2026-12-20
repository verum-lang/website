---
sidebar_position: 5
title: Escribe un analizador sintáctico desde cero
description: Análisis sintáctico basado en combinadores con porciones `&Text` y resultados con tipos de refinamiento.
locale: "es"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/es/docs/tutorials/parser"
---

# Escribe un analizador sintáctico desde cero {#write-a-parser-from-scratch}

**Tiempo: 45 minutos. Prerrequisitos: [Recorrido por el lenguaje](/es/docs/getting-started/tour),
[Patrones](/es/docs/language/patterns).**

Construiremos un analizador sintáctico para un pequeño lenguaje de expresiones:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

En el camino haremos lo siguiente:

- Representar el analizador sintáctico como un tipo de función `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Construir combinadores (`map`, `alt`, `seq`, `many`, `opt`).
- Usar tipos de refinamiento en el cursor para que «posición dentro de la entrada» sea
  siempre sólida.
- Añadir pruebas exhaustivas y un pequeño REPL.

## 1. Los tipos {#1-the-types}

`src/parser/types.vr`:

```verum
/// Un analizador sintáctico consume una porción a partir de `pos` y devuelve
/// `Some((value, new_pos))` o `None` (sin coincidencia en esta posición).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Nuestro AST.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Los errores de análisis llevan posición + mensaje.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Combinadores atómicos {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Coincide exactamente con un solo carácter.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Coincide con cualquier carácter que satisfaga el predicado.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Coincide con una secuencia de espacios en blanco (posiblemente vacía).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Coincide con una palabra clave específica (coincidencia exacta no vacía).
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

### Analizador de números {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Signo opcional
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Dígitos antes del punto decimal
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Punto decimal opcional + más dígitos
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

## 3. Combinadores de combinadores {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Transforma el valor analizado.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Prueba `a`; si falla, prueba `b` en la misma posición.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Secuencia: ejecuta `a`, luego `b` al final de `a`.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Secuencia, conservando solo el valor izquierdo.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Secuencia, conservando solo el valor derecho.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Cero o más.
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

/// Uno o más.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Opcional.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Rodea con un token y descarta los delimitadores.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Analiza `p` separado por `sep`, al menos una vez.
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

## 4. La gramática {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Expresión: term ((+|-) term)*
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

/// Término: factor ((*|/) factor)*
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

/// Factor: number | '(' expr ')'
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

/// Nivel superior: analiza toda la entrada; devuelve un error con posición si falla.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Consumir los espacios en blanco finales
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

## 5. Un evaluador para el AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL en `src/main.vr` {#6-repl-in-src-main-vr}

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

## 7. Pruebas {#7-tests}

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
        assert_eq(p("10 - 2 - 3"), 5.0);       // asociativo por la izquierda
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
        // Analiza un flotante formateado; espera obtenerlo de vuelta.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // Igual dentro del redondeo de punto flotante.
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. Ejecútalo {#8-run-it}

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

## Notas de diseño {#design-notes}

### ¿Por qué clausuras y no un protocolo? {#why-closures-not-a-trait}

Definimos `Parser<T>` como un tipo de función (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Esto nos da:
- Cero sobrecarga: cada combinador es simplemente una clausura.
- Componibilidad: los tipos de retorno son funciones simples, sin nada que
  envolver en un `Heap<dyn Parser>`.
- Sin malabares a nivel de tipos: los combinadores se componen mediante funciones
  genéricas comunes.

### ¿Por qué no rastrear `pos` con refinamientos? {#why-not-track-pos-with-refinements}

Podrías refinar `pos: Int { self <= input.len() }`: el solucionador
demuestra que los índices permanecen dentro de los límites, e `input[pos]` se vuelve
seguro sin comprobaciones en tiempo de ejecución. Por pedagogía lo omitimos aquí; para
analizadores sintácticos de producción vale la pena.

### ¿Por qué `Heap<Expr>` en variantes recursivas? {#why-heap-in-recursive-variants}

Los tipos suma son uniones etiquetadas; una variante que contuviera otro
`Expr` directamente tendría tamaño infinito. `Heap<Expr>` es la
indirección que rompe la recursión: exactamente una asignación en el heap
por cada nodo del AST.

### Mensajes de error {#error-messages}

Los analizadores sintácticos reales acumulan contexto de error (conjuntos esperados, posición
de error más lejana, código fuente formateado con un cursor). Esta versión
inicial es suficiente para un REPL; una mónada de seguimiento de errores al estilo
`combine` es el siguiente paso.

## Lo que aprendiste {#what-you-learned}

- **Combinadores de análisis sintáctico**: funciones de primera clase + genéricos + clausuras.
- **Forma recursiva de AST**: tipos suma + indirección con `Heap<T>`.
- **Intérprete basado en patrones**: `match` sobre variantes de `Expr`.
- **Pruebas basadas en propiedades**: invariantes de ida y vuelta.

## Siguiente {#next}

- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)** —
  anota este analizador con invariantes (p. ej., `tamaño del AST ≤ longitud de la entrada`).
- Amplía la gramática con variables, `let`, funciones — necesitarás
  un `ParserCtx` para pasar el estado. Esa es la puerta de entrada a un compilador real.

## Véase también {#see-also}

- **[Patrones](/es/docs/language/patterns)** — la coincidencia de patrones usada en
  `eval` y en el manejo de errores.
- **[base → Maybe](/es/docs/stdlib/base#maybe-optional-value)** —
  el operador `?` brilla en el análisis sintáctico por combinadores.
