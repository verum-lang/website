---
sidebar_position: 4
title: Verfeinerungstypen
description: "Verum-Dokumentation: Verfeinerungstypen."
locale: "de"
canonicalId: "language/refinement-types"
canonicalSha256: "42073edfaecc35f6"
slug: "/de/docs/language/refinement-types"
---

# Verfeinerungstypen {#refinement-types}

Ein **Verfeinerungstyp** ist ein Typ zusammen mit einem Prädikat, das jeder
Wert dieses Typs erfüllen muss. Prädikate werden im
Verfeinerungsfragment von Verum geschrieben — einer entscheidbaren Teilmenge, über die die SMT-Schicht
direkt schließen kann.

## Syntax {#syntax}

Drei äquivalente Formen:

```verum
// 1. Inline, bei einer Typdefinition
type Positive is Int { self > 0 };

// 2. Bei einem Typausdruck
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Bei einem Feld
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Alle drei werden zu demselben Kernkonstrukt entsugart: einem Basistyp `B` plus
Prädikat `P(x)`, in der Literatur geschrieben als `{x: B | P(x)}`.

## Was in einem Prädikat stehen darf {#what-can-go-in-a-predicate}

Die Verfeinerungssprache ist bewusst klein und entscheidbar gehalten:

- **Vergleiche**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Boolesche Verknüpfungen**: `&&`, `||`, `!`.
- **Arithmetik**: `+`, `-`, `*`, `/`, `%` (wobei Nichtlinearität an das Backend mit dem stärkeren nichtlinearen Kern geleitet wird).
- **Bitweise Operationen**: `&`, `|`, `^`, `<<`, `>>`.
:::info{title="Was den Wert benennt und was bei einem Tippfehler passiert"}
Die Form des Prädikats bestimmt, welche Namen den Wert binden:

- Eine Inline-Verfeinerung akzeptiert `self` oder `it`, wie in `Int{ it >= 0 }`.
- Eine Inline-Meta-Domäne akzeptiert ebenfalls ihren Parameternamen:
  `N: meta USize {N > 0}`.
- Ein expliziter Binder wie `T where |x| x > 0` bindet ausschließlich `x`.
  Er bindet nicht zusätzlich `it` oder `self`.

**Jeder andere Name in einem Prädikat muss im Gültigkeitsbereich sein.** Ein unbekannter Name
führt zu `error<E100>: unbound variable in refinement predicate`.
Beispielsweise wird `type P is Int { slef > 0 };` abgelehnt, weil `slef`
nicht den verfeinerten Wert benennt.

Die Prüfung gilt für das **eigene Prädikat einer Typdeklaration**. Eine
Verfeinerung an einem Parameter darf einen Geschwisterparameter benennen — `fn
combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` ist korrekt — und diese
Namen sind funktionslokal, sodass diese Position unbewertet bleibt, statt
zu raten.
:::

- **Feldzugriff**: `self.field`, `self.field.subfield`.
- **Indizierung**: `xs[i]`, `xs[i..j]`.
- **Aufrufe reflektierter Funktionen**: Eine reine Benutzerfunktion mit einzelnem Ausdruck
  wird als Definition in den Solver reflektiert (siehe
  [Verfeinerungsreflektion](/de/docs/verification/refinement-reflection)).
- **Quantoren** (beschränkt): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Eingebaute Prädikate**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)` usw.

Allgemeine Funktionsaufrufe, Rekursion, Mutation und E/A sind in Prädikaten
**nicht** erlaubt.

### Abhängige Aufrufe bewahren den lexikalischen Gültigkeitsbereich {#dependent-calls-preserve-lexical-scope}

Ein Prädikat kann von früheren Funktionsparametern abhängen. Bei einem Aufruf werden diese
Parameter simultan substituiert: Ein Ausdruck des Aufrufers
behält seine Bedeutung, selbst wenn seine Variablennamen auch im Aufgerufenen vorkommen.
Das eigene Subjekt des Prädikats bleibt separat gebunden. Lokale `let`-, Closure-,
`match`- und Quantorbindungen können keine Variablen des Aufrufers einfangen;
ein interner Binder kann umbenannt werden, um diese Trennung zu bewahren.

Ein Konstrukt, das einen nicht unterstützten Gültigkeitsbereich oder eine nicht unterstützte Transportregel für abhängige Typen
erfordert, erzeugt einen Compilerfehler. Die Bewahrung des Gültigkeitsbereichs allein beweist noch nicht,
dass das Prädikat wahr ist. Insbesondere bedeutet `W0500`, dass die Verpflichtung
nicht verifiziert wurde und an dieser Stelle nicht durchgesetzt wird; eine erfolgreiche Kompilierung mit
dieser Warnung ist weder ein Beweis noch ein Versprechen einer Laufzeitprüfung.

## Wo Verfeinerungen geprüft werden {#where-refinements-get-checked}

Überall dort, wo ein Wert von einem unverfeinerten Typ in einen verfeinerten fließt.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // ein konkreter Divisor ungleich null
    if x != 0 {
        divide(10, x);  // OK: flusssensitive Verfeinerung stärkt x
    }
}
```

Die flusssensitive Analyse des Compilers engt `x` innerhalb des `if`-Zweigs
von `Int` auf `Int { self != 0 }` ein, sodass der zweite Aufruf gelingt.

### Welche Positionen eine Prüfung tragen {#which-positions-carry-a-check}

„Überall dort, wo ein Wert in einen verfeinerten Typ fließt“ ist die Absicht. Die
Positionen, die diese Prüfung heute tatsächlich tragen, sind:

| Wo die Verfeinerung steht | Geprüft |
|---|---|
| Der Typ eines Parameters | ja |
| Ein Rückgabetyp | ja |
| Der Typ eines Record-Felds | ja |
| Eine `let`-Annotation, einschließlich Destrukturierung | ja |
| Eine Varianten-Nutzlast — `Consistent(Int{it >= 0})` | ja |
| Hinter einem **benannten Typ** — `type Positive is Int{it > 0}` | ja |
| Innerhalb eines **generischen Arguments** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **nein** |

Die Zeile zum benannten Typ lohnt die ausdrückliche Erwähnung, weil sie die
Schreibweise ist, die Programme tatsächlich verwenden — Sie benennen den Domänentyp einmal
(`Positive`, `Port`, `NonEmpty`) und schreiben danach überall den Namen.
Ein Wert, den der Compiler widerlegen kann, wird zur
Kompilierzeit abgelehnt (`error<E500>: refinement constraint failed`),
während eine ungelöste Verpflichtung das Prüfen der Diagnose und des
Verifikationsmodus erfordert; es darf nicht angenommen werden, dass sie über eine Laufzeitprüfung verfügt.

Ein Bibliotheksarchiv bewahrt sowohl die deklarierte Basisrepräsentation als auch das
ursprüngliche Prädikat einer benannten Verfeinerung. Layout und Eigentümerschaft nutzen die Basis;
Typisierung und generierte Laufzeitprüfungen nutzen das Prädikat der ausgewählten
Deklaration. Qualifizierte und umbenannte Importe bewahren diesen Eigentümer, selbst wenn
ein anderes Modul denselben Typnamen deklariert. Die Basisrepräsentation weder
beweist das Prädikat noch begründet sie eine semantische Gleichheit mit dem Basistyp.
VBC-Typidentitätsabfragen lehnen verfeinerte Träger ab, wenn ihr Prädikat nicht
repräsentiert werden kann, anstatt die Identität des Basistyps zurückzugeben.

Sobald die Bytecode-Generierung ein Laufzeitprädikat auswählt, ist ein Fehler beim Auflösen oder
Kompilieren dieses Prädikats ein Fehler; der Compiler darf seine Zusicherung nicht stillschweigend auslassen.
Prüfungen von Varianten-Nutzlasten erfordern ebenfalls die Deklaration des ausgewählten Typs:
Ein Konstruktorname und ein Tag allein reichen nicht aus. Laufzeitprüfungen bewahren
beide impliziten Subjektnamen (`it` und `self`), oder ausschließlich den expliziten Binder,
wenn einer deklariert ist.

Bei benannten Parameter-, Rückgabe- und Bindungsannotationen folgt das Laufzeit-Lowering
der deklarierten Alias-Kette und prüft jedes Prädikat in seinem eigenen Modul unter
seinen deklarierten Typ- und Wertargumenten. Lokale Variablen des Konsumenten sowie gleichnamige
Hilfsfunktionen oder Konstanten können diese Bindungen nicht ersetzen. Ein kompiliertes Prädikat
muss `Bool` ergeben; eine Ganzzahl oder ein Iterator ist kein Wahrheitswert.
Nicht-generische Prädikate von Varianten-Nutzlasten behalten ebenfalls ihr deklarierendes Modul.

Record-Konstruktion und Feldzuweisung, einschließlich zusammengesetzter Zuweisung,
wählen das Feld aus der vollständigen deklarierten Record-Anwendung aus. Ihre Laufzeitprüfungen
folgen verfeinerten Feld-Aliasen im besitzenden Modul. Kompilierte Bibliotheken
bewahren die Deklarationen und Hilfsabhängigkeiten, die für diese Prüfungen
in einem neuen Konsumenten benötigt werden; eine nicht verfügbare Deklaration oder ein nicht verfügbares Prädikat verhindert
die Bytecode-Generierung.

Prädikate, die von anderen gespeicherten Feldwerten abhängen, sowie vollständig instanziierte
generische Varianten-Nutzlasten verfügen noch nicht über einen vollständigen Transport des Deklarations-Gültigkeitsbereichs.
Unterstützung für benannte Annotationen begründet diese Garantien nicht.

Die letzte Zeile sollte man kennen, weil an der Deklaration nichts sie
kennzeichnet: Die Verfeinerung wird akzeptiert, liest sich wie eine Garantie,
und es wird keine Prüfung emittiert. Dies entsteht durch das *Instanziieren* eines Generics, dessen
eigene Deklaration (`Result<T, E>`) keine Verfeinerung trägt, sodass es keine
Deklarationsstelle gibt, die das Prädikat hält.

Wenn Sie die Garantie dort benötigen, platzieren Sie sie dort, wo sie getragen wird — ein benannter
Typ mit einem verfeinerten Feld oder ein verfeinerter Rückgabetyp an der Funktion, die
den Wert erzeugt:

```verum
// Nicht geprüft: Die Verfeinerung sitzt auf einem Typargument.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// Die Verfeinerung ist der Rückgabetyp.
fn count() -> Int{it >= 0} { 0 }
```

### Lesen und Ersetzen zusammengesetzter Werte {#reading-and-replacing-compound-values}

Eine Verfeinerung bewahrt die lesbare Struktur ihres Trägers. Tupel-Projektionen
wie `.0` und `.1` funktionieren durch benannte Verfeinerungen, Aliase und Referenzen
aller drei Stufen hindurch. Der Index und der Ergebnistyp werden gegen den Träger geprüft;
eine Verfeinerung eines Skalars macht diesen Skalar nicht zu einem Tupel.

Das Lesen eines Feldes gewährt nicht die Erlaubnis, den umschließenden Wert zu ändern.
Projizierte Zuweisungen und veränderliche Feldausleihen werden abgelehnt, wenn sie
einen Teil eines verfeinerten Trägers zur Mutation freilegen würden. Ersetzen Sie stattdessen den gesamten Wert
durch einen anderen Wert, der seinen deklarierten Typ erfüllt. Diese Einschränkung gilt auch
über Aliase und von Funktionen zurückgegebene Referenzen hinweg; der Compiler
beweist noch keine Invariantenerhaltung für beliebige Feldaktualisierungen.

Über Aliase ausgewählte Methoden behalten ihre deklarierten Berechnungseigenschaften
und generischen Verpflichtungen. Ein reiner Aufrufer kann keine Erlaubnis zum Aufruf einer
unreinen Methode erlangen, indem er über einen Alias geht.

## Häufige Muster {#common-patterns}

### Ungleich null / positiv {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Beschränkte Intervalle {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Längenverfeinerte Sammlungen {#length-refined-collections}

```verum
type NonEmpty<T>          is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>  is List<T> { self.len() >= N };
type ExactLen<T, const N: Int> is List<T> { self.len() == N };
```

### Sortiertheit / Struktur {#sortedness-structure}

```verum
type Sorted<T: Ord>       is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash> is List<T> { self.is_unique() };
type Palindrome           is Text   { self == self.reversed() };
```

### Textuelle Form {#textual-shape}

Verwenden Sie einen expliziten Validator, der `Bool` zurückgibt. `Text.matches` ist ein Teilstring-Iterator,
kein regulärer Ausdruck als Prädikat, und kann keine Textverfeinerung begründen.
Die [Konfigurationsbezeichner](/de/docs/stdlib/configuration#error-taxonomy) der Standardbibliothek
verwenden einen Byte-Validator für eine beschränkte ASCII-Benennungsgrammatik.

## Beweis der Verfeinerung bei der Konstruktion {#proving-the-refinement-at-construction}

Wenn Sie einen verfeinerten Wert erzeugen, muss der SMT-Solver beweisen, dass das
Prädikat gilt.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // sicher: xs.len() > 0, also ist xs[0] wohldefiniert
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Verfeinerung von xs in diesem Zweig hochgestuft.
        let nonempty: &NonEmpty<T> = xs;  // entladen: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Nachbedingungen als Verfeinerungen {#postconditions-as-refinements}

`where ensures P` ist eine Verfeinerung des Rückgabetyps:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

Das `self` in der Verfeinerung des Rückgabetyps bezieht sich auf den Rückgabewert;
`result` kann ebenfalls in der `ensures`-Klausel verwendet werden.

## Automatische Implikationsprüfungen {#automatic-implication-checks}

Der Subtypprüfer kann Implikationen zwischen direkten `Int`-Verfeinerungen beweisen,
ohne einen Solver aufzurufen. Er unterstützt boolesche Literale, Konjunktionen,
Disjunktionen und Vergleiche des Verfeinerungssubjekts mit einem suffixlosen
Ganzzahlliteral, das durch `Int` darstellbar ist. Er bewahrt die erfasste Bindung:
`self` und `it` benennen das implizite Subjekt, während ein expliziter Binder nur
sein eigenes Subjekt benennt.

Ein führender Vergleich kann das Subjekt weglassen. Es gilt die übliche Operatorpräzedenz,
sodass `== 1 || == 2 && > 1` gleichbedeutend ist mit `it == 1 || (it == 2 && it > 1)`.
Der Wert `1` erfüllt die erste Alternative.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Dieser Prüfer konstruiert eine beschränkte boolesche Herleitung und prüft deren Zertifikat
gegen die exakten Ausdrücke und die Implikationsrichtung. Numerische Abschwächung nutzt
Ganzzahl-Vergleichsregeln ohne Überlauf an den Endpunktwerten. Aufrufe,
freie Variablen, Arithmetik auf dem Subjekt, benutzerdefinierte Vergleiche und Gleitkomma-Prädikate
erfordern andere Verifikationsmechanismen; sie werden nicht dadurch gültig,
dass ihr Quelltext ähnlich aussieht.

Eine unbewiesene Implikation oder ein erschöpftes Suchbudget liefert keine Evidenz.
Insbesondere beweist das Wissen, dass ein Wert den Typ `Int` hat, keine
beliebige Verfeinerung von `Int`. Dieser automatische Pfad ist getrennt von SMT-gestützten
Verpflichtungen und belegt nicht, dass jede Sprachposition ihre
Verfeinerungen durchsetzt; die untenstehenden Einschränkungen gelten weiterhin.

## Protokollevidenz {#protocol-evidence}

Eine Protokollimplementierung gehört zu ihrem exakten Empfängertyp. Eine Wertkonvertierung
von einer Verfeinerung zu ihrem Träger überträgt keinen Protokollzeugen. Umgekehrt
beweist eine Implementierung für den Träger nicht, dass Erzeuger oder mutierende
Methoden eine Verfeinerung bewahren. Deklarieren und prüfen Sie die erforderliche Implementierung
für den verfeinerten Typ selbst.

Träger- und verfeinerte Implementierungen können unterschiedliche assoziierte Ausgaben haben; eine
Verpflichtung prüft die Ausgabe der passenden Implementierung. Ein symbolischer Empfänger
kann keinen konkreten verfeinerten Zeugen ohne Evidenz aus seinen eigenen Schranken ausleihen.

## Beziehung zu SMT {#relation-to-smt}

Verfeinerungen werden:
- **Geschrieben** in Verums Ausdruckssyntax;
- **Übersetzt** nach SMT-LIB zur Kompilierzeit;
- **Entladen** durch die SMT-Schicht (der Capability-Router wählt den Adapter);
- **Gelöscht** aus dem endgültigen Binärprogramm.

Wenn der Solver eine Verpflichtung nicht beweisen kann, meldet `verum verify` dies
pro Funktion mit einem rohen Gegenbeispiel — nicht mit dem quellverankerten
`error[...]`-Transkript, das in früheren Entwürfen dieser Seite gezeigt wurde und
weder im Format noch im Inhalt zur realen Ausgabe passte.

**Das Transkript dieses Beispiels wurde entfernt, nicht korrigiert, und die
zugrunde liegende Behauptung ist nun eine offene Frage statt einer dokumentierten
Tatsache.** Direkt getestet: Eine Funktion mit `requires b != 0`, aufgerufen
mit einem literalen Argument `0`, wurde mit `verum verify` geprüft und
**schlug nicht fehl** — sowohl die aufgerufene Funktion als auch der Aufrufer meldeten `Proved`.
Ob aufruferseitige Verpflichtungen wie `input != 0` oben tatsächlich
an der Aufrufstelle durchgesetzt werden, ist mit dem aktuellen Binary unbestätigt; verlassen Sie sich
nicht auf diese spezifische Behauptung der Seite, bis dies geklärt ist.

## Einschränkungen {#limitations}

- **Prädikate außerhalb des entscheidbaren Fragments werden gemeldet, nicht
  abgelehnt.** Der Compiler akzeptiert das Prädikat, warnt, dass die
  Einschränkung nicht durchgesetzt wird, und fährt fort — was genau dem Design
  der graduellen Verifikation entspricht, aber nicht dasselbe ist wie eine
  Ablehnung, und diese Seite sagte zuvor „rejected“. Mit dem aktuellen Binary geprüft. Jede Zeile wurde bei BEIDEN Polaritäten ausgeführt —
  einmal mit einem Feldwert, der das Prädikat erfüllt, und einmal mit einem,
  der es verletzt — weil eine Diagnose allein für den verletzenden Fall
  keine Entscheidung von einer pauschalen Ablehnung unterscheiden kann.

  | Prädikat | verletzt | erfüllt |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | sauber |
  | `Int{it * 2 >= 10}` | `error<E500>` | sauber |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | sauber |
  | `Int{f"{it}" == "…"}` | `error<E500>` | sauber |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  Die ersten vier sind entschieden: Sie lehnen einen Wert ab, der sie verletzt, und
  akzeptieren einen, der sie erfüllt. Die letzten beiden sind es nicht, und sie teilen dies
  bei beiden Polaritäten mit, statt zu raten — ein Prädikat, das nach
  einer Funktion greift, die der Solver nicht entfalten kann, oder eine Liste indiziert, wird geparst und
  bleibt undurchgesetzt.

  Die Tabelle zeigt sowohl erfüllende als auch verletzende Werte. Eine Diagnose allein
  beim verletzenden Fall kann keine gültige Entscheidung von einer
  pauschalen Ablehnung des Prädikats unterscheiden.

  Zwei kleinere Lücken wurden damit geschlossen, beide gefunden durch Variation des WERTS
  statt des Prädikats. Ein negativer oder geklammerter Wert verlor früher
  das Urteil vollständig — `Int{[it][0] >= 10}` warnte bei `5` und
  sagte nichts bei `-5` oder `(5)`, weil die Prüfung fragte, ob der
  Ausdruck ein Literal sei, und `-5` eine Negation EINES Literals ist. Und ein
  Prädikat, das ein bloßer NAME statt eines Aufrufs ist —
  `Int{is_positive}` oder die `where`-Schreibweise `Int where is_positive` —
  wurde bei einem erfüllenden Wert aus demselben Grund abgelehnt wie die
  Aufrufform. Beide warnen nun bei jedem Wert mit `W0500`.

  Die Warnung benennt das Prädikat und sagt, was zu tun ist:

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  Daraus folgen zwei Dinge für jeden, der sich auf eine Verfeinerung verlässt. Ein Prädikat, das
  sauber kompiliert, wurde *geprüft*; ein Prädikat, das mit
  `W0500` kompiliert, wurde *geparst*. Und die Warnung erscheint nur dort, wo der Wert
  zur Kompilierzeit bekannt ist — der Solver antwortet mit `unknown` für jedes
  Prädikat über einen Wert, den er noch nicht gesehen hat, sodass eine Verfeinerung an einem
  Funktionsparameter bei der Deklaration kein solches Signal auslöst.

- **Rekursive Prädikate werden nicht reflektiert**: Es gibt keine
  `decreases`-geprüfte rekursive Kodierung, sodass eine sich selbst aufrufende Funktion
  uninterpretiert bleibt und ihre Ziele uneingeschränkt bleiben.
- **Mutation ist nicht ausdrückbar**: Verfeinerungsprädikate sind rein;
  `self.is_sorted()` spricht über eine Momentaufnahme, nicht über eine fortlaufende Invariante.

Für Invarianten, die Mutation überspannen, siehe
**[Verträge](/de/docs/verification/contracts)** und Schleifeninvarianten in
**[Funktionen](/de/docs/language/functions)**.

## Ausgearbeitete Beispiele {#worked-examples}

### Ein verfeinerter Bankkonto-Record (Systemgrenzen) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Der SMT-Solver entlädt die Nachbedingungen — vorausgesetzt, der Aufrufer
belegt `from != to` und `from.balance >= amount`.

### Eine verifizierte Invariante für sortierte Listen {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

Das [Tutorial zu verifizierten Datenstrukturen](/de/docs/tutorials/verified-data-structure)
führt dieses vollständige Beispiel mit Schleifeninvarianten und Merge durch.

## Beziehung zum vertrauenswürdigen Kernel {#relation-to-the-trusted-kernel}

Verfeinerungstypen erreichen den Kernel als Konstruktor `Refine { base, binder,
predicate }` in `verum_kernel.CoreTerm`. Die Regel des Kernels lautet:

> `base` bewohnt ein `Universe(u)`; `predicate` ist unter dem erweiterten
> Kontext ctx ∪ `binder : base` wohltypisiert; die Verfeinerung lebt ebenfalls in
> `Universe(u)`.

Wenn das Prädikat syntaktisch nicht trivial ist, findet die SMT-Entladung
außerhalb der TCB statt: `verum_smt` erzeugt ein `SmtCertificate`,
das `replay_smt_cert` des Kernels wieder zu einem prüfbaren
`CoreTerm`-Zeugen ableitet. Ein Solver-Fehler kann keine falsche Verfeinerung akzeptieren.

Siehe **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
für die `Refine`-Regel und die zugehörige Vertrauensarchitektur.

## Konfigurationsschalter {#configuration-knobs}

Der `RefinementChecker` stellt vier benutzerseitige Konfigurationsfelder bereit,
die allesamt vom Konsumenten berücksichtigt werden (keine wirkungslosen Schutzschalter):

| Feld             | Standard | Was es steuert                                          |
|------------------|---------|---------------------------------------------------------|
| `enable_smt`     | `true`  | Hauptschalter für SMT-basierte Subsumption. Wenn `false`, greift nur der syntaktische Prüfer; reine SMT-Verpflichtungen geben `Unknown` zurück. |
| `timeout_ms`     | `100`   | SMT-Zeitlimit pro Abfrage, über die Trait-Methode `SmtBackend::set_timeout_ms(ms)` **vor jedem `check`-Aufruf** an das Backend weitergereicht. Backends propagieren den Wert über `set_params({"timeout": ms})` an den zugrunde liegenden Solver. |
| `enable_cache`   | `true`  | Memoisierung von Verifikationsbedingungen. Cache-Schlüssel ist `hash(predicate, value)`; identische Verpflichtungen werden abgekürzt. |
| `max_cache_size` | `10000` | Verdrängt das unterste Zehntel, sobald der Cache diese Anzahl an Einträgen erreicht (LRU-artige Bereinigung). |

Benutzerdefinierte Backends implementieren das Trait `SmtBackend` und können
`set_timeout_ms` überschreiben, um das Budget pro Abfrage weiterzureichen.
Backends, die es nicht überschreiben, erben einen No-Op-Standard — die
Trait-Erweiterung ist bewusst quellkompatibel, sodass externe
Implementierer ohne Anpassung kompilieren, wenn neue Schalter
hinzugefügt werden.

## Querverweise {#cross-references}

- **[Kochbuch → Verfeinerungsmuster](/de/docs/cookbook/refinements)** —
  die Idiome, die Sie in der Praxis verwenden werden.
- **[Kochbuch → Validierung](/de/docs/cookbook/validation)** — Verfeinerungen
  an Systemgrenzen.
- **[Kochbuch → reflektionsfreundliche Prädikate](/de/docs/cookbook/logic-functions)**
  — Erweiterung des Verfeinerungsvokabulars.
- **[Kochbuch → SMT-Debugging](/de/docs/cookbook/smt-debug)** — wenn der
  Solver Ihre Verpflichtung nicht beweisen kann.
- **[Tutorial: Verifizierte Datenstruktur](/de/docs/tutorials/verified-data-structure)**
  — durchgängiger Einsatz mit Schleifeninvarianten.
- **[Verifikation → Graduelle Verifikation](/de/docs/verification/gradual-verification)**
  — die neun Betriebsstrategien (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)
  und die zweischichtige Dispatch-Architektur.
- **[Verifikation → Verfeinerungsreflektion](/de/docs/verification/refinement-reflection)**
  — das Fragment, das reflektiert wird, und das Abschluss-Gate, das verhindert,
  dass ein fehlerhaftes Blatt das Modul vergiftet.
- **[Verifikation → Framework-Axiome](/de/docs/verification/framework-axioms)**
  — Postulieren verfeinerungsrelevanter Ergebnisse aus der externen
  Mathematik (Petz-Quantenmetrik-Monotonie, Bures-Schranken, ...).
- **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
  — die `Refine`-Regel und wie die SMT-Entladung außerhalb der TCB bleibt.
