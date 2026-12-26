---
sidebar_position: 1
title: "Vue d’ensemble du langage"
description: "La carte de la surface du langage Verum — structure lexicale, types, mémoire, contextes, propriétés computationnelles, métaprogrammation et preuves."
locale: "fr"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/fr/docs/language/overview"
---

# Référence du langage — Vue d’ensemble {#language-reference-overview}

Cette section constitue la **description normative** de la surface du
langage Verum. En cas de divergence entre cette section et la
[référence de la grammaire](/fr/docs/reference/grammar-ebnf), la grammaire
fait foi — tout ce qui est documenté ici correspond à une production de
la grammaire.

Si vous découvrez Verum, lisez
**[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)**
pour une carte comparative en 5 minutes des principaux changements de
paradigme, ou suivez la visite guidée pratique
**[Premiers pas → Visite guidée](/fr/docs/getting-started/tour)**.
Revenez ici dès que vous souhaitez connaître les règles exactes derrière
une fonctionnalité.

## Les sept couches concentriques du langage {#the-seven-concentric-layers-of-the-language}

La syntaxe concrète de Verum s’empile en **sept** couches conceptuelles
(de la couche 0 à la couche 6). Chaque couche est orthogonale, et chaque
couche ajoute une sorte de signification précise.

| Couche | Nom | Formes représentatives |
|--------|-----|------------------------|
| **6** | DSL de preuve | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | Méta | `meta fn`, `quote { … }`, macros `@`, `@cfg`, insertions (`splices`) |
| **4** | Contextes, propriétés et capacités | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | Mémoire | copie par valeur par défaut, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | Types | types de raffinement, dépendants, protocole, HKT, génériques |
| **1** | Expressions | flux de contrôle, filtrage par motif, fermetures, compréhensions |
| **0** | Lexicale | littéraux, identificateurs, opérateurs, 3 mots-clés réservés principaux |

```mermaid
flowchart BT
    L0["Couche 0 — Lexicale<br/><i>littéraux · identificateurs · 3 mots-clés réservés principaux</i>"]
    L1["Couche 1 — Expressions<br/><i>flux de contrôle · filtrage par motif · fermetures</i>"]
    L2["Couche 2 — Types<br/><i>raffinement · dépendant · protocole · HKT</i>"]
    L3["Couche 3 — Mémoire<br/><i>copie par valeur · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Couche 4 — Contextes, propriétés et capacités<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Couche 5 — Méta<br/><i>meta fn · quote · macros-@ · @cfg</i>"]
    L6["Couche 6 — DSL de preuve<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Vous pouvez écrire du Verum productif à n’importe quelle couche. Les
couches 0–1 vous offrent un langage système orienté expressions, épuré,
avec copie par valeur par défaut et sans lutte contre le vérificateur
d’emprunts dès le premier jour. Ajoutez la couche 2 pour des invariants
plus forts, la couche 3 pour un contrôle des références à coût nul et
les ressources `affine`/`linear`, et la couche 4 pour l’injection de
dépendances explicite à l’exécution (`using [...]`) et l’atténuation de
capacités (`with [...]`). Les couches 5–6 sont optionnelles — vous ne
payez que pour ce que vous utilisez.

## Choisir la bonne abstraction {#choosing-the-right-abstraction}

| Besoin | Construction | Exemple de syntaxe |
|---|---|---|
| Champs de données nommés (struct) | Type enregistrement | `type User is { id: Int, name: Text };` |
| Ensemble fermé d’alternatives (enum / ADT) | Type somme | `type State is Idle \| Running(Int);` |
| Enveloppe de domaine distincte à coût nul | Newtype | `type UserId is (Int);` |
| Valeur contrainte par un prédicat | Type de raffinement | `type Port is Int { self >= 1 && self <= 65535 };` |
| Ressource ne pouvant être ni dupliquée ni abandonnée silencieusement | Type `affine` / `linear` | `type affine FileHandle is { fd: Int };` |
| Contrat de comportement polymorphe | Protocole | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Injection de dépendances à l’exécution (simulable, à portée définie) | Contexte + `using` / `provide` | `fn load() using [Database, Logger]` |
| Atténuation de méthodes ou d’autorité à la compilation | Restriction de capacités | `conn: Connection with [Read]` |

:::info{title="Contextes vs propriétés computationnelles (aucun effet algébrique)"}
Verum sépare intentionnellement l’**injection de dépendances à l’exécution**
du **suivi des effets de bord à la compilation**, et n’utilise **pas**
d’effet algébrique :

| Mécanisme | Syntaxe | Ce qu’il modélise | Phase |
|-----------|---------|-------------------|-------|
| **Système de contextes** | `context`, `provide`, `using [...]` | Dépendances d’exécution permutables (`Database`, `Logger`, `FileSystem`, `Clock`) | Exécution (DI explicite) |
| **Propriétés computationnelles** | Inférées automatiquement (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …) ; vérifiées par `pure fn` | Effets de bord observés dans le corps d’une fonction et ses appelés | Compilation (`0 ns`) |

Ne confondez jamais les deux : `using [...]` énumère *les services qui
doivent être fournis à l’exécution*, tandis que les propriétés
computationnelles décrivent *les opérations que le compilateur infère
qu’une fonction effectue*.
:::

## Pages de cette section {#pages-in-this-section}

### Structure lexicale et syntaxique {#lexical-syntactic-structure}

- **[Syntaxe](/fr/docs/language/syntax)** — la forme lexicale et
  syntaxique d’un programme Verum : mots-clés, littéraux, opérateurs,
  chemins, contrats et éléments de premier niveau.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` et autres étiquettes avec validation grammaticale à la
  compilation.

### Le système de types {#the-type-system}

- **[Types](/fr/docs/language/types)** — grammaire unifiée `type ... is` :
  types primitifs, types enregistrement, variantes, tuples, tableaux,
  tranches, fonctions, génériques et types de capacités.
- **[Types de raffinement](/fr/docs/language/refinement-types)** —
  sous-typage par prédicats, vérifié par SMT à la compilation.
- **[Types dépendants](/fr/docs/language/dependent-types)** — types Σ,
  paramètres de fonction dépendants, types de chemins cubiques et
  familles de types indexées par des valeurs.
- **[Linéarité](/fr/docs/language/linearity)** — types `linear` et
  `affine` pour les ressources utilisées exactement une fois et au plus
  une fois, appliqués à la compilation à coût nul à l’exécution.
- **[Univers](/fr/docs/language/universes)** — la hiérarchie
  `Type(n)` / `Prop`, non-pertinence des preuves, polymorphisme
  d’univers et arithmétique de niveaux (`max`).
- **[Polymorphisme de rangées](/fr/docs/language/row-polymorphism)** —
  types enregistrement ouverts `{ x: Int | r }` et limites actuelles
  d’implémentation.
- **[Types tenseurs](/fr/docs/language/tensor-types)** — tenseurs CPU
  typés par forme (`tensor<3, 224, 224> Float32`) avec vérification de
  forme et de diffusion à la compilation, parallèlement aux
  `Tensor<Float32>` à forme dynamique à l’exécution dans `core.math.tensor`.
- **[Protocoles](/fr/docs/language/protocols)** — les interfaces de
  Verum : méthodes, types associés, GAT, spécialisation et bornes
  négatives.
- **[Génériques](/fr/docs/language/generics)** — paramètres de type,
  bornes, annotations de sorte (*kind*), fonctions de rang 2, HKT et
  polymorphisme d’univers.
- **[Propriétés de types](/fr/docs/language/type-properties)** —
  métadonnées de type à la compilation : `T.size`, `T.alignment`,
  `T.stride`, `T.name`.
- **[Types de capacités](/fr/docs/language/capability-types)** —
  `Database with [Read]`, atténuation du contrôle d’accès au niveau du
  type.

### Organisation du code {#code-organisation}

- **[Fonctions](/fr/docs/language/functions)** — définitions,
  modificateurs (`pure`, `meta`, `async`, `cofix`, `unsafe`), propriétés
  computationnelles, générateurs (`fn*`), `throws(...)`, `using [...]` et
  clauses de contrat (`requires`, `ensures`, `where ensures`).
- **[Motifs](/fr/docs/language/patterns)** — la grammaire complète des
  motifs : littéraux, jokers, variantes, enregistrements, tranches,
  intervalles, tests de type `is`, motifs disjonctifs/conjonctifs et
  motifs gardés.
- **[Motifs actifs](/fr/docs/language/active-patterns)** — filtres de
  motifs définis par l’utilisateur : totaux `Even()`, paramétrés
  `InRange(0, 100)()`, partiels `ParseInt()(n)`.
- **[Déstructuration](/fr/docs/language/destructuring)** — motifs à
  gauche de `let`, affectation et paramètres ; `let else` et chaînes
  `if let`.
- **[Compréhensions](/fr/docs/language/comprehensions)** —
  compréhensions de listes, flux, tables, ensembles et générateurs avec
  une syntaxe de clauses unifiée.
- **[Quantificateurs](/fr/docs/language/quantifiers)** — expressions
  `forall` et `exists` pour les spécifications et les preuves.
- **[Comotifs et coinduction](/fr/docs/language/copatterns)** — fonctions
  `cofix`, données infinies par observations et productivité.

### Mémoire {#memory}

- **[Modèle mémoire](/fr/docs/language/memory-model)** — copie par
  valeur par défaut, `Heap<T>` / `Shared<T>`, possession
  `affine` / `linear`, profondeur de copie de valeur et architecture de
  l’allocateur.
- **[Références](/fr/docs/language/references)** — le système de
  références à trois niveaux `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/fr/docs/language/cbgr)** — CBGR (références
  générationnelles à capacités) : le mécanisme d’exécution derrière le
  Niveau 0.

### Modules et contextes {#modules-contexts}

- **[Modules](/fr/docs/language/modules)** — `mount`, niveaux de
  visibilité, cohérence et `cogs`.
- **[Système de contextes](/fr/docs/language/context-system)** —
  injection de dépendances `context`, `provide`, `layer` et
  `using [...]` : contextes négatifs, conditionnels, transformés et
  aliasés ; groupes de contextes.

### Calcul {#computation}

- **[Asynchronisme et concurrence](/fr/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, combinateurs de flux et concurrence structurée.
- **[Gestion des erreurs](/fr/docs/language/error-handling)** —
  `Result<T, E>`, `throws(...)` typé, `try` / `recover` / `finally`,
  `defer` / `errdefer` et `let else`.
- **[Métaprogrammation](/fr/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, insertion N-étapes, arbres de tokens et macros
  définies par l’utilisateur via le préfixe `@`.
- **[DSL de preuve](/fr/docs/language/proof-dsl)** — théorèmes, lemmes,
  tactiques, preuves calculatoires et `by auto` / `by smt`.

### Frontières {#boundaries}

- **[Attributs](/fr/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` et le vocabulaire complet des
  attributs.
- **[FFI](/fr/docs/language/ffi)** — blocs `extern "C"` et frontières
  `ffi { ... }` avec contrats d’accès mémoire (`memory_effects`), sûreté
  entre fils d’exécution, protocoles d’erreur et possession.

## Relier les pages à la grammaire {#relating-pages-to-grammar}

Chaque page de cette section correspond à des productions de la
[référence de la grammaire](/fr/docs/reference/grammar-ebnf) :

| Fonctionnalité | Page | Section et productions de la grammaire |
|----------------|------|----------------------------------------|
| Couche lexicale | Syntaxe, Littéraux étiquetés | §1 (grammaire lexicale) |
| Types fondamentaux | Types | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Prédicats de raffinement | Types de raffinement | §2.3 (`type_refinement`) |
| Types Σ, paramètres dépendants, chemins | Types dépendants | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Linéarité (`linear`, `affine`) | Linéarité | §2.3 (`linearity_qualifier`) |
| Hiérarchie d’univers | Univers | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Polymorphisme de rangées | Polymorphisme de rangées | §2.8 (`record_type`) |
| Types tenseurs et littéraux | Types tenseurs | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protocoles | Protocoles | §2.3 (`protocol_def`), §2.5, §2.18 |
| Génériques, bornes | Génériques | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | Types de capacités | §2.8 (`capability_type`) |
| Fonctions | Fonctions | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Grammaire des motifs | Motifs | §2.14 |
| Motifs actifs | Motifs actifs | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | Quantificateurs | §2.19.9 |
| Compréhensions et flux | Compréhensions | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Comotifs | Comotifs | §2.4 (`copattern_body`) |
| Références à trois niveaux | Références, CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Modules et visibilité | Modules | §2.1, §2.2 |
| Système de contextes | Système de contextes | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Asynchronisme, `nursery`, `select` | Asynchronisme et concurrence | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | Gestion des erreurs | §2.12.1, §2.13 |
| `meta fn`, `quote`, insertions | Métaprogrammation | §2.4, §2.12.0.1, §2.16 |
| Théorèmes, tactiques, `calc` | DSL de preuve | §2.19 |
| `@derive`, `@verify`, etc. | Attributs | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## Vocabulaire fondamental {#core-vocabulary}

| Terme | Signification |
|-------|---------------|
| **Élément (`Item`)** | Déclaration de premier niveau : fonction, type, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom` ou élément annoté d’un attribut. |
| **Raffinement** | Prédicat attaché à un type (`Int { self >= 0 }`). Toute valeur du type doit le satisfaire ; vérifié statiquement par SMT lorsqu’il est vérifié. |
| **Protocole** | Une interface : un ensemble de signatures de méthodes, de types associés, de constantes et d’axiomes. Implémenté avec `implement ... for ...`. |
| **Contexte** | Dépendance d’exécution typée, déclarée via `context` et injectée via `provide` / `using [...]`. Explicite ; aucune variable globale cachée. |
| **Propriété computationnelle** | Classification d’effets de bord inférée à la compilation (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) et suivie à coût nul (`0 ns`) à l’exécution. Distincte du système de contextes. |
| **Capacité** | Permission au niveau du type (`Database with [Read, Write]`) qui restreint les méthodes appelables sur une valeur par atténuation monotone. |
| **Cog** | Un paquet — une unité distribuable de code Verum accompagnée d’un manifeste `verum.toml`. |
| **Niveau (`Tier`)** | Niveau dans le modèle de références à trois niveaux : `&T` (Niveau 0), `&checked T` (Niveau 1), `&unsafe T` (Niveau 2). |
| **CBGR** | CBGR (références générationnelles à capacités) — mécanisme par défaut de sûreté mémoire de Verum (budget cible `< 15 ns` par vérification ; élidé à `0 ns` lorsque l’analyse d’échappement promeut vers `&checked T`). |
| **VBC** | VBC (Verum Bytecode) — représentation intermédiaire unifiée du langage, interprétée directement ou abaissée en code machine natif via LLVM. |
| **Étape (`Stage`)** | Niveau de métaprogrammation : `0` = exécution, `1` = `meta fn`, `N` = `meta(N) fn`. Chaque `quote` cible l’étape `N − 1`. |
| **Axiome de cadre (`Framework axiom`)** | Résultat externe postulé via `@framework(identifier, "citation")`. Chaque utilisation apparaît dans `verum audit --framework-axioms` — aucun axiome caché. |
| **Noyau (`Kernel`)** | `verum_kernel` — le vérificateur de preuves de confiance de style LCF. Chaque tactique, moteur SMT et étape d’élaboration produit un terme de preuve que le noyau revérifie. **L’unique vérificateur dans la base de calcul de confiance de Verum** en dehors de la chaîne d’outils hôte et des axiomes de cadre enregistrés. |
| **TCB** | *Trusted Computing Base* (base de calcul de confiance) — l’ensemble des composants dont les bogues pourraient faire accepter des théorèmes faux : chaîne d’outils hôte + `verum_kernel` + axiomes de cadre enregistrés (énumérables via `verum audit --framework-axioms`). |

## Conventions de lecture {#reading-conventions}

- Les blocs délimités `verum` sont illustratifs — certains omettent les
  déclarations environnantes ou les clauses de contexte par souci de
  concision. Les exemples complets sont marqués `// complete`.
- Les extraits de grammaire (en EBNF) sont des fragments de la
  [référence de la grammaire](/fr/docs/reference/grammar-ebnf).
- `→` indique le sens de la compilation ou de l’évaluation.
- `⊢` indique un jugement de vérification de types.
- Les annotations de couche `(couche 2)` indiquent où se situe une
  fonctionnalité dans la pile à sept couches.

## Trois façons d’aborder cette section {#three-ways-to-enter-the-section}

- **Lecteur orienté systèmes** : commencez par
  **[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)**
  → **[Syntaxe](/fr/docs/language/syntax)** → **[Types](/fr/docs/language/types)**
  → **[Modèle mémoire](/fr/docs/language/memory-model)** → **[Références](/fr/docs/language/references)**.
- **Lecteur orienté théorie des types** : commencez par
  **[Types](/fr/docs/language/types)** → **[Types de raffinement](/fr/docs/language/refinement-types)**
  → **[Types dépendants](/fr/docs/language/dependent-types)** → **[DSL de preuve](/fr/docs/language/proof-dsl)**.
- **Lecteur orienté concurrence** : commencez par
  **[Asynchronisme et concurrence](/fr/docs/language/async-concurrency)** →
  **[Système de contextes](/fr/docs/language/context-system)** →
  **[Comotifs et coinduction](/fr/docs/language/copatterns)**.

Les pages renvoient les unes aux autres ; il n’y a pas d’ordre linéaire strict.

## Un programme minimal bien formé par couche {#a-smallest-well-formed-program-per-layer}

### Couches 0–1 — expressions et primitives intégrées {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` est une fonction intégrée qui ne nécessite pas de contexte ; les
dépendances d’exécution (`Database`, `Logger`, `Clock`, …) sont
déclarées explicitement dans des clauses `using [...]` — voir la couche 4
ci-dessous.

### Ajouter la couche 2 — types de raffinement {#add-layer-2-refined-types}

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

### Ajouter la couche 4 — contextes et capacités {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Ici, `using [FileSystem]` déclare la dépendance d’exécution (système de
contextes), `throws(IoError)` déclare la frontière d’erreur typée, et le
compilateur infère séparément les propriétés computationnelles à la
compilation (`IO`, `Fallible`) sans aucun surcoût à l’exécution.

### Ajouter la couche 5 — méta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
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

Tout programme — de `print("hi")` jusqu’à un système formellement
vérifié — est la composition d’un sous-ensemble de ces sept couches.
Apprenez-les dans l’ordre dont votre projet a besoin.

## Prêt ? {#ready}

Consultez la carte syntaxique rapide dans
**[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)**,
ou plongez directement dans **[Syntaxe](/fr/docs/language/syntax)**.
