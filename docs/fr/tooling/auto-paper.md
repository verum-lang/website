---
sidebar_position: 15
title: "Générateur automatique d’articles"
description: "Documentation Verum : générateur automatique d’articles."
locale: "fr"
canonicalId: "tooling/auto-paper"
canonicalSha256: "c25171b75b70b0e1"
slug: "/fr/docs/tooling/auto-paper"
---

# `verum doc-render` — Générateur automatique de documentation d’articles {#verum-doc-render-auto-paper-documentation-generator}

Un corpus Verum EST à la fois une preuve formelle ET un brouillon d’article. Avant cet outil,
un projet devait maintenir `paper.tex` en parallèle du corpus `.vr` —
deux sources de vérité, avec le risque de synchronisation manuelle entre la preuve formelle et
la prose humaine. **`verum doc-render` fait du corpus l’unique
source de vérité** : il parcourt chaque déclaration publique `@theorem` / `@lemma` /
`@corollary` / `@axiom`, la projette dans un enregistrement typé
et émet directement du Markdown / LaTeX / HTML à partir de vos fichiers `.vr`.

## Ce que vous obtenez {#what-you-get}

- **LaTeX** — brouillon d’article compatible avec les modèles arXiv / Zenodo.
  Chaque déclaration utilise l’environnement canonique
  `theorem` / `lemma` / `corollary` / `axiom` avec un `\label`
  référençable. Les axiomes n’émettent pas de `\begin{proof}`.
- **Markdown** — sortie web compatible CommonMark avec une table des matières
  en haut de page, des identifiants d’ancre, des listes numérotées d’étapes de preuve et
  des encarts en ligne pour le hachage de fermeture.
- **HTML** — un bloc sémantique `<article class="verum-item verum-{kind}">`
  par déclaration, avec des identifiants d’ancre et une navigation de premier niveau.
  Directement intégrable dans un générateur de site statique.
- **Graphe de citations DOT / JSON** — la fermeture transitive des citations
  de chaque théorème sous forme de graphe orienté Graphviz (ou de liste d’arêtes JSON).
- **Audit des références croisées cassées** — garde-fou CI qui échoue avec un code de sortie non nul sur
  toute cible `apply X;` / `\ref{X}` orpheline.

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

**Cites:** [`yoneda_lemma`](#ref:yoneda_lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Sortie LaTeX pour le même élément :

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

La sortie HTML fournit les blocs `<article>` correspondants avec des
identifiants d’ancre alignés sur les `\label` LaTeX et les ancres Markdown —
**des références croisées stables fonctionnent dans les trois formats**.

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

Audite les citations cassées : chaque `apply X;` dans un corps de preuve dont le
`X` ne se résout vers aucun autre élément du corpus est une référence
orpheline. Adapté à la CI : code de sortie non nul dès qu’une citation est cassée.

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

Chaque énoncé généré comporte un **hachage de fermeture** optionnel —
le même hachage que celui utilisé par le cache
[`cache-closure`](/fr/docs/tooling/incremental-cache).
Les lecteurs de l’article généré peuvent exécuter :

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copié depuis l'article>" \
    --body "<copié depuis l'article>" \
    --cite framework_lurie_htt
```

…afin de confirmer que l’énoncé qu’ils lisent est bien celui qui
a été vérifié par le noyau. Cela élimine le risque de double source LaTeX / Verum :
aucune dérive n’est possible entre l’affirmation générée
et l’artefact du noyau, car les deux proviennent de la même empreinte.

## Extraction des citations {#citation-extraction}

Le générateur extrait les citations des corps de preuve par correspondance
de forme de nom :

- Identifiants se terminant par `_lemma`, `_thm`, `_theorem`, `_axiom`.
- Identifiants commençant par `lemma_`, `thm_`.

Les faux négatifs sont acceptables (le graphe de citations sous-compte
plutôt qu’il ne sur-compte). Les faux positifs apparaissent comme des références cassées
dans le validateur (noms non résolus). Cela signifie que la convention consistant à
*nommer vos lemmes avec un suffixe ou un préfixe reconnaissable* mérite
d’être suivie — vos preuves s’auto-documentent ainsi d’elles-mêmes.

## Filtrage de visibilité {#visibility-filtering}

`--public` est l’option de production la plus courante : elle restreint
la sortie aux déclarations marquées `public`. Les lemmes internes au projet
restent dans le corpus (votre IDE les voit toujours), mais n’apparaissent pas
dans l’article publié.

```verum
public theorem yoneda_full_faithful(...)
    ensures /* ... */
    proof by /* ... */;

// Auxiliaire interne, non exporté vers le brouillon d'article.
lemma yoneda_internal_step(...)
    ensures /* ... */
    proof by /* ... */;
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
`verum verify --closure-cache`, afin que chaque exécution CI produise un
brouillon d’article revérifié.

## Références croisées {#cross-references}

- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — chaque
  combinateur porte un `doc_anchor` stable ; le générateur les utilise
  pour créer des hyperliens stables entre formats lorsque les étapes de preuve sont
  intégrées.
- **[Cache incrémental](/fr/docs/tooling/incremental-cache)** — le
  hachage de fermeture qui alimente l’enveloppe de reproductibilité.
- **[Vérification → corpus de preuves](/fr/docs/verification/proof-corpora)**
  — conventions au niveau du corpus (organisation des fichiers, attribution de cadre,
  honnêteté des preuves).
- **[Vérification → export de preuves](/fr/docs/verification/proof-export)**
  — pipeline d’export orthogonal (certificats d’énoncés seuls pour
  Coq / Lean / Dedukti / Metamath).
