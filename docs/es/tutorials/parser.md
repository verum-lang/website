---
sidebar_position: 5
title: Escribe un analizador sintáctico desde cero
description: Análisis sintáctico basado en combinadores con porciones &Text y resultados con tipos de refinamiento.
locale: "es"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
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

- Representar el analizador sintáctico como un tipo de función `fn(&Text, Int) -> Maybe<(T, Int)>`
  donde el cursor es un desplazamiento en bytes UTF-8.
- Construir combinadores (`map`, `alt`, `seq`, `many`, `opt`).
- Exportar una jerarquía limpia de módulos `parser`.
- Añadir pruebas unitarias y de propiedades bajo `tests/` y un pequeño REPL.

## 1. Los tipos y la raíz del módulo {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Un analizador sintáctico consume entrada a partir del desplazamiento en bytes UTF-8 `pos`
/// y devuelve `Maybe.Some((value, new_pos))` o `Maybe.None` si no hay coincidencia.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Nuestro AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Los errores de análisis llevan posición en bytes + descripción de lo esperado.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` reexporta la superficie pública del módulo `parser`:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Combinadores atómicos {#2-atomic-combinators}

`Text.len()` devuelve la longitud en bytes UTF-8, `Text.char_at(byte_pos)`
decodifica el escalar en un límite de byte UTF-8 (devolviendo `Maybe.None` al
final de la entrada o en mitad de un punto de código), `Char.len_utf8()` da su
anchura en bytes y `Text.slice(start, end)` corta por rango de bytes. Mantener
`pos` de forma consistente en bytes UTF-8 hace que todo combinador sea sólido
sobre cualquier entrada Unicode.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Coincide exactamente con un único carácter.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Coincide con cualquier carácter que satisfaga el predicado.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Coincide con una secuencia de espacios en blanco (posiblemente vacía).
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

/// Coincide con una palabra clave específica (coincidencia exacta no vacía).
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

### Analizador de números {#number-parser}

Añade `number` a `src/parser/atoms.vr`:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Signo opcional
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Dígitos antes del punto decimal
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Punto decimal opcional + más dígitos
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

## 3. Combinadores de combinadores {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Transforma el valor analizado.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Intenta `a`; si falla, intenta `b` en la misma posición.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Secuencia: ejecuta `a` y luego `b` donde terminó `a`.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Secuencia, conservando solo el valor izquierdo.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Secuencia, conservando solo el valor derecho.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Cero o más.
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

/// Uno o más.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Opcional.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Rodea con delimitadores y descarta el entorno.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Analiza `p` separado por `sep`, al menos una vez.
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

## 4. La gramática {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Expresión: term ((+|-) term)*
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

/// Término: factor ((*|/) factor)*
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

/// Factor: number | '(' expr ')'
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

/// Nivel superior: analiza toda la entrada; devuelve un error con posición en bytes si falla.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Consumir espacios en blanco finales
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

## 5. Un evaluador para el AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL en `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF o error de E/S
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

Para preguntas rápidas de una sola línea donde no necesites distinguir EOF
de una línea vacía, `core.io.stdio.read_line()` también ofrece un auxiliar
sin argumentos que devuelve `IoResult<Text>`.

## 7. Pruebas {#7-tests}

`verum test` descubre funciones `@test` y `@property` de nivel superior en
archivos bajo `tests/`. Coloca las pruebas del analizador en `tests/parser_test.vr`:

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // asociativo a la izquierda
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
    // Analiza un flotante finito renderizado; espera recuperarlo.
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
```

## 8. Ejecútalo {#8-run-it}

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

## Notas de diseño {#design-notes}

### ¿Por qué clausuras y no un protocolo? {#why-closures-not-a-protocol}

Definimos `Parser<T>` como un tipo de función (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Esto nos da:
- Cero sobrecarga: cada combinador es solo una clausura.
- Componible: los tipos de retorno son funciones simples, sin nada que envolver
  en un `Heap<dyn Parser>`.
- Sin malabarismos a nivel de tipos: los combinadores se componen mediante
  funciones genéricas ordinarias.

### ¿Por qué no rastrear `pos` con refinamientos? {#why-not-track-pos-with-refinements}

Podrías refinar `pos: Int { 0 <= self && self <= input.len() }`: el solucionador
demuestra que los índices permanecen dentro de los límites y las comprobaciones
de límites de `input.slice(...)` pueden descargarse estáticamente. Por razones
pedagógicas lo omitimos aquí; para analizadores en producción merece la pena.

### ¿Por qué `Heap<Expr>` en variantes recursivas? {#why-heap-in-recursive-variants}

Los tipos suma son uniones etiquetadas; una variante que contuviera otro
`Expr` directamente tendría tamaño infinito. `Heap<Expr>` es la indirección que
rompe la recursión: exactamente una asignación en montículo por nodo del AST.

### Mensajes de error {#error-messages}

Los analizadores reales acumulan contexto de error (conjuntos esperados,
posición de error más lejana, código fuente formateado con una marca). Esta
versión inicial basta para un REPL; el siguiente paso es un tipo de resultado de
combinador que acumule errores.

## Lo que aprendiste {#what-you-learned}

- **Combinadores de analizadores sintácticos**: funciones de primera clase + genéricos + clausuras.
- **Seguimiento de cursor sólido en UTF-8**: `Text.char_at`, `Char.len_utf8` y
  `Text.slice`.
- **Forma recursiva de AST**: tipos suma + indirección con `Heap<T>`.
- **Intérprete basado en patrones**: `match` sobre variantes de `Expr`.
- **Pruebas de propiedades**: invariantes de ida y vuelta bajo `tests/`.

## Siguiente {#next}

- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)** —
  anota este analizador con invariantes (p. ej. `tamaño del AST ≤ longitud de la entrada`).
- Amplía la gramática con variables, `let` y funciones: necesitarás un
  `ParserCtx` para encadenar el estado. Esa es la puerta de entrada a un
  compilador real.

## Véase también {#see-also}

- **[Patrones](/es/docs/language/patterns)** — el emparejamiento utilizado en
  `eval` y en la gestión de errores.
- **[base → Maybe](/es/docs/stdlib/base#maybe-optional-value)** —
  el operador `?` brilla en el análisis sintáctico con combinadores.
