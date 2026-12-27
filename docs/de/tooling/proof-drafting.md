---
sidebar_position: 12
title: Beweisentwurf
description: "Verum-Dokumentation: Beweisentwurf."
locale: "de"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/de/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Reibungsfreier Beweisentwurf {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` ist die IDE- / REPL- / CI-Oberfläche für Verums
**rangierte Taktik-Vorschlags-Engine**. Gegeben ein Theoremname, eine
Beschreibung des fokussierten Ziels sowie eine Liste verfügbarer Lemmata, gibt
der Befehl rangierte Taktikvorschläge für den nächsten Schritt samt Begründungen,
Scores und Kategorien aus — genau die Daten, die Ihre IDE anzeigt, wenn Sie
mit dem Mauszeiger über ein offenes Beweisziel fahren.

## Schnellstart {#quick-start}

Eine ausführbare Datei mit einem beschränkten Lemma und Theorem, deren offene Ziele direkt an `verum proof-draft` übergeben werden können:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Mentales Modell {#mental-model}

Ein fokussierter Beweiszustand umfasst:

- Ein **Ziel** — die Proposition, die Sie gerade zu beweisen versuchen.
- Einen **Theoremnamen** — den Eigentümer des Beweisrumpfs, der zur
  Diagnose-Zuordnung verwendet wird.
- Eine Menge **verfügbarer Lemmata** im Gültigkeitsbereich, jeweils mit Name,
  Signatur und Herkunft (`core` / `corpus` / projektlokal).

Die Vorschlags-Engine projiziert diesen Zustand auf eine rangierte Liste von
**Vorschlägen**. Jeder Vorschlag trägt:

- `snippet` — einen direkt einfügbaren Taktikaufruf (z. B. `apply succ_pos`).
- `rationale` — eine einzeilige Begründung.
- `score` — Wahrscheinlichkeit in `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

Die CLI ist die Transportschicht: Ihr Editor, Build-Skript oder Ihre Shell
ruft den Befehl auf und liest die strukturierte Ausgabe ein. Dieselben
Vorschläge erscheinen in IDE-Hover-Panels, Code-Action-Listen und
Vervollständigungseinträgen.

## Unterbefehl {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Das Flag `--lemma` ist wiederholbar und verwendet `:::` als
Mehrkomponenten-Trennzeichen (gewählt, um Kollisionen mit Bezeichnern, Typen
und gängigen Shell-Metazeichen zu vermeiden):

```text
--lemma name:::signature[:::lineage]

  name      — stabiler Bezeichner (der Name, den Sie über `apply name` zitieren)
  signature — formatierte Darstellung von Typ / Proposition
  lineage   — Herkunfts-Tag, standardmäßig "corpus", falls nicht angegeben
```

Beispiel:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` kürzt die rangierte Liste (Standard: 5). `--format json` gibt eine
strukturierte Nutzlast für die IDE-Integration aus:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Ranking-Vertrag {#ranking-contract}

Die Standard-Engine folgt drei Regeln:

1. **Direkte Unifikation gewinnt.** Ein Lemma, dessen Konklusion strukturell
   mit dem Ziel übereinstimmt, erhält den Score 1.0 und wird an erster Stelle
   geführt.
2. **Π-förmige Ziele bieten `intro` an.** Ist das Ziel ein Quantor oder eine
   Implikation, bietet die Engine den entsprechenden Navigationsschritt
   (`intro h`, `witness e` usw.) mit einem Score ≥ 0.6 an.
3. **Immer ein Rückfall-Vorschlag.** Selbst wenn kein direkter Treffer
   existiert, gibt die Engine Rückfall-Taktikkandidaten aus (`apply auto;`
   mit 0.20, `apply lia;` mit 0.18 und `apply decide;` mit 0.16), damit
   der Benutzer niemals vor einer leeren Liste steht.

Vorschläge mit Score 0 werden herausgefiltert: Lemmata, deren Signaturen
keinerlei strukturelle Elemente mit dem Ziel teilen, werden verworfen (kein
Ballast durch `apply unrelated_lemma;`).

## Validierungsvertrag — `verum proof-draft` {#validation-contract}

Der Handler validiert Eingaben vorab und liefert umsetzbare Fehlermeldungen:

| Regel | Fehlermeldung |
|---|---|
| `--theorem` leer | `--theorem must be non-empty` |
| `--goal` leer | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` nicht `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` fehlerhaft formatiert (kein `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` mit leerem `name` | `--lemma name component must be non-empty` |
| `--lemma` mit leerer `signature` | `--lemma signature component must be non-empty` |

Jede Regel führt zu einem Exit-Code ungleich null, sodass sich CI-Pipelines
auf den Vertrag verlassen können.

## Typische IDE-Integration {#typical-ide-integration}

Eine einfache Shell-Schleife, aufgerufen über den „Vorschläge anzeigen“-Hook
eines beliebigen Editors:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

Caching pro IDE liegt in der Verantwortung des Konsumenten; die CLI selbst ist
zustandslos.

## Verwendung von Vorschlägen in Ihren Beweisen {#using-suggestions-in-your-proofs}

Wenn die IDE eine rangierte Liste zurückgibt, besteht der natürliche Workflow
darin, den obersten Vorschlag in den offenen Beweisrumpf zu übernehmen und zu
wiederholen:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // Vorschlag #1: apply succ_pos;
        apply succ_pos
    };
```

Wenn Vorschlag #1 das Ziel noch nicht schließt, lief die Engine auf dem
**ursprünglichen** Zustand — rufen Sie `verum proof-draft` erneut für das neue
Ziel auf, das durch den Teilbeweis entstanden ist. Die meisten
IDE-Integrationen aktualisieren bei jedem Tastenanschlag automatisch.

## Komposition benutzerdefinierter Vorschlags-Engines {#composing-custom-suggestion-engines}

Die CLI `verum proof-draft` führt `DefaultSuggestionEngine` aus. Bibliotheks-
und IDE-Integrationen können zusätzliche Backends für
`verum_verification::proof_drafting::SuggestionEngine` implementieren und
kombinieren — etwa einen Vorschlagsadapter oder einen Fuzzy-Matcher für die
Registry-Suche — und deren `Suggestion`-Listen zusammenführen sowie nach
Score neu sortieren, bevor sie dem Benutzer präsentiert werden.

## Querverweise {#cross-references}

- **[Taktikkatalog](/de/docs/tooling/tactic-catalogue)** — die zugrunde liegende
  Kombinator-Oberfläche, auf der jeder Vorschlag aufbaut.
- **[Beweisreparatur](/de/docs/tooling/proof-repair)** — wenn ein Ziel
  *fehlgeschlagen* ist, fragen Sie die Reparatur-Engine nach rangierten
  strukturierten Korrekturen.
- **[Verifikation → Taktik-DSL](/de/docs/verification/tactic-dsl)** — die
  Beweisskript-Syntax, in die Vorschläge kompiliert werden.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — vollständige
  Grammatik und Ausführungsmodell von Beweisrümpfen.
