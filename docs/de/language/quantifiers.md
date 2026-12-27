---
sidebar_position: 32
title: Quantoren
description: "forall und exists — all- und existenzquantifizierte Ausdrücke."
locale: "de"
canonicalId: "language/quantifiers"
canonicalSha256: "a112f7ea48f5bb48"
slug: "/de/docs/language/quantifiers"
---

# Quantoren {#quantifiers}

Verum verfügt über **erstklassige Quantor-Ausdrücke** — `forall` und
`exists` —, die überall dort einsetzbar sind, wo ein Ausdruck erwartet wird:
in Verfeinerungen, `ensures`-/`requires`-Klauseln, `@verify`-Prüfungen und
Theoremaussagen. Sie sind **keine** Laufzeitprimitive; der Compiler senkt
sie für den Verifizierer auf SMT-Terme ab.

## Schnellstart {#quick-start}

Kombinieren Sie ein allquantifiziertes Ganzzahl-Theorem mit einem beschränkten Sammlungsprädikat in einem ausführbaren Modul:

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

## Die drei Bindungsformen {#the-three-binding-forms}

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

Die Grammatik vereint drei Stile:

### Typbasiert — *die Menge ist der Typ* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Lesart: „für jede ganze Zahl `x` gilt `x + 0 == x`“, „es existiert ein Float `y`
mit `y² = 2`“.

### Sammlungsbasiert — *die Menge ist ein Wert* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Lesart: „jedes Element von `xs` ist positiv“, „es gibt einen Administrator in
`users`“.

Der Sammlungsausdruck muss `IntoIterator` implementieren und sein Elementtyp
wird inferiert.

### Kombiniert — *expliziter Typ, expliziter Bereich* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Nützlich, wenn der Typ des Bereichs mehrdeutig ist (Generics, Literale,
Slice-Bereiche).

## Wächter — `where Q(x)` {#guards-where-q-x}

Eine optionale `where`-Klausel filtert den Bereich:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Semantisch ist `forall x in S where Q(x). P(x)` gleich `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` ist gleich `∃ x∈S. Q(x) ∧ P(x)`.

## Mehrfache Binder {#multiple-binders}

Quantoren akzeptieren eine kommagetrennte Liste von Bindungen:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // Liste enthält ein Duplikat
```

Spätere Binder können auf frühere Bezug nehmen — sie sind von links nach
rechts geschachtelt:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // sortiertes Array
```

Äquivalent zur expliziten Schachtelung `forall i. forall j. ...`.

## Wo sie erlaubt sind {#where-they-are-allowed}

### In Verfeinerungen {#in-refinements}

Quantoren in der `where`-Verfeinerung eines Typs schränken jeden Wert dieses Typs direkt ein, einschließlich der Indizierung `self[i]` und mehrzeiliger Binderlisten:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len() - 1. self[i] <= self[i + 1];

type UniqueIds is List<Int>
    where forall i in 0..self.len(),
                 j in 0..self.len()
                 where i != j. self[i] != self[j];
```

### In `requires` / `ensures` {#in-requires-ensures}

Vor- und Nachbedingungen von Funktionen:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### In `@verify` {#in-verify}

SMT-gestützte Spezifikationsprüfungen:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### In Theoremen und Lemmata {#in-theorems-and-lemmas}

Die Beweis-DSL verwendet sie routinemäßig — siehe
[proof-dsl](/de/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Muster als Binder {#patterns-as-binders}

Der Binder ist ein **Muster** (*Pattern*), nicht nur ein Bezeichner, sodass
Sie destrukturieren können:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Dies funktioniert, weil die Bindungsklausel des Quantors die `pattern`-Produktion
der Grammatik verwendet.

## Der Trenner `.` {#the-separator}

Der Rumpf eines Quantors wird durch `.` (einen literalen Punkt) eingeleitet.
Er ist immer erforderlich — er hält das Parsing zwischen der Binderliste
und dem Rumpf eindeutig:

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // Parse-Fehler — `.` erforderlich
```

## Semantik und Terminierung {#semantics-and-termination}

Quantoren sind **reine Logik**: Sie besitzen kein Laufzeit-Ausführungsmodell.
Verum versucht nicht, sie auszuwerten — es prüft sie.

- Über einer **endlichen** Sammlung (die `in`-Form) entfaltet ein SMT-Solver
  den Quantor typischerweise in eine Konjunktion oder Disjunktion.
- Über einem **unendlichen** Typ (z. B. `Int`) stützt sich der Verifizierer
  auf die SMT-Theorie (`QF_LIA`, `QF_NIA`, `QF_LRA`, Arrays usw.), um das
  Beweisziel zu entladen.

Wenn der SMT-Router aufgibt, erwägen Sie den Wechsel zu `@verify(thorough)`
(paralleles Portfolio) oder das Schreiben eines expliziten Beweises über
[proof-dsl](/de/docs/language/proof-dsl).

## Quantoren schreiben, die der SMT-Solver lösen kann {#writing-quantifiers-that-the-smt-solver-can-solve}

Einige Faustregeln:

1. **Bevorzugen Sie beschränkte Bereiche.** `forall i in 0..n. ...` ist fast immer
   einfacher als `forall i: Int. (0 <= i && i < n) => ...`.
2. **Entfalten Sie geschachtelte Quantoren.** `forall i. exists j. P` ist schwieriger
   als `exists j. forall i. P`, wenn die Wahl unabhängig von `i` ist.
   Ordnen Sie um, sofern es die Mathematik zulässt.
3. **Verwenden Sie Verfeinerungstypen, um Quantoren einzusparen.** Ein Typ wie
   `List<Int> { forall x in self. x > 0 }` verlagert den Quantor an die
   Typgrenze, sodass jede Aufrufstelle die Vorbedingung weglassen kann.
4. **Vermeiden Sie `exists` in Nachbedingungen.** Ein `ensures` mit `exists` ist
   eine **Skolemisierung** — der Solver muss einen Zeugen (*Witness*) liefern.
   Geben Sie nach Möglichkeit einen an.

## Notations-Spickzettel {#notation-cheatsheet}

| ∀ / ∃-Form                     | Verum-Syntax                             |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Siehe auch {#see-also}

- **[Verfeinerungstypen](/de/docs/language/refinement-types)**.
- **[Beweis-DSL](/de/docs/language/proof-dsl)** — Theoreme, Taktiken.
- **[Abhängige Typen](/de/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/de/docs/verification/smt-routing)**.
