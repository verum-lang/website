---
sidebar_position: 6
title: "kernel_v0 — métathéorie d’amorçage de Verum"
description: "Descriptions des règles d’amorçage côté Verum, leur manifeste et la frontière entre politique d’audit et vérificateur exécutable auto-hébergé."
slug: "/fr/docs/verification/kernel-v0"
locale: "fr"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — métathéorie d’amorçage de Verum {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` est le miroir **en langage Verum** du
vérificateur de termes de preuve de la base de confiance de l’implémentation hôte. Il réside
dans `core/verify/kernel_v0/` et embarque une description de règles à 10 règles
auditable à la main, utilisée par le manifeste d’amorçage et ses audits. Son
existence n’établit ni toutes les autres règles du noyau, ni une implémentation de
vérification auto-hébergée.

L’objectif architectural est un vérificateur Verum exécutable doté d’une chaîne
d’amorçage vérifiable. L’emplacement actuel du registre est une enveloppe Rust : il appelle
le vérificateur direct puis inspecte les manifestes de règles et la politique. L’auto-hébergement
requiert une implémentation supplémentaire ainsi qu’un argument de confiance de compilation.

Pour l’architecture en couches à trois niveaux de règles, voir
[Noyau de confiance](./trusted-kernel.md). Pour le test différentiel
à trois noyaux — incluant `kernel_v0` comme troisième
emplacement algorithmique — voir
[Architecture à trois noyaux](./two-kernel-architecture.md).

## Démarrage rapide {#quick-start}

Vérifiez un lemme minimal de préservation de l’ordre contrôlé proprement sous la frontière de confiance du noyau :

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. Vue d’ensemble architecturale {#1-the-architectural-picture}

```text
Descriptions de règles côté Verum → manifeste d’amorçage et citations
                                                   ↓
.vproof → Certificate::verify direct → contrôles de manifeste/politique
                                                   ↓
                              verdict de l’emplacement de registre kernel_v0
```

Le manifeste classe les règles comme déchargées structurellement, attribuées à un
cadre, ou portant une obligation en suspens. Une liste vide d’IOU en suspens
est une propriété de cette classification. Elle ne signifie pas que chaque résultat
cité a été rejoué comme preuve locale ni que la sûreté de l’implémentation
découle de la liste.

## 2. Les 10 règles minimales {#2-the-10-minimal-rules}

| Règle | Fichier | Statut | Description |
|-------|---------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | Recherche de variable dans le contexte : `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — stratification des univers, polymorphe sur les expressions de niveau (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Formation de type Π : `(A:U(n)) → (B:U(m))` dans `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | Introduction de λ : le type du corps sous lieur donne le type Π |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Élimination par application + substitution |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | La β-réduction `(λx.M) N ⤳ M[N/x]` préserve le type |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | η-équivalence `λx.(f x) ≡ f` lorsque `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Sous-typage (cumulativité des univers) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Admission d’axiomes sensible à la fondation (Prop uniquement) |
| K-Pos | `rules/k_pos.vr` | Proved | Contrôle de positivité (Berardi 1998 — non positif ⇒ ⊥) |

Le manifeste d’amorçage à dix règles utilise son propre `DischargeStatus`.
Il classe quatre règles comme déchargées structurellement et six comme
`DischargedByFramework`. Cette étiquette enregistre une citation. L’inventaire distinct
des schémas de règles du noyau utilise `UnverifiedFrameworkReference` pour les
citations non vérifiées et suit explicitement les jugements de modèle manquants.
[Axiomes de cadre](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

La porte d’audit `verum audit --kernel-v0-roster` parcourt le
manifeste et confirme que chaque règle dispose de son fichier `.vr`
correspondant. Une dérive entre le manifeste et le système de fichiers provoque un échec de compilation.

## 3. Base de confiance — ce que lit l’auditeur {#3-trust-base-what-the-auditor-reads}

La base de confiance est suffisamment réduite pour qu’un auditeur puisse la lire
de bout en bout :

| Composant | Contribution à la confiance |
|---|---|
| Module `proof_checker` | Vérificateur CoC étendu (Π/Σ/Id, types inductifs indexés du premier ordre et définitions locales transparentes avec polymorphisme d’univers) — 17 règles, `infer` + `check` bidirectionnel |
| Source Verum `kernel_v0/` | Miroir à 10 règles auditable à la main ; un fichier par règle plus les lemmes de sûreté |
| Vérificateur de manifeste | Contrôle de typage structurel + propreté d’audit du manifeste + empreinte de méta-sûreté + répartition intrinsèque stricte par règle |

Les descriptions côté Verum rendent les jugements et obligations inspectables dans
le langage. Une revendication complète d’auto-hébergement nécessite en outre l’exécution
du vérificateur, la préservation à travers son compilateur et une chaîne explicite
de confiance d’amorçage. Changer uniquement le langage d’implémentation ne décharge pas
ces obligations.

## 4. Le rôle dans le noyau différentiel {#4-the-differential-kernel-role}

`kernel_v0` est le **troisième emplacement** dans
`verum audit --differential-kernel` :

| Emplacement | Implémentation | Statut |
|-------------|----------------|--------|
| 1 | `proof_checker` (Algorithme A — bidirectionnel + WHNF) | actif |
| 2 | `proof_checker_nbe` (Algorithme B — NbE) | actif |
| 3 | `KernelV0Kernel` (Algorithme C — vérificateur piloté par manifeste consommant le manifeste source Verum `kernel_v0/`) | actif |

L’invariant de la porte différentielle se renforce : chaque certificat
est comparé entre les emplacements de registre sélectionnés. Le troisième emplacement dépend
du premier ; tout désaccord exige l’inspection tant des résultats de vérification
de termes que des résultats de politique.

## 5. L’organisation des fichiers {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← vue d’ensemble architecturale
├── mod.vr                    ← agrégateur de modules
├── core_term.vr              ← inductif CoreTerm (reflète proof_checker::Term)
├── context.vr                ← Context (pile de types indexée par de Bruijn)
├── judgment.vr               ← jugement Γ ⊢ t : T (bien-typage)
├── soundness.vr              ← lemme de sûreté de haut niveau
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← vue d’ensemble des lemmes
    ├── mod.vr                ← agrégateur de lemmes
    ├── beta.vr               ← β-confluence (lemme de Newman)
    ├── eta.vr                ← η-confluence
    ├── sub.vr                ← réflexivité/transitivité du sous-typage
    ├── subst.vr              ← lemme de substitution
    └── cartesian.vr          ← fermeture cartésienne des contextes
```

Chaque fichier est du source Verum lisible à la main.

## 6. Verbosité par règle — exemple détaillé de `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Un fichier représentatif (`rules/k_var.vr`) contient :

- Le jugement : `Γ ⊢ Var(n) : Γ[n]` pour un contexte bien formé.
- L’encodage Verum `introduce_var` (défini dans `judgment.vr` et
  réexporté par `rules/k_var.vr`), renvoyant `Maybe<Derivation>` — une
  dérivation de variable lorsque la recherche réussit, et `None` sinon.
- Le théorème arithmétique de sûreté des bornes d’indice `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  annoté avec `@verify(formal)` et `@kernel_discharge("kernel_var_strict")`
  et déchargé via `proof by auto;`.

Chacun des 10 fichiers de règles suit la même structure — jugement +
encodage + lemme + décharge ou admission. Les auditeurs lisent le fichier
de bout en bout sans dépendances externes.

## 7. Lire la liste d’amorçage {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` liste pour chaque entrée du manifeste
le nom de règle, le symbole de lemme, le fichier source et le statut d’amorçage. Les lignes classées
comme `discharged_by_framework` incluent également le chemin du lemme local, l’identifiant
de cadre et la citation amont. L’audit contrôle la liste par rapport aux
fichiers source. Vérifier la preuve citée et sa correspondance avec la
règle d’amorçage nécessite des preuves distinctes.

## 8. Pourquoi un miroir distinct côté Verum {#8-why-a-separate-verum-side-mirror}

Le miroir expose les jugements visés, leurs dépendances et leur
présentation au niveau source. Il prend en charge les contrôles de dérive de manifeste et fournit
une interface pour un éventuel vérificateur Verum exécutable.

La porte différentielle existante compare les algorithmes direct et NbE ;
son emplacement d’amorçage ajoute des contrôles sur le manifeste du miroir tout en réutilisant le
verdict direct. Il s’agit d’une infrastructure d’audit utile dotée d’une frontière claire,
et non de la preuve qu’une seconde implémentation s’exécute déjà en Verum.

## 9. Références croisées {#9-cross-references}

- [Noyau de confiance](./trusted-kernel.md) — l’architecture de règles
  en trois couches.
- [Architecture à trois noyaux](./two-kernel-architecture.md) —
  la couche différentielle où `kernel_v0` est enregistré comme
  troisième emplacement algorithmique (Algorithme C).
- [Tour de réflexion](./reflection-tower.md) — la couche de méta-sûreté
  au-dessus des noyaux.
- [Portes de sûreté](./soundness-gates.md) — la formalisation
  au niveau des prédicats.
- [Protocole d’audit](../architecture-types/audit-protocol.md) —
  les portes `--kernel-v0-roster` et `--soundness-iou`.
