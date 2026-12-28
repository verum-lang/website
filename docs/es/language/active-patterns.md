---
sidebar_position: 33
title: Patrones activos
description: Patrones definidos por el usuario al estilo de F# — totales, parciales y parametrizados.
locale: "es"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/es/docs/language/active-patterns"
---

# Patrones activos {#active-patterns}

Un **patrón activo** es una rama de coincidencia definida por el usuario. Tiene la apariencia y el comportamiento
de un patrón constructor, pero la lógica de coincidencia es el cuerpo de una función
ordinaria — lo que significa que el evaluador del patrón puede calcular, analizar o inspeccionar la entrada
antes de decidir si coincide (y de qué manera).

Esta página documenta:

- Cómo **declarar** un patrón activo (`pattern …`).
- Cómo **usar** uno en ramas de `match`.
- La diferencia entre patrones **totales** y **parciales**.
- Combinadores de patrones (`&`, `|`).

## Inicio rápido {#quick-start}

Ejecuta hoy mismo un clasificador total de tipo suma para modelar vistas de patrones personalizadas de forma limpia en Verum ejecutable:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Un primer ejemplo {#a-first-example}

El patrón idiomático de «números pares» al estilo de F#:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

La declaración `pattern Even(n: Int) -> Bool = n % 2 == 0;` se lee así:
*«`Even` es un patrón que toma un `Int` y coincide cuando `n % 2 == 0`».*

En la rama de `match`, `Even()` no lleva argumentos entre paréntesis porque
`n` es el propio sujeto de la coincidencia. Los paréntesis vacíos señalan que
se trata de un patrón **total** — siempre alcanza una decisión de sí o no y
no extrae subvalores.

## Gramática de declaración {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* parámetros para el patrón *)
pattern_params      = [ param , { ',' , param } ] ;  (* el sujeto o los sujetos de la coincidencia *)
```

El **tipo de resultado** del patrón determina su categoría:

| Tipo de resultado | Clase   | Significado                                     |
|-------------------|---------|-------------------------------------------------|
| `Bool`            | Total   | ¿Coincide el sujeto? Sin extracción.            |
| `Maybe<T>`        | Parcial | Si el sujeto coincide, extrae un `T`.           |

## Patrones totales {#total-patterns}

Devuelven `Bool`. Úsalos para comprobar una condición como patrón:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

Combinados con el operador AND de patrones `&`, se componen:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` coincide cuando **ambos** patrones coinciden. A diferencia de `|` (patrón O),
`&` no introduce ninguna bifurcación; pasa el mismo sujeto a través de
dos condiciones.

## Patrones parametrizados {#parameterised-patterns}

Un patrón puede tomar **parámetros de patrón** — valores proporcionados en el
sitio de la coincidencia — además del sujeto de la coincidencia. La gramática utiliza dos
grupos entre paréntesis:

```verum
//                parámetros del patrón     sujeto de la coincidencia
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

El **primer** grupo entre paréntesis corresponde a los parámetros del patrón;
el **segundo** es el sujeto de la coincidencia. Los patrones parametrizados totales
siempre usan paréntesis dobles en las ramas de `match`: `InRange(0, 100)()`.

:::caution{title="Los parámetros de patrón se analizan sintácticamente pero aún no están conectados a la verificación de tipos"}

El analizador sintáctico acepta la sintaxis parametrizada de dos grupos (`pattern Name(p: T)(subject: U)`),
pero actualmente descarta el primer grupo de parámetros al construir `PatternDecl`,
y `verum_types` registra únicamente los parámetros del sujeto de la coincidencia. Hasta que la
vinculación de parámetros se conecte en la verificación y la reducción (*lowering*), utiliza patrones
activos totales/parciales sin parámetros o guardas `if` de `match` para predicados parametrizados por valor.

:::

## Patrones parciales {#partial-patterns}

Un patrón que devuelve `Maybe<T>` es **parcial**: al coincidir, produce
un `T` que la rama de `match` puede vincular:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Los segundos paréntesis `(n)` contienen un **patrón de vinculación** — un patrón
ordinario que vincula lo que haya extraído el patrón parcial.

Los patrones parciales parametrizados funcionan de la misma manera:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

O la forma compacta sin parámetros:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Uso de patrones en posiciones anidadas {#using-patterns-in-nested-positions}

Los patrones activos aparecen **en cualquier lugar donde pueda aparecer un patrón** — no solo
en el nivel superior de `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Se componen con desestructuración, `let else`, cadenas if-let y
patrones de flujo.

## Interacción con guardas {#interaction-with-guards}

Los patrones activos reemplazan la mayoría de los usos de guardas `if` en ramas de `match`. Ambas
formas son intercambiables, pero expresan intenciones distintas:

```verum
// Forma con guarda: la condición es ad hoc, local a esta rama.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Forma con patrón activo: la condición tiene nombre, es reutilizable y composicional.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Prefiere los patrones activos cuando la condición sea reutilizable o aparezca en
múltiples sitios; prefiere las guardas para comprobaciones puntuales.

## Visibilidad {#visibility}

Un `public pattern` se exporta como cualquier otro elemento de nivel superior.
Los patrones privados son locales al módulo. Los patrones activos son siempre
declaraciones de nivel superior — los bloques `implement` admiten funciones,
tipos asociados, constantes y cláusulas de prueba, no elementos `pattern` — por
lo que un patrón asociado a un tipo genérico declara sus propios parámetros de
tipo:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Patrones genéricos {#generic-patterns}

Los patrones pueden ser genéricos sobre el tipo de su sujeto:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Los parámetros de tipo se declaran con la sintaxis genérica ordinaria
(paréntesis angulares).

## Exhaustividad {#exhaustiveness}

Los patrones activos son **opacos** para el verificador de exhaustividad — el
compilador no puede, en general, demostrar que un conjunto de patrones activos
cubre todos los casos. **Debes** incluir una rama comodín `_ =>` cuando
los patrones activos sean las únicas alternativas:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // requerido aunque Even y Odd cubran lógicamente Int
}
```

El cuerpo `unreachable()` se optimiza y elimina si el solucionador puede demostrar que las
ramas son completas dentro de una función `@verify(formal)` — consulta
[DSL de pruebas](/es/docs/language/proof-dsl).

## Hoja de referencia de declaraciones {#declaration-cheatsheet}

| Forma                                | Declaración                                                               | Uso en el sitio de coincidencia |
|--------------------------------------|---------------------------------------------------------------------------|---------------------------------|
| Total, sin parámetros                | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                        |
| Total, con parámetros                | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`             |
| Parcial, sin parámetros              | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`                    |
| Parcial, con parámetros              | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`            |
| Parcial genérico                     | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`                    |

## Gramática {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* total, sin parámetros *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* parcial, sin parámetros *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* con parámetros *)
```

## Véase también {#see-also}

- **[Patrones](/es/docs/language/patterns)** — la gramática completa de patrones.
- **[Desestructuración](/es/docs/language/destructuring)** — formas de patrones en vinculaciones.
- **[Literales etiquetados](/es/docs/language/tagged-literals)** — `rx#"..."`, la entrada
  natural para `RegexMatch`.
