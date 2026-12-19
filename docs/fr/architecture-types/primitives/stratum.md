---
sidebar_position: 8
title: "Stratum — strate d'admissibilité logique"
description: "La primitive MsfsStratum : le profil d'admissibilité logique d'un cog (LFnd / LCls / LClsTop / LAbs — constructif / classique / classique+réflexion / absolu). LAbs est inadmissible par AFN-T α."
slug: "/fr/docs/architecture-types/primitives/stratum"
locale: "fr"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "090e61af192a65d7"
---

# Stratum — strate d'admissibilité logique {#stratum-logical-admissibility-stratum}

Une **strate** (*stratum*) dans ATS-V est le **profil d'admissibilité
logique** d'un cog : quels principes de raisonnement son contenu est
autorisé à utiliser, et sous quels profils `Foundation` il est par
conséquent admissible. La primitive `Stratum` répond à la question :
*« quel engagement logique ce cog porte-t-il ? »*

:::info{title="Emprunt de noms — et non la stratification MSFS de 𝔐"}
Les noms de variantes `LFnd` / `LCls` / `LClsTop` / `LAbs` sont empruntés
à MSFS ([Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
mais la strate ATS-V mesure une **autre notion**. Dans MSFS proprement
dit, les strates classent les objets de l'espace des modules `𝔐` **par
rôle** — `L_Fnd` = fondations riches (R1)–(R5), `L_Cls` = *classifieurs*
(M1)–(M5) (des méta-cadres tels que les ∞-cosmoi ou les fondations
univalentes, et non des « systèmes classiques »), `L_Cls^⊤` = classifieurs
maximaux — tandis que la strate ATS-V gradue l'*engagement de
raisonnement* d'un cog : constructif → classique → classique + réflexion →
absolu. Les deux échelles ne se rejoignent qu'au sommet : `LAbs` est
inadmissible ici *parce que* AFN-T y prouve `L_Abs = ∅`. Pour la
coordonnée MSFS fidèle à l'article d'un théorème, voir
[Coordonnée MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Quatre strates, par ordre croissant d'engagement logique :

| Strate | Lecture | Admissibilité |
|--------|---------|---------------|
| **LFnd** | Niveau fondationnel — contenu de base | toujours admissible |
| **LCls** | Niveau classique — raisonnement classique | admissible sous des fondations classiques |
| **LClsTop** | Niveau classique-sommet — classique avec réflexion de niveau supérieur | admissible sous décharge de tour de réflexion |
| **LAbs** | Niveau absolu — quantification absolue / réflexive | **inadmissible** par AFN-T α (MSFS Théorème 5.1) |

## 1. Pourquoi une stratification ? {#1-why-a-stratification}

La discipline MSFS répond à un problème bien connu des mathématiques
fondationnelles : à mesure que l'on monte en force démonstrative, on
acquiert des principes de raisonnement plus puissants, mais aussi un
risque d'incohérence plus élevé. Une stratification saine maintient les
contenus forts *adressables* (on peut raisonner à leur sujet et transporter
des résultats entre strates) tout en empêchant un contenu fort de
*contaminer* les strates plus faibles.

`MsfsStratum` en Verum fait de cette stratification une notion de première
classe. La strate d'un cog est déclarée et joue un rôle structurant dans
[`AP-007 StratumAdmissibility`](../anti-patterns/classical.md#ap-007).

## 2. Les quatre strates en détail {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fondationnel {#2-1-lfnd-foundational}

Le niveau de base. Le contenu à ce niveau :

- N'utilise que le raisonnement constructif.
- Évite les principes classiques (LEM, AC).
- Est admissible sous tout profil `Foundation`.

C'est la strate par défaut pour le code applicatif. La plupart des cogs
sans déclaration explicite de strate reçoivent `LFnd` par défaut.

### 2.2 `LCls` — classique {#2-2-lcls-classical}

Le niveau classique. Le contenu à ce niveau :

- Peut utiliser des principes classiques (LEM, AC).
- Est admissible sous les fondations qui admettent ces principes
  (`ZfcTwoInacc`, `Cic`).
- N'est *pas* admissible sous les fondations purement constructives
  (`Hott`, `Cubical`).

Un cog en `LCls` interagissant avec un cog sous fondation `Hott` exige
un pont de raisonnement explicite.

### 2.3 `LClsTop` — classique avec réflexion de niveau supérieur {#2-3-lclstop-classical-with-top-level-reflection}

Le niveau classique-sommet ajoute la réflexion de niveau supérieur — la
capacité de raisonner sur le propre prédicat de vérité de la métathéorie
au niveau supérieur. Le contenu à ce niveau :

- Utilise les principes classiques augmentés de la réflexion.
- Est admissible sous les fondations dont la métathéorie satisfait
  REF^k pour le k requis (voir [tour de réflexion](../../verification/reflection-tower.md)).

`LClsTop` est la strate la plus forte admissible sans risquer les
anomalies liées à la quantification absolue.

### 2.4 `LAbs` — absolu {#2-4-labs-absolute}

Le niveau absolu. Le contenu à ce niveau :

- Utilise la quantification absolue / réflexive.
- Est **inadmissible** par AFN-T α (MSFS Théorème 5.1).
- Déclarer un cog en `LAbs` déclenche un contrôle d'admissibilité de
  strate ; ce contrôle exige une certification explicite par extension
  de forcing.

En pratique, aucun code de production ne réside en `LAbs`. La variante
existe dans le système de types pour *empêcher* toute escalade
accidentelle — un cog devant mentionner du contenu `LAbs` doit le faire
via un certificat d'admissibilité explicite, jamais par héritage
silencieux.

## 3. Le contrôle d'admissibilité de strate {#3-the-stratum-admissibility-check}

`AP-007 StratumAdmissibility` se déclenche lorsqu'un cog qui n'est pas en
`LAbs` mentionne du contenu de strate `LAbs` sans certificat
d'admissibilité :

```verum
@arch_module(stratum: MsfsStratum.LFnd)
module my_app.production;

mount core.meta.absolute_reflective;     // <-- nom illustratif ;
                                         //     contenu de strate LAbs

// AP-007 se déclenche : un cog LFnd mentionne du contenu LAbs.
```

Le diagnostic propose l'une des actions suivantes :

1. Déplacer le contenu dans un cog `LAbs` muni d'un attribut
   `@admissibility_certificate(...)` explicite documentant l'argument
   d'extension de forcing.
2. Supprimer ce contenu (le code de production n'a généralement pas
   besoin de réflexion absolue).
3. Remplacer par du contenu `LClsTop` sous décharge explicite de
   réflexion.

## 4. L'attribut `@admissibility_certificate(...)` {#4-the-admissibilitycertificate-attribute}

Lorsqu'un contenu `LAbs` est véritablement nécessaire — typiquement pour des
corpus de preuves avancés — le certificat d'admissibilité rend l'admission
explicite :

```verum
@arch_module(stratum: MsfsStratum.LAbs)
@admissibility_certificate(
    method:    "forcing extension",
    citation:  "Shoenfield 1971 — absoluteness of forcing",
    condition: "ground model is L (the constructible hierarchy)",
)
module my_app.advanced.absolute_proof;
```

Le certificat :

- Lève l'interdiction d'inadmissibilité AFN-T α pour ce cog précis.
- Ajoute la citation à l'inventaire des axiomes de cadre.
- Devient structurellement déterminant dans la chronique d'audit du
  projet — la correction du projet repose alors sur le théorème
  d'absoluité cité.

## 5. L'audit des coordonnées MSFS {#5-the-msfs-coordinate-audit}

`verum audit --bundle` parcourt chaque cog annoté et vérifie la
*coordonnée* — la paire (Foundation, Stratum). Cette coordonnée doit être
admissible au regard du `Lifecycle` revendiqué par le cog :

| Foundation | Stratum | Lifecycle admissible |
|------------|---------|---------------------|
| ZfcTwoInacc | LFnd | tous |
| ZfcTwoInacc | LCls | Definition / Conditional / Theorem (avec LEM/AC cité) |
| ZfcTwoInacc | LClsTop | Postulate / Conditional |
| ZfcTwoInacc | LAbs | Postulate (avec certificat d'admissibilité) |
| Hott | LFnd | tous |
| Hott | LCls | Conditional (LEM admis comme ajout classique) |
| Hott | LClsTop | Postulate |
| Hott | LAbs | Postulate (avec certificat d'admissibilité) |

Les coordonnées hors de ce tableau déclenchent
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
lorsque le cog revendique son appartenance à `LAbs`, ou
[`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
lorsque le corps utilise des constructions issues d'une fondation
différente de celle déclarée.

## 6. Stratum et le motif de mélange de registres {#6-stratum-and-the-register-mixing-pattern}

Interaction subtile : l'anti-patron `AP-006 RegisterMixing` vérifie qu'un
même corps de preuve ne mélange pas deux *registres* MSFS (α-direct,
ε-indirect, classique, constructif) sans tactique explicite de pont entre
registres. Les registres sont *plus fins* que les strates — une même strate
prend en charge plusieurs registres.

La correspondance :

| Strate | Registres admissibles |
|--------|-----------------------|
| LFnd | α-constructif, ε-constructif |
| LCls | α-classique, ε-classique, ainsi que les registres LFnd |
| LClsTop | tous les registres |
| LAbs | tous les registres, ainsi que le registre absolu |

Un cog dont la strate admet plusieurs registres est autorisé à les
employer, mais leur mélange au sein d'un même corps de preuve requiert
toujours la tactique de pont entre registres.

## 7. Comportement par défaut de Stratum {#7-default-stratum-behaviour}

Les cogs sans déclaration explicite de strate reçoivent `LFnd` par défaut.
Il s'agit de la valeur par défaut la *plus restrictive* — le cog ne peut
pas mentionner de contenu classique sans au préalable :

1. Déclarer une strate supérieure via `@arch_module(stratum: ...)`, ou
2. Importer le contenu classique via un pont.

Ce comportement par défaut rend les cogs `LFnd` sûrs par construction.

## 8. Exemple concret — projet multi-strates {#8-worked-example-multi-stratum-project}

```verum
// Strate LFnd : code de production, entièrement constructif
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.production.payment;

// Strate LCls : contenu classique utilisé dans des théorèmes classiques connus
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Strate LClsTop : classique avec réflexion de niveau supérieur
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

L'audit parcourt le corpus et rapporte la strate de chaque cog :

```
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; M cross-cog violations.

  Cog                     Foundation      Stratum   Modality
  ──────────────────────  ──────────────  ────────  ────────
  …
```

Une ligne par cog, avec une colonne Stratum — il n'existe ni option
`--filter` ni résumé de distribution ; comptez la colonne si vous en
souhaitez un.

Avoir la majorité des cogs en `LFnd` constitue l'état sain. Gravir la
hiérarchie des strates est acceptable, mais doit résulter d'un choix
délibéré.

## 9. Références croisées {#9-cross-references}

- [Primitive Foundation](./foundation.md) — le profil métathéorique qui
  interagit avec `Stratum`.
- [Primitive Lifecycle](./lifecycle.md) — la taxonomie CVE à 7 symboles
  bornée par la force de la strate.
- [Anti-patron AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006).
- [Anti-patron AP-007 StratumAdmissibility](../anti-patterns/classical.md#ap-007).
- [Anti-patron AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) — le contrôle canonique d'admissibilité de strate.
- [Anti-patron AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) — alignement entre fondation du corps et fondation déclarée.
- [Vérification → coordonnée MSFS](../../verification/msfs-coord.md)
  — la machinerie opérationnelle des coordonnées MSFS.
- [Vérification → tour de réflexion](../../verification/reflection-tower.md)
  — l'échelle de décharge.
