---
sidebar_position: 24
title: Iteradores
description: "El protocolo Iterator, adaptadores perezosos, terminadores y las reglas de referencias que deciden cuántos asteriscos necesita un parámetro de clausura."
locale: "es"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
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

Todo lo demás en esta página — adaptadores, terminadores, bucles `for`, comprensiones — se construye sobre ese único método. Un tipo que lo implementa obtiene toda la superficie automáticamente mediante los métodos predeterminados del protocolo.

## Inicio rápido {#quick-start}

Controla un iterador paso a paso con estado que devuelve `Maybe` mediante
`while let` junto con un bucle `for` prestado sobre `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Cómo obtener uno {#getting-one}

`iter()` sobre una colección produce un iterador que **toma prestados** los elementos:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

Esto importa más de lo que parece al principio, y la sección sobre [referencias](#references-and-how-many-stars) más abajo es la primera que debes leer si una clausura no supera la comprobación de tipos.

## Adaptadores perezosos frente a métodos impacientes {#lazy-adapters-vs-eager-methods}

Verum te ofrece ambos, y la diferencia se ve en el tipo:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` construye un pequeño registro que guarda el iterador de origen y la clausura. Aún no se ha tocado ningún elemento. `xs.map(f)` recorre la lista de inmediato y devuelve una nueva.

Elige la forma perezosa cuando vayas a encadenar operaciones — fusiona toda la cadena en una sola pasada y no asigna nada intermedio:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

Elige la forma impaciente cuando quieras el contenedor directamente y no haya ninguna cadena que fusionar. `xs.map(f)` lo expresa con claridad y evita el adaptador.

Una cadena no hace nada hasta que un **terminador** solicita un valor. `count`, `sum`, `fold`, `collect`, `any`, `for` — son los que la impulsan. Sin uno, la cadena es simplemente un valor almacenado en una variable.

## Referencias y cuántos asteriscos usar {#references-and-how-many-stars}

`iter()` produce `&T`, así que `Self.Item` es `&Int` para una `List<Int>`. De aquí se derivan dos reglas que explican cada `*` que escribirás:

**La aritmética ve a través de una referencia.** Una clausura que recibe `Self.Item` recibe `&Int`, y la aritmética lee el valor:

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Los predicados reciben una referencia al elemento**, un nivel más profundo. `filter`, `any`, `all`, `find` y `position` están declarados como `fn(&Self.Item) -> Bool`. Al llamarlos directamente sobre `xs.iter()`, `Self.Item` es `&Int`, por lo que su parámetro es `&&Int` y una comparación necesita ambos asteriscos (mientras que tras `.map(|x| x + 1)`, `Self.Item` pasa a ser un `Int` propio, así que `.filter(|x| *x > 12)` solo necesita un asterisco):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | ni `*n`, ni `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

La regla para recordar: **las clausuras de transformación reciben el elemento; las clausuras de predicado reciben una referencia a él.** Si una comparación falla, añade un asterisco; si sigue fallando, estás en el lado de transformación y debes quitar uno.

Un `*` explícito siempre está permitido donde se quiera el valor, y conviene escribirlo cuando la expresión es densa:

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**La impresión también ve a través de una referencia.** Extraer el elemento con un `match` vincula un `&Int`, y tanto el f-string como un `*` explícito leen el valor en lugar de la dirección:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Lo mismo ocurre con un registro: `p.x` sobre un `&Point` lee el campo sin necesitar asterisco.

## Adaptadores {#adapters}

Cada uno devuelve un nuevo iterador perezoso. Todos se componen entre sí y con cualquier terminador.

| Adaptador | Produce |
|---|---|
| `map(f)` | `f` aplicado a cada elemento |
| `filter(p)` | elementos donde `p` se cumple — `p` recibe `&Item` |
| `filter_map(f)` | elementos donde `f` devolvió `Maybe.Some` |
| `flat_map(f)` / `flatten()` | cada elemento mapeado a un iterador y aplanado |
| `take(n)` | los primeros `n` elementos |
| `skip(n)` | todo lo que sigue tras los primeros `n` |
| `take_while(p)` | elementos hasta el primer fallo de `p` |
| `skip_while(p)` | elementos desde el primer fallo de `p` en adelante |
| `step_by(n)` | uno de cada `n` elementos |
| `enumerate()` | pares `(index, item)` |
| `zip(other)` | pares, deteniéndose en el lado más corto |
| `chain(other)` | este iterador y luego el otro |
| `rev()` | de atrás hacia adelante — requiere `DoubleEndedIterator` |
| `peekable()` | añade `peek()` / `peek_mut()` para mirar sin consumir |
| `inspect(f)` | elementos sin cambios, llamando a `f` en cada uno |
| `dedup()` | elementos colapsando duplicados consecutivos |
| `copied()` / `cloned()` | valores con propiedad a partir de un iterador de `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminadores {#terminators}

Cada uno consume el iterador y produce un valor.

| Terminador | Devuelve |
|---|---|
| `count()` | cuántos elementos hay (`Int`) |
| `sum()` / `product()` | el total (`Self.Item`, sin argumento de tipo; también `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | `f` plegado por la izquierda sobre los elementos |
| `reduce(f)` | como `fold`, inicializado con el primer elemento — `Maybe<Self.Item>` |
| `collect()` | un contenedor que implemente `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, con evaluación en cortocircuito |
| `find(p)` / `position(p)` | la primera coincidencia / su índice — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | dos contenedores — elementos donde `p` se cumple y el resto |
| `for_each(f)` | nada; llama a `f` para cada elemento |

`collect` necesita saber qué construir. Anota el enlace (`let doubled: List<Int> = ...collect();`) o especifica el tipo del contenedor en la llamada dentro de una expresión como `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` sigue la misma regla: sus dos contenedores resultado se nombran en la anotación del enlace:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Bucles `for` {#for-loops}

Un bucle `for` vincula cada elemento con su tipo `Item` declarado. Para una colección, `IntoIterator.IntoIter` nombra el iterador que produce esos elementos. En código genérico, el llamador debe establecer las restricciones de la implementación seleccionada. Por ejemplo, iterar un `BTreeMapIter<K, V>` requiere `K: Ord` y produce `(&K, &V)`.

Un bucle sobre un slice compartido `&[T]` produce `&T` apuntando al almacenamiento original. Un bucle sobre `&mut [T]` ofrece acceso de escritura a cada posición mediante `&mut T`. Salir antes del bucle conserva todos los elementos en su propietario. Si una posición guarda a su vez una referencia, un bucle compartido toma prestada esa posición como `&&T`.

Para una lista de enteros, el iterador permite aritmética directa sobre los elementos.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Escribir tu propio iterador {#writing-your-own}

Implementa `next` y el resto de la superficie llega gratis:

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

Un tipo que también puede recorrerse desde el final implementa `DoubleEndedIterator`, que `extends Iterator` y añade `next_back`. Eso es lo que exige `rev()`.

## Limitación actual {#current-limitation}

`rev()` aplicado **después** de un adaptador no conserva actualmente la transformación del adaptador:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

`rev()` sobre un iterador sin adaptar (o aplicado **antes** de `map`) funciona según lo esperado:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

El mismo problema afecta a cualquier `DoubleEndedIterator` escrito por el usuario cuyo `next_back` encadene un método sobre `self.iter.next_back()`. Vincular el resultado intermedio a una variable local con anotación de tipo es una solución alternativa fiable:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Véase también {#see-also}

- **[Comprensiones](/es/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` y `gen{...}`.
- **[Funciones generadoras](/es/docs/language/functions#generator-functions)** — `fn*` y `async fn*` con `yield`.
- **[`core.collections`](/es/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` y métodos de iterador sobre colecciones.
