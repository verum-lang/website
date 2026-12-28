---
sidebar_position: 8
title: "Stratum — strate d’admissibilité logique"
description: "La primitive MsfsStratum : le profil d’admissibilité logique d’un cog (LFnd / LCls / LClsTop / LAbs — constructif / classique / classique+réflexion / absolu). LAbs est inconditionnellement inadmissible par AFN-T α (AP-011)."
slug: "/fr/docs/architecture-types/primitives/stratum"
locale: "fr"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — strate d’admissibilité logique {#stratum-logical-admissibility-stratum}

Une **strate** (*stratum*) dans ATS-V est le **profil d’admissibilité
logique** d’un cog : quels principes de raisonnement son contenu est
autorisé à utiliser, et comment il se compose à travers le treillis des
strates. La primitive `Stratum` répond à la question : *« quel engagement
logique ce cog porte-t-il ? »*

:::info{title="Emprunt de noms — et non la stratification MSFS de 𝔐"}
Les noms de variantes `LFnd` / `LCls` / `LClsTop` / `LAbs` sont empruntés à
MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)), mais
la strate ATS-V mesure une **autre notion**. Dans MSFS proprement dit, les
strates classent les objets de l’espace des modules `𝔐` **par rôle** —
`L_Fnd` = fondations riches (R1)–(R5), `L_Cls` = *classifieurs* (M1)–(M5)
(des méta-cadres tels que les ∞-cosmoi ou les fondations univalentes, et non
des « systèmes classiques »), `L_Cls^⊤` = classifieurs maximaux — tandis que
la strate ATS-V gradue l’*engagement de raisonnement* d’un cog : constructif
→ classique → classique + réflexion → absolu. Les deux échelles ne se
rejoignent qu’au sommet : `LAbs` est inadmissible ici *parce que* AFN-T y
prouve `L_Abs = ∅`. Pour la coordonnée MSFS fidèle à l’article d’un
théorème, voir [Coordonnée MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Quatre strates, par ordre croissant d’engagement logique :

| Strate | Étiquette (`stratum_tag`) | Lecture | Admissibilité (`stratum_is_admissible`) |
|--------|---------------------------|---------|-----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Niveau fondationnel — contenu constructif de base | `true` (par défaut) |
| **`LCls`** | `"l_cls"` | Niveau classique — principes de raisonnement classique | `true` |
| **`LClsTop`** | `"l_cls_top"` | Niveau classique-sommet — raisonnement classique avec réflexion de niveau supérieur | `true` |
| **`LAbs`** | `"l_abs"` | Niveau absolu — quantification absolue / réflexive | `false` — **inconditionnellement inadmissible** par AFN-T α (MSFS Théorème 5.1) |

## 1. Pourquoi une stratification ? {#1-why-a-stratification}

La discipline MSFS répond à un problème fondamental en fondations
formelles : à mesure que l’on monte en force démonstrative, on acquiert des
principes de raisonnement plus puissants, mais aussi des engagements
métathéoriques plus forts. Une stratification explicite maintient les
contenus forts *adressables* tout en empêchant une affirmation non qualifiée
d’atteindre la frontière absolue impossible.

Le type `MsfsStratum` de Verum fait de cette stratification une notion de
première classe. La strate d’un cog est déclarée dans
`@arch_module(stratum: ...)` et imposée par
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
et l’invariant de corpus [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Les quatre strates en détail {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fondationnel {#2-1-lfnd-foundational}

Le niveau de base. Le contenu à ce niveau :

- utilise le raisonnement constructif sans axiomes classiques (LEM, AC) ;
- est admissible sous chaque profil `Foundation`.

C’est la strate par défaut dans `shape_default_for_unannotated()`. La
plupart des cogs applicatifs et de la bibliothèque standard restent au
niveau `LFnd`.

### 2.2 `LCls` — classique {#2-2-lcls-classical}

Le niveau classique. Le contenu à ce niveau :

- peut utiliser des principes classiques (tels que LEM ou AC) ;
- s’associe naturellement aux fondations classiques (`ZfcTwoInacc`, `Cic`) ;
- sous des fondations purement constructives (`Hott`, `Cubical`), les
  hypothèses classiques doivent être isolées comme conditions explicites ou
  ponts.

### 2.3 `LClsTop` — classique avec réflexion de niveau supérieur {#2-3-lclstop-classical-with-top-level-reflection}

Le niveau classique-sommet ajoute la réflexion de niveau supérieur — le
raisonnement sur des principes de réflexion au sommet de l’échelle
admissible :

- combine les principes classiques avec la décharge de la tour de réflexion
  (voir [tour de réflexion](../../verification/reflection-tower.md)) ;
- constitue la strate admissible la plus élevée dans ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — absolu {#2-4-labs-absolute}

Le niveau absolu représente la quantification absolue sans restriction, dont
AFN-T α (MSFS Théorème 5.1) prouve qu’elle est uniformément vide
(`L_Abs = ∅`) :

- `stratum_is_admissible(MsfsStratum.LAbs)` renvoie `false` sans condition
  (verrouillé par `stratum_l_abs_unique_inadmissible()` dans
  `core.architecture.types` et `msfs_stratum_l_abs_is_inadmissible` dans
  `verum_kernel::arch`) ;
- déclarer `stratum: MsfsStratum.LAbs` échoue inconditionnellement sur
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  à la sévérité `Error` ainsi que sur l’invariant de corpus
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

La variante existe dans `MsfsStratum` précisément afin qu’une tentative de
revendiquer la frontière absolue soit représentable, analysable et rejetée
de manière déterministe par le vérificateur plutôt qu’ignorée en silence.

## 3. La vérification d’admissibilité de strate {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) se déclenche à
la sévérité `Error` dès lors qu’un cog déclare `stratum: MsfsStratum.LAbs` :

```verum
// ERREUR : déclenche ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Résumé du diagnostic :

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

La remédiation consiste toujours à choisir une strate admissible parmi
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` correspondant à
la discipline de raisonnement effective du cog.

## 4. Pourquoi `LAbs` n’admet aucune dérogation — auxiliaires et composition {#4-why-labs-has-no-override-helpers-and-composition}

Contrairement aux appels inter-niveaux (`@bridge_tier`) ou aux coutures
inter-fondations (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs`
n’admet **aucun** attribut de dérogation ni certificat d’échappatoire :
AFN-T α prouve que la strate est vide, de sorte que la vérification sur un
cog isolé (`AP-011`) comme la vérification sur l’ensemble du corpus
(`CorpusInvariant.NoLAbsClaim`) la rejettent inconditionnellement.

À travers la composition par paires `compose(A, B)` dans
`verum_kernel::arch_composition` :

- si `A.stratum` ou `B.stratum` vaut `LAbs`, la composition est rejetée avec
  `AP-011 AbsoluteBoundaryAttempt` ;
- sinon, la forme composée prend la **borne inférieure** (`min`) sur la
  chaîne admissible `LFnd < LCls < LClsTop` : par exemple, composer un cog
  `LFnd` avec un cog `LCls` produit `LFnd`.

Auxiliaires purement données dans `core.architecture.types` (reflétés sur
`verum_kernel::arch::MsfsStratum`) :

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` pour `LAbs`,
  `true` pour `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — verrou de sûreté affirmant
  que `LAbs` est l’unique variante inadmissible.

## 5. Les audits de coordonnée MSFS et d’alignement de fondation {#5-the-msfs-coordinate-and-foundation-alignment-audits}

La déclaration par cog `(Foundation, MsfsStratum)` d’ATS-V fonctionne de
concert avec la machinerie de coordonnées MSFS au niveau des théorèmes de
Verum :

- **`verum audit --arch-corpus`** parcourt chaque cog annoté, rapporte les
  étiquettes `foundation` et `stratum` de chaque cog et exécute les
  vérifications d’anti-patrons câblées sur le corpus — y compris
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (`LAbs` inadmissible) et
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (incompatibilités de fondation inter-cogs). La vérification de fondation
  entre corps et déclaration
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  s’exécute dans `phase_ats_v` du compilateur (notez que
  `verum audit --arch-corpus` laisse `foreign_foundation_constructs` vide).
- **`verum audit --coord`**, **`--coord-consistency`** et **`--no-coord`**
  calculent et valident la coordonnée MSFS `(Framework, ν, τ)` au niveau des
  théorèmes sur les termes de preuve (voir
  [Coordonnée MSFS](../../verification/msfs-coord.md)).

Discipline d’appariement `(Foundation, Stratum)` recommandée :

| Fondation | Strate | Lifecycle typique |
|-----------|--------|-------------------|
| `ZfcTwoInacc` | `LFnd` | Tout statut admissible (`Definition`, `Conditional`, `Postulate`, `Theorem` avec clôture CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` avec hypothèses classiques explicites |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` sous décharge de la tour de réflexion |
| `Hott` / `Cubical` | `LFnd` | Contenu constructif univalent/cubique |
| Toute fondation | `LAbs` | **Interdit** (`AP-011` et `CorpusInvariant.NoLAbsClaim`) |

## 6. Strate et motif de mélange de registres {#6-stratum-and-the-register-mixing-pattern}

La strate (`MsfsStratum`) et
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) sont des
vérifications distinctes et complémentaires :

- **`MsfsStratum`** gradue l’*engagement de raisonnement logique* d’un cog
  (`LFnd` / `LCls` / `LClsTop` / `LAbs` interdit), imposé par `AP-011` et
  `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** impose l’interdiction antiphilosophique des
  registres CVE L6
  (`verum_kernel::arch_anti_pattern::check_register_mixing`) : les théorèmes
  formels ne doivent pas citer de registres épistémiques interdits
  (`ForbiddenRegisterKind` : `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) comme
  justification porteuse, quelle que soit la strate admissible occupée par
  le cog.

Même aux niveaux `LCls` ou `LClsTop`, les justifications porteuses doivent
demeurer structurelles, déchargées par le noyau ou formellement citées via
`@framework(...)`.

## 7. Comportement par défaut de la strate {#7-default-stratum-behaviour}

Les cogs sans champ `stratum:` explicite reçoivent par défaut
`MsfsStratum.LFnd` via `shape_default_for_unannotated()`. C’est le niveau
admissible le plus conservateur — les cogs restent constructifs par défaut
et optent explicitement pour `LCls` ou `LClsTop` lorsque nécessaire.

## 8. Exemple commenté — projet multi-strates {#8-worked-example-multi-stratum-project}

```verum
// Strate LFnd : code de production, base constructive
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// Strate LCls : contenu classique utilisé dans des théorèmes classiques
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

L’audit du corpus parcourt chaque cog annoté et affiche sa fondation, sa
strate, ses montages et son nombre de violations :

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

Une ligne par cog, avec la colonne `Stratum` affichant l’étiquette canonique
(`l_fnd`, `l_cls`, `l_cls_top`). Passer `--format json` pour inspecter ou
agréger programmatiquement le champ `stratum` depuis
`target/audit-reports/arch-corpus.json`.

Maintenir la majorité des cogs au niveau `LFnd` constitue la base saine ;
monter vers `LCls` ou `LClsTop` doit rester délibéré et explicite.

## 9. Références croisées {#9-cross-references}

- [Primitive Foundation](./foundation.md) — le profil métathéorique associé
  à `Stratum`.
- [Primitive Lifecycle](./lifecycle.md) — la taxonomie CVE à 7 symboles.
- [Primitive Composition](./composition.md) — sémantique de borne inférieure
  sur `LFnd < LCls < LClsTop`.
- [Primitive Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Anti-patron AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  citations de registres épistémiques interdits CVE L6.
- [Anti-patron AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  la vérification canonique d’admissibilité de strate (`stratum ≠ LAbs`).
- [Anti-patron AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  alignement entre la fondation du corps et la fondation déclarée.
- [Vérification → coordonnée MSFS](../../verification/msfs-coord.md) — la
  machinerie de coordonnées MSFS `(Framework, ν, τ)` au niveau des
  théorèmes.
- [Vérification → tour de réflexion](../../verification/reflection-tower.md) —
  les diagnostics de la tour de réflexion.
