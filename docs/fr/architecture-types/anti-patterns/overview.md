---
sidebar_position: 1
title: "Catalogue des anti-patrons — vue d’ensemble"
description: "Quarante-six défauts architecturaux canoniques qu’ATS-V détecte à travers cinq bandes : noyau, ontologie, MTAC, hygiène d’articulation CVE et honnêteté des preuves."
slug: "/fr/docs/architecture-types/anti-patterns"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Catalogue des anti-patrons — vue d’ensemble {#anti-pattern-catalog-overview}

Le système de types architecturaux pour Verum (ATS-V) maintient un **catalogue
canonique de 46 défauts architecturaux**, chacun enregistré comme un prédicat
vérifié dans `crates/verum_kernel/src/arch_anti_pattern.rs` et reflété dans
`core/architecture/anti_patterns.vr`. Cette page indexe le catalogue, documente
la bande d’honnêteté des preuves (`AP-041` .. `AP-046`) et renvoie vers les
pages de référence propres à chaque bande.

L’énumération fermée `AntiPatternCode` constitue l’unique source de vérité ; la
documentation suit directement le catalogue. Le catalogue est *énumérable* via
`verum audit --arch-discharges` et *en ajout seul* : de futures versions peuvent
ajouter de nouveaux codes, tandis que les codes existants ne sont jamais
renumérotés ni réutilisés.

## Diagnostiquer et corriger une violation `AP-001` {#diagnose-and-fix-ap-001}

Supposons que `src/fetcher.vr` ouvre une connexion TCP sortante sans déclarer `Capability.Network` dans la liste `requires` de son attribut `@arch_module` :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Vérifier le module :** exécutez `verum arch query --at src/fetcher.vr --json` pour comparer la surface de capacités inférée depuis le corps à l’ancrage `@arch_module(...)` déclaré, ou exécutez `verum check` / `verum build` (`phase_ats_v`) pour émettre les diagnostics de compilation `ATS-V-AP-NNN` (`verum arch check src/fetcher.vr` vérifie uniquement la cohérence de l’attribut `@arch_module(...)`, sans inférence de capacités sur le corps).
2. **Lire le diagnostic :** ATS-V signale **`AP-001` (`CapabilityEscalation`)** car le corps inféré utilise `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`, qui est absent de `requires`.
3. **Corriger de deux manières possibles :**
   - **Autoriser la capacité** en ajoutant `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` à `requires: [...]` (ainsi que `BoundaryInvariant.AuthenticatedFirst` à `preserves: [...]` en cas de franchissement d’une frontière réseau, afin d’éviter `AP-014`).
   - **Supprimer l’appel involontaire** (par exemple, injecter un contexte simulé en lecture seule dans les tests) afin que le corps corresponde à `requires: []`.
4. **Relancer** `verum arch query --at src/fetcher.vr --json` et `verum check` (ainsi que `verum audit --arch-discharges` pour l’auto-vérification du catalogue et des intrinsèques) pour confirmer l’absence de violation.

## 1. Les cinq bandes {#1-the-four-bands}

Les 46 patrons se répartissent en cinq bandes correspondant à
`verum_kernel::arch_anti_pattern::AntiPatternBand` :

| Bande | Plage | Préoccupation | Page |
|---|---|---|---|
| **Noyau capacité / composition** (`Core`) | AP-001 .. AP-010 | Discipline des capacités, algèbre de composition, ordre du cycle de vie, dérive de fondation, mélange de registres, chevauchement de transaction / ressource, complétude de la clôture CVE | [classical](./classical.md) |
| **Ontologie frontière / cycle de vie / capacité** (`Base`) | AP-011 .. AP-026 | Admissibilité de strate, invariants de frontière, déclarations de messages, authentification, discipline `@deterministic`, variantes de capacités linéaire / affine / pertinente, contrats de persistance et bornés dans le temps, cycle de vie transitif, dérive déclaration vs corps, alignement fondation-contenu | [ontology](./articulation.md) |
| **Calcul architectural modal-temporel** (`Mtac`) | AP-027 .. AP-032 | Stabilité temporelle, fragilité contrefactuelle, adjonctions de refactorisation, unicité de propriété universelle, satisfiabilité de déclencheur d’évolution, invariance de foncteur-observateur de Yoneda | [mtac](./mtac.md) |
| **Hygiène d’articulation CVE** (`CveAh`) | AP-033 .. AP-040 | Opérationnalise les primitives de [l’architecture CVE](../cve/overview.md) : utilisation de citation rétractée, hypothèse sans plan de maturation, interprétation dans un corpus mature, usurpation d’observateur, audit sans bornes, substrat implicite, surextension d’ancrage, autoréférence sans opérateur+point fixe | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Honnêteté des preuves et lutte contre le contournement de récompense** (`ProofHonesty`) | AP-041 .. AP-046 | Opérationnalise les invariants d’honnêteté des preuves : contrats vacueux, fuites silencieuses de `admit`/`sorry`, champs témoins `bool` nus, témoins de non-vacuité manquants, builtins/axiomes non certifiés, contrôles négatifs sémantiques manquants | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Les bandes `Core` et `Base` couvrent les défauts d’architecture statique
décidables à partir des formes par cog et des graphes de pairs inter-cogs. La
bande `Mtac` couvre la surface modale-temporelle (treillis temporel non
linéaire, paires contrefactuelles, adjonctions de refactorisation, observateurs
de Yoneda). La bande `CveAh` applique les règles de divulgation et
d’articulation CVE (`Purpose` déclaré, `CognitiveSubstrate`, `FormalAnchoring`,
`SelfReferenceWitness`, ainsi que l’hygiène de cycle de vie `[I]` / `[H]` /
`[✗]`). La bande `ProofHonesty` protège contre les spécifications vacueuses, les
admissions non suivies et les affirmations de vérification infalsifiables.

## 2. Le catalogue en un coup d’œil {#2-the-catalog-at-a-glance}

| Code | Nom | Bande | Déclenché par |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | le corps utilise une capacité non déclarée dans le `requires` renseigné |
| AP-002 | CapabilityLeak | core | capacité linéaire / affine passée au-delà de sa portée déclarée |
| AP-003 | DependencyCycle | core | le graphe `composes_with` contient un cycle |
| AP-004 | TierMixing | core | un cog de niveau N appelle un niveau M incompatible sans pont |
| AP-005 | FoundationDrift | core | composition de cogs aux fondations incompatibles sans pont |
| AP-006 | RegisterMixing | core | une preuve / décharge cite un registre interdit |
| AP-007 | TxStraddling | core | une transaction affine vit au-delà d’une frontière `await` sans portée |
| AP-008 | ResourceStraddling | core | une ressource linéaire (descripteur de fichier, connexion BD) survit à sa portée |
| AP-009 | LifecycleRegression | core | une citation directe régresse vers un rang de cycle de vie strictement inférieur |
| AP-010 | CveIncomplete | core | un cog en mode strict ou `Lifecycle.Theorem` auquel il manque un axe de clôture CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | le cog déclare `MsfsStratum.LAbs` (violation AFN-T α) |
| AP-012 | InvariantViolation | ontology | le `BoundaryInvariant` déclaré dans `preserves` n’est pas respecté |
| AP-013 | DanglingMessageType | ontology | type de message inter-modules non déclaré dans `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | frontière réseau sans `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | une fonction `@deterministic` invoque des primitives non déterministes |
| AP-016 | CapabilityDuplication | ontology | capacité linéaire (`@quantity(1)`) consommée plus d’une fois |
| AP-017 | OrphanCapability | ontology | capacité pertinente déclarée dans `requires` mais jamais exercée |
| AP-018 | MissingHandoff | ontology | un pair dans `composes_with` requiert une capacité absente de `exposes` |
| AP-019 | FoundationDowngrade | ontology | fondation forte rétrogradée vers une plus faible sans pont |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` utilisée au-delà de son TTL déclaré |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` déclarée pour une opération non durable |
| AP-022 | CapabilityLaundering | ontology | chaîne d’élévation de privilèges multi-sauts (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | la fondation déclarée contredit le corpus `@framework` cité |
| AP-024 | TransitiveLifecycleRegression | ontology | une citation transitive multi-sauts atteint un rang de cycle de vie inférieur |
| AP-025 | DeclarationDrift | ontology | la forme `@arch_module` déclarée diverge de la forme inférée (ou `consumes` mal formé) |
| AP-026 | FoundationContentMismatch | ontology | le corps du code utilise des constructions d’une fondation étrangère sans pont |
| AP-027 | TemporalInconsistency | mtac | la fondation dérive à travers les instants échantillonnés |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` omet `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | refactorisation déclarée sans sa contrepartie adjointe inverse |
| AP-030 | UniversalPropertyViolation | mtac | revendication d’unicité par propriété universelle sans `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | `ArchEvolution` déclaré avec un déclencheur vide ou `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | une refactorisation modifie une projection d’observateur canonique ou omet des observateurs canoniques |
| AP-033 | RetractedCitationUse | cve-ah | un cog actif cite un artefact `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | un cog `[H]` `Lifecycle.Hypothesis` sans `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` en mode strict ou dans un corpus mature |
| AP-036 | ObserverImpersonation | cve-ah | le rôle d’observateur ne correspond pas au registre d’assertion dans la prose de la chronique |
| AP-037 | BoundlessAudit | cve-ah | cog en mode strict sans critère de terminaison `Purpose` déclaré |
| AP-038 | ImplicitSubstrate | cve-ah | cog strict `[T]` `Lifecycle.Theorem` sans `CognitiveSubstrate` déclaré |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` sous une fondation non-CHL sans `FormalAnchoring` déclaré |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | `Shape` autoréférentielle sans `SelfReferenceWitness` déclaré |
| AP-041 | VacuousContract | proof-honesty | contrat, théorème ou axiome vacueux (`ensures true`), faisant écho à ses hypothèses (`requires == ensures`) ou aux prémisses insatisfiables |
| AP-042 | SilentAdmitLeak | proof-honesty | objectif de preuve clos via `admit` / `sorry` sans consigner l’incomplétude de la preuve |
| AP-043 | BareBoolWitnessField | proof-honesty | champ témoin `Bool` nu utilisé à la place d’un terme de preuve vérifié par le noyau |
| AP-044 | MissingNonVacuityWitness | proof-honesty | spécification ou porte de vérification dépourvue de témoin de satisfiabilité de non-vacuité |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | builtin, intrinsèque ou axiome non certifié revendiqué comme autorité de preuve sans rejeu par le noyau |
| AP-046 | MissingNegativeControl | proof-honesty | affirmation de vérification ou suite de tests dépourvue de contrôle négatif sémantique prouvant la falsifiabilité |

## Bande d’honnêteté des preuves et de lutte contre le contournement de récompense (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Les patrons `AP-041` .. `AP-046` garantissent l’honnêteté de la vérification
mécanique à travers les spécifications, les termes de preuve et les portes de
vérification. Tous les six se déclenchent avec la sévérité `Error` durant
l’analyse `arch-check` / `ats_v_phase` (voir aussi
[Audit d’honnêteté des preuves](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** proof-honesty

**Prédicat.** `DiagnosticContext.vacuous_contracts.is_empty()`. Signale les
contrats, théorèmes ou axiomes dont la postcondition est trivialement vraie
(`ensures true`, `x == x`, `x - x == 0`), répète sa propre précondition
(`requires == ensures`) ou suppose une précondition insatisfiable
(`requires false`, `P && !P`).

**Remédiation.** Remplacez les clauses vacueuses par une spécification
substantielle reliant entrées, pré-état et sorties, et vérifiez la
satisfiabilité des préconditions.

### AP-042 — SilentAdmitLeak {#ap-042}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** proof-honesty

**Prédicat.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Signale les
obligations de preuve déchargées via `admit` ou `sorry` sans consigner
l’incomplétude de la preuve dans le résultat de vérification ou la surface
d’audit.

**Remédiation.** Complétez le corps de preuve sans `admit`/`sorry`, ou
assurez-vous que l’évaluateur s’exécute avec `allow_admits = false` et consigne
explicitement les objectifs incomplets.

### AP-043 — BareBoolWitnessField {#ap-043}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** proof-honesty

**Prédicat.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`. Signale
les structures de preuve ou de témoins catégoriques portant des drapeaux `Bool`
non vérifiés (tels que `has_universal_property: Bool`) à la place de termes de
preuve vérifiés par le noyau.

**Remédiation.** Remplacez les champs témoins booléens nus par un terme de
preuve typé vérifiable par le noyau, ou classez explicitement le module comme
`verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** proof-honesty

**Prédicat.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Signale les spécifications, préconditions ou portes de vérification qui sont
dépourvues d’un témoin de non-vacuité démontrant que leurs prémisses sont
conjointement satisfiables.

**Remédiation.** Fournissez un modèle concret ou un témoin de satisfiabilité
montrant que les préconditions énoncées admettent au moins un habitant valide.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** proof-honesty

**Prédicat.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Signale les builtins, intrinsèques du noyau ou axiomes de cadre invoqués comme
autorité de preuve sans vérification ou rejeu par le noyau lié à l’énoncé.

**Remédiation.** Rejouez le terme de preuve via `verum_kernel::verify_full`, ou
consignez explicitement la dépendance comme citation non vérifiée plutôt que
comme `verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Sévérité :** erreur · **Phase :** arch-check · **Bande :** proof-honesty

**Prédicat.** `DiagnosticContext.missing_negative_controls.is_empty()`. Signale
les affirmations de vérification, vérificateurs d’anti-patrons ou suites de
tests dépourvus d’un contrôle négatif sémantique prouvant que les entrées
invalides ou vacueuses sont rejetées.

**Remédiation.** Appariez les contrôles positifs à un test de contre-exemple
falsifiant qui vérifie que le vérificateur rejette une entrée invalide ou
vacueuse.

## 3. L’anatomie d’un anti-patron {#3-the-anatomy-of-an-anti-pattern}

Chaque entrée du catalogue est structurée de manière identique. Chaque patron
est un prédicat au niveau des types de raffinement, et chaque diagnostic est un
contre-exemple structuré.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Trois propriétés sont portantes :

1. **Le code RFC est stable.** `ATS-V-AP-001` identifie toujours
   `CapabilityEscalation`. Les outils consommant les rapports d’audit peuvent
   s’appuyer sur ce code comme identifiant permanent.
2. **Le prédicat est publié.** Chaque vérification invoquée par
   `check_all_anti_patterns` correspond à une entrée enregistrée dans
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Chaque patron dispose d’une sonde exécutable.** `verum_kernel::arch_probe`
   apparie chaque code à la fois à un contre-exemple en infraction (contrôle
   positif) et à la ligne de base propre par défaut (contrôle négatif),
   empêchant la suppression silencieuse d’un vérificateur ou son déclenchement
   sans discernement.

## 4. Niveaux de sévérité {#4-severity-levels}

`Severity` définit trois niveaux de diagnostic :

- **Error** — violation stricte signalée comme erreur du compilateur ou de
  l’audit.
- **Warning** — diagnostic non bloquant remonté par le compilateur et
  `verum audit`. Utilisé pour les escalades en mode souple (`AP-001`, `AP-034`,
  `AP-039`, `AP-040` lorsque `strict: false`) ainsi que pour les vérifications
  consultatives (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — défini dans `Severity` pour les suggestions de faible priorité
  (`Error | Warning | Hint`).

Le choix de la sévérité est encodé par fonction `check_*` dans
`verum_kernel::arch_anti_pattern`. Quatre vérifications (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) passent de `Warning` à `Error` lorsque
`@arch_module(strict: true)` est défini. `AP-010` (`CveIncomplete`) est en outre
classé comme obligation non satisfaite via
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()` : la
compilation ordinaire le remonte sous forme d’avertissement avec le même code
stable afin que la dette de preuve due ne se propage pas en cascade aux
modules dépendants, tandis que `verum arch check --strict` et `verum audit` le
traitent comme une erreur bloquante.

## 5. Phases {#5-phases}

Les patrons se déclenchent au cours de trois phases de vérification
architecturale :

- **arch-check** — durant `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, invoquée dès qu’un module est
  analysé syntaxiquement via `on_module_parsed` et avant la génération de code
  ou l’exécution), cog par cog. Les vérifications fondamentales de
  capacités/CVE, les vérifications ontologiques, les vérifications locales
  CVE-AH et les vérifications d’honnêteté des preuves se déclenchent ici.
- **post-arch** — lors du parcours du registre des pairs inter-cogs et du graphe
  de dépendances transitif (`AP-003`, `AP-005`, `AP-009`, `AP-012`, `AP-018`,
  `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — au moment de l’audit, lorsque `verum audit --bundle` exerce les
  entrées modales-temporelles à l’échelle du projet (`AP-027` .. `AP-032` via
  les champs `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` et `yoneda_observer_diff` de
  `verum_kernel::arch_anti_pattern::DiagnosticContext`).

## 6. Ponts et témoins explicites (pas de suppressions silencieuses) {#6-suppressions-and-exceptions}

ATS-V ne comporte aucun drapeau de suppression global ni aucune échappatoire
`@allow(...)` ; les défauts architecturaux restent observables dans la sortie
du compilateur et de l’audit. Lorsqu’une traversée ou un motif structurel est
intentionnel, l’auteur déclare le pont ou le témoin typé correspondant plutôt
que de réduire le diagnostic au silence :

- **Composition inter-fondations** (`AP-005`, `AP-019`, `AP-023`, `AP-026`) —
  déclarez un pont via `@framework(bridge_corpus, ...)` ou
  `@arch_corpus(foundation_bridges: [...])`.
- **Appels inter-niveaux** (`AP-004`) — déclarez
  `@bridge_tier(from: Tier.X, to: Tier.Y)` ou listez les niveaux autorisés dans
  `at_tier: Tier.MultiTier([...])`.
- **Autoréférence intentionnelle** (`AP-040`) — fournissez un
  `SelfReferenceWitness` dans
  `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Adoption progressive** — omettez `strict: true` le temps de mettre un cog en
  conformité afin que les vérifications escaladées en mode strict (`AP-001`,
  `AP-034`, `AP-039`, `AP-040`) émettent des avertissements plutôt que des
  erreurs.

## 7. Croissance du catalogue {#7-catalog-growth}

Le catalogue est en ajout seul :

- Les nouveaux patrons s’ajoutent au code RFC inutilisé suivant
  (`ATS-V-AP-NNN`).
- Les codes existants ne sont jamais réutilisés ; retirer ou déprécier un patron
  exige un cycle de dépréciation d’au moins deux versions mineures.
- L’ajout d’un code exige de mettre à jour
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, sa fonction `check_*`, sa
  sonde dans `verum_kernel::arch_probe`, `core/architecture/anti_patterns.vr` et
  le test d’alignement croisé `crates/verum_kernel/tests/k_arch_v_alignment.rs`
  dans le même changement.

## 8. La porte d’audit {#8-the-audit-gate}

`verum audit --arch-discharges` répartit les intrinsèques de décharge noyau
ATS-V, énumère
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` et écrit
`target/audit-reports/arch-discharges.json` :

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Passez `--format json` pour imprimer le rapport JSON directement sur la sortie
standard. La commande se termine avec un code de sortie non nul si l’une des
intrinsèques noyau listées échoue lors du dispatch.

## 9. Sévérité par défaut en un coup d’œil {#9-default-severity-at-a-glance}

En mode `strict: true`, les 46 fonctions `check_*` de
`crates/verum_kernel/src/arch_anti_pattern.rs` se répartissent comme suit :

| Sévérité | Nombre | Patrons |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, sauf `consumes` mal formé AT-5 qui émet `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` est défini dans l’énumération ; aucune des 46 vérifications par défaut n’émet `Hint` |

Lorsque `strict: false`, quatre erreurs du mode strict (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) s’adoucissent en `Warning`, et `AP-010` (`CveIncomplete`) ne
se déclenche que lorsque `lifecycle` vaut `Lifecycle.Theorem(...)` (via la
vérification de clôture AT-2).

## 10. Surface côté Verum {#10-verum-side-surface}

Le catalogue à 46 patrons est exposé côté Verum comme un type somme de première
classe dans `core.architecture.anti_patterns` :

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 variantes supplémentaires
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // les 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // épingle : == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Les cogs Verum peuvent itérer `anti_pattern_full_roster()` pour construire des
parcours à l’exécution. La taille de la liste est figée par
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) et par des sondes exécutables dans
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` refuse toute entrée
de la liste qui ne peut pas être falsifiée).

Types compagnons :

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` transporte la charge utile à double audience — à la fois
explication lisible par l’humain et code RFC lisible par la machine — remontée
par la phase ATS-V sous la forme d’un diagnostic structuré du compilateur.

## 11. État d’implémentation {#11-implementation-status}

Chaque code de la liste canonique à 46 patrons possède une implémentation
`pub fn check_*` correspondante dans
`crates/verum_kernel/src/arch_anti_pattern.rs` :

| Code AP | Fonction de vérification | Bande |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Chaque vérification retourne `Option<AntiPatternViolation>` — `None` signifie
que le prédicat tient (aucune violation), et `Some(v)` porte le diagnostic
structuré. `check_all_anti_patterns` exécute les 46 vérificateurs plus les
quatre vérifications de clôture adversariale et agrège les violations. Le test
d’alignement
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
vérifie que chaque variante de `AntiPatternCode` dispose de son implémentation
`pub fn check_*` correspondante.

## 12. Comment un patron est déchargé {#12-how-a-pattern-is-discharged}

Une citation `@kernel_discharge("kernel_arch_…")` invoque la sonde noyau de ce
patron dans `verum_kernel::arch_probe`. Le noyau exécute le contre-exemple
canonique du patron contre le pilote actif `check_all_anti_patterns` avec les
deux contrôles :

- le contre-exemple en infraction doit être signalé avec le code de ce patron,
  afin qu’une vérification supprimée, débranchée ou vacueuse échoue
  (`CheckerSilent`) ;
- la ligne de base propre
  (`verum_kernel::arch::Shape::default_for_unannotated()` avec un
  `verum_kernel::arch_anti_pattern::DiagnosticContext` vide) doit rester
  silencieuse, afin qu’une vérification qui se déclenche sans discernement
  échoue (`CheckerIndiscriminate`).

Les 46 patrons constituent ainsi des sondes de diagnostic falsifiables
séparément. Le verdict distingue les vérifications de diagnostic *calculées* du
rejeu formel de preuves — voir
[l’honnêteté des preuves](/fr/docs/verification/proof-honesty#evidence-not-just-a-count)
pour la manière dont les catégories de preuves sont enregistrées et auditées.

### Axiomes de clôture adversariale {#adversarial-closure-axioms}

Au-delà des 46 patrons déclaratifs, `core.architecture.anti_patterns` déclare
des axiomes de décharge noyau qui ferment des vecteurs d’attaque connus contre
la surface déclarative :

- `kernel_arch_capability_ontology_check` (AT-1) — validation de registre pour
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)` exige une
  clôture CVE complète indépendamment de `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — les verdicts
  d’équivalence de Yoneda doivent couvrir l’ensemble des cinq observateurs
  canoniques.
- `kernel_arch_consumes_format_check` (AT-5) — les entrées `consumes` doivent
  respecter `<resource>/<positive_int> <unit>`.

La bande d’hygiène d’articulation CVE (`AP-033` .. `AP-040`) expose des points
de terminaison de décharge individuels : `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` et
`kernel_arch_self_reference_check`.

Voir [la modélisation adversariale des menaces](../red-team.md) pour l’analyse
des vecteurs d’attaque.

## 13. Références croisées {#13-cross-references}

- [Noyau capacité / composition (AP-001 .. AP-010)](./classical.md)
- [Ontologie frontière / cycle de vie / capacité + hygiène d’articulation CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Anti-patrons modaux-temporels (AP-027 .. AP-032)](./mtac.md)
- [Index complet des patrons (AP-001 .. AP-046)](./coherence.md)
- [Audit d’honnêteté des preuves](../../verification/proof-honesty.md) — audit
  syntaxique des corps de preuves et classification des preuves.
- [Protocole d’audit](../audit-protocol.md) — exécution des portes.
- [Modélisation adversariale des menaces](../red-team.md) — vecteurs d’attaque
  et leurs axiomes de clôture.
- [Surface d’opérationnalisation](../operationalisation.md) — catalogue des
  assistants de données pures incluant la surface énumérable des anti-patrons.
- [Tests d’épinglage croisé](../cross-side-pin.md) — discipline d’alignement
  noyau ↔ Verum figeant la liste à 46 patrons.
- [Trois axes orthogonaux](../orthogonality.md) — pourquoi `AP-001` capture une
  classe de défauts différente de celle du système de propriétés
  computationnelles.
