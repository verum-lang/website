---
sidebar_position: 8
title: Testen
description: "Verum-Dokumentation: Testen."
locale: "de"
canonicalId: "tooling/testing"
canonicalSha256: "431e980aecb0ddd7"
slug: "/de/docs/tooling/testing"
---

# Testen in Verum {#testing-in-verum}

Verums Testoberfläche ist direkt in die Binärdatei `verum` eingebaut. Es muss kein separater Test-Runner installiert und keine Konfigurationsdatei eingerichtet werden, und es gibt kein Äquivalent zu `cargo test` vs. `nextest` vs. `proptest` vs. `insta` vs. `criterion` vs. `tap-junit` — jede Testart, die eine produktive Codebasis benötigt, ist über einen einzigen Befehl erreichbar.

:::tip{title="Alle Beispiele auf dieser Seite bestehen `verum check`"}
Jedes Codebeispiel verwendet echte Attribute, echte Standardbibliotheksfunktionen und echte CLI-Flags des aktuellen `verum`-Builds. Beispiele, die Stufe-2-Funktionen demonstrieren (`@before_each`, `@after_each`, `@snapshot`, Kontextsystem-Mocks über `provide [...]`), sind ausdrücklich gekennzeichnet — sie lassen sich heute per Copy-and-Paste *nicht* kompilieren.
:::

Diese Seite bildet den Einstiegspunkt zu dieser Oberfläche. Jeder Abschnitt verweist bei Bedarf auf ein tiefergehendes Dokument.

```bash
verum test                    # jeden @test, @property, @test_case ausführen
verum test --interp           # dasselbe, jedoch über den Stufe-0-Interpreter
verum test --list             # nicht ausführen, nur Gefundenes ausgeben
verum test --format junit     # JUnit-XML für die CI ausgeben
verum bench                   # jeden @bench mit Zeitbudget-Sampling ausführen
```

## Testsuche {#discovery}

`verum test` durchsucht `tests/*.vr` (rekursiv) und sammelt ein:

| Attribut | Was daraus wird |
|---|---|
| `@test fn f() { … }` | ein Testeintrag namens `modulename::f` |
| `@property fn f(args…) { … }` | ein **eigenschaftsbasierter** Eintrag — das Testgerüst füttert zufällige Eingaben und shrinkt bei Fehlschlag |
| `@test_case(args…)` auf einer Funktion | N Einträge, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | der Eintrag ist vorhanden, wird aber standardmäßig übersprungen |
| Gesamtdatei-Test (Datei enthält `fn main()` und kein `@test`, `@test_case` oder `@property`) | ein nach der Datei benannter Eintrag |

Enthält ein Test-Fixture unter `tests/` ein Paket mit einer eigenen `Verum.toml` oder `verum.toml`, überspringt die Suche das `target/`-Build-Verzeichnis dieses Pakets. Sie können `tests/target/` dennoch für gewöhnliche Testquellen verwenden, wenn `tests/` kein Paketmanifest besitzt.

Der Runner parst jede Datei und wertet `@cfg` aus, bevor Tests aufgelistet oder ausgeführt werden. Der Testmodus aktiviert `@cfg(test)`. Die Liste `[features].default` des Manifests liefert aktivierte Features. Ein deaktivierter Test hinterlässt keinen Eintrag, selbst wenn dieselbe Datei eine Hilfsfunktion `main` definiert. Sind alle Tests deaktiviert, melden die JSON-Suite und die Zusammenfassung null Tests.

Der Interpreter kompiliert jede Testdatei getrennt. Zwei Dateien unter `tests/` oder `core-tests/` können jeweils `main` und private Hilfsfunktionen mit denselben Namen definieren. Das Ausführen eines Skripts im Paketwurzelverzeichnis lädt diese Testverzeichnisse nicht als Anwendungsmodule. Ein Verzeichnis wie `src/tests/` gehört weiterhin zur Anwendung.

Verwenden Sie `src/lib.vr` für Deklarationen, die mit Tests geteilt werden. In einem Paket, das nur `src/main.vr` als Einstiegspunkt besitzt, läuft eine Testdatei mit eigenem `main` unabhängig vom Anwendungseinstieg. Eine Testdatei ohne `main` kann Deklarationen aus dem Anwendungseinstieg verwenden.

Syntaxfehler und fehlerhafte `@cfg`-Bedingungen stoppen die Suche. Die Meldung verweist auf Zeile und Spalte in der vom Runner geparsten Datei. Ein fehlender oder mehrdeutiger Rumpf verursacht beim Ausführen des Tests einen Kompilierungsfehler. Der Interpreter prüft die ausgewählte Deklaration in ihrer Quelldatei, auch wenn ein anderes Modul eine Funktion desselben Namens definiert.

Um die aktive Testliste einzusehen, führen Sie einen der beiden Befehle aus.

```bash
verum test --list
verum test --list --format json     # maschinenlesbar
```

## Ausführungsstufen {#execution-tiers}

Wie `verum run` kann der Test-Runner entweder den VBC-Interpreter oder die AOT-kompilierte native Binärdatei verwenden. Bei bestandenen Tests verhalten sie sich identisch; Unterschiede liegen in der Fehlerberichterstattung und der Performance:

|  | Interpreter (`--interp`) | AOT (`--aot`, Standard) |
|---|---|---|
| Wie ein Test läuft | geprüften Quelltext kompilieren → VBC → in-process ausführen | Datei kompilieren → native Binärdatei → Prozess starten |
| Startzeit | ~0 ms | LLVM-Pfad + Prozessstart (~200 ms beim ersten Mal) |
| Panic-Berichterstattung | Verum-Enum `Panic`, vollständige Interpreter-Diagnosen | Exit-Code + abgefangene stdout/stderr |
| `@property` | Unterstützt (die einzige Stufe, die PBT unterstützt — Argumentinjektion pro Iteration erfordert In-Process-Konstruktion von `Value`) | schaltet automatisch auf den Interpreter zurück |
| Abdeckung (`--coverage`) | n. v. | funktionsbezogene Eintrittszähler-Instrumentierung (Export noch nicht angebunden) |
| Typischer Einsatz | schnelle lokale Iteration, Reproduktion sporadischer Fehler | CI, Release-Validierung |

Sowohl `--interp` als auch `--aot` laufen direkt gegen das im `verum`-Binary
eingebettete vorkompilierte Standardbibliotheksarchiv (`runtime.vbca` und
`runtime.core_metadata`), sodass eigenständige SDK-Binaries Tests ohne
angrenzendes `core/`-Quellverzeichnis ausführen. Bei `[test].parallel = true`
ist `--test-threads` standardmäßig `2` unter `--aot` (zur Begrenzung des
parallelen LLVM-Speicherbedarfs) und entspricht unter `--interp` der
Host-CPU-Anzahl.

`verum test --interp` typprüft und kompiliert die ausgewählte Testdatei, das Cog-Wurzelmodul (`src/lib.vr` oder `src/main.vr`, sofern vorhanden) sowie die importierten Geschwistermodule unter `src`. Eine Wurzelfunktion kann einen Geschwistertyp in ihrer Signatur verwenden, eine Geschwisterfunktion aufrufen oder einen mit `@const` berechneten Wert zurückgeben. Eine Typunverträglichkeit verweist auf die fehlerhafte Zeile, selbst in einer Geschwisterfunktion, die der Test niemals aufruft. Ein fehlerhaftes Wurzelmodul stoppt den Test ebenfalls vor der Ausführung. Ignorierte Tests, die mit `--ignored` oder `--include-ignored` ausgewählt werden, durchlaufen dieselbe Prüfung.

Die CLI-Flags sind identisch zu `verum run`:

```bash
verum test --interp                  # Stufe 0
verum test --aot                     # Stufe 1 (Standard)
verum test --tier interpret          # Langform, identisch zu --interp
```

Sie können den Standardwert auch in `verum.toml` festlegen:

```toml
[codegen]
tier = "interpret"     # projektweit bevorzugte Stufe

[test]
parallel = true        # aktive Tests in einem Rayon-Pool ausführen
timeout_secs = 30      # Tests abbrechen, die diese Zeit überschreiten
deny_warnings = true   # mit -D warnings kompilieren
coverage = false
```

## Filterung {#filtering}

Alle bekannten Idiome aus `cargo test` / libtest:

```bash
verum test --filter my_module        # Teilstring-Abgleich auf den Namen
verum test --filter foo --exact      # vollständige Übereinstimmung verlangen
verum test --skip slow               # per Teilstring ausschließen (wiederholbar)
verum test --include-ignored         # auch mit @ignore markierte Einträge ausführen
verum test --ignored                 # NUR mit @ignore markierte Einträge ausführen
```

## Ausgabeformate — `verum test` {#output-formats}

Ein Flag schaltet die Darstellung um; der Runner sammelt Ergebnisse und gibt die gewählte Serialisierung aus. Formate stehen in zwei Gruppen bereit:

**Für Menschen** (Standard `pretty`, alternativ `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Maschinenlesbar** — unterdrückt den Vorspann und gibt ein einzelnes parsbares Dokument aus:

| `--format …` | Konsument |
|---|---|
| `json` | Zeilensepariertes JSON mit einem `suite`-Ereignis, einem benannten `test`-Ereignis pro Ergebnis und einem abschließenden `summary`-Ereignis. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 mit YAML-Fehlerblöcken — klassische CI-Meta-Runner, Perl-Toolchains, `prove` und die meisten Enterprise-Dashboards. |
| `sarif` | SARIF 2.1.0 — Uploads für GitHub Code Scanning, Azure-DevOps-Sicherheits-Dashboards, Pipelines zur Aggregation statischer Analyse. |

Ein ausgeführter Test meldet sein `outcome` und `duration_ms`. Eine Kompilierungsablehnung hat das `outcome` `compile-error`. Sein `error` enthält den Grund des Compilers, einschließlich Quelldiagnosecodes und Meldungen, sofern verfügbar. Bei kollidierenden aufrufbaren Deklarationen (etwa wenn eine Testdatei eine bereits in `src/main.vr` definierte Hilfsfunktion erneut deklariert) melden sowohl `--interp` als auch `--aot` beide physischen Quellpositionen `file:line:column` in der `pretty`- wie auch der `json`-Ausgabe, ohne interne Funktionskennungen preiszugeben. Abgefangene `stdout` und `stderr` erscheinen, sofern nicht leer. Ein isolierter AOT-Fehler enthält den `exit_code` oder das Unix-`signal` des Testprozesses, sofern bekannt. Ein Worker, der fehlschlägt, bevor er einen nativen Teststatus erzeugt, meldet seine eigene Beendigung.

Beispiel (gekürzt):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Assertions {#assertions}

Aus `core.base.panic` — automatisch importiert, ohne Zeremonie nutzbar:

```verum
// Kern-Assertions
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Für Tests in Referenzqualität hinzugefügt
assert_approx_eq(left, right, tolerance = 1e-9);  // Float-Vergleich
assert_between(value, lo, hi);                    // inklusiver Bereich
assert_is_sorted(&list);                          // aufsteigende Reihenfolge
assert_contains(&list, &needle);                  // Zugehörigkeit
assert_panics(|| { something_bad(); });           // Panic erwarten — SIEHE HINWEIS UNTEN
```

Jede Assertion löst bei Fehlschlag einen Panic mit einem stabilen Nachrichtenpräfix aus; der Runner liest das resultierende `InterpreterError.Panic` oder den Prozess-Exit-Code 1 aus und stuft den Test als fehlgeschlagen ein.

:::caution{title="`assert_panics` funktioniert derzeit nicht"}
Der Panic, den es abfangen soll, schlägt glatt hindurch, sodass ein Rumpf, der einen Panic auslöst, den Test fehlschlagen lässt und ein Rumpf ohne Panic die Assertion verletzt — es gibt keinen Rumpf, für den sie besteht. Formulieren Sie das Panic-Verhalten stattdessen über `catch_unwind`:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Beachten Sie, dass der Closure-Rumpf ein AUSDRUCK ist. Ein Block, der mit einer Anweisung endet — `|| { something_bad(); }` — bindet den Rückgabetyp des Generics nicht und wird mit `expected '_', found 'Unit'` abgelehnt; beenden Sie einen solchen Block mit einem expliziten `()`. Und ein Laufzeit-Trap ist kein Panic: Eine Division durch null bricht ab, statt aufzurollen, sodass `catch_unwind` sie nicht sieht.
:::

## Eigenschaftsbasiertes Testen {#property-based-testing}

Property-Tests nehmen typisierte Parameter entgegen. Das Testgerüst synthetisiert Generatoren aus den Parametertypen (einschließlich **Verfeinerungstypen** — `Int{ it > 0 && it < 1024 }` wird also ohne Zusatzaufwand innerhalb der Schranken erzeugt), führt die Funktion standardmäßig 100-mal aus und shrinkt jeden Fehlschlag auf ein minimales Gegenbeispiel.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

Eine ausführliche Darstellung finden Sie auf einer eigenen Seite: **[Werkzeuge → Eigenschaftsbasiertes Testen](/de/docs/tooling/property-testing)**.

## Parametrisierte Tests {#parametrised-tests}

Jedes `@test_case` liefert eine Zeile von Argumenten. Sie können `@test` weglassen. Der Runner gibt für jede Zeile ein eigenes Ergebnis aus, sodass eine fehlgeschlagene Assertion die genauen Eingaben identifiziert. Dieses Beispiel definiert vier Zeilen.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Wird die Datei als `tests/prop_cases.vr` gespeichert, enthält `verum test --list` die Einträge `prop_cases::add_table[0]` bis `prop_cases::add_table[3]`.

Geben Sie ein Literal pro Positionsparameter an. Verwenden Sie für `@property`-Tests eine eigene Funktion.

- Ganzzahlliterale müssen sowohl zum Parametertyp als auch zu jedem expliziten Suffix passen. `Int` ist vorzeichenbehaftet und 64 Bit breit. Ein `UInt64`-Parameter kann `9223372036854775808u64` annehmen. Ein `Byte`-Parameter akzeptiert Werte von 0 bis 255.
- Gleitkommaliterale müssen endlich sein. Ein `Float32`-Parameter oder ein `f32`-Suffix verlangt zudem ein endliches Ergebnis bei einfacher Genauigkeit.
- Verwenden Sie `true` oder `false` für `Bool`. Ein `Text`-Parameter erhält den Zeichenketteninhalt ohne die umgebenden Anführungszeichen. Benötigt eine Hilfsfunktion `&Text`, nehmen Sie `input: Text` entgegen und übergeben `&input` innerhalb des Tests an die Hilfsfunktion.

Die Testsuche lehnt fehlende Argumente, Literale außerhalb des Wertebereichs und Ausdrücke wie `1 + 2` ab. Eine ignorierte Zeile kann bei einem normalen Lauf außen vor bleiben. Der Runner validiert ihre Argumente, wenn Sie Tests auflisten, die Zeile exakt beim Namen anfordern oder sie mit `--ignored` bzw. `--include-ignored` auswählen. Syntaxfehler stoppen die Suche weiterhin.

Beide Ausführungsstufen typprüfen den Aufruf für jede ausgewählte Zeile. Um nur die dritte Zeile oben auszuführen, verwenden Sie `verum test --exact --filter 'prop_cases::add_table[2]'`. Die Filterung begrenzt, welche Aufrufe der Runner generiert. Typfehler in den aktiven Funktionsrümpfen der Testdatei können die Kompilierung dennoch verhindern.

## Testabdeckung {#coverage}

```bash
verum test --coverage
```

Instrumentiert jede Test-Binärdatei mit einem Zähler pro Funktionseintritt und meldet, wie viele Funktionen instrumentiert wurden.

:::caution{title="Der Export ist noch nicht implementiert"}
`--coverage` verändert den erzeugten Code tatsächlich — die Binärdatei enthält ein Zähler-Array, das bei jedem Funktionseintritt inkrementiert wird —, aber nichts schreibt es heraus. Beide Hälften lassen sich jeweils mit einem `grep` prüfen. Die Instrumentierung ist real:

```
grep -rn __verum_coverage_counters crates/ --include='*.rs'
# vier Treffer, und die Zeilennummern werden hier bewusst nicht festgehalten:
#   verum_codegen/src/llvm/vbc_lowering.rs   zweimal — das Array wird erzeugt
#                                            und inkrementiert
#   verum_codegen/tests/llvm_codegen_tests.rs  ein Test pinnt es in der IR
#   verum_cli/src/commands/test.rs             nennt es in einem Kommentar
```

(Dieser Block nannte früher Zeilennummern. Bei der Prüfung war die Inkrementierungsstelle um siebenunddreißig Zeilen verschoben und ein vierter Treffer aufgetaucht — das übliche Schicksal von Zeilennummern in Fließtext und der Grund, warum das `grep` der Beleg ist.)

Der Export existiert nicht:

```
grep -rn 'profraw\|profdata\|instrprof' crates/ --include='*.rs'
# zwei Treffer, beide in EINEM Kommentar in verum_cli, der besagt, dass diese
# nicht existieren — es gibt keine Maschinerie, nur den Hinweis auf ihr Fehlen
```

Diese zweite Ausgabe lohnt genaues Lesen: Die Wörter tauchen *deshalb* auf, weil ein Kommentar feststellt, dass sie fehlen. Ein Fingerabdruck des FEHLENS ist ein Beweis; ein Fingerabdruck des VORHANDENSEINS ist keiner. Die Zähler leben im laufenden Prozess und verschwinden mit ihm, sodass `llvm-cov` nichts zum Einlesen vorfindet.

Diese Seite beschrieb früher LLVM-quellbasierte Abdeckung und eine `default.profdata`, die „mit jedem LLVM-Werkzeug zusammenarbeitet“. Das hat der Compiler niemals ausgegeben — die Instrumentierung ist ein eigenes Zähler-Array, nicht `-instrument-coverage`.
:::

## Benchmarking {#benchmarking}

`verum bench` arbeitet analog zu `verum test`: Es sucht nach `@bench`-Funktionen unter `src/`, `tests/`, `benches/`, kompiliert jede davon und misst sie nach der budgetgesteuerten Sampling-Konvention von Criterion.

```bash
verum bench                                            # Standardwerte
verum bench --interp                                   # Stufe 0
verum bench --filter hot_path                          # Filter
verum bench --warm-up-time 0.5 --measurement-time 3.0  # Budgets anpassen
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # Regressionsvergleich
verum bench --format json | tee target/bench/latest.json
```

Jeder Benchmark meldet:

- **Median** (Hauptkennzahl), **Mittelwert** (mean), **Standardabweichung** (stddev), **Minimum** (min), **MAD** (mittlere absolute Abweichung).
- **95-%-Bootstrap-KI** für den Median (1 000 Resamples) — ausgegeben als `±X%`, damit Sie erkennen können, ob eine Regression real oder Rauschen ist.
- **Tukey-Ausreißerzäune** (1,5 × IQR und 3 × IQR) — ausgegeben als Anzahl (`N/M`-Verhältnis von Ausreißern zu Stichproben); werden nicht stillschweigend verworfen.

Baselines sind JSON-Dateien unter `target/bench/` und enthalten den vollständigen Stichprobenvektor, sodass Sie beliebige Offline-Analysen durchführen können.

Die Regressionserkennung nutzt sowohl eine Rauschschwelle ALS AUCH die Überlappung der 95-%-Konfidenzintervalle — eine Differenz der Hauptkennzahl unterhalb der Schwelle ODER überlappende KIs werden als *noise* gemeldet; nur nicht überlappende Änderungen oberhalb der Schwelle werden als *slower* oder *faster* markiert.

## Regressionsdatenbank (PBT) {#regression-database-pbt}

Wenn ein `@property` fehlschlägt, wird der Seed, der den Fehlschlag ausgelöst hat, in `target/test/pbt-regressions.json` gespeichert. Jeder nachfolgende Lauf **wiederholt diese Seeds zuerst**, bevor frische Seeds gezogen werden. Daraus ergeben sich zwei nützliche Eigenschaften:

1. **Sporadische Fehler werden deterministisch.** Ein Ein-zu-einer-Million-Fehler, der einen bestimmten Seed getroffen hat, ist nun fester Bestandteil der Testsuite, bis Sie ihn beheben.
2. **Automatische Bereinigung bei Behebung.** Besteht ein erneut abgespielter Seed den Test, ist der erfasste Bug verschwunden — der Eintrag wird automatisch aus der Datenbank entfernt.

Jeder Fehlschlag gibt einen einzeiligen Replay-Befehl aus:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Kopieren Sie diesen in ein Terminal, und Sie reproduzieren exakt denselben Fehlschlag — ganz ohne Git-Archäologie.

## Projektkonfiguration (`verum.toml`) {#project-configuration-verum-toml}

Testbezogene Schlüssel:

```toml
[test]
parallel = true              # Rayon-Threadpool für aktive Tests
timeout_secs = 30            # 0 = kein Limit
deny_warnings = false        # -D warnings beim Build pro Test
coverage = false             # Abdeckung für dieses Projekt immer aktivieren

[codegen]
tier = "aot"                 # Standardstufe für run/test/bench
```

Siehe **[Referenz → `verum.toml`](/de/docs/reference/verum-toml)** für das vollständige Manifestschema.

## Was `verum test` heute abdeckt {#what-verum-test-covers-today}

Eine Zusammenfassung auf Fähigkeitsebene, was der Runner leistet, damit Sie Ihre Teststrategie auf einen Blick planen können:

| Fähigkeit | Was sie Ihnen bietet |
|---|---|
| `@test`, `@test_case`, `@property` | Drei Testformen — einzeln, parametrisiert, randomisiert — gesteuert über eine einzige CLI |
| Erweiterte Assertions | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains` sowie `catch_unwind` für erwartete Panics — jede mit strukturellen Diagnosen statt bloßem *„assertion failed“* |
| Property-Runner | Integriertes Shrinking im Hedgehog-Stil, verfeinerungsgetriebene Generatoren, seed-basiertes Replay, selbstbereinigende Regressionsdatenbank |
| CI-Integration | JUnit XML, TAP v13, SARIF 2.1.0, NDJSON-Ausgabeformate — allesamt stabile Schemata |
| Abdeckung | `verum test --coverage` instrumentiert AOT-Test-Binaries mit funktionsbezogenen Eintrittszählern (Profilexport für externe Werkzeuge ist noch nicht implementiert) |
| Benchmark-Harness | Zeitbudgets im Criterion-Stil, Bootstrap-95-%-KI, Tukey-Ausreißerklassifikation, Baseline speichern / laden / vergleichen |

Der Rest dieser Seite geht jede dieser Fähigkeiten im Detail durch.
