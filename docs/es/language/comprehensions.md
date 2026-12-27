---
sidebar_position: 26
title: Comprensiones
description: Comprensiones de listas, flujos, mapas, conjuntos y generadores con sintaxis de cláusulas unificada.
locale: "es"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/es/docs/language/comprehensions"
---

# Comprensiones {#comprehensions}

Verum tiene cinco formas de comprensión, todas compartiendo la misma gramática
de cláusulas. Lo único que cambia es el **contenedor** — lo que la
expresión produce.

| Forma                             | Sintaxis                               | Tipo de resultado                                         |
|-----------------------------------|----------------------------------------|-----------------------------------------------------------|
| Comprensión de lista              | `[expr for p in iter …]`               | `List<T>`                                                 |
| Comprensión de flujo              | `stream[expr for p in iter …]`         | `Stream<T>`                                               |
| Comprensión de mapa               | `{key: val for p in iter …}`           | `Map<K, V>`                                               |
| Comprensión de conjunto           | `set{expr for p in iter …}`            | `Set<T>`                                                  |
| Expresión generadora              | `gen{expr for p in iter …}`            | existencial `Iterator<T>` (`some I: Iterator<Item = T>`)  |

La gramática de cláusulas es compartida:

```text
for pattern in iterable         // extrae elementos
let pattern [: Type] = expr     // vincula un valor intermedio
if condition                    // filtra
```

Se puede encadenar cualquier número de cláusulas, en cualquier orden, después del primer `for`.

Una lista ansiosa, un arreglo fijo, un mapa o un conjunto pueden almacenar referencias. Cada referencia conserva el tiempo de vida del almacenamiento al que apunta, incluso cuando una cláusula `let` le da un nuevo nombre. Una función puede devolver referencias hacia una porción (*slice*) de entrada mientras el llamador mantenga viva esa porción. Una referencia a una variable local o a un valor por iteración expira cuando su propietario sale del ámbito.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Listas — `[expr for ... ]` {#lists-expr-for}

Una comprensión de lista se evalúa de forma ansiosa. Su resultado predeterminado es `List<T>`. Cuando el tipo esperado es un arreglo fijo, un rango semiabierto sin filtrar puede establecer su longitud exacta. Por ejemplo, `let sequence: [Int; 3] = [i for i in 1..4];` almacena 1, 2 y 3. Un rango `0..N` también coincide con `[T; N]` cuando `N` es el mismo parámetro constante. Una cota en tiempo de ejecución o un filtro no pueden establecer la longitud del arreglo.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

El compilador unifica el tipo de la expresión para determinar el tipo del elemento;
anota la vinculación de destino para desambiguar si la inferencia falla.

## Flujos — `stream[expr for ...]` {#streams-stream-expr-for}

Sintaxis de comprensión perezosa basada en extracción (*pull*), que también acepta un `yield` explícito como en `stream[yield n for n in source]`. La expresión se comprueba con el tipo `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Límites actuales en comprensiones stream[...]"}
En el comprobador de tipos actual, una comprensión `stream[...]` produce el tipo genérico `Stream<T>`, que todavía no expone directamente combinadores de `StreamExt` (`take`, `collect`, `next`, …) ni una implementación de `Iterator`:

- Llamar a `.collect()`, `.take()` o `.next()` sobre un valor `stream[...]` se rechaza con `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Iterar sobre un valor `stream[...]` con `for` se rechaza con `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Para flujos asíncronos operativos con combinadores (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …), construye un flujo concreto con los constructores de `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) y los protocolos `Stream` / `StreamExt`.
:::

Las comprensiones de flujo aceptan cualquier fuente iterable o `Stream<T>`, como las líneas de un texto:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Consulta [`stdlib/async`](/es/docs/stdlib/async) para los combinadores de `Stream` y `StreamExt`
(`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Mapas — `{key: val for ... }` {#maps-key-val-for}

Produce un `Map<K, V>`. Se desambigua de un literal de mapa mediante la palabra clave
`for` después de la expresión de valor.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Intercambiar claves/valores:
let inverse = {v: k for (k, v) in original};
```

La expresión de clave se evalúa primero, luego el valor; las claves duplicadas
siguen el comportamiento documentado del mapa (consulta [`stdlib/collections`](/es/docs/stdlib/collections)).

## Conjuntos — `set{expr for ... }` {#sets-set-expr-for}

El prefijo `set` desambigua respecto a un bloque y a un literal de mapa. Produce un
`Set<T>`.

```verum
// `split_once` devuelve `Maybe<(Text, Text)>` — las mitades a cada lado del
// separador. No existe `Text.after_at`.
//
// Una cláusula es `if <expression>`, `let <pattern> = <expression>` u otro
// `for` (gramática: `comprehension_clause`). No hay `if let`: la guarda
// y la vinculación son dos cláusulas, en ese orden.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Una cláusula let debe ser irrefutable — no filtra"}

La cláusula `let` de una comprensión se vincula una vez por fila y debe
coincidir siempre. Escribir un patrón de variante calificado refutable como
`let Maybe.Some((_, domain)) = email.split_once(&"@")` se rechaza en tiempo
de compilación con `error<E429>: a qualified variant pattern cannot bind in
a comprehension's 'let' clause — the clause binds once per row and must
always match`.

Filtra primero con una cláusula `if` y vincula después con `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` filtra primero y luego `let` vincula el valor coincidente.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Generadores — `gen{expr for ... }` {#generators-gen-expr-for}

La más perezosa de las formas de contenedor — sin materialización, sin fontanería
de flujos, solo el protocolo de iterador. Una expresión `gen{…}` se evalúa
a un `Generator<T>`; una función puede devolverlo bajo ese nombre concreto
u ocultarlo detrás de la sintaxis canónica de tipo de retorno existencial
`some I: Iterator<Item = T>` (la gramática también acepta `implement Protocol`
e `impl Protocol` para tipos de protocolo estáticos, mientras que `some` es la
forma existencial idiomática; consulta
[Genéricos → Tipos existenciales](/es/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Consume un generador mediante el protocolo iterador (u ocúltalo detrás de
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Límite actual en expresiones gen{...}"}
Aunque `core.async.generator.Generator<T>` implementa `Iterator`, el tipo
genérico `Generator<T>` inferido para una expresión `gen{...}` aún no conecta
el despacho de métodos de `Iterator` en el comprobador de tipos: llamar a
`.collect()` o `.next()` produce `error<E400>` y recorrerlo con `for` produce
`error<E405>`. Para iteradores perezosos ejecutables, usa los constructores
de `core.async.generator` (`Generator.from_fn`, `generator_from_fn`,
`generator_unfold`, `generator_range`, `generator_repeat`,
`generator_successors`) o define una función generadora (`fn*`).
:::

Una nota sobre el analizador sintáctico: directamente en posición de iterable (`for v in gen{…}`)
el `{` se lee como el cuerpo del bucle — vincula primero el generador a un `let`,
o ponlo entre paréntesis `(gen{…})`. Esta es la misma regla de desambiguación que para
los literales de registro en condiciones `if`.

Una expresión generadora es la forma más sencilla de devolver un iterador
sin definir un tipo de iterador con nombre. Para iteradores con estado — aquellos
con puntos `yield` — define en su lugar una función generadora (`fn*`). Consulta
**[Generadores en funciones](/es/docs/language/functions#generator-functions)**.

## Cláusulas en detalle {#clauses-in-detail}

### Cláusula `for` {#for-clause}

Una comprensión de lista usa el mismo iterador y tipo de elemento que un bucle `for`. Iterar sobre una lista prestada presta cada elemento, de modo que una expresión puede inspeccionar sus campos mientras el llamador conserva la lista.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Múltiples cláusulas `for` se anidan (la de más a la izquierda es la más externa):

```verum
[(a, b)
    for a in xs
    for b in ys]       // producto cartesiano de xs × ys
```

### Cláusula `let` {#let-clause}

Vincula un valor intermedio — evita recalcular un valor en el cuerpo y
en cláusulas posteriores:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Cláusula `if` {#if-clause}

Filtra. Se ejecuta después de que todas las cláusulas `for`/`let` precedentes estén en ámbito:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // disco de radio r
```

## Literales de flujo {#stream-literals}

Más allá de las comprensiones, los flujos tienen sintaxis **literal** para formas
comunes:

```verum
let fives  = stream[5, 5, 5, ...];       // ciclo infinito de 5
let nats   = stream[0, 1, 2, ...];       // patrón detectado: 0, 1, 2, 3, ...
let counts = stream[0..];                // rango ascendente infinito
let lazy_r = stream[0..100];             // perezoso [0, 100)
let inc    = stream[0..=100];            // perezoso [0, 100]
```

El analizador acepta los literales de flujo (`stream_literal_expr`) y existe
descenso a VBC, aunque la inferencia de tipos independiente para literales de
flujo requiere actualmente contexto de tipo adicional. Para flujos ejecutables,
utiliza los constructores de `core.async.stream` (`iter`, `stream_once`,
`stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`,
`stream_unfold`, `interval`; consulta [`stdlib/async`](/es/docs/stdlib/async)).

## Patrones de flujo {#stream-patterns}

El compañero de los literales y comprensiones de flujo es la **coincidencia
de patrones** sobre prefijos de flujo:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` es un identificador que captura el flujo restante (todavía
perezoso). `stream[...all]` vincula el flujo completo sin consumirlo.

Los patrones de flujo consumen elementos **perezosamente**: `stream[a, b, ...rest]`
extrae exactamente dos valores y deja `rest` disponible para iteraciones
posteriores.

## Desazucarado (para curiosos) {#desugaring-for-the-curious}

Una comprensión es equivalente a llamadas anidadas sobre el protocolo de
iterador subyacente. Por ejemplo:

```verum
[f(x) for x in xs if p(x)]
```

se desazucara a:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

El compilador emite la forma anidada directamente para los contenedores que no son listas:
`Stream`, `Map`, `Set` y el existencial `some I: Iterator`. No se asigna ninguna
`List` intermedia.

## Cuándo elegir cuál {#when-to-choose-which}

| Si necesitas                                             | Usa                         |
|----------------------------------------------------------|-----------------------------|
| Una colección en memoria ahora                           | **comprensión de lista**    |
| Entradas infinitas o costosas                            | **comprensión de flujo**    |
| Una estructura de búsqueda indexada por claves calculadas| **comprensión de mapa**     |
| Deduplicación                                            | **comprensión de conjunto** |
| Un iterador para pasar a otro combinador                 | **expresión generadora**    |

## Gramática {#grammar}

De la [referencia de gramática](/es/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Véase también {#see-also}

- **[Patrones](/es/docs/language/patterns)** — desestructuración en cláusulas `for`/`let`.
- **[Funciones → generadores](/es/docs/language/functions#generator-functions)** — la forma `fn*`.
- **[`stdlib/async`](/es/docs/stdlib/async)** — API de `Stream`.
- **[`stdlib/collections`](/es/docs/stdlib/collections)** — `List`, `Map`, `Set`.
