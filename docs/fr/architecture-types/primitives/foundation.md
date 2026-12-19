---
sidebar_position: 6
title: "Foundation — profil métathéorique"
description: "La primitive Foundation : ZFC-2-inacc, HoTT, Cubical, CIC, MLTT, EFF, personnalisé — chaque cog déclare le profil fondationnel sur lequel repose son corpus de preuves."
slug: "/fr/docs/architecture-types/primitives/foundation"
locale: "fr"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "5322644ce211488a"
---

# Foundation — profil métathéorique {#foundation-meta-theoretic-profile}

Une **fondation** (`Foundation`) dans ATS-V est le profil
métathéorique sur lequel repose le corpus de preuves d'un cog. La
machinerie de vérification de Verum admet plusieurs fondations, et
toutes les paires ne sont pas automatiquement compatibles — composer
deux cogs dont les fondations se contredisent sans foncteur-pont
explicite déclenche
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

La primitive Foundation répond à la question *« sous quel univers
mathématique vit le corpus de preuves de ce cog ? »* et est
énumérable via `verum audit --framework-axioms`.

## 1. La variante Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (nom, citation)
```

Six profils canoniques plus une soupape de sortie personnalisée.

| Fondation | Lecture | Usage typique |
|-----------|---------|---------------|
| **ZfcTwoInacc** | Théorie des ensembles de Zermelo-Fraenkel + 2 cardinaux fortement inaccessibles | Valeur par défaut. Les règles du noyau de Verum sont sûres sous ce profil. |
| **Hott** | Théorie des types homotopiques (fondations univalentes) | Types inductifs supérieurs, équivalences comme égalité. |
| **Cubical** | Théorie des types cubiques | Interprétation computationnelle des types de chemins de HoTT. |
| **Cic** | Calcul des constructions inductives | La fondation de Coq. |
| **Mltt** | Théorie des types de Martin-Löf | Le noyau intuitionniste de la théorie des types dépendants. |
| **Eff** | Théorie des types à effets (*effectful*) | Fondation orientée effets de calcul. |
| **CustomFoundation(name, citation)** | Spécifique au projet | Lorsque les six profils canoniques ne capturent pas le besoin. |

## 2. La valeur par défaut — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Lorsque `@arch_module(...)` ne spécifie pas de fondation, le
compilateur utilise par défaut `Foundation.ZfcTwoInacc`. C'est la
fondation sous laquelle :

- les règles du noyau de Verum sont prouvées sûres ;
- la hiérarchie d'univers du noyau de confiance est interprétable ;
- le niveau `REF^2` de la tour de réflexion se décharge.

Un projet qui ne déclare aucune fondation vit donc dans
ZFC + 2-inacc. La majorité du code de production y demeure.

## 3. Tableau de compatibilité des fondations {#3-foundation-compatibility-table}

Verum reconnaît un petit ensemble de paires de fondations comme
compatibles sans pont explicite :

| De | Vers | Citation |
|----|------|----------|
| `Cic` | `ZfcTwoInacc` | Interprétation ensembliste standard |
| `Mltt` | `ZfcTwoInacc` | Aczel 1978 |
| `Hott` | `Cubical` | Cohen, Coquand, Huber, Mörtberg 2018 |
| `Cubical` | `Hott` | (identique — bidirectionnel) |

Toutes les autres paires requièrent un attribut explicite
`@bridge_foundation(...)` citant le théorème d'interprétation
pertinent.

## 4. L'attribut `@bridge_foundation(...)` {#4-the-bridgefoundation-attribute}

Lorsque deux cogs reposant sur des fondations incompatibles doivent se
composer, le cog qui assure la passerelle déclare explicitement le
pont :

```verum
@bridge_foundation(
    from:     Foundation.Hott,
    to:       Foundation.ZfcTwoInacc,
    citation: "Voevodsky 2014 — simplicial set model of UF",
)
public fn lift_research_to_production(...) -> ...
```

Le pont :

- lève l'interdiction architecturale (`AP-005 FoundationDrift` ne se
  déclenche plus pour les compositions passant par ce pont) ;
- ajoute la citation à l'inventaire des axiomes de cadre du projet
  (`verum audit --framework-axioms` la signale) ;
- devient structurant — la sûreté du projet repose désormais sur le
  théorème d'interprétation cité.

## 5. Pourquoi les fondations comptent — conséquences sur la sûreté {#5-why-foundations-matter-soundness-consequences}

Une question naïve : *« pourquoi ne pas simplement admettre toutes les
fondations universellement ? »* Deux raisons :

### 5.1 Des fondations différentes ont des théorèmes différents {#5-1-different-foundations-have-different-theorems}

L'axiome d'univalence de Voevodsky est un théorème de HoTT mais n'est
*pas* admissible en MLTT pure. Un cog dont la preuve repose sur
l'univalence ne peut pas être composé de façon sûre avec un cog qui
rejette l'univalence — à moins qu'il n'existe un pont rendant le
résultat cité démontrable dans la fondation réceptrice.

La primitive Foundation empêche la composition silencieuse qui
permettrait autrement à un théorème propre à HoTT de s'infiltrer dans
un corpus de preuves fondé sur MLTT.

### 5.2 Des fondations différentes ont des hiérarchies d'*univers* différentes {#5-2-different-foundations-have-different-universe-hierarchies}

ZFC + 2-inacc fournit une suite d'univers `U_0 ⊆ U_1 ⊆ U_2` modélisés
par les cardinaux inaccessibles. CIC possède sa propre hiérarchie
d'univers qui n'est *pas* directement interprétable dans ZFC pure.
Mélanger des types d'univers entre fondations sans pont produit des
vérifications de niveaux d'univers silencieusement erronées.

La vérification à la compilation de la primitive Foundation protège
contre cette dérive.

## 6. L'intégration `verum audit --framework-axioms` {#6-the-verum-audit-framework-axioms-integration}

La déclaration Foundation de chaque cog est énumérée par l'audit des
axiomes de cadre. La sortie regroupe par fondation :

```text
$ verum audit --framework-axioms

Framework axiom inventory · 2026-05-02

foundation: ZfcTwoInacc                     (default — implicit)
  cogs: 256
  axioms cited: 17
    - K-Universe-Ascent           (verum_internal_meta)
    - K-Norm                      (verum_internal_meta)
    - separation_logic_alignment  (verum_internal)
    ...

foundation: Hott                            (declared in 8 cogs)
  cogs: 8
  axioms cited: 3
    - voevodsky_univalence_axiom  (HoTT-Book 2.10.3)
    - hott_function_extensionality (HoTT-Book 2.9.3)
    ...

bridge_foundation: Hott → ZfcTwoInacc       (declared in 1 cog)
  citation: "Voevodsky 2014 — simplicial set model of UF"
  cogs using bridge: 8
```

L'inventaire rend la frontière de confiance *complète* du projet
lisible par machine : chaque fondation déclarée, chaque pont cité,
chaque axiome propre à une fondation énuméré.

## 7. Fondations personnalisées {#7-custom-foundations}

Les projets ayant des exigences fondationnelles hors des six profils
canoniques utilisent `CustomFoundation(name, citation)` :

```verum
@arch_module(
    foundation: Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — λΠ-calculus modulo",
    ),
)
module my_app.lambda_pi_dispatch;
```

Les fondations personnalisées :

- portent obligatoirement une *citation* — sans source publiée, la
  fondation n'est pas admissible ;
- sont *opaques* vis-à-vis du tableau de compatibilité — toute
  composition avec une fondation non personnalisée exige un pont
  explicite ;
- sont énumérées séparément dans `--framework-axioms`.

## 8. Interaction entre Foundation et le cycle de vie CVE {#8-foundation-and-cve-lifecycle-interaction}

Une interaction subtile : le cycle de vie CVE le plus fort qu'un cog
puisse déclarer est borné par sa `Foundation`. Plus précisément :

- un cog `[T]` Theorem sous une fondation canonique est pleinement
  structurant ;
- un cog `[T]` Theorem sous une `CustomFoundation` exige que la
  citation admette le théorème ; sinon, le statut le plus fort
  admissible est `[P]` Postulate.

Cette borne est appliquée par la vérification L4 de
`verum audit --bundle` : un cog dont le `Lifecycle` dépasse la force
admise par sa `Foundation` est signalé comme
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023).

## 9. Exemple détaillé — projet multi-fondations {#9-worked-example-multi-foundation-project}

Un projet à forte composante de recherche mêle une production fondée
sur ZFC et une recherche fondée sur HoTT :

```verum
// Cog de production — fondé sur ZFC
@arch_module(
    lifecycle:  Lifecycle.Theorem("v3.2"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Cog de recherche — fondé sur HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog pont — interprétation explicite
@arch_module(lifecycle: Lifecycle.Postulate(
    "Voevodsky 2014 · simplicial set model"
))
@bridge_foundation(from: Foundation.Hott, to: Foundation.ZfcTwoInacc,
                   citation: "Voevodsky 2014")
module my_app.bridges.hott_to_zfc;
```

La chronique d'audit énumère alors :

- 256 cogs sous `ZfcTwoInacc` ;
- 8 cogs sous `Hott` ;
- 1 pont explicite entre les deux ;
- le théorème d'interprétation cité (Voevodsky 2014) en tant
  qu'axiome de cadre.

La composition est bien typée au niveau architectural ; le pont
constitue l'hypothèse structurante.

## 10. Références croisées {#10-cross-references}

- [Primitive Lifecycle](./lifecycle.md) — la taxonomie CVE à 7
  symboles qui interagit avec Foundation.
- [Shape](./shape.md) — le porteur agrégé.
- [Anti-motif AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Anti-motif AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Vérification → axiomes de cadre](../../verification/framework-axioms.md)
  — la machinerie complète d'inventaire.
- [Vérification → tour de réflexion](../../verification/reflection-tower.md)
  — la hiérarchie métathéorique à laquelle Foundation participe.
