---
sidebar_position: 15
title: "Générateur automatique d’articles"
description: "Documentation Verum : générateur automatique d’articles."
locale: "fr"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/fr/docs/tooling/auto-paper"
---

# `verum doc-render` — Générateur automatique de documentation d’articles {#verum-doc-render-auto-paper-documentation-generator}

Un corpus Verum sert à la fois de preuve formelle et de brouillon d’article.
**`verum doc-render` fait du corpus `.vr` l’unique source de vérité** : il
parcourt chaque déclaration `theorem`, `lemma`, `corollary` et `axiom` du
projet (ou uniquement les déclarations `public` avec `--public`), projette
chaque élément dans un `DocItem` typé et émet du Markdown, du LaTeX ou du HTML
directement à partir de vos fichiers `.vr`.

## Démarrage rapide {#quick-start}

Un théorème autonome et une fonction auxiliaire exécutable dans un fichier `.vr` que `verum doc-render` projette directement en LaTeX, Markdown, HTML ou graphe de citations :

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

## Ce que vous obtenez {#what-you-get}

- **LaTeX** — brouillon d’article compatible avec les modèles arXiv / Zenodo.
  Chaque déclaration utilise l’environnement canonique
  `theorem` / `lemma` / `corollary` / `axiom` avec un `\label`
  référençable. Les axiomes n’émettent pas de `\begin{proof}`.
- **Markdown** — sortie web compatible CommonMark avec une table des matières
  en haut de page, des identifiants d’ancre, des listes numérotées d’étapes de
  preuve et des encarts optionnels pour le hachage de fermeture.
- **HTML** — un bloc sémantique `<article class="verum-item verum-{kind}">`
  par déclaration, avec des identifiants d’ancre et une navigation de premier niveau.
  Directement intégrable dans un générateur de site statique.
- **Graphe de citations DOT / JSON** — les arêtes de citation de chaque
  déclaration sous forme de graphe orienté Graphviz (ou de liste d’arêtes JSON).
- **Audit des références croisées cassées** — garde-fou CI qui valide les
  citations du corpus et se termine avec un code de sortie non nul en cas de
  référence orpheline.

## Référence des sous-commandes {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Alias de format :

- `md` → `markdown`
- `tex` → `latex`

`--public` restreint le corpus aux seules déclarations de visibilité publique
(par défaut, tout ce qui est atteignable est émis, y compris les
lemmes internes au projet).

`--out <PATH>` écrit le corpus généré sur disque ; sans cette option, la
sortie est envoyée sur stdout.

### `render` {#render}

Génère l’ensemble du corpus en un document unique. Exemple de sortie
Markdown :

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

Sortie LaTeX pour le même élément :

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

La sortie HTML émet les blocs `<article>` correspondants avec des attributs `id`
dérivés de `<kind>:<name>` (Markdown normalise les caractères non
alphanumériques en `-`, LaTeX échappe les traits de soulignement dans `\label`,
et HTML conserve `<kind>:<name>`).

Dans la projection CLI actuelle (`crates/verum_cli/src/commands/doc_render.rs`),
les signatures sont formatées en `<kind> <name>(...)`, les clauses `requires` /
`ensures` et jusqu’à 50 lignes du corps de preuve sont projetées depuis l’AST
analysé, les attributs `@framework(...)` alimentent les citations de cadre, et
`docstring`, `closure_hash` et `source_line` valent par défaut chaîne vide /
`None` / `1`, sauf s’ils sont renseignés sur `DocItem` via l’API de bibliothèque
`verum_verification::doc_render`.

### `graph` {#graph}

Le graphe de citations : `citing → cited`. Les nœuds sont colorés selon le
type d’élément :

- theorem → bleu clair
- lemma → vert clair
- corollary → jaune clair
- axiom → gris clair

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

Redirigez vers Graphviz pour produire un fichier SVG / PNG :

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

La sortie JSON est une liste d’arêtes — utile pour les outils de visualisation
personnalisés :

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

Valide les références croisées dans l’ensemble du corpus à l’aide de
`DocCorpus::validate_cross_refs` : toute cible de citation qui ne correspond à
aucun autre élément du corpus est signalée comme cassée et entraîne un code de
sortie non nul. Notez que lorsque la CLI construit un corpus à partir de
fichiers `.vr`, son collecteur AST en deux passes filtre les citations de preuve
par rapport à la liste autorisée des éléments projetés ; les appelants qui
construisent ou désérialisent directement `DocCorpus` via
`verum_verification::doc_render` peuvent également valider des listes de
citations arbitraires.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Sortie JSON :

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

## Enveloppe de reproductibilité {#reproducibility-envelope}

Chaque `DocItem` comporte un **hachage de fermeture** optionnel (`closure_hash`)
— le même format de hachage que celui utilisé par
[`verum cache-closure`](/fr/docs/tooling/incremental-cache). Lorsqu’il est
renseigné sur les éléments générés, les lecteurs de l’article peuvent exécuter :

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copié depuis l'article>" \
    --body "<copié depuis l'article>" \
    --cite framework_lurie_htt
```

pour vérifier l’énoncé auprès d’un cache de fermeture local. La projection CLI
`verum doc-render render` laisse actuellement `closure_hash` non renseigné
(`None`) ; renseignez `DocItem.closure_hash` via `verum_verification::doc_render`
lorsque vous souhaitez intégrer des hachages de fermeture dans la sortie générée.

## Extraction des citations {#citation-extraction}

L’extraction des citations s’effectue en deux passes sur l’AST analysé :

1. **Construction de la liste autorisée** (`build_citation_allowlist`) — collecte
   le nom nu de chaque `theorem`, `lemma`, `corollary` et `axiom` projeté dans
   le corpus (sous réserve de `--public` s’il est activé).
2. **Parcours AST des preuves** (`collect_proof_citations`) — parcourt chaque
   corps de preuve dans toutes les positions de tactique (`apply`, `rewrite`,
   `exact`, `simp`, `auto with [...]`, `unfold`, étapes structurées
   `have`/`show`/`suffices`/`calc`/`cases` et expressions), projette les chemins
   qualifiés sur leur dernier segment, filtre selon la liste autorisée du corpus
   et élimine les auto-citations.

Comme l’extraction opère sur l’AST typé plutôt que sur des heuristiques de
nommage d’identifiants, les déclarations n’ont besoin d’aucun préfixe ou suffixe
particulier pour apparaître dans le graphe de citations.

## Filtrage de visibilité {#visibility-filtering}

`--public` restreint la sortie aux déclarations marquées `public`. Les lemmes
internes au projet restent dans le corpus (votre IDE les voit toujours), mais
n’apparaissent pas dans l’article publié.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Auxiliaire interne, exclu lorsque --public est passé.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Flux CI typique {#typical-ci-workflow}

```bash
# Garde-fou pré-fusion : les citations cassées font échouer la construction.
verum doc-render check-refs

# Lors d'une publication : régénérer les artefacts de l'article.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Le flux de publication peut être branché dans la même tâche que celle qui exécute
`verum verify --closure-cache`, afin que chaque exécution CI vérifie le corpus
avant de régénérer les sorties rendues.

## Références croisées {#cross-references}

- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — référence
  des combinateurs de tactiques utilisés dans les corps de preuve (le générateur
  par défaut émet les étapes de preuve comme des éléments de code simples).
- **[Cache incrémental](/fr/docs/tooling/incremental-cache)** — le
  hachage de fermeture qui alimente l’enveloppe de reproductibilité.
- **[Vérification → corpus de preuves](/fr/docs/verification/proof-corpora)**
  — conventions au niveau du corpus (organisation des fichiers, attribution de cadre,
  honnêteté des preuves).
- **[Vérification → export de preuves](/fr/docs/verification/proof-export)**
  — statut d’export et frontières des artefacts (`verum export` active
  actuellement `typed-ir` et `owl2-fs` et refuse les cibles de preuve
  externes telles que Coq, Lean, Dedukti, Agda et Metamath avant toute
  écriture ; utilisez
  [rejeu natif de preuves](/fr/docs/tooling/native-proof-replay) pour les
  termes de preuve natifs vérifiés).
