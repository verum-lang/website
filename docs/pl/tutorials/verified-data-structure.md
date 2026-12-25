---
sidebar_position: 3
title: Zweryfikowana struktura danych
description: Zaimplementuj posortowaną listę — i udowodnij niezmiennik sortowania za pomocą SMT.
locale: "pl"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "496cb43a04995bb3"
slug: "/pl/docs/tutorials/verified-data-structure"
---

# Zweryfikowana struktura danych {#a-verified-data-structure}

**Czas: 60 minut. Wymagania wstępne: [Typy uściślające](/pl/docs/language/refinement-types),
[Weryfikacja stopniowa](/pl/docs/verification/gradual-verification).**

Zbudujemy `SortedList<T>` — listę, dla której system typów gwarantuje, że jest posortowana. Kompilator dowodzi, że każda mutacja zachowuje ten niezmiennik.

## 1. Typ {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Posortowana lista z typem uściślającym: każda operacja zachowuje
/// warunek `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Nazwany predykat — podlegający refleksji do SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

W tym miejscu `SortedList<T>` jest uściśleniem typu `List<T>` — kompilator wymaga, aby każda wartość tego typu spełniała `is_sorted`.

## 2. Konstrukcja {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Pusto spełnione (vacuously true): pusta lista nie ma sąsiednich par.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Kompilator sprawdza obie klauzule `ensures`. Pusto spełnione kwantyfikatory rozstrzygają się natychmiast — pierwszy dowód zajmuje solverowi ~8 ms.

## 3. Wstawianie {#3-insertion}

Trudniejszy przypadek. Musimy udowodnić, że wstawienie elementu na właściwą pozycję zachowuje uporządkowanie.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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

Warunek wstępny `0 <= index < xs.len()` gwarantuje bezpieczeństwo indeksowania; solver dowodzi, że usunięcie jednego elementu zachowuje uporządkowanie (każda pozostała sąsiednia para była już parą w danych wejściowych).

## 5. Scalanie {#5-merge}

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

To właśnie niezmienniki pętli wykonują zasadniczą pracę. Kolejne wiersze kodują:
1. Indeksy pętli mieszczą się w granicach.
2. Długość listy wynikowej jest sumą przetworzonych indeksów.
3. Lista wynikowa jest dotychczas posortowana.
4. Każdy element na liście wynikowej jest ≤ od każdego jeszcze nieprzetworzonego elementu z `a`.
5. To samo dla `b`.

Mając wszystkie pięć niezmienników, solver potrafi rozstrzygnąć warunek końcowy. Bez (4) i (5) nie jest w stanie — dopisanie ostatniego elementu pozostawiłoby nieudowodnioną relację sąsiedztwa.

## 6. Testy {#6-tests}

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

Testy własności są szczególnie wartościowe dla kodu wykorzystującego typy uściślające — weryfikują dowody solvera na losowych danych wejściowych.

## 7. Uruchomienie {#7-run}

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
