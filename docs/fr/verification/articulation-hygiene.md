---
sidebar_position: 18
title: "Hygiène d'articulation"
description: "Documentation Verum : Hygiène d'articulation."
locale: "fr"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/fr/docs/verification/articulation-hygiene"
---

# Hygiène d'articulation {#articulation-hygiene}

> Toute surface « auto-X » en Verum se factorise en `(Φ, Φ^κ, t)` où Φ
> est un endofoncteur explicite, Φ^κ son itérée d'ordre κ et t un objet
> terminal ou fixe. Le témoin de profondeur bloque le schéma de paradoxe
> de Yanofsky à la compilation sans recourir à des astuces au cas par
> cas.

L'hygiène d'articulation est le pendant en syntaxe de surface de la
vérification de profondeur [`K-Refine`](trusted-kernel.md) du noyau. Là
où `K-Refine` impose une stratification stricte de la profondeur de
M-itération au niveau des `CoreTerm`, l'hygiène d'articulation élève la
même discipline jusqu'à la syntaxe de surface de Verum : chaque type
récursif, observation co-récursive, cellule de chemin HIT, fonction
récursive ou corps de protocole portant `self` doit admettre une
factorisation `(Φ, κ, t)`, où Φ est un endofoncteur explicite et κ un
témoin de profondeur.

Cette page est normative pour [VVA](../architecture/verification-pipeline.md)
§13.

---

## Démarrage rapide {#quick-start}

Utilisez des types enveloppes nominaux distincts pour préserver les frontières conceptuelles au lieu d'aplatir des strates indépendantes en entiers bruts :

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. Principe (NO-19) {#1-principle-no-19}

Le principe d'hygiène est une unique loi de réécriture :

> **NO-19.** Toute forme de surface Verum qui se nomme elle-même de
> manière réflexive (`Self`, `This`, `Same`, `Own`, le propre nom du type
> dans un argument de constructeur, les marqueurs `@recursive` /
> `@corecursive`, les variantes de cellule de chemin des HIT, la syntaxe
> de citation à l'intérieur de `meta`) doit être réductible à un triplet
> `(Φ, Φ^κ, t)` où :
>
> - **Φ** est un endofoncteur *explicite* sur la catégorie porteuse ;
> - **Φ^κ** est son itérée d'ordre κ avec κ un ordinal défini (1, ω,
>   ω^op, …) ;
> - **t** est un objet terminal ou fixe *nommé* atteint par l'itération.

Le triplet est un *témoin de profondeur* : l'existence de `(Φ, κ, t)`
signifie que l'autoréférence passe par un nombre défini d'étapes de
M-itération, et le noyau peut refuser toute utilisation réflexive qui
forcerait `dp(self) ≥ dp(carrier) + 1`. C'est exactement l'inégalité que
[Yanofsky 2003](https://arxiv.org/abs/math/0305282) démontre être
requise pour le schéma universel de paradoxe ; la bloquer en surface
ferme simultanément Russell, Curry, Cantor, Burali-Forti, Tarski,
Lawvere, Girard, les diagonales à la Gödel, Löb et Grelling–Nelson.

Verum se situe ici entre deux extrêmes :

- **Coq / Lean / Agda** : interdisent l'imprédicativité par une
  vérification de positivité stricte sur les constructeurs inductifs,
  puis corrigent les problèmes restants au cas par cas (option `Set`
  imprédicatif/`Prop` de Coq, preuve de correction de l'axiome de
  quotient de Lean, `--without-K` d'Agda). Chaque système internalise un
  ensemble *différent* de garde-fous contre les paradoxes.
- **Haskell / OCaml** : ne bloquent pas du tout les paradoxes (le
  Système F admet un typage à la Russell si `forall a. a` est habité ;
  la correction vient de l'exécution).

La position de Verum : une règle unique (`K-Refine` + l'hygiène
d'articulation comme relèvement en surface) ferme simultanément tous
les schémas de paradoxe, et le coût d'implémentation est borné par la
taille de la table de factorisation §13.2 — huit lignes.

---

## 2. La table d'hygiène (§13.2) {#2-the-hygiene-table-13-2}

| Forme de surface | Factorisation `(Φ, κ, t)` |
|---|---|
| `Self` (dans un corps de protocole) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| `&mut self` mutable | `(Id_via_write, 1, current)` |
| Inductif `Rec(...)` dans `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Co-inductif `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` avec `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Citation `quote { expr }` (`meta`) | `(Meta_lift, 1, expr_ast)` |

**Lecture des triplets.** Chaque triplet doit se lire comme : la forme
de surface dénote la κ-ième itérée de Φ appliquée à t.

- `(Id, 1, receiver_object)` — la factorisation triviale : `self` dans
  un corps de protocole est le récepteur, après une application du
  foncteur identité.
- `(T_succ, ω, least_fp)` — le type inductif est le plus petit point
  fixe du *foncteur successeur* `T_succ(X) = Base + Rec(X)`, atteint
  après ω itérations à partir de `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — le type co-inductif est le *plus
  grand* point fixe (ω^op = construction par limite inverse) de
  `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — une variante de cellule de chemin HIT
  `Loop() = Base..Base` dénote l'action d'un lacet `Loop : base = base`
  après ω itérations.
- `(Meta_lift, 1, expr_ast)` — citer une expression dans le méta-système
  correspond à une application de `Meta_lift`, le foncteur de promotion
  de la syntaxe vers l'AST.

Les factorisations comptent à deux endroits : **comme documentation**,
elles permettent au lecteur de comprendre la structure catégorique de
chaque construction ; **comme discipline du compilateur**, elles donnent
au noyau un κ défini à substituer dans le calcul de `dp` de `K-Refine`.

---

## 3. Application par le compilateur {#3-compiler-enforcement}

L'hygiène est étagée sur deux couches — un *rapporteur* qui expose le
profil d'un corpus et une *passe noyau* contraignante qui transforme les
autoréférences non factorisables en erreurs de compilation.

### 3.1 Le rapporteur d'audit {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # Adapté à l'intégration continue (CI)
```

Le rapporteur parcourt chaque fichier `.vr` sous le répertoire du manifeste du
projet courant (aucun argument positionnel de chemin n'est accepté), inspecte
les déclarations de types et de fonctions et classe chaque forme de surface
autoréférentielle selon la table §13.2. Il n'est pas bloquant — son objectif
est d'exposer le profil d'hygiène du corpus afin que les auteurs puissent
l'examiner.

Surfaces reconnues :

| Surface détectée | Classe d'hygiène | Factorisation |
|---|---|---|
| `type T is Base \| Rec(T)` (autoréférence par chemin) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (autoréférence générique) | `inductive` | comme ci-dessus |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (variante de cellule de chemin) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (corps de newtype) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

Le parcours de récursion est délibérément conservateur : il descend à
travers `TypeKind::{Path, Generic, Tuple, Array, Slice, Function,
Reference, DependentApp, PathType}` afin de détecter la récursion à
travers toute position de type imbriquée, mais il ne suit pas les alias
de type. Le conservatisme dans cette direction (faux négatifs) est
acceptable ; la direction inverse (sur-signalement) bloquerait du code
valide.

**Exemple de sortie :**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

La sortie JSON reflète exactement les mêmes données avec
`schema_version: 1` pour une consommation déterministe en CI.

### 3.2 La porte d'hygiène stricte {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

La porte stricte élève la vérification d'hygiène d'un rapport informatif à un
échec bloquant en CI. Elle parcourt chaque fichier `.vr` sous le répertoire du
manifeste du projet et inspecte les corps de fonctions :

1. Les méthodes dotées d'un paramètre récepteur `self` (où `self` et les
   projections associées telles que `Self.Item` ou `&mut self` sont
   légitimement liés par la déclaration englobante) sont autorisées.
2. Les fonctions libres sont vérifiées récursivement à travers leurs arbres
   d'expressions à la recherche d'occurrences brutes et non factorisées de
   `self`.
3. Toute occurrence brute de `self` dans le corps d'une fonction libre est
   signalée avec le code `E_HYGIENE_UNFACTORED_SELF`, ce qui fait quitter
   `verum audit --hygiene-strict` avec un code de sortie non nul.

Lorsque l'hygiène stricte est activée en CI, les références `self` non
factorisées font échouer la compilation mécaniquement ; `--hygiene` fournit le
profil informatif complémentaire sur les surfaces inductives, co-inductives,
HIT, newtype, récursives et corécursives.

---

## 4. Exemples détaillés {#4-worked-examples}

### 4.1 `Nat` — l'inductif canonique {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Classification du rapporteur : `inductive`, factorisation
`(T_succ, ω, least_fp)`. Le foncteur successeur `T_succ(X) = 1 + X`
possède son plus petit point fixe à ω itérations à partir de `Zero` — la
construction bien connue de ℕ comme algèbre initiale de la monade
`Maybe`.

En termes de `K-Refine` : `dp(Nat) = 1` (une étape de M-itération
au-delà de l'univers de ses constructeurs), de sorte que tout prédicat
sur `Nat` doit satisfaire `dp(P) < 2` — c.-à-d. que `P` vit à un univers
≤ 1. Un prédicat tel que `Nat.eq` vit à l'univers 0 et satisfait
l'inégalité ; le prédicat diagonal `λ n. ¬(P_n n)` (à la Russell)
pousserait `dp(P)` au-delà du seuil et est rejeté.

### 4.2 `Stream<A>` — le co-inductif canonique {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Classification du rapporteur : `coinductive`, factorisation
`(T_prod, ω^op, greatest_fp)`. Le foncteur `T_prod_A(X) = A × X` possède
son plus grand point fixe en tant que limite inverse — le dual
catégorique du cas inductif. La productivité (chaque étape d'observation
termine) constitue le versant co-récursion de `K-Refine`.

### 4.3 `S1` — un cercle (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Classification du rapporteur : `higher-inductive`, factorisation
`(path_action, ω, base)`. La variante de cellule de chemin
`Loop() = Base..Base` dénote l'action d'un lacet dans le porteur — le
contenu homotopique qui distingue un HIT d'un type inductif ordinaire.
La factorisation κ = ω indique qu'un nombre arbitraire d'itérations de
l'action du lacet est admissible (`Loop ∘ Loop ∘ Loop = Loop` en
homotopie).

### 4.4 Fonctions `@recursive` et `@corecursive` {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` se factorise en `(unfold_f, ω, fix_f)` — dépliage
explicite de la fonction jusqu'à son point fixe. `@corecursive` se
factorise dualement en `(corec_g, ω^op, fix_g)`. L'attribut est le
marqueur de surface que classe le rapporteur ; la passe noyau vérifie en
outre la terminaison / productivité à l'intérieur du corps.

---

## 5. Relation aux autres systèmes {#5-relation-to-other-systems}

| Système | Comment il bloque le schéma de paradoxe de Yanofsky |
|---|---|
| Coq | Vérification de positivité stricte sur `Inductive` ; option `Prop` imprédicatif ; revue de correction par axiome (`Acc` pour la récursion bien fondée). |
| Lean 4 | Positivité stricte ; correction de l'axiome de quotient intégrée au noyau ; pas de `Type` imprédicatif. |
| Agda | Drapeau `--without-K` ; vérificateur de positivité ; pas d'imprédicativité ; types dimensionnés en option. |
| Idris 2 | Théorie des types quantitatifs ; vérificateur de totalité qui rejette la co-récursion non productive. |
| F* | Sous-types de raffinement avec décharge SMT ; aucune prise en charge native des HIT. |
| Verum (celui-ci) | Règle noyau unique `K-Refine` (`dp(P) < dp(A) + 1`) + hygiène d'articulation comme relèvement en surface. La table §13.2 est l'énumération *complète* des formes de surface autoréférentielles ; chaque forme correspond à un triplet que le noyau peut substituer dans la vérification de profondeur. |

Le compromis adopté par Verum privilégie *l'uniformité sur l'étendue* :
une seule règle couvre toutes les formes de paradoxe, au prix d'exiger
que toute construction autoréférentielle dispose d'une entrée au §13.2.
De nouvelles constructions autoréférentielles nécessitent une extension
de la table d'hygiène avant d'être légales en syntaxe de surface.

---

## 6. Où chercher dans la base de code {#6-where-to-look-in-the-codebase}

| Surface | Source |
|---------|--------|
| Rapporteur — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Porte stricte — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), contrôlée via `crates/verum_cli/src/commands/audit_gate.rs` |
| Diagnostic `E_HYGIENE_UNFACTORED_SELF` | `crates/verum_cli/src/commands/audit.rs` |
| Suite de régression des formes de surface | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Primitives côté noyau | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Surface d'implémentation — les primitives côté noyau {#7-implementation-surface-the-kernel-side-primitives}

La discipline d'hygiène d'articulation vit dans trois modules du noyau
(catalogués dans [la carte des modules du noyau](./kernel-module-map.md)) :

| Module | Rôle |
|--------|------|
| `verum_kernel::factorisation` | Types de données `FactorisationSystem` + `Factorisation`, prédicat décidable `is_orthogonal`, constructeur algorithmique `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` pour la profondeur de M-itération finie (Diakrisis T-2f*) ; `m_depth_omega(term) -> OrdinalDepth` pour la profondeur modale à valeurs ordinales (stratification transfinie du théorème 136.T) ; point d'entrée de règle noyau `check_refine_omega` conditionnant la formation de type de raffinement à `md^ω(P) < md^ω(A) + 1` |
| `verum_kernel::truncation` | n-troncature `τ_{≤n}` (Lurie HTT 5.5.6) utilisée dans la factorisation de cellule de chemin HIT `(loop_action, ω, base)` |

Le triplet `(Φ, κ, t)` du §1 correspond directement à :
- `Φ` ↔ un générateur de classe `FactorisationSystem.left_class_name` / `Factorisation.left_factor`,
- `κ` ↔ une valeur `OrdinalDepth` en forme normale de Cantor,
- `t` ↔ un enregistrement `truncation::Truncation` (portant `level: Ordinal`).

Les passes `verum audit --hygiene` et `--hygiene-strict` de la CLI sont des
parcours d'AST sur les déclarations du projet qui rejettent les références
`self` brutes non factorisées avec `E_HYGIENE_UNFACTORED_SELF` (séparément
des primitives dans le noyau `verum_kernel::{factorisation, depth, truncation}`).

## 8. Pour aller plus loin {#8-further-reading}

- [Carte des modules du noyau](./kernel-module-map.md) — inventaire
  complet des modules du noyau utilisés par cette discipline.
- [Noyau de confiance](./trusted-kernel.md) — la règle `K-Refine` et sa
  métathéorie.
- [Introduction Cubique / HoTT](./cubical-hott.md) — cellules de chemin
  HIT, à l'origine de la factorisation `(loop_action, ω, base)`.
- [Axiomes de cadre](./framework-axioms.md) — comment les surfaces
  liées à des axiomes interagissent avec la vérification d'hygiène.
- [Tour de réflexion](./reflection-tower.md) — la couche de
  méta-correction fondée sur MSFS sous laquelle vit la discipline
  d'hygiène.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
