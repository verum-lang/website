---
sidebar_position: 3
title: Eine verifizierte Datenstruktur
description: "Implementieren Sie eine sortierte Liste — und beweisen Sie die Sortierinvariante mit SMT."
locale: "de"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "7f5ff687dc614634"
slug: "/de/docs/tutorials/verified-data-structure"
---

# Eine verifizierte Datenstruktur {#a-verified-data-structure}

**Zeitaufwand: 60 Minuten. Voraussetzungen: [Verfeinerungstypen](/de/docs/language/refinement-types),
[Graduelle Verifikation](/de/docs/verification/gradual-verification).**

Wir bauen `SortedList<T>` — eine Liste, für die das Typsystem garantiert,
dass sie sortiert ist. Der Compiler beweist, dass jede Mutation die Invariante erhält.

## 1. Der Typ {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Eine sortierte Liste mit Verfeinerungstyp: jede Operation erhält
/// `xs[i] <= xs[i+1]`.
pub type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Das benannte Prädikat — in SMT reflektierbar.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

An diesem Punkt ist `SortedList<T>` eine Verfeinerung von `List<T>` — der
Compiler verlangt, dass jeder Wert dieses Typs `is_sorted` erfüllt.

## 2. Konstruktion {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Leer-wahr (vacuously true): leere Liste hat keine benachbarten Paare.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Der Compiler prüft beide `ensures`-Klauseln. Leer-wahre Quantoren
werden sofort nachgewiesen — der erste Beweis dauert für den Solver ~8 ms.

## 3. Einfügen {#3-insertion}

Der schwierige Fall. Wir müssen beweisen, dass das Einfügen an der richtigen
Position die Sortiertheit erhält.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point gibt den ersten Index i zurück, sodass out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Was der Solver beweisen muss**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

Das SMT-Backend erhält dies aus:

1. `pos` erfüllt `∀ j < pos. xs[j] < x` und `∀ j ≥ pos. xs[j] ≥ x`
   (die reflektierte Definition von `partition_point`).
2. Das ursprüngliche `xs` ist sortiert (aus dem Eingabetyp).
3. Fallunterscheidung über `i`: der einzige interessante Fall tritt ein, wenn `i = pos - 1`
   oder `i = pos`, wo das neue Element benachbart liegt.

## 4. Entfernen {#4-removal}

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

Die Vorbedingung `0 <= index < xs.len()` macht den Indexzugriff sicher;
der Solver beweist, dass das Löschen eines Elements die Sortiertheit erhält
(jedes verbleibende benachbarte Paar war bereits in der Eingabe ein Paar).

## 5. Zusammenführen {#5-merge}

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

Die Invarianten leisten die eigentliche Arbeit. Jede Zeile kodiert:
1. Schleifenindizes liegen innerhalb der Grenzen.
2. Die Länge der Ausgabe ist die Summe der konsumierten Indizes.
3. Die Ausgabe ist bis hierhin sortiert.
4. Jedes Element in der Ausgabe ist ≤ jedem noch nicht konsumierten Element
   aus `a`.
5. Dasselbe für `b`.

Mit allen fünf Invarianten kann der Solver die Nachbedingung nachweisen.
Ohne (4) und (5) gelingt das nicht — das finale Anhängen von Elementen würde
unbewiesene Nachbarschaften zurücklassen.

## 6. Tests {#6-tests}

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

Property-Tests sind bei Code mit Verfeinerungstypen besonders wertvoll —
sie validieren die Beweise des Solvers gegen zufällige Eingaben.

## 7. Ausführen {#7-run}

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

## Fehlerbehebung {#troubleshooting}

Wenn `merge` zur Verifikation > 5 s benötigt, versuchen Sie Folgendes:

- Stufen Sie gezielt `merge` auf `@verify(thorough)` hoch — dies lässt die
  verfügbaren Solver-Adapter und taktische Beweissuche im Wettlauf antreten; spezialisierte
  Quantoren-Logik bestimmter Adapter ist bei verschachtelten `forall`-Ausdrücken oft schneller.
- Teilen Sie die Invarianten 4 und 5 in separate Hilfsprädikate auf, welche
  die Nachbarschaftseigenschaft benennen.
- Lassen Sie den Beweis-Cache über Läufe hinweg bestehen (standardmäßig aktiv), sodass der
  erste langsame Build nicht erneut auftritt.

## Was Sie gelernt haben {#what-you-learned}

- `SortedList<T>` als Verfeinerung von `List<T>`.
- Reflektierte Prädikate — die reinen Funktionen, die zu SMT-Definitionen
  werden.
- `where ensures`-Nachbedingungen.
- Schleifeninvarianten: **jeder** Induktionsschritt muss explizit formuliert werden.
- `decreases` für Terminierung.
- Der SMT-Solver beweist die Invarianten; Sie schreiben sie.

## Nächste Schritte {#next}

- **[Beweise](/de/docs/verification/proofs)** — wenn SMT nicht ausreicht,
  schreiben Sie einen Beweisterm.
- **[SMT-Routing](/de/docs/verification/smt-routing)** — wie Solver-Adapter
  entscheiden, was wohin weitergeleitet wird.
- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)** — die gängigen
  Idiome.
