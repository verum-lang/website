---
sidebar_position: 3
title: Eine verifizierte Datenstruktur
description: "Implementieren Sie eine sortierte Liste — und beweisen Sie die Sortierinvariante mit SMT."
locale: "de"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/de/docs/tutorials/verified-data-structure"
---

# Eine verifizierte Datenstruktur {#a-verified-data-structure}

**Zeitaufwand: 60 Minuten. Voraussetzungen: [Verfeinerungstypen](/de/docs/language/refinement-types),
[Graduelle Verifikation](/de/docs/verification/gradual-verification).**

Wir bauen `SortedList<T>` — eine Liste, für die das Typsystem garantiert,
dass sie sortiert ist. Der Compiler beweist, dass jede Mutation die Invariante erhält.

## Schnellstart {#quick-start}

Führen Sie die zentrale Invariante für sortiertes Einfügen direkt in `fn main()`
aus, bevor Sie formale SMT-Beweise hinzufügen:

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

## Projekteinrichtung {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Erstellen Sie `src/sorted_list.vr` wie unten gezeigt und führen Sie anschließend `verum verify` aus, um die `@verify(formal)`-Verifikationspflichten zu entladen (Hinweis: `List<T>` stellt für Laufzeitprüfungen außerdem eine eingebaute Methode `is_sorted(&self)` bereit; hier definieren wir ein reines freies Prädikat, damit der SMT-Solver es direkt reflektieren kann).

## 1. Der Typ {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Eine sortierte Liste mit Verfeinerungstyp: jede Operation erhält
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Das benannte Prädikat — in SMT reflektierbar.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

An diesem Punkt ist `SortedList<T>` eine Verfeinerung von `List<T>` — der
Compiler verlangt, dass jeder Wert dieses Typs `is_sorted` erfüllt.

## 2. Konstruktion {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Leer-wahr (vacuously true): leere Liste hat keine benachbarten Paare.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Der Compiler prüft beide `ensures`-Klauseln. Leer-wahre Quantoren
werden sofort entladen.

## 3. Einfügen {#3-insertion}

Der schwierige Fall. Wir müssen beweisen, dass das Einfügen an der richtigen
Position die Sortiertheit erhält.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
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

Die Vorbedingung `0 <= index < xs.len()` macht den Indexzugriff sicher;
der Solver beweist, dass das Löschen eines Elements die Sortiertheit erhält
(jedes verbleibende benachbarte Paar war bereits in der Eingabe ein Paar).

## 5. Zusammenführen {#5-merge}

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

Die Invarianten leisten die eigentliche Arbeit. Jede Schleife trägt die
induktiven Fakten, die benötigt werden, um sowohl `is_sorted(&out)` als auch
`out.len() == i + j` zu erhalten:
1. Schleifenindizes bleiben innerhalb der Grenzen (`0 <= i <= a.len()`,
   `0 <= j <= b.len()`), und sobald die Hauptschleife endet, ist mindestens eine
   Eingabe erschöpft (`i == a.len() || j == b.len()`).
2. Die Länge der Ausgabe entspricht der Summe der konsumierten Indizes
   (`out.len() == i + j`).
3. Die Ausgabe ist bis hierhin sortiert.
4. Jedes Element in der Ausgabe ist ≤ jedem noch nicht konsumierten Element
   aus `a` (und aus `b`, solange `b` noch verbleibende Elemente haben kann).

Beide Nachlauf-Schleifen müssen die Längen- und Obergrenzen-Invarianten
ebenfalls erhalten — ohne sie kann der Solver `result.len() == a.len() + b.len()`
nicht entladen oder beweisen, dass jedes angehängte Restelement ≥ dem
vorherigen Maximum von `out` bleibt.

## 6. Tests {#6-tests}

`verum test` erkennt Top-Level-Funktionen mit `@test` und `@property` in
`.vr`-Dateien unter `tests/`. Erstellen Sie `tests/sorted_list_test.vr`:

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

Beachten Sie, dass `insert_preserves_sort_forall` eine gewöhnliche `List<Int>`
erzeugt und vor dem Aufruf von `insert` sortiert. Der `@property`-Runner
leitet für numerische `Int`-Verfeinerungen (wie `Int{ it >= 0 && it <= 100 }`)
automatisch beschränkte Generatoren ab, während strukturelle
Sammlungsprädikate wie `is_sorted(self)` auf unbeschränkte Generierung
zurückfallen, wenn sie direkt am Parameter stehen — das Konstruieren einer
gültigen `SortedList<Int>` aus einer erzeugten `List<Int>` stellt sicher, dass
jeder getestete Fall die Vorbedingung erfüllt und sauber schrumpft (shrinkt).

## 7. Ausführen {#7-run}

Führen Sie die formale Verifikation mit `verum verify` und die Unit- sowie
Property-Tests mit `verum test` aus:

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

Standardmäßig führt `@property` 256 generierte Testfälle aus (konfigurierbar
über `[test].proptest_cases` in `verum.toml` oder `@property(runs = ...)`).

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
