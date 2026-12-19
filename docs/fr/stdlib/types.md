---
title: "core.types — primitives avancées du système de types"
description: "Sortes polymorphes, théorie quantitative des types (QTT) et théorie des types à deux niveaux (2LTT) — le vocabulaire de recherche sur lequel reposent la couche de vérification et les bibliothèques de sortes supérieures."
status: regression-only
locale: "fr"
canonicalId: "stdlib/types"
canonicalSha256: "24f98905f7122aca"
slug: "/fr/docs/stdlib/types"
---

# `core.types` — primitives avancées du système de types {#core-types-advanced-type-system-primitives}

Ce module constitue la surface visible par l’utilisateur de la machinerie de
recherche du compilateur. Il expose trois vocabulaires orthogonaux :

| Sous-module | Théorie | Référence principale |
|---|---|---|
| `core.types.poly_kinds` | Sortes polymorphes + unification de sortes | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Théorie quantitative des types (sensible aux ressources) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Théorie des types à deux niveaux (séparation de phases) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

La plupart du code applicatif ne touche jamais à ces modules — ils constituent
le vocabulaire parlé par les extensions de vérification formelle, les
bibliothèques sensibles aux ressources et les auteurs de macros à évaluation
étagée. Tout le monde reste un niveau plus haut dans `core.base.*`, où `Maybe`,
`Result`, `List`, `Iterator`, `Heap` et `Shared` fournissent déjà la surface
ergonomique.

## Relation avec le compilateur {#relationship-to-the-compiler}

`core.types.*` EST la définition faisant autorité de ces vocabulaires ; la
crate du compilateur `verum_types` consomme les déclarations de la bibliothèque
standard. Il n’existe aucune liste parallèle codée en dur de sortes / étiquettes
d’usage / couches dans `verum_types` — étendre les types de la stdlib ici
étend directement le raisonnement du compilateur.

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (kind inference         │
│                          │      │   during type checking)  │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, add,         │─────▶│  ::qtt_usage             │
│   UsageCount, violation) │      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (staging separation)    │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — sortes polymorphes {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner au niveau des sortes : variables de sorte, trois constructeurs de
sortes (`Type`, `Constraint`, `→`), et unification des sortes avec vérification
d’occurrence (*occurs-check*). Consommé par le vérificateur de types lors de
l’inférence des sortes des constructeurs de types déclarés par l’utilisateur
(types génériques, protocoles et paramètres de sortes supérieures).

### Surface {#surface}

```verum
public type Kind is
    | KType                                                    // *
    | KConstraint                                              // la flèche de classe de types
    | KArrow { domain: Heap<Kind>, codomain: Heap<Kind> }      // K₁ → K₂
    | KVar { name: Text };                                     // κ, quantifiable

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;
```

### Unification {#unification}

L’unificateur complet du premier ordre de style Robinson est fourni dans ce
module. Il renvoie un `KindUnifyResult` discriminé comme `KindOk { bindings:
List<KindBinding> }` (la substitution la plus générale rendant `a ≡ b`) ou
`KindError { reason: Text }` (discordance structurelle / échec de vérification
d’occurrence).

```verum
public fn kind_unify(a: Kind, b: Kind) -> KindUnifyResult;
public fn kind_apply(bindings: List<KindBinding>, k: Kind) -> Kind;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

La vérification d’occurrence exclut les cycles tels que `α ~ * → α` qui se
développeraient autrement en une sorte infinie. `kind_apply` parcourt une sorte
en substituant chaque `KVar` dont le nom possède une liaison — idempotent une
fois la substitution en forme normale.

```verum
mount core.types.poly_kinds.{k_type, k_arrow, k_var, kind_unify};
```

| | |
|---|---|
| `// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *` |  |
| `let lhs = k_arrow(k_var("α"), k_type())` |  |
| `let rhs = k_arrow(k_type(), k_var("β"))` |  |
| `match kind_unify(lhs, rhs) {` |  |
| `KindUnifyResult.KindOk { bindings } => /* α ↦ *, β ↦ * */ ,` |  |
| `KindUnifyResult.KindError { reason } => panic(reason),` |  |
| `}` |  |

### Assistants pratiques {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> KindUnifyResult;
public fn free_vars(k: Kind) -> List<Text>;
```

- `is_concrete` — chaque feuille est `KType` / `KConstraint` ; aucun `KVar`
  nulle part. Forme de production une fois l’inférence terminée.
- `kind_arity` — nombre de niveaux `KArrow` sur l’épine droite. `Type` a une
  arité de 0 ; `Type → Type → Type` a une arité de 2.
- `apply_args` — unifie en chaîne une liste de sortes d’arguments le long de
  l’épine, en renvoyant la sorte résultat sous la substitution unificatrice.
  Échoue en cas de sur-application ou de toute discordance par paire.
- `free_vars` — collecte chaque nom de `KVar` (avec doublons ; les appelants
  qui ont besoin d’un ensemble parcourent la liste une fois).

### Consommateurs typiques {#typical-consumers}

- **Protocoles de sortes supérieures** : `protocol Functor { type F<_>; … }` —
  le paramètre de type `F<_>` est inféré à la sorte `* → *`.
- **Cohérence de classes de types** sur des constructeurs de types : p. ex.,
  `Monad<M<_>> extends Applicative<M<_>>` exige que `M` ait dans les deux cas
  la sorte `* → *`.
- **Conteneurs hétérogènes** : `HList` / `HMap` encodent leur liste de sortes
  d’éléments au niveau des sortes et unifient les sortes par élément avec
  `* → *` lorsque le conteneur applique une transformation sur ses éléments.

## `core.types.qtt` — théorie quantitative des types {#core-types-qtt-quantitative-type-theory}

Chaque liaison porte une *quantité* — un élément du demi-anneau `{0, 1, ω}`
(effacé / linéaire / illimité). Le système de types applique ces décomptes à la
compilation, empêchant les *fuites de ressources* (liaison linéaire utilisée zéro
fois) et les *violations d’aliasing* (liaison linéaire utilisée deux fois).

### Surface {#surface-1}

```verum
public type Quantity is
    | Zero                            // effacé (à la compilation uniquement)
    | One                             // exactement une fois à l'exécution
    | Many                            // réutilisation illimitée
    | AtMost { n: Int{>= 0} };        // affine (au plus n utilisations)

public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Composition séquentielle (somme des utilisations à travers un séquencement `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Composition multiplicative (mise à l'échelle sous des lieurs λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Ordre de sous-quantité : Zero ≤ One ≤ AtMost(n) ≤ Many.
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

L’algèbre :

| Opération | Élément neutre | Absorbant | Note |
|---|---|---|---|
| `add_quantity` | `Zero` | `Many` | flux séquentiel par `let` |
| `mul_quantity` | `One` | `Zero`/`Many` | mise à l’échelle sous λ |
| `is_sub` | réflexive, antisymétrique, transitive | — | pilote la coercition de quantité |

`add_quantity` est l’opération de composition séquentielle : lorsqu’une liaison
circule à travers les deux branches d’une séquence, l’utilisation observée est
sommée. `mul_quantity` est ce que l’on utilise pour la mise à l’échelle sous un
lieur — si un paramètre est utilisé `outer` fois dans le corps de la fonction et
que l’élément lié a été annoté `inner`, l’utilisation effective de cet élément
par site d’appel vaut `outer × inner`.

L’implémentation est totale et l’échelle `AtMost` conserve des comptes exacts
plutôt que de s’effondrer prématurément vers `Many`, ce qui préserve des retours
de raffinement utiles.

### Suivi d’utilisation {#usage-tracking}

```verum
public type UsageCount is { runtime: Int{>= 0} };
public type TrackedBinding is { name: Text, declared: Quantity };

// Notez la casse — OverUse / UnderUse — et le fait que seul OverUse
// porte le compte observé : une sous-utilisation signifie « moins que déclaré »,
// et la déclaration suffit à tout dire.
public type QttViolation is
    | OverUse  { binding: Text, observed: Int, declared: Quantity }
    | UnderUse { binding: Text, declared: Quantity }
    | ErasedUsedAtRuntime { binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;
```

`check_binding` est la requête atomique par liaison que le compilateur exécute
sur chaque corps de fonction. Elle normalise d’abord la quantité déclarée, puis :

| déclaré | observé | verdict |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — une liaison effacée a atteint l’exécution |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | quelconque | `None` |

`One` avec `observed != 1` produit donc deux violations DIFFÉRENTES, et non une
seule : zéro utilisation le sous-utilise et deux le sur-utilisent, et seule la
branche de sur-utilisation porte le décompte — une sous-utilisation n’a rien à
signaler au-delà de la déclaration.

### Consommateurs typiques {#typical-consumers-1}

- **Descripteurs de fichiers, sockets, canaux** — les liaisons linéaires
  empêchent l’utilisation après fermeture, la double fermeture et la fuite sans
  fermeture.
- **Futures à usage unique** (`oneshot.Sender`) — l’opération `send` consomme
  l’expéditeur à la quantité `One`.
- **Jetons de capacité** — secrets, autorisations liées à une session, nonces
  cryptographiques ; la quantité `Zero` rend le jeton effaçable après
  vérification.

Voir [`language/linearity`](/fr/docs/language/linearity) pour la syntaxe de
surface qui s’appuie sur QTT (le modificateur `affine` et la contrainte de
protocole `linear`).

## `core.types.two_level` — séparation de phases 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky et le groupe Annenkov–Capriotti–Kraus–Sattler stratifient les
univers en deux couches :

- **Fibrant** — prend en charge HoTT / la théorie cubique des types ; UIP *ne*
  tient *pas* ; les chemins sont des objets de première classe.
- **Strict** — satisfait le principe d’unicité des preuves d’identité (UIP) ;
  l’égalité est décidable ; aucun calcul de chemins.

La surface de la stdlib permet au compilateur de décider dans quelle couche vit
chaque univers et applique la règle de coercition unidirectionnelle.

### Surface {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cubique — UIP échoue
    | Strict;                         // UIP tient — égalité décidable

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;   // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;         // contagion de strictness

public type StratifiedUniverse is {
    layer: Layer,
    level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { universe: StratifiedUniverse }
    | LevelMismatch { from_level: Int, to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

### Les deux invariants {#the-two-invariants}

1. **Flux de couches** — `Fibrant ≼ Strict`. Un univers fibrant se convertit
   *vers* un univers strict au même niveau, mais pas dans l’autre sens.
   `universe_coerces_to` applique cela avec une exigence d’égalité de niveau
   (les couches vivent dans une suite séparée par degrés ; il n’y a pas de
   changement de niveau à la frontière de couche).

2. **Contagion de strictness** — si un composant quelconque d’une somme / d’un
   produit / d’un Σ porte la couche Strict, l’ensemble porte Strict. `layer_mix`
   est commutative et calcule le supremum dans le treillis `Strict > Fibrant`.

### Porte de sûreté {#soundness-gate}

`check_layer_flow(actual, expected)` ne renvoie `LayerVerdict.LayerOk` que
lorsque l’univers réel peut apparaître légalement là où `expected` est requis.
Les deux modes d’échec remontent séparément afin que le diagnostic du
compilateur puisse distinguer « mauvais niveau d’univers » de « tentative
d’utiliser un type strict là où fibrant était requis ».

### Consommateurs typiques {#typical-consumers-2}

- **Types de raffinement** — les prédicats de raffinement s’évaluent dans la
  couche Strict (leur arithmétique d’indices doit terminer et respecter UIP).
  `core.types.two_level` est la façon dont le compilateur maintient les indices
  normalisés par raffinement hors de la couche polymorphe en chemins.
- **Stdlib HoTT cubique** (`core.math.hott.*`) — les types de chemins,
  `transport`, `hcomp`, `Glue` vivent entièrement dans Fibrant ; les preuves
  importées de bibliothèques à égalité décidable (p. ex., lemmes d’ensembles
  finis) sont strictes et converties via `universe_coerces_to`.
- **Phases de métaprogrammation** — les expressions `@meta` étagées vivent dans
  Strict (la réduction à la compilation respecte UIP) ; l’univers d’exécution
  hébergeant le code expansé est Fibrant.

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
d’abord l’inférence de sortes (elle détermine si les types sont seulement bien
formés), puis l’analyse d’utilisation QTT, puis le flux de couches. Une erreur
dans n’importe quelle phase est signalée comme un diagnostic distinct.

## Quand recourir à ce module {#when-to-reach-here}

Presque jamais depuis du code applicatif. Les bibliothèques qui ont besoin de :

- **Distribution par classe de types sur des sortes autres que `Type`** — p. ex.,
  un `Traversable` générique abstrait sur la sorte du conteneur.
- **Suivi de ressources linéaires au-delà des types `affine`** — p. ex., un
  protocole à types de session où exactement un message par état doit être
  envoyé.
- **Calcul étagé** où les valeurs à la compilation ont des types distincts des
  valeurs à l’exécution — p. ex., une expression régulière compilée dont la forme
  compilée vit dans Strict et dont le moteur de correspondance vit dans Fibrant.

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
