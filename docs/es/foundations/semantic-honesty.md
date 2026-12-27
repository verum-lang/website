---
sidebar_position: 2
title: Honestidad semántica
description: Los tipos nombran lo que significan los valores, no cómo se almacenan.
locale: "es"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/es/docs/foundations/semantic-honesty"
---

# Honestidad semántica {#semantic-honesty}

> Un nombre de tipo es una promesa sobre **lo que significa un valor**,
> no sobre **cómo se almacena**.

Esta única regla, aplicada con coherencia, explica por qué Verum se lee
como se lee — y es el segundo de los
[principios de ingeniería](/es/docs/foundations/principles) del lenguaje.
Esta página explica qué significa, qué cuesta y qué prohíbe.

## Inicio rápido {#quick-start}

Prueba directamente el vocabulario semántico de Verum (`Text`, `List`, `Map`, `Maybe`) en un fragmento ejecutable:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## El problema de los nombres operacionales {#the-problem-with-operational-names}

En la mayoría de los lenguajes de sistemas, la colección por defecto se
llama `Vec<T>` (Rust), `vector<T>` (C++) o `ArrayList<T>` (Java). El
nombre describe la disposición en memoria: un arreglo dinámico de
almacenamiento contiguo.

Sin embargo, quienes consumen la API rara vez se preocupan por esa
disposición. Lo que les importa es que:

- está ordenada;
- pueden añadir al final en tiempo amortizado O(1);
- pueden indexar en O(1).

No les importa si el almacenamiento es contiguo, si crece
geométricamente o si reserva en el heap. Esas son decisiones de
implementación.

Cuando el nombre *es* la implementación, se acumulan tres costes:

1. **Renombrado como refactorización.** Cambiar `Vec` por `VecDeque`
   porque ahora también necesitas insertar al frente obliga a modificar
   todos los puntos de llamada, incluso los que solo requieren una
   colección ordenada.
2. **APIs públicas con fugas de detalle.** Una firma
   `fn process(xs: &Vec<Int>)` impide pasar un respaldo alternativo
   incluso cuando el cuerpo nunca depende de la geometría ni de la
   capacidad del búfer.
3. **Deriva documental.** Los nombres de tipos se convierten en pistas
   de microoptimización en lugar de garantías de comportamiento. El
   lector ya no distingue si `HashMap` se eligió por su O(1) promedio o
   porque el programador solo conocía un tipo de mapa.

Cuando el nombre *es el significado*, la implementación puede
evolucionar — y lo hace.

## Cómo nombra Verum las cosas {#how-verum-names-things}

| Concepto                                   | Tipo                    | Nombre operacional evitado |
|--------------------------------------------|-------------------------|----------------------------|
| Colección ordenada                         | `List<T>`               | `Vec`, `ArrayList`         |
| Correspondencia clave-valor                | `Map<K, V>`             | `HashMap`, `Dict`          |
| Conjunto no ordenado                       | `Set<T>`                | `HashSet`                  |
| Correspondencia ordenada                   | `BTreeMap<K, V>`        | `TreeMap`                  |
| Cola doblemente terminada                  | `Deque<T>`              | `VecDeque`                 |
| Cola de prioridad                          | `BinaryHeap<T>`         | `PriorityQueue`            |
| Texto UTF-8                                | `Text`                  | `String`, `str`            |
| Asignación propia en el heap               | `Heap<T>`               | `Box`                      |
| Asignación compartida con conteo atómico   | `Shared<T>`             | `Arc`, `Rc`, `shared_ptr`  |
| Valor opcional                             | `Maybe<T>`              | `Option`, `Optional`       |
| Resultado falible                          | `Result<T, E>`          | —                          |
| Celdas de mutabilidad interior             | `Cell<T>`, `RefCell<T>` | —                          |
| Referencia gestionada con alcance          | `&T`                    | `*const T`, `*mut T`       |
| Elemento de búfer de bytes sin procesar    | `Byte`, `Bytes`         | `u8`, `Vec<u8>`            |

### Los casos difíciles {#the-tough-cases}

Algunos nombres de la tabla anterior siguen teniendo matiz de
implementación:

- `BTreeMap<K, V>` — el «árbol B» es una estructura de datos concreta.
- `BinaryHeap<T>` — el «montículo binario» es una estructura de datos
  concreta.
- `Shared<T>` — un único manejador con conteo de referencias atómico
  (`core.base.memory`); el nombre «Shared» expresa propiedad compartida
  entre hilos sin dividir el vocabulario en `Arc` / `Rc`, mientras que
  `Weak<T>` nombra la referencia no propietaria.
- `Cell<T>` y `RefCell<T>` — `core.base.cell` conserva la distinción
  clara entre mutabilidad interior por reemplazo de valor (`Cell<T>`) y
  préstamo comprobado dinámicamente en tiempo de ejecución
  (`RefCell<T>`), junto con `OnceCell<T>` y `LazyCell<T>`.

La regla es más matizada que «no mencionar jamás una estructura de
datos». Es: *no dejes que el nombre comprometa un detalle de
implementación que pueda cambiar razonablemente.* En `Map<K, V>`, la
estrategia interna de la tabla hash puede evolucionar sin renombrar cada
firma pública; el nombre permanece. En `BTreeMap<K, V>`, el árbol B es
esencial: se elige por su recorrido ordenado, sus consultas de rango
logarítmicas y su comportamiento de caché. Llamarlo simplemente
`OrderedMap` ocultaría el contrato algorítmico que motivó la elección.

### `Heap` frente a `Box` {#heap-vs-box}

`Heap<T>` es una asignación con propiedad en el heap. El nombre es
honesto: *el valor vive en el heap*. No pretende ser un puntero
inteligente ni participar de forma mágica en un comprobador de
préstamos. Es la construcción que mantiene vivo un valor en el heap.

`Box<T>` tiene la misma semántica, pero el nombre — en los lenguajes que
lo usan — anuncia un envoltorio (una *caja*), no ubicación. Verum
prefiere `Heap<T>` porque el resto del lenguaje habla de tiempos de vida
— *dónde* vive un valor —, mientras que `Box` habla de disposición.

## Consecuencias que se sienten cada día {#consequences-you-feel-every-day}

### Las pruebas son más claras {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

no dice nada sobre cómo se distribuye la memoria subyacente. Mocks,
generadores de propiedades y fixtures se componen libremente sobre el
contrato semántico en lugar de atarse a un asignador o a una estrategia
de búfer.

### La documentación es más breve {#documentation-is-shorter}

La documentación de API se lee como prosa. «Devuelve una lista de
usuarios» es a la vez exacto y preciso. La documentación de `List<T>` no
necesita empezar con «un búfer propio, contiguo, redimensionable y
asignado en el heap de elementos `T`» — porque `List<T>` en Verum *es*
una lista de `T`, sin más.

### La refactorización es local {#refactoring-is-local}

Cambiar un `List` interno por `Deque` porque ahora necesitas inserción
al frente en O(1) solo toca la definición y el código que depende de la
semántica de cola. El código que únicamente itera no cambia.

### La verificación es más sencilla {#verification-is-easier}

Los predicados de refinamiento hablan de propiedades lógicas —
`self.is_sorted()`, `self.len() > 0` —, no de la geometría del búfer. El
motor de verificación razona mucho mejor sobre `List<T>` que sobre
`Vec<T, A: Allocator>`. El parámetro `Allocator` no aporta información
lógica; solo existe porque el lenguaje decidió exponerlo en cada firma
de colección.

### Libertad de representación entre destinos {#representation-freedom-across-targets}

Como el código de usuario nombra `List<T>` y `Map<K, V>` por su contrato
semántico y no por un mecanismo fijo de almacenamiento, las
implementaciones de la biblioteca estándar y los perfiles de destino
pueden ajustar representaciones internas y asignadores sin romper las
firmas de llamada. Esa libertad solo existe *porque el usuario no
escribió un compromiso innecesario de disposición en memoria*.

## Las válvulas de escape {#the-escape-hatches}

Cuando el diseño en memoria sí importa — fronteras FFI, localidad de
caché o alineación concreta — Verum ofrece mecanismos explícitos.

### Solicitar un contrato de capacidades más estrecho {#request-a-narrower-capability-contract}

```verum
// Atenuar un recurso o tipo de contexto a las capacidades exactas requeridas:
type ReadOnlyDb is Database with [Read];
```

La atenuación de capacidades restringe lo que una API puede hacer
preservando el subtipado de capacidades: quienes poseen un conjunto más
amplio (como `Database with [Read, Write]`) pueden pasarlo donde se
espera `Database with [Read]`.

### Bajar a arreglos fijos o disposiciones `@repr(C)` {#drop-to-fixed-arrays-or-repr-c-layouts}

Cuando necesitas una disposición contigua fija y empaquetada o cruzar
una frontera ABI de C, declara la decisión de memoria de forma
explícita:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

El atributo `@repr(C)` y el puntero crudo `*mut Byte` hacen explícito el
compromiso de memoria; el tipo no pretende ser una `List<Byte>`
semántica. Los arreglos fijos en pila (`[T; N]`) y los slices (`&[T]`)
expresan igualmente memoria contigua cuando la disposición forma parte
del contrato.

### Usar referencias por niveles para el rendimiento {#use-a-tiered-reference-for-performance}

El [sistema de referencias en tres niveles](/es/docs/language/references)
es la salida más habitual frente a las comprobaciones en tiempo de
ejecución: promueve `&List<T>` a `&checked List<T>` cuando el análisis
de escape demuestra que la comprobación CBGR es innecesaria, o a
`&unsafe List<T>` cuando asumes tú la prueba de seguridad.

## Qué *no* es la honestidad semántica {#what-semantic-honesty-is-not}

- No es «no mencionar implementaciones en ningún sitio». Mencionamos
  árboles B cuando el árbol B es precisamente el propósito.
- No es «usar protocolos abstractos en todas partes». Los protocolos son
  una salida más débil — una función genérica únicamente sobre un
  protocolo abstracto de colección suele pagar en tiempo de compilación
  y legibilidad. Los tipos concretos semánticamente honestos son el
  valor por defecto; los protocolos genéricos son la generalización.
- No es «prohibir nombres operacionales en código de usuario». Si tu
  programa necesita legítimamente una `SwissTable`, llámala `SwissTable`.
  La regla se aplica a la *superficie pública de la biblioteca estándar*.

## Qué pagamos por ello {#what-we-pay-for}

La honestidad semántica no es gratuita. En concreto:

- **Cableado explícito de protocolos en la biblioteca estándar.**
  `List<T>` implementa `Index<Int>`, `IndexMut<Int>`, `Length`,
  `IntoIterator`, `FromIterator<T>` y `Extend<T>` para que las funciones
  genéricas dependan exactamente de las propiedades de comportamiento
  que necesitan sin acoplarse a una estrategia de almacenamiento.
- **Separación clara entre tipos semánticos y tipos de disposición FFI.**
  Cruzar una frontera ABI de C exige registros `@repr(C)` explícitos,
  arreglos `[Byte; N]` empaquetados o punteros crudos, en lugar de
  asumir que toda colección estándar tiene disposición compatible con C.
- **Coste de aprendizaje.** Quienes vienen de `Vec` / `HashMap` /
  `Option` dedican uno o dos minutos a asociar los nombres. Después,
  leen programas Verum más rápido que en su lenguaje de origen.

El intercambio es deliberado: un pequeño aumento de disciplina en la
biblioteca estándar compra una gran reducción de cambios en el código de
usuario a lo largo de la vida del lenguaje.

## Dónde aparece esta regla {#where-the-rule-shows-up}

- **Colecciones** — [`stdlib/collections`](/es/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Memoria** — [`stdlib/mem`](/es/docs/stdlib/mem) (referencias CBGR y asignadores) y [`stdlib/base`](/es/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Texto** — [`stdlib/text`](/es/docs/stdlib/text) (`Text`, no `String`).
- **Errores y opcionalidad** — [`stdlib/base`](/es/docs/stdlib/base) (`Maybe`, `Result`, sin `Option`).
- **Asignación** — [`cookbook/arenas`](/es/docs/cookbook/arenas).

## Véase también {#see-also}

- **[Principios de ingeniería](/es/docs/foundations/principles)** — principio 2.
- **[Comparaciones](/es/docs/foundations/comparisons)** — cómo se ve
  frente a Rust, Swift y Haskell.
- **[Resumen del lenguaje](/es/docs/language/overview)** — dónde encaja
  la honestidad semántica en la pila de tipos.
- **[`stdlib/collections`](/es/docs/stdlib/collections)** — el catálogo
  de colecciones.
