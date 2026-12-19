---
sidebar_position: 4
title: Verträge
description: "Verum-Dokumentation: Verträge."
locale: "de"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/de/docs/verification/contracts"
---

# Verträge {#contracts}

Verträge fügen Funktionen und Schleifen Vorbedingungen, Nachbedingungen und
Invarianten hinzu. Sie bilden die Brücke zwischen „Ich glaube, das gilt“ und
„der Compiler hat bewiesen, dass das gilt“.

:::note{title="`verum check` führt den SMT-Verpflichtungsdurchlauf nicht aus"}
`verum check` führt die Typprüfung durch und fällt für alles, was nicht statisch
erledigt werden kann, auf eine Laufzeit-Assertion zurück — es ruft den Solver
nicht auf und kann daher keinerlei Vertragsverletzung melden. `verum verify` ist
der dedizierte Einstiegspunkt, der `requires`/`ensures`/Verfeinerungs-Verpflichtungen
über SMT entlädt und bei diesen fehlschlagen kann. Wenn Sie eine
Vertragsverletzung sehen möchten und `verum check` nichts meldet, ist das zu
erwarten — greifen Sie zu `verum verify`.
:::

## Klauselsyntax auf einen Blick {#clause-syntax-at-a-glance}

Verum akzeptiert Vertragsklauseln in zwei äquivalenten Formen.

**Reine Form** — jedes Klausel-Schlüsselwort steht allein auf einer eigenen
Signaturzeile. Jede Vorbedingung erhält ihr eigenes `requires`; jede
Nachbedingung erhält ihr eigenes `ensures`. Dies ist die Form, die in der
gesamten Stdlib und in den VCS-Konformitätsspezifikationen unter
`vcs/specs/L1-core/proof/contracts/` verwendet wird:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**`where`-Form** — akzeptiert für einzeilige Signaturen mit einem `ensures`:

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Zwei Fallstricke, die der Compiler heute erzwingt:

1. `where requires` wird nicht geparst — verwenden Sie das reine Schlüsselwort
   `requires` auf einer eigenen Signaturzeile.
2. Jede Vorbedingung / Nachbedingung erfordert ein eigenes Schlüsselwort; das
   Verbinden mit Kommas in einer Zeile (z. B. `requires a, b, c` oder
   `ensures x, y`) schlägt beim Parsen fehl. Wiederholen Sie das Schlüsselwort
   pro Klausel.

## `requires` — Vorbedingungen {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Mehrere Vorbedingungen: Wiederholen Sie das Schlüsselwort `requires` (kein
Verbinden mit Kommas in einer einzigen Zeile).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Jeder Aufrufer muss die Konjunktion aller `requires`-Klauseln sicherstellen —
das ist die Behauptung, die dieser Abschnitt aufstellt, und sie trifft im
getesteten Zustand derzeit nicht zu. `fn divide(a: Int, b: Int) -> Int requires
b != 0 { a / b }`, aufgerufen mit einem literalen Argument `0`, wurde direkt
mit `verum verify` geprüft: Sowohl `divide` als auch sein Aufrufer meldeten
`Proved`, keinen Fehler. **Das Transkript, das hier stand, wurde entfernt statt
korrigiert** — es entsprach in seiner Form nie der echten `verum
verify`-Ausgabe (ein funktionsbezogener Bericht mit einem rohen Gegenbeispiel,
kein quellverankerter `error[...]`-Block), und da sich die Behauptung selbst
nicht reproduzieren lässt, würde ein „korrigiertes“ Transkript eine bestandene
Prüfung fälschlicherweise als fehlgeschlagene darstellen. Ob die Sicherstellung
von Vorbedingungen auf Aufruferseite überhaupt durchgesetzt wird, ist eine
offene Frage, keine Dokumentationslücke.

Vorbedingungen lassen sich natürlich mit Verfeinerungstypen kombinieren. Das
Obige ist äquivalent zu:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Bevorzugen Sie die Verfeinerungsform, wenn die Vorbedingung einen einzelnen
Parameter betrifft; bevorzugen Sie die `requires`-Klausel, wenn sie mehrere
Parameter überspannt oder auf externen Zustand verweist:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — Nachbedingungen {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Jedes `ensures`-Schlüsselwort nimmt einen booleschen Ausdruck entgegen; mehrere
Klauseln werden durch Wiederholung des Schlüsselworts konjunktiv verknüpft.
`result` bezieht sich auf den Rückgabewert.

## Schleifen-`invariant` und `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** gilt beim Eintritt und nach jeder Iteration.
- **`decreases`** ist ein wohlfundiertes Maß, das bei jeder Iteration strikt
  abnimmt — beweist die Terminierung.

Ohne explizites `decreases` versucht der Compiler, eines aus der Schleifenform
abzuleiten (`while i < n` mit `i += 1`). Schlägt die Inferenz fehl, geben Sie
es an.

## `throw` und der Fehlerrahmen {#throw-and-the-error-frame}

Eine Funktion mit `throws(E)` verpflichtet sich zu einem Vertrag für ihre
Fehlerfälle:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` in Verträgen {#forall-exists-in-contracts}

Beschränkte Quantoren sind erstklassig:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Unbeschränkte Quantoren (`forall i: Int. ...`) sind erlaubt, können aber die
Beweisperformanz beeinträchtigen; der Solver benötigt dann oft Trigger.

## `old()` — Verweis auf vorherigen Zustand {#old-referring-to-prior-state}

In Nachbedingungen mutierender Methoden verweist `old(self.field)` auf den Wert
des Feldes beim Aufrufeintritt:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Vertragsvererbung {#contract-inheritance}

Ein Protokoll kann Verträge deklarieren; Implementierungen müssen diese
erfüllen:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Jedes `implement Stack<T> for X` ist verpflichtet, die Verträge zu erfüllen;
der Compiler emittiert eine Verpflichtung pro Methode pro Implementierung.

## Verträge als Dokumentation {#contracts-as-documentation}

Verträge, die die Verifikation bestehen, dienen zugleich als Dokumentation. Das
Docgen-Werkzeug (`verum doc`) extrahiert sie in die generierte Referenz:

```verum
/// Überweist `amount` von `from` nach `to`, unter der Annahme, dass beide Konten
/// verschieden sind und `from` über ausreichendes Guthaben verfügt.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Separationslogik (ausgewählte Fälle) {#separation-logic-selected-cases}

Separations-Assertionen drücken exaktes Eigentum an Heap-Zellen und disjunkte
Komposition aus. Die explizite SMT-API ist
`verum_smt::separation_logic::SepLogicEncoder`. Sie prüft Implikationen zwischen
Assertionen; sie beweist für sich genommen weder die Speicherzugriffe eines
Funktionsrumpfs noch liefert sie ein wiederabspielbares Kernel-Zertifikat.
Quellaufrufe behalten ihre deklarierten Bedeutungen; ein Funktionsname wählt
keine räumliche Semantik aus.

Der unterstützte Kern umfasst leere Heaps, Singleton-Eigentum, separierende
Konjunktion und bereichsbezogene skalare Logik. Allgemeine Array-Partitionen
und rekursive Layouts werden von diesem Encoder nicht nachgewiesen. Siehe
[Separationslogik](./separation-logic.md) für die genaue Semantik, nicht
unterstützte Fälle und die Grenze der Quellintegration.

## Siehe auch {#see-also}

- **[Graduelle Verifikation](/de/docs/verification/gradual-verification)** —
  wann jeder Vertrag geprüft wird.
- **[Refinement-Reflektion](/de/docs/verification/refinement-reflection)** —
  Erweiterung des Vertragsvokabulars um reflektierte Prädikate.
- **[Beweise](/de/docs/verification/proofs)** — wenn Verträge manuell entladen
  werden müssen.
