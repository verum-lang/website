---
sidebar_position: 4
title: Verträge
description: "Verum-Dokumentation: Verträge."
locale: "de"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/de/docs/verification/contracts"
---

# Verträge {#contracts}

Verträge fügen Funktionen und Schleifen Vorbedingungen, Nachbedingungen und
Invarianten hinzu. Sie bilden die Brücke zwischen „Ich glaube, das gilt“ und
„der Compiler hat bewiesen, dass das gilt“.

:::note{title="verum check führt den SMT-Verpflichtungsdurchlauf nicht aus"}
`verum check` führt die Typprüfung durch und fällt für alles, was nicht statisch
erledigt werden kann, auf eine Laufzeit-Assertion zurück — es ruft den Solver
nicht auf und kann daher keinerlei Vertragsverletzung melden. `verum verify` ist
der dedizierte Einstiegspunkt, der `requires`/`ensures`/Verfeinerungs-Verpflichtungen
über SMT entlädt und bei diesen fehlschlagen kann. Wenn Sie eine
Vertragsverletzung sehen möchten und `verum check` nichts meldet, ist das zu
erwarten — greifen Sie zu `verum verify`.
:::

## Vertragsform wählen {#choosing-a-contract-form}

| Form | Gebunden an | Am besten geeignet für |
|---|---|---|
| Verfeinerungstyp (`Int { self != 0 }`) | Typdefinition oder Parameter | Invarianten, die den Wert überall begleiten, wo er übergeben oder gespeichert wird |
| `requires` | Funktionssignatur | Vorbedingungen, die mehrere Argumente in Beziehung setzen (z. B. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Funktionssignatur | Nachbedingungen über `result` und Beziehungen zu den Eingaben |
| `old(expr)` | Innerhalb von `ensures` | Mutierten Nachzustand in Beziehung zum Zustand vor dem Aufruf setzen (z. B. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | `while`- / `for`-Schleifen & Rekursion | Induktive Schleifeneigenschaften und wohlfundierte Terminierungsmaße |

## Schnellstart — Erfolg vs. Gegenbeispiel {#quick-start}

Schreiben Sie eine Funktion mit Vor- und Nachbedingung und führen Sie dann
`verum verify` aus, sodass der SMT-Solver die Verpflichtung beweist (oder widerlegt):

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Ein Aufruf von `verum verify` entlädt die Nachbedingung für alle Eingaben, die
`hi >= 0` erfüllen:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Wenn Sie den `else if`-Zweig beschädigen (`if x < 0 { 0 } else { x }`), liefert
der Solver ein konkretes Gegenbeispiel statt eines stillen Laufzeitfehlers:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Ausführbare Vertragsprüfung {#runnable-contract-check}

Führen Sie eine durch `requires`- und `ensures`-Klauseln abgesicherte Funktion aus, die der Verifizierer vor der Ausführung prüft:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Klauselsyntax auf einen Blick {#clause-syntax-at-a-glance}

Verum akzeptiert Vertragsklauseln in zwei äquivalenten Formen.

**Reine Form** — jedes Klausel-Schlüsselwort leitet ein oder mehrere
kommagetrennte Prädikate ein (`requires_clause` / `ensures_clause` in
`grammar/verum.ebnf`). Die Wiederholung des Schlüsselworts in einer eigenen
Zeile ist die Konvention, die in der gesamten Stdlib und in den
VCS-Konformitätsspezifikationen unter `vcs/specs/L1-core/proof/contracts/`
verwendet wird:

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

Kommagetrennte Listen in einer einzigen `requires`- oder `ensures`-Klausel
(z. B. `requires pre1, pre2` oder `ensures post1, post2`) werden nach derselben
Regel geparst und identisch konjunktiv verknüpft.

**`where`-Form** — akzeptiert für Nachbedingungen (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Beachten Sie, dass `where requires` nicht geparst wird — schreiben Sie
Vorbedingungen immer mit dem reinen Schlüsselwort `requires` in der Signatur.

## `requires` — Vorbedingungen {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Mehrere Vorbedingungen können entweder das Schlüsselwort `requires`
wiederholen oder Prädikate mit Kommas in einer einzigen `requires`-Klausel
trennen:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Semantisch werden `requires`-Klauseln bei der Verifikation des
Aufgerufenen-Rumpfs als Hypothesen angenommen und benennen die vom Aufrufer
erwartete Vorbedingung.

:::note{title="Aktuelle Durchsetzungsgrenze auf Aufruferseite"}
`verum verify` nimmt `requires`-Klauseln bei der Prüfung des
Aufgerufenen-Rumpfs als gegeben an, aber die aufruferseitige Entladung von
`requires`-Klauseln über beliebige Aufrufstellen hinweg wird noch nicht
einheitlich durchgesetzt. Wenn eine sofortige Zurückweisung an der Aufrufstelle
erforderlich ist, hängen Sie einen Verfeinerungstyp direkt an den Parameter
(etwa `b: Int { self != 0 }`) oder sichern Sie den Aufruf explizit ab.
:::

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

Jede `ensures`-Klausel akzeptiert einen oder mehrere kommagetrennte
boolesche Ausdrücke; das Wiederholen von `ensures` verknüpft alle
Nachbedingungen konjunktiv. `result` bezieht sich auf den Rückgabewert.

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
    let n: Int = s.parse_int()?;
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
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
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
