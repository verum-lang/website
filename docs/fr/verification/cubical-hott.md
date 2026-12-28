---
sidebar_position: 6
title: Cubical et HoTT
description: "Documentation Verum : Cubical et HoTT."
locale: "fr"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/fr/docs/verification/cubical-hott"
---

# Théorie des types cubique et HoTT {#cubical-type-theory-and-hott}

Le système de types de Verum inclut un fragment **cubique** — types de
chemins, types inductifs supérieurs et univalence computationnelle. Cela
permet un raisonnement équationnel qu’un simple solveur SMT ne peut pas
exprimer.

:::caution{title="Exécution des opérations sur les chemins"}

L’interpréteur de bytecode évalue un chemin réflexif à l’une ou l’autre
extrémité de l’intervalle. Pour un point entier, cette fonction renvoie
`54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Si le point est lui-même une fonction, l’appel du résultat de
l’application de chemin dans l’interpréteur lève
`callable ownership requires a declared function carrier`. Lors de
l’abaissement AOT natif (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` s’abaisse directement en IR natif
(`lower_value_identity`), tandis que `CubicalSubOpcode::PathApp` échoue
explicitement pendant l’abaissement LLVM avec
`LlvmLoweringError::unsupported` plutôt que d’émettre des symboles
d’édition de liens non résolus.

Le vérificateur au source examine les opérandes des expressions
`@builtin_*`, y compris les corps de fermetures. Il suit les emprunts
qu’un résultat peut transporter hors de l’appelant. Par exemple, renvoyer
`@builtin_refl(&x)` comme référence vers une variable locale `x` est
rejeté.

Le vérificateur au source peut encore accepter une entrée de type
`HottPath<Int>(2, 5)` comme résultat de type `HottPath<Int>(5, 2)`. Une
preuve de symétrie exige d’inverser le chemin.
:::

La fonction `core.math.hott.happly<A: Copy, B>(f, g, p, x)` prend un
chemin entre deux fonctions et l’applique en un point `x` de type `A`.
L’évaluation du chemin peut utiliser ce point de manière répétée. La
borne `Copy` empêche la duplication d’une référence exclusive à travers
les résultats.

Les arguments de `core.math.cubical.Square<A>` commencent par les quatre
coins `a00, a01, a10, a11`. Le bord supérieur va de `a00` à `a01`,
l’inférieur de `a10` à `a11`, le gauche de `a00` à `a10` et le droit de
`a01` à `a11`. Le vérificateur au source accepte un bord inversé à cette
frontière.

## Démarrage rapide {#quick-start}

Construisez un chemin de réflexivité (`refl(x)`) attestant
`HottPath<T>(x, x)` à partir de `core.math.hott` :

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Pourquoi la théorie cubique {#why-cubical}

L’égalité traditionnelle est soit :
- **Propositionnelle** : `a == b` est une proposition ; les preuves
  vivent dans un univers distinct.
- **Définitionnelle** : `a ≡ b` s’ils se réduisent à la même forme
  normale ; trop grossière.

L’**égalité par chemins** est meilleure : `HottPath<A>(a, b)` est un
_chemin continu_ de `a` à `b` dans le type `A`. Les chemins se
composent, s’inversent et transportent des valeurs — et ils sont
computationnels, ce qui signifie que `transport refl x` se réduit
réellement à `x`.

## Types de chemins {#path-types}

Le fichier `core/math/hott.vr` de la bibliothèque standard déclare le
type et ses formes d’introduction et d’élimination. Voici les signatures
canoniques — le compilateur lie chaque `@builtin_*` à une sous-opération
VBC `CubicalExtended` via les branches `@builtin_refl` /
`@builtin_transport` / `@builtin_sym` / `@builtin_trans` dans
`verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Chemin dans le type A de a vers b. Conceptuellement une fonction de
// l’intervalle [0, 1] vers A telle que p(i0) = a et p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Réflexivité
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inverse (symétrie)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Concaténation (transitivité)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Une déclaration `@builtin_path` lie un type porteur et deux extrémités.
Les deux types d’extrémité doivent se résoudre vers ce porteur dans le
module déclarant. Un alias de type transparent peut nommer le porteur.

Les deux formes atteignent leurs branches de génération de code et
émettent la sous-opération `CubicalExtended` correspondante. Le
vérificateur de types accepte l’espace de noms `builtin_` ;
l’abaissement doit préserver l’opération sélectionnée.

## L’intervalle `I` {#the-interval-i}

`core.math.hott` fournit les deux extrémités fermées `i0` et `i1`.
L’inversion les échange. Le meet sélectionne l’extrémité inférieure et
le join sélectionne l’extrémité supérieure. Chacune de ces opérations
prend des coordonnées de type `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` compare deux extrémités et renvoie `Bool`.

## Transport {#transport}

Le transport déplace une valeur le long d’un chemin au niveau des
types :

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Propriété clé : `transport(refl(A), x) ≡ x` se réduit
définitionnellement. Le transport le long d’un chemin non-`refl`
effectue le calcul encodé dans le chemin — pour les chemins
d’univalence, il s’agit de la fonction d’équivalence.

## Types inductifs supérieurs {#higher-inductive-types}

Les HIT autorisent des constructeurs de chemins :

```verum
// Cercle : un point et une boucle non triviale.
type Circle is
    | Base
    | Loop() = Base..Base;

// Intervalle : deux extrémités et un chemin entre elles.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Troncature propositionnelle : deux éléments quelconques sont égaux par chemin.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Le filtrage par motif sur un HIT doit traiter à la fois les
constructeurs de valeur et les constructeurs de chemin ; le compilateur
vérifie la cohérence.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Univalence computationnelle {#computational-univalence}

L’axiome d’univalence stipule : _l’équivalence de types implique l’égalité
de types_. Le normaliseur cubique de Verum implémente cela de manière
computationnelle. `ua` est déclaré comme axiome Verum dans
`core/math/hott.vr` :

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Parce que `ua` est déclaré dans `core/math/hott.vr` sans attribut
`@framework(...)`, il n’est pas signalé par
`verum audit --framework-axioms` (qui énumère les déclarations annotées
`@framework`). Avec une équivalence concrète, le transport le long de
`ua(e)` se réduit selon les règles du normaliseur cubique (implémentées
dans `verum_smt/src/cubical_tactic.rs`) :

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

Le noyau nommé implémente le `Transport` ordinaire sur la réflexivité et
la réduction réflexive de `PathOver` dans
`crates/verum_kernel/src/support.rs::normalize_core`. Ces règles
n’établissent pas l’ensemble des obligations de fibrance de Kan.

Les termes nommés bruts `CoreTerm::HComp` et `CoreTerm::Glue` sont refusés avec
une erreur `UnsupportedCubical`. Leur syntaxe est conservée pour les
diagnostics, mais ni le typage ni la normalisation n’interprètent les noms de
variables comme des preuves de face ni n’attribuent de règles générales aux
termes `CoreTerm::HComp` ou `CoreTerm::Glue` arbitraires. Un schéma de règle
abstrait exporté ou une entrée de catalogue n’établit pas l’acceptation par le
noyau nommé.

L’algèbre des faces dans `crates/verum_kernel/src/cofibration.rs` fournit
les bornes supérieures finies, bornes inférieures, implications et
restrictions d’extrémités canoniques. Ses formes normales immuables
suppriment les contradictions, les clauses dupliquées et les clauses
absorbées. L’analyseur de vérification abaisse vers cette algèbre
partagée uniquement après avoir vérifié toutes les dimensions
mentionnées par rapport à une portée explicite, y compris les dimensions
dont les occurrences disparaissent lors de la simplification. Cela vérifie
la formule de face ; cela ne décharge pas les obligations restantes du
terme cubique. En particulier, `(i = 0) ∨ (i = 1)` n’est pas l’intervalle
entier.

`crates/verum_kernel/src/interval.rs` fournit une algèbre d’intervalles
de De Morgan distincte : extrémités, dimensions, meet, join, involution
et substitution. Ses expressions canoniques préservent `i ∧ ~i ≠ 0` et
`i ∨ ~i ≠ 1` ; traiter les intervalles comme des valeurs booléennes
invaliderait le raisonnement cubique. La projection d’extrémité projette
une expression d’intervalle dans l’algèbre des faces partagée.
`Context::extend_dimension` et `Context::check_interval` vérifient un
espace de noms de dimensions distinct dans `crates/verum_kernel/src/ctx.rs`.
`Context::assume_face` ajoute des hypothèses de faces à portée délimitée ;
`entails_face` vérifie la couverture et `intervals_equal` vérifie l’égalité
d’intervalles sous chaque disjonctif de l’hypothèse. Les dimensions libres
conservent toute leur structure de De Morgan : l’accord à leurs seules
extrémités est insuffisant. Les erreurs de portée sont rejetées même sous des
hypothèses contradictoires. La substitution générale d’intervalles sur les
faces commute avec la projection d’extrémité.

Séparément du terme brut `CoreTerm::Glue`,
`crates/verum_kernel/src/total_glue.rs` fournit des **règles dérivées de
recollement strict** sur le fragment borné `Pi`/`Sigma`/`Path` (au plus 256
nœuds AST et une profondeur d’imbrication de 16 par entrée, registre d’axiomes
vide et niveaux d’univers clos concordants) :

- **Face totale (`GlueIndex` / `TotalGlue`) :** `GlueIndex::introduce` vérifie
  un isomorphisme strict (`f : T → A`, `g : A → T`, section définitionnelle,
  rétraction et cohérence triangulaire) sur une face impliquée dans un `Context`
  non contradictoire, renvoyant un témoin de graphe `Sigma` vérifié dont
  `TotalGlue::unglue` et `GlueIndex::unglue_function` se rejouent à travers les
  jugements ordinaires `Pi`/`Sigma`/`Path`.
  `GlueIndex::unglue_from_equivalence` valide chaque champ d’une
  `GlueEquivalence` spécialisée (`forward`, `backward`, `fwd`, `bwd` et le champ
  imbriqué `proof` de `GlueHalfAdjoint`) par rapport à des chemins
  définitionnels stricts avant de dériver `T → A`.
- **Recouvrement partiel fini (`GlueCover` / `PartialGlue`) :**
  `GlueCover::introduce` vérifie un porteur global et une base munis d’un
  système fini de parois recouvrant une face à portée (au plus 8 clauses au
  total et 16 littéraux par clause), vérifie la couverture exacte des parois
  ainsi que l’accord deux à deux sur les chevauchements concernant les fibres,
  les deux applications et les points sur toute intersection non vide de parois,
  et prend en charge la projection globale (`project`), la restriction à une
  seule paroi (`restrict`), la réindexation d’intervalles (`reindex`),
  l’abstraction de paramètres (`unglue_function`) et l’instanciation de termes
  (`instantiate`) avec des chemins `GlueAgreement` rejouables.

Les expressions d’intervalles ne sont pas des termes ordinaires dans un
univers fibrant. Ces règles dérivées de recollement strict ne couvrent que les
isomorphismes stricts dans le fragment borné `Pi`/`Sigma`/`Path` ; elles ne
fournissent ni les lieurs généraux de chemins cubiques, ni la composition de
Kan générale `HComp`, ni les équivalences dépendantes arbitraires, ni les
règles de typage et de réduction pour les termes bruts `CoreTerm::Glue` ou les
valeurs d’exécution VBC.

Le terme nommé `Transport(p, x)` requiert `p : Path(Type(u), A, B)` et
`x : A`, et renvoie un terme de `B`. Il ne se réduit à `x` que lorsque
`p` se normalise en `Refl(A)`. Les chemins neutres restent explicites.
Les noms locaux tels que `i1`, `true` ou `1` ne portent aucune autorité
computationnelle. Le terme nommé sérialisé utilise l’étiquette
`Transport` avec les champs `path` et `value` ; les anciennes charges
utiles `Transp` comportant un argument de régularité sont rejetées.

Cette opération n’implémente pas le `transp` cubique généralisé. Cette
opération exige un intervalle typé et un jugement de constance sur la
face spécifiée, tels que décrits dans les
[règles de transport de Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
Le noyau nommé ne fournit pas ce jugement. Sa règle de
réflexivité appartient à l’élimination d’identité ordinaire et ne doit
pas être présentée comme l’égalité définitionnelle de Cubical Agda.

Pour `PathOver(M, p, x, y)`, le noyau nommé exige la preuve
`p : Path(B, a, b)`, une famille `M : B → U` et les extrémités
`x : M(a)` et `y : M(b)`. Une annotation de type de chemin ne peut pas
se substituer à une preuve de chemin. `PathOver(M, Refl(a), x, y)` se
réduit au chemin homogène `Path(M(a), x, y)`. Des extrémités
coïncidentes d’une boucle autrement neutre n’autorisent pas cette
réduction. Il s’agit du cas réflexif des chemins dépendants décrits dans
[A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
L’élimination inductive supérieure reste refusée tant que sa preuve de
cohérence de chemin n’est pas vérifiée ; voir les
[limitations actuelles](/fr/docs/architecture/verification-pipeline#current-limitations).

## Inventaire Cubical Agda {#cubical-agda-inventory}

Le fichier exporté `verification/external/agda/KernelSoundness.agda`
décrit la syntaxe et énumère les noms de règles pris en charge ainsi que
les omissions. Le mode cubique d’Agda peut vérifier ces déclarations.
L’artefact ne contient aucune dérivation du transport, de la composition
ou du recollement pour le vérificateur de Verum. Le vérificateur natif
refuse `HComp` et `Glue` là où une preuve de frontière serait requise.
Le rejeu CLI exécute Lean, Coq et Isabelle.
[Vérification par prouveurs externes](/fr/docs/architecture/external-prover-verification)

Applications :
- **Types quotients** : exprimer `Q = A / R` comme un HIT, prouver la
  propriété universelle, l’utiliser de manière computationnelle.
- **Encodages d’effets** : monades libres et gestionnaires d’effets sous
  forme d’équivalences entre fragments de programme.
- **Formalisation des mathématiques** : groupes, anneaux, catégories où
  « équivalent » et « égal » ne doivent pas diverger.

## Effacement des preuves {#proof-erasure}

La machinerie cubique est **effacée** lors de la génération de code VBC
(`verum_compiler::phases::proof_erasure`). Les chemins, les transports
et les cas de chemin des HIT se compilent en opérations d’identité / de
passage direct. Votre code s’exécute à pleine vitesse ; les types sont
un outil de compilation.

## `Equiv<A, B>` {#equiv}

Une équivalence est une fonction `A → B` appariée avec un inverse
bilatéral ainsi qu’avec l’ensemble complet de cohérence HoTT. Le fichier
`core/math/hott.vr` de la bibliothèque standard déclare le type ainsi :

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

L’enregistrement stocke quatre valeurs de fonction pure distinctes. À
l’intérieur de `core.math.hott`, `(e.forward)(a)` applique la fonction
stockée dans `e.forward` à `a`. Un module importateur ne peut pas lire
ces champs privés. Le champ `proof` porte le témoin quasi-inverse
`IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* Cohérence HoTT — les deux façons de montrer que
                   f(g(f(a))) = f(a) concordent */
};
```

La construction à l’intérieur de `core.math.hott` fournit les quatre
fonctions ainsi que l’enregistrement de preuve. Les types des champs
permettent de fournir les quatre fonctions indépendamment.

## Tactiques pour le fragment cubique {#tactics-for-cubical}

La grammaire expose trois tactiques spécifiques au fragment cubique dans
sa production `tactic_name` : `cubical`, `category_simp` et
`category_law`, ainsi que le vérificateur de descente `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` répartit vers le normaliseur cubique
(`verum_smt::cubical_tactic`), qui normalise les égalités `lhs == rhs`
sur `CubicalNorm` — couvrant la réduction de chemins (les huit règles
ci-dessus) et la normalisation du transport le long de `refl` / `ua(e)` /
`sym(ua(e))`. La vérification générale de cohérence des branches de cas
de chemin pour les HIT et les réductions `Glue` / `Unglue` ne sont pas
implémentées dans `verum_smt::cubical_tactic` (des règles dérivées
strictes pour Glue résident séparément dans `verum_kernel::total_glue`).

Voir `verum_smt/src/cubical_tactic.rs` pour le routage.

## Limitations {#limitations}

- **L’égalité décidable** dans le fragment cubique n’est pas
  universelle ; certains buts de chemins nécessitent des termes de
  preuve, pas `by auto`.
- **Le filtrage par motif sur les HIT** exige des preuves de cohérence
  pour les branches sur les constructeurs de chemins — le compilateur
  les émet lorsque l’obligation est syntaxique, sinon il les demande à
  l’utilisateur.
- **Performances** : la réduction cubique peut être coûteuse à la
  compilation pour du code fortement typé par quotients. La mise en
  cache atténue ce coût.
- **La surface livrée par la bibliothèque standard signale `Unit`.** Les
  déclarations ci-dessus fonctionnent lorsque vous les écrivez
  vous-même — un `type MyPath<A>(a, b) is @builtin_path;` local avec son
  constructeur `@builtin_refl` compile et s’exécute. Appeler ceux de
  l’ARCHIVE ne fonctionne pas : `mount core.math.hott.{refl}; let x: Int = refl(7);`
  répond `expected 'Int', found 'Unit'`, l’archive n’a donc pas conservé
  le type de retour déclaré de `refl`. Tout le reste de cette page —
  l’axiome, le normaliseur, les sous-opérations — est présent et vérifié.

## Quand l’utiliser {#when-to-use}

- Formaliser des structures algébriques (groupes, monoïdes, anneaux).
- Types quotients qui doivent réellement calculer.
- Équivalences d’effets / de programmes que vous souhaitez utiliser
  comme réécritures.
- Recherche — applications HoTT dans votre domaine.

Pour la majorité du code Verum — CRUD, protocoles, logique système —
les types de raffinement et les types dépendants suffisent. Le fragment
cubique est là lorsque vous en avez besoin.

## Voir aussi {#see-also}

- **[Types dépendants](/fr/docs/language/dependent-types)** — Σ, Π,
  chemins au niveau de surface ; comment ils s’entrelacent avec le reste
  du langage.
- **[Preuves](/fr/docs/verification/proofs)** — DSL de tactiques et rôle
  du noyau dans la revérification de chaque terme de preuve cubique.
- **[Axiomes de cadre](/fr/docs/verification/framework-axioms)** —
  postuler des résultats externes apparentés à HoTT (∞-topoi de Lurie
  HTT, cohérence de Baez–Dolan, super-cohésion de Schreiber DCCT) dont
  la mécanisation est hors périmètre.
- **[Architecture → Intégration SMT](/fr/docs/architecture/smt-integration)**
  — répartition des tactiques cubiques.
- **[Architecture → Noyau de confiance](/fr/docs/architecture/trusted-kernel)**
  — règles de chemins prises en charge et frontières de l’acceptation
  native des preuves.
