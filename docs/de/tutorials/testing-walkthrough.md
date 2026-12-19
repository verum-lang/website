---
sidebar_position: 12
title: "Testing-Walkthrough"
description: "Verum-Dokumentation: Testing-Walkthrough."
locale: "de"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "1f0f236a473554a3"
slug: "/de/docs/tutorials/testing-walkthrough"
---

# Testing-Walkthrough — von null zu einer ausgereiften Suite {#testing-walkthrough-from-zero-to-a-mature-suite}

Ein praxisnahes Tutorial: Wir bauen ein kleines Cog mit Text-Hilfsfunktionen und
entwickeln seine Test-Suite von einer einzigen trivialen Assertion über
eigenschaftsbasierte Tests, parametrisierte Fälle, Regressionssicherung und Benchmarks
bis zur CI-Ausgabe. Jedes Snippet kompiliert gegen die ausgelieferte `verum`-Binärdatei —
keine hypothetische Syntax.

Wenn Sie statt des schrittweisen Durchgangs die Referenz suchen, springen Sie zu **[Tooling
→ Testing](/de/docs/tooling/testing)**.

## Einrichtung {#setup}

```bash
verum new tx --profile application
cd tx
```

Wir bauen eine winzige Textverarbeitungs-Bibliothek: `reverse`, `is_palindrome`,
`title_case`. Ersetzen Sie `src/lib.vr` (oder legen Sie die Datei an) mit:

```verum
// src/lib.vr
module tx;

public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push(cl); }
        }
    }
    out
}
```

Wir brauchen ein winziges `main`, damit `verum build` zufrieden ist:

```verum
// src/main.vr
fn main() {
    print("tx — text utilities\n");
}
```

## Schritt 1 — der erste `@test` {#step-1-the-first-test}

Erstellen Sie `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Ausführen:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, parallel=false)
test reverse.reverse_hello ... ok (210ms)

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total; finished in 220ms
```

Zwei Dinge, die Sie wissen sollten:

- Der Runner hat `reverse_hello` wegen des `@test`-Attributs gefunden und
  als `reverse.reverse_hello` (Datei.Funktion) benannt.
- `(210ms)` ist **Wall-Clock-Zeit einschließlich AOT-Kompilierung**. Für schnelle
  Iterationen während der Entwicklung verwenden Sie `--interp`:

```bash
$ verum test --interp
test reverse.reverse_hello ... ok (0.21ms)
```

Zwei Größenordnungen schneller bei einem winzigen Test — denken Sie während
der Entwicklung daran.

## Schritt 2 — viele Fälle mit `@test_case` {#step-2-many-cases-with-testcase}

Wir könnten `reverse_world`, `reverse_empty`, … als getrennte Funktionen
schreiben. Besser: Stapeln Sie `@test_case` über einer Funktion und lassen Sie
den Runner sie expandieren.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Jeder Fall erhält einen eigenen Testnamen:

```text
test reverse.reverse_table[0] ... ok
test reverse.reverse_table[1] ... ok
test reverse.reverse_table[2] ... ok
test reverse.reverse_table[3] ... ok
test reverse.reverse_table[4] ... ok
```

Wenn Zeile 3 fehlschlägt, sehen Sie `reverse_table[3] ... FAILED` — Sie müssen
nicht erst die Fehlermeldung lesen, um zu wissen, welche Zeile fehlerhaft ist. Vergleichen Sie das mit
dem Anti-Pattern einer großen `for`-Schleife: Der erste Fehlschlag bricht die
Schleife ab und verdeckt jede nachfolgende Zeile.

Das Filtern einer einzelnen Zeile funktioniert wie erwartet:

```bash
verum test --filter "reverse_table\[3\]" --exact
```

## Schritt 3 — der erste Property-Test {#step-3-the-first-property-test}

Uns fällt auf, dass `reverse(reverse(x)) == x` *für jeden Text* gilt. Das ist eine
Eigenschaft — lassen Sie das Test-Harness 100 zufällige Eingaben erzeugen:

```verum
mount tx.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse.reverse_is_involutive ... ok (0.94ms)
```

Hundert Eingaben in unter einer Millisekunde. Das Harness zog zufällige
Zeichenketten aus dem `Text`-Generator (eine Mischung aus druckbarem ASCII + Unicode-Besonderheiten —
Emoji, kombinierende Markierungen, BMP).

Wenn Sie gründlicher testen möchten:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) { … }
```

## Schritt 4 — einen Fehler mit PBT finden {#step-4-find-a-bug-with-pbt}

Nun `is_palindrome` und `title_case`. Fügen Sie hinzu:

```verum
mount tx.{is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Ausführen:

```bash
$ verum test --interp
running 7 tests (tier=interpret, parallel=false)
test reverse.reverse_hello                    ... ok
test reverse.reverse_table[0]                 ... ok
test reverse.reverse_table[1]                 ... ok
test reverse.reverse_table[2]                 ... ok
test reverse.reverse_table[3]                 ... ok
test reverse.reverse_table[4]                 ... ok
test reverse.reverse_is_involutive            ... ok
test props.palindrome_after_reverse           ... ok
test props.title_case_idempotent              ... FAILED (3ms)

failures:

  --- props.title_case_idempotent ---
  property failed after 7 iterations
    seed: 0xa1b2c3d4e5f6a7b8
    original: ("É̀😀a")           ← zufälliges Unicode hat den Fehler ausgelöst
    shrunk: ("É̀")                ← geschrumpft auf zwei kombinierende Markierungs-Codepoints
    error: AssertionFailed { message: "assertion failed", pc: 73 }
    replay: verum test --filter 'props.title_case_idempotent' \
            -Z test.property_seed=0xa1b2c3d4e5f6a7b8

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

Das Harness hat:

1. Zufällige Zeichenketten gezogen, bis eine die Eigenschaft verletzte (Iteration 7).
2. Die Eingabe auf einen 2-Codepoint-Grenzfall der Groß-/Kleinschreibung geschrumpft.
3. Den Seed in `target/test/pbt-regressions.json` gespeichert.
4. Einen einzeiligen Replay-Befehl ausgegeben.

Sehen Sie sich den gespeicherten Seed an:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0xa1b2c3d4e5f6a7b8",
      "first_seen": "2026-04-25T08:11:33Z",
      "shrunk_input": "(\"É̀\")"
    }
  ]
}
```

Committen Sie diese Datei. Jeder CI-Lauf **spielt diesen Seed von nun an zuerst ab**;
falls der Fehler je zurückkehrt, fängt Ihre Suite ihn sofort ab.

## Schritt 5 — den Fehler beheben und beobachten, wie die DB bereinigt wird {#step-5-fix-the-bug-watch-the-db-prune}

Die geschrumpfte Eingabe verwies auf den `to_lowercase().next()`-Aufruf —
`É̀` (E mit Gravis + kombinierender Gravis darüber) besteht aus zwei Codepoints, aber
`to_lowercase()` liefert einen Iterator, der mehr als ein
Zeichen ausgeben kann. Korrektur:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push_char(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push_char(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push_char(cl); }
        }
    }
    out
}
```

Erneut ausführen:

```bash
$ verum test --interp --filter title_case
test props.title_case_idempotent ... ok (1ms)
```

Der Seed aus der Regressions-DB wurde zuerst wiederholt (weiterhin auf die fehlerhafte
Eingabe fixiert), die Korrektur hat ihn bestanden, und der Eintrag wird **automatisch bereinigt**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

Die DB enthält nur *aktuell fehlschlagende* Seeds. Fehlerbehebungen erfordern
keine manuelle Pflege.

## Schritt 6 — begrenzte verfeinerungsgesteuerte Generatoren {#step-6-bounded-refinement-driven-generators}

Fügen Sie einen längenbegrenzten Test hinzu:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Das ist bereits prägnant. Aber angenommen, Sie möchten eine Funktion testen, die
kleine Eingaben *erfordert*. Verfeinerungstypen speisen den Generator:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // … handoptimiert für kleine n; durch den Typ grenzgeprüft
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Der Generator liest `Int{ it >= 1 && it <= 64 }` und erzeugt Werte in
dieser Schranke; der Shrinker bleibt ebenfalls innerhalb der Schranke. Null Boilerplate.

## Schritt 7 — eine Regression mit `seed` festnageln {#step-7-locking-down-a-regression-with-seed}

Angenommen, der `title_case`-Fehler kehrte bei einem Refactoring zurück. Nach der Behebung
möchten Sie die *exakte* historische Eingabe für immer in die Suite einbacken:

```verum
// Regressionstest für Issue #1234 — kombinierende Markierungen in title_case
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_for_combining_marks(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Ist `seed` gesetzt, führt das Harness *genau eine Iteration* mit diesem
Seed aus. Praktisch ist es ein `@test` mit einer dokumentierten historischen Eingabe.

## Schritt 8 — eine Ausführungsstufe gezielt wählen {#step-8-pick-a-tier-on-purpose}

Die Standardstufe ist AOT. Verwenden Sie `--interp` für schnelles Feedback während der Entwicklung,
`--aot` für den Build, den die CI ausführt:

```bash
verum test --interp                       # Entwicklungszyklus
verum test --interp --filter title_case   # Fokus auf einen Bereich
verum test --aot                          # Prüfung vor dem Merge
verum test --aot --coverage               # profraw-Dateien erzeugen
```

Property-Tests laufen unabhängig von `--tier` **immer** über den Interpreter —
siehe **[Tooling → Property-Testing](/de/docs/tooling/property-testing#how-a-property-is-run)**.

## Schritt 9 — in die CI einbinden {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Für Code Scanning (Fehlschläge erscheinen inline in PR-Diffs):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Für TAP-kompatible Infrastruktur:

```bash
verum test --aot --format tap | prove -e cat -
```

Vergessen Sie nicht, `target/test/pbt-regressions.json` zu committen —
es ist eine kleine JSON-Datei, die jeden historischen PBT-Fehlschlag dauerhaft
in der Suite verankert.

## Schritt 10 — einen Benchmark schreiben {#step-10-write-a-benchmark}

Um die Kosten von `reverse` zu messen, führen Sie die Funktion wiederholt auf derselben
Eingabe aus und vergleichen Sie die Ergebnisse über Änderungen hinweg.

```verum
// benches/reverse_bench.vr
mount tx.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Vor der Optimierung eine Baseline speichern:

```bash
verum bench --aot --save-baseline pre-opt
```

Nach der Änderung dagegen vergleichen:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Das Harness meldet nur dann eine Regression, wenn die Änderung 5 % übersteigt UND
sich die 95-%-Konfidenzintervalle des aktuellen Laufs und der Baseline nicht überschneiden —
beide Bedingungen müssen erfüllt sein, sodass einzelne verrauschte Läufe keinen Fehlalarm auslösen.

## Schritt 11 — einen konkreten Fehlschlag debuggen {#step-11-debugging-a-specific-failure}

Der bei jedem Fehlschlag ausgegebene Seed macht das Debuggen zum Einzeiler:

```bash
verum test --filter 'props.title_case_idempotent' \
  -Z test.property_seed=0xa1b2c3d4e5f6a7b8
```

Gehen Sie mit dem interaktiven Interpreter noch weiter — geben Sie Zwischenwerte
aus, grenzen Sie ein:

```verum
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}\n");          // einzelne Iteration → Ausgabe problemlos möglich
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}\n");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` lässt die Ausgaben bis zu Ihrem Terminal durch.

## Schritt 12 — Spickzettel für die tägliche Routine {#step-12-summary-of-muscle-memory}

| Aufgabe | Befehl |
|---------|--------|
| Schnelles lokales Feedback | `verum test --interp` |
| Nur ein einzelner Test | `verum test --interp --filter foo` |
| Replay eines einzelnen Property-Fehlschlags | `verum test --filter foo -Z test.property_seed=0x…` |
| Vor dem Merge | `verum test --aot` |
| Gefundene Tests auflisten | `verum test --list` |
| Nur ignorierte Tests ausführen | `verum test --ignored` |
| Alle einschließlich ignorierter | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Testabdeckung | `verum test --aot --coverage` |
| Benchmark-Baseline speichern | `verum bench --aot --save-baseline main` |
| Vergleich gegen Baseline | `verum bench --aot --baseline main` |

## Wie es weitergeht {#what-next}

- **[Tooling → Testing](/de/docs/tooling/testing)** — vollständige Referenz.
- **[Tooling → Property-Testing](/de/docs/tooling/property-testing)** — tiefgehende Betrachtung von Generator und Shrinker.
- **[Leitfäden → Best Practices für Tests](/de/docs/guides/testing-best-practices)** — Entwurfskonventionen, Anti-Patterns.
- **[Referenz → CLI-Befehle](/de/docs/reference/cli-commands#verum-test)** — jedes Flag.
- **[Referenz → Attribut-Registry](/de/docs/reference/attribute-registry#testing)** — jedes Attribut.
