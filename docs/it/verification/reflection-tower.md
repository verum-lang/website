---
sidebar_position: 9
title: "Torre di riflessione — diagnostica strutturale"
description: "Ispeziona i footprint dichiarati degli universi e i campioni finiti di riflessione con verum audit --reflection-tower senza scambiarli per prove matematiche verificate."
slug: "/it/docs/verification/reflection-tower"
locale: "it"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Torre di riflessione {#reflection-tower}

`verum audit --reflection-tower` ispeziona i footprint dichiarati delle regole
del kernel, quattro descrittori nominali degli stadi di riflessione e campioni
scalari finiti sugli indici di universo. **Non** esegue il replay di una prova
di consistenza, della stabilizzazione della meta-classificazione, di un limite
cardinale o di uno strato assoluto vuoto. Il suo `proof_status` è sempre
`structural_only` e `load_bearing` è sempre `false`, anche quando ogni
diagnostica strutturale osservata è soddisfatta.

:::caution{title="Termina sempre con codice diverso da zero come gate di prova"}
Poiché questo audit non esegue il replay di alcun teorema matematico,
`verum audit --reflection-tower` termina con stato `1` dopo aver scritto
`target/audit-reports/reflection-tower.json`. Diagnostiche strutturali positive
non possono trasformare un rapporto `structural_only` in un gate di prova
superato.
:::

Questa distinzione stabilisce come utilizzare il rapporto. Esso mette in luce
derive nei metadati, violazioni del tetto di footprint e regressioni nei
calcoli scalari campionati. Non può stabilire un teorema universale a partire da
un insieme finito di indici, trasformare una citazione bibliografica in una
prova né aggirare i teoremi di incompletezza di Gödel.

## Avvio rapido {#quick-start}

Modella il percorso limitato di stabilità al punto fisso tracciato attraverso gli stadi della torre di riflessione:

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

## Invocazione del comando {#command-invocation}

```bash
# Tabella diagnostica leggibile (scrive anche il report JSON)
verum audit --reflection-tower

# JSON schema v4 leggibile da macchina su stdout (scrive anche il report JSON)
verum audit --reflection-tower --format json
```

Entrambe le modalità scrivono l'intero payload JSON con `schema_version: 4` in
`target/audit-reports/reflection-tower.json` relativamente alla directory del
manifest di progetto, emettono il report formattato su stdout e quindi
terminano con stato diverso da zero insieme a una diagnostica che punta a
quel percorso di report.

## Cosa descrivono i quattro stadi {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` conserva quattro descrittori
di stadio con nome in ordine canonico, ciascuno abbinato a un tag storico
`MsfsCitation` e a un percorso nel corpus:

| Costruttore | Nome stadio | Tag stadio | Tag citazione | Dati strutturali ispezionati | Ciò che non è stabilito |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Assiomi ZFC dichiarati per singola regola e footprint dei cardinali inaccessibili (`kernel_meta_soundness_holds()`). | Che le regole del kernel siano derivabili o semanticamente corrette da tali assunzioni. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Riutilizza il flag di footprint di base insieme ai descrittori degli indici campionati (`k ∈ {0, 1, 2, 3, 7, 42}`) e a un percorso finito di stabilità (`k ∈ 0..=10`). | Stabilizzazione a ogni indice di universo o equivalenza categoriale delle teorie sottostanti. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Confronta `max_inaccessible_required()` nel registro delle 7 regole con il tetto configurato (`<= 3`). | Un teorema di consistenza relativa per un'intera torre riflessiva. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Registra il flag costante al contorno del modello (`true`) e il percorso storico di citazione. | Inesistenza di un oggetto matematico che soddisfi l'enunciato sorgente. |

Nomi storici dell'API come `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` e campi contenenti `discharge` sono mantenuti per
compatibilità con i consumer. I loro valori booleani sono osservazioni scalari,
non abitanti delle proposizioni nominate dal modello. I campi autorevoli
`proof_status: "structural_only"` e `discharges: false` li accompagnano
esplicitamente su ogni voce di stadio e di campione.

## Indici campionati e percorso finito di stabilità {#sampled-indices-and-finite-stability-walk}

Quando `build_tower_report()` costruisce un `ReflectionTowerReport`, valuta
`discharge_at_universe_index(k)` in sei indici di universo riproducibili:
`k ∈ {0, 1, 2, 3, 7, 42}`.

Per ciascun indice campionato `k`:

1. `synthesize_witness(k)` costruisce un `ConstructiveMetaStabilisationWitness` con
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` e
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` valuta due diagnostiche scalari:
   `kernel_truncate_to_level(k, 0)` e
   `kernel_straightening_equivalence(k)`.
3. Per `k = 0`, `diagnostic_holds` è uguale a `base_discharges()`. Per `k >= 1`,
   `diagnostic_holds` richiede che i flag del testimone ed entrambe le decisioni
   degli intrinseci siano soddisfatti.

In parallelo, `walk_stability_up_to(10)` confronta gli indici `k = 1..=10` con
il descrittore `k = 1` per verificare se i flag scalari rimangano invarianti
su quell'intervallo finito.

## Sotto-blocco incorporato `base_footprint` {#embedded-basefootprint-sub-block}

Il report JSON incorpora il footprint dichiarato delle 7 regole `KernelRuleId`
da `verum_kernel::zfc_self_recognition` sotto `base_footprint`:

| Regola (`KernelRuleId`) | Assiomi ZFC dichiarati | Inaccessibili dichiarati |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

Su tutte e sette le regole, l'unione copre sei dei nove assiomi ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`)
e due livelli inaccessibili (`κ_1`, `κ_2`), dando
`max_inaccessible_required: 2` (entro il tetto `3`).

## Esempio di output in testo semplice {#sample-plain-text-output}

L'esecuzione di `verum audit --reflection-tower` stampa la tabella degli stadi,
le osservazioni numeriche campionate, i conteggi riepilogativi e il percorso
del report:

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

Nota la separazione deliberata nella riga di riepilogo: tutti e quattro gli
stadi e tutti e sei i campioni riportano `✓ yes` per le rispettive diagnostiche
strutturali, mentre `Stages discharged: 0/4` e `Constructive discharges held: 0/6`
confermano zero prove sottoposte a replay.

## Schema JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` scrive il seguente schema sia su
stdout sia in `target/audit-reports/reflection-tower.json`:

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

### Riferimento dei campi dello schema {#schema-field-reference}

| Campo | Valore / Tipo | Significato |
|---|---|---|
| `schema_version` | `4` | Versione corrente dello schema del report. |
| `discipline` | `"reflection_structure_inspection"` | Identifica la disciplina di audit. |
| `proof_status` | `"structural_only"` | Nessuna prova matematica è stata sottoposta a replay da questo audit. |
| `load_bearing` | `false` | Le diagnostiche strutturali non soddisfano gli obblighi di prova dichiarati. |
| `structurally_consistent` | `bool` | `true` se e solo se tutte e quattro le diagnostiche di stadio sono soddisfatte, tutti e sei gli indici campionati sono soddisfatti e `walk_stability_up_to(10)` non segnala divergenze. |
| `structurally_positive_stage_count` | `0..=4` | Numero di stadi con `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Numero di indici campionati con `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Conteggio degli stadi con prova soddisfatta; mai un alias per `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Conteggio dei campioni con prova soddisfatta; mai un alias per `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Massimo indice inaccessibile dichiarato in `KernelRuleId::full_list()`. |
| `stages[]` | array di 4 oggetti | Ciascuno contiene `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` e `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | array di 6 oggetti | Flag del testimone per singolo indice (`0, 1, 2, 3, 7, 42`), booleani degli intrinseci, `diagnostic_holds`, `proof_status: "structural_only"` e `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Indica se l'unione di tutti e 7 i footprint dichiarati delle regole resta entro ZFC + 2 inaccessibili. |
| `base_footprint.rules[]` | array di 7 oggetti | Elenco degli assiomi ZFC per regola, elenco degli inaccessibili, citazione e controllo del tetto. |

## Esempi svolti di interpretazione {#worked-interpretation-examples}

### 1. Distinguere la coerenza strutturale dal soddisfacimento delle prove in CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Una pipeline CI che ispeziona `target/audit-reports/reflection-tower.json`
deve leggere la salute strutturale e l'autorità di prova da campi separati:

- `structurally_consistent == true` e
  `base_footprint.declared_footprint_within_ceiling == true` confermano che il
  footprint dichiarato delle 7 regole resta entro `ZFC + 2·κ`, il confronto del
  tetto `max_inaccessible_required <= 3` è soddisfatto e i sei indici campionati
  più il percorso di stabilità `0..=10` restano internamente coerenti.
- `proof_status == "structural_only"`, `load_bearing == false` e
  `discharged_stage_count == 0` confermano che il codice di uscita `1` è atteso
  per un gate di ammissione delle prove: nessun teorema di riflessione è stato
  dimostrato eseguendo questo comando.

### 2. Diagnosticare una violazione del tetto di footprint o una regressione degli intrinseci {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Se `structurally_consistent` diventa `false`, ispeziona il report dall'alto verso
il basso:

1. Controlla `base_footprint.declared_footprint_within_ceiling` e ciascuna voce
   in `base_footprint.rules[]`. Una nuova regola che superi il tetto `ZFC + 2·κ`
   porta `REF^0` (`base_discharges()`) e `REF^≥1` a `diagnostic_holds: false`.
2. Controlla `max_inaccessible_required`. Il superamento di `3` porta `REF^ω`
   (`omega_bounded_discharges()`) a `diagnostic_holds: false`.
3. Controlla `constructive_discharges_at_sampled_indices[]` per verificare la
   presenza di `kernel_truncate_to_level_holds: false` o
   `kernel_straightening_equivalence_holds: false`, che indicano una modifica in
   `verum_kernel::intrinsic_dispatch` anziché una violazione di footprint.

### 3. Perché `k = 0` ha `b_* = false` mentre `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

Per `k = 0`, i flag del testimone `b_pi_inf_inf_plus_1_equivalent` e
`b_universe_ascent_with_theory_idempotence` sono `false` per costruzione perché
la convenzione del descrittore abilita il ramo a indice positivo solo per `k >= 1`.
La riga `k = 0` riporta comunque `diagnostic_holds: true` quando
`base_discharges()` è soddisfatto.

## Confine di fiducia {#trust-boundary}

`VerificationVerdict::StructuralOnly` impedisce all'aggregazione degli audit
(come `verum audit --bundle`) di promuovere diagnostiche strutturali positive
a prove soddisfatte. Un certificato nativo accettato per qualche enunciato non
correlato non può soddisfare questi rimanenti obblighi di riflessione.

Per stabilire una qualsiasi delle affermazioni matematiche nominate, fornisci il
suo enunciato formale esatto, tutte le assunzioni e un termine di prova
verificato rispetto a tale enunciato. Il percorso di prova nativo esegue il
replay dei giudizi chiusi usando i verificatori a sostituzione e a
normalizzazione in `verum_proof`. La certificazione a livello sorgente richiede
inoltre un'elaborazione fedele della dichiarazione sorgente selezionata. Nessun
percorso deriva un metateorema esterno dai flag del modello di riflessione.

Il modello diagnostico risiede in `crates/verum_kernel/src/reflection_tower.rs`
(che consuma `crates/verum_kernel/src/zfc_self_recognition.rs`); la
serializzazione CLI, l'emissione del report e il comportamento di uscita
risiedono in `crates/verum_cli/src/commands/audit.rs`.

## Documentazione correlata {#related-documentation}

- [Audit di onestà delle prove](./proof-honesty.md): forma dei corpi di prova e inventari delle evidenze.
- [Esportazione delle prove](./proof-export.md): corrispondenza dei sorgenti e confini dei certificati.
- [Kernel fidato](./trusted-kernel.md): registro dei footprint delle 7 regole di Strato C e predicato di meta-correttezza.
- [Mappa dei moduli del kernel](./kernel-module-map.md): superfici distinte di verifica e di audit.
- [Protocollo di audit](../architecture-types/audit-protocol.md): interpretazione dei report per singolo gate.
