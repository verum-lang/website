---
sidebar_position: 32
title: "Kwantyfikatory"
description: "forall i exists — wyrażenia kwantyfikowane uniwersalnie i egzystencjalnie."
locale: "pl"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/pl/docs/language/quantifiers"
---

# Kwantyfikatory {#quantifiers}

Verum udostępnia **pierwszoklasowe wyrażenia z kwantyfikatorami** — `forall` oraz `exists` — możliwe do użycia wszędzie tam, gdzie oczekiwane jest wyrażenie: wewnątrz uściśleń, w klauzulach `ensures` / `requires`, kontrolach `@verify` oraz w twierdzeniach. **Nie są** to prymitywy czasu wykonania; kompilator obniża je do termów SMT dla weryfikatora.

## Trzy formy wiązania {#the-three-binding-forms}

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

Gramatyka ujednolica trzy style zapisu:

### Oparte na typie — *zbiorem jest typ* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Czytamy: „dla każdej liczby całkowitej `x`, `x + 0 == x`”, „istnieje liczba zmiennoprzecinkowa `y` taka, że `y² = 2`”.

### Oparte na kolekcji — *zbiorem jest wartość* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Czytamy: „każdy element `xs` jest dodatni”, „w `users` istnieje administrator”.

Wyrażenie kolekcji musi implementować `IntoIterator`, a typ jej elementu jest wywnioskowany automatycznie.

### Łączone — *jawny typ, jawna dziedzina* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Przydatne wtedy, gdy typ dziedziny jest niejednoznaczny (parametry generyczne, literały, zakresy wycinków).

## Strażniki — `where Q(x)` {#guards-where-q-x}

Opcjonalna klauzula `where` filtruje dziedzinę:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Semantycznie `forall x in S where Q(x). P(x)` oznacza `∀ x∈S. Q(x) ⇒ P(x)`; `exists x in S where Q(x). P(x)` oznacza `∃ x∈S. Q(x) ∧ P(x)`.

## Wiele zmiennych wiążących {#multiple-binders}

Kwantyfikatory przyjmują listę wiązań rozdzielonych przecinkami:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // lista zawiera duplikat
```

Późniejsze wiązania mogą odwoływać się do wcześniejszych — są zagnieżdżone od lewej do prawej:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // posortowana tablica
```

Jest to równoważne jawnemu zagnieżdżeniu `forall i. forall j. ...`.

## Gdzie są dozwolone {#where-they-are-allowed}

### W uściśleniach {#in-refinements}

Kwantyfikatory w uściśleniu pola ograniczają każdą wartość:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="Dlaczego nawiasy i dlaczego w jednym wierszu"}

Zapis `self[i]` wewnątrz ciała kwantyfikatora jest odrzucany — `unexpected operator '=='` — podczas gdy `self[0] == 1` w uściśleniu bez kwantyfikatora oraz `xs[i]` dla parametru wewnątrz kwantyfikatora parsują się poprawnie. Obecnie działają dwa zapisy: `(self)[i]` oraz `self.get(i)`. Ponadto lista wiązań musi pozostać w jednym wierszu: `forall i in …,`, z `j in …` w kolejnym wierszu jest odrzucane.

:::

:::caution{title="Kwantyfikowane uściślenie na TYPIE nie parsuje się jeszcze"}
Sam kwantyfikator działa i samo `where` działa —
to właśnie ich połączenie w pozycji typu nie jest jeszcze akceptowane przez parser:

    type C is Int where value > 0;                        parsuje się
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  parsuje się
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

Plik `grammar/verum.ebnf` na to zezwala — `value_where_clause = 'where', ['value'], refinement_expr` oraz `refinement_expr = expression`, a kwantyfikator jest wyrażeniem. Gramatyka i ta strona są więc zgodne, natomiast parser pozostaje jeszcze w tyle.

Dopóki nie zostanie to uzupełnione, formę kwantyfikowaną należy zapisywać w klauzulach `requires` / `ensures` funkcji tworzących lub konsumujących daną wartość — opisanych w poniższej sekcji — które parsują się i są sprawdzane.
:::

### W `requires` / `ensures` {#in-requires-ensures}

Warunki wstępne i końcowe funkcji:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### W `@verify` {#in-verify}

Kontrole specyfikacji wspierane przez SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### W twierdzeniach i lematach {#in-theorems-and-lemmas}

DSL dowodowy korzysta z nich rutynowo — zobacz [proof-dsl](/pl/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Wzorce jako zmienne wiążące {#patterns-as-binders}

Zmienna wiążąca jest **wzorcem**, a nie tylko identyfikatorem, dzięki czemu można stosować destrukturyzację:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Działa to dlatego, że klauzula wiązania kwantyfikatora używa produkcji `pattern` z gramatyki.

## Separator `.` {#the-separator}

Ciało kwantyfikatora wprowadza znak `.` (dosłowna kropka). Jest on zawsze wymagany — zapobiega niejednoznaczności parsowania między listą wiązań a ciałem:

```verum
forall x: Int. x * 2 == x + x        // poprawnie
forall x: Int x * 2 == x + x         // błąd parsowania — wymagana `.`
```

## Semantyka i terminacja {#semantics-and-termination}

Kwantyfikatory to **czysta logika**: nie mają modelu wykonania w czasie rzeczywistym. Verum nie próbuje ich ewaluować — weryfikuje je.

- Dla **skończonej** kolekcji (forma `in`) solver SMT zazwyczaj rozwija kwantyfikator do koniunkcji lub dysjunkcji.
- Dla typu **nieskończonego** (np. `Int`) weryfikator polega na teorii SMT (`QF_LIA`, `QF_NIA`, `QF_LRA`, tablice itp.), aby rozstrzygnąć cel.

Jeśli router SMT się podda, warto rozważyć przełączenie na `@verify(thorough)` (równoległe portfolio) lub napisanie jawnego dowodu za pomocą [proof-dsl](/pl/docs/language/proof-dsl).

## Pisanie kwantyfikatorów, które solver SMT potrafi rozstrzygnąć {#writing-quantifiers-that-the-smt-solver-can-solve}

Kilka praktycznych wskazówek:

1. **Preferuj ograniczone dziedziny.** `forall i in 0..n. ...` jest niemal zawsze prostsze niż `forall i: Int. (0 <= i && i < n) => ...`.
2. **Rozdzielaj zagnieżdżone kwantyfikatory.** `forall i. exists j. P` jest trudniejsze niż `exists j. forall i. P`, gdy wybór nie zależy od `i`. Jeśli matematyka na to pozwala, zmień kolejność.
3. **Używaj typów uściślających do eliminowania kwantyfikatorów.** Typ taki jak `List<Int> { forall x in self. x > 0 }` przenosi kwantyfikator na granicę typu, pozwalając pominąć warunek wstępny w każdym miejscu wywołania.
4. **Unikaj `exists` w warunkach końcowych.** Klauzula `ensures` z `exists` oznacza **skolemizację** — solver musi wyprodukować świadka. Dostarcz go zawsze, gdy to możliwe.

## Ściągawka notacji {#notation-cheatsheet}

| Forma ∀ / ∃                    | Składnia Verum                           |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Zobacz też {#see-also}

- **[Typy uściślające](/pl/docs/language/refinement-types)**.
- **[DSL dowodowy](/pl/docs/language/proof-dsl)** — twierdzenia, taktyki.
- **[Typy zależne](/pl/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/pl/docs/verification/smt-routing)**.