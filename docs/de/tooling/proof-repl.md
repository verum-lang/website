---
sidebar_position: 18
title: Beweis-REPL
description: "Verum-Dokumentation: Beweis-REPL."
locale: "de"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/de/docs/tooling/proof-repl"
---

# `verum proof-repl` — Live-Beweis-REPL mit schrittweisem Feedback {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` ist ein nicht-interaktiver Batch-Treiber für die Zustandsmaschine der Beweis-REPL. Wenden Sie Taktiken an, navigieren Sie mit Undo / Redo, fordern Sie Hinweise an und geben Sie den resultierenden Beweisbaum als Graphviz DOT aus — alles aus der Shell heraus, mit vollständigem Kernel-Feedback bei jedem Schritt.

Es richtet sich an drei Zielgruppen:

- **Mathematikerinnen und Mathematiker**, die einen Beweis Schritt für Schritt in einer Skriptdatei ausarbeiten und deterministisch wiedergeben.
- **IDE- / TUI-Integrationen** (der natürliche Produktionskonsument), die dieselbe Zustandsmaschine einbetten und als Panel darstellen.
- **CI-Skripte**, die Beweisprotokolle als Regressionstests festschreiben.

## Schnellstart {#quick-start}

Ein kleines arithmetisches Lemma und eine ausführbare Prüfung, bereit zum schrittweisen Durchlaufen in `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Denkmodell {#mental-model}

Eine REPL-Sitzung besitzt drei Bestandteile:

1. Ein **Theorem** (Name + fokussierte Proposition) und einen **Lemma-Gültigkeitsbereich**, den der Kernel-Prüfer verwendet, um `apply NAME`-Schritte zu validieren.
2. Einen **Verlaufsstapel** akzeptierter Taktiken — jedes erfolgreiche `apply` legt oben auf. `undo` verschiebt das oberste Element auf einen Redo-Stapel; ein neues `apply` nach `undo` leert den Redo-Stapel.
3. Einen **Beweisbaum** — den gerichteten azyklischen Graphen der akzeptierten Schritte, geeignet zur Visualisierung als Graphviz DOT.

Jeder Befehl liefert eine typisierte Antwort mit einem Schnappschuss des neuen Zustands sowie dem Schritturteil (Accepted / Rejected mit Ursache / NoOp / Hints / Tree). Abgelehnte Schritte **verändern den Zustand nicht** — der Fail-Closed-Vertrag nach LCF bleibt vollständig gewahrt.

Die Batch-CLI-Sitzung (`DefaultReplSession`) validiert jeden Taktikschritt über `PatternKernelChecker` (Prüfung kanonischer Taktikformen und Auflösung von `apply NAME` gegen den übergebenen `--lemma`-Gültigkeitsbereich). Die vollständige semantische Beweisentlastung erfolgt durch `verum verify` und `verum elaborate-proof`.

## Unterbefehlsreferenz {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Führt eine Folge von REPL-Befehlen nicht-interaktiv aus. Befehle stammen aus einer Datei (`--commands`) und/oder wiederholten `--cmd`-Flags; beide Ströme werden in CLI-Reihenfolge zusammengefügt (zuerst Datei, dann inline).

#### Befehlsskript-Syntax {#command-script-syntax}

Ein Befehl pro Zeile. Leerzeilen und `#`-Kommentare werden übersprungen.

| Zeile | Befehl |
|---|---|
| `apply <tactic>` (oder bloßes `<tactic>`) | Eine Taktik anwenden. |
| `undo` | Den letzten akzeptierten Schritt rückgängig machen. |
| `redo` | Den zuletzt rückgängig gemachten Schritt erneut anwenden. |
| `status` | Schnappschuss der offenen Beweisziele ausgeben. |
| `show-goals` | Wie `status` (Alias). |
| `show-context` | Wie `status` (Hypothesen + Lemmas im Gültigkeitsbereich). |
| `visualise` (oder `visualize`) | Den aktuellen Beweisbaum als DOT rendern. |
| `hint` | Bis zu 5 gerankte Vorschläge für den nächsten Schritt. |
| `hint <N>` | Bis zu `N` Vorschläge. |
| `# anything` | Kommentar, wird übersprungen. |

Bloße Zeilen, die keinem Schlüsselwort entsprechen, werden aus Ergonomiegründen als `apply <line>` behandelt — `intro` und `apply intro` sind gleichwertig.

#### Klartextausgabe {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### JSON-Ausgabe {#json-output}

Die strukturierte Nutzlast eignet sich für die Nutzung in IDEs und in der CI:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Exit-Code {#exit-code}

`batch` beendet sich bei **jeder Kernel-Ablehnung** mit einem Exit-Code ungleich null — dies ist der CI-taugliche Vertrag: Eine Regression, die ein zuvor akzeptiertes Protokoll bricht, lässt den Build fehlschlagen.

### `tree` {#tree}

Wendet eine Folge von `--apply <STEP>`-Flags an und gibt den resultierenden Beweisbaum als Graphviz DOT aus. Entspricht im Wesentlichen `batch` mit lauter `apply`-Befehlen und abschließendem `visualise`, gibt jedoch ausschließlich das DOT aus — kein Protokoll, keine Zusammenfassung. Zur Weiterleitung an Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Exit-Code ungleich null bei jeder Kernel-Ablehnung.

## Validierungsvertrag — `verum proof-repl batch` {#validation-contract}

| Regel | Fehler |
|---|---|
| `--theorem` leer | `--theorem must be non-empty` |
| `--goal` leer | `--goal must be non-empty` |
| `--format` weder `plain` noch `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` fehlerhaft formatiert (kein `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` mit leerem Namen oder leerer Signatur | `--lemma name + signature must be non-empty` |
| Bloßes `apply` ohne Taktik | `line <N>: apply: tactic must be non-empty` |
| Syntaxfehler im Befehlsskript | `line <N>: <error>` |
| Beliebige Ablehnung in `batch` | Exit-Code ≠ 0, ``REPL rejected `<tactic>`: <reason>`` |
| Beliebige Ablehnung in `tree` | Exit-Code ≠ 0, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Lemma-Gültigkeitsbereich {#lemma-scope}

Das Flag `--lemma name:::signature[:::lineage]` spiegelt die Oberfläche von **[Beweisentwurf](/de/docs/tooling/proof-drafting)** wider: Jedes Lemma im Gültigkeitsbereich wird vom Kernel-Prüfer als gültiges `apply NAME`-Ziel erkannt. Die Herkunft (`lineage`) ist standardmäßig `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Das DOT-Format des Beweisbaums {#the-proof-tree-dot-format}

Jeder akzeptierte Schritt wird zu einem Knoten; Kanten verketten Nachfolger:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Leiten Sie die Ausgabe zur Visualisierung an `dot -Tsvg` / `dot -Tpng` weiter; der gerenderte Graph lässt sich in die Auto-Paper-Ausgabe einbetten (siehe **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)**).

## CI-Einsatz {#ci-usage}

Schreiben Sie ein Beweisprotokoll fest, damit eine künftige Änderung am Korpus sofort sichtbar wird:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Jede Regression auf Kernel-Ebene oder Umbenennung eines `apply`-Ziels führt zu einem Exit-Code ungleich null und lässt den Build fehlschlagen. Die `.repl`-Datei ist ein menschenlesbares Beweisskript — leicht zu diffen, leicht zu reviewen.

## Zusammenfassung des Denkmodells {#mental-model-summary}

- Eine REPL-Sitzung arbeitet den Stapel offener Beweisziele vom ursprünglichen Theorem bis zum leeren Stapel Schritt für Schritt mit jeweils einem `apply` ab.
- Jeder Befehl liefert eine typisierte Antwort (Accepted / Rejected / Undone / Redone / NoOp / Hints / Tree / Status / Error).
- Der Verlaufsstapel (mit Redo-Unterstützung) macht interaktive Exploration kostengünstig: einen falschen Schritt rückgängig machen, einen anderen ausprobieren.
- Der Beweisbaum zeichnet jeden akzeptierten Schritt zur Visualisierung und Dokumentation auf.
- `batch` ist der nicht-interaktive Treiber; eine interaktive TUI ist ein eigener Konsument derselben Zustandsmaschine.

## Querverweise {#cross-references}

- **[Taktikkatalog](/de/docs/tooling/tactic-catalogue)** — die Kombinator-Oberfläche, die jede Taktik einhalten muss.
- **[Beweisentwurf](/de/docs/tooling/proof-drafting)** — wenn Sie bei einem Beweisziel feststecken, nutzt der `hint`-Befehl der REPL dieselbe Vorschlags-Engine.
- **[Beweisreparatur](/de/docs/tooling/proof-repair)** — wenn ein Schritt fehlschlägt, erzeugt die Reparatur-Engine gerankte strukturierte Korrekturen.
- **[LLM-Taktik-Protokoll](/de/docs/tooling/llm-tactic)** — die Fail-Closed-Schleife im LCF-Stil, über die LLMs Taktiken vorschlagen können; der Kernel-Prüfer der REPL ist dieselbe Oberfläche.
- **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)** — jedes gerenderte Theorem kann seinen Beweisbaum (DOT) in den Paper-Entwurf einbetten.
