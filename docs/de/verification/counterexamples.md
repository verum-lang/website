---
sidebar_position: 8
title: Gegenbeispiele
description: "Verum-Dokumentation: Gegenbeispiele."
locale: "de"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/de/docs/verification/counterexamples"
---

# Gegenbeispiele {#counterexamples}

> Wenn der Solver eine Verpflichtung nicht beweisen kann, liefert er `sat` für
> das negierte Ziel — eine konkrete Belegung von Werten, die die Behauptung
> verletzt. Verum verwandelt diese rohen Modelle in **handlungsleitende
> Gegenbeispiele**, die auf reale Werte im Benutzercode zeigen.

Gegenbeispiele sind das Äquivalent des Beweissystems zu einem Testfehlschlag mit
aufgezeichneter Eingabe. Zu verstehen, was in einem Gegenbeispiel steckt, wie
es extrahiert und wie es minimiert wird, macht den Unterschied zwischen einer
schnellen Korrektur und einem Vormittag voller Rätseln über rohe
Solver-Modellausschriften.

---

## Schnellstart {#quick-start}

Verifizieren Sie eine totale, nicht-negative Differenzfunktion (`non_negative_diff`)
mit `@verify(formal)`, sodass kein Gegenbeispiel für `ensures result >= 0`
existiert:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Wann ein Gegenbeispiel ausgegeben wird {#1-when-a-counterexample-is-emitted}

| Strategie | Gibt bei Fehlschlag ein Solver-Gegenbeispiel aus? |
|---|---|
| `runtime` | Nein — Laufzeit-Assertions brechen während der Ausführung direkt mit dem verletzenden Wert ab. |
| `static` | Kein SMT-Modell — syntaktische/Datenfluss-Diagnosen werden ohne Aufruf des Solvers gemeldet. |
| `fast` / `complexity_typed` / `formal` | Ja — liefert der Solver für das negierte Ziel `sat`, meldet `verum verify` das extrahierte Gegenbeispiel. |
| `proof` | Kein SMT-Modell, sofern keine Taktik an SMT delegiert; Taktikfehlschläge melden die fehlgeschlagene Taktik und das Restziel. |
| `thorough` / `reliable` / `certified` | Ja — meldet bei `sat` das extrahierte Gegenbeispiel (und kennzeichnet eventuelle Widersprüche bei der Kreuzvalidierung). |
| `coherent_static` / `coherent_runtime` / `coherent` | Ja bei SMT-entlasteten α-Verpflichtungen; ε-Monitor- / Kohärenzfehlschläge melden ihre eigene Kohärenzdiagnose. |
| `synthesize` | Kein Gegenbeispielmodell; die Synthese meldet, wenn kein Kandidatenrumpf die Spezifikation erfüllt. |

Verpflichtungen, die `unknown` liefern (Solver hat das Zeitlimit oder sein
Ressourcenlimit erreicht), erzeugen KEINE Gegenbeispiele — der Solver konnte
nicht entscheiden, daher wurde keine verletzende Instanz konstruiert. Ein
`unknown`-Ergebnis wird getrennt mit einer Diagnose gemeldet, die es von `sat`
unterscheidet.

---

## 2. Aufbau eines Gegenbeispiels {#2-anatomy-of-a-counterexample}

Stößt `verum verify` auf eine falsifizierbare Vertrags- oder
Sicherheitsverpflichtung, rendert es das extrahierte Modell über
`CounterExample::format_with_suggestions`:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

Jedes gerenderte Gegenbeispiel besteht aus bis zu drei Blöcken:

1. **Variablenbelegungen** (`Counterexample:`) — sortierte Paare `name = value`,
   die aus dem Solver-Modell extrahiert wurden (entfällt, wenn die verletzte
   Verpflichtung nur Konstanten enthält).
2. **Verletzte Nebenbedingung** (`Violates:`) — der Verpflichtungstext, den das
   Modell falsifiziert.
3. **Vorschläge** (`Suggestions:`) — optionale Korrekturvorschläge in klarer
   Sprache, abgeleitet aus der verletzten Nebenbedingung und den Belegungen.

---

## 3. CLI- und JSON-Berichterstattung {#3-cli-and-json-reporting}

`verum verify` gibt Gegenbeispiele bei einem Fehlschlag direkt im
Terminalbericht aus (mit Exit-Code `105`). Um dieselben Ergebnisse als
maschinenlesbares JSON für CI-Dashboards oder Editor-Integrationen zu erfassen,
übergeben Sie beim Verifizieren einer Datei `--export <PATH>`:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

Jeder fehlgeschlagene Eintrag in `results[]` trägt das gerenderte Modell in
seinem Textfeld `counterexample`:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Ein Eintrag mit `inconclusive` oder `timeout` enthält kein Gegenbeispiel, da
der Solver kein falsifizierendes Modell erzeugt hat. Siehe
[CLI-Arbeitsablauf](./cli-workflow.md) für das vollständige `--export`-Berichtsschema.

Auf der Rust-Bibliotheksebene (`verum_smt::counterexample`) können Aufrufer die
strukturierten Felder direkt auf `CounterExample` inspizieren
(`assignments: Map<Text, CounterExampleValue>`, `description: Text`,
`violated_constraint: Text`) und Laufzeitsicherheits-Verletzungen über
`FailureCategory::meta()` klassifizieren.

---

## 4. Extraktions-Pipeline {#4-extraction-pipeline}

Ein Gegenbeispiel wird in fünf Stufen innerhalb von
`verum_smt::counterexample` aufgebaut.

### 4.1 Modellextraktion und Benennung {#4-1-model-extraction-and-naming}

Wenn die SMT-Schicht `sat` zurückgibt, nimmt `CounterExampleExtractor::new` das
Modell des Solvers entgegen, und `extract(var_names, constraint)` durchläuft es
einmalig, behält diejenigen Konstanten, deren Deklarationsname zu einer der
angeforderten Variablen passt, und konvertiert jede Interpretation in ein
`CounterExampleValue` (`Int`, `Bool`, `Float`, `Text`, `Array`, `Record` oder
`Unknown`).

Extraktion und Benennung sind DERSELBE Durchlauf, nicht zwei getrennte:
`extract_value` findet eine Konstante ÜBER IHREN VERUM-NAMEN in den
Deklarationen des Modells, sodass es keine separate Rohstufe gibt, von der
zurückübersetzt werden müsste.

Implementierung: `verum_smt::counterexample::CounterExampleExtractor` —
`new(&model)` gefolgt von `extract(&var_names, constraint)`.

### 4.2 Formatierung der Beschreibung {#4-2-description-formatting}

`CounterExample::new` leitet seine `description` aus den Belegungen und der
verletzten Nebenbedingung ab: Eine leere Belegungszuordnung ergibt
`Constraint '<c>' is always false`, und andernfalls listet die Beschreibung
`name = value`-Paare in sortierter Reihenfolge neben der Nebenbedingung auf.

Dies ist ein Formatierungsschritt über dem Modell, keine abstrakte
Interpretation des Ziels.

Implementierung: `CounterExample::new` (dessen privates `generate_description`);
für den Benutzer aufbereitet durch `CounterExample::format_with_suggestions`.

### 4.3 Minimierung {#4-3-minimization}

Verum wendet die Minimierung in zwei Phasen an — eine rein syntaktische, eine
solver-gestützte:

**Phase 1: syntaktische Minimierung** (immer angewendet). Reiner Durchlauf
ohne Rückrufe (`CounterExample::minimize_syntactic`), der jede Belegung verwirft,
deren Variablenname nicht in der verletzten Nebenbedingungs-Zeichenkette
vorkommt. SMT-Solver melden häufig Hilfsprädikat-Konstanten, die der Benutzer
nie geschrieben hat; der syntaktische Durchlauf entfernt diese, sodass das
Gegenbeispiel nur die Variablen nennt, von denen die Verletzung tatsächlich
abhängt.

Wortgrenzen-Abgleich: `x` wird nur behalten, wenn die Nebenbedingung `x` als
ganzes Bezeichner-Token enthält — ein Teilstring-Treffer in `xyz` zählt NICHT.
Das hält den Pruner bei falsch-negativen Fällen konservativ (Falsch-Positive
sind billig — wir behalten eine ungenutzte Variable; Falsch-Negative sind Bugs —
wir würden eine relevante verbergen).

**Phase 2: Delta-Debugging-Minimierung**
(`CounterExampleMinimizer::minimize`, erreicht über
`CounterExampleAnalyzer::minimize`). Sie nimmt ein vom Aufrufer bereitgestelltes
`is_failing`-Prädikat entgegen und lässt Belegungen einzeln weg, wobei eine
Variable nur behalten wird, wenn ihr Entfernen dazu führt, dass die
Verpflichtung nicht mehr fehlschlägt. Im Prädikat findet das erneute Lösen
statt, sodass sowohl die Kosten als auch jedes Abfrage-Timeout beim Aufrufer
liegen und nicht bei `CounterExampleMinimizer` selbst.

Pipeline-Komposition: `extract → minimize_syntactic → minimize`. Der syntaktische
Durchlauf verkleinert den Eingabebereich für den Delta-Debugging-Durchlauf; ein
Aufrufer, der kein Prädikat bereitstellt, führt nur den syntaktischen Durchlauf
aus (ohne Kosten für erneutes Lösen).

Die Reduktionen arbeiten pro BELEGUNG (eine Variable weglassen und erneut
testen). Eine Werteverengung innerhalb einer Variablen — binäre Suche einer
Ganzzahl Richtung null, Verkleinern einer `List<T>` Element für Element — ist
nicht implementiert, ebenso wenig wie ein separates eingebautes Timeout für den
Minimierungsdurchlauf.

### 4.4 Vorschläge {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample, constraint)`
liest den NEBENBEDINGUNGSTEXT und die Belegungen und gibt Hinweise in klarer
Sprache aus. Die derzeit vorhandenen Regeln:

- ein numerischer Vergleich, dessen Zeuge ihn verletzt — „Add precondition:
  require `x > 0`“, unter Nennung der Variable und der aus der Nebenbedingung
  entnommenen Schranke;
- eine Nebenbedingung, die `/` enthält — Prüfung auf Division durch null;
- eine Nebenbedingung, die `length` oder `size` erwähnt — Überprüfung, ob
  Indizes innerhalb der Grenzen liegen;
- andernfalls ein einziger Rückfallhinweis: „Add stronger preconditions to rule
  out this case“.

Die Ausgabe wird von `CounterExample::format_with_suggestions` aufbereitet.

Die Regelbasis ist eine feste `if`-Kette über der
Nebenbedingungs-Zeichenkette, keine Plugin-Schnittstelle und nicht
AST-gesteuert; es gibt kein erweiterbares Regelmodul.

### 4.5 Klassifikation nach Fehlerkategorien {#4-5-failure-category-classification}

Jedes Gegenbeispiel trägt ein strukturiertes `FailureCategory`-Tag, das den
Fehlermodus der Laufzeitsicherheit klassifiziert. Die Kategorie steuert das
IDE-Quick-Fix-Dispatch, Telemetrie-Zähler und Dokumentationslinks — Konsumenten
verzweigen über die Kategorie, statt die menschenlesbare
Widerspruchs-Zeichenkette zu parsen.

Die Taxonomie ist **geschlossen** (sechs Tags; Ergänzungen sind
Sprachversions-Ereignisse) und partitioniert sich über Klassifikator-Flags in
drei orthogonale Achsen. Die vollständige Tabelle:

| Kategorie             | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Zwei übergreifende Invarianten werden durch den Drift-Test
`meta_pin_failure_category_round_trip_and_partitions` in
`verum_smt::counterexample` festgeschrieben und treten als Testfehler zutage,
falls sie jemals auseinanderdriften:

* **Arithmetik ⊕ Speicher** — eine Kategorie ist arithmetisch, speicherbezogen
  oder keines von beiden (der Auffangfall), niemals beides. Festgeschrieben,
  damit eine künftige Hybrid-Kategorie (z. B. „Zeigerarithmetik-Überlauf“) eine
  explizite Neuklassifikation erzwingt.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — exakte Gleichheit. Jede benannte
  Kategorie besitzt eine strukturierte Schutzbedingung, die die IDE anbieten
  kann (`x != 0` für `DivisionByZero`, Bereichsprüfung für `IndexOutOfBounds`
  usw.); nur der Auffangfall `Other` besitzt keine. Das Hinzufügen einer neuen
  benannten Kategorie ohne Quick-Fix-Muster fällt hier auf.

Jede Variante trägt ein `display_name`-Feld (z. B. `"Division by Zero"`,
`"Index Out of Bounds"`), das sich das JSON-Wire-Format und der
Menschen-Emitter teilen — eine einzige Wahrheitsquelle für das menschenlesbare
Kategorielabel. Die frühere `Display`-Impl, die zuvor die sechs Anzeige-Strings
inline hartcodierte, reduziert sich nun auf eine einzige Zeile, die aus der
Tabelle `FailureCategory::meta()` liest.

Die Kategorie wird im JSON-Wire-Format als Feld `category` neben dem
variantenspezifischen Flag-Satz bereitgestellt:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

IDE-Plugins, die einen Filter „nur Speichersicherheits-Fehler anzeigen“
darstellen möchten, oder ein CI-Dashboard, das Regressionen im
Arithmetik-Bereich getrennt zählen möchte, verzweigen anhand der
Klassifikator-Flags, statt Variantennamen aufzuzählen. Neue Kategorien werden
mit ihren vorab festgelegten Klassifikator-Flag-Antworten in Fact-Pack-Tabellen
im Stil von `core_metadata` ausgeliefert, wodurch Konsumenten niemals
Fallback-Pfade für eine „unbekannte Kategorie“ behandeln müssen — jeder
`FailureCategory`-Wert, den die Laufzeit ausgibt, besitzt ein vollständiges
Fact-Pack.

---

## 5. Gegenbeispiele für quantifizierte Verpflichtungen {#5-counterexamples-for-quantified-obligations}

Allquantifizierte Aussagen (`forall x in domain. P(x)`) erfordern besondere
Sorgfalt. Der Solver liefert ein einzelnes `x`, das `P` falsifiziert; das
Gegenbeispiel-Framework arbeitet dies aus:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Existenzbehauptungen (`exists x. P(x)`) melden „no witness found within search
depth“ zusammen mit der verwendeten Suchtiefe; die Behauptung kann jenseits
dieser Tiefe dennoch wahr sein — der Bericht weist ausdrücklich darauf hin.

---

## 6. Gegenbeispiele und Framework-Axiome {#6-counterexamples-and-framework-axioms}

Wenn der Beweis ein `@framework(id, "citation")`-Axiom verwendet und der Beweis
fehlschlägt, führt die Diagnose die Framework-Abhängigkeit auf:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Dies hilft dem Benutzer zu unterscheiden zwischen „Mir fehlt ein Schritt“ und
„Ich habe das falsche Axiom zitiert“.

Siehe [Framework-Axiome](./framework-axioms.md).

---

## 7. Wenn der Solver `unknown` zurückgibt {#7-when-the-solver-returns-unknown}

Kein Gegenbeispiel: Der Solver konnte nicht entscheiden. Typische Ursachen und
Diagnosen:

| Ursache                              | Abhilfe                                                        |
|--------------------------------------|----------------------------------------------------------------|
| Timeout                              | `--timeout 120` (oder Strategie `Thorough`).                   |
| Explosion nichtlinearer Arithmetik   | Auf `--solver portfolio` oder `--mode thorough` wechseln oder manuell zerlegen. |
| Unbeschränkte Quantoren-Instanziierung | Quantoren-Domäne begrenzen (`forall i in 0..n`), Ausdrücke in reine reflektierte Hilfsfunktionen kapseln, damit die automatische Musterextraktion nicht-interpretierte Köpfe liefert, oder manuell mit `have`-Schritten zerlegen. |
| Prädikat nie reflektiert             | Reflektionswarnungen prüfen — ein übersprungener Eintrag nennt das Blatt. |
| Theoriekombination an harter Grenze  | Die Strategie `Certified` verwenden, um beide Backends gegeneinander antreten zu lassen. |

Die Diagnose für `unknown` unterscheidet sich von einem Gegenbeispiel — sie
behauptet NICHT, dass die Aussage falsch sei, sondern nur, dass der Solver
keine Entscheidung treffen konnte.

---

## 8. Interaktive Gegenbeispiel-Exploration {#8-interactive-counterexample-exploration}

`verum verify --interactive` durchsucht das Projekt, listet die Dateien mit
Verifikationsproblemen auf und bietet eine kleine Eingabeaufforderung dafür:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Die Schleife ist also eine dateiweise Neuverifikation mit höherem Budget sowie
eine Taktik-Erinnerung. Verpflichtungsbezogene interaktive Unterbefehle über
einem Gegenbeispiel (`show failed`, `explain <n>`, `reduce <var>`, `trace`)
sind nicht implementiert.

Implementierung: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Was Gegenbeispiele NICHT sind {#9-what-counterexamples-are-not}

- **Keine Tests.** Das Ausführen der Funktion mit dem Gegenbeispielwert kann
  abstürzen oder auch nicht; das Gegenbeispiel ist ein logisches Gegenbeispiel
  zur *Spezifikation*, nicht notwendigerweise ein Laufzeitabsturz.
- **Nicht garantiert minimal.** Die syntaktische Minimierung verwirft nur
  unreferenzierte Variablen, und Delta-Debugging pro Belegung schrumpft
  einzelne Skalar- oder Listenwerte nicht Richtung null (wobei ein erneutes
  Lösen durch das `--timeout` des Aufrufers begrenzt ist). Bei großen
  Verpflichtungen lassen sich gemeldete Werte möglicherweise weiter reduzieren.
- **Kein Beweis für `P(x)` für alle anderen `x`.** Ein Gegenbeispiel beweist
  `¬∀ P`, d. h., es existiert ein Falsifikator. Es besagt NICHT, dass „fast alle
  Eingaben falsifizieren“.
- **Nicht stabil über Solver-Versionen hinweg.** Verschiedene Solver-Adapter
  können für dieselbe falsifizierbare (`sat`) Anfrage unterschiedliche Modelle
  wählen; das gemeldete Gegenbeispiel ist dasjenige, das im Portfolio-Wettlauf
  zuerst kam.

---

## 10. Erweiterungen {#10-extensions}

- **Delta-Debugging auf AST-Ebene**: Das Programm selbst minimieren, nicht nur
  die Eingaben, um den Widerspruch zu isolieren.
- **Diffing von Gegenbeispielen**: Wenn ein Beweis zu scheitern beginnt, das
  neue Gegenbeispiel gegen das zuletzt bekannte gültige vergleichen.
- **Gegenbeispiel-Replay**: Das Gegenbeispiel als Property-Test-Seed behandeln;
  in `verum run` einspeisen, um die konkrete Maschine zu
  erproben.
- **Gegenbeispiele für quantorenlastige Ziele**: Verbesserte
  Skolemisierungs-Berichterstattung, sodass „exists x“-Fehlschläge die
  Quantorenschranke statt einer synthetischen Skolem-Konstante benennen.
- **IDE-Integration**: Gegenbeispiele als Inline-Hover-Tooltips in VS Code
  (siehe [LSP](../tooling/lsp.md)).

---

## Siehe auch {#see-also}

- [SMT-Routing](./smt-routing.md) — welches Backend das `sat`-Verdikt erzeugt
  hat.
- [Beweise](./proofs.md) — wenn Sie einen Beweis schreiben, werden stattdessen
  die fehlgeschlagene Taktik und ihr Restziel angezeigt.
- [Performance-Optimierung](./performance.md) — wie man die Verifikation
  profiliert und beschleunigt.
- [CLI-Arbeitsablauf](./cli-workflow.md) — Gegenbeispiel-Flags im Kontext.
