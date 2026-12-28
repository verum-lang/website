---
sidebar_position: 3
title: Una struttura dati verificata
description: "Implementa una lista ordinata — e dimostra l'invariante di ordinamento con SMT."
locale: "it"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/it/docs/tutorials/verified-data-structure"
---

# Una struttura dati verificata {#a-verified-data-structure}

**Tempo: 60 minuti. Prerequisiti: [Tipi di raffinamento](/it/docs/language/refinement-types),
[Verifica graduale](/it/docs/verification/gradual-verification).**

Costruiremo `SortedList<T>` — una lista che il sistema di tipi garantisce
essere ordinata. Il compilatore dimostra che ogni mutazione preserva
l'invariante.

## Avvio rapido {#quick-start}

Esegui l'invariante principale di inserimento ordinato direttamente in
`fn main()` prima di aggiungere le dimostrazioni SMT formali:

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

## Configurazione del progetto {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Crea `src/sorted_list.vr` come mostrato di seguito, quindi esegui `verum verify` per scaricare gli obblighi `@verify(formal)` (Nota: `List<T>` fornisce anche un metodo integrato `is_sorted(&self)` per i controlli a runtime; qui definiamo un predicato libero puro in modo che il risolutore SMT possa rifletterlo direttamente).

## 1. Il tipo {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Lista ordinata con tipo di raffinamento: ogni operazione preserva
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Il predicato nominato — riflettibile in SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

A questo punto `SortedList<T>` è un raffinamento di `List<T>` — il
compilatore richiede che ogni valore di questo tipo soddisfi `is_sorted`.

## 2. Costruzione {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Vacuamente vero: la lista vuota non ha coppie adiacenti.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Il compilatore verifica entrambe le clausole `ensures`. I quantificatori
vacui vengono scaricati immediatamente.

## 3. Inserimento {#3-insertion}

Il caso difficile. Dobbiamo dimostrare che l'inserimento nella posizione
corretta preserva l'ordinamento.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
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

La precondizione `0 <= index < xs.len()` rende sicuro l'indicizzamento;
il risolutore dimostra che eliminare un elemento preserva l'ordinamento
(qualsiasi coppia adiacente rimanente era già una coppia nell'input).

## 5. Fusione (`merge`) {#5-merge}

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

Gli invarianti rappresentano il vero lavoro. Ogni ciclo porta con sé i fatti
induttivi necessari a preservare sia `is_sorted(&out)` sia `out.len() == i + j`:
1. Gli indici del ciclo restano entro i limiti (`0 <= i <= a.len()`, `0 <= j <= b.len()`),
   e una volta usciti dal ciclo principale almeno uno degli input è esaurito (`i == a.len() || j == b.len()`).
2. La lunghezza dell'output è uguale alla somma degli indici consumati (`out.len() == i + j`).
3. L'output è ordinato finora.
4. Ogni elemento nell'output è ≤ di ogni elemento non ancora consumato
   da `a` (e da `b` finché `b` può avere ancora elementi residui).

Anche entrambi i cicli di coda devono preservare gli invarianti di lunghezza e
di limite superiore — senza di essi, il risolutore non può scaricare
`result.len() == a.len() + b.len()` né dimostrare che ogni elemento accodato
rimanga ≥ del massimo precedente di `out`.

## 6. Test {#6-tests}

`verum test` individua le funzioni di primo livello `@test` e `@property` nei
file `.vr` sotto `tests/`. Crea `tests/sorted_list_test.vr`:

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

Nota che `insert_preserves_sort_forall` genera una normale `List<Int>` e la
ordina prima di chiamare `insert`. Il runner `@property` deriva automaticamente
generatori limitati per raffinamenti numerici su `Int` (come
`Int{ it >= 0 && it <= 100 }`), mentre i predicati strutturali sulle
collezioni come `is_sorted(self)` ricadono su una generazione non vincolata se
posti direttamente sul parametro — costruire una `SortedList<Int>` valida a
partire da una `List<Int>` generata garantisce che ogni caso campionato
soddisfi la precondizione e si riduca (shrink) in modo pulito.

## 7. Esecuzione {#7-run}

Esegui la verifica formale con `verum verify`, ed esegui i test unitari e di
proprietà con `verum test`:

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

Per impostazione predefinita, `@property` esegue 256 casi generati
(configurabile tramite `[test].proptest_cases` in `verum.toml` o
`@property(runs = ...)`).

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
