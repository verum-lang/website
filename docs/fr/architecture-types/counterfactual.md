---
sidebar_position: 11
title: "Moteur de raisonnement contrefactuel"
description: "Raisonnement « et si ? » non destructif sur les Shapes architecturales — comparez des décisions de base et alternatives à travers 11 métriques de référence et quatre verdicts relationnels InvariantStatus."
slug: "/fr/docs/architecture-types/counterfactual"
locale: "fr"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Moteur de raisonnement contrefactuel {#counterfactual-reasoning-engine}

ATS-V embarque un **évaluateur contrefactuel non destructif** — un
moteur de raisonnement qui évalue la forme architecturale d’un cog sous
une décision de base et sous une décision alternative, sans modifier le
code source, sans permuter d’implémentation et sans perturber la
compilation en cours.

Les deux décisions demeurent de pures données (`Shape` côté noyau,
`ModuleShape` côté Verum). Le moteur est implémenté dans
`crates/verum_kernel/src/arch_counterfactual.rs`, reflété dans
`core/architecture/counterfactual.vr` et exercé par la porte d’audit
`verum audit --counterfactual`, qui écrit
`target/audit-reports/counterfactual.json`.

Cette page documente le verdict à quatre branches du moteur, ses
catalogues canoniques de propositions et de métriques, le schéma
`CounterfactualReport`, le contrat de sûreté sur les invariants vides et
la batterie d’audit par défaut.

## 1. Cas d’usage motivateurs {#1-the-motivating-use-cases}

Trois questions architecturales concrètes auxquelles le moteur répond.

### 1.1 *« Cet invariant est-il fragile ? »* {#1-1-is-this-invariant-fragile}

Un cog déclare des invariants de stabilité dans un `CounterfactualPair`
— par exemple que sa fondation reste inchangée (`FoundationStable`) et
que ses capacités exposées demeurent intactes (`PublicApiUnchanged`)
lors du passage d’une décision de backend (`use_pgsql`) à une
alternative (`use_sqlite`).

Le moteur évalue chaque `ArchProposition` déclarée sur
`(base_shape, alt_shape)`, classe chaque résultat dans l’une des quatre
branches de `InvariantStatus` et indique si `overall_stable` est
vérifié.

### 1.2 *« Quelles métriques évoluent sous une décision alternative ? »* {#1-2-what-metrics-shift-under-an-alternative-decision}

Avant de s’engager dans un changement de stockage, de réseau ou de
cadre, l’ingénieur construit la forme alternative et la compare à la
forme de base sur le catalogue de référence `ArchMetric` à 11 métriques.
Le moteur projette chaque métrique sur les deux formes, marque chaque
entrée `diverges: true` et compte `diverging_metric_count` sans
instancier aucune des deux implémentations.

### 1.3 *« L’évaluateur contrefactuel lui-même reste-t-il actif ? »* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Un relecteur sceptique se demande si la porte contrefactuelle ne
pourrait pas replier silencieusement des verdicts distincts vers une
unique branche valide. La porte `verum audit --counterfactual` exécute
une batterie de sûreté à cinq entrées exerçant l’ensemble des quatre
branches de `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`). Si le routage des branches dérive dans
le moteur du noyau, au moins une entrée échoue à son épingle et la porte
quitte avec un code non nul.

## 2. Le verdict à quatre branches {#2-the-four-arm-verdict}

Pour chaque invariant de stabilité évalué sur `(base_shape, alt_shape)`,
le moteur émet l’une des quatre variantes de `InvariantStatus` :

| Verdict | Étiquette de diagnostic | Signification |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | La proposition tient sous la forme de base comme sous la forme alternative. C’est l’**unique** branche satisfaisant la stabilité contrefactuelle (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | La proposition tient uniquement sous la forme de base et se brise sous l’alternative — l’architecture est fragile face à cette permutation. |
| **`HoldsAltOnly`** | `holds_alt_only` | La proposition tient uniquement sous la forme alternative et non sous la base — basculer introduirait la propriété ; elle dépend donc de la décision plutôt que d’être stable. |
| **`HoldsNeither`** | `holds_neither` | La proposition échoue sous les deux formes, ou un invariant relationnel (`FoundationStable` / `PublicApiUnchanged`) diverge entre la base et l’alternative. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

La stabilité est strictement relationnelle : `overall_stable` vaut
`true` si et seulement si `invariant_evaluations` est non vide et que
**chaque** entrée s’évalue à `HoldsBoth`. L’épingle de sûreté
`invariant_status_uniqueness_pin()` dans
`core/architecture/counterfactual.vr` (reflétée par
`architectural_pin_only_holds_both_is_stable` dans
`crates/verum_kernel/src/arch_counterfactual.rs`) garantit que
`HoldsBoth` est la seule branche stable.

## 3. Types primitifs — `ArchProposition` et `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Le moteur opère sur deux énumérations canoniques ainsi que sur
l’enregistrement d’entrée `CounterfactualPair` défini dans
`core.architecture.mtac` (`crates/verum_kernel/src/arch_mtac.rs`) :

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — invariants symboliques {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (déclarée dans `core/architecture/mtac.vr` et
`crates/verum_kernel/src/arch_mtac.rs`) comporte quatre variantes
canoniques :

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (étiquette `"has_capability"`,
  noyau `HasCapability { capability_tag }`) : vérifie si une capacité
  quelconque dans `shape.exposes` ou `shape.requires` correspond à
  `capability_tag` via `capability_tag(c)` / `c.tag()`. Évaluée
  indépendamment sur chaque forme, elle peut donc produire les quatre
  branches de `InvariantStatus`.
- **`FoundationStable`** (étiquette `"foundation_stable"`) : contrôle
  relationnel sur la paire — `HoldsBoth` lorsque
  `base_shape.foundation == alt_shape.foundation`, sinon `HoldsNeither`.
- **`PublicApiUnchanged`** (étiquette `"public_api_unchanged"`) :
  contrôle relationnel sur la paire — `HoldsBoth` lorsque
  `base_shape.exposes == alt_shape.exposes`, sinon `HoldsNeither`.
- **`CustomProposition(description)`** (étiquette `"custom"`, noyau
  `Custom { name }`) : branche d’extensibilité sans évaluateur
  intégré côté noyau ; `proposition_holds` renvoie de façon conservatrice
  `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — ligne de base quantitative {#3-2-archmetric-quantitative-baseline}

`ArchMetric` projette des mesures numériques ou catégorielles depuis un
`Shape` / `ModuleShape` vers un `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric` côté
Verum ; `Integer(i64)` / `Float(f64)` / `Categorical(String)` /
`Unknown` côté noyau).

Lorsqu’un appelant passe une tranche de métriques vide à
`evaluate_counterfactual`, le moteur exécute la **ligne de base
canonique à 11 métriques** (`ArchMetric::baseline_set()`) :

| Variante | Étiquette de diagnostic | Projection depuis `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | Entrées `Capability.Read` dans `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | Entrées `Capability.Write` dans `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | Entrées `Capability.Network` dans `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1` lorsque `shape.strict` vaut `true`, sinon `0` |

Une douzième variante extensible, `CustomMetric(Text)` (noyau
`Custom { name }`, étiquette `"custom"`), se projette vers
`UnknownMetric` / `MetricValue::Unknown` comme point d’extension pour
l’analyse auto-hébergée.

Chaque `MetricComparison` compare `base` et `alt` via
`MetricValue::equivalent` et positionne `diverges: !base.equivalent(&alt)`.

## 4. Le schéma `CounterfactualReport` {#4-the-counterfactualreport-schema}

Chaque appel à `evaluate_counterfactual` renvoie un
`CounterfactualReport` (`core/architecture/counterfactual.vr` et
`crates/verum_kernel/src/arch_counterfactual.rs`) :

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

Sérialisé avec `schema_version: 1`, un `CounterfactualReport` présente
la structure JSON suivante (ici en comparant une forme non annotée à une
forme exposant `Capability.Read(ResourceTag.Logger)`) :

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

La commande CLI `verum audit --counterfactual` écrit une enveloppe de
rapport externe dans `target/audit-reports/counterfactual.json` portant
`schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` et `entries` (un objet
par cas de la batterie contenant `entry`, `pair_name`, `base_decision`,
`alt_decision`, `expected_status`, `observed_statuses`,
`diverging_metric_count`, `overall_stable`, `metric_comparisons`,
`invariant_evaluations`, `pin_ok` et `schema_version`).

## 5. Gestion des invariants vides {#5-empty-invariant-handling}

Lorsque `pair.stability_invariants` est vide, le moteur positionne
**`overall_stable: false`** avec `invariant_evaluations: []` — refusant
de synthétiser un verdict de stabilité positif à partir d’une absence de
preuve.

Les deux côtés appliquent ce contrat :

- Côté noyau (`crates/verum_kernel/src/arch_counterfactual.rs`) :
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  épinglé par `report_no_invariants_is_unstable_by_default`.
- Côté Verum (`core/architecture/counterfactual.vr`) :
  `report_overall_stable_predicate(&report)` renvoie `false` lorsque
  `r.invariant_evaluations.len() == 0`, épinglé par
  `empty_invariants_unstable_pin()`.
- Catalogue d’anti-patrons : soumettre un `CounterfactualPair` muni
  d’une liste `stability_invariants` vide déclenche
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. La batterie par défaut à cinq entrées {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
exécute une batterie synthétique à cinq entrées sur la ligne de base à
11 métriques (`ArchMetric::baseline_set()`) afin d’épingler chaque
branche de `InvariantStatus` :

| # | Entrée de la batterie | `pair_name` | Invariant(s) | Statut attendu |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` vs `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (`exposes` vide vs `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (vide vs `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` vs vide) | `holds_base_only` (`HoldsBaseOnly`) |

Toutes les quatre branches de `InvariantStatus` sont exercées. Chaque
entrée vérifie que le statut observé du moteur correspond à
`expected_status` (`pin_ok: true`) ; `load_bearing` ne vaut `true` que
lorsque chaque entrée de la batterie réussit son épingle.

## 7. Lire un rapport `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (et son symétrique `HoldsAltOnly`) signale qu’une
propriété architecturale dépend de la décision retenue :

1. Inspecter `invariant_evaluations` dans le `CounterfactualReport` pour
   voir quelle `ArchProposition` a renvoyé `HoldsBaseOnly` ou
   `HoldsAltOnly` (ce qui fait passer `overall_stable` à `false`).
2. Inspecter les entrées de `metric_comparisons` portant
   `diverges: true` ainsi que `diverging_metric_count` afin d’identifier
   précisément quels compteurs de capacités, invariants de frontière,
   degré de composition, strate, degré CVE ou indicateur de mode strict
   ont changé entre `base_decision` et `alt_decision`.
3. Décider si la dépendance est intentionnelle :
   - **Intentionnelle** — la capacité ou la surface d’API appartient
     réellement à une seule branche ; conserver la décision explicite
     dans l’enregistrement architectural.
   - **Accidentelle** — aligner la forme alternative (ou restreindre la
     surface de capacités exposées/requises) et réévaluer jusqu’à ce que
     chaque invariant de stabilité déclaré rapporte `HoldsBoth`.

## 8. Scénarios contrefactuels personnalisés {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` exécute la batterie de sûreté intégrée à
cinq entrées ; la commande ne charge pas de tables de scénarios
personnalisés depuis `verum.toml`. Les comparaisons contrefactuelles
personnalisées sont construites programmatiquement contre le moteur du
noyau ou représentées avec le miroir de données côté Verum :

- **Paire unique (noyau) :**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — passer `&[]` pour `metrics` évalue automatiquement les 11 métriques
  de référence.
- **Lot multi-alternatives (noyau) :**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — évalue une forme de base face à une tranche de paires
  `(alt_name, alt_shape)`, en renvoyant un `CounterfactualReport` par
  alternative avec `pair_name` formaté en `"{pair_name}::{alt_name}"`.
- **Surface d’analyse côté Verum :** `core.architecture.counterfactual`
  expose `ArchMetric`, `MetricValue`, `InvariantStatus`,
  `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`, des
  prédicats sur données pures (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) ainsi que l’axiome pont
  `@kernel_discharge("kernel_arch_counterfactual_engine")`
  `kernel_arch_counterfactual_engine`.

## 9. La table de répartition — prédicats d’invariants {#9-the-dispatch-table-invariant-predicates}

L’évaluation des invariants dans
`crates/verum_kernel/src/arch_counterfactual.rs` répartit statiquement
les quatre variantes de `ArchProposition` dans `evaluate_invariant`
(appuyée sur `proposition_holds` pour les prédicats par forme) :

| Variante de `ArchProposition` | Règle d’évaluation dans `evaluate_invariant` | Issues possibles de `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` si égales, `HoldsNeither` si différentes |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` si égales, `HoldsNeither` si différentes |
| `HasCapability(tag)` | `proposition_holds` vérifie `exposes ∪ requires` pour `c.tag() == tag` sur chaque forme | Les quatre branches (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Aucun évaluateur intégré (`proposition_holds` renvoie `false` sur les deux formes) | `HoldsNeither` |

Côté Verum, `core/architecture/counterfactual.vr` fournit les assistants
correspondants d’étiquettes et de sûreté sur données pures ; sept d’entre
eux sont épinglés directement par `pin_counterfactual_helpers_present` dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs` :

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` est également défini dans
`core/architecture/counterfactual.vr` aux côtés de ces sept assistants
épinglés.)

## 10. Références croisées {#10-cross-references}

- [Vue d’ensemble des anti-patrons](./anti-patterns/overview.md) — le
  catalogue complet à 46 motifs incluant `AP-028 CounterfactualBrittleness`.
- [Adjonctions](./adjunctions.md) — analyseur compagnon classant les
  refactorisations architecturales réversibles (`F ⊣ G`).
- [MTAC](./mtac.md) — vocabulaire modal-temporel définissant
  `CounterfactualPair`, `Decision` et `ArchProposition`.
- [Protocole d’audit](./audit-protocol.md) — exécuteur de portes et
  intégration de `verum audit --counterfactual`.
- [Vérification → portes de sûreté](../verification/soundness-gates.md)
  — formalisation au niveau des prédicats à travers les portes d’audit.
