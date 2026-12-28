---
sidebar_position: 8
title: Verfeinerungstypen
description: "Bauen Sie einen verifizierten begrenzten Ringpuffer und beobachten Sie, wie der SMT-Solver jede Invariante nachweist."
locale: "de"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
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

## Projekteinrichtung {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Legen Sie die folgenden Definitionen in `src/main.vr` ab und führen Sie anschließend `verum verify` zur Prüfung der Kontrakte sowie `verum run --interp src/main.vr` zum Ausführen des Treibers aus.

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
            data:     List.from_elem(0, capacity),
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

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` allokiert eine Liste der Länge `capacity`.
2. `0 <= 0 && 0 < self.capacity` → da `self.capacity > 0`.
3. Dasselbe für `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Alle fünf Ziele sind lineare Ganzzahlarithmetik und werden automatisch entlastet.

## Schritt 5 — `push` mit `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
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

Oder indem wir einen Booleschen Wert zurückgeben:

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

## Schritt 7 — `pop` und bedingte Nachbedingungen {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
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

Die `ensures`-Klauseln verwenden den Spezifikations-Implikationsoperator
`implies`: „Wenn das Ergebnis `Some` ist, dann hat sich `len` um 1 verringert;
wenn `None`, ist `len` unverändert.“ Der SMT-Solver prüft jeden Zweig.

## Schritt 8 — Eine Schleifeninvariante hinzufügen {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Logische Summe der ersten `count` Elemente in Wrap-around-Reihenfolge.
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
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

Standardmäßig führt `verum check` eine Typprüfung durch und fällt für
Verpflichtungen, die sich nicht statisch entlasten lassen, auf Laufzeitprüfungen
zurück. Um alle Verpflichtungen durch den SMT-Solver zu erzwingen, annotieren
Sie jede Methode (oder den Typ `RingBuffer` selbst — `@verify(formal)` heftet
sich an Funktionen, Methoden und Typen statt an `implement`-Blöcke) und
führen `verum verify` aus:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... Rumpf aus Schritt 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... Rumpf aus Schritt 5
    }

    // Annotieren Sie `pop` und `sum` auf die gleiche Weise mit `@verify(formal)`.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` meldet jedes verifizierte Element und fasst den Lauf zusammen.

## Schritt 10 — Eine Ablehnung beobachten {#step-10-see-a-rejection}

Entfernen Sie `requires` aus `push`:

```verum
public fn push(&mut self, value: Int)
    // entfernt: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Der Aufruf von `verum verify` gibt einen Bericht pro Funktion mit einem
konkreten Gegenbeispiel aus, wenn eine Verpflichtung fehlschlägt. Für eine
minimale verletzende Funktion wie `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`
hat der Bericht diese Form:

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

Für `push` ohne seine Vorbedingung gibt der Bericht dieselbe Struktur mit
Bindungen für `self.len` und `self.capacity` aus, die einen vollen Puffer
(`self.len == self.capacity`) zeigen, der nach dem Inkrementieren von
`self.len` die Gesamt-Record-Invariante `self.len <= self.capacity` verletzt.
Das Gegenbeispiel listet die schwächste verletzende Belegung auf, die der
Solver gefunden hat, sodass Sie sofort sehen, welche Vorbedingung fehlt.

## Schritt 11 — Getaggte Literale für verfeinerte Eingaben {#step-11-tagged-literals-for-refined-input}

Validieren Sie nicht vertrauenswürdigen Text an der Grenze, bevor Sie einen
verfeinerten Wert konstruieren:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` liefert `Result<Int, ParseError>`; `.ok()?`
    // konvertiert es in `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Kompilierzeitkonstanten werden direkt gegen die Verfeinerung geprüft:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trivial im Bereich
```

## Was Sie gebaut haben {#what-you-built}

Einen begrenzten Ringpuffer, dessen:

- **Kapazität** ungleich null ist (Verfeinerungstyp).
- **Indizes** im gültigen Bereich bleiben (Gesamt-Record-Verfeinerung).
- **Länge** begrenzt ist (Gesamt-Record-Verfeinerung).
- **`push`** eine Vorbedingung (`requires`) und zwei Nachbedingungen hat.
- **`pop`** bedingte Nachbedingungen mit `implies` hat.
- **`sum`** eine Schleifeninvariante und einen Terminierungszeugen hat.
- Jede Verifikationspflicht über `verum verify` vom SMT-Solver nachgewiesen wird.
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
