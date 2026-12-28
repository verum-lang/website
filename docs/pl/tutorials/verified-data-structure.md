---
sidebar_position: 3
title: Zweryfikowana struktura danych
description: Zaimplementuj posortowaną listę — i udowodnij niezmiennik sortowania za pomocą SMT.
locale: "pl"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/pl/docs/tutorials/verified-data-structure"
---

# Zweryfikowana struktura danych {#a-verified-data-structure}

**Czas: 60 minut. Wymagania wstępne: [Typy uściślające](/pl/docs/language/refinement-types),
[Weryfikacja stopniowa](/pl/docs/verification/gradual-verification).**

Zbudujemy `SortedList<T>` — listę, dla której system typów gwarantuje, że jest posortowana. Kompilator dowodzi, że każda mutacja zachowuje ten niezmiennik.

## Szybki start {#quick-start}

Uruchom podstawowy niezmiennik wstawiania z zachowaniem porządku bezpośrednio
w `fn main()`, zanim dodasz formalne dowody SMT:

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

## Konfiguracja projektu {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Utwórz plik `src/sorted_list.vr` zgodnie z poniższym opisem, a następnie uruchom `verum verify`, aby zamknąć zobowiązania `@verify(formal)` (Uwaga: `List<T>` udostępnia także wbudowaną metodę `is_sorted(&self)` do sprawdzeń w czasie wykonania; tutaj definiujemy czysty wolny predykat, aby solwer SMT mógł go bezpośrednio odzwierciedlić).

## 1. Typ {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Posortowana lista z typem uściślającym: każda operacja zachowuje
/// warunek `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Nazwany predykat — podlegający refleksji do SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

W tym miejscu `SortedList<T>` jest uściśleniem typu `List<T>` — kompilator wymaga, aby każda wartość tego typu spełniała `is_sorted`.

## 2. Konstrukcja {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Pusto spełnione (vacuously true): pusta lista nie ma sąsiednich par.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Kompilator sprawdza obie klauzule `ensures`. Pusto spełnione kwantyfikatory rozstrzygają się natychmiast.

## 3. Wstawianie {#3-insertion}

Trudniejszy przypadek. Musimy udowodnić, że wstawienie elementu na właściwą pozycję zachowuje uporządkowanie.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point zwraca pierwszy indeks i taki, że out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Co musi udowodnić solver**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

Backend SMT uzyskuje to z następujących faktów:

1. `pos` spełnia `∀ j < pos. xs[j] < x` oraz `∀ j ≥ pos. xs[j] ≥ x`
   (refleksyjna definicja funkcji `partition_point`).
2. Pierwotna lista `xs` jest posortowana (z typu wejściowego).
3. Analiza przypadków względem `i`: jedyny nietrywialny przypadek zachodzi wtedy, gdy `i = pos - 1` lub `i = pos`, gdzie nowy element znajduje się na sąsiedniej pozycji.

## 4. Usuwanie {#4-removal}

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

Warunek wstępny `0 <= index < xs.len()` gwarantuje bezpieczeństwo indeksowania; solver dowodzi, że usunięcie jednego elementu zachowuje uporządkowanie (każda pozostała sąsiednia para była już parą w danych wejściowych).

## 5. Scalanie {#5-merge}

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

To właśnie niezmienniki pętli wykonują zasadniczą pracę. Każda pętla przenosi fakty indukcyjne potrzebne do zachowania zarówno `is_sorted(&out)`, jak i `out.len() == i + j`:
1. Indeksy pętli mieszczą się w granicach (`0 <= i <= a.len()`, `0 <= j <= b.len()`), a po zakończeniu głównej pętli co najmniej jedno wejście zostało wyczerpane (`i == a.len() || j == b.len()`).
2. Długość listy wynikowej równa się sumie przetworzonych indeksów (`out.len() == i + j`).
3. Lista wynikowa jest dotychczas posortowana.
4. Każdy element na liście wynikowej jest ≤ od każdego jeszcze nieprzetworzonego elementu z `a` (oraz z `b`, dopóki `b` może mieć jeszcze pozostałe elementy).

Obie pętle końcowe również muszą zachowywać niezmienniki długości i ograniczenia górnego — bez nich solver nie potrafi rozstrzygnąć `result.len() == a.len() + b.len()` ani udowodnić, że każdy dopisywany element ogona pozostaje ≥ od poprzedniego maksimum w `out`.

## 6. Testy {#6-tests}

`verum test` wyszukuje funkcje najwyższego poziomu `@test` oraz `@property` w plikach `.vr` pod `tests/`. Utwórz `tests/sorted_list_test.vr`:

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

Zauważ, że `insert_preserves_sort_forall` generuje zwykłą listę `List<Int>` i sortuje ją przed wywołaniem `insert`. Runner `@property` automatycznie wyprowadza ograniczone generatory dla liczbowych uściśleń `Int` (takich jak `Int{ it >= 0 && it <= 100 }`), natomiast strukturalne predykaty kolekcji, takie jak `is_sorted(self)`, przechodzą na generację bez ograniczeń, jeśli zostaną umieszczone bezpośrednio na parametrze — skonstruowanie poprawnej `SortedList<Int>` z wygenerowanej `List<Int>` gwarantuje, że każdy próbkowany przypadek spełnia warunek wstępny i redukuje się czysto.

## 7. Uruchomienie {#7-run}

Uruchom weryfikację formalną poleceniem `verum verify`, a testy jednostkowe i własnościowe poleceniem `verum test`:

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

Domyślnie `@property` uruchamia 256 wygenerowanych przypadków (konfigurowalne przez `[test].proptest_cases` w `verum.toml` lub `@property(runs = ...)`).

## Rozwiązywanie problemów {#troubleshooting}

Jeśli weryfikacja `merge` trwa dłużej niż 5 s, spróbuj następujących kroków:

- Podnieś poziom weryfikacji do `@verify(thorough)` wyłącznie dla `merge` — uruchamia to równolegle dostępne adaptery solverów oraz wyszukiwanie dowodów oparte na taktykach; wyspecjalizowane rozumowanie kwantyfikatorowe adapterów jest często szybsze dla zagnieżdżonych kwantyfikatorów `forall`.
- Rozbij niezmienniki 4 i 5 na osobne predykaty pomocnicze, które nazywają własność sąsiedztwa.
- Pozwól na utrzymywanie pamięci podręcznej dowodów między uruchomieniami (domyślnie włączona), dzięki czemu pierwsza wolniejsza kompilacja nie będzie się powtarzać.

## Czego się nauczyłeś {#what-you-learned}

- `SortedList<T>` jako uściślenie typu `List<T>`.
- Predykaty podlegające refleksji — czyste funkcje, które stają się definicjami SMT.
- Warunki końcowe `where ensures`.
- Niezmienniki pętli: **każdy** krok indukcyjny musi zostać jawnie opisany.
- Klauzula `decreases` do dowodzenia terminacji.
- Solver SMT dowodzi niezmienników; to Ty je formułujesz.

## Co dalej {#next}

- **[Dowody](/pl/docs/verification/proofs)** — kiedy SMT nie wystarcza, napisz term dowodowy.
- **[Trasowanie SMT](/pl/docs/verification/smt-routing)** — jak adaptery solverów decydują, dokąd skierować zapytanie.
- **[Wzorce uściśleń](/pl/docs/cookbook/refinements)** — najczęstsze idiomy.
