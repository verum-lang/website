---
sidebar_position: 15
title: Auto-paper generator
description: "Verum documentation: Auto-paper generator."
---

# `verum doc-render` — Auto-paper documentation generator

A Verum corpus serves as both a formal proof and a paper draft.
**`verum doc-render` makes the `.vr` corpus the single source of truth**:
it walks every `theorem`, `lemma`, `corollary`, and `axiom` declaration
in the project (or only `public` declarations with `--public`), projects
each item into a typed `DocItem`, and emits Markdown, LaTeX, or HTML
directly from your `.vr` files.

## Quick start {#quick-start}

A self-contained theorem and executable helper in a `.vr` file that `verum doc-render` projects directly into LaTeX, Markdown, HTML, or a citation graph:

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

## What you get

- **LaTeX** — paper draft body compatible with arXiv / Zenodo
  templates. Each declaration uses the canonical
  `theorem` / `lemma` / `corollary` / `axiom` environment with a
  cross-referenceable `\label`. Axioms emit no `\begin{proof}`.
- **Markdown** — CommonMark-friendly web output with a top-of-page
  TOC, anchor IDs, numbered proof-step lists, and optional
  closure-hash callouts.
- **HTML** — semantic `<article class="verum-item verum-{kind}">`
  per declaration, with anchor IDs and a top-level navigation.
  Drop into a static-site generator.
- **DOT / JSON citation graph** — every declaration's citation edges
  as a Graphviz digraph (or edge-list JSON).
- **Broken-cross-reference audit** — CI gate that validates corpus
  citations and exits non-zero on any dangling reference.

## Subcommand reference

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Format aliases:

- `md` → `markdown`
- `tex` → `latex`

`--public` restricts the corpus to public-visibility declarations
only (the default emits everything reachable, including
project-internal lemmas).

`--out <PATH>` writes the rendered corpus to disk; without it the
output goes to stdout.

### `render`

Renders the entire corpus as a single document.  Markdown output
example:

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

LaTeX output for the same item:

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

HTML output emits corresponding `<article>` blocks with `id` attributes
derived from `<kind>:<name>` (Markdown normalizes non-alphanumeric
characters to `-`, LaTeX escapes underscores in `\label`, and HTML keeps
`<kind>:<name>`).

In the current CLI projection (`crates/verum_cli/src/commands/doc_render.rs`),
signatures are formatted as `<kind> <name>(...)`, `requires` / `ensures`
clauses and up to 50 proof-body lines are projected from the parsed AST,
`@framework(...)` attributes populate framework citations, and `docstring`,
`closure_hash`, and `source_line` default to empty / `None` / `1` unless
supplied on `DocItem` through the `verum_verification::doc_render` library API.

### `graph`

The citation graph: `citing → cited`.  Nodes are coloured by item
kind:

- theorem → light blue
- lemma → light green
- corollary → light yellow
- axiom → light grey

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

Pipe to Graphviz to produce SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

JSON output is an edge list — useful for custom visualisation
tooling:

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

### `check-refs`

Validates cross-references across the corpus using
`DocCorpus::validate_cross_refs`: any citation target that does not match
another corpus item is reported as broken and exits non-zero. Note that
when the CLI builds a corpus from `.vr` files, its two-pass AST collector
filters proof citations against the projected corpus allowlist; callers
that construct or deserialize `DocCorpus` directly via
`verum_verification::doc_render` can also validate arbitrary citation
lists.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

JSON output:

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

## Reproducibility envelope

Every `DocItem` carries an optional **closure hash** (`closure_hash`) —
the same hash format used by [`verum cache-closure`](/docs/tooling/incremental-cache).
When populated on rendered items, readers of the rendered paper can run:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

to check the statement against a local closure cache. The CLI's
`verum doc-render render` projection currently leaves `closure_hash`
unset (`None`); populate `DocItem.closure_hash` via
`verum_verification::doc_render` when embedding closure hashes in
rendered output.

## Citation extraction

Citation extraction runs in two passes over the parsed AST:

1. **Allowlist construction** (`build_citation_allowlist`) — collects
   the bare name of every projected `theorem`, `lemma`, `corollary`, and
   `axiom` in the corpus (subject to `--public` if enabled).
2. **AST proof walk** (`collect_proof_citations`) — visits each proof
   body across tactic positions (`apply`, `rewrite`, `exact`, `simp`,
   `auto with [...]`, `unfold`, structured `have`/`show`/`suffices`/
   `calc`/`cases` steps, and expressions), projects qualified paths to
   their final segment, filters against the corpus allowlist, and drops
   self-citations.

Because extraction operates on the typed AST rather than identifier
naming heuristics, declarations do not need special prefixes or suffixes
to appear in the citation graph.

## Visibility filtering

`--public` restricts output to declarations marked `public`.
Project-internal lemmas remain in the corpus (your IDE still sees them)
but do not appear in the published paper.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Internal helper, excluded when --public is passed.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Typical CI workflow

```bash
# Pre-merge gate: broken citations fail the build.
verum doc-render check-refs

# On release: regenerate paper artefacts.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

The release workflow can be wired into the same job that runs
`verum verify --closure-cache` so every CI run verifies the corpus
before regenerating rendered outputs.

## Cross-references

- **[Tactic catalogue](/docs/tooling/tactic-catalogue)** — reference for
  tactic combinators used inside proof bodies (the default renderer emits
  proof steps as plain code items).
- **[Incremental cache](/docs/tooling/incremental-cache)** — the
  closure-hash that powers the reproducibility envelope.
- **[Verification → proof corpora](/docs/verification/proof-corpora)**
  — corpus-level conventions (file layout, framework attribution,
  proof-honesty).
- **[Verification → proof export](/docs/verification/proof-export)**
  — export status and artifact boundaries (`verum export` currently
  enables `typed-ir` and `owl2-fs` and refuses foreign proof targets
  such as Coq, Lean, Dedukti, Agda, and Metamath before writing; use
  [native proof replay](/docs/tooling/native-proof-replay) for
  checked native proof terms).
