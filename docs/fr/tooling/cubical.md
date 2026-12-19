---
sidebar_position: 22
title: "Catalogue cubique / HoTT"
description: "Documentation Verum : catalogue cubique / HoTT."
locale: "fr"
canonicalId: "tooling/cubical"
canonicalSha256: "07feac1cecf44043"
slug: "/fr/docs/tooling/cubical"
---

# `verum cubical` — Catalogue des primitives de théorie des types cubique et HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum est neutre vis-à-vis des fondements : logique classique, théorie des types cubique
et HoTT coexistent sous des options par corpus. Cette page couvre
l’**inventaire typé des primitives** pour la couche cubique / HoTT —
les briques de base que le noyau vérifie et que les preuves citent
lorsqu’elles ont besoin de l’induction de chemins, du transport, du collage ou de l’univalence.

## Modèle mental {#mental-model}

La théorie des types cubique remplace l’égalité propositionnelle par des **chemins
typés**. Un chemin entre `x` et `y` dans `A` est un objet typé de
type `Path A x y`. Les fonctions agissent fonctoriellement sur les chemins (`ap`),
les chemins peuvent être inversés (`sym`) et composés (`trans`), et un
éliminateur universel (`J` / induction de chemins) permet de ramener des
motifs arbitraires sur les chemins au cas réflexif.

Par-dessus les chemins, la couche cubique ajoute :

- **Transport** (`transp` / `coe` / `subst`) — déplacer des termes le long d’une
  ligne de types. Primitive computationnelle fondamentale.
- **Composition** (`hcomp` / `comp`) — remplir le cube ; la
  structure de fibrance de Kan qui garantit un bon comportement computationnel
  des chemins.
- **Collage (`Glue`)** (`Glue` / `unglue`) — recoller des types partiels le long d’une face.
  C’est la primitive qui rend **l’univalence constructive**.
- **Univalence** (`ua : Equiv A B → Path U A B`) — les types équivalents
  sont égaux (dans `U`). Dérivable constructivement à partir de `Glue`.

Verum fournit ces éléments sous forme d’un unique catalogue typé ; l’IDE, la documentation et la CI
consomment tous les mêmes données.

## Référence des sous-commandes {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Liste chaque entrée du catalogue avec un résumé sémantique d’une ligne.
`--category` filtre par groupe conceptuel ; les valeurs valides sont
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ──────────────  ──────────────  ──────────────────────────────
  path           identity       Typed equality.  ...
  refl           identity       Reflexivity.  ...
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.
  ap             path_ops       Functorial action on paths.
  apd            path_ops       Dependent functorial action.
  j_rule         induction      Path induction.  Eliminator for `Path`.
  transp         transport      Transport along a line of types.
  coe            transport      Coerce a term across a path of types.
  subst          transport      Substitute along a path.
  hcomp          composition    Homogeneous composition (CCHM).
  comp           composition    Heterogeneous composition.
  glue           glue           Glue at face — univalence-enabling.
  unglue         glue           Destructor for glue terms.
  equiv          universe       Type of typed equivalences.
  univalence     universe       Equivalence → path on the universe.
  path_over      identity       Heterogeneous path over a base path.
```

### `explain` {#explain}

Documentation structurée complète pour une seule primitive : signature, sémantique,
exemple canonique, règles de calcul auxquelles elle participe et une
ancre de documentation stable.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Alias : `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe`, etc. Les noms inconnus
produisent un code de sortie non nul.

### `rules` {#rules}

L’inventaire complet des règles de calcul — chaque règle de réduction documentée
par le catalogue. La V0 embarque **30 règles canoniques** couvrant
l’identité (path-refl, path-J), les opérations sur les chemins (sym-refl,
trans-assoc, ap-trans, apd-refl), le transport (transp-fill,
coe-uncurry, subst-refl), la composition (hcomp-id-when-empty-system,
comp-collapses-to-hcomp), le collage (glue-on-true-face, unglue-glue),
l’équivalence (equiv-id, equiv-trans, equiv-sym) et l’univalence
(ua-id, ua-trans, ua-sym, ua-unique).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Analyse et valide une formule de face CCHM — les conditions aux limites
qui pilotent `hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

L’analyseur syntaxique accepte la grammaire Unicode canonique (`∧` / `∨` /
`⊤` / `⊥`) et les variantes ASCII (`/\` / `\/` / `top` / `bot` /
`and` / `or`). Priorité : `∧` lie plus fortement que `∨` ; les parenthèses
surchargent la priorité. Constantes : `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

La sortie JSON fournit l’AST analysé, le rendu canonique et les variables
libres — utile pour les intégrations IDE qui doivent inspecter
par programme la structure des bords du cube.

## Les 17 primitives canoniques {#the-17-canonical-primitives}

### Identité (3) {#identity-3}

- **`path`** — égalité typée. `Path A x y` est le type des chemins
  de `x` vers `y` dans `A`.
- **`path_over`** — chemin hétérogène au-dessus d’un chemin de base. Utilisé dans la
  fonctorialité dépendante.
- **`refl`** — réflexivité. `refl A x : Path A x x`.

### Opérations sur les chemins (4) {#path-operations-4}

- **`sym`** — symétrie des chemins. Involutive : `sym (sym p) ≡ p`.
- **`trans`** — concaténation des chemins. Associative ; l’élément neutre à gauche et à droite
  est `refl`.
- **`ap`** — action fonctorielle sur les chemins.
- **`apd`** — action fonctorielle dépendante.

### Induction (1) {#induction-1}

- **`j_rule`** (alias : `j`, `path_induction`) — la règle J.
  Induction de chemins ; réduit l’éliminateur sur `refl` au cas de
  base.

### Transport (3) {#transport-3}

- **`transp`** (alias : `transport`) — transport le long d’une ligne de
  types. Primitive HoTT.
- **`coe`** (alias : `coercion`) — coercition le long d’un chemin. Définissable
  comme `transp`.
- **`subst`** — substitution le long d’un chemin.

### Composition (2) {#composition-2}

- **`hcomp`** — composition homogène. Primitive CCHM qui
  pilote la fibrance de Kan.
- **`comp`** — composition hétérogène. Généralisation de
  `hcomp` sur une ligne de types variable.

### Collage (2) {#glue-2}

- **`glue`** — recoller des types partiels le long d’une face. La
  primitive qui rend l’univalence possible.
- **`unglue`** — destructeur pour les termes recollés (`glue`).

### Univers (2) {#universe-2}

- **`equiv`** — type des équivalences typées.
- **`univalence`** (alias : `ua`) — `Equiv A B → Path U A B`.
  Dérivable constructivement à partir de `Glue`. `ua-unique` impose
  l’unicité à un chemin canonique près.

## Limites d’implémentation {#implementation-boundaries}

La CLI expose le catalogue des primitives, les règles de calcul nommées et un
analyseur de formules de face avec syntaxe Unicode et ASCII, priorités, parenthèses
et suivi des variables libres. Analyser et afficher une face ne certifie pas une
preuve cubique.

Les utilisateurs de la bibliothèque peuvent employer `FaceFormula::lower_scoped` depuis
`verum_verification::cubical` pour vérifier une portée de dimensions explicite et abaisser
vers l’algèbre de faces canonique du noyau. Les dimensions inconnues sont rejetées
avant la simplification. La normalisation préserve la distinction entre les
deux faces d’extrémité et l’intervalle entier.

Le noyau nommé prend en charge le transport ordinaire sur les chemins et la formation de chemins
dépendants. Il refuse `HComp`, `Glue` et l’élimination inductive supérieure tant que
leurs jugements de bord et de cohérence respectifs ne sont pas implémentés. Les règles
mathématiques du catalogue décrivent ces opérations ; elles ne prouvent pas
que chaque opération est implémentée. Voir
[les limites des preuves cubiques](/fr/docs/verification/cubical-hott#computational-univalence).

## Utilisation en CI {#ci-usage}

Figez la forme du catalogue afin que tout futur commit qui ajoute ou
supprime une primitive sans mettre à jour les consommateurs en aval échoue :

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^30$'
```

## Références croisées {#cross-references}

- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — la
  surface de combinateurs qui pilote les corps de preuve ; les primitives cubiques
  sont les opérations au niveau du noyau manipulées par les tactiques.
- **[Vérification → cubical-hott](/fr/docs/verification/cubical-hott)**
  — l’intégration côté vérification : comment les primitives cubiques
  participent à `@verify(formal)`.
- **[Générateur automatique d’articles](/fr/docs/tooling/auto-paper)** — le
  `doc_anchor` de chaque primitive est consommé pour des hyperliens stables entre
  formats dans les articles générés.
- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — l’interface
  où vous citerez `transp`, `J`, `glue`, etc. dans un
  corps de preuve.
