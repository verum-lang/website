---
sidebar_position: 9
title: "Tour de réflexion — diagnostics structurels"
description: "Inspecter les empreintes d’univers déclarées et les échantillons finis de réflexion avec verum audit --reflection-tower sans les confondre avec des preuves mathématiques vérifiées."
slug: "/fr/docs/verification/reflection-tower"
locale: "fr"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Tour de réflexion {#reflection-tower}

`verum audit --reflection-tower` inspecte les empreintes déclarées des règles du
noyau, quatre descripteurs d’étapes de réflexion nommés et des échantillons
scalaires finis sur des indices d’univers. Il ne rejoue **pas** une preuve de
cohérence, de stabilisation de méta-classification, d’une borne cardinale ou
d’une strate absolue vide. Son `proof_status` vaut toujours `structural_only` et
`load_bearing` vaut toujours `false`, même lorsque chaque diagnostic structurel
observé est satisfait.

:::caution{title="Se termine toujours avec un code de sortie non nul en tant que contrôle de preuve"}
Comme aucun théorème mathématique n’est rejoué par cet audit, `verum audit
--reflection-tower` se termine avec le statut `1` après avoir écrit
`target/audit-reports/reflection-tower.json`. Des diagnostics structurels
positifs ne peuvent pas convertir un rapport `structural_only` en un contrôle
de preuve réussi.
:::

Cette distinction détermine comment utiliser le rapport. Il révèle les dérives
de métadonnées, les dépassements de plafond d’empreinte et les régressions dans
les calculs scalaires échantillonnés. Il ne peut pas établir un théorème
universel à partir d’un ensemble fini d’indices, transformer une citation
bibliographique en preuve ou contourner les théorèmes d’incomplétude de Gödel.

## Démarrage rapide {#quick-start}

Modélisez la marche de stabilité bornée vers un point fixe suivie à travers les étapes de la tour de réflexion :

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Invocation de la commande {#command-invocation}

```bash
# Tableau diagnostique lisible par un humain (écrit également le rapport JSON)
verum audit --reflection-tower

# JSON schéma v4 exploitable par machine sur stdout (écrit également le rapport JSON)
verum audit --reflection-tower --format json
```

Les deux modes écrivent l’intégralité de la charge utile JSON `schema_version: 4`
dans `target/audit-reports/reflection-tower.json` relativement au répertoire du
manifeste du projet, émettent leur rapport formaté sur stdout, puis se
terminent avec un code de sortie non nul et un diagnostic pointant vers ce
chemin de rapport.

## Ce que décrivent les quatre étapes {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` retient quatre descripteurs
d’étapes nommés dans l’ordre canonique, chacun associé à une étiquette
historique `MsfsCitation` et à un chemin de corpus :

| Constructeur | Nom de l’étape | Étiquette d’étape | Étiquette de citation | Données structurelles inspectées | Ce qui n’est pas établi |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Axiomes ZFC déclarés par règle et empreinte de cardinal inaccessible (`kernel_meta_soundness_holds()`). | Que les règles du noyau soient dérivables ou sémantiquement saines à partir de ces hypothèses. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Réutilise l’indicateur d’empreinte de base ainsi que des descripteurs d’indices échantillonnés (`k ∈ {0, 1, 2, 3, 7, 42}`) et un parcours fini de stabilité (`k ∈ 0..=10`). | La stabilisation à tout indice d’univers ou l’équivalence catégorique des théories sous-jacentes. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Compare `max_inaccessible_required()` sur le registre à 7 règles au plafond configuré (`<= 3`). | Un théorème de cohérence relative pour toute une tour réflexive. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Consigne l’indicateur de frontière constant du modèle (`true`) et le chemin de citation historique. | L’inexistence d’un objet mathématique satisfaisant l’énoncé source. |

Les noms d’API historiques tels que `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` et les champs contenant `discharge` sont conservés pour
la compatibilité avec les consommateurs. Leurs valeurs booléennes sont des
observations scalaires, et non des habitants des propositions nommées par le
modèle. Les champs faisant autorité `proof_status: "structural_only"` et
`discharges: false` les accompagnent explicitement sur chaque étape et chaque
entrée d’échantillon.

## Indices échantillonnés et parcours fini de stabilité {#sampled-indices-and-finite-stability-walk}

Lorsque `build_tower_report()` construit un `ReflectionTowerReport`, il évalue
`discharge_at_universe_index(k)` en six indices d’univers reproductibles :
`k ∈ {0, 1, 2, 3, 7, 42}`.

Pour chaque indice échantillonné `k` :

1. `synthesize_witness(k)` construit un `ConstructiveMetaStabilisationWitness`
   avec `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)`, et
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` évalue deux diagnostics scalaires :
   `kernel_truncate_to_level(k, 0)` et
   `kernel_straightening_equivalence(k)`.
3. Pour `k = 0`, `diagnostic_holds` est égal à `base_discharges()`. Pour
   `k >= 1`, `diagnostic_holds` exige que les drapeaux du témoin et les deux
   décisions d’intrinsèques soient vérifiés.

En parallèle, `walk_stability_up_to(10)` compare les indices `k = 1..=10` au
descripteur `k = 1` pour vérifier si les drapeaux scalaires restent invariants
sur cet intervalle fini.

## Sous-bloc intégré `base_footprint` {#embedded-basefootprint-sub-block}

Le rapport JSON intègre l’empreinte déclarée des 7 règles `KernelRuleId`
provenant de `verum_kernel::zfc_self_recognition` sous `base_footprint` :

| Règle (`KernelRuleId`) | Axiomes ZFC déclarés | Inaccessibles déclarés |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

Sur l’ensemble des sept règles, l’union couvre six des neuf axiomes ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`) et
deux niveaux inaccessibles (`κ_1`, `κ_2`), ce qui donne
`max_inaccessible_required: 2` (dans la limite du plafond `3`).

## Exemple de sortie en texte brut {#sample-plain-text-output}

L’exécution de `verum audit --reflection-tower` affiche le tableau des étapes,
les observations numériques échantillonnées, les décomptes récapitulatifs et le
chemin du rapport :

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Remarquez la séparation délibérée dans la ligne de résumé : les quatre étapes et
les six échantillons rapportent tous `✓ yes` pour leurs diagnostics structurels,
tandis que `Stages discharged: 0/4` et `Constructive discharges held: 0/6`
confirment qu’aucune preuve n’a été rejouée.

## Schéma JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` écrit le schéma suivant à la
fois sur stdout et dans `target/audit-reports/reflection-tower.json` :

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Référence des champs du schéma {#schema-field-reference}

| Champ | Valeur / Type | Signification |
|---|---|---|
| `schema_version` | `4` | Version actuelle du schéma de rapport. |
| `discipline` | `"reflection_structure_inspection"` | Identifie la discipline d’audit. |
| `proof_status` | `"structural_only"` | Aucune preuve mathématique n’a été rejouée par cet audit. |
| `load_bearing` | `false` | Les diagnostics structurels ne déchargent pas les obligations de preuve énoncées. |
| `structurally_consistent` | `bool` | `true` ssi les quatre diagnostics d’étape sont vérifiés, les six indices échantillonnés sont vérifiés et `walk_stability_up_to(10)` ne signale aucune divergence. |
| `structurally_positive_stage_count` | `0..=4` | Nombre d’étapes avec `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Nombre d’indices échantillonnés avec `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Nombre d’étapes déchargées par preuve ; jamais un alias de `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Nombre d’échantillons déchargés par preuve ; jamais un alias de `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Plus grand indice inaccessible déclaré dans `KernelRuleId::full_list()`. |
| `stages[]` | tableau de 4 objets | Chacun porte `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` et `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | tableau de 6 objets | Par indice (`0, 1, 2, 3, 7, 42`) : drapeaux du témoin, booléens d’intrinsèques, `diagnostic_holds`, `proof_status: "structural_only"` et `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Indique si l’union des 7 empreintes de règles déclarées reste dans ZFC + 2 inaccessibles. |
| `base_footprint.rules[]` | tableau de 7 objets | Par règle : liste des axiomes ZFC, liste des inaccessibles, citation et contrôle de plafond. |

## Exemples pratiques d’interprétation {#worked-interpretation-examples}

### 1. Distinguer la cohérence structurelle de la décharge de preuve en CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Un pipeline CI inspectant `target/audit-reports/reflection-tower.json` doit
lire la santé structurelle et l’autorité de preuve dans des champs distincts :

- `structurally_consistent == true` et
  `base_footprint.declared_footprint_within_ceiling == true` confirment que
  l’empreinte déclarée des 7 règles reste dans `ZFC + 2·κ`, que la comparaison
  de plafond `max_inaccessible_required <= 3` tient, et que les six indices
  échantillonnés ainsi que le parcours de stabilité `0..=10` restent
  cohérents en interne.
- `proof_status == "structural_only"`, `load_bearing == false` et
  `discharged_stage_count == 0` confirment que le code de sortie `1` est
  attendu pour un contrôle d’admission de preuve : aucun théorème de réflexion
  n’a été prouvé en exécutant cette commande.

### 2. Diagnostiquer un dépassement de plafond d’empreinte ou une régression d’intrinsèque {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Si `structurally_consistent` passe à `false`, inspectez le rapport de haut en
bas :

1. Vérifiez `base_footprint.declared_footprint_within_ceiling` et chaque entrée
   de règle dans `base_footprint.rules[]`. Une règle nouvellement ajoutée qui
   dépasse le plafond `ZFC + 2·κ` fait basculer `REF^0` (`base_discharges()`)
   et `REF^≥1` à `diagnostic_holds: false`.
2. Vérifiez `max_inaccessible_required`. Dépasser `3` fait basculer `REF^ω`
   (`omega_bounded_discharges()`) à `diagnostic_holds: false`.
3. Vérifiez `constructive_discharges_at_sampled_indices[]` pour repérer
   `kernel_truncate_to_level_holds: false` ou
   `kernel_straightening_equivalence_holds: false`, ce qui signale une
   modification dans `verum_kernel::intrinsic_dispatch` plutôt qu’une violation
   d’empreinte.

### 3. Pourquoi `k = 0` a `b_* = false` alors que `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

À `k = 0`, les drapeaux du témoin `b_pi_inf_inf_plus_1_equivalent` et
`b_universe_ascent_with_theory_idempotence` valent `false` par construction car
la convention du descripteur n’active la branche à indice positif que pour
`k >= 1`. La ligne `k = 0` rapporte tout de même `diagnostic_holds: true`
lorsque `base_discharges()` est vérifié.

## Frontière de confiance {#trust-boundary}

`VerificationVerdict::StructuralOnly` empêche l’agrégation d’audit (telle que
`verum audit --bundle`) de promouvoir des diagnostics structurels positifs en
preuves déchargées. Un certificat natif accepté pour un autre énoncé sans
rapport ne peut pas décharger ces obligations de réflexion restantes.

Pour établir l’une des affirmations mathématiques nommées, fournissez son
énoncé formel exact, toutes ses hypothèses et un terme de preuve vérifié par
rapport à cet énoncé. La voie de preuve native rejoue des jugements clos à
l’aide des vérificateurs par substitution et par normalisation dans
`verum_proof`. La certification au niveau source requiert en outre une
élaboration fidèle de la déclaration source sélectionnée. Aucune des deux voies
ne dérive un métathéorème externe à partir des drapeaux du modèle de réflexion.

Le modèle diagnostique réside dans `crates/verum_kernel/src/reflection_tower.rs`
(consommant `crates/verum_kernel/src/zfc_self_recognition.rs`) ; la
sérialisation CLI, l’émission du rapport et le comportement de sortie résident
dans `crates/verum_cli/src/commands/audit.rs`.

## Documentation connexe {#related-documentation}

- [Audit d’honnêteté des preuves](./proof-honesty.md) : forme des corps de preuve et inventaires d’éléments probants.
- [Export de preuves](./proof-export.md) : correspondance source et frontières des certificats.
- [Noyau de confiance](./trusted-kernel.md) : registre d’empreinte des 7 règles de la Couche C et prédicat de méta-sûreté.
- [Carte des modules du noyau](./kernel-module-map.md) : surfaces distinctes de vérification et d’audit.
- [Protocole d’audit](../architecture-types/audit-protocol.md) : interprétation des rapports par contrôle.
