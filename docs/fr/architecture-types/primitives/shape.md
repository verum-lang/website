---
sidebar_position: 9
title: "Shape — porteur agrégé"
description: "L’enregistrement Shape : l’agrégat de chaque primitive architecturale qu’un cog déclare. Lire et écrire des Shapes via @arch_module."
slug: "/fr/docs/architecture-types/primitives/shape"
locale: "fr"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — porteur agrégé {#shape-aggregate-carrier}

Une **Shape** dans ATS-V est le porteur agrégé — l’enregistrement à 13
champs qui rassemble *toutes* les primitives architecturales déclarées par un
cog en une unique valeur typée. La `Shape` est ce que lit le vérificateur de
types architecturaux, ce que consomment les portes d’audit et ce sur quoi
raisonne l’algèbre de composition du projet.

Si vous ne lisez qu’une seule étude détaillée d’ATS-V pour compléter les
autres, choisissez celle-ci — elle relie chaque primitive aux autres.

## 1. L’enregistrement Shape {#1-the-shape-record}

Le porteur en bibliothèque standard est `core.architecture.types.ModuleShape`.
Le compilateur utilise `verum_kernel::arch::Shape`. Tous deux conservent la
présence des champs de capacité séparément des listes stockées et portent
les 13 champs à l’unisson :

| Champ | Type | Ce qu’il transporte |
|-------|------|---------------------|
| `exposes` | `List<Capability>` | Capacités offertes aux autres composants |
| `requires` | `List<Capability>` | Capacités requises contraintes vis-à-vis de l’inférence d’usage du corps |
| `capability_fields` | `CapabilityFieldPresence` | Indique si `requires` et `exposes` ont été rédigés, y compris sous forme de listes vides |
| `preserves` | `List<BoundaryInvariant>` | Invariants de frontière que le cog déclare respecter |
| `consumes` | `List<Text>` | Entrées bornées de dépense de ressources (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Placement d’exécution |
| `foundation` | `Foundation` | Profil métathéorique |
| `stratum` | `MsfsStratum` | Strate d’admissibilité logique |
| `cve_closure` | `CveClosure` | Triplet de décharge C / V / E |
| `lifecycle` | `Lifecycle` | Statut de maturation CVE à 7 symboles |
| `composes_with` | `List<Text>` | Noms des cogs pairs de composition sortante |
| `strict` | `Bool` | Indique si les règles d’analyse et d’anti-patrons du mode strict s’appliquent |
| `declarations` | `Maybe<ShapeDeclarations>` | Déclarations CVE facultatives (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

La huitième primitive d’ATS-V — *Boundary*
(`core.architecture.types.Boundary`) — associe `preserves` sur `ModuleShape`
aux types de messages du cog (`messages_in`, `messages_out`), à
`capability_handoff`, à `wire_encoding` et à `physical_layer`.

## 2. Le triplet CveClosure {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` résume les citations de décharge CVE du cog sous
la forme d’un enregistrement :

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Trois champs, chacun typé `Maybe` :

- **`constructive`** — `Maybe.Some(path)` nommant la fonction ou le
  constructeur qui produit le témoin constructif ; `Maybe.None` si absent.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` sélectionnant l’un des
  neuf échelons ordonnés de `VerifyStrategy` (`Runtime`, `Static`, `Fast`,
  `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`) de
  l’[échelle de vérification](../../verification/gradual-verification.md) ;
  `Maybe.None` sinon.
- **`executable`** — `Maybe.Some(entry_or_command)` nommant le point
  d’entrée exécutable ou la commande de construction/audit ; `Maybe.None`
  sinon.

Dans `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
accepte aussi bien l’écriture par enregistrement
`cve_closure: CveClosure { ... }` que les trois champs plats
`cve_closure_C`, `cve_closure_V_strategy` et `cve_closure_E`. Les
auxiliaires `cve_closure_degree(cve) -> Int` (0..=3) et
`cve_closure_is_fully_closed(cve) -> Bool` inspectent directement le
triplet. L’absence d’un axe en mode `strict: true` ou sur un cog
`Lifecycle.Theorem(...)` déclenche
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. L’indicateur strict {#3-the-strict-flag}

`ModuleShape.strict: Bool` commande l’application architecturale stricte.
Valeur par défaut : `false`.

En mode `strict: true` :

- **Clôture CVE à l’analyse syntaxique** : `parse_arch_module` exige les
  trois champs de clôture CVE (`cve_closure_C`, `cve_closure_V_strategy`,
  `cve_closure_E`, ou un `cve_closure: CveClosure { ... }` complet) ; en
  omettre un lève `ArchParseError.MissingRequired`.
- **Statut transitoire interdit** : `Lifecycle.Interpretation` est rejeté
  via
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Déclarations CVE obligatoires** : omettre `declarations.purpose`
  déclenche [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) ;
  pour `Lifecycle.Theorem(...)`, omettre `declarations.substrate` déclenche
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Promotion de sévérité** : quatre vérifications qui émettent `Warning` en
  mode souple — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension` et `AP-040 SelfReferenceWithoutOperator` —
  passent à `Error`.

`strict: true` est le réglage recommandé pour les cogs de production
matures ; les bases de code peuvent l’activer incrémentalement un cog à la
fois.

## 4. L’attribut `@arch_module(...)` — surface complète {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

En mode souple, chaque champ est facultatif et prend par défaut la valeur de
`shape_default_for_unannotated()` (noyau `verum_kernel::arch::Shape::default_for_unannotated()`) :

| Champ | Valeur par défaut |
|-------|-------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Contrainte omise (`capability_fields.exposes == false`) ; liste stockée `[]` |
| `requires` | Contrainte omise (`capability_fields.requires == false`) ; liste stockée `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (aucun pair de composition sortant déclaré) |
| `cve_closure` | tous `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` verrouille les 13
noms de champs de base de l’attribut (`exposes`, `requires`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), et `parse_arch_module` accepte en outre les
champs d’enregistrement `cve_closure` et `declarations`. Répéter un nom de
champ ou attacher deux attributs `@arch_module` à une même frontière de
module échoue dans `parse_arch_module` avec `ArchParseError.DuplicateDeclaration`
(une erreur d’analyse syntaxique côté noyau).

L’analyseur syntaxique conserve l’information de présence de chaque champ de
capacité. Un `requires: []` explicite contraint les capacités requises à
l’ensemble vide ; omettre le champ ne formule aucune contrainte de ce type.
`exposes` dispose de son propre indicateur de présence. Le porteur Verum
`ModuleShape` conserve ces deux indicateurs dans `capability_fields` ; une
liste inférée ne devient pas une intention rédigée.

Un cog dépourvu de `@arch_module(...)` passe les vérifications
architecturales par vacuité, et `verum audit --arch-coverage` le signale
comme lacune de couverture d’annotations.

## 5. Comment la Shape est vérifiée {#5-how-the-shape-is-checked}

La phase ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`,
appelant `verum_kernel::arch_phase::run_arch_phase_one_with`) vérifie la
`Shape` vis-à-vis du corps du cog et du registre des pairs en cinq étapes :

1. **Analyse des attributs.** `parse_arch_module` valide chaque nom de champ
   (`UnknownField` avec suggestion orthographique), forme de valeur
   (`InvalidValue`), orthographe de variante (`UnknownVariant`), unicité
   (`DuplicateDeclaration`) et présence CVE en mode strict
   (`MissingRequired`).
2. **Corps vis-à-vis de la Shape.** L’inférence transitive de capacités par
   lignes compare les capacités inférées du corps à une contrainte
   `requires` explicitement rédigée (`AP-001 CapabilityEscalation`). Un
   `requires` omis demeure non contraint ; `exposes` décrit une surface
   offerte et n’élargit jamais les permissions du corps. Les appels non
   résolus restent visibles au lieu d’être devinés. AT-5 valide le format de
   `consumes` (`<resource>/<positive_int> <unit>` avec
   `unit ∈ {bytes, ops, ms, ns}`, sinon `AP-025 DeclarationDrift`), et les
   collecteurs d’honnêteté de preuve contrôlent `AP-041`..`AP-046`.
3. **Vérifications inter-cogs des pairs et transitives.** Les pairs
   `composes_with` résolus et le registre de formes de la session alimentent
   `AP-004` (mélange de niveaux), `AP-005` / `AP-019` (compatibilité de
   fondation directe et transitive), `AP-009` / `AP-024` (ordre de cycle de
   vie direct et transitif), `AP-026` (constructions de fondation étrangère
   dans le corps dans `phase_ats_v`) et `AP-033` (citations rétractées). La
   détection de cycles (`AP-003`) s’exécute dans `verum audit --arch-corpus`
   sur les arêtes `mount` résolues (pas encore câblée dans `phase_ats_v`).
4. **Clôture CVE et hygiène d’articulation.** `AP-010` vérifie la complétude
   de la clôture CVE (inconditionnellement pour `Lifecycle.Theorem`, et pour
   tous les cogs `strict: true`) ; dans `phase_ats_v`, `AP-034` (qui se
   déclenche actuellement sur chaque `Lifecycle.Hypothesis` parce que
   `@plan` n’est pas câblé), `AP-035` (`strict: true`), `AP-037`
   (`Purpose`) et `AP-038` (`CognitiveSubstrate`) s’exécutent directement,
   tandis que `AP-036` (`observer_role_register_mismatches`), `AP-039`
   (fondations hors CHL) et `AP-040` (`self_module_path`) résident dans
   `verum_kernel::arch_anti_pattern` et ne sont pas encore alimentés par
   `phase_ats_v`.
5. **Strate et honnêteté de preuve.** `AP-011` rejette `MsfsStratum.LAbs`,
   et `AP-041`..`AP-046` rejettent les contrats vacants, les admissions
   silencieuses, les témoins `Bool` nus, les témoins de non-vacuité
   manquants, les axiomes non certifiés et les contrôles négatifs manquants.

Chaque violation porte un code RFC stable `ATS-V-AP-NNN`, un message
humain et un correctif suggéré.

## 6. Lire les Shapes d’un projet {#6-reading-a-project-s-shapes}

Quatre surfaces CLI inspectent les Shapes sur des fichiers individuels et
sur des corpus complets :

- **`verum arch query --at FILE [--json]`** — affiche les lignes de
  capacités inférées, le verrou `requires` rédigé, `exposes`, les escalades,
  les droits morts (`dead_rights`) et les appels locaux non résolus.
- **`verum arch check FILE [--strict] [--format json]`** — exécute la phase
  ATS-V sur un fichier `.vr`.
- **`verum audit --arch-coverage`** — rapporte la densité d’adoption de
  `@arch_module(...)` à travers les fichiers `.vr` dans
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — parcourt chaque cog
  annoté, exécute l’analyse inter-cogs et écrit
  `target/audit-reports/arch-corpus.json` :

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Accès programmatique {#7-programmatic-access}

Les deux côtés exposent des accesseurs alignés (verrouillés par
[`cross-side-pin`](../cross-side-pin.md)) :

**Côté noyau (`verum_kernel::arch::Shape`) :**

- `Shape::default_for_unannotated()` — construit la forme de référence non
  annotée.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])` lorsque `requires: []` a été explicitement rédigé ; `None`
  lorsqu’il a été omis.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  contrainte `exposes` rédigée (n’octroie jamais d’usage dans le corps).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — projections de cycle de vie.

**Côté Verum (`core.architecture.types`) :**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Les outils qui consomment des rapports d’audit doivent utiliser ces
accesseurs plutôt que de redériver les chaînes d’étiquettes ou les rangs.

## 8. Effacement de la Shape et inspection du manifeste AOT {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` est vérifié statiquement à la compilation — il n’existe
**aucune représentation par appel à l’exécution** et zéro surcoût de
répartition à l’exécution sur les appels de fonctions.

Pour l’audit de chaîne d’approvisionnement sans fichiers sources, le
générateur de code AOT (`verum_codegen`) intègre un manifeste JSON en
lecture seule `VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`,
modules verrouillés et surface de capacités inférée) dans une section dédiée
des binaires AOT compilés. Inspecter directement tout binaire AOT compilé
avec :

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Cela permet aux auditeurs de vérifier ce qu’un artefact compilé a déclaré et
quelles capacités en ont été inférées sans avoir besoin des sources `.vr`
d’origine, tout en n’ajoutant zéro surcoût d’exécution par appel.

## 9. Références croisées {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — les sept primitives typées agrégées par
  `Shape`.
- [Primitives CVE](./cve.md) — `ShapeDeclarations` et `CveClosure`.
- [Primitives Corpus](./corpus.md) — invariants inter-cogs sur les Shapes.
- [Vue d’ensemble CVE](../cve/overview.md) — le cadre sous-jacent du triplet
  `CveClosure`.
- [Vue d’ensemble des anti-patrons](../anti-patterns/overview.md) — les 46
  motifs (`AP-001`..`AP-046`) qui consomment les Shapes.
- [Protocole d’audit](../audit-protocol.md) — le lanceur de portes d’audit.
- [Trois axes orthogonaux](../orthogonality.md) — capacité vs propriété vs
  contexte.
