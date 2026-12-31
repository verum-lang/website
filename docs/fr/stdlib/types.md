---
sidebar_position: 46
title: "core.types — primitives avancées du système de types"
description: "Sortes polymorphes, théorie quantitative des types (QTT) et théorie des types à deux niveaux (2LTT) — le vocabulaire de recherche sur lequel reposent la couche de vérification et les bibliothèques de sortes supérieures."
status: partial
status_detail: "core-tests/types/poly_kinds est complete sous l'interpréteur ; core-tests/types/qtt et core-tests/types/two_level disposent d'une couverture partielle sous l'interpréteur sur les surfaces de données QTT et 2LTT ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/fr/docs/stdlib/types"
---

# `core.types` — primitives avancées du système de types {#core-types-advanced-type-system-primitives}

Ce module constitue la surface visible par l’utilisateur de la machinerie
avancée du système de types du compilateur. Il expose trois vocabulaires
orthogonaux :

| Sous-module | Théorie | Référence principale |
|---|---|---|
| `core.types.poly_kinds` | Sortes polymorphes + unification de sortes | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Théorie quantitative des types (sensible aux ressources) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Théorie des types à deux niveaux (séparation de phases) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` réexporte également au niveau racine les types et fonctions phares
sélectionnés dans les trois sous-modules (si bien que
`mount core.types.{Kind, Quantity, Layer};` fonctionne directement), aux côtés
des alias de primitives abrégés injectés par le compilateur (`U8`, `I32`,
`F64`, …).

La plupart du code applicatif ne touche jamais à ces modules — ils constituent
le vocabulaire parlé par les extensions de vérification formelle, les
bibliothèques sensibles aux ressources et les auteurs de macros à évaluation
étagée. Tout le monde reste un niveau plus haut dans `core.base.*`, où `Maybe`,
`Result`, `List`, `Iterator`, `Heap` et `Shared` fournissent déjà la surface
ergonomique.

## Choisir un sous-module de théorie des types {#choosing-a-type-theory-submodule}

| Besoin | Utiliser | Surface principale |
| --- | --- | --- |
| Inférence de protocoles de sortes supérieures et unification de sortes (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Multiplicité des ressources à la compilation, fuites linéaires et vérifications d’aliasing | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Séparation de phases entre types fibrants HoTT/cubiques et étapes strictes UIP / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Structures de données applicatives courantes et propriété | [`core.base`](/fr/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Certificats de preuve vérifiés par le noyau et constructions HoTT cubiques | [`core.proof`](/fr/docs/stdlib/proof), [`core.math`](/fr/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Démarrage rapide {#quick-start}

Vérifiez directement les règles de multiplicité des ressources avec `core.types.qtt` :

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Relation avec le compilateur {#relationship-to-the-compiler}

Chaque sous-module de `core.types.*` est le **miroir au niveau source** du
module correspondant du compilateur dans `verum_types`, maintenu en parallèle
au niveau de son API afin que l’outillage utilisateur (bibliothèques de macros,
DSL typés, échafaudages de preuves) puisse raisonner avec exactement les mêmes
algèbres que celles appliquées par le compilateur :

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (kind inference         │
│                          │      │   during type checking)  │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (staging separation)    │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — sortes polymorphes {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner au niveau des sortes : variables de sorte, trois constructeurs de
sortes (`Type`, `Constraint`, `→`), et unification de sortes du premier ordre de
Robinson avec vérification d’occurrence (*occurs-check*). Miroir de
`verum_types::poly_kinds`, qui infère les sortes pour les types génériques,
protocoles et paramètres de sortes supérieures déclarés par l’utilisateur.

### Surface {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // la sorte des contraintes de protocole
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, quantifiable

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` implémente `Clone`, `PartialEq`, `Eq`, `Display` et `Debug`. `KindError`
implémente `PartialEq`, `Eq`, `Display` et `Debug`.

### Unification {#unification}

L’unificateur complet du premier ordre de style Robinson est fourni dans ce
module et renvoie `Result<KindSubst, KindError>` — `Result.Ok(subst)` portant
la substitution la plus générale qui rend `a ≡ b`, ou une erreur structurée
`KindError` (`Mismatch` ou `OccursCheck`) :

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

La vérification d’occurrence exclut les cycles tels que `α ~ * → α` qui se
développeraient autrement en une sorte infinie. `kind_apply` parcourt une sorte
en substituant chaque `KVar` présent dans `s` (idempotent une fois la
substitution en forme normale), et `kind_compose(s1, s2)` calcule `s2 ∘ s1`
(appliquer `s1`, puis `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Assistants pratiques {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — chaque feuille est `KType` / `KConstraint` ; aucun `KVar`
  nulle part. Forme de production une fois l’inférence terminée.
- `kind_arity` — nombre de niveaux `KArrow` sur l’épine droite. `Type` a une
  arité de 0 ; `Type → Type → Type` a une arité de 2.
- `apply_args` — unifie en chaîne une liste de sortes d’arguments le long de
  l’épine de flèches, en renvoyant
  `Result.Ok(KindApplication { result, bindings })` ou
  `Result.Err(KindError.OverApplication { .. })` / une erreur d’unification.
- `free_vars` — collecte le `Set<Text>` dédupliqué de tous les noms de `KVar`
  libres dans `k`.

### Consommateurs typiques {#typical-consumers}

- **Protocoles de sortes supérieures** :
  `type Functor is protocol { type F<_>; … };` — le paramètre de type `F<_>`
  est inféré à la sorte `* → *`.
- **Hiérarchies de protocoles** sur des constructeurs de types : p. ex.,
  `Monad<M<_>>` étendant `Applicative<M<_>>` exige que `M` ait dans les deux
  cas la sorte `* → *`.
- **Conteneurs hétérogènes** : `HList` / `HMap` encodent leur liste de sortes
  d’éléments au niveau des sortes et unifient les sortes par élément avec
  `* → *` lorsque le conteneur applique une transformation sur ses éléments.

## `core.types.qtt` — théorie quantitative des types {#core-types-qtt-quantitative-type-theory}

Chaque liaison porte une *quantité* — un élément du demi-anneau de ressources
`{0, 1, ω}` étendu par des bornes affines finies `AtMost { n }` (effacé /
linéaire / illimité / au plus `n`). Le système de types applique ces décomptes
à la compilation, empêchant les *fuites de ressources* (liaison linéaire
utilisée zéro fois) et les *violations d’aliasing* (liaison linéaire utilisée
deux fois).

### Surface {#surface-1}

```verum
public type Quantity is
    | Zero                            // effacé (à la compilation uniquement)
    | One                             // exactement une fois à l'exécution
    | Many                            // réutilisation illimitée
    | AtMost { public n: Int{>= 0} }; // affine (au plus n utilisations)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Composition séquentielle (somme des utilisations à travers un séquencement `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Composition multiplicative (mise à l'échelle sous des lieurs λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Ordre de sous-quantité : Zero ≤ One ≤ AtMost(n) ≤ Many (pour n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

L’algèbre :

| Opération | Élément neutre | Absorbant | Note |
|---|---|---|---|
| `add_quantity` | `Zero` | `Many` | flux séquentiel par `let` (sature à `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | mise à l’échelle sous λ (`Many × Zero == Zero`) |
| `is_sub` | réflexive, antisymétrique, transitive | — | pilote la coercition de quantité |

`normalize_quantity` réduit `AtMost { n: 0 }` vers `Zero` et `AtMost { n: m }`
pour `m > QTT_SATURATION` vers `Many`, tout en gardant `AtMost { n: 1 }`
distinct de `One` (car `AtMost { n: 1 }` autorise zéro utilisation alors que
`One` en exige exactement une).

`add_quantity` est la composition séquentielle : lorsqu’une liaison traverse
deux étapes séquentielles, l’utilisation observée est sommée. `mul_quantity`
effectue la mise à l’échelle sous un lieur : si un paramètre est utilisé
`outer` fois dans un corps et que la valeur liée porte la quantité `inner`, son
utilisation effective par site d’appel vaut `outer × inner`. Les deux
opérations saturent vers `Many` à `QTT_SATURATION` (`1 << 30`) afin que le
raffinement `Int{>= 0}` sur `AtMost.n` ne déborde jamais.

### Suivi d’utilisation {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` et `QttViolation` implémentent
`PartialEq`, `Eq`, `Clone`, `Display` et `Debug` (`UsageCount` implémente
également `Copy`). `UsageMap` omet volontairement `Eq` et `Display` car
l’itération sur les entrées d’une table de hachage ne possède pas d’ordre
canonique — inspectez les compteurs via `usage_of`.

- `merge_sequential` additionne point par point les compteurs d’utilisation sur
  des instructions séquentielles (`stmt1; stmt2`).
- `merge_branches_max` prend le maximum point par point entre branches
  alternatives de flot de contrôle (`if`/`else`, branches `match`).
- `check_binding` vérifie une liaison par rapport à un compteur observé ;
  `check_usage` vérifie toute la `List<TrackedBinding>` d’une portée par
  rapport à une `UsageMap`, en renvoyant chaque violation dans l’ordre de
  déclaration.

`check_binding` normalise d’abord la quantité déclarée, puis applique :

| déclaré | observé | verdict |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — une liaison effacée a atteint l’exécution |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | quelconque | `None` |

`One` avec `observed != 1` produit deux violations distinctes : zéro
utilisation donne `UnderUse`, et deux utilisations ou plus donnent `OverUse`
(qui transporte le compteur observé).

### Consommateurs typiques {#typical-consumers-1}

- **Descripteurs de fichiers, sockets, canaux** — les liaisons linéaires
  empêchent l’utilisation après fermeture, la double fermeture et la fuite sans
  fermeture.
- **Canaux à coup unique** (`oneshot.Sender`) — l’opération `send` consomme
  l’expéditeur à la quantité `One`.
- **Jetons de capacité** — secrets, autorisations liées à une session, nonces
  cryptographiques ; la quantité `Zero` rend les jetons purement destinés aux
  preuves effaçables après vérification.

Voir [`language/linearity`](/fr/docs/language/linearity) pour la syntaxe de
surface qui s’appuie sur QTT (les modificateurs de type `affine` et `linear`).

## `core.types.two_level` — séparation de phases 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky et le groupe Annenkov–Capriotti–Kraus–Sattler stratifient les
univers en deux couches :

- **Fibrant** — prend en charge HoTT / la théorie cubique des types ; UIP *ne*
  tient *pas* ; les chemins sont des objets de première classe.
- **Strict** — satisfait le principe d’unicité des preuves d’identité (UIP) ;
  l’égalité est décidable ; aucun calcul de chemins.

La surface de la stdlib reflète `verum_types::two_level` afin que l’outillage
puisse modéliser les couches d’univers et appliquer la règle de coercition
unidirectionnelle.

### Surface {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cubique — UIP échoue
    | Strict;                         // UIP tient — égalité décidable

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // contagion de strictness
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // pliage avec élément neutre Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` et `LayerVerdict` implémentent `PartialEq`, `Eq`,
`Clone`, `Display` et `Debug`. `Layer` implémente également `Copy` et `Ord`
(`Layer.Fibrant < Layer.Strict`, en accord avec `layer_flows_to`).

### Les deux invariants {#the-two-invariants}

1. **Flux de couches** — `Fibrant ≼ Strict`. Un univers fibrant se convertit
   *vers* un univers strict au même niveau, mais pas dans l’autre sens.
   `universe_coerces_to` applique cela avec une exigence d’égalité de niveau
   (il n’y a pas de changement de niveau à la frontière de couche).
2. **Contagion de strictness** — si un composant quelconque d’une somme / d’un
   produit / d’un Σ porte la couche `Strict`, l’ensemble porte `Strict`.
   `layer_mix` est commutative et calcule la borne supérieure dans le treillis
   `Strict > Fibrant` ; `layer_mix_all` replie une liste de couches avec
   l’élément neutre `Layer.Fibrant`.

### Porte de sûreté {#soundness-gate}

`check_layer_flow(actual, expected)` ne renvoie `LayerVerdict.LayerOk` que
lorsque l’univers réel peut apparaître légalement là où `expected` est requis.
Les deux modes d’échec remontent séparément afin que les diagnostics
distinguent « mauvais niveau d’univers » (`LevelMismatch`) de « tentative
d’utiliser un type strict là où un type fibrant était requis »
(`StrictInFibrant`).

### Consommateurs typiques {#typical-consumers-2}

- **Types de raffinement** — les prédicats de raffinement s’évaluent dans la
  couche `Strict` (l’arithmétique d’indices termine et respecte UIP). Les
  valeurs fibrantes peuvent être converties vers des contextes `Strict` au même
  niveau via `universe_coerces_to`, tandis que `check_layer_flow` empêche les
  égalités strictes de fuir en retour vers des calculs de chemins fibrants.
- **Stdlib HoTT cubique** (`core.math.hott`, `core.math.cubical`) — les types
  de chemins, `transport`, `hcomp` et `Glue` vivent dans `Fibrant` ; mêler un
  type `Strict` dans une définition fibrante est intercepté sous forme de
  `StrictInFibrant`.
- **Phases de métaprogrammation** — les réductions `@meta` étagées opèrent dans
  `Strict` (égalité décidable à la compilation), nettement séparées du code
  d’exécution fibrant ou polymorphe en chemins.

## Comment ces trois éléments interagissent {#how-these-three-interact}

Les trois vocabulaires sont délibérément orthogonaux :

| | Sorte (`Kind`) | Quantité (`Quantity`) | Couche (`Layer`) |
|---|---|---|---|
| Ce qu’il paramètre | Constructeurs de types | Liaisons | Univers |
| Exemples | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Vérifié lors de | L’inférence de types | Le parcours d’utilisation | La vérification du flux d’univers |

Une liaison peut porter simultanément les trois annotations. Par exemple, un
descripteur de fichier linéaire utilisé dans une fonction à types de raffinement
au sein d’un univers fibrant possède :

- La sorte `*` (le type est un type ordinaire au niveau des valeurs).
- La quantité `One` (le descripteur est utilisé exactement une fois — écrire
  puis fermer).
- La couche `Fibrant` (l’univers de la fonction englobante participe à la
  structure homotopique du module).

Les trois vérifications sont indépendantes et commutent — le compilateur exécute
d’abord l’inférence de sortes (elle détermine si les types sont bien formés),
puis l’analyse d’utilisation QTT, puis le flux de couches. Une erreur dans
n’importe quelle phase est signalée comme un diagnostic distinct.

## Quand recourir à ce module {#when-to-reach-here}

Presque jamais depuis du code applicatif. Les bibliothèques qui ont besoin de :

- **Distribution de protocoles de sortes supérieures sur des sortes autres que
  `Type`** — p. ex., un `Traversable` générique abstrait sur la sorte du
  conteneur.
- **Suivi de ressources linéaires au-delà des types `affine`** — p. ex., un
  protocole à types de session où exactement un message par état doit être
  envoyé.
- **Calcul étagé** où les valeurs à la compilation possèdent des couches
  d’univers distinctes des types fibrants — p. ex., une expression régulière
  compilée dont la représentation à la compilation vit dans `Strict` et dont
  l’interface à l’exécution est séparée par le flux de couches.

…font appel à ces modules. Tout le monde reste un niveau plus haut dans
`core.base.*`.

## Voir aussi {#see-also}

- [`language/dependent-types`](/fr/docs/language/dependent-types) — comment Σ,
  Π et les types de chemins se composent avec ces primitives.
- [`language/linearity`](/fr/docs/language/linearity) — la syntaxe de surface
  qui consomme `core.types.qtt`.
- [`verification/cubical-hott`](/fr/docs/verification/cubical-hott) — le DSL de
  preuve de la couche fibrante.
- [`language/meta/overview`](/fr/docs/language/meta/overview) —
  métaprogrammation étagée / à deux niveaux.
