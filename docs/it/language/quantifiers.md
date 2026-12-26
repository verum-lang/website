---
sidebar_position: 32
title: Quantificatori
description: "forall ed exists — espressioni quantificate universalmente ed esistenzialmente."
locale: "it"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/it/docs/language/quantifiers"
---

# Quantificatori {#quantifiers}

Verum dispone di **espressioni con quantificatori di prima classe** — `forall`
ed `exists` — utilizzabili ovunque sia attesa un'espressione: all'interno di
raffinamenti, clausole `ensures` / `requires`, controlli `@verify` ed enunciati
di teoremi. **Non** sono primitive a runtime; il compilatore le abbassa in
termini SMT per il verificatore.

## Le tre forme di binding {#the-three-binding-forms}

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

La grammatica unifica tre stili:

### Basata sul tipo — *l'insieme è il tipo* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Si legge: «per ogni intero `x`, `x + 0 == x`», «esiste un float `y` tale che
`y² = 2`».

### Basata sulla collezione — *l'insieme è un valore* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Si legge: «ogni elemento di `xs` è positivo», «esiste un amministratore in
`users`».

L'espressione di collezione deve implementare `IntoIterator` e il tipo dei suoi
elementi viene inferito.

### Combinata — *tipo esplicito, dominio esplicito* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Utile quando il tipo del dominio è ambiguo (generici, letterali, intervalli su
slice).

## Guardie — `where Q(x)` {#guards-where-q-x}

Una clausola `where` facoltativa filtra il dominio:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Semanticamente, `forall x in S where Q(x). P(x)` è `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` è `∃ x∈S. Q(x) ∧ P(x)`.

## Binder multipli {#multiple-binders}

I quantificatori accettano un elenco di binding separati da virgola:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // list has a duplicate
```

I binder successivi possono fare riferimento a quelli precedenti: vengono
annidati da sinistra a destra:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // sorted array
```

Equivale all'annidamento esplicito `forall i. forall j. ...`.

## Dove sono consentiti {#where-they-are-allowed}

### Nei raffinamenti {#in-refinements}

I quantificatori sul raffinamento di un campo vincolano ogni valore:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="Perché le parentesi e perché su una sola riga"}

`self[i]` all'interno del corpo di un quantificatore viene rifiutato —
`unexpected operator '=='` — mentre `self[0] == 1` in un raffinamento senza
quantificatore e `xs[i]` per un parametro al suo interno vengono entrambi
analizzati correttamente. `(self)[i]` e `self.get(i)` sono le due scritture che
funzionano oggi. Inoltre, l'elenco dei binder deve restare su una sola riga:
`forall i in …,` con `j in …` alla riga successiva viene rifiutato.

:::

:::caution{title="Un raffinamento quantificato su un TIPO non viene ancora analizzato sintatticamente"}
Il quantificatore va bene e il `where` va bene —
è la coppia, in posizione di tipo, che il parser non accetta:

    type C is Int where value > 0;                        parses
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  parses
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` lo consente — `value_where_clause = 'where',
['value'], refinement_expr` e `refinement_expr = expression`, e un
quantificatore è un'espressione. Quindi la grammatica e questa pagina
concordano, ed è il parser a essere rimasto indietro.

Finché non si allinea, scrivi la forma quantificata in `requires` / `ensures`
sulle funzioni che costruiscono o consumano il valore — la sezione seguente —
che viene analizzata e verificata.
:::

### In `requires` / `ensures` {#in-requires-ensures}

Precondizioni e postcondizioni delle funzioni:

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

Verifiche delle specifiche supportate da SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### Nei teoremi e nei lemmi {#in-theorems-and-lemmas}

Il DSL delle prove li utilizza abitualmente — consulta
[proof-dsl](/it/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Pattern come binder {#patterns-as-binders}

Il binder è un **pattern**, non soltanto un identificatore, quindi puoi
destrutturare:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Ciò funziona perché la clausola di binding del quantificatore utilizza la
produzione `pattern` della grammatica.

## Il separatore `.` {#the-separator}

Il corpo di un quantificatore è introdotto da `.` (un punto letterale). È
sempre obbligatorio: mantiene l'analisi sintattica priva di ambiguità tra
l'elenco dei binder e il corpo:

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // parse error — need `.`
```

## Semantica e terminazione {#semantics-and-termination}

I quantificatori sono **logica pura**: non hanno alcun modello di esecuzione a
runtime. Verum non tenta di valutarli — li verifica.

- Su una collezione **finita** (la forma `in`), un risolutore SMT tipicamente
  svolge il quantificatore in una congiunzione o disgiunzione.
- Su un tipo **infinito** (ad es. `Int`), il verificatore si affida alla teoria
  SMT (`QF_LIA`, `QF_NIA`, `QF_LRA`, array, ecc.) per chiudere il goal.

Se il router SMT rinuncia, valuta di passare a `@verify(thorough)` (portafoglio
parallelo) oppure di scrivere una prova esplicita tramite
[proof-dsl](/it/docs/language/proof-dsl).

## Scrivere quantificatori risolvibili dal risolutore SMT {#writing-quantifiers-that-the-smt-solver-can-solve}

Alcune regole pratiche:

1. **Preferisci domini limitati.** `forall i in 0..n. ...` è quasi sempre più
   facile di `forall i: Int. (0 <= i && i < n) => ...`.
2. **Svolgi i quantificatori annidati.** `forall i. exists j. P` è più difficile
   di `exists j. forall i. P` quando la scelta è indipendente da `i`. Riordina
   se la matematica lo consente.
3. **Usa i tipi di raffinamento per elidere i quantificatori.** Un tipo come
   `List<Int> { forall x in self. x > 0 }` spinge il quantificatore al confine
   del tipo, consentendo a ogni punto di chiamata di omettere la precondizione.
4. **Evita `exists` nelle postcondizioni.** Un `ensures` con `exists` è una
   **skolemizzazione**: il risolutore deve produrre un testimone. Forniscine uno
   quando è possibile.

## Riepilogo della notazione {#notation-cheatsheet}

| Forma ∀ / ∃                    | Sintassi Verum                           |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Vedi anche {#see-also}

- **[Tipi di raffinamento](/it/docs/language/refinement-types)**.
- **[DSL delle prove](/it/docs/language/proof-dsl)** — teoremi, tattiche.
- **[Tipi dipendenti](/it/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/it/docs/verification/smt-routing)**.
