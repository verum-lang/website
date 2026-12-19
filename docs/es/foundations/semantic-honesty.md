---
sidebar_position: 2
title: Honestidad semántica
description: Los tipos nombran lo que significan los valores, no cómo se almacenan.
locale: "es"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "79bd9957b59478c5"
slug: "/es/docs/foundations/semantic-honesty"
---

# Honestidad semántica {#semantic-honesty}

> El nombre de un tipo es una promesa sobre **lo que significa un valor**, no **cómo
> se almacena**.

Esta única regla, aplicada de forma consistente, es la razón por la que Verum se lee como
se lee — y es el primero de los
[principios de diseño](/es/docs/foundations/principles) del lenguaje. Esta página explica
qué significa, qué cuesta y qué prohíbe.

## El problema con los nombres operacionales {#the-problem-with-operational-names}

En la mayoría de los lenguajes de sistemas, la colección por defecto se llama `Vec<T>`
(Rust), `vector<T>` (C++) o `ArrayList<T>` (Java). El nombre
describe la disposición en memoria: un arreglo extensible de almacenamiento contiguo.

Pero quienes consumen la API rara vez se preocupan por la disposición en memoria. Les importa
que:

- está ordenada;
- pueden insertar al final en O(1) amortizado;
- pueden indexar en O(1).

No les importa si el almacenamiento es contiguo, si usa
crecimiento geométrico o si asigna en el montículo. Esas son
elecciones de implementación.

Cuando el nombre *es* la implementación, se acumulan tres costos:

1. **Renombrado como refactorización.** Cambiar `Vec` a `VecDeque` porque
   ahora también inserta al frente implica cambiar cada sitio de llamada —
   incluso aquellos a los que solo les importa que el tipo esté ordenado.
2. **APIs públicas con fugas de abstracción.** Una firma de función `fn process(xs:
   &Vec<Int>)` prohíbe a los llamadores pasar un `SmallVec` incluso cuando
   el cuerpo nunca toca la cola ni la capacidad.
3. **Deriva de la documentación.** Los nombres de tipos se convierten en pistas de
   microoptimización, no en garantías de comportamiento. Los lectores ya no pueden saber
   si `HashMap` se eligió por su O(1) promedio o
   porque el programador solo conocía un tipo de mapa.

Cuando el nombre *es el significado*, la implementación puede evolucionar — y
lo hace.

## Cómo nombra las cosas Verum {#how-verum-names-things}

| Concepto                                   | Tipo            | Nombre rechazado        |
|--------------------------------------------|-----------------|-------------------------|
| Colección ordenada                         | `List<T>`       | `Vec`, `ArrayList`      |
| Mapeo clave-valor                          | `Map<K, V>`     | `HashMap`, `Dict`       |
| Colección no ordenada                      | `Set<T>`        | `HashSet`               |
| Mapeo ordenado                             | `BTreeMap<K,V>` | `TreeMap`               |
| Cola de doble extremo                      | `Deque<T>`      | `VecDeque`              |
| Cola de prioridad                          | `BinaryHeap<T>` | `PriorityQueue`         |
| Texto UTF-8                                | `Text`          | `String`, `str`         |
| Asignación propia                          | `Heap<T>`       | `Box`                   |
| Asignación con conteo atómico de referencias | `Shared<T>`   | `Arc`, `Rc`, `shared_ptr` |
| Valor opcional                             | `Maybe<T>`      | `Option`, `Optional`    |
| Resultado falible                          | `Result<T, E>`  | —                       |
| Celda mutable compartida                   | `Cell<T>`       | `RefCell`               |
| Puntero con tiempo de vida acotado         | `&T`            | `*const T`, `*mut T`    |
| Manejador externo opaco                    | `Opaque<T>`     | `c_void*`               |

### Los casos difíciles {#the-tough-cases}

Unos pocos nombres en la tabla anterior *siguen* teniendo sabor a implementación:

- `BTreeMap<K, V>` — el «árbol B» (B-tree) es una estructura de datos concreta.
- `BinaryHeap<T>` — el «montículo binario» (binary heap) es una estructura de datos concreta.
- `Shared<T>` — manejador único con conteo de referencias; el contador atómico es
  semántico (la propuesta de hilos de Verum es compartir por defecto), pero la
  palabra «Shared» aún filtra una elección de implementación (conteo de referencias).

La regla es más flexible que «nunca menciones una estructura de datos». Es:
*nunca permitas que el nombre se comprometa con un detalle de implementación que podría
cambiar razonablemente*. Para `Map<K, V>`, la implementación puede alternar
entre tabla Swiss, árbol B, hash perfecto y estrategias elegidas por el
perfil del usuario; el nombre se mantiene. Para `BTreeMap<K, V>`, el «árbol B» es
fundamental — el usuario eligió un árbol B por su recorrido ordenado, las
consultas por rango en tiempo logarítmico y su comportamiento de caché. Llamarlo simplemente
`OrderedMap` sería mentir (una lista de saltos cumpliría el nombre
sin cumplir el contrato).

### `Heap` frente a `Box` {#heap-vs-box}

`Heap<T>` es una asignación propia en el montículo. El nombre es honesto:
*el valor vive en el montículo*. No afirma ser un puntero
inteligente. No afirma participar en el borrow checker de
ninguna manera mágica. Es aquello que mantiene vivo un valor en el
montículo.

`Box<T>` tiene la misma semántica pero el nombre — en los lenguajes que
lo usan — anuncia almacenamiento (una *caja*), no ubicación. Verum prefiere
`Heap<T>` porque el resto del lenguaje habla de
tiempos de vida — *dónde* vive un valor — mientras que `Box` habla de disposición en memoria.

## Consecuencias que se sienten cada día {#consequences-you-feel-every-day}

### Las pruebas son más claras {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int { ... }
```

no dice nada sobre cómo la pasa usted. Simulacros (mocks), generadores de propiedades
y accesorios de prueba (fixtures) se componen libremente. En lenguajes donde el tipo del
parámetro compromete a un búfer, cada adaptador de prueba tiene que asignar
exactamente la disposición anunciada.

### La documentación es más breve {#documentation-is-shorter}

La documentación de la API se lee como prosa. «Devuelve una lista de usuarios» es a la vez
preciso y exacto. La documentación de `List<T>` no necesita empezar con
«un búfer propio, extensible, contiguo y asignado en el montículo de elementos
`T`» — porque la `List<T>` de Verum *es* una lista de `T`, y
punto.

### La refactorización es local {#refactoring-is-local}

Cambiar una `List` interna a una `Deque` porque ahora necesita inserción al frente
en O(1) toca únicamente la definición y el código que depende de la
semántica de cola. El código que solo itera no cambia.

### La verificación es más fácil {#verification-is-easier}

Los predicados de refinamiento hablan de propiedades lógicas —
`self.is_sorted()`, `self.len() > 0` — no de geometría de búferes.
Los solucionadores SMT lo tienen mucho más fácil con `List` que con
`Vec<T, A: Allocator>`. El parámetro `Allocator` no aporta información
lógica; solo existe porque el lenguaje se comprometió a
exponerlo.

### El despacho guiado por perfiles es posible {#profile-guided-dispatch-is-possible}

El compilador de Verum tiene permitido sustituir un respaldo diferente de `List`
según datos de PGO: una carga de trabajo medida con mayoría de inserciones al principio podría
compilar `List<Int>` como un búfer circular; una carga de trabajo dominada por
inserciones en el medio podría compilar el mismo `List<Int>` como una cuerda (rope). Esto
solo es posible *porque el usuario no dejó escrito un compromiso*.

## Las salidas de escape {#the-escape-hatches}

Cuando realmente le importa la disposición en memoria — fronteras FFI, microoptimización
de localidad de caché, alineación específica — Verum ofrece salidas
explícitas.

### Solicitar un respaldo específico mediante atenuación de capacidades {#request-a-specific-backing-via-capability-attenuation}

```verum
// Exigir almacenamiento contiguo con un factor de crecimiento:
type PackedList<T> is List<T> with [Contiguous, GrowthFactor<2>];
```

Ahora `PackedList<Int>` es una `List<Int>` cuya implementación *debe*
ser contigua y duplicarse al crecer. El nombre atenuado expresa un
contrato más fuerte; los llamadores que meramente desean acceso ordenado siguen
aceptando `&List<T>` (el subtipado de capacidades admite el tipo más estricto).

### Bajar al almacenamiento subyacente crudo {#drop-to-the-raw-backing-store}

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

Úselo cuando necesite llamar a código C que espera una disposición de memoria
específica. `@repr(C)` hace explícita la decisión de disposición; el tipo
no pretende ser una lista de Verum.

### Usar una referencia por niveles para rendimiento {#use-a-tiered-reference-for-performance}

El [sistema de referencias de tres niveles](/es/docs/language/references) es el
escape más común de la capa semántica: promueva una `&List<T>` a
`&checked List<T>` cuando el análisis de escape pueda demostrar que el contador CBGR
es innecesario, o a `&unsafe List<T>` cuando usted asuma la prueba de
seguridad.

## Lo que la honestidad semántica *no* es {#what-semantic-honesty-is-not}

- No es «no menciones implementaciones en ningún sitio». Mencionamos
  árboles B cuando el árbol B es el objetivo.
- No es «usa protocolos abstractos en todas partes». Los protocolos son una
  salida más débil — una función que *solo* es genérica sobre `Sequence`
  suele pagar tanto en tiempo de compilación como en legibilidad. Los tipos concretos
  semánticamente honestos son el valor por defecto; los protocolos genéricos son
  la generalización.
- No es «prohibir nombres operacionales en código de usuario». Si su programa
  necesita legítimamente una SwissTable, llámela `SwissTable`. La regla
  se aplica a la *superficie pública de la biblioteca estándar*.

## Lo que pagamos a cambio {#what-we-pay-for}

La honestidad semántica no es gratuita. Específicamente:

- **Un poco más de maquinaria de protocolos en la stdlib.** `List<T>`
  implementa `Sequence`, `RandomAccess`, `MutableSequence` y
  `FromIterator<T>` para que las funciones puedan ser genéricas sobre las
  propiedades garantizadas. Esto cuesta un poco de complejidad en la stdlib.
- **El despacho de implementación guiado por perfiles añade complejidad** al
  sistema de compilación. Los datos de PGO deben estar disponibles. Cuando no lo están, se
  incorpora un valor por defecto sensato.
- **Costo de aprendizaje.** Quienes están familiarizados con `Vec` / `HashMap` /
  `Option` dedican uno o dos minutos a asociar nombres. Después de eso
  leen programas Verum más rápido de lo que leen su lenguaje de origen.

El compromiso es deliberado: un pequeño aumento en la complejidad de la stdlib compra
una gran reducción en el desgaste del código de usuario a lo largo de la vida útil del
lenguaje.

## Dónde aparece la regla {#where-the-rule-shows-up}

- **Colecciones** — [`stdlib/collections`](/es/docs/stdlib/collections).
- **Memoria** — [`stdlib/mem`](/es/docs/stdlib/mem), [Heap, Shared, Rc].
- **Texto** — [`stdlib/text`](/es/docs/stdlib/text) (`Text`, no `String`).
- **Errores** — [`stdlib/base`](/es/docs/stdlib/base)
  (`Maybe`, `Result`, sin `Option`).
- **Asignación** — [`cookbook/arenas`](/es/docs/cookbook/arenas).

## Véase también {#see-also}

- **[Principios de diseño](/es/docs/foundations/principles)** — principio 1.
- **[Comparaciones](/es/docs/foundations/comparisons)** — cómo se ve esto
  junto a Rust, Swift y Haskell.
- **[Visión general del lenguaje](/es/docs/language/overview)** — dónde encaja la
  honestidad semántica en la pila de tipos.
- **[`stdlib/collections`](/es/docs/stdlib/collections)** — el
  catálogo de colecciones.
