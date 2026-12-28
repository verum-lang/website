---
sidebar_position: 11
title: "Motore di ragionamento controfattuale"
description: "Ragionamento non distruttivo «what if?» sulle Shape architetturali: confronta decisioni di base e alternative attraverso 11 metriche di riferimento e quattro verdetti relazionali InvariantStatus."
slug: "/it/docs/architecture-types/counterfactual"
locale: "it"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Motore di ragionamento controfattuale {#counterfactual-reasoning-engine}

ATS-V include un **valutatore controfattuale non distruttivo** — un
motore di ragionamento che valuta la forma architetturale di un cog
sotto una decisione di base e una decisione alternativa senza modificare
alcun codice sorgente, senza cambiare implementazione e senza
interferire con la build in esecuzione.

Entrambe le decisioni restano dati puri (`Shape` sul lato kernel,
`ModuleShape` sul lato Verum). Il motore è implementato in
`crates/verum_kernel/src/arch_counterfactual.rs`, rispecchiato in
`core/architecture/counterfactual.vr` ed esercitato dal gate di audit
`verum audit --counterfactual`, che scrive
`target/audit-reports/counterfactual.json`.

Questa pagina documenta il verdetto a quattro rami del motore, i suoi
cataloghi canonici di proposizioni e metriche, lo schema
`CounterfactualReport`, il contratto di solidità per invarianti vuoti e
la batteria di audit predefinita.

## 1. Casi d'uso motivanti {#1-the-motivating-use-cases}

Tre domande architetturali concrete a cui il motore risponde.

### 1.1 *"Questo invariante è fragile?"* {#1-1-is-this-invariant-fragile}

Un cog dichiara invarianti di stabilità in una `CounterfactualPair` —
ad esempio, che le sue fondamenta restino invariate (`FoundationStable`)
e che le capability esposte rimangano intatte (`PublicApiUnchanged`)
quando si passa da una decisione di backend (`use_pgsql`) a
un'alternativa (`use_sqlite`).

Il motore valuta ogni `ArchProposition` dichiarato su entrambe
`(base_shape, alt_shape)`, classifica ciascun risultato in uno dei
quattro rami `InvariantStatus` e segnala se `overall_stable` è
soddisfatto.

### 1.2 *"Quali metriche cambiano sotto una decisione alternativa?"* {#1-2-what-metrics-shift-under-an-alternative-decision}

Prima di impegnarsi in una modifica di storage, rete o framework,
l'ingegnere costruisce la shape alternativa e la confronta con la shape
di base rispetto al catalogo baseline a 11 metriche `ArchMetric`. Il
motore proietta ciascuna metrica su entrambe le shape, segnala ogni
voce con `diverges: true` e conta `diverging_metric_count` senza
istanziare alcuna delle due implementazioni.

### 1.3 *"Il valutatore controfattuale stesso rimane attivo?"* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Un revisore scettico si chiede se il gate controfattuale possa
collassare silenziosamente verdetti distinti in un unico ramo positivo.
Il gate `verum audit --counterfactual` esegue una batteria di solidità
a cinque voci che esercita tutti e quattro i rami di `InvariantStatus`
(`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`). Se
l'instradamento dei rami nel motore del kernel dovesse deviare, almeno
una voce fallirebbe il proprio pin e il gate uscirebbe con codice non
zero.

## 2. Il verdetto a quattro rami {#2-the-four-arm-verdict}

Per ogni invariante di stabilità valutato su `(base_shape, alt_shape)`,
il motore emette una delle quattro varianti di `InvariantStatus`:

| Verdetto | Tag diagnostico | Significato |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | La proposizione vale sia sotto la shape di base sia sotto quella alternativa. È l'**unico** ramo che soddisfa la stabilità controfattuale (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | La proposizione vale solo sotto la shape di base e si rompe sotto quella alternativa — l'architettura è fragile rispetto allo scambio. |
| **`HoldsAltOnly`** | `holds_alt_only` | La proposizione vale solo sotto la shape alternativa e non sotto quella di base — il passaggio introdurrebbe la proprietà, quindi è dipendente dalla decisione anziché stabile. |
| **`HoldsNeither`** | `holds_neither` | La proposizione fallisce sotto entrambe le shape, oppure un invariante relazionale (`FoundationStable` / `PublicApiUnchanged`) diverge tra base e alternativa. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

La stabilità è strettamente relazionale: `overall_stable` è `true` se e
solo se `invariant_evaluations` non è vuoto e **ogni** voce viene
valutata come `HoldsBoth`. Il pin di solidità
`invariant_status_uniqueness_pin()` in
`core/architecture/counterfactual.vr` (rispecchiato da
`architectural_pin_only_holds_both_is_stable` in
`crates/verum_kernel/src/arch_counterfactual.rs`) garantisce che
`HoldsBoth` sia l'unico ramo stabile.

## 3. Tipi primitivi — `ArchProposition` e `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Il motore opera su due enum canonici più il record di input
`CounterfactualPair` proveniente da `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — invarianti simbolici {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (dichiarato in `core/architecture/mtac.vr` e
`crates/verum_kernel/src/arch_mtac.rs`) ha quattro varianti canoniche:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (tag `"has_capability"`, lato
  kernel `HasCapability { capability_tag }`): verifica se una qualsiasi
  capability in `shape.exposes` o `shape.requires` corrisponde a
  `capability_tag` tramite `capability_tag(c)` / `c.tag()`. Valutata
  indipendentemente su entrambe le shape, può quindi produrre tutti e
  quattro i rami `InvariantStatus`.
- **`FoundationStable`** (tag `"foundation_stable"`): controllo
  relazionale sulla coppia — `HoldsBoth` quando
  `base_shape.foundation == alt_shape.foundation`, altrimenti
  `HoldsNeither`.
- **`PublicApiUnchanged`** (tag `"public_api_unchanged"`): controllo
  relazionale sulla coppia — `HoldsBoth` quando
  `base_shape.exposes == alt_shape.exposes`, altrimenti
  `HoldsNeither`.
- **`CustomProposition(description)`** (tag `"custom"`, lato kernel
  `Custom { name }`): ramo di estensibilità senza valutatore
  integrato nel kernel; `proposition_holds` restituisce in modo
  conservativo `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — baseline quantitativa {#3-2-archmetric-quantitative-baseline}

`ArchMetric` proietta misurazioni numeriche o categoriche da una
`Shape` / `ModuleShape` in un `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric` sul
lato Verum; `Integer(i64)` / `Float(f64)` / `Categorical(String)` /
`Unknown` sul lato kernel).

Quando un chiamante passa una slice di metriche vuota a
`evaluate_counterfactual`, il motore esegue la **baseline canonica a 11
metriche** (`ArchMetric::baseline_set()`):

| Variante | Tag diagnostico | Proiettata da `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | Voci `Capability.Read` tra `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | Voci `Capability.Write` tra `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | Voci `Capability.Network` tra `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1` quando `shape.strict` è `true`, altrimenti `0` |

Una dodicesima variante estensibile, `CustomMetric(Text)` (lato kernel
`Custom { name }`, tag `"custom"`), proietta in `UnknownMetric` /
`MetricValue::Unknown` come hook di estensione per l'analisi
self-hosted.

Ciascun `MetricComparison` confronta `base` e `alt` utilizzando
`MetricValue::equivalent` e imposta `diverges: !base.equivalent(&alt)`.

## 4. Lo schema `CounterfactualReport` {#4-the-counterfactualreport-schema}

Ogni chiamata a `evaluate_counterfactual` restituisce un
`CounterfactualReport` (`core/architecture/counterfactual.vr` e
`crates/verum_kernel/src/arch_counterfactual.rs`):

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

Quando viene serializzato con `schema_version: 1`, un
`CounterfactualReport` presenta il seguente layout JSON (qui confrontando
una shape priva di annotazioni con una che espone
`Capability.Read(ResourceTag.Logger)`):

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

Il comando CLI `verum audit --counterfactual` scrive un involucro di
report esterno in `target/audit-reports/counterfactual.json` contenente
`schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` ed `entries` (un oggetto
per caso della batteria con `entry`, `pair_name`, `base_decision`,
`alt_decision`, `expected_status`, `observed_statuses`,
`diverging_metric_count`, `overall_stable`, `metric_comparisons`,
`invariant_evaluations`, `pin_ok` e `schema_version`).

## 5. Gestione degli invarianti vuoti {#5-empty-invariant-handling}

Quando `pair.stability_invariants` è vuoto, il motore imposta
**`overall_stable: false`** con `invariant_evaluations: []` — rifiutando
di sintetizzare un verdetto positivo di stabilità in assenza di prove.

Entrambi i lati applicano questo contratto:

- Lato kernel (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  fissato da `report_no_invariants_is_unstable_by_default`.
- Lato Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` restituisce `false` quando
  `r.invariant_evaluations.len() == 0`, fissato da
  `empty_invariants_unstable_pin()`.
- Catalogo anti-pattern: inviare una `CounterfactualPair` con una lista
  `stability_invariants` vuota attiva
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. La batteria predefinita a cinque voci {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
esegue una batteria sintetica a cinque voci rispetto alla baseline a 11
metriche (`ArchMetric::baseline_set()`) per fissare ogni ramo di
`InvariantStatus`:

| # | Voce della batteria | `pair_name` | Invariante/i | Stato atteso |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` vs `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (`exposes` vuoto vs `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (vuoto vs `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` vs vuoto) | `holds_base_only` (`HoldsBaseOnly`) |

Tutti e quattro i rami di `InvariantStatus` vengono esercitati. Ciascuna
voce verifica che lo stato osservato dal motore corrisponda a
`expected_status` (`pin_ok: true`); `load_bearing` è `true` solo quando
ogni voce nella batteria supera il pin.

## 7. Lettura di un report `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (e la sua controparte simmetrica `HoldsAltOnly`) segnala
che una proprietà architetturale dipende da quale decisione è stata
scelta:

1. Ispezionare `invariant_evaluations` nel `CounterfactualReport` per
   vedere quale `ArchProposition` ha restituito `HoldsBaseOnly` o
   `HoldsAltOnly` (portando `overall_stable` a `false`).
2. Ispezionare le voci di `metric_comparisons` con `diverges: true` e
   `diverging_metric_count` per vedere esattamente quali conteggi di
   capability, invarianti di confine, grado di composizione, strato,
   grado CVE o flag di modalità strict sono cambiati tra
   `base_decision` e `alt_decision`.
3. Decidere se la dipendenza è intenzionale:
   - **Intenzionale** — la capability o la superficie API appartiene
     realmente a un solo ramo; mantenere la decisione esplicita nel
     registro architetturale.
   - **Accidentale** — allineare la shape alternativa (o restringere la
     superficie di capability esposte/richieste) e rivalutare finché
     ogni invariante di stabilità dichiarato non riporti `HoldsBoth`.

## 8. Scenari controfattuali personalizzati {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` esegue la batteria di solidità integrata
a cinque voci; non carica tabelle di scenari personalizzati da
`verum.toml`. I confronti controfattuali personalizzati vengono costruiti
programmaticamente rispetto al motore del kernel o rappresentati con il
mirror dei dati lato Verum:

- **Coppia singola (kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — passando `&[]` per `metrics` vengono valutate automaticamente tutte
  le 11 metriche di baseline.
- **Batch multi-alternativa (kernel):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — valuta una shape di base rispetto a una slice di coppie
  `(alt_name, alt_shape)`, restituendo un `CounterfactualReport` per
  ciascuna alternativa con `pair_name` formattato come
  `"{pair_name}::{alt_name}"`.
- **Superficie di analisi lato Verum:**
  `core.architecture.counterfactual` espone `ArchMetric`, `MetricValue`,
  `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`,
  `CounterfactualReport`, predicati su dati puri
  (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) e l'assioma ponte
  `@kernel_discharge("kernel_arch_counterfactual_engine")`
  `kernel_arch_counterfactual_engine`.

## 9. La tabella di dispatch — predicati degli invarianti {#9-the-dispatch-table-invariant-predicates}

La valutazione degli invarianti in
`crates/verum_kernel/src/arch_counterfactual.rs` effettua un dispatch
statico sulle quattro varianti di `ArchProposition` in
`evaluate_invariant` (supportata da `proposition_holds` per i predicati
per singola shape):

| Variante `ArchProposition` | Regola di valutazione in `evaluate_invariant` | Possibili esiti `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` se uguali, `HoldsNeither` se diversi |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` se uguali, `HoldsNeither` se diversi |
| `HasCapability(tag)` | `proposition_holds` controlla `exposes ∪ requires` per `c.tag() == tag` su ciascuna shape | Tutti e quattro i rami (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Nessun valutatore integrato (`proposition_holds` restituisce `false` su entrambe le shape) | `HoldsNeither` |

Sul lato Verum, `core/architecture/counterfactual.vr` fornisce helper
corrispondenti per tag su dati puri e solidità; sette sono fissati
direttamente da `pin_counterfactual_helpers_present` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` è anch'esso definito in
`core/architecture/counterfactual.vr` accanto a questi sette helper
fissati.)

## 10. Riferimenti incrociati {#10-cross-references}

- [Panoramica anti-pattern](./anti-patterns/overview.md) — catalogo
  completo di 46 pattern incluso `AP-028 CounterfactualBrittleness`.
- [Aggiunzioni](./adjunctions.md) — analizzatore complementare che
  classifica i refactoring architetturali reversibili (`F ⊣ G`).
- [MTAC](./mtac.md) — vocabolario modale-temporale che definisce
  `CounterfactualPair`, `Decision` e `ArchProposition`.
- [Protocollo di audit](./audit-protocol.md) — esecutore di gate e
  integrazione di `verum audit --counterfactual`.
- [Verifica → gate di solidità](../verification/soundness-gates.md) —
  formalizzazione a livello di predicati attraverso i gate di audit.
