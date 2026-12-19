---
title: "Verfeinerungsmuster für die Praxis"
description: "Domänenmodellierung mit Verfeinerungstypen – gängige Idiome und ihre Kompromisse."
locale: "de"
canonicalId: "cookbook/refinements"
canonicalSha256: "c9435fa13d965e72"
slug: "/de/docs/cookbook/refinements"
---

# Verfeinerungsmuster {#refinement-patterns}

Verfeinerungstypen heften einem Typ ein Prädikat an: Jeder Wert des
Verfeinerungstyps muss das Prädikat erfüllen. Der SMT-Solver prüft dies
zur Kompilierzeit; es entstehen keine Laufzeitkosten, sofern die
Verfeinerung nicht über eine dynamische Grenze entweicht
(Deserialisierung, FFI).

Für Grammatik und formale Details siehe
[language/refinement-types](/de/docs/language/refinement-types). Diese
Seite ist die Rezeptsammlung.

## Numerische Grenzen {#numeric-bounds}

```verum
type Positive<T: Numeric>  is T { self > T.zero() };
type NonZero<T: Numeric>   is T { self != T.zero() };
type NonNeg<T: Numeric>    is T { self >= T.zero() };
type Negative<T: Numeric>  is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Arithmetik erhält Verfeinerungen dort, wo der SMT-Solver dies beweisen
kann:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // bleibt positiv; Compiler verifiziert
}
```

Bei Operationen, die die Invariante nicht offensichtlich bewahren,
verlangt der Compiler einen Beweis — meist ein `@verify(formal)` oder
ein explizites `ensures`.

## Längenindizierte Kollektionen {#length-indexed-collections}

```verum
type NonEmpty<T>           is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>   is List<T> { self.len() >= N };
type AtMost<T, const N: Int>    is List<T> { self.len() <= N };
type ExactLen<T, const N: Int>  is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // Indizierung ist sicher — die Verfeinerung beweist es
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let sum: Float = xs.iter().sum();
    sum / (xs.len() as Float)            // Division sicher — len > 0
}
```

### Längenindizierte Vektoren {#length-indexed-vectors}

Für Vektoren fester Größe verwenden Sie einen Array-Typ statt einer
verfeinerten Liste:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // keine Längenprüfung
}
```

`[Float; 3]` ist ein eigenständiger Typ und unterscheidet sich von
`List<Float>`; die Länge steckt im Typ, nicht in einem Prädikat.

## Strukturelle Invarianten {#structural-invariants}

```verum
type Sorted<T: Ord>        is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash>  is List<T> { self.is_unique() };
type Palindrome            is Text   { self == self.reversed() };
type UpperCase             is Text   { self == self.to_upper() };
type NoWhitespace          is Text   { !self.contains_whitespace() };
type AsciiOnly             is Text   { self.chars().all(|c| c.is_ascii()) };
```

Einige dieser Prädikate (`is_sorted`, `is_unique`) sind nicht
SMT-nativ — sie erfordern Reflexion; siehe
[verification/refinement-reflection](/de/docs/verification/refinement-reflection).

## Mustervalidierter Text {#pattern-validated-text}

```verum
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type IPv4Text is Text { self.matches(rx#"^(\d{1,3}\.){3}\d{1,3}$") };
type UUIDText is Text { self.len() == 36 && self.matches(rx#"^[0-9a-f-]{36}$") };
type ISBN     is Text { self.matches(rx#"^\d{9}[\dX]$") || self.matches(rx#"^\d{13}$") };
type Slug     is Text { self.matches(rx#"^[a-z0-9][a-z0-9-]*$") };
type Hex64    is Text { self.len() == 16 && self.matches(rx#"^[0-9a-f]+$") };
```

Tagged-Literale mit `rx#` werden zur Kompilierzeit validiert (siehe
[language/tagged-literals](/de/docs/language/tagged-literals)); der
reguläre Ausdruck selbst ist nachweislich wohlgeformt, und der
SMT-Solver schließt mithilfe der Regex-Theorie über Zugehörigkeit.

## Parameterübergreifende Verfeinerungen {#cross-parameter-refinements}

Wenn ein Parameter einen anderen einschränkt:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` besagt: „`hi` darf nicht kleiner als `lo`
sein“. Die Rückgabeverfeinerung beschreibt das eingegrenzte Ergebnis.

Für komplexe parameterübergreifende Bedingungen verwenden Sie
`requires`:

```verum
fn substring(s: &Text, start: Int, len: Int) -> &Text
    requires 0 <= start
    requires start + len <= s.len()
{
    &s[start..start + len]
}
```

Die SMT-Verpflichtung an jeder Aufrufstelle lautet `0 ≤ start ∧ start +
len ≤ s.len()`; wird eine der beiden verletzt, schlägt die Kompilierung
fehl.

## Invarianten auf Record-Ebene {#record-level-invariants}

Eine Verfeinerung auf einem Record-Typ schränkt den gesamten Wert ein
und verknüpft Felder miteinander:

```verum
type BankAccount is {
    balance:       Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:         NonEmpty<Char>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Das nachgestellte `where` ist ein Prädikat über den gesamten Record:
„Ist der Kontostand gleich null, muss eine letzte Aktivität erfasst
sein“ — genau die Art von Invariante, die sich nur über mehrere Felder
hinweg formulieren lässt.

### Tupel-Verfeinerungen {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // per Verfeinerung nicht-negativ
}
```

## Invarianten, die Operationen überdauern {#invariants-that-survive-operations}

Verwenden Sie `where ensures` bei mutierenden Methoden, um
Verfeinerungen zu erhalten:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    where ensures self.is_sorted(),
          ensures self.len() == old(self.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Der SMT-Solver entlädt den Beweis: Einfügen an `partition_point`
bewahrt die Sortiertheit, und die Länge wächst um 1.

### Nur-lesende Beobachtung {#read-only-observation}

Methoden, die einen verfeinerten Wert lediglich *beobachten*, sind
kostenlos:

```verum
implement Sorted<T: Ord> {
    fn max(&self) -> Maybe<&T> where self.len() > 0 {
        self.last()                      // letztes Element ist Maximum (sortiert)
    }
}
```

## Verfeinerung auf Funktionsergebnissen {#refinement-on-function-results}

Versehen Sie den Rückgabetyp mit einer Verfeinerung:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self => u.email.is_some() } {
    is_valid(u)
}
```

Die Verfeinerung `{ self => u.email.is_some() }` auf einem
`Bool`-Rückgabewert besagt: „Ist das Ergebnis wahr, so gilt
`u.email.is_some()`.“ Nützlich für *verfeinerte Prädikate* — das
Zurückgeben eines Flags samt Invariante.

## Verfeinerungen nutzen, die der Solver bereits versteht {#using-refinements-the-solver-already-understands}

Manchmal ist das Prädikat bereits SMT-nativ — Arithmetik, Indizierung,
beschränkte Quantoren — und benötigt keinerlei Reflexion:

```verum
type NonNegative is Float { self >= 0.0 };              // SMT-nativ
type Bounded     is Int   { 0 <= self && self <= 100 }; // SMT-nativ
type Power2      is Int   { self & (self - 1) == 0 };   // bitweise, SMT-nativ
```

`is_sorted()`, `is_palindrome()`, `is_cyclic()` hingegen benötigen
Reflexion — schreiben Sie die Hilfsfunktion so, dass sie sich
qualifiziert (rein, ein Ausdruck):

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };
```

Siehe [verification/refinement-reflection](/de/docs/verification/refinement-reflection).

## Konvertierung und Koersion {#conversion-and-coercion}

Verfeinerte Typen sind **Subtypen** ihres Basistyps. Sie können beim
Pattern-Matching einschränken:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // automatische Erweiterung
}
```

Um zu verengen (`Int` → `Positive`), müssen Sie das Prädikat beweisen:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // vom Solver verifiziert
    else     { Maybe.None }
}
```

Der Zweig `if x > 0` liefert dem SMT-Solver die Tatsache, die er
benötigt, um zu beweisen, dass `x` das Prädikat `self > 0` erfüllt.

## Fallstricke {#pitfalls}

### Übermäßiges Einschränken ist teuer {#overconstraining-is-expensive}

Eine Funktion, die `NonEmpty<T>` verlangt, zwingt jeden Aufrufer,
zur Kompilierzeit zu beweisen, dass die Liste nicht leer ist. Reservieren
Sie Verfeinerungen für wirklich tragende Invarianten.

Bevorzugen Sie Verfeinerungen, wenn:
- die Invariante eine Sicherheitsvorbedingung ist (Indizierung,
  Division);
- die Invariante für die Korrektheit tragend ist (Kontostand ≥ 0);
- die Typgrenze die Stelle ist, an der die Invariante zählt.

Vermeiden Sie Verfeinerungen, wenn:
- die Invariante opportunistisch ist (Performance-Hinweis);
- die Invariante lokal leicht, global aber schwer zu beweisen ist;
- die Prüfung zur Laufzeit vernachlässigbare Kosten hat (`if` +
  vorzeitiges `return`).

### Nicht-monotone Verfeinerungen {#non-monotone-refinements}

`Sorted<T>` bleibt bei `.push` nur erhalten, wenn das neue Element `>=`
dem letzten ist. Wenn Sie häufig beliebige Elemente hinzufügen,
verwenden Sie `List<T>` und konvertieren Sie erst mit `.sort()`, wenn
Sortiertheit benötigt wird.

### Verfeinerungen auf veränderlichem geteiltem Zustand {#refinements-on-mutable-shared-state}

Verfeinerungen auf `&mut T` verfolgen Invarianten über Beobachtungen
hinweg, aber ein `Shared<Mutex<T>>`, das ein verfeinertes `T` hält,
verifiziert die Verfeinerung erst bei Freigabe des Locks — zwischen
`lock().await` und `drop(guard)` darf der Wert vorübergehend außerhalb
der Spezifikation liegen. Entwerfen Sie Verfeinerungen so, dass sie an
**Freigabepunkten** gelten, nicht mitten in der Mutation.

### Kosten zur Kompilierzeit {#cost-at-compile-time}

Starke Verfeinerungen verlangsamen die SMT-Engine. Blähen sich die
Kompilierzeiten auf, annotieren Sie Hotspots mit `@verify(fast)` oder
verwenden Sie `@verify(runtime)` auf nicht-kritischen Pfaden.

## Siehe auch {#see-also}

- **[language/refinement-types](/de/docs/language/refinement-types)** —
  die Syntaxreferenz.
- **[verification/refinement-reflection](/de/docs/verification/refinement-reflection)** —
  welche Funktionen reflektieren und wozu sie werden.
- **[language/dependent-types](/de/docs/language/dependent-types)** —
  wenn eine Verfeinerung einen Wert im Typ benötigt.
- **[verification/smt-routing](/de/docs/verification/smt-routing)** —
  wie anspruchsvolle Verfeinerungen weitergeleitet werden.
- **[tutorials/refinement-types](/de/docs/tutorials/refinement-types)** —
  ein ausgearbeitetes Beispiel.
- **[tutorials/verified-data-structure](/de/docs/tutorials/verified-data-structure)** —
  Verfeinerungen, die Mutationen überstehen.
