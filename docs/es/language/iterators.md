---
title: Iteradores
description: "El protocolo Iterator, adaptadores perezosos, terminadores y las reglas de referencias que deciden cuántos asteriscos necesita un parámetro de clausura."
locale: "es"
canonicalId: "language/iterators"
canonicalSha256: "25e2ddc420b9b2d3"
slug: "/es/docs/language/iterators"
---

# Iteradores {#iterators}

Un iterador es cualquier tipo que responde a `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Todo lo demás en esta página — alrededor de treinta adaptadores, veinte
terminadores, bucles `for`, comprensiones — se construye sobre ese único
método. Un tipo que lo implementa obtiene toda la superficie gratis a través
de los métodos por defecto del protocolo.

## Obtener uno {#getting-one}

`iter()` sobre una colección produce un iterador que **toma prestado**:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // produce &Int — xs queda intacta
```

Esto importa más de lo que parece a primera vista, y la sección sobre
[referencias](#references-and-how-many-stars) más abajo es la que conviene leer
si una clausura alguna vez se niega a superar la comprobación de tipos.

## Adaptadores perezosos frente a métodos ansiosos {#lazy-adapters-vs-eager-methods}

Verum le ofrece ambos, y la diferencia es visible en el tipo:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — aún no se ha calculado nada
let b = xs.map(|x| x + 1);          // List<Int>   — calculada, asignada
```

`xs.iter().map(f)` construye un pequeño registro que contiene el iterador de
origen y la clausura. No se ha tocado ningún elemento. `xs.map(f)` recorre la
lista en ese momento y devuelve una nueva.

Recurra a la forma perezosa cuando vaya a encadenar operaciones — fusiona toda
la cadena en una sola pasada y no asigna nada intermedio:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // una sola pasada, sin List intermedia
```

Recurra a la forma ansiosa cuando quiera el contenedor en sí y no haya
ninguna cadena que fusionar. `xs.map(f)` expresa eso claramente y omite el
adaptador.

Una cadena no hace nada hasta que un **terminador** solicita un valor.
`count`, `sum`, `fold`, `collect`, `any`, `for` — esos la impulsan. Sin uno de
ellos, la cadena es solo un valor guardado en una variable.

## Referencias y cuántos asteriscos {#references-and-how-many-stars}

`iter()` produce `&T`, por lo que `Self.Item` es `&Int` para una `List<Int>`.
Se siguen dos reglas, y juntas explican cada `*` que escribirá:

**La aritmética ve a través de una referencia.** Una clausura que recibe
`Self.Item` obtiene `&Int`, y la aritmética lee el valor:

```verum
xs.iter().map(|x| x + 1)      // x es &Int; x + 1 es 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Los predicados reciben una referencia al elemento**, un nivel más profundo.
`filter`, `any`, `all`, `find` y `position` se declaran `fn(&Self.Item) -> Bool`,
por lo que su parámetro es `&&Int` y una comparación necesita ambos
asteriscos:

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | no *n, no n |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

La regla que conviene recordar: **las clausuras de transformación reciben el
elemento, las clausuras de predicado reciben una referencia a él.** Si una
comparación se queja, añada un asterisco; si sigue quejándose, usted está en
el lado de transformación y debe quitar uno.

Un `*` explícito siempre está permitido donde se desea el valor, y vale la
pena escribirlo cuando la expresión es densa:

```verum
xs.iter().map(|x| *x * *x)    // igual que |x| x * x, más fácil de leer
```

**La impresión también ve a través de una referencia.** Sacar el elemento de un
`match` enlaza un `&Int`, y tanto la cadena de formato `f` como un `*`
explícito leen el valor en lugar de la dirección que hay detrás:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Lo mismo ocurre con un elemento de tipo registro: `p.x` sobre un `&Point`
enlazado lee el campo, sin necesidad de asterisco.

## Adaptadores {#adapters}

Cada uno devuelve un nuevo iterador perezoso. Todos se componen entre sí y
con cualquier terminador.

| Adaptador | Produce |
|---|---|
| `map(f)` | `f` aplicada a cada elemento |
| `filter(p)` | elementos donde `p` se cumple — `p` recibe `&Item` |
| `filter_map(f)` | elementos donde `f` devolvió `Some` |
| `take(n)` | los primeros `n` |
| `skip(n)` | todo lo posterior a los primeros `n` |
| `take_while(p)` | elementos hasta que `p` falla por primera vez |
| `skip_while(p)` | elementos desde el primer fallo de `p` en adelante |
| `step_by(n)` | cada `n`-ésimo elemento |
| `enumerate()` | pares `(index, item)` |
| `zip(other)` | pares, deteniéndose en el lado más corto |
| `chain(other)` | este iterador y luego el otro |
| `rev()` | de atrás hacia adelante — requiere `DoubleEndedIterator` |
| `peekable()` | añade `peek()`, que observa sin consumir |
| `inspect(f)` | los elementos sin cambios, llamando a `f` en cada uno |
| `dedup()` | elementos con duplicados consecutivos colapsados |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // mínimo de ambas longitudes
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminadores {#terminators}

Cada uno consume el iterador y produce un valor.

| Terminador | Devuelve |
|---|---|
| `count()` | cuántos elementos hay |
| `sum()` / `product()` | el total |
| `fold(init, f)` | `f` plegada por la izquierda sobre los elementos |
| `reduce(f)` | como `fold`, inicializada con el primer elemento — `Maybe` |
| `collect()` | un contenedor; anote el enlace o escriba `collect<List<Int>>()` |
| `any(p)` / `all(p)` | `Bool`, con cortocircuito |
| `find(p)` / `position(p)` | la primera coincidencia / su índice — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | dos contenedores — primero los elementos donde `p` se cumple, luego el resto |
| `for_each(f)` | nada; llama a `f` sobre cada elemento |

`collect` necesita saber qué construir. Anote el enlace o indíquelo en la
llamada:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` sigue la misma regla — sus dos contenedores de resultado se
nombran mediante la anotación del enlace:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Bucles `for` {#for-loops}

Un bucle `for` enlaza cada elemento con su tipo `Item` declarado. Para una
colección, `IntoIterator.IntoIter` nombra el iterador que produce esos
elementos. En código genérico, quien llama debe establecer los límites sobre
la implementación seleccionada. Por ejemplo, iterar sobre un `BTreeMapIter<K, V>`
requiere `K: Ord` y produce `(&K, &V)`.

Un bucle sobre una porción compartida `&[T]` produce `&T` apuntando al
almacenamiento original. Un bucle sobre `&mut [T]` da acceso de escritura a
cada ranura mediante `&mut T`. Salir anticipadamente del bucle preserva cada
elemento en su propietario. Si una ranura contiene a su vez una referencia, un
bucle compartido toma prestada esa ranura como `&&T`.

Para una lista de enteros, el iterador admite aritmética sobre los elementos.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Escribir el suyo propio {#writing-your-own}

Implemente `next` y el resto de la superficie viene dado:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Un tipo que también puede recorrerse desde el final implementa
`DoubleEndedIterator`, que extiende `Iterator` (`extends Iterator`) y añade
`next_back`. Eso es lo que requiere `rev()`.

## Limitación actual {#current-limitation}

`rev()` aplicado **después** de un adaptador no traslada actualmente la
transformación del adaptador:

```verum
xs.iter().map(|x| x + 1).rev()   // produce 17, 15, 10 — la transformación de map se pierde
```

`rev()` sobre un iterador sin adaptadores es correcto:

```verum
xs.iter().rev().collect<List<Int>>()          // [17, 15, 10]
```

La misma situación afecta a cualquier `DoubleEndedIterator` escrito por el
usuario cuyo `next_back` encadene un método sobre el `next_back()` del
iterador interno. Enlazar el resultado intermedio a una variable local anotada
es una solución alternativa fiable:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```
