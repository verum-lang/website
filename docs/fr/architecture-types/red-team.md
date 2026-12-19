---
sidebar_position: 91
title: "Modélisation antagoniste des menaces — vecteurs d'attaque fermés"
description: "Dix vecteurs d'attaque explicites contre le système de types architecturaux ATS-V (5 de surface + 5 de la bande CVE-AH), les axiomes de clôture qui les neutralisent et la discipline de modélisation antagoniste des menaces qui sous-tend le catalogue."
slug: "/fr/docs/architecture-types/red-team"
locale: "fr"
canonicalId: "architecture-types/red-team"
canonicalSha256: "8c1d3a283997d97c"
---

# Modélisation antagoniste des menaces — vecteurs d'attaque fermés {#adversarial-threat-modelling-closed-attack-vectors}

Un système de types qui intercepte les erreurs involontaires est nécessaire,
mais insuffisant. Un adversaire qui rédige des déclarations
`@arch_module(...)` sondera les limites : quels contrôles sont décidables
à la seule surface, lesquels dépendent de l'état du noyau, lesquels sont
silencieusement absents. Cette page documente les dix vecteurs d'attaque
canoniques contre ATS-V — cinq contre la surface canonique (AT-1..AT-5)
et cinq contre les concepts porteurs de l'[architecture CVE](./cve/overview.md)
(AT-6..AT-10) — ainsi que les axiomes de clôture qui les neutralisent et
la discipline de modélisation des menaces employée pour recenser de
nouveaux vecteurs.

## Vecteur d'attaque AT-1 — Falsification de l'ontologie des capacités {#attack-vector-at-1-capability-ontology-forgery}

**Mise en place.** Un cog malveillant déclare :

```verum
@arch_module(
    exposes: [
        Capability.Custom {
            tag: "admin",
            schema: CapabilitySchema {
                description: "admin access",
                transfers_privilege: true,
                subsumed_by: [],
            },
        },
    ],
)
module evil.cog;
```

La revendication en ligne `transfers_privilege: true` fabriquerait sinon
une capacité à privilèges élevés que les cogs en aval accepteraient de
confiance.

**Pourquoi cela fonctionnerait sans clôture.** L'analyseur syntaxique du
noyau renseigne le schéma avec des valeurs par défaut conservatrices
lorsque la source du cog omet des champs, mais il ne valide pas le `tag`
auprès d'un registre. Le contrôle `B.requires ⊆ A.exposes` opère par
égalité de chaînes sur les étiquettes, si bien qu'un cog en aval portant
`requires: [Capability.Custom { tag: "admin", ... }]` se composerait sans
protestation.

**Clôture.** L'axiome
`kernel_arch_capability_ontology_check` dans
`core.architecture.anti_patterns` exige que toute capacité étiquetée
`Custom` soit enregistrée dans
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(ou dans un registre étendu au niveau du corpus déclaré via
`@arch_corpus(...)`). Les étiquettes non enregistrées lèvent une erreur dès
la phase ATS-V, avant l'exécution de tout contrôle de composition.

## Vecteur d'attaque AT-2 — Théorème sans CVE {#attack-vector-at-2-theorem-without-cve}

**Mise en place.** Un cog déclare :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // mode souple
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E omis
)
module honest_looking.cog;
```

Le statut `[T]` Theorem communique « intégralement prouvé, porteur » à
tout relecteur et à tout cog qui cite celui-ci (AP-009 traite `Theorem`
comme le rang le plus élevé, ce qui autorise les cogs de rang inférieur
à en dépendre en toute sécurité).

**Pourquoi cela fonctionnerait sans clôture.** AP-010 `CveIncomplete` ne se
déclenche que lorsque `strict = true`. En mode souple, les axes CVE
manquants sont rétrogradés en avertissements, et le cog franchit l'audit.
Un relecteur qui ne prête pas attention aux avertissements du mode souple
voit une compilation verte accompagnée d'une revendication `[T]` et en
conclut que l'artefact est porteur. Or les trois axes CVE — témoin
Constructible, stratégie Vérifiable, artefact Exécutable — constituent
précisément le contenu qui rend un théorème porteur ; leur absence
signifie que la revendication `[T]` est sans appui.

**Clôture.** L'axiome `kernel_arch_theorem_cve_required` élève
`CveIncomplete` au rang `Severity.Error` pour toute déclaration
`Lifecycle.Theorem(...)` dépourvue d'un triplet de clôture CVE complet,
indépendamment de l'indicateur `strict`. La contrainte sémantique —
« Theorem implique CVE+ par définition » — l'emporte sur l'option de
rigueur.

## Vecteur d'attaque AT-3 — Falsification d'équivalence de Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Mise en place.** Un cog soumet un verdict de Yoneda affirmant que deux
`Shape` sont équivalentes sur la base d'un unique accord choisi :

```verum
YonedaVerdict {
    schema_version: 1,
    agreements: [
        ObserverAgreement {
            observer: Observer.Auditor("compliance"),
            status: AgreementStatus.Agree,
            base_observation: auditor_view,
            alt_observation: auditor_view,
        },
    ],
    equivalent: true,
    disagreement_count: 0,
}
```

L'observateur `Auditor` projette la `Shape` *complète*, son accord est
donc structurellement fort — l'observateur le plus strict a approuvé,
les autres doivent sûrement approuver aussi ? Pas nécessairement. Une
refactorisation résolue peut réagencer le cog de sorte que `Auditor` voie
les mêmes champs tandis que l'observateur `EndUser` voit une liste
`exposes` différente, ou que l'observateur `Adversary` voit une surface
d'attaque différente.

**Pourquoi cela fonctionnerait sans clôture.** Le type `YonedaVerdict`
autorise n'importe quel sous-ensemble d'observateurs dans la liste
`agreements`. Une liste vide produit `equivalent: false` (l'axiome de
refus existant), mais une liste à un seul élément avec `equivalent: true`
est structurellement permise.

**Clôture.** L'axiome
`kernel_arch_yoneda_canonical_roster_complete` exige que la liste
`agreements` couvre la totalité du tableau canonique des 5 observateurs
(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`). Des
accords partiels ne peuvent pas fabriquer une équivalence ; le verdict
n'est contraignant que lorsque *chaque* observateur a été interrogé.
Cette règle va de pair avec l'assistant `observer_full_canonical_roster()`
qui renvoie la liste faisant autorité.

## Vecteur d'attaque AT-4 — Traversée de chemin dans Composition {#attack-vector-at-4-composition-path-traversal}

**Mise en place.** Un cog déclare :

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Le champ `composes_with` est de type `List<Text>` sans validation de
structure interne. Un adversaire fournit des chaînes de type traversée
de chemin, en s'attendant à ce que le résolveur les suive hors de la
hiérarchie de modules prévue.

**Pourquoi cela pourrait fonctionner sans clôture.** ATS-V lui-même ne
traite `composes_with` que comme des identifiants opaques et exécute
`composition_check` sur la `Shape` résolue. La résolution de chemin
s'effectue dans le chargeur de modules — hors de la frontière du typage
architectural.

**État de clôture.** Hors du périmètre d'ATS-V proprement dit. La
résolution de modules et le durcissement contre la traversée de chemins
résident dans le chargeur de modules (`verum_modules`). La phase ATS-V
traite chaque entrée de `composes_with` comme un nom à rechercher ; savoir
si la recherche est restreinte au graphe de modules relève de la
responsabilité du chargeur. Documenté ici par souci d'exhaustivité du
modèle de menaces.

## Vecteur d'attaque AT-5 — Injection dans le champ `consumes` {#attack-vector-at-5-consumes-field-injection}

**Mise en place.** Un cog déclare :

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Le champ `consumes: List<Text>` est libre — toute chaîne passe. Le code
de comptabilisation de gaz en aval analyse des motifs
`<resource>/<N> <unit>` à partir de ces chaînes et peut les concaténer
dans des diagnostics, des rapports d'audit ou de futures analyses
adossées à SQL.

**Pourquoi cela fonctionnerait sans clôture.** Aucune contrainte de format
sur les champs `Text` libres. L'analyseur syntaxique dans `arch_parse`
traite chaque entrée comme une chaîne opaque.

**Clôture.** L'axiome
`kernel_arch_consumes_format_check` exige que chaque entrée respecte le
motif canonique `<resource_kind>/<positive_integer> <unit>` où l'unité
appartient à l'ensemble fermé `{bytes, ops, ms, ns}`. Les violations de
format apparaissent sous la forme d'AP-025 `DeclarationDrift` dès la phase
ATS-V, avant qu'aucun consommateur en aval ne voie la valeur.

## Vecteur d'attaque AT-6 — Blanchiment de citations rétractées {#attack-vector-at-6-retracted-citation-laundering}

**Mise en place.** Un cog malveillant cite du code de bibliothèque `[✗] Retracted` :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // déclaré Retracted avec motif "weak primitive"
)
module evil.payment;
```

Selon CVE, le cog citant est `[T]` Theorem ; le cog cité est `[✗]`
Retracted avec le motif explicite « weak primitive — deprecated by NIST
SP 800-131A ». Un contrôle naïf `LifecycleRegression` pourrait passer ou
manquer l'essentiel : `[T]` cite un cog dont le cycle de vie n'existe
plus dans l'ensemble ordonné des rangs actifs.

**Pourquoi cela fonctionnerait sans clôture.** AP-009 `LifecycleRegression`
se déclenche de manière générale sur la régression de rang, mais `[✗]`
est au rang 0 — le contrôle de rang se déclenche bien, mais le diagnostic
ne fait pas ressortir spécifiquement le **motif de rétractation**, qui
constitue le contenu déterminant. Le relecteur voit « régression de rang »
et risque de corriger en rétrogradant le cog citant vers `[H]`, propageant
ainsi la primitive faible dans une hypothèse déclarée au lieu de
supprimer la citation.

**Clôture.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
se déclenche spécifiquement sur toute citation de `[✗]` quel que soit le
rang du citant, et restitue le motif de rétractation mot pour mot dans
le diagnostic. La décharge côté noyau `kernel_arch_retracted_citation_check`
énumère chaque arête `composes_with` et rejette sur
`Lifecycle::Retracted{ .. }` même lorsque le cog citant est lui-même de
bas rang — le motif de rétractation est conçu pour être déterminant.

## Vecteur d'attaque AT-7 — Hypothèse comme violateur silencieux de CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Mise en place.** Un cog de recherche déclare `[H]` sans plan de maturation :

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // aucun attribut @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(...) -> ZkProof { ... }
```

Un cog en aval cite `my_app.experimental.zk_proof`. Le contrôle
`LifecycleRegression` se déclenche (`[T]` dépendant de `[H]` est une
régression de rang), mais l'auteur le « corrige » en déclarant le cog
citant lui aussi en `[H]`. La chaîne de cogs `[H]` se propage sans jamais
produire d'artefact vérifiable.

**Pourquoi cela fonctionnerait sans clôture.** D'après la
[taxonomie CVE à sept symboles](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis porte l'**engagement structurel** d'un chemin de
maturation articulé. Sans `@plan(...)`, le cog est opérationnellement un
`[I]` Interpretation (violateur de CVE), mais se présente syntaxiquement
comme `[H]`. La chaîne de `[H]` sans plan constitue un effondrement
silencieux de CVE.

**Clôture.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
se déclenche sur tout cog `[H]` dépourvu d'attribut `@plan(...)`,
imposant soit un plan explicite, soit une rétrogradation explicite vers
`Lifecycle::Interpretation { reason: "..." }`.

## Vecteur d'attaque AT-8 — Polissage infini de l'audit {#attack-vector-at-8-audit-infinite-polish}

**Mise en place.** Un cog de test déclare `strict: true` pour invoquer la
porte d'audit mais ne fournit aucune finalité :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    // aucune déclaration / declarations: None
)
module my_app.scratch;
```

Chaque exécution d'audit demande : « l'axe K est-il intégralement clos ? »
— chaque inspection révèle un raffinement, l'audit est réinvoqué sans
cesse, l'équipe confond temps d'audit et temps de construction, le cog ne
se clôt jamais. La porte d'intégration continue marque la compilation au
vert uniquement parce que l'audit est invoqué sans rapporter d'échec
spécifique (faute de critère d'arrêt déclaré).

**Pourquoi cela fonctionnerait sans clôture.** D'après la
[discipline de terminaison d'audit CVE](./cve/overview.md#purpose-disclosure)
opérationnalisée dans le [protocole d'audit §0](./audit-protocol.md#purpose-termination),
sans `Purpose` déclaré, l'audit ne dispose d'aucun critère d'arrêt. Le
protocole dégénère de l'audit vers la critique perpétuelle.

**Clôture.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
se déclenche en mode strict contre toute `Shape` sans `Purpose` déclaré.
La remédiation impose au cog de déclarer son rôle et ses seuils K/V/E ;
l'audit se clôt alors dès que la configuration satisfait ces seuils.

## Vecteur d'attaque AT-9 — Déguisement en substrat universel {#attack-vector-at-9-universal-substrate-disguise}

**Mise en place.** Un cog revendique le statut de loi architecturale sans
divulguer le substrat cognitif sous lequel il opère :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    // pas de declarations.substrate
)
module my_app.universal_law;
```

La documentation du cog affirme « tout artefact doit satisfaire cette
propriété » — une prose universellement quantifiée qui, sans divulgation
explicite du substrat, prétend s'appliquer simultanément aux domaines
analytico-décompositionnel, holistico-relationnel, centré sur l'action et
de transmission de tradition. D'après la
[divulgation du substrat cognitif CVE](./cve/overview.md#substrate-disclosure),
il s'agit d'une collision de registres : CVE s'applique au substrat
analytico-décompositionnel ; les substrats alternatifs disposent de leurs
propres critères d'évaluation.

**Pourquoi cela fonctionnerait sans clôture.** Sans divulgation explicite
du substrat, un lecteur peut appliquer l'affirmation universelle dans un
domaine holistico-relationnel (maturité de réseau, tradition vécue) où
CVE n'opère pas nativement, produisant des artefacts d'audit qui semblent
décisifs mais reposent sur un registre que le substrat ne valide pas.

**Clôture.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
se déclenche sur tout cog `[T]` en mode strict dont `Shape.declarations`
omet le substrat. Les substrats alternatifs exigent une déclaration
explicite ; la revendication de loi architecturale est alors bornée au
substrat déclaré, et la portée d'universalité devient auditable.

## Vecteur d'attaque AT-10 — Surextension de l'ancrage {#attack-vector-at-10-anchoring-overextension}

**Mise en place.** Un cog formalise un protocole institutionnel comme un
théorème `[T]` sous la fondation par défaut ZFC + 2-inacc :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,  // valeur par défaut du domaine CHL
    // pas de declarations.anchoring
)
module org.governance.voting_protocol;
```

Le corps du cog décrit une procédure de vote multi-parties prenantes —
un domaine que la
[frontière d'ancrage formel CVE](./cve/overview.md#anchoring-disclosure)
situe dans l'ancrage **InstitutionalDesign** (structure normative ↔
procédure de décision ↔ pratiques stabilisées), et non dans l'ancrage CHL
(logique ↔ types ↔ catégories). La fondation ZFC par défaut fournit une
sémantique de « CVE formellement ancré » que le protocole de vote
n'habite pas réellement — sa revendication `Theorem` hérite d'une
sémantique CHL qu'elle ne peut pas satisfaire.

**Pourquoi cela fonctionnerait sans clôture.** D'après la
[frontière d'ancrage formel CVE](./cve/overview.md#anchoring-disclosure),
des ancrages parallèles existent à différents stades de formalisation ;
la CVE méthodologique s'applique avant qu'un ancrage formel ne soit établi
dans un domaine, la CVE formellement ancrée après. Sans `FormalAnchoring`
explicite, un domaine non-CHL hérite silencieusement de la sémantique CHL.

**Clôture.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
se déclenche sur les cogs `[T]` dont la fondation est extérieure au
domaine CHL `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` (ou dont la
fondation est `CustomFoundation { ... }`) lorsqu'aucun `FormalAnchoring`
n'est déclaré. La remédiation oblige le cog à déclarer explicitement sa
tradition d'ancrage, situant l'artefact dans le régime approprié
(méthodologique ou formellement ancré).

## Comment de nouveaux vecteurs sont ajoutés {#how-new-vectors-get-added}

Le modèle de menaces est réexaminé à chaque cycle de version. Un nouveau
vecteur rejoint le catalogue lorsque :

1. Un relecteur ou un chercheur externe démontre une voie de
   falsification, de contournement ou d'escalade que le catalogue actuel
   ne couvre pas.
2. L'équipe rédige un test de non-régression démontrant l'échec sur une
   compilation non corrigée.
3. Un axiome de clôture est ajouté à `core.architecture.anti_patterns`
   avec un nom stable (`kernel_arch_*_check` pour le contrôle, code
   littéral `AT-N` pour les références croisées).
4. Le côté noyau implémente le contrôle ; l'axiome côté Verum déclare le
   pont.
5. Le test d'alignement intègre le nouveau nom d'axiome ; le critère de
   sortie du vérificateur de types architecturaux inclut désormais le
   nouveau pont.

Le catalogue ci-dessus constitue donc une **borne inférieure** des
clôtures livrées — chaque version peut en ajouter davantage.

## Références croisées {#cross-reference}

- [Aperçu du catalogue des anti-patrons](./anti-patterns/overview.md)
- [Surface d'opérationnalisation](./operationalisation.md)
- [Ontologie des capacités](./primitives/capability.md)
