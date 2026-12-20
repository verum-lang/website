---
sidebar_position: 9
title: Muster
description: "Verum-Dokumentation: Muster."
locale: "de"
canonicalId: "language/patterns"
canonicalSha256: "f7fd6bc2353aa29c"
slug: "/de/docs/language/patterns"
---

# Muster {#patterns}

Muster erscheinen in `match`-Zweigen, `let`-Bindungen, Funktionsparametern,
`if let`, `while let` und `for`.

## Einfache Muster {#simple-patterns}

| Muster | Passt auf |
|--------|-----------|
| `42`, `"str"`, `true`, `'c'` | exaktes Literal |
| `x`, `name` | bindet den Wert |
| `_` | alles, ohne Bindung |
| `..` | Rest (in Tupeln / Arrays / Records) |
| `mut x` | bindet und markiert als veränderlich |
| `ref x` | leiht den gematchten Wert unveränderlich aus |
| `ref mut x` | leiht den gematchten Wert veränderlich aus |

## Variant-Payloads ausleihen {#borrowing-variant-payloads}

Wählen Sie die `match`-Eingabe danach aus, ob Sie den ursprünglichen Wert inspizieren
oder verändern müssen. Das Matchen auf `&value` leiht dessen Payloads unveränderlich aus;
das Matchen auf `&mut value` leiht sie veränderlich aus. Eine Methode, die auf einer
veränderlichen Payload-Bindung aufgerufen wird, aktualisiert das ursprüngliche Payload,
einschließlich dann, wenn die Variante ein Record-Feld ist.

Eine Payload-Referenz kann auch das Ergebnis von `match` sein. Sie leiht ihre Quelle
nach dem Ende des Gültigkeitsbereichs des Musters weiter aus: Die ursprüngliche Variante
kann nicht ersetzt werden, solange diese Referenz aktiv bleibt. Jeder Zweig, der die
Fortsetzung erreicht, trägt seine mögliche Quelle bei; ein Zweig, der aus der Funktion
zurückkehrt, trägt dort kein Ergebnis bei. Die Rückgabe einer Referenz auf lokalen Speicher
verlängert dessen Lebensdauer nicht.

Manche Ausleihen werden konservativ bis zum Ende ihres umschließenden Blocks beibehalten.
Verwenden Sie einen Block, der ein eigenes Ergebnis (owned) zurückgibt, wenn nachfolgender
Code den ursprünglichen Wert nach der Inspektion verändern muss.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Ein explizites `ref mut`-Muster leiht ein einzelnes Payload-Feld aus. Dies funktioniert
sowohl bei Tupel-Varianten als auch bei Varianten mit benannten Feldern. Weisen Sie über
die Referenz mit `*binding = value` zu:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` macht die lokale Bindung zuweisbar; es fordert keine veränderliche
Ausleihe des ursprünglichen Felds an. Verwenden Sie `ref mut` oder eine veränderliche
`match`-Eingabe, wenn die Änderung den ursprünglichen Wert erreichen muss. Eine
unveränderliche Ausleihe erlaubt keine Mutation. Die obigen Beispiele laufen über den
Interpreter.

## Tupel und Arrays {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Records {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Ebenfalls verfügbar: Feldkurzschreibweise
let User { id, email, .. } = user;
```

## Varianten {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Bereiche {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` ist exklusiv; `..=` ist inklusiv.

## Oder-Muster {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Und-Muster {#and-patterns}

`&` erfordert, dass jedes Teilmuster passt. Eine Bindung hebt die
Einschränkung eines anderen Teilmusters nicht auf:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Guards {#guards}

Ein Guard ist eine boolesche Bedingung, die ausgewertet wird, nachdem sein Muster gepasst hat:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Ein bedingter Zweig bietet keine unbedingte Abdeckung. Der reguläre Quellcode-Checker
beweist beliebige Guard-Ausdrücke nicht automatisch: Selbst mathematisch komplementäre
Bedingungen erfordern einen unbedingten abdeckenden Zweig, sofern ihre Abdeckung nicht
unabhängig über einen unterstützten Beweispfad nachgewiesen wird.

## Abdeckungsprüfung {#coverage-checking}

Der Compiler prüft die Abdeckung für Booleans, Summentypen, `Int` und `Float` sowohl
in annotierten als auch in inferierten Ausdrücken. `Int`-Bereiche werden über den
vollständigen vorzeichenbehafteten 64-Bit-Wertebereich mit exakten inklusiven und
exklusiven Endpunkten geprüft. Beispielsweise benötigt diese Partition keinen Platzhalter:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Ganzzahlige Verfeinerungen können den abzudeckenden Wertebereich einschränken. Der
Quellcode-Checker erkennt Vergleiche zwischen dem deklarierten Subjekt und Ganzzahlliteralen,
kombiniert mit `&&`, `||` und `!`, einschließlich verschachtelter Verfeinerungen:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Nicht unterstützte Prädikate begründen weder einen engeren Wertebereich noch rechtfertigen
sie ein Gegenbeispiel. Beispielsweise erfordert eine Modulo-Einschränkung eine unbedingte
Abdeckung, wenn der Abdeckungs-Checker ihre zulässigen Werte nicht bestimmen kann. Die
Prüfung einzelner Werte aus einem Bereich begründet niemals die Abdeckung des gesamten Bereichs.

`Float`-Literalmuster verwenden IEEE-Gleichheit. Fügen Sie einen Fallback hinzu: `NaN` ist
keinem Gleitkommaliteral gleich. Oder-Muster vereinigen die Abdeckung; Und-Muster
schneiden sie.

Ein nachgewiesener fehlender Fall erzeugt `E0601`. Wenn bedingte Zweige den Nachweis
der Abdeckung verhindern, meldet die Diagnose **coverage is not established** (Abdeckung
nicht nachgewiesen); sie präsentiert keinen unbewiesenen Kandidaten als Gegenbeispiel.
Studio und LSP bewahren diese Unterscheidung.

Die Abdeckungsanalyse ist nicht für alle zusammengesetzten Muster vollständig. Einige
verschachtelte Record-, Array-, Typtest- und View-Muster erzeugen `W0601`, wenn die
Abdeckung nicht nachgewiesen werden kann. Diese Warnung zertifiziert keine Totalität.
Passt zur Laufzeit kein Zweig, meldet der Interpreter ein nicht erschöpfendes Match; er
führt den letzten Zweig nicht bedingungslos aus.

## Typtests {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` ist ein Muster, das auf Werte des Kompilierzeittyps `T` passt und die Bindung
einschränkt. Es existiert auch als Ausdruck für boolesche Prädikate:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Referenzmuster {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // dereferenzieren, dann destrukturieren
    &(ref a, _)  => ...,     // `a` als Referenz behalten
}
```

## Aktive Muster {#active-patterns}

Aktive Muster sind benannte, benutzerdefinierte Matcher. Es gibt sie in zwei Varianten:

### Total (boolescher Rückgabewert) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Partiell (`Maybe`-Rückgabewert — extrahiert einen Wert) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(n: Int)(s: Text) = parse_int(s);

match input {
    ParseInt(n) => f"got {n}",
    _           => "not a number",
}
```

## Rest {#rest}

`..` überspringt Felder oder Elemente:

```verum
let Point { x, .. } = p;              // andere Felder ignorieren
let [first, .., last] = xs;           // erstes und letztes, Mitte ignorieren
match tuple { (a, _, _, d) => ..., }  // positionsbasiert (für Tupel)
```

## Erschöpfendheit {#exhaustiveness}

`match` ist standardmäßig erschöpfend — das ist die Design-Absicht. **Das Transkript
dieses Abschnitts wurde entfernt, nicht korrigiert, weil die zugrunde liegende
Behauptung derzeit eine offene Frage ist, die heute auf zwei unabhängigen Wegen
bestätigt wurde:** Ein `match` über einen 5-Varianten-Summentyp mit ausgelassenem
Zweig für eine Variante und ohne Platzhalter, geprüft sowohl mit `verum check` als auch
mit `verum verify`, kompilierte/verifizierte sauber ohne jede Diagnose — kein Fehler
wegen fehlendem Zweig, an keinem der beiden Einstiegspunkte. Bis das geklärt ist,
verlassen Sie sich nicht auf die konkrete Behauptung dieser Seite, dass das Auslassen
eines Zweigs abgefangen wird.

### Wie Erschöpfendheit entschieden wird {#how-exhaustiveness-is-decided}

Jeder Zweig wird zu einer Zeile in einer Abdeckungsmatrix; jede Spalte entspricht
einer Komponente des Scrutinees. Der Algorithmus stellt zwei Fragen:

1. **Ist jeder Wert erreichbar?** — Prüfe für jeden Konstruktor des
   Scrutinee-Typs, ob ihn irgendeine Zeile abdeckt. Fehlende Konstruktoren
   erzeugen `E0601`.
2. **Ist jeder Zweig nützlich?** — Eine spätere Zeile ist nur dann *nützlich*, wenn sie
   etwas matcht, das keine der früheren Zeilen matcht. Redundante Zeilen
   erzeugen `W0602 unreachable pattern`.

Abdeckung für jede Musterart:

| Musterart | Behandlung |
|-----------|------------|
| Platzhalter / Bezeichner | Deckt alles ab (beendet die Analyse) |
| Literal | Deckt genau einen Wert ab |
| Variante / Record / Tupel | Rekursiv: Produkt- oder Summenzerlegung |
| Bereich | Intervallarithmetik — Lücken und Überlappungen werden erkannt |
| Oder | Vereinigung von Alternativen |
| Und | Konservative Schnittmenge (restriktiver als jede Einzelseite) |
| Guard | **Konservativ** — behandelt als *kann fehlschlagen* |
| Aktiv (`Bool`) | Konservativ, wie ein Guard |
| Aktiv (`Maybe<T>`) | Konstruktor-Match, wie `Some/None` |
| Aktiv (Varianten-rückgebend) | Volle Erschöpfendheit auf den Rückgabevarianten |
| Typtest (`x is T`) | Abdeckung über die Varianten des getesteten Typs |
| Stream | Nil / einzelner / zwei-oder-mehr Fälle |

### Guards beweisen niemals Erschöpfendheit (standardmäßig) {#guards-never-prove-exhaustiveness-by-default}

Da ein Guard zu falsch ausgewertet werden kann, ist ein `match`, dessen Zweige alle
mit Guards versehen sind, **nicht** erschöpfend:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` nicht abgedeckt — beide Guards sind für x == 0 falsch
}
```

Fügen Sie einen Zweig ohne Guard (`0 => zero()` oder `_ => other()`) hinzu, um das
`match` zu schließen.

### Guard-Verifikation mit SMT {#guard-verification-with-smt}

Aktivieren Sie die SMT-Verifikation boolescher/arithmetischer Guards explizit mit
`@verify(exhaustiveness)`:

```verum
@verify(exhaustiveness)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT beweist, dass die drei Guards Int partitionieren
    }
}
```

Der Solver beweist (oder widerlegt), dass die Disjunktion der Guards den
Scrutinee-Typ abdeckt. Nicht beweisbare Fälle degradieren zu `W0603 match with all
guarded patterns (may fail)`, statt stillschweigend durchzugehen.

### Varianten-rückgebende aktive Muster {#variant-returning-active-patterns}

Ein eigenes aktives Muster, das einen *Summentyp* zurückgibt, lässt den Compiler
Erschöpfendheit beweisen, obwohl das Match benutzerdefiniert aussieht:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // nachweislich erschöpfend — kein Platzhalter nötig
}
```

### Erkennung von Bereichsüberlappungen {#range-overlap-detection}

Überlappende Bereiche lösen `W0606` aus, und der Compiler schlägt eine
Partitionierung vor:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Fehler- und Warncodes {#error-and-warning-codes}

| Code  | Schweregrad | Bedeutung |
|-------|-------------|-----------|
| E0601 | Fehler      | nicht erschöpfendes Pattern Matching |
| W0602 | Warnung     | unerreichbares Muster |
| W0603 | Warnung     | alle Zweige mit Guards — Match kann fehlschlagen |
| E0604 | Fehler      | ungültiges Muster für den Typ des Scrutinees |
| W0605 | Warnung     | `is T` auf einem konkreten Typ (redundant) |
| W0606 | Warnung     | überlappende Bereichsmuster |
| W0607 | Warnung     | Bereich vollständig durch frühere Zweige abgedeckt |

### Konfigurationsschalter {#configuration-knobs}

Der Erschöpfendheits-Checker bietet vier Konfigurationsoberflächen; jedes
dokumentierte Feld auf jeder davon wird vom Konsumenten berücksichtigt (keine inerten
Schutzmaßnahmen). Der nutzerseitige Vertrag lautet „Feld setzen, Unterschied
beobachten“. Die Hauptvariante `ExhaustivenessConfig` und die Variante für abhängige
Muster teilen dieselbe Ausgabesemantik — das Umschalten von `warn_all_guarded` oder
`max_witnesses` erzeugt identische beobachtbare Effekte, unabhängig davon, durch
welchen Checker der Orchestrator leitet.

#### `ExhaustivenessConfig` (Hauptpfad) {#exhaustivenessconfig-main-path}

| Feld               | Standard | Was es steuert                                      |
|--------------------|----------|-----------------------------------------------------|
| `max_witnesses`    | `3`      | Schneidet die Aufzählung nicht abgedeckter Fälle ab, nachdem die Standard- / verfeinerungsbewusste Prüfung die Liste gefüllt hat. `0` bedeutet „unbegrenzt“; jeder positive Wert deckelt die Aufzählung, um die Diagnosegröße bei kardinalitätsexplodierenden Scrutinees zu begrenzen. |
| `check_redundancy` | `true`   | Schaltet den Redundanz-Pass über die Matrix um. |
| `warn_all_guarded` | `true`   | Wenn jedes Muster in einem nicht-leeren `match` einen Guard trägt, gibt dies die `W0603`-Warnung `AllGuarded` in die `warnings`-Liste des Ergebnisses aus. |
| `use_refinement`   | `true`   | Leitet verfeinerte Typen (`Int{x: x > 0}` usw.) durch die verfeinerungsbewusste Analyse, die unmögliche Fälle eliminiert. |
| `use_smt_guards`   | `false`  | Hauptschalter für den SMT-gestützten Guard-Verifikationspfad. Der Pfad erfordert außerdem, dass `guard_verifier` `Some` ist (Aufrufer injizieren aus `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| `solver_timeout_ms` | `100`  | Wird in `SmtGuardConfig.timeout_ms` weitergeleitet, wenn die formale Guard-Verifikation läuft. |
| `guard_verifier`   | `None`   | Optional injiziertes `&dyn GuardVerifier`. Das Trait liegt in `verum_types`; konkrete Adapter-Implementierungen liegen in `verum_smt`. |

#### `CacheConfig` {#cacheconfig}

| Feld                      | Standard | Was es steuert                                |
|---------------------------|----------|-----------------------------------------------|
| `max_entries`             | `10_000` | Auslöser für LRU-artige Verdrängung.          |
| `max_age`                 | `5 min`  | Verfallszeit pro Eintrag vor Neuberechnung.   |
| `enable_structural_cache` | `true`   | Hauptschalter. Bei `false` ist `get` immer ein Miss und `put` ein No-Op — nützlich zur Korrektheitsfixierung oder zum Debuggen von Cache-Invarianten. |
| `track_type_definitions`  | `true`   | Hasht Typdefinitionen in den Cache-Schlüssel, sodass das Neudefinieren eines Typs abhängige Einträge invalidiert. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Feld                      | Standard | Was es steuert                                       |
|---------------------------|----------|------------------------------------------------------|
| `max_witnesses`           | `3`      | Begrenzt die Anzahl aufgezählter nicht abgedeckter Fälle. |
| `check_redundancy`        | `true`   | Schaltet den Redundanz-Pass über die Matrix um.     |
| `warn_all_guarded`        | `true`   | Gibt die `W0603`-Diagnose `AllGuarded` aus, wenn jedes Muster einen Guard trägt. Sichtbar über `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false`  | Sichtbar über `use_smt_for_guards_enabled()`. Nachgelagerte Orchestratoren, die den Checker mit einem `SmtGuardVerifier` (aus `verum_smt`) umhüllen, fragen dies ab, um zu entscheiden, ob Guard-Muster durch SMT geleitet werden, bevor das Match als erschöpfend erklärt wird. |
| `track_index_refinements` | `true`   | Phase 4 (Berechnung musterbezogener Index-Verfeinerungen). |

#### `SmtGuardConfig` (Schnittstelle in verum_types, Implementierung in verum_smt) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Feld                | Standard | Was es steuert                                       |
|---------------------|----------|------------------------------------------------------|
| `timeout_ms`        | `100`    | Pro-Anfrage-Timeout, das an den aktiven Solver-Adapter weitergeleitet wird. |
| `max_guards`        | `10`     | Überspringt die SMT-Analyse, wenn die Anzahl der Guards diesen Wert übersteigt — fällt auf das rein syntaktische Urteil mit `skipped: true` zurück. |
| `extract_witnesses` | `true`   | Ob SAT-Gegenbeispiele als `SmtWitness`-Einträge ausgegeben werden. |
| `detect_redundancy` | `true`   | Ob der Redundanz-Pass parallel zur Abdeckung läuft. |

## Zeugenerzeugung {#witness-generation}

Für jedes nicht erschöpfende Match ist der Compiler darauf ausgelegt, ein
*konkretes* Beispiel eines nicht abgedeckten Wertes zu erzeugen — nicht nur „unvollständig“.
Wie oben erwähnt, hat die Erschöpfendheitsprüfung selbst in direkten Tests heute nicht
ausgelöst, sodass das Zeugenformat-Beispiel dieses Abschnitts zusammen mit dem anderen
entfernt wurde, statt Ausgaben einer Prüfung zu zeigen, die derzeit nicht läuft.

Die IDE stellt den Zeugen in Echtzeit über den LSP bereit.

## Leistung {#performance}

Der Nützlichkeitsalgorithmus ist typischerweise O(n²) und wird über `match`-Ausdrücke
hinweg mittels eines LRU-Caches memoisiert. Zielbudgets: unter 10 ms für typische
Matches, unter 100 ms für tief verschachtelte mit Dutzenden von Oder-Mustern.

## Unwiderlegbare Muster {#irrefutable-patterns}

In `let` und Funktionsparametern muss das Muster auf jeden Wert des Typs passen
(unwiderlegbar / irrefutable). `Point { x, y }` ist unwiderlegbar (Records haben nur
eine Form); `Shape.Circle { .. }` ist es nicht (es ist eine Variante von mehreren).

## Siehe auch {#see-also}

- **[Funktionen](/de/docs/language/functions)** — wie Erschöpfendheit
  mit `ensures` und Totalität zusammenspielt.
- **[Verfeinerungstypen](/de/docs/language/refinement-types)** — Eingrenzen
  einer Bindung über ihr Guard-Muster.
- **[Abhängige Typen](/de/docs/language/dependent-types)** — längen- und
  formindiziertes Pattern Matching.
- **[Kochbuch → Verfeinerungsmuster](/de/docs/cookbook/refinements)**.
