---
sidebar_position: 7
title: Bewährte Testpraktiken
description: "Verum-Dokumentation: Bewährte Testpraktiken."
locale: "de"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/de/docs/guides/testing-best-practices"
---

# Bewährte Testpraktiken {#testing-best-practices}

Ein umfassender Leitfaden zum Schreiben wartbarer, schneller und *vertrauenswürdiger*
Testsuiten in Verum. Jede Empfehlung hier entspricht dem Test-Runner — alle in den
Beispielen gezeigten Attribute, Assertions und CLI-Flags werden von `verum test`
und `verum bench` unterstützt.

:::tip{title="Auf dem verum-Test-Runner aufgebaut"}
Alle unten gezeigten Assertion-Aufrufe, Attribute und CLI-Flags entsprechen der
Runner-Implementierung in `test.rs`, `property.rs` und `bench.rs` sowie
`core/base/panic.vr`. Kontextbasierte Mocks verwenden reguläre `provide`-Bindungen
mit benutzerdefinierten Fake-Implementierungen.
:::

Für die benutzerseitige Oberfläche (Befehle, Ausgabeformate, Regressions-DB)
siehe **[Werkzeuge → Testen](/de/docs/tooling/testing)** und **[Werkzeuge →
Property-Testing](/de/docs/tooling/property-testing)**. Auf dieser Seite geht es
darum, *wie man sie gut einsetzt*.

## Schnellstart {#quick-start}

Halten Sie Unit-Prüfungen mit Verums eingebauten Funktionen `assert_eq` und
`assert_ne` deterministisch und tabellengetrieben:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## Kurzfassung (TL;DR) {#tl-dr}

1. Bevorzugen Sie standardmäßig `@property` gegenüber `@test`, wann immer die Funktion
   typisierte Eingaben entgegennimmt — verfeinerungsgesteuerte Generatoren sind kostenlose Abdeckung.
2. Eine Assertion pro Testpfad; lassen Sie das Test-pro-Test-Reporting des Harness
   melden, welcher Pfad fehlgeschlagen ist.
3. Markieren Sie langsame Tests mit `@ignore("…")`, statt sie
   auszukommentieren — mit `--include-ignored` bleiben sie ausführbar.
4. Nutzen Sie `@test_case` für tabellengetriebene Tests; widerstehen Sie einer `for`-Schleife
   innerhalb eines Tests — ein `[N]`-Suffix liefert präzise Fehleradressen.
5. Sichern Sie Gleitkommavergleiche mit `assert_approx_eq` ab. Immer.
6. Committen Sie `target/test/pbt-regressions.json` — das macht sporadische Fehler (Flakes)
   dauerhaft sichtbar und die CI bewahrt Sie vor jedem einzelnen erneut.
7. Die Standardstufe ist aus gutem Grund AOT; `--interp` für schnelle Inner-Loop-Iterationen,
   `--aot` für den Build, den auch der Benutzer ausführt.
8. Bevorzugen Sie `--format junit` in der CI; `pretty`/`terse` für Menschen. JSON ist dafür da,
   wenn Sie ein maßgeschneidertes Dashboard wollen.

## Benennung, Layout, Geltungsbereich {#naming-layout-scope}

### Wo Dateien liegen {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # Produktivcode
├── tests/
│   ├── arith.vr         # eine .vr-Datei pro zusammenhängendem Bereich
│   ├── parser.vr
│   └── fixtures/        # Golden Files, Snapshots, JSON-Fixtures
└── verum.toml
```

`verum test` durchläuft `tests/*.vr` rekursiv. Jede Datei wird unabhängig geparst und
kompiliert. Der Basisname der Datei wird in der Testausgabe zum Modul-Label:
`tests/arith.vr` → `arith::test_name`.

### Tests benennen {#naming-tests}

Wählen Sie Namen, die sich wie Aussagen *über das System* lesen, nicht wie Befehle
*an den Test-Runner*:

```verum
// gut — liest sich als Aussage
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// vermeiden — wiederholt nur das Offensichtliche
@test fn test_list() { … }
@test fn check_thing() { … }
```

Gruppieren Sie zusammengehörige Aussagen in einer Datei. Ein einzelner Testname, versteckt in einem Meer
unabhängiger Tests, ist später schwer wiederzufinden.

### Ein Anliegen pro Datei {#one-concern-per-file}

Wenn `tests/parser.vr` über ~20 Tests hinauswächst, die disjunkte Bereiche abdecken
(z. B. Lexer + Parser + AST-Diffing), teilen Sie die Datei auf. Der Runner kompiliert
dateigranular; kleinere Dateien iterieren bei Änderungen schneller.

## Assertions — die richtige wählen {#assertions-pick-the-right-one}

| Situation | Assertion |
|-----------|-----------|
| Boolesches Prädikat | `assert(cond, "msg")` |
| Gleichheit auf `Eq`-Typen | `assert_eq(left, right)` |
| Ungleichheit | `assert_ne(a, b)` |
| Gleitkommavergleich | `assert_approx_eq(a, b, tol)` |
| Bereichsprüfung | `assert_between(v, lo, hi)` |
| Liste aufsteigend sortiert | `assert_is_sorted(&xs)` |
| Zugehörigkeit | `assert_contains(&xs, &needle)` |
| Erwartete Panic | `catch_unwind(\|\| risky())` (aus `core.base.panic`) |
| Erfolg bei Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Fehlschlag bei Optional/Result | `assert_none`, `assert_err` |

Ein drittes String-Literal bei `assert_eq` oder `assert_ne` gibt dem Fehlschlag eine testspezifische Meldung mit.

### Gleitkommavergleich — der eine Fehler, den man nie schreiben sollte {#float-comparison-the-one-bug-to-never-write}

```verum
// Falsch. 0.1 + 0.2 != 0.3 nach IEEE 754. Dieser Test schlägt auf echten CPUs fehl.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Richtig.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

Die Standardtoleranz beträgt `1e-9`; verengen oder lockern Sie sie pro Test je nach
erwartetem Fehler der Operation.

### Eigene Meldungen — sagen Sie, was falsch ist, nicht was fehlgeschlagen ist {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// Rauschen — das Assertion-Makro sagt mir bereits, dass X != Y ist
assert_eq(a, b, "values not equal");

// Signal — ich weiß jetzt, warum es passiert sein könnte
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` vs. `@property` — ein Entscheidungsbaum {#test-vs-property-a-decision-tree}

```
Nimmt die Funktion typisierte Parameter entgegen, die auf PBT-Generatoren abbilden
(Bool, Int, verfeinertes Int, Float, Text, Maybe, Result, List, Ordering, Tupel)?
├── Ja
│   ├── Lautet die Eigenschaft „für ALLE Eingaben in Domäne X gilt P“?  →  @property
│   ├── Nur wenige spezifische Fälle?                                 →  @test_case (parametrisieren)
│   └── Ein einzelner handverlesener Fall?                              →  @test
└── Nein (zustandsverändernd, I/O-gebunden, async, benutzerdefinierter Typ von PBT nicht unterstützt)
    └── @test
```

**Beispiele:**

```verum
// Aussage über alle Ganzzahlen — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// handverlesene Grenzfälle — @test_case nimmt skalare Literale (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 bricht auf Int.MIN um
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// zustandsverändernd, keine Parameter — einfaches @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Property-Tests — Design für das Shrinking {#property-tests-designing-for-shrinking}

Der Harness verkleinert (shrinkt) jedes Gegenbeispiel auf ein Minimum. Um nützliche
Verkleinerungen zu erhalten, schreiben Sie Eigenschaften so, dass **kleinere fehlschlagende Eingaben weiterhin
gültig sind**:

```verum
// Gut — jedes Int ist eine gültige Eingabe, shrinkt ungehindert.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Schlecht — die Eigenschaft greift nur für nicht-leere Listen; der Shrinker kann
// xs wegen des frühen Returns nicht auf [] verkleinern, sodass Fehlschläge bei
// irgendeiner zufälligen Länge landen statt bei der minimal fehlschlagenden.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Gut — konstruieren Sie eine nicht-leere Liste aus einem separaten Kopfelement
// und einem Rest, damit jede erzeugte Eingabe gültig ist und `tail` frei auf [] shrinkt.
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

Im Zweifel führen Sie `verum test --filter your_prop` zweimal aus und schauen sich
die Seeds in der Regressions-DB an. Wenn wiederholte Fehlschläge auf denselben
Minimalwert zusammenschrumpfen, ist Ihre Eigenschaft wohlgeformt.

### `runs` und `seed` wählen {#picking-runs-and-seed}

```verum
// Standard — führt `[test].proptest_cases` aus (standardmäßig 256).
@property fn fast(x: Int) { … }
```

Konfigurieren Sie die Fallanzahl und den deterministischen Wiedergabe-Seed in
`verum.toml` (`[test].proptest_cases` und `[test].property_seed = "0x..."`)
oder über CLI-Überschreibungen (`-Z test.proptest_cases=10000`,
`-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Benannte Pro-Test-Argumente wie `@property(runs = ...)` oder
`@property(seed = ...)` werden vom Attributargument-Handler derzeit nicht
geparst und zur Laufzeit ignoriert.)

## `@test_case` — tabellengetriebene Tests richtig gemacht {#testcase-table-driven-tests-done-right}

Jeder `@test_case`-Aufruf erzeugt einen `name[N]`-Test. Der Runner
meldet jeden unabhängig — Fehlschläge zeigen auf die exakte Zeile.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // Unicode — Zeichen zählen, nicht Bytes
@test_case("a\u{0301}", 2)      // zusammengesetzt: a + kombinierender Akzent
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Ausgabe:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← Zeile mit zusammengesetztem Zeichen
```

**Anti-Muster: eine `for`-Schleife innerhalb eines einzigen Tests:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Der erste Fehlschlag bricht die Schleife ab; Sie erfahren nichts über die nachfolgenden
Zeilen, bis Sie die erste behoben haben. Mit `@test_case` läuft jede Zeile
unabhängig und Sie sehen die gesamte Fehlerfläche auf einen Schlag.

## Tests ignorieren — eine Spur hinterlassen {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Alle Tests einschließlich ignorierter ausführen:
```bash
verum test --include-ignored
```

*Nur* ignorierte Tests ausführen (z. B. beim Sichten der instabilen Tests):
```bash
verum test --ignored
```

Das `reason`-Argument ist optionale Prosa; geben Sie stets einen Grund an, damit
übersprungene Tests selbstdokumentierend bleiben.

## Filtern, exakter Abgleich und die `--skip`-Ausweichoption {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# Teilstring-Abgleich — schnell und ungenau
verum test --filter parser

# exakter Abgleich — wenn der Filter zu ungenau trifft
verum test --filter "parser::handles_empty_input" --exact

# Negativfilter — etwas ausschließen, das zu großzügig per Teilstring
# getroffen wird. Wiederholbar.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Filterlogik:
1. `--filter` behält jeden Namen, der die Zeichenkette enthält (oder mit `--exact` exakt übereinstimmt).
2. `--skip <PAT>` entfernt jeden verbleibenden Namen, der `PAT` enthält.
3. `--ignored` / `--include-ignored` verfeinern die aktive Menge weiter.

## Stufenwahl — wann welche verwenden {#tier-choice-when-to-use-which}

`verum test --interp` (Stufe 0):

| Verwenden für | Nicht verwenden für |
|------------|------------------|
| Inner-Loop-Iteration während der Entwicklung | Integrationstests, die Subprozesse starten |
| Reproduzieren eines `@property`-Fehlschlags mit vollständigen Diagnosen | Coverage-Instrumentierung (`--coverage` richtet sich an AOT-Builds) |
| Tests, die intensiv FFI-Primitiven aufrufen | Abschließende Prüfung vor dem Merge |

`verum test --aot` (Stufe 1, Standard):

| Verwenden für | Nicht verwenden für |
|------------|------------------|
| CI-Gates und eigenständige SDK-Validierung | Schnelles lokales Feedback (LLVM-Aufwärmzeit ist real) |
| Native Validierung auf Release-Niveau | Ein-Test-Reproduktionen während des Debuggens |
| Realistische Performance-Assertions | Interaktive Inner-Loop-Änderungen |

Wenn AOT und Interpreter nicht übereinstimmen, *ist* die Abweichung der Fehler. Melden Sie
einen Bug.

## Test-Parallelität {#test-parallelism}

In `verum.toml`:

```toml
[test]
parallel     = true        # Standard: true (für serielle Ausführung auf false setzen)
timeout_secs = 60          # Standard: 60; 0 = kein Timeout pro Test
```

CLI-Überschreibung für die Thread-Anzahl bei `parallel = true` (standardmäßig
nutzt `--aot` 2 Worker, um den parallelen LLVM-Speicherbedarf zu begrenzen,
während `--interp` die Host-CPU-Anzahl verwendet):

```bash
verum test --test-threads 4    # auf 4 Worker begrenzen
verum test --test-threads 1    # trotz [test].parallel serialisieren
```

Parallele Ausführung ist standardmäßig aktiviert (`parallel = true`), daher
sollten Tests keinen veränderlichen globalen Zustand teilen. Hängt eine Suite
von gemeinsamem externem Zustand ab, setzen Sie `parallel = false` in
`verum.toml` (oder übergeben Sie `--test-threads 1`) und dokumentieren Sie
warum, damit Nebenläufigkeit bei der Fehleranalyse sofort ausgeschlossen
werden kann.

### Asynchrone Tests {#async-tests}

Beachten Sie, dass der von `verum test` generierte Harness-Wrapper jede
`@test`-Funktion synchron aufruft (`public fn {runner}() -> Int { {name}(); 0 }`).
Treiben Sie asynchrone Logik daher explizit über einen synchronen Test-Wrapper
oder einen lokalen Laufzeit-Executor an, statt zu erwarten, dass `@test` eine
bloße `async fn` automatisch pollt, und prüfen Sie `Result`-Werte explizit mit
Assertions (ein `@test`, das `()` zurückgibt, kann Fehler nicht mit `?`
propagieren):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Brauchen Sie eine gefälschte Uhr oder einen reinen Test-Kontext? Siehe **[Kochbuch → Resilienzmuster](/de/docs/cookbook/resilience)**
für Testmuster mit simulierter Uhr (Fake Clock).

## CI-Integration {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Tests ausführen
  run: verum test --aot --format junit > results.xml
- name: Ergebnisse veröffentlichen
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Für Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### Klassische / TAP-fähige CI (Jenkins, BuildKite usw.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Eigene Dashboards (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Das JSON-Schema ist stabil und folgt `verum-pbt-regressions/v1` für
die Regressions-DB sowie einem analogen Schema für Benchmark-Ergebnisse. Vergleichen Sie
Läufe in der CI, um Regressionen abzufangen, bevor sie gemerged werden.

## Coverage {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` instrumentiert AOT-Test-Binaries mit einem Array aus
funktionsbezogenen Eintrittszählern und meldet, wie viele Funktionen
instrumentiert wurden. Der Export dieser Zähler in externe Profilformate (wie
`.profraw` / `llvm-cov`) ist noch nicht implementiert; den genauen Umfang finden
Sie unter **[Tooling → Testen (Abdeckung)](/de/docs/tooling/testing#coverage)**.

### Was verfolgt werden sollte {#what-to-track}

Bei der Bewertung der Testgründlichkeit priorisieren Sie **Branch-Coverage** vor
reiner Line-Coverage: Ein `match`-Zweig mit einer einzigen Anweisung kann durch
eine Eingabe abgedeckt sein und dennoch einen ungetesteten Zweig verbergen.
Kombinieren Sie für verifikationsbewusste Projekte Zweigtests mit
Verfeinerungsverträgen und `@property`-Generatoren.

## Benchmarking — wann, was, wie {#benchmarking-when-what-how}

### Wann man einen `@bench` schreiben sollte {#when-to-write-a-bench}

- Die Funktion ist heiß — sie erscheint in einem `--profile`-Flamegraph oder macht einen
  messbaren Prozentsatz eines relevanten Benchmarks aus.
- Die Funktion hat eine bekanntermaßen schlechte Alternative, deren Unterlegenheit Sie belegen
  wollen (z. B. „String-Konkatenation ist 5× langsamer als ein Builder“).
- Sie sichern einen bestimmten heißen Pfad mit einer
  CI-Baseline-Prüfung gegen Regressionen ab.

### Wann man KEINEN `@bench` schreiben sollte {#when-not-to-write-a-bench}

- Die Funktion ist kein Hotspot. Benchmark-Aufwand = Rauschen.
- Die Varianz ist so hoch, dass das ausgewiesene ±CI95 breiter ist als
  die Regression, die Sie erkennen wollen. Senken Sie zuerst die Varianz.
- Die Funktion führt I/O oder Syscalls aus — diese überdecken alles, was wir
  im Funktionsrumpf messen. Nutzen Sie Mikro-Benchmarks für reine Berechnung.

### Konventionen {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // Overhead pro Iteration amortisieren

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Wählen Sie `ITERS` so, dass ein einzelner `@bench`-Aufruf ~1–10 ms dauert. Zu
kurz, und Timer-Rauschen dominiert; zu lang, und Sie können den
Edit-Bench-Zyklus nicht zügig iterieren.

Für Benchmarks im Interpreter-Modus (`--interp`) deaktiviert der Harness das
Limit von 100 Mio. VBC-Instruktionen — siehe **[Werkzeuge → Property-Testing](/de/docs/tooling/property-testing#gotchas)**.

### Baselines {#baselines}

```bash
# Eine Baseline committen, gegen die alle vergleichen können
verum bench --aot --save-baseline main

# Nach Ihrer Änderung mit der gespeicherten Baseline vergleichen (menschenlesbarer Diff;
# beachten Sie, dass `--format json` die Baseline-Vergleichsausgabe unterdrückt und
# `BenchResult` kein Feld `regressed` enthält)
verum bench --aot --baseline main --noise-threshold 5.0
```

Signifikanztest: Eine Regression wird nur gemeldet, wenn (a) der Median
sich stärker als der Rausch-Schwellenwert verschoben hat UND (b) die 95-%-Konfidenzintervalle von aktuellem Lauf
und Baseline sich nicht überlappen. Beide Bedingungen müssen erfüllt sein.

## Workflow der Regressions-DB {#regression-db-workflow}

Committen Sie `target/test/pbt-regressions.json` (es ist kleines, stabiles JSON).
Ein CI-Lauf auf einem frischen Klon führt jeden historischen fehlschlagenden Seed
**zuerst** erneut aus, bevor neue gezogen werden — Ihre Testsuite *kennt*
vergangene Bugs.

Wenn ein Seed aus der Regressions-DB besteht (weil der Bug behoben wurde), wird der
Eintrag automatisch bereinigt. Bugfix = eine Zeile weniger in der DB, ohne manuelle Pflege.

Falls die DB nach einem Refactoring unhandlich geworden ist:
```bash
rm target/test/pbt-regressions.json   # verwerfen; beim nächsten Fehlschlag neu erzeugen
```

## Mocks und Fakes {#mocks-and-fakes}

Verums Kontextsystem übernimmt Dependency Injection direkt. Definieren Sie eine
Fake-Implementierung eines Kontexts und binden Sie diese für die Dauer eines
Tests mit `provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// Produktion
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// Test
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Ein bereichsgebundener `provide Database = fake { ... }`-Block bindet den
Fake-Kontext für seinen Rumpf und stellt beim Verlassen den äußeren Provider
wieder her. Nutzen Sie dieses Muster für deterministische Tests mit
`using [Logger]`, `using [Clock]`, `using [Random]` und ähnlichen Kontexten.

## Häufige Anti-Muster {#common-anti-patterns}

### Test = Produktivcode mit eingestreuten `assert`-Aufrufen {#test-production-code-with-assert-sprinkled-in}

```verum
// SCHLECHT — Kopplung: Diese parallele Neuimplementierung des Produktivcodes fängt
// genau die Fehlerklasse nicht ab, die der Produktivcode selbst hat.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Ein Test muss *unabhängig* vom Produktivcode sein. Testen Sie gegen ein
**Modell** — eine langsame, aber offensichtliche Referenz, ein von Hand berechnetes erwartetes Ergebnis
oder eine mathematische Invariante. Wenn Sie sich dabei ertappen, Produktivlogik
im Test zu implementieren, testen Sie nicht.

### `sleep` in Tests {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Ein `sleep` ist eine versteckte Race Condition, gekoppelt an die aktuelle Auslastung
Ihrer Maschine. Bringen Sie das System in einen definierten Zustand (ein Synchronisationsprimitiv,
eine Poll-Schleife mit Timeout, eine simulierte Uhr) und prüfen Sie dann den
Zustand.

### Einen instabilen Test durch Löschen deaktivieren {#disabling-a-flaky-test-by-deletion}

Der Test ist der Kanarienvogel. Töten Sie ihn nicht. `@ignore("requires external
platform fixture")` hält den Fehlschlag in `--list` und in
`--include-ignored`-Läufen sichtbar, ohne die CI zu brechen. Und dann *beheben Sie den Bug.*

### Logik in einem Test-Helfer verstecken {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 Zeilen Setup */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Helfer sind in Ordnung; Helfer, die Verzweigungslogik vor dem Testrumpf
verbergen, sind es nicht. Wenn `make_request` einen eigenen Entscheidungsbaum hat, testen die
Tests oben den Helfer, nicht Ihr System.

## Performance-Tipps für die Testsuite selbst {#performance-tips-for-the-test-suite-itself}

- **Jede Testdatei einmal kompilieren.** Der Runner macht das automatisch;
  binden Sie per `mount` keine riesigen transitiven Modulbäume ein, nur um einen Helfer aufzurufen.
- **`--release`-spezifische Assertions** gehören in `@cfg(debug_assertions)`,
  nicht in Tests. Halten Sie Tests im Dev-Modus schnell.
- **Große Fixture-Daten** gehören nach `tests/fixtures/`, geladen mit
  `fs.read_to_string`. Kleben Sie kein 10K-zeiliges JSON-Literal in eine
  Testdatei — der Parser bezahlt dafür bei jeder Neukompilierung.
- **Verwandte Tests gruppieren**, sodass die Datei nur wenige Importe hat.
  20 Tests, die ein gemeinsam gemountetes Modul teilen, kompilieren schneller als 20 Dateien,
  von denen jede ihre eigene Kopie einbindet.
- **Dimensionieren Sie `[test].proptest_cases` passend.** Der Standardwert von
  256 Fällen ist für Entwicklungs-Loops schnell; für nächtliche CI-Läufe
  können Sie ihn über `-Z test.proptest_cases=10000` hochdrehen.

## Siehe auch {#see-also}

- **[Werkzeuge → Testen](/de/docs/tooling/testing)** — Flag-Referenz.
- **[Werkzeuge → Property-Testing](/de/docs/tooling/property-testing)** — tiefgehender Leitfaden zu PBT.
- **[Referenz → CLI-Befehle](/de/docs/reference/cli-commands#verum-test)** — jedes Flag.
- **[Referenz → Attribut-Registry](/de/docs/reference/attribute-registry#testing)** — jedes Attribut.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml)** — `[test]`-Schema.
- **[Migration von Rust → Testen](/de/docs/migrating/from-rust#testing)** — Spickzettel `cargo test` ↔ `verum test`.
