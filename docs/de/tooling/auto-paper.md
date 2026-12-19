---
sidebar_position: 15
title: "Auto-Paper-Generator"
description: "Verum-Dokumentation: Auto-Paper-Generator."
locale: "de"
canonicalId: "tooling/auto-paper"
canonicalSha256: "c25171b75b70b0e1"
slug: "/de/docs/tooling/auto-paper"
---

# `verum doc-render` — Auto-Paper-Dokumentationsgenerator {#verum-doc-render-auto-paper-documentation-generator}

Ein Verum-Korpus IST zugleich ein formaler Beweis UND ein Paper-Entwurf. Vor Einführung dieses Werkzeugs
musste ein Projekt neben dem `.vr`-Korpus eine separate `paper.tex`-Datei pflegen —
zwei Informationsquellen (Sources of Truth), mit dem Risiko manueller Synchronisationsfehler zwischen formalem Beweis und
menschlichem Fließtext. **`verum doc-render` macht den Korpus zur einzigen
Single Source of Truth**: Es durchläuft jede öffentliche `@theorem`- / `@lemma`- /
`@corollary`- / `@axiom`-Deklaration, projiziert sie in ein typisiertes
Record und gibt Markdown / LaTeX / HTML direkt aus Ihren `.vr`-Dateien aus.

## Was Sie erhalten {#what-you-get}

- **LaTeX** — ein mit arXiv- / Zenodo-Vorlagen kompatibler Paper-Entwurf.
  Jede Deklaration verwendet die kanonische
  `theorem`- / `lemma`- / `corollary`- / `axiom`-Umgebung mit einem
  querverweisbaren `\label`. Axiome geben kein `\begin{proof}` aus.
- **Markdown** — CommonMark-kompatible Web-Ausgabe mit einem Inhaltsverzeichnis
  am Seitenanfang, Anker-IDs, nummerierten Beweisschrittlisten und Inline-Hinweisen
  auf den Closure-Hash.
- **HTML** — semantisches `<article class="verum-item verum-{kind}">`
  pro Deklaration, mit Anker-IDs und einer Navigation auf oberster Ebene.
  Direkt einsetzbar in einem Static-Site-Generator.
- **DOT- / JSON-Zitationsgraph** — der transitive Zitationsabschluss jedes Theorems
  als Graphviz-Digraph (oder als Kantenliste im JSON-Format).
- **Prüfung auf defekte Querverweise** — CI-Gate, das bei jedem verwaisten
  `apply X;`- / `\ref{X}`-Ziel mit einem Exit-Code ungleich null fehlschlägt.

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

**Cites:** [`yoneda_lemma`](#ref:yoneda_lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

LaTeX-Ausgabe für denselben Eintrag:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda_full_faithful}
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

Die HTML-Ausgabe liefert die entsprechenden `<article>`-Blöcke mit
Anker-IDs, die den LaTeX-`\label`-Einträgen und Markdown-Ankern entsprechen —
**stabile Querverweise funktionieren über alle drei Formate hinweg**.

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

Prüft auf defekte Zitationen: Jedes `apply X;` in einem Beweisrumpf, dessen
`X` nicht zu einem anderen Korpus-Eintrag aufgelöst werden kann, ist eine
verwaiste Referenz. CI-freundlich: Exit-Code ungleich null bei jeder defekten Zitation.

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

Jede gerenderte Aussage trägt einen optionalen **Closure-Hash** —
denselben Hash, den auch der
[`cache-closure`](/de/docs/tooling/incremental-cache)-Cache verwendet.
Leser des gerenderten Papers können Folgendes ausführen:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

… um zu bestätigen, dass die gelesene Aussage exakt die Aussage ist, die
vom Kernel geprüft wurde. Dies beseitigt das LaTeX- / Verum-Risiko zweier
getrennter Quellen: Zwischen der gerenderten Behauptung und dem Kernel-Artefakt
kann es keine Abweichung geben, da beide aus demselben Fingerabdruck stammen.

## Extraktion von Zitationen {#citation-extraction}

Der Renderer extrahiert Zitationen aus Beweisrümpfen mittels Namensmuster-Abgleich:

- Bezeichner, die auf `_lemma`, `_thm`, `_theorem`, `_axiom` enden.
- Bezeichner, die mit `lemma_`, `thm_` beginnen.

Falsch-Negative sind akzeptabel (der Zitationsgraph zählt eher zu wenig
als zu viel). Falsch-Positive erscheinen im Validator als defekte Referenzen
(nicht auflösbare Namen). Daher lohnt es sich, die Konvention zu befolgen,
*Lemmas mit einem erkennbaren Suffix oder Prefix zu benennen* — Ihre Beweise
dokumentieren sich dadurch selbst.

## Sichtbarkeitsfilterung {#visibility-filtering}

`--public` ist die gebräuchlichste Produktionsoption: Sie beschränkt die
Ausgabe auf Deklarationen, die als `public` markiert sind. Projektinterne Lemmas
verbleiben im Korpus (Ihre IDE sieht sie weiterhin), erscheinen jedoch nicht
im veröffentlichten Paper.

```verum
public theorem yoneda_full_faithful(...)
    ensures /* ... */
    proof by /* ... */;

// Interner Helfer, wird nicht in den Paper-Entwurf exportiert.
lemma yoneda_internal_step(...)
    ensures /* ... */
    proof by /* ... */;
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
`verum verify --closure-cache` ausführt, sodass jeder CI-Lauf einen
erneut geprüften Paper-Entwurf erzeugt.

## Querverweise {#cross-references}

- **[Taktik-Katalog](/de/docs/tooling/tactic-catalogue)** — jeder
  Kombinator trägt einen stabilen `doc_anchor`; der Renderer verwendet
  diese für formatübergreifend stabile Hyperlinks, wenn Beweisschritte
  eingebettet werden.
- **[Inkrementeller Cache](/de/docs/tooling/incremental-cache)** — der
  Closure-Hash, der den Reproduzierbarkeitsumschlag speist.
- **[Verifikation → Beweiskorpora](/de/docs/verification/proof-corpora)**
  — Konventionen auf Korpusebene (Dateilayout, Framework-Attribution,
  Beweis-Redlichkeit).
- **[Verifikation → Beweisexport](/de/docs/verification/proof-export)**
  — orthogonale Export-Pipeline (reine Aussagen-Zertifikate für
  Coq / Lean / Dedukti / Metamath).
