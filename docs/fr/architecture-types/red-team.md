---
sidebar_position: 91
title: "Modélisation antagoniste des menaces — vecteurs d'attaque fermés"
description: "Dix vecteurs d'attaque explicites contre le système de types architecturaux ATS-V (5 de surface + 5 de la bande CVE-AH), les axiomes de clôture qui les neutralisent et la discipline de modélisation antagoniste des menaces qui sous-tend le catalogue."
slug: "/fr/docs/architecture-types/red-team"
locale: "fr"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Modélisation antagoniste des menaces — vecteurs d'attaque fermés {#adversarial-threat-modelling-closed-attack-vectors}

Un système de types qui intercepte les erreurs involontaires est nécessaire,
mais insuffisant. Un adversaire qui rédige des déclarations
`@arch_module(...)` sondera les limites : quels contrôles sont décidables
à la seule surface, lesquels dépendent de l'état du noyau et lesquels sont
silencieusement absents. Cette page documente les dix vecteurs d'attaque
canoniques contre ATS-V — cinq contre la surface canonique (AT-1..AT-5)
et cinq contre les concepts porteurs de l'[architecture CVE](./cve/overview.md)
(AT-6..AT-10) — les axiomes de clôture qui les neutralisent et la discipline
de modélisation des menaces employée pour recenser de nouveaux vecteurs.

## Vecteur d'attaque AT-1 — Falsification de l'ontologie des capacités {#attack-vector-at-1-capability-ontology-forgery}

**Mise en place.** Un cog malveillant déclare une capacité personnalisée non
enregistrée :

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

Dans `core.architecture.types`, les capacités personnalisées utilisent
`Capability.CustomCapability(Text)`, reflété côté noyau par
`verum_kernel::arch::Capability::Custom { tag, schema }` avec un enregistrement `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). À l'analyse syntaxique,
`@arch_module(...)` analyse `Capability.Custom("admin")` (et toute expression
de capacité non reconnue) en `verum_kernel::arch::Capability::Custom` avec des valeurs par défaut
conservatrices pour le schéma (`transfers_privilege: false`).

**Pourquoi cela fonctionnerait sans clôture.** L'analyseur syntaxique du
noyau renseigne le schéma avec des valeurs par défaut conservatrices lorsque
la source fournit une étiquette personnalisée, mais il ne valide pas `tag`
auprès d'un registre. Comme les contrôles de composition `B.requires ⊆ A.exposes`
associent les capacités personnalisées par nom d'étiquette, un cog en aval
exigeant la même étiquette `"admin"` non enregistrée se composerait sans
protestation, permettant à des noms de capacités personnalisées arbitraires de
contourner la revue d'ontologie.

**Clôture.** L'axiome
`kernel_arch_capability_ontology_check` dans
`core.architecture.anti_patterns` (implémenté par
`check_capability_ontology_v` dans `verum_kernel::arch_anti_pattern`)
exige que chaque étiquette de capacité personnalisée figure dans
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(ou dans un registre étendu au niveau du corpus fourni). Les étiquettes non
enregistrées remontent sous la forme de `AP-001 CapabilityEscalation`
(`ATS-V-AP-001`, `Severity.Error`) pendant la phase ATS-V, indépendamment de
`strict`.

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
tout relecteur et à tout cog qui cite celui-ci (`AP-009` traite `Theorem`
comme le rang le plus élevé, ce qui autorise les cogs de rang inférieur
à en dépendre en toute sécurité).

**Pourquoi cela fonctionnerait sans clôture.** Le contrôle de base
`AP-010 CveIncomplete` n'émet une erreur bloquante que lorsque `strict: true`.
En mode souple, les axes CVE manquants resteraient sinon de simples
avertissements et laisseraient la compilation réussir. Un relecteur qui ne
prête pas attention aux avertissements du mode souple voit une compilation
verte accompagnée d'une revendication `[T]` dont les trois axes CVE — témoin
Constructible, stratégie Vérifiable et artefact Exécutable — sont absents.

**Clôture.** L'axiome `kernel_arch_theorem_cve_required` (implémenté par
`check_theorem_cve_required_v`) élève `AP-010 CveIncomplete` au rang
`Severity.Error` pour toute déclaration `Lifecycle.Theorem(...)` dépourvue
d'un triplet de clôture CVE complet (`closure_degree < 3`), indépendamment de
l'indicateur `strict`. La contrainte sémantique — `Theorem` implique une
clôture CVE+ complète — l'emporte sur l'option de rigueur.

## Vecteur d'attaque AT-3 — Falsification d'équivalence de Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Mise en place.** Un cog soumet un verdict de Yoneda affirmant que deux
formes sont équivalentes sur la base d'un unique accord choisi :

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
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
}
```

L'observateur `Auditor` projette la forme complète, son accord est donc
structurellement fort — mais une liste choisie ne comportant qu'un seul
observateur omet tout de même les vérifications indépendantes des autres
observateurs (`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`).

**Pourquoi cela fonctionnerait sans clôture.** L'enregistrement `YonedaVerdict`
autorise n'importe quelle liste d'entrées `ObserverAgreement`. Une liste vide
produit `equivalent: false` (imposé par `yoneda_verdict_equivalent_predicate`),
mais une liste à un seul élément avec `equivalent: true` est structurellement
bien typée.

**Clôture.** L'axiome
`kernel_arch_yoneda_canonical_roster_complete` (implémenté par
`check_yoneda_canonical_roster_complete_v`) exige que tout verdict
revendiquant l'équivalence couvre la totalité du tableau canonique des 5
observateurs (`end_user`, `peer_cog`, `stakeholder`, `auditor`, `adversary`).
Les tableaux incomplets remontent sous la forme de
`AP-032 YonedaInequivalentRefactor` (`ATS-V-AP-032`, `Severity.Error`). Cette
règle va de pair avec `observer_full_canonical_roster()` dans
`core.architecture.mtac`.

## Vecteur d'attaque AT-4 — Traversée de chemin dans Composition {#attack-vector-at-4-composition-path-traversal}

**Mise en place.** Un cog déclare :

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Le champ `composes_with` est de type `List<Text>` sans restriction syntaxique
sur les chemins dans l'enregistrement de forme. Un adversaire fournit des
chaînes de type traversée de chemin afin de sonder si la résolution s'échappe
de la hiérarchie de modules prévue.

**Pourquoi cela pourrait fonctionner sans clôture.** ATS-V lui-même traite
`composes_with` comme des noms de modules opaques et vérifie la composition
sur les formes résolues. La résolution de chemins s'effectue dans le chargeur
de modules, hors de la frontière du typage architectural.

**État de clôture.** Hors du périmètre d'ATS-V proprement dit. La résolution
de modules et le durcissement contre la traversée de chemins résident dans le
chargeur de modules (`verum_modules`). La phase ATS-V traite chaque entrée de
`composes_with` comme un nom à rechercher ; restreindre les recherches au
graphe de modules relève de la responsabilité du chargeur. Documenté ici par
souci d'exhaustivité du modèle de menaces.

## Vecteur d'attaque AT-5 — Injection dans le champ `consumes` {#attack-vector-at-5-consumes-field-injection}

**Mise en place.** Un cog déclare :

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Le champ `consumes: List<Text>` transporte des entrées de consommation de
ressources. Les consommateurs en aval chargés de la comptabilisation de gaz et
de l'audit attendent des entrées structurées `<resource>/<N> <unit>` plutôt que
des chaînes arbitraires.

**Pourquoi cela fonctionnerait sans clôture.** Sans contrainte de format sur
les entrées de `List<Text>`, `arch_parse` accepte n'importe quel littéral de
chaîne et le transmet en aval.

**Clôture.** L'axiome
`kernel_arch_consumes_format_check` (implémenté par
`check_consumes_format_v`) exige que chaque entrée respecte le format
`<resource_kind>/<positive_integer> <unit>`, où `<positive_integer>` est un
entier en base 10 strictement positif sans zéros en tête et `<unit>` appartient
à l'ensemble fermé `{bytes, ops, ms, ns}`. Les violations de format remontent
sous la forme de `AP-025 DeclarationDrift` (`ATS-V-AP-025`, `Severity.Error`)
dès la phase ATS-V, avant qu'aucun consommateur en aval ne traite la valeur.

## Vecteur d'attaque AT-6 — Blanchiment de citations rétractées {#attack-vector-at-6-retracted-citation-laundering}

**Mise en place.** Un cog malveillant cite du code de bibliothèque `[✗] Retracted` :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // déclaré Retracted
)
module evil.payment;
```

Selon CVE, le cog citant est `[T]` Theorem tandis que le cog cité est `[✗]`
Retracted avec un motif de rétractation consigné.

**Pourquoi cela fonctionnerait sans clôture.** `AP-009 LifecycleRegression`
se déclenche de manière générale sur une régression de rang (`[✗]` a le rang 0),
ce qui pourrait inciter un auteur à masquer l'écart de rang en rétrogradant le
cog citant vers un rang de cycle de vie inférieur tel que `[H]` au lieu de
supprimer la dépendance envers un module rétracté.

**Clôture.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(décharge côté noyau `kernel_arch_retracted_citation_check`, implémentée par
`check_retracted_citation_use`) inspecte `cited_lifecycles` et rejette avec
`Severity.Error` chaque fois qu'un cog non rétracté cite un cog
`Lifecycle.Retracted(...)` — quel que soit le rang propre du cog citant. Le
diagnostic nomme le cog rétracté cité et invite à le supprimer ou à migrer vers
son remplaçant déclaré (seul un autre cog `Lifecycle.Retracted(...)` peut
renvoyer vers une entrée rétractée de la chronique).

## Vecteur d'attaque AT-7 — Hypothèse comme violateur silencieux de CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Mise en place.** Un cog de recherche déclare `[H]` sans plan de maturation :

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // aucun attribut @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Un cog en aval cite `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` rejette qu'un `[T]` cite un `[H]`, mais un auteur peut
propager `[H]` sur les modules en aval sans jamais fournir de chemin de
maturation vers un artefact vérifiable.

**Pourquoi cela fonctionnerait sans clôture.** D'après la
[taxonomie CVE à sept symboles](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis porte l'**engagement structurel** d'un chemin de maturation
articulé. Sans `@plan(...)`, le cog est opérationnellement un `[I]`
Interpretation (violateur de CVE) tout en se présentant syntaxiquement comme
`[H]`.

**Clôture.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(décharge côté noyau `kernel_arch_hypothesis_plan_check`, implémentée par
`check_hypothesis_without_maturation_plan`) vérifie chaque cog
`Lifecycle.Hypothesis(...)` par rapport à `DiagnosticContext.has_plan_attribute`,
en émettant `Severity.Error` lorsque `strict: true` et `Severity.Warning`
lorsque `strict: false`, imposant soit un attribut `@plan(...)` explicite, soit
une rétrogradation explicite vers `Lifecycle.Interpretation("...")`.

## Vecteur d'attaque AT-8 — Polissage infini de l'audit {#attack-vector-at-8-audit-infinite-polish}

**Mise en place.** Un cog déclare `strict: true` pour invoquer la porte
d'audit stricte sans déclarer de `Purpose` :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations omis (Maybe.None)
)
module my_app.scratch;
```

Sans critère d'arrêt déclaré, les passes d'audit successives ne disposent
d'aucune cible bornée permettant de déterminer quand le cog est prêt à être
clos.

**Pourquoi cela fonctionnerait sans clôture.** D'après la
[discipline de terminaison d'audit CVE](./cve/overview.md#purpose-disclosure)
opérationnalisée dans le [protocole d'audit §0](./audit-protocol.md#purpose-termination),
un audit sans `Purpose` déclaré n'a aucun critère d'arrêt et dégénère en
critique ouverte sans fin.

**Clôture.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(décharge côté noyau `kernel_arch_boundless_audit_check`, implémentée par
`check_boundless_audit`) se déclenche avec `Severity.Error` en mode strict
contre toute `ModuleShape` (`Shape` côté noyau) dont `declarations` ou
`declarations.purpose` vaut `Maybe.None`. La remédiation exige de déclarer
`Purpose { role, k_min, v_min, e_min }` afin que l'audit se termine dès que les
seuils K/V/E configurés sont atteints.

## Vecteur d'attaque AT-9 — Déguisement en substrat universel {#attack-vector-at-9-universal-substrate-disguise}

**Mise en place.** Un cog revendique le statut de loi architecturale en mode
strict sans divulguer le substrat cognitif sous lequel il opère :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate omis
)
module my_app.universal_law;
```

Sans divulgation explicite du substrat, une revendication `[T]` stricte se
présente comme universellement applicable dans des domaines où le mode
analytico-décompositionnel de CVE ne s'applique pas nativement.

**Pourquoi cela fonctionnerait sans clôture.** D'après la
[divulgation du substrat cognitif CVE](./cve/overview.md#substrate-disclosure),
omettre `substrate` masque le mode opérationnel sous lequel la revendication
est évaluée, ce qui permet des applications inappropriées entre registres.

**Clôture.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(décharge côté noyau `kernel_arch_implicit_substrate_check`, implémentée par
`check_implicit_substrate`) se déclenche avec `Severity.Error` sur tout cog
`Lifecycle.Theorem(...)` en mode strict dont `declarations.substrate` vaut
`Maybe.None`. Déclarer explicitement `CognitiveSubstrate` borne la
revendication au mode opérationnel annoncé.

## Vecteur d'attaque AT-10 — Surextension de l'ancrage {#attack-vector-at-10-anchoring-overextension}

**Mise en place.** Un cog formalise un domaine non-CHL (tel qu'une procédure de
gouvernance institutionnelle) comme un théorème `[T]` sous une fondation
personnalisée non-CHL sans déclarer son `FormalAnchoring` parallèle :

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // aucun FormalAnchoring déclaré
    s
}
```

Les six fondations CHL intégrées (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) habitent l'ancrage de Curry-Howard-Lawvere (logique ↔ types
↔ catégories). Les domaines ancrés en dehors de CHL — tels que
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` ou
`DistributedProtocols` — possèdent des frontières d'ancrage formel distinctes.

**Pourquoi cela fonctionnerait sans clôture.** D'après la
[frontière d'ancrage formel CVE](./cve/overview.md#anchoring-disclosure),
la CVE méthodologique s'applique avant qu'un ancrage formel ne soit établi dans
un domaine, et la CVE formellement ancrée après. Sans `FormalAnchoring`
explicite, un artefact `[T]` personnalisé non-CHL revendiquerait silencieusement
une sémantique formellement ancrée sans identifier sa tradition d'ancrage.

**Clôture.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(décharge côté noyau `kernel_arch_anchoring_overextension_check`, implémentée
par `check_anchoring_overextension`) se déclenche sur toute forme
`Lifecycle.Theorem(...)` dont la fondation se situe en dehors des six variantes
CHL intégrées (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`, `Eff`) —
autrement dit `Foundation.CustomFoundation(...)` — lorsque
`declarations.anchoring` vaut `Maybe.None` (`Severity.Error` lorsque
`strict: true`, `Severity.Warning` lorsque `strict: false`). Notez que
`verum_kernel::arch_parse::parse_foundation` n'analyse actuellement que les six variantes CHL
intégrées dans `@arch_module(...)` ; `AP-039` fait respecter cette frontière
dès qu'une forme `verum_kernel::arch::Foundation::Custom` entre dans la vérification des
anti-patrons du noyau.

## Comment de nouveaux vecteurs sont ajoutés {#how-new-vectors-get-added}

Le catalogue canonique dans `core.architecture.anti_patterns` couvre 46
anti-patrons (`AP-001..AP-046`), dont la clôture d'autoréférence
(`AP-040 SelfReferenceWithoutOperator`) et la bande d'honnêteté des preuves
(`AP-041..AP-046`). Un nouveau vecteur de menace rejoint le catalogue lorsque :

1. Un relecteur ou un chercheur démontre une voie de falsification, de
   contournement ou d'escalade que les contrôles actuels ne couvrent pas.
2. Un test de non-régression démontre l'échec sur une compilation non corrigée.
3. Un axiome de clôture est ajouté à `core.architecture.anti_patterns` avec un
   nom stable (`kernel_arch_*_check`) et référencé sous un code de vecteur
   (`AT-N`).
4. Le noyau implémente le contrôle dans `verum_kernel::arch_anti_pattern` et
   enregistre le pont de distribution intrinsèque.
5. Le test d'alignement inter-côtés
   (`crates/verum_kernel/tests/k_arch_v_alignment.rs`) est étendu pour couvrir
   le nouvel axiome et le nouveau code d'anti-patron.

## Références croisées {#cross-reference}

- [Aperçu du catalogue des anti-patrons](./anti-patterns/overview.md)
- [Surface d'opérationnalisation](./operationalisation.md)
- [Ontologie des capacités](./primitives/capability.md)
