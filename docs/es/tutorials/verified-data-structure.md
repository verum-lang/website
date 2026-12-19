---
sidebar_position: 3
title: Una estructura de datos verificada
description: Implementa una lista ordenada y demuestra el invariante de ordenamiento con SMT.
locale: "es"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "7f5ff687dc614634"
slug: "/es/docs/tutorials/verified-data-structure"
---

# Una estructura de datos verificada {#a-verified-data-structure}

**Tiempo: 60 minutos. Prerrequisitos: [Tipos de refinamiento](/es/docs/language/refinement-types),
[Verificación gradual](/es/docs/verification/gradual-verification).**

Construiremos `SortedList<T>`: una lista en la que el sistema de tipos garantiza
que está ordenada. El compilador demuestra que cada mutación preserva el invariante.

## 1. El tipo {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Una lista ordenada con tipo de refinamiento: cada operación preserva
/// `xs[i] <= xs[i+1]`.
pub type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// El predicado con nombre — reflejable en SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

En este punto, `SortedList<T>` es un refinamiento de `List<T>`: el
compilador exige que todo valor de este tipo satisfaga `is_sorted`.

## 2. Construcción {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Verdadero por vacuidad: una lista vacía no tiene pares adyacentes.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

El compilador comprueba ambas cláusulas `ensures`. Los cuantificadores vacuos
se descargan de inmediato: la primera demostración le toma al solucionador ~8 ms.

## 3. Inserción {#3-insertion}

El caso difícil. Necesitamos demostrar que insertar en la posición correcta
preserva el ordenamiento.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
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
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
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
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Los invariantes son el verdadero trabajo. Cada línea codifica:
1. Los índices del bucle están dentro de los límites.
2. La longitud de la salida es la suma de los índices consumidos.
3. La salida está ordenada hasta el momento.
4. Todo elemento de la salida es ≤ todo elemento aún no consumido
   de `a`.
5. Lo mismo para `b`.

Con los cinco invariantes, el solucionador puede descargar la poscondición.
Sin (4) y (5), no puede: la inserción del último elemento dejaría
sin demostrar la adyacencia.

## 6. Pruebas {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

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
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

Las pruebas basadas en propiedades son especialmente valiosas para el código con tipos de refinamiento:
validan las demostraciones del solucionador frente a entradas aleatorias.

## 7. Ejecución {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal/smt-backend,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal/smt-backend,   9 ms)
   [verify] SortedList.merge       ✓ (formal/smt-backend, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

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
