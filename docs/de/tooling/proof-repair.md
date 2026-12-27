---
sidebar_position: 13
title: Beweisreparatur
description: "Verum-Dokumentation: Beweisreparatur."
locale: "de"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/de/docs/tooling/proof-repair"
---

# `verum proof-repair` — Strukturierte Reparaturvorschläge {#verum-proof-repair-structured-repair-suggestions}

Wenn der Kernel einen Term ablehnt oder der Typprüfer bei einer Verifikationsverpflichtung fehlschlägt, benötigen nachgelagerte Werkzeuge (IDE / REPL / CLI) mehr als nur eine Fehlermeldung — sie benötigen **umsetzbare Reparaturvorschläge**, geordnet nach Wahrscheinlichkeit, mit Hinweisen auf verwandte Theoreme, Deep-Link-Dokumentation und strukturierten Feldern, die sich für IDE-Code-Actions eignen.

`verum proof-repair` ist die CLI-Schnittstelle für diese Engine.

## Schnellstart {#quick-start}

Eine verifizierte Funktion, die die verschärfte Vorbedingung zeigt, welche `verum proof-repair` vorschlägt, wenn ein Subtraktionsvertrag bei der Verifikation fehlschlägt:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Denkmodell {#mental-model}

Ein Beweis- oder Kernel-Fehler wird als eine von neun typisierten **Fehlerarten** (Failure Kinds) klassifiziert:

| Art | Ursache |
|---|---|
| `refine-depth`  | K-Refine abgelehnt: tiefenstrenge Komprehension verletzt `dp(P) < dp(A) + 1`. |
| `positivity`    | K-Pos abgelehnt: Verletzung der strengen Positivität in einem induktiven Typ. |
| `universe`      | K-Univ abgelehnt: Inkonsistenz der Universumsstufen. |
| `fwax-not-prop` | K-FwAx abgelehnt: Rumpf eines Framework-Axioms liegt nicht in `Prop`. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit abgelehnt: Round-Trip-Fehler. |
| `type-mismatch` | Typunifikation fehlgeschlagen. |
| `unbound-name`  | Referenz auf einen nicht gebundenen Namen. |
| `apply-mismatch`| Signatur des `apply`-Ziels stimmt nicht mit dem Beweisziel überein. |
| `tactic-open`   | Taktik hat `Open` zurückgegeben — Verpflichtung konnte nicht geschlossen werden. |

Für jede Fehlerart gibt die Engine 1–4 nach Rang sortierte **Reparaturvorschläge** aus. Jeder Vorschlag enthält:

- `snippet` — direkt einsetzbares Codefragment (eine IDE wendet dies als Code-Action an).
- `rationale` — einzeilige Begründung.
- `applicability` — `machine_applicable` / `maybe_incorrect` / `has_placeholders` / `speculative`.
- `score` — Wahrscheinlichkeit in `[0, 1]`.
- `doc_link` — optionale symbolische Referenz-URI (`null`, wenn ausgelassen).

## Unterbefehl {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` kann wiederholt angegeben werden. Erforderliche Felder pro Fehlerart werden vorab validiert, und die Fehlermeldung nennt den fehlenden Schlüssel.

### Feldschema pro Fehlerart {#field-schema-per-kind}

| Art | Erforderliche `--field`-Schlüssel |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (muss `unit` oder `counit` sein) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Beispiele {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="Platzhalter-doc_link-URIs"}
Die von `DefaultRepairEngine` ausgegebenen `doc_link`-Strings (zum Beispiel
`https://docs.verum.lang/kernel/k-refine`) sind symbolische Regelreferenz-URIs
und keine Live-Web-URLs auf dieser Website. Eine Live-Dokumentation zu Verums
Kernel-Regeln finden Sie unter
[Verifikation → Vertrauenswürdiger Kernel](/de/docs/verification/trusted-kernel).
:::

## Validierungsvertrag — `verum proof-repair` {#validation-contract}

| Regel | Fehlermeldung |
|---|---|
| `--kind` unbekannt | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| Erforderliches `--field` fehlt | `--kind X requires --field <key>=<value>` |
| `--field` fehlerhaft formatiert (kein `=`) | `--field must be 'key=value', got '...'` |
| `--field` mit leerem Schlüssel | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` weder `plain` noch `json` | `--format must be 'plain' or 'json'` |

## Ranking-Vertrag {#ranking-contract}

Vorschläge werden absteigend nach Score sortiert; bei Gleichstand entscheidet die Quellreihenfolge. Jede Fehlerart erzeugt mindestens 1 Vorschlag (`≥ 1`), sodass IDE-Konsumenten niemals eine leere Liste erhalten.

## Vorschlagskatalog nach Fehlerart {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine lehnt eine tiefenstrenge Verfeinerung ab, wenn die modale Tiefe des Prädikats nicht echt kleiner als die Tiefe des Trägertyps + 1 ist. Die Reparatur bietet an:

1. **Prädikattiefe reduzieren** (Score 0.85, `has_placeholders`) — die prinzipielle Lösung; formulieren Sie das Prädikat so um, dass es `dp(P) < dp(A) + 1` erfüllt.
2. **Auf K-Refine-omega umsteigen** (Score 0.45, `speculative`) — wenn endliche Tiefe tatsächlich zu einschränkend ist, fordern Sie über `@require_extension(vfe_7)` die ordinalwertige Tiefenregel an.

### `positivity` {#positivity}

K-Pos lehnt nicht streng positive Rekursion ab (nach Berardi 1998 lässt sich aus jedem negativen Vorkommen `False` ableiten).

1. **Rekursive Referenz neu positionieren** (Score 0.9, `has_placeholders`) — verschieben Sie den rekursiven Typ an eine streng positive Position (rechts von jedem Pfeil, niemals innerhalb eines funktionswertigen Arguments).
2. **Typ als koinduktiv deklarieren** (Score 0.35, `speculative`) — wenn
   Sie eine produktive (statt fundierte) Selbstreferenz wünschen, verwenden Sie
   das Schlüsselwort `coinductive` (`type T is coinductive { ... };`) statt
   einer induktiven Deklaration.

### `universe` {#universe}

K-Univ verlangt, dass das Universum der Quelle ≤ dem erwarteten Universum ist.

1. **Expliziten Universumsaufstieg hinzufügen** (Score 0.8) — verpacken Sie den Term in `Lift<T>(_)` oder annotieren Sie den Typ, um die Universumsstufe anzuheben.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx lässt nur `Prop`-typisierte Rümpfe für Framework-Axiome zu. Alles andere würde es erlauben, beliebige berechenbare Funktionen zu postulieren.

1. **Als `Prop`-wertiges Prädikat neu formulieren**, oder
2. **Eine reguläre definitorische Bindung** (`fn`, `const` oder `type`)
   statt einer `axiom`-Deklaration verwenden, wenn Sie eine berechenbare
   Definition wünschen. (Hinweis: Das rohe Kommentar-Snippet von
   `DefaultRepairEngine` verwendet `@def` als verkürzte Prosa; Verum besitzt
   kein `@def`-Attribut.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit erzwingen die Round-Trip-Identität α ⊣ ε.

1. **Round-Trip-Identität prüfen** (Score 0.7) — verifizieren Sie `alpha_of(epsilon(α)) ≡ α` (bzw. das Duale auf der Counit-Seite) bis auf Eichäquivalenz.

### `type-mismatch` {#type-mismatch}

Der inferierte Typ und der erwartete Typ unterscheiden sich.

1. **Explizite Konvertierung / Coercion hinzufügen** (Score 0.75) oder den umgebenden Term korrigieren.

### `unbound-name` {#unbound-name}

Der angegebene Bezeichner lässt sich im aktuellen Gültigkeitsbereich nicht auflösen.

1. **Ein `mount` hinzufügen** (Score 0.8) — `mount <module>.{name};`.
2. **`verum proof-draft` abfragen** (Score 0.5, `speculative`) für nach Rang
   sortierte Lemma-/Taktik-Kandidaten mithilfe von
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (Hinweis: Das rohe Kommentar-Snippet von `DefaultRepairEngine` gibt einen
   Platzhalterhinweis `verum proof-draft --suggest` aus, was kein gültiges
   CLI-Flag ist; siehe [Beweisentwurf](/de/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

Die Konklusion des angewendeten Lemmas unifiziert nicht mit dem aktuellen Beweisziel.

1. **Das Lemma mit expliziten Argumenten instanziieren** (Score 0.78, `has_placeholders`) — siehe `apply X with [a, b]`.
2. **Auf `apply auto;` zurückfallen** (Score 0.35, `maybe_incorrect`) — die Portfolio-SMT-Suche kann das Beweisziel möglicherweise automatisch schließen.

### `tactic-open` {#tactic-open}

Die Taktik konnte das Beweisziel nicht schließen; verketten Sie Alternativen oder gehen Sie zu einem manuellen Beweis über.

1. **Striktere Strategie verketten** (Score 0.55, `speculative`) — `apply <tactic> || apply auto || apply lia`.

## Typische IDE-Integration {#typical-ide-integration}

```bash
# Wenn ein verify-Lauf mit einer Kernel-Regel-Ablehnung fehlschlägt, ruft die IDE
# das CLI mit den strukturierten Fehlerdaten auf und stellt die besten
# Vorschläge als Code-Actions dar.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Jeder Vorschlag trägt für die Darstellung als IDE-Code-Action ein
`doc_link`-Feld (`null` oder eine symbolische Regelreferenz-URI) neben
`snippet`, `rationale`, `applicability` und `score`.

## Komposition eigener Reparatur-Engines {#composing-custom-repair-engines}

Projektspezifische Engines lassen sich neben dem Standardkatalog einklinken — LLM-Reparatur-Adapter, MSFS-korpusbewusste Adapter, projektspezifische Abkürzungskataloge. Die CLI-Oberfläche bleibt gleich; zusammengeführte Vorschläge werden nach Score neu gereiht, wobei bei Gleichstand die Quellreihenfolge entscheidet.

## Aufrufumfang {#future-integration}

`verum proof-repair` nimmt `--kind` und strukturierte `--field key=value`-Eingaben explizit über die Befehlszeile entgegen und gibt gerankte Reparaturvorschläge als Klartext oder versioniertes JSON (`schema_version: 1`) aus. IDE-Integrationen und Automatisierungsskripte rufen den Befehl direkt mit Fehler-Metadaten aus Compiler- oder Verifikationsdiagnosen auf, anstatt auf eine automatische Inline-Projektion innerhalb von `verum verify` zurückzugreifen.

## Querverweise {#cross-references}

- **[Verifikation → Gegenbeispiele](/de/docs/verification/counterexamples)** — wenn SMT `SAT` zurückgibt, liefert das Modell das Fehlerdetail; diese Reparatur-Engine ist das *konstruktive* Gegenstück.
- **[Taktikkatalog](/de/docs/tooling/tactic-catalogue)** — viele Reparaturschnipsel verweisen auf einen Taktikaufruf (`apply auto;`, `mount X;`); der Katalog ist die maßgebliche Quelle für Taktikformen.
- **[Referenz → Glossar](/de/docs/reference/glossary)** — Querverweis auf Beschreibungen von Fehlercodes.
