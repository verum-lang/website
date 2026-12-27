---
sidebar_position: 15
title: "Auto-Paper-Generator"
description: "Verum-Dokumentation: Auto-Paper-Generator."
locale: "de"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/de/docs/tooling/auto-paper"
---

# `verum doc-render` — Auto-Paper-Dokumentationsgenerator {#verum-doc-render-auto-paper-documentation-generator}

Ein Verum-Korpus dient zugleich als formaler Beweis und als Paper-Entwurf.
**`verum doc-render` macht den `.vr`-Korpus zur einzigen Single Source of Truth**:
Es durchläuft jede `theorem`-, `lemma`-, `corollary`- und `axiom`-Deklaration
im Projekt (oder nur `public`-Deklarationen mit `--public`), projiziert jedes
Element in ein typisiertes `DocItem` und gibt Markdown, LaTeX oder HTML direkt
aus Ihren `.vr`-Dateien aus.

## Schnellstart {#quick-start}

Ein eigenständiges Theorem samt ausführbarer Hilfsfunktion in einer `.vr`-Datei, die `verum doc-render` direkt in LaTeX, Markdown, HTML oder einen Zitationsgraphen projiziert:

```verum
/// Additivity of nonnegative sums — a theorem declaration projected by `verum doc-render`.
theorem add_zero_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn sum_range(limit: Int) -> Int {
    let mut acc = 0;
    let mut i = 1;
    while i <= limit {
        acc = acc + i;
        i = i + 1;
    }
    acc
}

fn main() {
    let total = sum_range(5);
    assert_eq(total, 15);
    print(f"auto-paper corpus item verified: sum(1..=5) = {total}");
}
```

## Was Sie erhalten {#what-you-get}

- **LaTeX** — ein mit arXiv- / Zenodo-Vorlagen kompatibler Paper-Entwurf.
  Jede Deklaration verwendet die kanonische
  `theorem`- / `lemma`- / `corollary`- / `axiom`-Umgebung mit einem
  querverweisbaren `\label`. Axiome geben kein `\begin{proof}` aus.
- **Markdown** — CommonMark-kompatible Web-Ausgabe mit einem Inhaltsverzeichnis
  am Seitenanfang, Anker-IDs, nummerierten Beweisschrittlisten und optionalen
  Hinweisen auf den Closure-Hash.
- **HTML** — semantisches `<article class="verum-item verum-{kind}">`
  pro Deklaration, mit Anker-IDs und einer Navigation auf oberster Ebene.
  Direkt einsetzbar in einem Static-Site-Generator.
- **DOT- / JSON-Zitationsgraph** — die Zitationskanten jeder Deklaration als
  Graphviz-Digraph (oder als Kantenliste im JSON-Format).
- **Prüfung auf defekte Querverweise** — CI-Gate, das Korpus-Zitationen
  validiert und bei jeder verwaisten Referenz mit einem Exit-Code ungleich null
  beendet wird.

## Befehlsreferenz {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Format-Aliase:

- `md` → `markdown`
- `tex` → `latex`

`--public` beschränkt den Korpus ausschließlich auf Deklarationen mit öffentlicher Sichtbarkeit
(standardmäßig wird alles Erreichbare ausgegeben, einschließlich
projektinterner Lemmas).

`--out <PATH>` schreibt den gerenderten Korpus auf die Festplatte; ohne diese Option
erfolgt die Ausgabe auf stdout.

### `render` {#render}

Rendert den gesamten Korpus als ein einziges Dokument. Beispiel für die
Markdown-Ausgabe:

````markdown
# Verum corpus — formal statements

Auto-generated from 142 declaration(s).  Each statement carries a
kernel-cert hash; readers can re-check via `verum cache-closure decide`.

## Table of contents

- [theorem — yoneda_full_faithful](#theorem-yoneda-full-faithful)
- [lemma — succ_pos_lemma](#lemma-succ-pos-lemma)
- ...

---

## <a id="theorem-yoneda-full-faithful"></a>Theorem `yoneda_full_faithful`

The Yoneda embedding `Y : C -> [C^op, Set]` is fully faithful.

**Signature:**

```verum
theorem yoneda_full_faithful(...)
```

**Statement (ensures):**

- `forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))`

**Proof:**

1. `intro`
2. `apply yoneda_lemma`
3. `auto`

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

LaTeX-Ausgabe für denselben Eintrag:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda\_full\_faithful}
The Yoneda embedding ...

\(\text{forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))}\)
\end{theorem}
\begin{proof}
\begin{enumerate}
\item \texttt{intro}
\item \texttt{apply yoneda\_lemma}
\item \texttt{auto}
\end{enumerate}
\end{proof}
\textbf{Framework citations:} \emph{lurie\_htt}: HTT 6.2.2.7
\textit{Closure hash:} \texttt{7b2a90c4...}
```

Die HTML-Ausgabe erzeugt entsprechende `<article>`-Blöcke mit `id`-Attributen,
die aus `<kind>:<name>` abgeleitet sind (Markdown normalisiert nicht-alphanumerische
Zeichen zu `-`, LaTeX maskiert Unterstriche in `\label`, und HTML behält
`<kind>:<name>` bei).

In der aktuellen CLI-Projektion (`crates/verum_cli/src/commands/doc_render.rs`)
werden Signaturen als `<kind> <name>(...)` formatiert, `requires`-/`ensures`-Klauseln
sowie bis zu 50 Zeilen des Beweisrumpfs aus dem geparsten AST projiziert,
`@framework(...)`-Attribute befüllen Framework-Zitationen, und `docstring`,
`closure_hash` sowie `source_line` bleiben leer / `None` / `1`, sofern sie
nicht über die Bibliotheks-API `verum_verification::doc_render` auf `DocItem`
gesetzt werden.

### `graph` {#graph}

Der Zitationsgraph: `citing → cited`. Knoten sind nach Elementtyp
farblich gekennzeichnet:

- theorem → Hellblau
- lemma → Hellgrün
- corollary → Hellgelb
- axiom → Hellgrau

```bash
$ verum doc-render graph --format dot
digraph corpus_citations {
  rankdir=LR;
  node [shape=box, style=filled];
  "yoneda_full_faithful" [fillcolor=lightblue, label="yoneda_full_faithful (theorem)"];
  "yoneda_lemma" [fillcolor=lightgreen, label="yoneda_lemma (lemma)"];
  "yoneda_full_faithful" -> "yoneda_lemma";
}
```

An Graphviz weiterleiten, um SVG / PNG zu erzeugen:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

Die JSON-Ausgabe ist eine Kantenliste — nützlich für eigene
Visualisierungswerkzeuge:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "edges": [
    { "from": "yoneda_full_faithful", "to": "yoneda_lemma" },
    { "from": "yoneda_full_faithful", "to": "presheaf_completeness_lemma" }
  ]
}
```

### `check-refs` {#check-refs}

Validiert Querverweise im gesamten Korpus mit `DocCorpus::validate_cross_refs`:
Jedes Zitationsziel, das keinem anderen Korpus-Eintrag entspricht, wird als
defekt gemeldet und führt zu einem Exit-Code ungleich null. Beachten Sie, dass
die CLI beim Aufbau eines Korpus aus `.vr`-Dateien mit ihrem zweistufigen
AST-Sammler Beweiszitationen gegen die projizierte Korpus-Allowlist filtert;
Aufrufer, die `DocCorpus` direkt über `verum_verification::doc_render`
konstruieren oder deserialisieren, können auch beliebige Zitationslisten
validieren.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

JSON-Ausgabe:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "broken_count": 2,
  "broken": [
    { "citing_item": "yoneda_full_faithful",
      "broken_target": "presheaf_completeness_lemma" },
    { "citing_item": "msfs_theorem_10_4",
      "broken_target": "ac_oc_lemma" }
  ]
}
```

## Reproduzierbarkeitsumschlag {#reproducibility-envelope}

Jedes `DocItem` trägt einen optionalen **Closure-Hash** (`closure_hash`) —
dasselbe Hash-Format, das auch [`verum cache-closure`](/de/docs/tooling/incremental-cache)
verwendet. Wenn er bei gerenderten Einträgen befüllt ist, können Leser des
gerenderten Papers Folgendes ausführen:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

um die Aussage gegen einen lokalen Closure-Cache zu prüfen. Die CLI-Projektion
`verum doc-render render` lässt `closure_hash` derzeit ungesetzt (`None`);
befüllen Sie `DocItem.closure_hash` über `verum_verification::doc_render`, wenn
Sie Closure-Hashes in die gerenderte Ausgabe einbetten möchten.

## Extraktion von Zitationen {#citation-extraction}

Die Zitationsextraktion läuft in zwei Durchläufen über den geparsten AST:

1. **Aufbau der Allowlist** (`build_citation_allowlist`) — sammelt den reinen
   Namen jeder projizierten `theorem`-, `lemma`-, `corollary`- und
   `axiom`-Deklaration im Korpus (gegebenenfalls eingeschränkt durch `--public`).
2. **AST-Beweisdurchlauf** (`collect_proof_citations`) — besucht jeden
   Beweisrumpf über Taktikpositionen hinweg (`apply`, `rewrite`, `exact`,
   `simp`, `auto with [...]`, `unfold`, strukturierte `have`-/`show`-/`suffices`-/`calc`-/`cases`-Schritte
   sowie Ausdrücke), projiziert qualifizierte Pfade auf ihr letztes Segment,
   filtert gegen die Korpus-Allowlist und verwirft Selbstzitationen.

Da die Extraktion auf dem typisierten AST statt auf Namensheuristiken arbeitet,
benötigen Deklarationen keine besonderen Präfixe oder Suffixe, um im
Zitationsgraphen zu erscheinen.

## Sichtbarkeitsfilterung {#visibility-filtering}

`--public` beschränkt die Ausgabe auf Deklarationen, die als `public` markiert
sind. Projektinterne Lemmas verbleiben im Korpus (Ihre IDE sieht sie weiterhin),
erscheinen jedoch nicht im veröffentlichten Paper.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Interner Helfer, bei Übergabe von --public ausgeschlossen.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Typischer CI-Workflow {#typical-ci-workflow}

```bash
# Pre-Merge-Gate: defekte Zitationen lassen den Build fehlschlagen.
verum doc-render check-refs

# Beim Release: Paper-Artefakte neu generieren.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Der Release-Workflow lässt sich in denselben Job einbinden, der
`verum verify --closure-cache` ausführt, sodass jeder CI-Lauf den Korpus
verifiziert, bevor die gerenderten Ausgaben neu erzeugt werden.

## Querverweise {#cross-references}

- **[Taktik-Katalog](/de/docs/tooling/tactic-catalogue)** — Referenz für
  Taktik-Kombinatoren in Beweisrümpfen (der Standard-Renderer gibt
  Beweisschritte als einfache Code-Einträge aus).
- **[Inkrementeller Cache](/de/docs/tooling/incremental-cache)** — der
  Closure-Hash, der den Reproduzierbarkeitsumschlag speist.
- **[Verifikation → Beweiskorpora](/de/docs/verification/proof-corpora)**
  — Konventionen auf Korpusebene (Dateilayout, Framework-Attribution,
  Beweis-Redlichkeit).
- **[Verifikation → Beweisexport](/de/docs/verification/proof-export)**
  — Exportstatus und Artefaktgrenzen (`verum export` aktiviert derzeit
  `typed-ir` und `owl2-fs` und weist fremde Beweisziele wie Coq, Lean,
  Dedukti, Agda und Metamath vor dem Schreiben ab; nutzen Sie
  [Natives Beweis-Replay](/de/docs/tooling/native-proof-replay) für
  geprüfte native Beweisterme).
