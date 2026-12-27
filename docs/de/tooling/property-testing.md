---
sidebar_position: 9
title: Eigenschaftsbasiertes Testen
description: "Verum-Dokumentation: Eigenschaftsbasiertes Testen."
locale: "de"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/de/docs/tooling/property-testing"
---

# Eigenschaftsbasiertes Testen {#property-based-testing}

Verum bietet erstklassiges eigenschaftsbasiertes Testen (Property-based Testing, PBT). Markieren Sie eine Funktion mit `@property`, geben Sie ihr typisierte Parameter, und das Testgerüst füttert sie mit zufälligen Eingaben — standardmäßig 256 (`[test].proptest_cases = 256`) — und führt bei einem Fehlschlag ein integriertes Shrinking durch. Kein externes Crate. Kein `Arbitrary`-Boilerplate. Verfeinerungstypen dienen zugleich als Generatorspezifikationen: `Int{ it > 0 && it <= 100 }` wird ohne Zusatzaufwand innerhalb der Grenzen erzeugt.

:::tip{title="Alle Codebeispiele auf dieser Seite bestehen verum check"}
Beispiele auf dieser Seite verwenden Attribute, Generatoren und Assertions, die von `verum check` und `verum test` unterstützt werden (`@property`, `@property(runs = N, seed = 0x…)`, eingebaute Generatoren, verfeinerungsgetriebene `Int{…}`-Schranken und Assertions aus `core.base.panic`). Kopieren Sie beliebige davon in `tests/*.vr`, um sie direkt auszuführen.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Schnellstart {#quick-start}

Überprüfen Sie eine Involutionseigenschaft (`reverse(reverse(xs)) == xs`) direkt in
`fn main()`, bevor Sie sie zu einem randomisierten `@property`-Test unter
`verum test` hochstufen:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Ein funktionierendes Beispiel {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Ausführung:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

Die Zeitangabe `ok (N.NNms)` ist die kumulative Echtzeit über alle N Iterationen (nicht pro Iteration) und entspricht dem, was Sie von einem normalen `@test` sehen.

## Wie ein Property-Test ausgeführt wird {#how-a-property-is-run}

Das Testgerüst inspiziert die Parameter-AST-Typen der Funktion, wählt pro Parameter einen Generator aus und treibt den VBC-Interpreter in-process an:

```
@property entdeckt     →   Parametertypen aus dem AST lesen
                       →   Generator pro Parameter wählen
                       →   N-mal iterieren (Standard 256):
                             ├─  frischer SplitMix64-Seed pro Iteration
                             ├─  jeden Parameter unabhängig samplen
                             ├─  kodieren → VBC-Value, Funktion aufrufen
                             └─  Panic / AssertionFailed abfangen
                       →   bei Fehlschlag:
                             ├─  shrinken (greedy, schrankentreu)
                             ├─  Replay-Seed + minimale Argumente ausgeben
                             └─  Seed in target/test/pbt-regressions.json speichern
```

Property-Tests laufen immer über den Stufe-0-Interpreter, selbst bei `--aot`. Die Argumentinjektion pro Iteration erfordert die In-Process-Konstruktion von `Value`, was native Binärdateien nicht ohne erneutes Starten des gesamten Prozesses pro Iteration leisten können — ein Overhead, der die bei PBT benötigten Durchsatzraten zunichtemachen würde.

## Unterstützte Typen (Generator-Registry) {#supported-types-generator-registry}

| Typ | Generator | Randfall-Gewichtung |
|---|---|---|
| `Bool` | fairer Münzwurf | — |
| `Int`, `Int64`, `ISize` | gewichtet hin zu kleinen Beträgen, exponentiell nach außen | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` in 15 % der Fälle |
| `Int8`, `Int16`, `Int32` (und `I8`, `I16`, `I32`) | gleichverteilt über den exakten Bereich der vorzeichenbehafteten Bitbreite | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (und `U8`, `U16`, `U32`) | gleichverteilt über den exakten Bereich der vorzeichenlosen Bitbreite | — |
| `UInt64`, `U64`, `USize`, `Nat` | nichtnegativer vorzeichenbehafteter 64-Bit-Bereich `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (oder `> 0`, `< N` usw.) | gleichverteilt in den Grenzen | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` in 15 % der Fälle |
| `Text` | Länge ∈ `[0..32]`, 80 % druckbares ASCII, 20 % exotisch (NUL, DEL, kombinierende Zeichen, CJK, Emoji, Supplementary Plane) | leerer String ist ein günstiges Shrink-Ziel |
| `Ordering` | gleichverteilt über `Less`, `Equal`, `Greater` | shrinkt in Richtung `Equal` |
| `Unit` / `()` | Einheitswert `()` | — |
| `Maybe<T>` | `None` oder `Some(gen(T))` | shrinkt `Some(v)` in Richtung `None` sowie innere Werte |
| `Result<T, E>` | `Ok(gen(T))` oder `Err(gen(E))` | shrinkt die innere Nutzlast |
| `List<T>` | Länge ∈ `[0..8]` mit Elementen aus `gen(T)` | lässt Elemente weg, halbiert Länge, shrinkt Elemente |
| `(T1, T2, …)` | elementweises Tupel aus dem Generator jeder Komponente | shrinkt jede Position unabhängig |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | transparenter Wrapper über `gen(T)` | erbt das innere Shrink-Verhalten |

Typen außerhalb dieser Registry (wie benutzerdefinierte Records oder eigene Summentypen) protokollieren eine Warnung und fallen auf den Einheitswert `()` zurück, statt strukturelle Felder zu synthetisieren.

## Verfeinerungsgesteuerte Generatoren {#refinement-driven-generators}

Verums Verfeinerungstypen beschreiben gültige Wertebereiche auf Typebene. Das PBT-Testgerüst liest diese Prädikate aus und generiert ausschließlich innerhalb der Schranken — ganz ohne zusätzliche Strategie:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Jeder Aufruf erhält 1 ≤ x ≤ 100. Ohne Ausnahme.
    assert(x * x >= 1);
}
```

Unter der Haube durchläuft `extract_bounds` den Prädikat-AST und sammelt jeden einfachen Ganzzahlvergleich gegen den impliziten Binder `it`. Die erkannten Formen:

| Form | Interpretation |
|---|---|
| `it == N` | exakte Gleichheit — Generator liefert jedes Mal `N` |
| `it < N`, `it <= N` | obere Schranke |
| `it > N`, `it >= N` | untere Schranke |
| `N < it`, `N <= it`, `N > it`, `N >= it` | dasselbe, invertiert |
| `P1 && P2 && …` | Schnittmenge der obigen |

Alles Exotischere (Nicht-`it`-Bindungen, Aufrufe, Sigma-Typen) fällt auf den unbeschränkten Generator für diesen Basistyp zurück. Das ist beabsichtigt: Verums Verfeinerungssprache ist eine Obermenge dessen, was das PBT-Testgerüst sinnvoll diskretisieren kann, und der Rückfall hält das Verhalten vorhersagbar.

## Integriertes Shrinking (im Hedgehog-Stil) {#integrated-shrinking-hedgehog-style}

Wenn ein Property fehlschlägt, führt das Testgerüst ein Greedy-Shrinking durch, um ein minimales Gegenbeispiel zu finden. Jeder erzeugte Wert trägt sein eigenes Shrink-Rezept mit sich, **einschließlich** der Schranken, unter denen er generiert wurde — daher verlassen Shrinks niemals den Verfeinerungsbereich:

- `Int { value, lo, hi }` shrinkt durch Halbierung + benachbarte Werte in Richtung 0, überspringt aber jeden Kandidaten außerhalb von `[lo, hi]`.
- `Text { value, max_len }` shrinkt durch Weglassen von Zeichen und Halbieren der Länge unter Einhaltung von `max_len`.
- `Float(x)` shrinkt in Richtung 0, dann `trunc(x)`, dann `x/2`.
- `Bool(true)` shrinkt zu `false`; `false` ist minimal.
- `Ordering` shrinkt `Less` und `Greater` zu `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>` und Tupel shrinken strukturell (bevorzugt `None` oder kürzere Listen) und shrinken innere Werte rekursiv.

Der Shrinker geht jede Eingabeposition unabhängig durch, probiert jeden Kandidaten aus und übernimmt den ersten, der weiterhin fehlschlägt. Lässt sich eine Position nicht weiter verkleinern, rückt er zur nächsten vor — bis zu einem festen Budget von 500 Shrink-Versuchen pro fehlschlagendem Property.

Ein pathologisches Beispiel — eine absichtlich falsche Identität:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // immer falsch für x != ∞
}
```

Der erste Lauf erzeugt:

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

Das Testgerüst hat eine riesige zufällige Ganzzahl auf `0` reduziert — den minimalen Wert, der die Eigenschaft noch verletzt — in einem einzigen Shrink-Schritt.

## Deterministisches Replay und die Regressionsdatenbank {#deterministic-replay-the-regression-db}

Jeder fehlgeschlagene Seed wandert in `target/test/pbt-regressions.json`:

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

Bei jedem nachfolgenden Lauf von `verum test` werden diese Seeds **zuerst wiederholt** mit `pinned_seed = true, runs = 1`. Daraus ergeben sich drei Konsequenzen:

1. **Ein-zu-einer-Million-Fehler werden dauerhaft.** Sobald der Runner auf einen fehlerhaften Seed stößt, ist er für immer festgehalten — oder bis Sie den Fehler beheben.
2. **Behobene Fehler bereinigen sich automatisch.** Besteht ein erneut abgespielter Seed den Test, ist der erfasste Bug verschwunden. Der Eintrag wird sofort aus der Datenbank entfernt.
3. **Die Datenbank kann bedenkenlos eingecheckt werden.** Die Datei ist klein, menschenlesbar und über Releases hinweg stabil (`schema: verum-pbt-regressions/v1`).

Committen Sie die Datenbank. Auf einem frischen Klon führt Ihre CI jeden historischen Fehler-Seed erneut aus, bevor neue Zufallswerte gezogen werden — die Testsuite *kennt* vergangene Fehler.

## Das `@property`-Attribut {#the-property-attribute}

Das Attribut akzeptiert benannte Argumente:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Schlüssel | Typ | Standard | Bedeutung |
|---|---|---|---|
| `runs` | `Int` | `256` | Positive Iterationsanzahl. Gilt als Überschreibung pro Property für genau dieses eine Property (Standard: `[test].proptest_cases`). |
| `seed` | `Int` | zufällig | Fixiert die Ausführung auf einen einzelnen Seed. Ist dies gesetzt, führt das Testgerüst genau eine Iteration aus, wodurch das Property faktisch zu einem `@test` mit fest kodierter Eingabe wird. Wird zur CI-Regressionssicherung eingesetzt. |

Setzen Sie `@ignore` auf ein Property, um es genau wie einen regulären `@test` zu überspringen:

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Rezepte {#recipes}

### Encoder-Decoder-Round-Trip {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Kommutativität, Assoziativität, neutrale Elemente {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Gegen ein Referenzmodell {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // stdlib — vertrauenswürdig
    assert_eq(mine, ref_);
}
```

Der Stil *„Code gegen ein Modell testen“* findet Fehler, die Unit-Tests übersehen — das Modell deckt die Spezifikation ab, der Generator den Eingaberaum, und jede Abweichung ist der Fehler.

### Beschränkte Daten {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

Der verfeinerungsbeschränkte Generator garantiert, dass wir nur den gültigen Größenbereich testen — kein maßgeschneiderter `gen_len_in_range(0, 8192)`-Helfer erforderlich.

## Entwurfsbegründung {#design-rationale}

Verums PBT-Implementierung schöpft aus jahrzehntelanger Vorarbeit:

| Framework | Was wir übernommen haben |
|---|---|
| **QuickCheck** (Haskell, 2000) | Die Grundidee: Properties + Zufallseingaben + Shrinking. |
| **Hypothesis** (Python) | Regressionsdatenbank, Replay-First-Semantik, Randfall-Gewichtung, automatisches Bereinigen bei Behebung. |
| **Hedgehog** (Haskell/F#) | Integriertes Shrinking — Shrinks sind Teil des erzeugten Werts, keine separate `Shrink`-Typklasse. Beseitigt die Fehlerklasse „Shrinker weicht vom Generator ab“. |
| **PropTest** (Rust) | Dateigestützte Konventionen für die Regressions-DB, Regressionserkennung mit Rauschschwelle. |
| **FastCheck** (JS) | Replay über kurze Zeichenkette — unser Replay-Flag `-Z test.property_seed=0x…`. |

Jede Zeile ist etwas, das eine Verum-Nutzerin oder ein Verum-Nutzer *kostenlos* erbt: Das Generatorsubsystem, die Regressionsdatenbank und die Ergonomie der Fehlerwiedergabe sind keine angeflanschten Bibliotheken — sie sind in `verum test` eingebaut.

## Fallstricke {#gotchas}

- **Die 100M-Operationsgrenze des Interpreters ist im PBT-Runner deaktiviert.** Ein Benchmark oder Property mit einer engen inneren Schleife würde sonst an das Sicherheitslimit von Stufe 0 stoßen. Der CLI-Runner hebt es sowohl für `verum bench` als auch für die Ausführung von `@property` auf.
- **`@property` nutzt immer den Interpreter.** `--aot` auf der CLI ändert daran nichts: Native Binärdateien können keine Argumentinjektion pro Iteration ohne Prozess-Neustart entgegennehmen. Das Mischen von `@property` und `@test` in derselben Datei ist problemlos möglich — `@test` befolgt `--tier` wie gewohnt.
- **Nur AST-sichtbare Schranken.** `Int{ it > 0 && it <= N }` mit einer benannten Konstante `N` funktioniert, wenn die Konstante beim Parsen geinlined wird; andernfalls fällt das Testgerüst auf unbeschränkt zurück. Bevorzugen Sie Inline-Literale für Verfeinerungen, die von `@property` verwendet werden.
- **Shrinks sind greedy, nicht optimal.** Bei sehr großen Eingabebäumen kann der Greedy-Durchlauf in einem lokalen Minimum enden, das noch zwei Shrinks vom tatsächlich minimalen Fall entfernt ist. Das Shrink-Budget liegt fest bei 500 Versuchen pro fehlschlagendem Property, und `verum test` akzeptiert kein CLI-Flag, um es zu überschreiben.

## Verwandte Themen {#related}

- **[Werkzeuge → Testen](/de/docs/tooling/testing)** — allgemeiner Leitfaden zum Testen.
- **[Sprache → Verfeinerungstypen](/de/docs/language/refinement-types)** — die Typen, die der Generator ausliest.
- **[Referenz → Attribut-Registry](/de/docs/reference/attribute-registry)** — vollständige Attributsemantik einschließlich `@property`.
- **[Referenz → CLI-Befehle](/de/docs/reference/cli-commands)** — jedes Flag von `verum test`.
