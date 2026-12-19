---
sidebar_position: 9
title: "Shape — porteur agrégé"
description: "L'enregistrement Shape : l'agrégat de chaque primitive architecturale qu'un cog déclare. Lire et écrire des Shapes via @arch_module."
slug: "/fr/docs/architecture-types/primitives/shape"
locale: "fr"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "cff9692f130384a9"
---

# Shape — porteur agrégé {#shape-aggregate-carrier}

Une **Shape** dans ATS-V est le porteur agrégé — l'enregistrement qui
contient *toutes* les primitives architecturales déclarées par un cog,
regroupées en une unique valeur typée. La `Shape` est ce que lit le
vérificateur de types architecturaux, ce que consomment les portes d'audit
et ce sur quoi raisonne l'algèbre de composition du projet.

Si vous ne lisez qu'une seule étude détaillée d'ATS-V pour compléter les
autres, choisissez celle-ci — elle relie chaque primitive aux autres.

## 1. L'enregistrement Shape {#1-the-shape-record}

Le porteur en bibliothèque standard est `core.architecture.types.ModuleShape`.
Le compilateur utilise `verum_kernel::arch::Shape`. Tous deux conservent la
présence des champs de capacité séparément des listes stockées. Leurs
champs comprennent :

| Champ | Type | Ce qu'il transporte |
|-------|------|---------------------|
| `exposes` | `List<Capability>` | Capacités offertes aux autres composants |
| `requires` | `List<Capability>` | Capacités requises confrontées à l'inférence d'usage du corps |
| `capability_fields` | `CapabilityFieldPresence` | Indique si `requires` et `exposes` ont été rédigés explicitement, y compris sous forme de listes vides |
| `preserves` | `List<BoundaryInvariant>` | Les invariants de frontière (`Boundary`) que le cog respecte |
| `consumes` | `List<Text>` | Ressources d'exécution renouvelables ou à usage unique |
| `at_tier` | `Tier` | Placement d'exécution |
| `foundation` | `Foundation` | Profil métathéorique |
| `stratum` | `MsfsStratum` | Strate de modules MSFS |
| `cve_closure` | `CveClosure` | Synthèse du triplet C / V / E |
| `lifecycle` | `Lifecycle` | Statut CVE à 7 symboles |
| `composes_with` | `List<Text>` | Liste d'autorisation de composition |
| `strict` | `Bool` | Indique s'il faut appliquer les anti-patrons du mode strict |

La huitième primitive d'ATS-V — *Boundary* — ne correspond pas à un champ
unique de `Shape` ; elle est *synthétisée* à partir de `preserves`, des
signatures des fonctions publiques du cog, de l'encodage filaire global du
projet et de `physical_layer` déduit par défaut de la cible de déploiement.

## 2. Le triplet CveClosure {#2-the-cveclosure-triple}

`Shape.cve_closure` résume la posture du cog sur l'axe CVE sous forme d'un
enregistrement :

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Trois champs, chacun typé `Maybe` :

- **`constructive`** — `Some(description)` si le cog fournit un
  constructeur, accompagné d'une description libre ; `None` si le cog est
  uniquement descriptif.
- **`verifiable_strategy`** — `Some(strategy)` si le contenu du cog admet
  une stratégie de vérification issue de l'[échelle de vérification](../../verification/gradual-verification.md) ;
  `None` sinon.
- **`executable`** — `Some(extraction_command)` si le contenu du cog
  s'extrait ; `None` si le cog est purement théorique.

`CveClosure` est *redondant* avec `Lifecycle` (qui encode déjà l'état
C/V/E), mais fournit des informations plus fines pour les rapports d'audit.
Les deux doivent être cohérents ; une divergence déclenche
[`AP-015 DeclarationBodyDrift`](../anti-patterns/articulation.md#ap-015).

## 3. L'indicateur strict {#3-the-strict-flag}

`Shape.strict: Bool` contrôle l'exigence du vérificateur de types
architecturaux. Valeur par défaut : `false`.

En mode `strict: true` :

- `Lifecycle` est obligatoire. Un cog dépourvu de `lifecycle: ...` est
  rejeté.
- `Lifecycle.Interpretation` est interdit
  ([`AP-017`](../anti-patterns/articulation.md#ap-017)).
- Tous les avertissements sont promus au rang d'erreurs.
- Les indices d'inférence de capacités deviennent des déclarations
  obligatoires.

`strict: true` est le réglage recommandé pour les cogs de production. Les
bases de code matures activent le mode strict sur chaque cog annoté ; la
discipline est incrémentale — activez le mode strict un cog à la fois à
mesure qu'il mûrit.

## 4. L'attribut `@arch_module(...)` — surface complète {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes per call"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Some("explicit_settlement_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module payment.settlement;
```

Chaque champ est facultatif. Les valeurs par défaut sont cohérentes :

| Champ | Valeur par défaut |
|-------|-------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` (en mode non strict) |
| `at_tier` | `Tier.Aot` |
| `exposes` | Contrainte omise ; la liste stockée est vide |
| `requires` | Contrainte omise ; la liste stockée est vide |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | (valeur par défaut permissive — imports autorisés) |
| `cve_closure` | tous à `None` |
| `strict` | `false` |

L'analyseur syntaxique mémorise si chaque champ de capacité était présent.
Un `requires: []` explicite restreint les capacités requises à l'ensemble
vide ; omettre le champ n'affirme aucune restriction de ce type. `exposes`
possède son propre indicateur de présence. Le porteur Verum `ModuleShape`
conserve ces deux indicateurs dans `capability_fields` ; une liste inférée
ne devient jamais une intention rédigée par l'auteur.

Un cog dont la `Shape` n'utilise que les valeurs par défaut ne porte aucune
information architecturale au-delà de son existence. Le compilateur ne le
rejette pas, mais la chronique d'audit le marque comme `unannotated` et
`verum audit --arch-coverage` le signale comme un déficit de couverture.

## 5. Comment la Shape est vérifiée {#5-how-the-shape-is-checked}

Le vérificateur de types architecturaux vérifie la `Shape` par rapport au
corps du cog en cinq phases :

1. **Validation des champs.** Le type de chaque champ est vérifié
   indépendamment. Les valeurs invalides (`Foundation.UnknownProfile(...)`
   sans citation) sont rejetées.
2. **Corps par rapport à la Shape.** Les capacités inférées du corps sont
   comparées à une contrainte `requires` explicitement déclarée. Une
   capacité extérieure à cette contrainte déclenche `AP-001`. Une exigence
   omise reste non contrainte. `exposes` décrit une surface offerte et ne
   peut pas élargir les permissions du corps. Les appels non résolus
   restent visibles ; un résultat partiel ne permet pas d'établir que des
   capacités déclarées mais inutilisées sont superflues.
3. **Graphe inter-cogs.** Les arêtes `composes_with` sont parcourues à
   l'échelle du projet. Les cycles déclenchent `AP-003`. L'ordonnancement
   de `Lifecycle` déclenche `AP-009` / `AP-026`. La compatibilité de
   `Foundation` déclenche `AP-005`.
4. **Cohérence de clôture CVE.** `Lifecycle` et `CveClosure` sont croisés
   pour vérifier leur cohérence. Les divergences déclenchent `AP-015`.
5. **Contrôles de mode strict.** Si `strict: true`, les règles de la §3
   sont appliquées.

Chaque phase émet ses propres diagnostics assortis de codes RFC stables.

## 6. Lire les Shapes d'un projet {#6-reading-a-project-s-shapes}

`verum audit --arch-corpus` parcourt chaque cog annoté et émet un
inventaire structuré :

```text
$ verum audit --arch-corpus

corpus: 267 annotated cogs

  by lifecycle:
    Theorem        : 89
    Definition     : 121
    Conditional    : 31
    Postulate      : 17
    Plan           : 4
    Hypothesis     : 4
    Interpretation : 0
    Retracted      : 1
    Obsolete       : 0

  by tier:
    Aot    : 213
    Interp : 38
    Gpu    : 12
    Check  : 4

  by foundation:
    ZfcTwoInacc       : 256
    Hott              : 8
    Cubical           : 1
    CustomFoundation  : 2

  by stratum:
    LFnd     : 256
    LCls     : 8
    LClsTop  : 1

  strict mode: 121 cogs (45%)
  composes_with cycles: 0

  audit duration: 1.4s
```

L'inventaire se prête à l'archivage. Le fichier `arch-corpus.json` d'une
révision fait partie de la chronique d'audit.

## 7. Accès programmatique {#7-programmatic-access}

Le type `verum_kernel::arch::Shape` expose les accesseurs suivants utilisés
par le pipeline d'audit :

- `Shape::lifecycle.cve_glyph()` — glyphe CVE canonique sous forme de `&str`.
- `Shape::lifecycle.tag()` — étiquette `Lifecycle` en un seul jeton.
- `Shape::lifecycle.rank()` — rang entier.
- `Shape::lifecycle.is_mature_corpus_forbidden()` — vrai si et seulement si
  le `Lifecycle` est interdit dans les corpus matures (`Interpretation`).

Les outils qui consomment les rapports d'audit — EDI, robots de revue de
code — doivent utiliser ces accesseurs plutôt que de recalculer ces
valeurs.

## 8. Effacement de Shape {#8-shape-erasure}

`Shape` existe *uniquement à la compilation*. Une fois la phase ATS-V
terminée, le compilateur efface la `Shape` et n'émet aucune métadonnée
d'exécution. L'information architecturale n'est *pas* présente dans les
binaires de production.

Deux exceptions :

1. **`@embed_shape(...)`** — attribut optionnel qui embarque la forme
   sérialisée de la `Shape` comme constante dans le binaire, à des fins
   d'introspection à l'exécution (rare, utilisé pour les services
   auto-descriptifs).
2. **Transferts de capacités** — les capacités qui traversent des
   frontières réseau sont sérialisées dans le format filaire ; la
   vérification à l'exécution côté récepteur applique l'invariant de la
   capacité. Il ne s'agit *pas* de la `Shape` elle-même, mais d'une valeur
   `Capability`.

Par défaut, l'effacement est total. Les binaires de production ne sont ni
plus volumineux, ni plus lents, ni plus consommateurs de mémoire qu'ils
ne le seraient sans annotations ATS-V.

## 9. Références croisées {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — les sept primitives typées agrégées par
  `Shape`.
- [Aperçu CVE](../cve/overview.md) — le cadre sous-jacent du triplet
  `CveClosure`.
- [Aperçu des anti-patrons](../anti-patterns/overview.md) — les 32 motifs
  qui consomment les `Shape`.
- [Protocole d'audit](../audit-protocol.md) — l'exécuteur de portes d'audit.
- [Trois axes orthogonaux](../orthogonality.md) — capacité vs propriété
  computationnelle vs contexte.
