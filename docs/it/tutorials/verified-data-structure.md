---
sidebar_position: 3
title: Una struttura dati verificata
description: "Implementa una lista ordinata — e dimostra l'invariante di ordinamento con SMT."
locale: "it"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "496cb43a04995bb3"
slug: "/it/docs/tutorials/verified-data-structure"
---

# Una struttura dati verificata {#a-verified-data-structure}

**Tempo: 60 minuti. Prerequisiti: [Tipi di raffinamento](/it/docs/language/refinement-types),
[Verifica graduale](/it/docs/verification/gradual-verification).**

Costruiremo `SortedList<T>` — una lista che il sistema di tipi garantisce
essere ordinata. Il compilatore dimostra che ogni mutazione preserva
l'invariante.

## 1. Il tipo {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Lista ordinata con tipo di raffinamento: ogni operazione preserva
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Il predicato nominato — riflettibile in SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

A questo punto `SortedList<T>` è un raffinamento di `List<T>` — il
compilatore richiede che ogni valore di questo tipo soddisfi `is_sorted`.

## 2. Costruzione {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Vacuamente vero: la lista vuota non ha coppie adiacenti.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Il compilatore verifica entrambe le clausole `ensures`. I quantificatori
vacui vengono scaricati immediatamente — la prima dimostrazione richiede al
risolutore ~8 ms.

## 3. Inserimento {#3-insertion}

Il caso difficile. Dobbiamo dimostrare che l'inserimento nella posizione
corretta preserva l'ordinamento.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point restituisce il primo indice i tale che out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Cosa deve dimostrare il risolutore**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

Il backend SMT ricava questo da:

1. `pos` soddisfa `∀ j < pos. xs[j] < x` e `∀ j ≥ pos. xs[j] ≥ x`
   (la definizione riflessa di `partition_point`).
2. La lista originale `xs` è ordinata (dal tipo di ingresso).
3. Analisi per casi su `i`: l'unico caso interessante è quando `i = pos - 1`
   oppure `i = pos`, dove il nuovo elemento è adiacente.

## 4. Rimozione {#4-removal}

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

La precondizione `0 <= index < xs.len()` rende sicuro l'indicizzamento;
il risolutore dimostra che eliminare un elemento preserva l'ordinamento
(qualsiasi coppia adiacente rimanente era già una coppia nell'input).

## 5. Fusione (`merge`) {#5-merge}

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

Gli invarianti rappresentano il vero lavoro. Ogni riga codifica:
1. Gli indici del ciclo rientrano nei limiti.
2. La lunghezza dell'output è la somma degli indici consumati.
3. L'output è ordinato finora.
4. Ogni elemento nell'output è ≤ di ogni elemento non ancora consumato
   da `a`.
5. Lo stesso vale per `b`.

Con tutti e cinque gli invarianti, il risolutore può scaricare la
postcondizione. Senza (4) e (5), non può — l'inserimento finale di un
elemento lascerebbe un'adiacenza non dimostrata.

## 6. Test {#6-tests}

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

I test di proprietà sono particolarmente preziosi per il codice con tipi di
raffinamento — convalidano le dimostrazioni del risolutore rispetto a input
casuali.

## 7. Esecuzione {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal,   9 ms)
   [verify] SortedList.merge       ✓ (formal, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

## Risoluzione dei problemi {#troubleshooting}

Se `merge` impiega > 5 s per la verifica, prova a:

- Passare a `@verify(thorough)` specificamente su `merge` — questo mette in
  gara gli adattatori del risolutore disponibili e la ricerca di prove
  basata su tattiche; il ragionamento specializzato sui quantificatori di
  un adattatore è spesso più rapido sui `forall` annidati.
- Suddividere gli invarianti 4 e 5 in predicati ausiliari separati che
  danno un nome alla proprietà di adiacenza.
- Lasciare che la cache delle prove persista tra un'esecuzione e l'altra
  (attiva per impostazione predefinita): la prima compilazione lenta non
  si ripeterà.

## Cosa hai imparato {#what-you-learned}

- `SortedList<T>` come raffinamento di `List<T>`.
- Predicati riflessi — le funzioni pure che diventano definizioni SMT.
- Postcondizioni `where ensures`.
- Invarianti di ciclo: **ogni** passo induttivo deve essere esplicitato.
- `decreases` per la terminazione.
- Il risolutore SMT dimostra gli invarianti; sei tu a scriverli.

## Prossimi passi {#next}

- **[Dimostrazioni](/it/docs/verification/proofs)** — quando SMT non basta,
  scrivi un termine di prova.
- **[Instradamento SMT](/it/docs/verification/smt-routing)** — come gli
  adattatori del risolutore decidono cosa inviare.
- **[Pattern di raffinamento](/it/docs/cookbook/refinements)** — gli idiomi
  comuni.
