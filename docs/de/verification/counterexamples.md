---
sidebar_position: 8
title: Gegenbeispiele
description: "Verum-Dokumentation: Gegenbeispiele."
locale: "de"
canonicalId: "verification/counterexamples"
canonicalSha256: "e4fa6f27de5470d3"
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

## 1. Wann ein Gegenbeispiel ausgegeben wird {#1-when-a-counterexample-is-emitted}

Jede dieser Strategien erzeugt bei einem Fehlschlag Gegenbeispiele:

| Strategie    | Gibt bei Fehlschlag ein Gegenbeispiel aus?                               |
|--------------|--------------------------------------------------------------------------|
| `Runtime`    | Nein — Laufzeit-Assertion bricht direkt mit dem verletzenden Wert ab.    |
| `Static`     | Ja — Build-Fehler mit Gegenbeispiel.                                     |
| `Formal`     | Ja — Build-Fehler mit Gegenbeispiel.                                     |
| `Fast`       | Ja — aber die Minimierung wird übersprungen (geringe Build-Zeiten).      |
| `Thorough`   | Ja — mit Minimierung und Durchlauf zur Hypothesenreduktion.              |
| `Certified`  | Ja — mit Minimierung und Hinweis, welche Backends übereinstimmten.       |
| `Synthesize` | Der Synthesizer liefert keinen Kandidaten; ein „Gegenbeispiel“ ist eine Klasse von Eingaben, für die kein geschlossener Rumpf existiert. |

Verpflichtungen, die `unknown` liefern (Solver hat das Zeitlimit oder sein
Ressourcenlimit erreicht), erzeugen KEINE Gegenbeispiele — der Solver konnte
nicht entscheiden, daher wurde keine verletzende Instanz konstruiert. Ein
`unknown`-Ergebnis wird getrennt mit einer Diagnose gemeldet, die es von `sat`
unterscheidet.

---

## 2. Aufbau eines Gegenbeispiels {#2-anatomy-of-a-counterexample}

Ein vollständiges Gegenbeispiel (mit `--counterexample=full`) enthält:

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

Die vier Felder (Belegungen freier Variablen, Widerspruch, Quellkette,
Korrekturvorschläge) werden der Reihe nach von separaten Pipeline-Stufen
erzeugt; siehe §4 für den Implementierungspfad.

---

## 3. Modi {#3-modes}

### 3.1 `none` {#3-1-none}

Unterdrückt die Ausgabe von Gegenbeispielen; emittiert weiterhin den Fehler.
Für CI-Pipelines verwenden, in denen Artefakte getrennt gesammelt werden.

### 3.2 `minimal` (Standard in `Fast`) {#3-2-minimal-default-in-fast}

Nur die Belegungen freier Variablen. Ein oder zwei Zeilen pro Variable:

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard` (Standard in `Static`, `Formal`) {#3-3-standard-default-in-static-formal}

Belegungen freier Variablen + eine einzeilige Widerspruchsaussage. Keine
Quellkette, keine Korrekturvorschläge.

### 3.4 `full` (Standard in `Thorough`, `Certified`) {#3-4-full-default-in-thorough-certified}

Alle vier Felder wie in §2 gezeigt.

### 3.5 `json` {#3-5-json}

Maschinenlesbar. Die Struktur ist über Versionen hinweg stabil
(schemaversioniert). Nützlich für IDE-Integrationen und CI-Dashboards.

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. Extraktions-Pipeline {#4-extraction-pipeline}

Ein Gegenbeispiel wird in drei Schritten aufgebaut. Alles in diesem Abschnitt
liegt in `verum_smt::counterexample`.

### 4.1 Schritte 1 und 2 — Modellextraktion und Benennung {#4-1-steps-1-and-2-model-extraction-and-naming}

Wenn die SMT-Schicht `sat` zurückgibt, nimmt `CounterExampleExtractor::new` das
Modell des Solvers entgegen, und `extract(var_names, constraint)` durchläuft es
einmalig, behält diejenigen Konstanten, deren Deklarationsname zu einer der
angeforderten Variablen passt, und konvertiert jede Interpretation in ein
`CounterExampleValue` (`Int`, `Bool`, `Float`, `Text`, Arrays).

Extraktion und Benennung sind DERSELBE Durchlauf, nicht zwei getrennte:
`extract_value` findet eine Konstante ÜBER IHREN VERUM-NAMEN in den
Deklarationen des Modells, sodass es keine separate Rohstufe gibt, von der
zurückübersetzt werden müsste.

Implementierung: `verum_smt::counterexample::CounterExampleExtractor` —
`new(&model)` gefolgt von `extract(&var_names, constraint)`.

### 4.2 Schritt 3 — Die Widerspruchszeile {#4-2-step-3-the-contradiction-line}

`CounterExample::new` leitet seine `description` aus den Belegungen und der
verletzten Nebenbedingung ab: Eine leere Belegungszuordnung ergibt
`Constraint '<c>' is always false`, und andernfalls listet die Beschreibung
`name = value`-Paare in sortierter Reihenfolge neben der Nebenbedingung auf.

Dies ist ein Formatierungsschritt über dem Modell, keine abstrakte
Interpretation des Ziels.

Implementierung: `CounterExample::new` (dessen privates `generate_description`);
für den Benutzer aufbereitet durch `CounterExample::format_with_suggestions`.

### 4.4 Stufe 4 — Minimierung {#4-4-stage-4-minimization}

Verum wendet die Minimierung in zwei Phasen an — eine rein syntaktische, eine
solver-gestützte:

**Phase 4a: syntaktische Minimierung** (immer angewendet). Reiner Durchlauf
ohne Rückrufe, der jede Belegung verwirft, deren Variablenname nicht in der
verletzten Nebenbedingungs-Zeichenkette vorkommt. SMT-Solver melden häufig
Hilfsprädikat-Konstanten, die der Benutzer nie geschrieben hat; der syntaktische
Durchlauf entfernt diese, sodass das Gegenbeispiel nur die Variablen nennt, von
denen die Verletzung tatsächlich abhängt.

Wortgrenzen-Abgleich: `x` wird nur behalten, wenn die Nebenbedingung `x` als
ganzes Bezeichner-Token enthält — ein Teilstring-Treffer in `xyz` zählt NICHT.
Das hält den Pruner bei falsch-negativen Fällen konservativ (Falsch-Positive
sind billig — wir behalten eine ungenutzte Variable; Falsch-Negative sind Bugs —
wir würden eine relevante verbergen).

**Phase 4b: Delta-Debugging-Minimierung**
(`CounterExampleMinimizer::minimize`, erreicht über
`CounterExampleAnalyzer::minimize`). Sie nimmt ein vom Aufrufer bereitgestelltes
`is_failing`-Prädikat entgegen und lässt Belegungen einzeln weg, wobei eine
Variable nur behalten wird, wenn ihr Entfernen dazu führt, dass die
Verpflichtung nicht mehr fehlschlägt. Im Prädikat findet das erneute Lösen
statt, sodass die Kosten beim Aufrufer statt in diesem Durchlauf liegen.

Pipeline-Komposition: `extract → minimize_syntactic → minimize`. Der syntaktische
Durchlauf verkleinert den Eingabebereich für den Delta-Debugging-Durchlauf; ein
Aufrufer, der kein Prädikat bereitstellt, führt nur den syntaktischen Durchlauf
aus (ohne Kosten für erneutes Lösen).

Die Reduktionen arbeiten pro BELEGUNG (eine Variable weglassen und erneut
testen). Eine Werteverengung innerhalb einer Variablen — binäre Suche einer
Ganzzahl Richtung null, Verkleinern einer `List<T>` Element für Element — ist
nicht implementiert, ebenso wenig wie ein Timeout für den Durchlauf.

### 4.5 Schritt 4 — Vorschläge {#4-5-step-4-suggestions}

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

### 4.6 Klassifikation nach Fehlerkategorien {#4-6-failure-category-classification}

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
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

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
| Explosion nichtlinearer Arithmetik   | Über `--solver smt-backend` auf einen stärkeren Adapter wechseln oder manuell zerlegen. |
| Unbeschränkte Quantoren-Instanziierung | `@trigger` hinzufügen, um dem Solver bei der Musterauswahl zu helfen. |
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
eine Taktik-Erinnerung. Verpflichtungsbezogene Befehle über einem
Gegenbeispiel — `show failed`, `explain <n>`, `reduce <var>`, `trace` — sind
nicht implementiert; eine frühere Revision dieser Seite dokumentierte sie so,
als wären sie es.

Implementierung: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Was Gegenbeispiele NICHT sind {#9-what-counterexamples-are-not}

- **Keine Tests.** Das Ausführen der Funktion mit dem Gegenbeispielwert kann
  abstürzen oder auch nicht; das Gegenbeispiel ist ein logisches Gegenbeispiel
  zur *Spezifikation*, nicht notwendigerweise ein Laufzeitabsturz.
- **Nicht garantiert minimal.** Die Minimierung ist zeitlich begrenzt (Standard
  30s). Bei großen Verpflichtungen lässt sich die gemeldete Instanz
  möglicherweise weiter reduzieren.
- **Kein Beweis für `P(x)` für alle anderen `x`.** Ein Gegenbeispiel beweist
  `¬∀ P`, d. h., es existiert ein Falsifikator. Es besagt NICHT, dass „fast alle
  Eingaben falsifizieren“.
- **Nicht stabil über Solver-Versionen hinweg.** Verschiedene Solver-Adapter
  können für dieselbe unsat-Anfrage unterschiedliche Modelle wählen; das
  gemeldete Gegenbeispiel ist dasjenige, das im Portfolio-Wettlauf zuerst kam.

---

## 10. Erweiterungen {#10-extensions}

- **Delta-Debugging auf AST-Ebene**: Das Programm selbst minimieren, nicht nur
  die Eingaben, um den Widerspruch zu isolieren.
- **Diffing von Gegenbeispielen**: Wenn ein Beweis zu scheitern beginnt, das
  neue Gegenbeispiel gegen das zuletzt bekannte gültige vergleichen.
- **Gegenbeispiel-Replay**: Das Gegenbeispiel als Property-Test-Seed behandeln;
  in `cargo run` / `verum run` einspeisen, um die konkrete Maschine zu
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
