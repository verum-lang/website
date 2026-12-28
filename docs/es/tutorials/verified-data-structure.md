---
sidebar_position: 3
title: Una estructura de datos verificada
description: Implementa una lista ordenada y demuestra el invariante de ordenamiento con SMT.
locale: "es"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/es/docs/tutorials/verified-data-structure"
---

# Una estructura de datos verificada {#a-verified-data-structure}

**Tiempo: 60 minutos. Prerrequisitos: [Tipos de refinamiento](/es/docs/language/refinement-types),
[Verificación gradual](/es/docs/verification/gradual-verification).**

Construiremos `SortedList<T>`: una lista en la que el sistema de tipos garantiza
que está ordenada. El compilador demuestra que cada mutación preserva el invariante.

## Inicio rápido {#quick-start}

Ejecuta el invariante central de inserción ordenada directamente en `fn main()` antes de añadir demostraciones SMT formales:

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Configuración del proyecto {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Crea `src/sorted_list.vr` como se muestra a continuación y luego ejecuta `verum verify` para descargar las obligaciones `@verify(formal)` (Nota: `List<T>` también proporciona un método integrado `is_sorted(&self)` para comprobaciones en tiempo de ejecución; aquí definimos un predicado libre puro para que el solucionador SMT pueda reflejarlo directamente).

## 1. El tipo {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Una lista ordenada con tipo de refinamiento: cada operación preserva
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// El predicado con nombre — reflejable en SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

En este punto, `SortedList<T>` es un refinamiento de `List<T>`: el
compilador exige que todo valor de este tipo satisfaga `is_sorted`.

## 2. Construcción {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Verdadero por vacuidad: una lista vacía no tiene pares adyacentes.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

El compilador comprueba ambas cláusulas `ensures`. Los cuantificadores vacuos
se descargan de inmediato.

## 3. Inserción {#3-insertion}

El caso difícil. Necesitamos demostrar que insertar en la posición correcta
preserva el ordenamiento.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point devuelve el primer índice i tal que out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Lo que el solucionador necesita demostrar**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

El backend SMT obtiene esto a partir de:

1. `pos` satisface `∀ j < pos. xs[j] < x` y `∀ j ≥ pos. xs[j] ≥ x`
   (la definición reflejada de `partition_point`).
2. La lista original `xs` está ordenada (por el tipo de entrada).
3. Análisis por casos sobre `i`: el único caso interesante es cuando `i = pos - 1`
   o `i = pos`, donde el nuevo elemento es adyacente.

## 4. Eliminación {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

La precondición `0 <= index < xs.len()` hace que el indexado sea seguro;
el solucionador demuestra que eliminar un elemento preserva el ordenamiento
(cualquier par adyacente restante ya era un par en la entrada).

## 5. Fusión {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Los invariantes son el verdadero trabajo. Cada bucle porta los hechos inductivos
necesarios para preservar tanto `is_sorted(&out)` como `out.len() == i + j`:
1. Los índices del bucle permanecen dentro de los límites (`0 <= i <= a.len()`,
   `0 <= j <= b.len()`), y una vez que sale el bucle principal al menos una
   entrada está agotada (`i == a.len() || j == b.len()`).
2. La longitud de la salida equivale a la suma de los índices consumidos (`out.len() == i + j`).
3. La salida está ordenada hasta el momento.
4. Todo elemento de la salida es ≤ todo elemento aún no consumido
   de `a` (y de `b` mientras `b` pueda tener aún elementos restantes).

Ambos bucles finales deben preservar también los invariantes de longitud y de
cota superior; sin ellos, el solucionador no puede descargar
`result.len() == a.len() + b.len()` ni demostrar que cada elemento añadido al
final permanece ≥ el máximo anterior de `out`.

## 6. Pruebas {#6-tests}

`verum test` descubre funciones `@test` y `@property` de nivel superior en
archivos `.vr` bajo `tests/`. Crea `tests/sorted_list_test.vr`:

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

Observa que `insert_preserves_sort_forall` genera una `List<Int>` simple y la
ordena antes de llamar a `insert`. El ejecutor de `@property` deriva
generadores acotados automáticamente para refinamientos numéricos de `Int` (como
`Int{ it >= 0 && it <= 100 }`), mientras que los predicados estructurales de
colecciones como `is_sorted(self)` recurren a generación sin restricciones si se
colocan directamente sobre el parámetro: construir una `SortedList<Int>` válida
a partir de una `List<Int>` generada garantiza que cada caso muestreado
satisfaga la precondición y se reduzca (*shrink*) limpiamente.

## 7. Ejecución {#7-run}

Ejecuta la verificación formal con `verum verify` y ejecuta las pruebas
unitarias y de propiedades con `verum test`:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

Por defecto, `@property` ejecuta 256 casos generados (configurable mediante
`[test].proptest_cases` en `verum.toml` o `@property(runs = ...)`).

## Resolución de problemas {#troubleshooting}

Si `merge` tarda > 5 s en verificarse, prueba:

- Escalar a `@verify(thorough)` específicamente en `merge`: esto hace competir
  a los adaptadores de solucionador disponibles y la búsqueda de pruebas basada en tácticas; el razonamiento especializado
  sobre cuantificadores del adaptador suele ser más rápido con `forall` anidados.
- Dividir los invariantes 4 y 5 en predicados auxiliares separados que
  den nombre a la propiedad de adyacencia.
- Dejar que la caché de pruebas persista entre ejecuciones (activada por defecto) para que la
  primera compilación lenta no se repita.

## Lo que aprendiste {#what-you-learned}

- `SortedList<T>` como un refinamiento de `List<T>`.
- Predicados reflejados: las funciones puras que se convierten en definiciones
  SMT.
- Poscondiciones `where ensures`.
- Invariantes de bucle: **cada** paso inductivo debe quedar explícito.
- `decreases` para la terminación.
- El solucionador SMT demuestra los invariantes; tú los escribes.

## Siguiente {#next}

- **[Pruebas](/es/docs/verification/proofs)** — cuando SMT no basta,
  escribe un término de prueba.
- **[Enrutamiento SMT](/es/docs/verification/smt-routing)** — cómo deciden los adaptadores de solucionador
  qué despachar.
- **[Patrones de refinamiento](/es/docs/cookbook/refinements)** — los modismos
  habituales.
