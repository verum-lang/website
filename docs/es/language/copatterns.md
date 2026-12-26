---
sidebar_position: 29
title: Copatrones y coinducción
description: Estructuras de datos infinitas mediante observaciones — `cofix`, cuerpos de copatrones y productividad.
locale: "es"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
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

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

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

:::warning{title="Limitación en la inferencia de tipos de copatrones"}
El analizador sintáctico acepta funciones `cofix` con cuerpos de copatrón y el
compilador conecta la comprobación estructural de productividad
(`check_cofix_productivity`), pero la inferencia de tipos para expresiones de
tipo `copattern body` está incompleta e informa
`Type inference for expression kind 'copattern body' requires additional context`
tanto para definiciones productivas como improductivas antes de que se ejecute
la comprobación de productividad.
:::

## Protocolos y tipos coinductivos {#coinductive-protocols}

El protocolo al que responde una función `cofix` puede declararse como un
protocolo ordinario:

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

La gramática también ofrece definiciones dedicadas de tipo `coinductive` y
`codata` (`coinductive_def`) para declarar tipos directamente mediante sus
observaciones (ya sea como destructores de método o como campos de registro):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Forma de registro (`codata` es un identificador contextual):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Cualquier protocolo o tipo coinductivo cuyas observaciones devuelvan el mismo
tipo (u otro tipo coinductivo) es admisible como objetivo de `cofix`.

## Ejemplo resuelto: números de Hamming {#worked-example-hamming-numbers}

La sucesión de Hamming (números de la forma 2^i · 3^j · 5^k) es una definición
coinductiva clásica de libro de texto.

:::caution{title="Definición coinductiva ilustrativa"}
`merge3` y `map_stream` son combinadores de flujo definidos por el usuario en
lugar de exportaciones de `core/` (`map_stream` y `take` se muestran en la
sección siguiente; `core.async.stream` proporciona un `Stream` asíncrono no
relacionado). Los cuerpos de copatrón también están sujetos a la limitación de
inferencia de tipos señalada más arriba, así que interpreta esta definición como
una ilustración de la forma de los copatrones y no como un fragmento ejecutable.
:::

```verum
// Forma ilustrativa de copatrón (depende de `merge3` y `map_stream`
// definidos por el usuario, y sujeta a la limitación de inferencia de copatrones anterior).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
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
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` es ordinario (inductivo): extrae un prefijo finito del flujo. Consumes
un valor coinductivo con recursión inductiva y lo produces con recursión
coinductiva; ambos nunca se mezclan en el mismo lado de la definición.

## Pruebas por bisimulación {#bisimulation-proofs}

Demostrar que dos flujos son iguales requiere bisimulación: coincidencia en
`.head` y una relación de bisimulación sobre ambas observaciones `.tail`. Aunque
el subsistema de verificación incluye comprobación interna de bisimulación
coinductiva (`CoinductiveChecker`), `bisimulation` no es una táctica superficial
en `grammar/verum.ebnf` — escribir `proof by bisimulation` en código fuente de
Verum es rechazado por el analizador de pasos de prueba.

Consulta [verification/cubical-hott](/es/docs/verification/cubical-hott) para
igualdades de camino y la táctica `cubical`.

## `cofix` y `async` {#cofix-and-async}

`cofix` se compone con `async`. Una función asíncrona-coinductiva produce un
`Stream` cuyas observaciones realizan E/S:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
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
- **[DSL de pruebas](/es/docs/language/proof-dsl)** — pruebas estructuradas y tácticas superficiales.
- **[verification/cubical-hott](/es/docs/verification/cubical-hott)**.
