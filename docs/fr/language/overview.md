---
sidebar_position: 1
title: "Vue d’ensemble du langage"
description: "La carte de la surface du langage Verum — lexique, types, effets, mémoire, et plus encore."
locale: "fr"
canonicalId: "language/overview"
canonicalSha256: "b7fe269e657952b3"
slug: "/fr/docs/language/overview"
---

# Référence du langage — Vue d’ensemble {#language-reference-overview}

Cette section constitue la **description normative** de la surface du langage
Verum. Lorsque cette section et la [référence de la grammaire](/fr/docs/reference/grammar-ebnf)
divergent, la grammaire fait foi — mais elles ne doivent pas diverger. Tout ce
qui est documenté ici possède une production dans la grammaire.

Si vous souhaitez un tour d’horizon rapide, lisez [Démarrage → Visite guidée](/fr/docs/getting-started/tour).
Si vous voulez comprendre la mécanique derrière une fonctionnalité, vous êtes
au bon endroit.

## Les couches concentriques du langage {#the-concentric-layers-of-the-language}

La syntaxe concrète de Verum s’empile en six couches conceptuelles. Chaque
couche est indépendante, et chaque couche ajoute une sorte de sens précise.

| Couche | Nom                         | Formes représentatives                                     |
|--------|-----------------------------|------------------------------------------------------------|
| **6**  | DSL de preuve               | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`   |
| **5**  | Méta                        | `meta fn`, `quote { … }`, `@`-macros, `@cfg`, épissures    |
| **4**  | Contextes & Capacités       | `using [...]`, `with [...]`, `throws`, `@verify`           |
| **3**  | Mémoire                     | `&T`, `&checked T`, `&unsafe T`, CBGR                      |
| **2**  | Types                       | raffinement, dépendants, protocole, HKT, génériques        |
| **1**  | Expressions                 | flux de contrôle, filtrage par motif, fermetures, compréhensions |
| **0**  | Lexicale                    | littéraux, identifiants, opérateurs, 3 mots-clés réservés  |

```mermaid
flowchart BT
    L0["Couche 0 — Lexicale<br/><i>littéraux · identifiants · 3 mots-clés réservés</i>"]
    L1["Couche 1 — Expressions<br/><i>flux de contrôle · filtrage par motif · fermetures</i>"]
    L2["Couche 2 — Types<br/><i>raffinement · dépendants · protocole · HKT</i>"]
    L3["Couche 3 — Mémoire<br/><i>&T · &checked T · &unsafe T · CBGR</i>"]
    L4["Couche 4 — Contextes & Capacités<br/><i>using · with · throws · @verify</i>"]
    L5["Couche 5 — Méta<br/><i>meta fn · quote · @-macros · @cfg</i>"]
    L6["Couche 6 — DSL de preuve<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Vous pouvez écrire du Verum à n’importe quelle couche. Les couches 0–1 seules
vous offrent un langage système épuré orienté expressions. Ajoutez la
couche 2 pour des types plus forts. Ajoutez la couche 4 pour des exigences de
contexte et des capacités explicites. Les deux couches supérieures sont
optionnelles — vous ne payez que pour ce que vous utilisez.

## Pages de cette section {#pages-in-this-section}

### Structure lexicale et syntaxique {#lexical-syntactic-structure}

- **[Syntaxe](/fr/docs/language/syntax)** — la forme lexicale et syntaxique
  d’un programme Verum. Mots-clés, littéraux, opérateurs, éléments de premier
  niveau.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#`, et environ 40 autres étiquettes avec validation à la
  compilation.

### Le système de types {#the-type-system}

- **[Types](/fr/docs/language/types)** — la grammaire des types : primitifs,
  enregistrements, variantes, tuples, fonctions, génériques.
- **[Types de raffinement](/fr/docs/language/refinement-types)** — sous-typage
  par prédicats, vérifié par SMT à la compilation.
- **[Types dépendants](/fr/docs/language/dependent-types)** — Σ, Π, types de
  chemins, raffinements d’indices, génériques dépendants de valeurs.
- **[Linéarité](/fr/docs/language/linearity)** — types `linear` et `affine`
  pour des ressources utilisées exactement une fois / au plus une fois,
  appliqués à la compilation sans coût à l’exécution.
- **[Univers](/fr/docs/language/universes)** — la hiérarchie `Type(n)` /
  `Prop`, irrelevance des preuves, polymorphisme d’univers, arithmétique de
  niveaux (`max`, `imax`).
- **[Polymorphisme de lignes](/fr/docs/language/row-polymorphism)** — les
  types enregistrement ouverts `{ x: Int | r }` sont analysés syntaxiquement
  aujourd’hui mais ne contraignent pas encore ; le prédicat « lacks » et
  l’éclatement par barre verticale ne sont pas implémentés. Lisez le tableau
  d’état avant de vous appuyer dessus.
- **[Types tenseurs](/fr/docs/language/tensor-types)** — tableaux
  multidimensionnels typés par forme (`Tensor<Float32, [3, H, W]>`) avec
  vérification de forme à la compilation et zéro surcoût à l’exécution pour
  la forme.
- **[Protocoles](/fr/docs/language/protocols)** — les interfaces de Verum.
  Méthodes, types associés, GAT, spécialisation, bornes négatives.
- **[Génériques](/fr/docs/language/generics)** — paramètres de type, bornes,
  annotations de sorte, fonctions de rang 2, HKT, polymorphisme d’univers.
- **[Propriétés de types](/fr/docs/language/type-properties)** — métadonnées
  de type à la compilation : `T.size`, `T.alignment`, `T.name`.
- **[Types de capacités](/fr/docs/language/capability-types)** —
  `Database with [Read]`, atténuation du contrôle d’accès au niveau du type.

### Organisation du code {#code-organisation}

- **[Fonctions](/fr/docs/language/functions)** — définitions, modificateurs
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), générateurs (`fn*`),
  `throws`, `using`, `where ensures`.
- **[Motifs](/fr/docs/language/patterns)** — la grammaire complète des
  motifs. Littéraux, jokers, variantes, enregistrements, tranches,
  intervalles, tests de type `is`, motifs ou/et, motifs gardés.
- **[Motifs actifs](/fr/docs/language/active-patterns)** — filtres de motifs
  définis par l’utilisateur : total `Even()`, paramétré `InRange(0, 100)()`,
  partiel `ParseInt()(n)`.
- **[Déstructuration](/fr/docs/language/destructuring)** — motifs à gauche de
  `let`, affectation, paramètres ; `let else`, chaînes `if-let`.
- **[Compréhensions](/fr/docs/language/comprehensions)** — liste, flux,
  table, ensemble, générateur. Syntaxe unifiée des clauses.
- **[Quantificateurs](/fr/docs/language/quantifiers)** — expressions `forall`
  et `exists` pour les spécifications et les preuves.
- **[Comotifs & Coinduction](/fr/docs/language/copatterns)** — fonctions
  `cofix`, données infinies par observations, productivité.

### Mémoire {#memory}

- **[Modèle mémoire](/fr/docs/language/memory-model)** — possession,
  déplacements, emprunts, durées de vie, étiquettes de génération.
- **[Références](/fr/docs/language/references)** — le système de références à
  trois niveaux `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/fr/docs/language/cbgr)** — CBGR (références générationnelles à
  capacités) : la machinerie d’exécution derrière le niveau 0.

### Modules & contextes {#modules-contexts}

- **[Modules](/fr/docs/language/modules)** — `mount`, niveaux de visibilité,
  cohérence, cogs.
- **[Système de contextes](/fr/docs/language/context-system)** — injection de
  dépendances `using [...]` ; contextes négatifs, conditionnels, transformés,
  nommés ; groupes de contextes.

### Calcul {#computation}

- **[Asynchronisme & Concurrence](/fr/docs/language/async-concurrency)** —
  `async` / `await`, `select`, `nursery`, `spawn`, `yield`, `for await`,
  combinateurs de flux, concurrence structurée.
- **[Gestion des erreurs](/fr/docs/language/error-handling)** — `Result`,
  `throws` typé, `try`/`recover`/`finally`, `defer` / `errdefer`, `let else`.
- **[Métaprogrammation](/fr/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, épissure à N étapes, arbres de jetons, macros définies par
  l’utilisateur via le préfixe `@`.
- **[DSL de preuve](/fr/docs/language/proof-dsl)** — théorèmes, lemmes,
  tactiques, preuves calculatoires, `by auto` / `by smt`.

### Frontières {#boundaries}

- **[Attributs](/fr/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize`, et le vocabulaire complet des attributs.
- **[FFI](/fr/docs/language/ffi)** — blocs `extern "C"`, `ffi { ... }` avec
  effets mémoire, sûreté des fils d’exécution, protocoles d’erreur, possession.

## Relier les pages à la grammaire {#relating-pages-to-grammar}

Chaque page de cette section est associée à une ou plusieurs productions de la
grammaire. Pour un accès rapide :

| Fonctionnalité                        | Page                        | Section de la grammaire          |
|---------------------------------------|-----------------------------|----------------------------------|
| Couche lexicale                       | Syntaxe, Littéraux étiquetés | §1 (grammaire lexicale)          |
| Types de base                         | Types                       | §2.3, 2.8                        |
| Prédicats de raffinement              | Types de raffinement        | §2.3 (type_refinement)           |
| Types Σ / Π / de chemins              | Types dépendants            | §2.3 (sigma_bindings, path_type, pi_type) |
| Linéarité (`linear`, `affine`)        | Linéarité                   | §2.4 (linearity_qualifier)       |
| Hiérarchie des univers                | Univers                     | §2.7 (universe_type, universe_level_expr) |
| Polymorphisme de lignes               | Polymorphisme de lignes     | §2.5 (record_type, row_extension) |
| Types tenseurs                        | Types tenseurs              | §2.7 (tensor_type_expr)          |
| Protocoles                            | Protocoles                  | §2.5 + 2.18                      |
| Génériques, bornes                    | Génériques                  | §2.4 + 2.4.x                     |
| `T with [Read]`                       | Types de capacités          | §2.8 (capability_type)           |
| Fonctions                             | Fonctions                   | §2.4                             |
| Grammaire des motifs                  | Motifs                      | §2.14                            |
| Motifs actifs                         | Motifs actifs               | §2.14 + 2.14.1                   |
| `forall` / `exists`                   | Quantificateurs             | §2.19.9                          |
| Compréhensions & flux                 | Compréhensions              | §2.10, 2.11                      |
| Comotifs                              | Comotifs                    | §2.4 (copattern_body)            |
| Références à trois niveaux            | Références, CBGR            | §2.8 (managed/checked/unsafe ref)|
| Modules et visibilité                 | Modules                     | §2.1, 2.2                        |
| Système de contextes                  | Système de contextes        | §2.4, 2.6                        |
| Asynchronisme, nursery, select        | Asynchronisme & Concurrence | §2.12.1, 2.12.2, 2.12.3          |
| `try` / `recover` / `finally`         | Gestion des erreurs         | §2.12.1, 2.13                    |
| `meta fn`, `quote`, épissures         | Métaprogrammation           | §2.4, 2.12.0.1, 2.16             |
| Théorèmes, tactiques, calc            | DSL de preuve               | §2.19                            |
| `@derive`, `@verify`, etc.            | Attributs                   | §2.1 (attribute_item)            |
| FFI                                   | FFI                         | §2.7                             |

## Vocabulaire de base {#core-vocabulary}

| Terme               | Signification                                                                                               |
|---------------------|-------------------------------------------------------------------------------------------------------------|
| **Élément**         | Déclaration de premier niveau : fonction, type, implement, const, module, contexte, protocole, FFI, implémentation d’attribut. |
| **Raffinement**     | Prédicat attaché à un type. Toute valeur du type doit le satisfaire ; vérifié par SMT à la compilation.      |
| **Protocole**       | Une interface : un ensemble de signatures de méthodes et de types associés. Implémenté avec `implement ... for ...`. |
| **Contexte**        | Une capacité typée injectée dans une fonction via `using [...]`. Explicite ; aucune variable globale cachée. |
| **Capacité**        | Une permission au niveau du type : `T with [Read, Write]` restreint ce qui peut être fait avec `T`.          |
| **Cog**             | Un paquet — une unité distribuable de code Verum accompagnée d’un manifeste `verum.toml`.                   |
| **Niveau**          | Un palier dans le modèle de références à trois niveaux : `&T` (Niveau 0), `&checked T` (Niveau 1), `&unsafe T` (Niveau 2). |
| **CBGR**            | CBGR (références générationnelles à capacités) — le mécanisme de sûreté mémoire par défaut. 1,2–1,7 ns par vérification (vérifié sur une machine chargée, donc un plancher ; cible ≤ 15 ns). |
| **VBC**             | VBC (Verum Bytecode) — la représentation intermédiaire unifiée du langage, interprétée ou compilée en code natif via LLVM. |
| **Étape (Stage)**   | Palier de métaprogrammation : 0 = exécution, 1 = premier méta, N = méta-méta-… Chaque `quote` cible l’étape N − 1. |
| **Axiome de cadre** | Un résultat externe postulé via `@framework(identifier, "citation")`. Chaque utilisation apparaît dans `verum audit --framework-axioms` — aucun axiome caché. |
| **Noyau (Kernel)**  | `verum_kernel` — le vérificateur de confiance de style LCF. Chaque tactique, moteur SMT et étape d’élaboration produit un terme de preuve que le noyau revérifie. **L’unique composant de la base de confiance de Verum** en dehors de la chaîne d’outils Rust et des axiomes enregistrés. |
| **TCB**             | Base de confiance (Trusted Computing Base) — l’ensemble des composants dont les bogues peuvent faire accepter des théorèmes faux. Pour Verum : chaîne d’outils Rust + `verum_kernel` + axiomes de cadre enregistrés. Énumérable par `verum audit --framework-axioms`. |

## Conventions de lecture {#reading-conventions}

- Les blocs délimités `verum` sont illustratifs — certains peuvent élider des
  clauses de contexte ou des raffinements par souci de clarté. Les exemples
  complets sont marqués `// complete` dans le commentaire du code.
- Les extraits de grammaire (en EBNF) sont des fragments textuels de la [référence de la grammaire](/fr/docs/reference/grammar-ebnf).
- `→` indique le sens de la compilation ou de l’évaluation.
- `⊢` indique un jugement de vérification de types.
- Les annotations de couche `(couche 2)` sur une fonctionnalité indiquent à
  quel endroit de la pile à six couches elle réside.

## Trois façons d’aborder cette section {#three-ways-to-enter-the-section}

- **Lecteur orienté systèmes** : commencez par
  **[Syntaxe](/fr/docs/language/syntax)** → **[Types](/fr/docs/language/types)**
  → **[Modèle mémoire](/fr/docs/language/memory-model)** → **[Références](/fr/docs/language/references)**.
- **Lecteur orienté théorie des types** : commencez par
  **[Types](/fr/docs/language/types)** → **[Types de raffinement](/fr/docs/language/refinement-types)**
  → **[Types dépendants](/fr/docs/language/dependent-types)** → **[DSL de preuve](/fr/docs/language/proof-dsl)**.
- **Lecteur orienté concurrence** : commencez par
  **[Asynchronisme & Concurrence](/fr/docs/language/async-concurrency)** →
  **[Système de contextes](/fr/docs/language/context-system)** →
  **[Comotifs & Coinduction](/fr/docs/language/copatterns)**.

Les pages se renvoient les unes aux autres ; il n’existe pas d’ordre linéaire strict.

## Un programme minimal bien formé par couche {#a-smallest-well-formed-program-per-layer}

### Couches 0–1 uniquement — une expression {#layer-0-1-only-an-expression}

```verum
fn main() {
    print("hello, world");
}
```

`print` est une fonction intégrée qui ne requiert pas de contexte ; les effets
définis par l’utilisateur (Database, Logger, Clock, …) apparaîtraient dans des
clauses `using [...]` — voir la couche 4 ci-dessous.

### Ajouter la couche 2 — types raffinés {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Ajouter la couche 3 — références {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Ajouter la couche 4 — effets {#add-layer-4-effects}

```verum
fn read_config(path: &Path) -> IoResult<Config>
    using [FileSystem]
    where throws(IoError)
{
    let text = fs.read_to_string(path)?;
    Config.parse(&text)
}
```

### Ajouter la couche 5 — méta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream {
    let fields = @type_fields<T>();
    quote {
        implement Serialize for $T {
            fn write(&self, out: &mut Writer) {
                $[for f in fields { out.write(self.${f.name}); }]
            }
        }
    }
}
```

### Ajouter la couche 6 — preuve {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Tout programme — de `print("hi")` à un registre certifié — est la
composition d’un sous-ensemble de ces six couches. Maîtrisez-les dans
n’importe quel ordre ; revenez aux autres lorsque le problème l’exige.

## Prêt ? {#ready}

Commencez par **[Syntaxe](/fr/docs/language/syntax)**.