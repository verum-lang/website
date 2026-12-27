---
sidebar_position: 32
title: Cuantificadores
description: "forall y exists: expresiones cuantificadas universal y existencialmente."
locale: "es"
canonicalId: "language/quantifiers"
canonicalSha256: "a112f7ea48f5bb48"
slug: "/es/docs/language/quantifiers"
---

# Cuantificadores {#quantifiers}

Verum dispone de **expresiones cuantificadoras de primera clase** —`forall` y
`exists`— utilizables en cualquier lugar donde se espere una expresión: dentro de
refinamientos, cláusulas `ensures` / `requires`, comprobaciones `@verify` y
sentencias de teoremas. **No** son primitivas en tiempo de ejecución; el compilador
las reduce a términos SMT para el verificador.

## Inicio rápido {#quick-start}

Combina un teorema entero cuantificado universalmente con un predicado acotado sobre colecciones en un mismo módulo ejecutable:

```verum
/// Bounded universal check over a concrete list paired with a universally quantified theorem.
theorem all_nonneg_squares(n: Int)
    requires n >= -1000 && n <= 1000
    ensures n * n >= 0
{
    proof by auto
}

fn all_positive(xs: &List<Int>) -> Bool {
    for x in xs {
        if *x <= 0 { return false; }
    }
    true
}

fn main() {
    let xs = [2, 5, 9, 12];
    assert(all_positive(&xs));
    print(f"quantifiers check ok: all {xs.len()} elements positive");
}
```

## Las tres formas de enlace {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

La gramática unifica tres estilos:

### Basado en tipos — *el conjunto es el tipo* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Se lee: «para todo entero `x`, `x + 0 == x`», «existe un flotante `y`
con `y² = 2`».

### Basado en colecciones — *el conjunto es un valor* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Se lee: «todo elemento de `xs` es positivo», «hay un administrador en
`users`».

La expresión de colección debe implementar `IntoIterator` y su tipo de elemento
se infiere.

### Combinado — *tipo explícito, dominio explícito* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Útil cuando el tipo del dominio es ambiguo (genéricos, literales,
rangos de slices).

## Guardas — `where Q(x)` {#guards-where-q-x}

Una cláusula opcional `where` filtra el dominio:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Semánticamente, `forall x in S where Q(x). P(x)` es `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` es `∃ x∈S. Q(x) ∧ P(x)`.

## Múltiples enlaces {#multiple-binders}

Los cuantificadores admiten una lista de enlaces separados por comas:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // la lista tiene un duplicado
```

Los enlaces posteriores pueden hacer referencia a los anteriores: se anidan de
izquierda a derecha:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // arreglo ordenado
```

Equivalente al anidamiento explícito `forall i. forall j. ...`.

## Dónde están permitidos {#where-they-are-allowed}

### En refinamientos {#in-refinements}

Los cuantificadores en un refinamiento `where` de un tipo restringen directamente cada valor de ese tipo, incluyendo la indexación `self[i]` y las listas de enlaces multilínea:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len() - 1. self[i] <= self[i + 1];

type UniqueIds is List<Int>
    where forall i in 0..self.len(),
                 j in 0..self.len()
                 where i != j. self[i] != self[j];
```

### En `requires` / `ensures` {#in-requires-ensures}

Precondiciones y postcondiciones de función:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### En `@verify` {#in-verify}

Comprobaciones de especificación respaldadas por SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### En teoremas y lemas {#in-theorems-and-lemmas}

El DSL de pruebas los utiliza habitualmente — véase
[proof-dsl](/es/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Patrones como enlaces {#patterns-as-binders}

El enlace es un **patrón**, no solo un identificador, por lo que puede
desestructurar:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Esto funciona porque la cláusula de enlace del cuantificador utiliza la producción
`pattern` de la gramática.

## El separador `.` {#the-separator}

El cuerpo de un cuantificador se introduce mediante `.` (un punto literal). Es
siempre obligatorio: mantiene el análisis sintáctico sin ambigüedades entre la
lista de enlaces y el cuerpo:

```verum
forall x: Int. x * 2 == x + x        // correcto
forall x: Int x * 2 == x + x         // error sintáctico — requiere `.`
```

## Semántica y terminación {#semantics-and-termination}

Los cuantificadores son **lógica pura**: no tienen modelo de ejecución en tiempo
de ejecución. Verum no intenta evaluarlos, sino comprobarlos.

- Sobre una colección **finita** (la forma `in`), un solucionador SMT
  normalmente desplegará el cuantificador en una conjunción o disyunción.
- Sobre un tipo **infinito** (p. ej., `Int`), el verificador se apoya en la
  teoría SMT (`QF_LIA`, `QF_NIA`, `QF_LRA`, arreglos, etc.) para descargar
  el objetivo.

Si el enrutador SMT desiste, considere cambiar a `@verify(thorough)`
(portafolio paralelo) o escribir una prueba explícita mediante
[proof-dsl](/es/docs/language/proof-dsl).

## Escritura de cuantificadores que el solucionador SMT pueda resolver {#writing-quantifiers-that-the-smt-solver-can-solve}

Algunas reglas prácticas:

1. **Prefiera dominios acotados.** `forall i in 0..n. ...` es casi siempre
   más fácil que `forall i: Int. (0 <= i && i < n) => ...`.
2. **Despliegue cuantificadores anidados.** `forall i. exists j. P` es más difícil
   que `exists j. forall i. P` cuando la elección es independiente de `i`.
   Reordene si las matemáticas lo permiten.
3. **Use tipos de refinamiento para elidir cuantificadores.** Un tipo como
   `List<Int> { forall x in self. x > 0 }` empuja el cuantificador hacia
   la frontera del tipo, permitiendo que cada punto de llamada omita la precondición.
4. **Evite `exists` en postcondiciones.** Un `ensures` con `exists` implica
   una **skolemización**: el solucionador debe producir un testigo. Proporcione
   uno cuando sea posible.

## Hoja de referencia de notación {#notation-cheatsheet}

| Forma ∀ / ∃                    | Sintaxis en Verum                        |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Véase también {#see-also}

- **[Tipos de refinamiento](/es/docs/language/refinement-types)**.
- **[DSL de pruebas](/es/docs/language/proof-dsl)** — teoremas, tácticas.
- **[Tipos dependientes](/es/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/es/docs/verification/smt-routing)**.
