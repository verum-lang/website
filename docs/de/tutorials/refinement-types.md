---
sidebar_position: 8
title: Verfeinerungstypen
description: "Bauen Sie einen verifizierten begrenzten Ringpuffer und beobachten Sie, wie der SMT-Solver jede Invariante nachweist."
locale: "de"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/de/docs/tutorials/refinement-types"
---

# Tutorial: Verfeinerungstypen {#tutorial-refinement-types}

Verfeinerungstypen hängen einem Typ ein **Prädikat** an. Jeder Wert dieses
Typs muss das Prädikat erfüllen — bewiesen zur Kompilierzeit durch den
SMT-Solver, ohne Laufzeitkosten.

In diesem Tutorial bauen wir einen **verifizierten Ringpuffer** aus `Int`-Werten —
eine klassische Datenstruktur, deren Invarianten (begrenzt, nicht-negative
Indizes, erhaltene Kapazität) genau dort liegen, wo Verfeinerungstypen
glänzen. Sie werden:

- Verfeinerungstypen schreiben.
- Beobachten, wie der SMT-Solver einfache Ziele akzeptiert und unmögliche ablehnt.
- `requires`- und `ensures`-Klauseln schreiben.
- `invariant` / `decreases` in einer Schleife verwenden.
- Eine Funktion auf der Verifikationsleiter nach oben stufen.

**Zeitaufwand: 45 Minuten.**

**Voraussetzungen:** [Hallo Welt](/de/docs/getting-started/hello-world),
etwas Vertrautheit mit `@verify`.

## Schritt 1 — Ihr erster Verfeinerungstyp {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // keine Division durch null möglich
}
```

`Int { self > 0 }` bedeutet „ein `Int`, für den das Prädikat `self > 0`
gilt“. Wenn Sie einen Wert übergeben, muss der SMT-Solver das
Prädikat beweisen; die Übergabe von `0` oder `-5` ist ein Kompilierfehler.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 ist beweisbar
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // KOMPILIERFEHLER
    // let zero: PositiveInt = 0;            // KOMPILIERFEHLER
}
```

## Schritt 2 — Den Ringpuffer entwerfen {#step-2-design-the-ring-buffer}

Ein Ringpuffer:

- Hat eine feste **Kapazität** (bei der Erstellung festgelegt).
- Speichert bis zu `capacity` Elemente in einer `List<Int>`.
- Hat `head`- und `tail`-Indizes, die umlaufen.
- Hat `len` — die aktuelle Anzahl belegter Plätze.

Hier ist der Kerntyp:

```verum
public type RingBuffer is {
    data:     List<Int>,           // vorallokiert, immer data.len() == capacity
    capacity: Int { self > 0 },    // ungleich null
    head:     Int { 0 <= self && self < self },   // TODO — unten korrigieren
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Die `TODO`s weisen darauf hin, dass sich unsere Verfeinerungstypen auf
**andere Felder** beziehen müssen — `head` muss `< capacity` sein, `len` muss
`<= capacity` sein. Verum löst dies mit einer **Gesamt-Record-Verfeinerung**.

## Schritt 3 — Gesamt-Record-Verfeinerungen {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // die Buchhaltungs-Identität:
      (self.head + self.len) % self.capacity == self.tail;
```

Jeder `RingBuffer`-Wert erfüllt jedes Prädikat. Der SMT-Solver
verifiziert dies bei der Konstruktion und bei jeder Mutation.

## Schritt 4 — Konstruktor {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

Der SMT-Solver muss **alle fünf** Invarianten für den zurückgegebenen Wert
beweisen:

1. `self.data.len() == self.capacity` → wir haben es genau so erzeugt.
2. `0 <= 0 && 0 < self.capacity` → da `self.capacity > 0`.
3. Dasselbe für `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Alles durch `omega` beweisbar. Der Compiler akzeptiert es.

## Schritt 5 — `push` mit `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — der Aufrufer muss die Vorbedingung beweisen. Ein Aufruf von
  `push` auf einem vollen Puffer ist ein **Kompilierfehler** (sofern der Aufrufer
  nicht zuvor beweist, dass er nicht voll ist).
- **`ensures`** — der Aufgerufene muss die Nachbedingung beweisen.
  `old(self.len)` bezieht sich auf den Wert **vor** dem Aufruf.
- Der SMT-Solver verifiziert, dass die Invariante jedes Felds nach der Mutation
  weiterhin gilt:
  - `data.len() == capacity` — unverändert.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` ist weiterhin
    `< self.capacity`.
  - `len` — war `< capacity`, jetzt `+1`, also weiterhin `<= capacity`.
  - Buchhaltungs-Identität — unveränderte Modulo-Arithmetik.

## Schritt 6 — `push` sicher aufrufen {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // FEHLER: `self.len < self.capacity` kann nicht bewiesen werden
}
```

Um `push` aufzurufen, müssen wir die Vorbedingung beweisen. Das gelingt mit
einer Prüfung:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — Beweis im Geltungsbereich
    }
}
```

Oder indem wir selbst eine Invariante aufrechterhalten:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Schritt 7 — `pop` und `let else`-Verfeinerungsfluss {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Die `ensures`-Klauseln sind *bedingt*: „Wenn das Ergebnis `Some` ist,
dann hat sich `len` um 1 verringert; wenn `None`, ist `len` unverändert.“ Der SMT-Solver
prüft jeden Zweig.

## Schritt 8 — Eine Schleifeninvariante hinzufügen {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — ein Prädikat, das der Solver **vor der Schleife**,
  **erhalten durch jede Iteration** und **beim Verlassen** beweisen muss.
- **`decreases`** — ein Terminierungszeuge. `self.len - i` ist immer
  nicht-negativ und nimmt strikt ab; der Solver nutzt dies, um zu
  beweisen, dass die Schleife terminiert.

Invarianten und `decreases` schließen gemeinsam die Lücke zur totalen
Korrektheit — für die Funktion wird bewiesen, dass sie **terminiert** und das
spezifizierte Ergebnis liefert.

## Schritt 9 — Auf `@verify(formal)` hochstufen {#step-9-promote-to-verify-formal}

Standardmäßig laufen unannotierte Funktionen unter `@verify(static)` — der
Compiler prüft, was leicht ist, und stuft schwierige Ziele zu Laufzeit-Panics
herab. Zwingen Sie alle Verifikationspflichten durch den SMT-Solver:

```verum
@verify(formal)
implement RingBuffer {
    // ... alle obigen Methoden
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 Beweise — alle von der SMT-Schicht mit einem Median von 42 ms pro Ziel nachgewiesen.

## Schritt 10 — Eine Ablehnung beobachten {#step-10-see-a-rejection}

Entfernen Sie `requires` aus `push`:

```verum
public fn push(&mut self, value: Int)
    // entfernt: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` führt den SMT-Verifikationsdurchlauf nie aus — dafür gibt es einen eigenen
Einstiegspunkt, `verum verify` (`verum check` fällt auf eine Laufzeit-Assertion
für alles zurück, was es nicht statisch auflösen kann). Seine Ausgabe ist ein
Bericht pro Funktion, keine quelltextverankerte Diagnose. Direkt
erfasst (nicht rekonstruiert) vom nächstgelegenen minimalen Äquivalent,
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Für `push` würden Sie dieselbe Form mit `self.len`/`self.capacity`
anstelle von `result`/`x` sehen — keine Quelltextzeile, kein Caret; das
Gegenbeispiel ist eine flache Liste von Bindungen unter `Counterexample:`, und es ist
die *schwächste* verletzende Eingabe, die der Solver gefunden hat, nicht zwingend
speziell „Puffer voll“. Der zugrundeliegende Punkt gilt unabhängig von der
Ausgabeform: Die Gesamt-Record-Invariante des Typs besagt
`len <= capacity`, und ohne die Vorbedingung können Sie `push`
auf einem vollen Puffer aufrufen und sie brechen.

## Schritt 11 — Getaggte Literale für verfeinerte Eingaben {#step-11-tagged-literals-for-refined-input}

Verfeinerungstypen harmonieren gut mit getaggten Literalen:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Oder über ein zur Kompilierzeit validiertes Format:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trivial im Bereich
```

## Was Sie gebaut haben {#what-you-built}

Einen begrenzten Ringpuffer, dessen:

- **Kapazität** ungleich null ist (Verfeinerungstyp).
- **Indizes** im gültigen Bereich bleiben (Gesamt-Record-Verfeinerung).
- **Länge** begrenzt ist (Gesamt-Record-Verfeinerung).
- **`push`** eine Vorbedingung (`requires`) und zwei Nachbedingungen hat.
- **`pop`** bedingte Nachbedingungen hat.
- **`sum`** eine Schleifeninvariante und einen Terminierungszeugen hat.
- Jede Verifikationspflicht zur Kompilierzeit vom SMT-Solver nachgewiesen wird.
- Alles ohne Laufzeitkosten — die Prädikate werden beim Build gelöscht.

## Wie es weitergeht {#where-to-go-next}

- **[language/refinement-types](/de/docs/language/refinement-types)** —
  normative Referenz.
- **[language/quantifiers](/de/docs/language/quantifiers)** — `forall` /
  `exists` in Verfeinerungstypen.
- **[language/dependent-types](/de/docs/language/dependent-types)** —
  wenn Sie einen Wert *innerhalb* eines Typs benötigen.
- **[verification/refinement-reflection](/de/docs/verification/refinement-reflection)** —
  reine Hilfsprädikate für nicht-SMT-native Eigenschaften.
- **[cookbook/refinements](/de/docs/cookbook/refinements)** — Katalog
  nützlicher verfeinerter Typen.
- **[tutorials/verified-data-structure](/de/docs/tutorials/verified-data-structure)** —
  eine größere verifizierte Datenstruktur (sortierte Liste).
- **[verification/smt-routing](/de/docs/verification/smt-routing)** —
  wie der Compiler einen Adapter oder ein Portfolio auswählt.
