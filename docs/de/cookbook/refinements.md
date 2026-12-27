---
title: "Verfeinerungsmuster für die Praxis"
description: "Domänenmodellierung mit Verfeinerungstypen – gängige Idiome und ihre Kompromisse."
locale: "de"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/de/docs/cookbook/refinements"
---

# Verfeinerungsmuster {#refinement-patterns}

Verfeinerungstypen heften einem Typ ein Prädikat an: Jeder Wert des
Verfeinerungstyps muss das Prädikat erfüllen. Die formale Verifikations-Engine
prüft dies zur Kompilierzeit; es entstehen keine Laufzeitkosten, sofern die
Verfeinerung nicht an einer dynamischen Grenze validiert wird
(Deserialisierung, FFI).

Für Grammatik und formale Details siehe
[language/refinement-types](/de/docs/language/refinement-types). Diese
Seite ist die Rezeptsammlung.

## Schnellstart {#quick-start}

Definieren Sie begrenzte Domänen-Aliase (`Port`, `Percentage`) sowie ein
verfeinertes Parameterprädikat, das direkt vom Typsystem geprüft wird:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Die passende Verfeinerungsform wählen {#choosing-a-refinement-form}

| Form | Syntax | Geltungsbereich | Am besten geeignet für |
|---|---|---|---|
| Inline-Typverfeinerung | `Int { self > 0 }` | Einzelwert oder Alias | Wiederverwendbare Domänenskalare (`Port`, `Percentage`, `NonEmpty<T>`) |
| Record-weites `where` | `type R is { ... } where self.head < self.capacity;` | Feldübergreifende Invariante | Records, deren Felder einander einschränken (Ringpuffer, Intervalle) |
| Funktions-`requires` | `fn f(a: Int, b: Int) where requires b != 0` | Parameterübergreifende Vorbedingung | Beziehungen zwischen zwei oder mehr Argumenten |
| Funktions-`ensures` | `where ensures result >= lo && result <= hi` | Nachbedingung auf `result` | Zusicherung von Ausgabeeigenschaften für nachgelagerte Aufrufer |
| Abhängiger `meta`-Parameter | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Größenparameter zur Kompilierzeit | Parametrisierte Längen-/Dimensionsgrenzen ohne feste Arrays |

## Numerische Grenzen {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Arithmetik erhält Verfeinerungen dort, wo die Verifikations-Engine dies
beweisen kann:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // bleibt positiv; Compiler verifiziert
}
```

Bei Operationen, die das Prädikat nicht offensichtlich bewahren,
verlangt der Compiler einen Beweis — meist `@verify(formal)` oder ein
explizites `ensures`.

## Längenindizierte Kollektionen {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // Indizierung ist sicher — die Verfeinerung beweist es
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // Division sicher — len > 0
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
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Prädikate, die durch benutzerdefinierte Funktionen statt durch eingebaute
Arithmetik oder beschränkte Quantoren ausgedrückt werden, erfordern
Reflexion; siehe
[verification/refinement-reflection](/de/docs/verification/refinement-reflection).

## Mustervalidierter Text {#pattern-validated-text}

Für Längen- und Zeichenklassen-Invarianten verfeinern Sie `Text` direkt
mit entscheidbaren Prädikaten:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Verwenden Sie für vollständige Regex-Formate (E-Mail-Adressen, Slugs,
UUIDs) **nicht** `self.matches(...)` in einem Verfeinerungsprädikat:
`Text.matches` iteriert über literale Teilstring-Vorkommen, statt einen
regulären Ausdruck auszuwerten, und die Verfeinerungsprüfung zur
Kompilierzeit entlädt keine beliebigen Laufzeit-Regex-Aufrufe. Validieren
Sie solche Formate einmalig an der Systemgrenze mit
`core.text.regex.Regex.new` und kapseln Sie den validierten Wert in einem
nominalen Newtype:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Siehe [cookbook/regex](/de/docs/cookbook/regex) und
[cookbook/validation](/de/docs/cookbook/validation) für vollständige
Muster zur Grenzvalidierung.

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
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

Die Verifikationsverpflichtung an jeder Aufrufstelle lautet
`0 <= start && 0 <= len && start + len <= s.len()`; wird eine Klausel
verletzt, lehnt die Kompilierung den Aufruf ab.

## Invarianten auf Record-Ebene {#record-level-invariants}

Eine Verfeinerung auf einem Record-Typ schränkt den gesamten Wert ein
und verknüpft Felder miteinander:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Das nachgestellte `where` ist ein Prädikat über den gesamten Record:
„Immer wenn `balance` ungleich null ist, muss ein `last_activity`-Zeitstempel
erfasst sein“ — genau die Art von Invariante, die sich nur über mehrere Felder
hinweg formulieren lässt.

### Tupel-Verfeinerungen {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // per Verfeinerung nicht-negativ
}
```

## Invarianten, die Operationen überdauern {#invariants-that-survive-operations}

Verwenden Sie `ensures`-Klauseln bei mutierenden Funktionen, um
Verfeinerungen zu erhalten:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Die formale Verifikations-Engine entlädt die Nachbedingungen: Einfügen
an `partition_point` bewahrt die Sortiertheit, und die Länge wächst um 1.

### Nur-lesende Beobachtung {#read-only-observation}

Methoden, die einen verfeinerten Wert lediglich *beobachten*, sind
kostenlos:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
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

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

Die Verfeinerung `{ self implies u.email.is_some() }` auf einem
`Bool`-Rückgabewert besagt: „Ist das Ergebnis wahr, so gilt
`u.email.is_some()`.“ Nützlich für *verfeinerte Prädikate* — das
Zurückgeben eines Flags samt Invariante.

## Verfeinerungen nutzen, die die Engine bereits versteht {#using-refinements-the-engine-already-understands}

Manchmal liegt das Prädikat direkt in eingebauten entscheidbaren Theorien —
Arithmetik, bitweise Operationen, Indizierung, beschränkte Quantoren — und
benötigt keinerlei Reflexion:

```verum
type NonNegative is Float { self >= 0.0 };               // entscheidbare Arithmetik
type Bounded     is Int   { 0 <= self && self <= 100 };  // entscheidbare Arithmetik
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // bitweise
```

Eigene strukturelle Hilfsfunktionen benötigen Reflexion — schreiben Sie
die Hilfsfunktion so, dass sie sich qualifiziert (rein, ein einzelner
Ausdruck):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Siehe [verification/refinement-reflection](/de/docs/verification/refinement-reflection).

## Konvertierung und Koersion {#conversion-and-coercion}

Verfeinerte Typen sind **Subtypen** ihres Basistyps. Die Erweiterung von
einem verfeinerten Typ auf seinen Basistyp erfolgt automatisch:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // automatische Erweiterung
}
```

Um zu verengen (`Int` → `Positive<Int>`), müssen Sie das Prädikat beweisen:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // Zweigbedingung beweist self > 0
    else     { Maybe.None }
}
```

Der Zweig `if x > 0` liefert der Verifikations-Engine die Tatsache, die sie
benötigt, um zu beweisen, dass `x` das Prädikat `self > 0` erfüllt. Beachten
Sie, dass Verfeinerungsprüfungen an Parametern, Rückgabewerten, Feldern,
`let`-Bindungen, Varianten-Nutzlasten und benannten Verfeinerungstypen
durchgesetzt werden — nicht an bloßen Inline-Prädikaten innerhalb eines
generischen Typarguments (wie `Result<Int { self >= 0 }, E>`). Platzieren
Sie die Verfeinerung auf einem benannten Domänentyp oder direkt am
Rückgabetyp.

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
erzwingt die Invariante nur an Lock-Grenzen — zwischen dem Erwerb des
Guards über `lock()` und `drop(guard)` können Zwischenmutationen den
inneren Wert vorübergehend außerhalb der Spezifikation lassen. Entwerfen
Sie Verfeinerungen so, dass sie an **Freigabepunkten** gelten, nicht
mitten in der Mutation.

### Kosten zur Kompilierzeit {#cost-at-compile-time}

Starke Verfeinerungen erhöhen die Verifikationszeit. Wachsen die
Build-Zeiten an, annotieren Sie Hotspots mit `@verify(fast)` oder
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
