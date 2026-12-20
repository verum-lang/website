---
sidebar_position: 29
title: Copatrones y coinducción
description: Estructuras de datos infinitas mediante observaciones — `cofix`, cuerpos de copatrones y productividad.
locale: "es"
canonicalId: "language/copatterns"
canonicalSha256: "6a92e244d1a2946f"
slug: "/es/docs/language/copatterns"
---

# Copatrones y coinducción {#copatterns-coinduction}

La mayor parte de los datos en Verum son **inductivos**: construidos mediante
constructores y consumidos mediante coincidencia de patrones. Las listas son
`Nil | Cons(head, tail)`; se construyen de abajo hacia arriba y se desestructuran
de arriba hacia abajo.

Los datos coinductivos son lo opuesto: **construidos mediante observaciones,
consumidos paso a paso, potencialmente infinitos**. Un `Stream<Int>` no es una
lista finita de enteros; es la promesa de responder, para todo número natural
*n*, «¿cuál es el elemento n-ésimo?».

La sintaxis de Verum para esto es el modificador de función `cofix` con un
**cuerpo de copatrón**.

## La forma básica {#the-basic-shape}

Definición inductiva, para contrastar:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Coinductiva — un `Stream<T>` definido por sus observaciones `.head` y `.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Cada rama responde a una observación. El valor completo es la *función de
observación*: pide `.head` y obtienes `n`; pide `.tail` y obtienes la continuación.

El flujo resultante es perezoso: no se ejecuta trabajo hasta que se dispara una
observación. `nats_from(0).tail().tail().head()` se evalúa a `2` sin construir
una lista infinita.

## Gramática {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

El cuerpo *solo* es válido en funciones marcadas con `cofix`. Cada rama empareja
una **observación** —un `.name` que hace referencia a un método del protocolo—
con la expresión que debe devolverse cuando esa observación se dispara.

## Productividad {#productivity}

Para que una `cofix fn` esté bien definida, cada observación debe **avanzar**
(hacer progreso): debe producir *algo* antes de recurrir. La comprobación de
productividad es estructural:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // progreso: entrega 1
    .tail => ones(),            // llamada de cola a sí misma, pero .head ya fue atendido
}
```

Una definición que recurre en `.head` sin un constructor que la resguarde está
destinada a ser rechazada:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // sin progreso
    .tail => bad(),
}
```

Esta es la dual de la comprobación de terminación de la inducción: la inducción
exige que la entrada se reduzca; la coinducción exige que la salida crezca.

:::warning{title="La comprobación de productividad no puede ser lo que lo rechaza hoy"}
La definición productiva y la improductiva producen el **mismo** diagnóstico,
por lo que el rechazo no proviene de la comprobación de productividad.

    cofix fn nats_from(n: Int) -> Stream<Int> { .head => n, .tail => ... }
      -> error: Type inference for expression kind 'copattern body'
                requires additional context.

    cofix fn bad() -> Stream<Int> { .head => bad().head(), .tail => bad() }
      -> el mismo error idéntico

Un cuerpo de copatrón no supera la comprobación de tipos en absoluto —el
control falla exactamente igual que el sujeto—, de modo que una prueba negativa
sobre el `bad()` de esta página pasaría por el motivo equivocado.
`check_cofix_productivity` existe en el *pipeline* y se invoca; no llega a
alcanzarse porque la inferencia se detiene antes. La especificación de conformidad
`070_copattern_basic.vr` lleva `@expect: pass` e informa nueve errores.
:::

## Protocolos coinductivos {#coinductive-protocols}

El protocolo al que responde una función `cofix` es un protocolo ordinario:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

Cualquier protocolo cuyos métodos devuelvan el mismo protocolo (u otro tipo
coinductivo) es admisible como objetivo de `cofix`.

## Ejemplo resuelto: números de Hamming {#worked-example-hamming-numbers}

La sucesión de Hamming (números de la forma 2^i · 3^j · 5^k) es una definición
coinductiva clásica de libro de texto.

:::caution{title="Este ejemplo no compila hoy"}
Está escrito tal como la característica debe leerse, no tal como se comporta
actualmente. Faltan dos cosas, ambas verificadas:

* los cuerpos de copatrón todavía fallan en la inferencia, con el mismo
  diagnóstico que la advertencia anterior, por lo que `hamming()` no supera
  la comprobación de tipos;
* `merge3` y `map_stream` no están declarados en ningún lugar de `core/`, y
  `.take(10)` no está disponible aquí: el protocolo `Stream<T>` de esta página
  declara `.head` y `.tail` y nada más.

  ```bash
  grep -rlE '\b(merge3|map_stream)\b' core/ --include='*.vr' | wc -l   # 0
  grep -n 'fn take' core/async/stream.vr                              # :211, :216
  ```

  Los límites de palabra merecen su lugar: sin ellos, el primer comando
  responde **1**, en `fn test_map_stream()` dentro de `core/async/stream.vr` —
  una prueba cuyo nombre simplemente contiene esa cadena.

  El segundo comando es la razón por la que la llamada parece que debería
  funcionar: `core.async.stream` sí tiene un `take`, en un `Stream`
  asíncrono distinto.

Léelo como la forma de la definición. El recorrido `.head`/`.tail` de la sección
anterior es la parte que puedes escribir hoy.
:::

```verum
// no compila — véase la precaución anterior. `merge3`, `map_stream` y
// `.take` no están declarados para este `Stream`, y los cuerpos de copatrón
// aún no infieren tipos. Esta es la forma de la definición, no un fragmento para
// copiar y pegar.
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = hamming().take(10).collect();
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Combinadores: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Una biblioteca coinductiva resulta familiar:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n == 0 { List.new() }
    else      { List.prepend(s.head(), take(s.tail(), n - 1)) }
}
```

`take` es ordinario (inductivo): extrae un prefijo finito del flujo. Consumes
un valor coinductivo con recursión inductiva y lo produces con recursión
coinductiva; ambos nunca se mezclan en el mismo lado de la definición.

## Pruebas por bisimulación {#bisimulation-proofs}

Para demostrar que dos flujos son iguales necesitas bisimulación: coincidencia
en `.head` y una bisimulación sobre ambos `.tail`. El verificador lo implementa
—`verum_smt::coinductive::CoinductiveChecker` descarga la igualdad de flujos
mediante el verificador formal—, pero hoy solo es alcanzable desde Rust. No hay táctica en la
sintaxis superficial: `bisimulation` no aparece en ningún lugar de
`grammar/verum.ebnf`, y el bloque siguiente se rechaza con `expected proof step
(have, show, suffices, let, obtain, …)`.

La forma que está destinada a tomar la sintaxis superficial:

```verum
// aún no soportado: `bisimulation` no es una táctica superficial — véase arriba
theorem nat_plus_zero(n: Int)
    ensures nats_from(n) == map_stream(|x| x + 0, nats_from(n))
{
    proof by bisimulation {
        head_step => by omega,
        tail_step => by induction,
    }
}
```

Consulta [verification/cubical-hott](/es/docs/verification/cubical-hott) para
igualdades de camino entre valores coinductivos y la táctica `cubical`.

## `cofix` y `async` {#cofix-and-async}

`cofix` se compone con `async`. Una función asíncrona-coinductiva produce un
`Stream` cuyas observaciones realizan E/S:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Cada observación realiza una lectura del bus; el flujo es infinito hasta que el
bus subyacente falle.

## Relación con los generadores (`fn*`) {#relationship-with-generators-fn}

Los generadores (`fn*`) son la contraparte imperativa. Un generador usa `yield`
para producir valores paso a paso, pero su forma es una **función** cuyo control
regresa al llamador en cada punto `yield`. Una definición `cofix` es **dato**:
un objeto que responde a observaciones bajo demanda.

| Característica                    | Generador `fn*`        | Flujo `cofix`         |
|-----------------------------------|------------------------|-----------------------|
| Forma                             | imperativa con `yield` | observacional         |
| Protocolo requerido               | `Iterator`             | definido por el usuario |
| Resultado natural                 | `Iterator<T>`          | tipo coinductivo      |
| Pruebas por bisimulación          | indirectas             | directas vía `cofix`  |
| Se compone con `async`            | sí                     | sí                    |

Usa generadores para productores centrados en el flujo de control; usa `cofix`
para valores infinitos centrados en el flujo de datos.

## Véase también {#see-also}

- **[Patrones](/es/docs/language/patterns)** — para desestructuración **inductiva**.
- **[Funciones → generadores](/es/docs/language/functions#generator-functions)**.
- **[DSL de pruebas](/es/docs/language/proof-dsl)** — táctica `bisimulation`.
- **[verification/cubical-hott](/es/docs/verification/cubical-hott)**.
