---
sidebar_position: 90
title: "Operazionalizzazione — helper su dati puri e pin di solidità"
description: "Come i concetti metodologici di ATS-V vengono esposti come `public fn` sul lato Verum: ranghi di ciclo di vita, ammissibilità degli strati, sussunzione dei fondamenti, classificazioni modali, elenchi degli osservatori. Inoltre, la disciplina dei pin di solidità che intercetta le derive prima della CI."
slug: "/it/docs/architecture-types/operationalisation"
locale: "it"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Operazionalizzazione — helper su dati puri e pin di solidità {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V vive su tre livelli:

1. **Superficie dichiarativa** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … la sintassi che i cog usano per annotare sé stessi.
2. **Operazionalizzazione** — helper `public fn` nei file `.vr`
   che calcolano proprietà metodologicamente significative a partire
   dai tipi di superficie: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Scarico al kernel** — assiomi `@kernel_discharge(...)` per
   invarianti che la superficie dichiarativa non può decidere
   localmente (inferenza del flusso di capability, analisi a livello
   di corpo, verifica formale automatizzata).

Questa pagina enumera la superficie di livello 2 e i **pin di
solidità** — funzioni sul lato Verum che intercettano le derive tra
gli helper stessi.

## 1. Perché un terzo livello {#1-why-a-third-layer}

Una proprietà decidibile esclusivamente dai tipi di superficie — come
`lifecycle_rank`, un'espressione `match` con nove rami — non
appartiene a un assioma del kernel. Nascondere calcoli su dati puri
dietro FFI compromette tre aspetti:

1. **Scopribilità.** L'LSP non può completare campi che l'editor
   non è in grado di valutare. `@arch_module(lifecycle: …)` dovrebbe
   consentire all'editor di calcolare il rango in linea.
2. **Prove sul lato Verum.** I teoremi sull'ordinamento del ciclo di
   vita / sulla sussunzione dei fondamenti / ecc. richiedono predicati
   Verum, non funzioni Rust.
3. **Deriva tra i due lati.** Senza una controparte sul lato Verum
   non c'è nulla con cui confrontare — la funzione Rust diventa
   silenziosamente la fonte di verità.

Il livello di operazionalizzazione risolve questo problema: gli
helper risiedono in `.vr` accanto ai rispettivi tipi; i cog
dimostrano proprietà su di essi; il test pin incrociato confronta
entrambi i lati.

## 2. Helper esposti da `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Helper | Tipo | Scopo |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Costruttore ergonomico `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Costruttore ergonomico `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Costruttore ergonomico `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Costruttori ergonomici `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Costruttori ergonomici `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Costruttori ergonomici `Capability.Network(...)` (6 funzioni). |
| `tier_tag(t)`                          | `Tier → Text`                        | Tag stabile a singolo token per JSON di audit. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Compatibilità chiamante-chiamato — identità, appartenenza all'insieme `MultiTier`, o ponte esplicito (`Check` è incompatibile con i livelli eseguibili). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Tag di audit stabile. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Vero se e solo se `s ≠ LAbs` (chiusura al confine α di AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Tag di audit stabile. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Riflessiva + inclusioni canoniche: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Tag di audit stabile. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Glifo CVE a singolo carattere (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, più il legacy `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Poset dei ranghi per `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Vero se e solo se il ciclo di vita è `[I]` Interpretation (vietato nel corpus maturo). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Tag stabile per i tre sensi della §2.3.0 (`structural_readiness` è canonico per E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Vero se e solo se il senso è il contenuto canonico di CVE-E (solo `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Tag stabile per le varianti di substrato della §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Predefinito per le annotazioni ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Tag stabile per le varianti di ancoraggio della §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Predefinito per artefatti nativi Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Tag stabile per la soglia K nel `Purpose` dichiarato. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Tag stabile per la soglia V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Tag stabile per la soglia E (nel senso `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Scopo non specificato predefinito; i cog in modalità rigorosa `[T]` DOVREBBERO sovrascriverlo. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Tag stabile per il tipo di difetto architetturale della §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Tag stabile per il percorso di risoluzione della §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Costruttori intelligenti per classi di punto fisso con proprietà universale. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Tag stabile per la classe di punto fisso della §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Vero se e solo se `Banach`, `Tarski` o `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Costruttore predefinito (solo test); i cog di produzione DOVREBBERO fornire percorsi concreti `operator`/`fixed_point`. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Record delle dichiarazioni vuoto; i valori predefiniti sono compilati al momento dell'audit. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — numero di assi CVE presenti. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Vero se e solo se sono presenti tutti e tre gli assi. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Tag stabile (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Mappa di migrazione totale a 27 rami da `CveAxisMode³` ai glifi CVE produttivi. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Tag di audit stabile. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Ordine stretto sulla scala ν di Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Tag di audit stabile. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Schema conservativo per capability Custom non risolte. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `ModuleShape` vacuo per cog privi di `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Helper | Tipo | Scopo |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Tag di audit stabile. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Ordine parziale cronologico; `false` per coppie incomparabili. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Vero se e solo se `d.chosen` è `Maybe.Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Tag di audit stabile. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | L'elenco canonico dei 5 osservatori (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Tag di audit stabile. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Vero se e solo se `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Vero se e solo se `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Tag di audit stabile. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Uguaglianza speculare delle coppie `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Helper | Tipo | Scopo |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Codice RFC stabile `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Nome breve canonico. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Tutti i 46 codici (`AP-001`..`AP-046`) per scansioni a runtime. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Vero se e solo se `c` appartiene alla fascia di onestà delle prove (`AP-041`..`AP-046`). |
| `severity_tag(s)`                 | `Severity → Text`                | Tag di audit stabile. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Inizializzazione predefinita per il contesto fornito dal chiamante. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Helper | Tipo | Scopo |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Vero se e solo se la composizione è riuscita. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Tag di audit stabile (`composed` o `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Numero di violazioni in un risultato `Rejected`. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Helper | Tipo | Scopo |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Tag di audit stabile. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Nome breve canonico. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | I quattro invarianti di base. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Accumulatore iniziale vuoto. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Vero se e solo se `r.violations` è vuoto. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Helper | Tipo | Scopo |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Vero se e solo se nessun errore di parsing E nessuna violazione. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Accumulatore iniziale vuoto. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Vero se e solo se ogni modulo è portante. |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Somma delle violazioni su tutti i moduli. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Somma degli errori di parsing su tutti i moduli. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Conteggio dei moduli con `@arch_module(...)` esplicito. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Vero se e solo se ogni passo di composizione è riuscito. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Helper | Tipo | Scopo |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Tag di audit stabile. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | I 13 nomi di campo base fissati di `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Pin: la dimensione dell'elenco base è esattamente 13. |

`core.architecture.parse.ArchParseError` espone le 5 varianti di errore
canoniche di Verum (`UnknownField`, `InvalidValue`, `MissingRequired`,
`UnknownVariant`, `NotAnArchModuleAttribute`) e implementa `Display`, `Debug`,
`PartialEq` ed `Eq` (mentre `verum_kernel::arch_parse::ArchParseError`
aggiunge una 6ª variante solo per il kernel `DuplicateDeclaration` per
dichiarazioni o campi ripetuti).

Oltre ai 13 nomi di campo base fissati (`exposes`,
`requires`, `preserves`, `consumes`, `at_tier`, `foundation`,
`stratum`, `lifecycle`, `cve_closure_C`, `cve_closure_V_strategy`,
`cve_closure_E`, `composes_with`, `strict`),
`verum_kernel::arch_parse::parse_arch_module` accetta i campi record
`declarations` (`ShapeDeclarations`) e `cve_closure`
(`CveClosure`, equivalente ai tre campi piatti `cve_closure_*`).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Helper | Tipo | Scopo |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Tag di audit stabile (12 rami). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Tag di ramo stabile per la serializzazione senza esporre il payload interno. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Tag di audit stabile (4 rami). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Vero se e solo se il ramo è `HoldsBoth` — l'unico ramo stabile. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Stabilità aggregata — una lista vuota produce `false` (rifiuto della stabilità in assenza di evidenza). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Conta le voci dove `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Helper | Tipo | Scopo |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Tag di audit stabile (5 rami). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Tag di audit stabile. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Tag di audit stabile (4 rami). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Vero se e solo se il ramo è `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Vero se e solo se ogni voce di copertura preservata ha `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Vero se e solo se ogni voce di copertura guadagnata ha `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Vero se e solo se ogni passo è accettato E la catena non è vuota. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Helper | Tipo | Scopo |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Tag stabile del tipo di osservatore per la proiezione Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Tag di audit stabile. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Vero se e solo se ogni voce è `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Specchio di `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` è valido se e solo se non è vuoto E tutti gli accordi sono `Agree`. La chiusura AT-3 richiede inoltre l'intero elenco canonico dei 5 osservatori. |

## 3. Pin di solidità {#3-soundness-pins}

Un **pin di solidità** è una funzione sul lato Verum che asserisce
una proprietà non banale degli helper, derivabile esclusivamente dagli
helper stessi. I pin fungono da specifica eseguibile — falliscono in
modo esplicito se le implementazioni degli helper divergono dal loro
contratto, e costituiscono la base naturale per dimostrazioni più
forti a livello Verum.

### 3.1 Pin in `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// CVE-architecture spec primitives (AP-033..AP-040 closure)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — only StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — all three thresholds set
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom distinct
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — canonical smart constructors
public fn seven_configurations_closure_exhaustive() -> Bool; // 27-cell CveAxisMode³ closure
```

Ciascuno si valuta a `true` su un'implementazione corretta; il test
pin incrociato li esercita tutti.

### 3.2 Pin in `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Pin in `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 base + 8 CVE-AH + 6 proof-honesty)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Pin in `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth uniquely stable
public fn empty_invariants_unstable_pin() -> Bool;        // empty list => unstable

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted unique success
public fn empty_chain_rejected_pin() -> Bool;             // empty chain rejected

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // empty => not equivalent
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree distinct
```

## 4. Garanzia di allineamento incrociato {#4-cross-side-alignment-guarantee}

Gli helper sul lato Verum rispecchiano i calcoli sul lato Rust in
`verum_kernel::arch::*`. Una deriva rompe il type checker
architetturale, quindi [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
fissa entrambi i lati — conteggi delle varianti, stringhe dei tag,
presenza degli helper — e fa fallire la CI su qualsiasi divergenza.

## 5. Perché gli helper sono dati puri {#5-why-the-helpers-are-pure-data}

Una proprietà è *decidibile su dati puri* se la sua valutazione
richiede solo i valori dell'input — nessuno stato del kernel, nessuna
FFI, nessun solutore di verifica, nessun attraversamento dell'AST
oltre l'input stesso. Tutti gli helper precedenti soddisfano questo
requisito:

- `lifecycle_rank` effettua il pattern matching sulla variante — 9 rami, tempo costante.
- `stratum_is_admissible` effettua il pattern matching sulla variante — 4 rami.
- `foundation_directly_subsumed_by` effettua il pattern matching sulla coppia — analisi finita per casi.
- `tier_compatible_with` ha essenzialmente la stessa forma, con una scansione interna limitata `tier_list_contains`.
- `cve_closure_degree` conta i discriminanti `Maybe.Some` su un record a tre campi.
- `time_point_precedes` effettua il pattern matching sulla coppia — i futuri ramificati sono esplicitamente incomparabili.

Ciò che *non* è dato puro:

- **Inferenza del flusso di capability.** Determinare l'insieme di
  capability effettivamente esercitato dal corpo di una funzione
  richiede l'attraversamento dell'AST tipizzato. Questo rimane nel
  kernel e nella fase del compilatore ATS-V
  (`AP-001 CapabilityEscalation`).
- **Verifica degli invarianti di confine.** Stabilire se il codice
  effettivo di passaggio dei messaggi del cog preservi gli invarianti
  dichiarati è una proprietà a livello di corpo, non a livello di
  Shape.
- **Rilevamento di cicli nel grafo di composizione.** Richiede la vista
  completa del grafo dei moduli, non una singola Shape.

Questi restano assiomi `@kernel_discharge(...)`. La disciplina è la
seguente: *se* una proprietà è decidibile dai soli tipi di superficie,
diventa una `public fn`; altrimenti rimane un assioma di scarico al
kernel.

## 6. Attributi tipizzati ausiliari {#6-auxiliary-typed-attributes}

Oltre a `@arch_module(...)`, `verum_kernel::arch_parse` fornisce i
parser per quattro attributi tipizzati ausiliari che integrano il
portatore principale con annotazioni mirate e ortogonali. Tutti e
quattro usano la grammatica standard degli attributi Verum (`@name` o
`@name(...)` con `named_arg_list`) — non è stata introdotta alcuna
nuova produzione grammaticale.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Revoca il divieto `AP-004 TierMixing` per la funzione annotata. Un
ponte non elimina il costo della transizione tra livelli diversi; la
dichiara intenzionale affinché la cronaca di audit possa registrare
ogni transizione tra livelli per la revisione.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Il tipo sul lato kernel è `verum_kernel::arch::BridgeTier`; il
parser è `verum_kernel::arch_parse::parse_bridge_tier`. Un ponte
nullo (`from == to`) è analizzabile dal parser ma viene segnalato dal
checker architetturale.

### 6.2 `@deterministic` {#6-2-deterministic}

Un attributo marcatore (senza argomenti) che dichiara che una funzione
deve produrre un output identico su input identici attraverso esecuzioni,
host e domini di clock. Consumato da `AP-015 DeterministicViolation`:
le invocazioni di primitive non deterministiche (`Random`, orologio di
sistema, metadati del filesystem, rete) all'interno della funzione
marcata sollevano la violazione.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Analizzato da `verum_kernel::arch_parse::parse_deterministic`
(gli argomenti vengono rifiutati con `ArchParseError.InvalidValue`).
Il determinismo è il fondamento del replay di verifica e del testing
con simulazione deterministica.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Associa un'asserzione tipizzata del Calcolo Architetturale
Modale-Temporale a una funzione o a un cog tramite
`verum_kernel::arch_parse::parse_mtac_decision`. Ciascun
`MtacDecisionAttr` è un impegno architetturale indicizzato nel tempo,
attestato da un osservatore e tipizzato modalmente.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Tutti e quattro i campi sono obbligatori; l'omissione di uno
qualsiasi solleva `ArchParseError.MissingRequired`. Il parser
dell'attributo accetta grafie di varianti prive di parametri
(`TimePoint.Now`, tutte e cinque le varianti canoniche di `Observer`,
`ArchProposition.FoundationStable` / `PublicApiUnchanged` e tutte e
sei le modalità MAL `Necessity`, `Possibility`, `Eventually`,
`Always`, `Until`, `Counterfactual` / `CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Attributo di ambito per invarianti trasversali tra cog, analizzato da
`verum_kernel::arch_parse::parse_arch_corpus`. Laddove
`@arch_module(...)` descrive la Shape di un singolo cog,
`@arch_corpus(...)` descrive proprietà che valgono sull'intero
corpus.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

Entrambi i campi sono opzionali; i campi mancanti assumono come valore
predefinito l'elenco canonico dei 4 invarianti e nessun ponte
dichiarato. Le dichiarazioni `foundation_bridges` autorizzano la
composizione tra fondamenti diversi per le coppie nominate
(prevenendo `AP-005 FoundationDrift`).

## 7. Tag Foundation — convenzione d'uso {#7-foundation-tag-usage-convention}

L'enum `Foundation` ha sette abitanti, con `ZfcTwoInacc` come
predefinito attivo in tutto il corpus della libreria standard. Le
altre varianti hanno ruoli precisi definiti dalla metateoria:

| Tag | Quando usarlo |
|---|---|
| `Foundation.ZfcTwoInacc` | **PREDEFINITO.** Il sorgente `.vr` del cog è implementato nella metateoria standard di Verum (ZFC + 2 cardinali fortemente inaccessibili). I cog della libreria standard usano questo tag, inclusi `core/math/hott.vr` e `core/math/cubical.vr`, che espongono primitive HoTT/cubiche ma sono essi stessi implementati in ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **RISERVATO.** Per cog la cui semantica del sorgente `.vr` richiede il fondamento nominato per essere valida — ossia cog che (a) usano costrutti propri ed esclusivi di quel fondamento (ad esempio l'univalenza come uguaglianza definizionale, non come assioma), e (b) hanno predicati di raffinamento i cui valori di verità dipendono dagli assiomi propri del fondamento. Mantenuto per il grafo di sussunzione (`foundation_directly_subsumed_by`) e l'estensibilità multi-fondamento. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Per fondamenti definiti dall'utente ammessi tramite il meccanismo di registrazione `@framework(corpus, ...)`. |

**Pin architetturale (`AP-023 FoundationForgery`)**: etichettare un
cog con `Foundation.Hott` (o qualsiasi variante diversa da
`ZfcTwoInacc`) quando il sorgente `.vr` è in realtà implementato in
ZFC costituisce esso stesso un difetto. Il checker architetturale
solleva `AP-023` quando il fondamento dichiarato non corrisponde agli
assiomi citati.

Il tag `Foundation.ZfcTwoInacc` si applica quindi correttamente a
`core/math/hott.vr` (e moduli affini) perché l'implementazione è
valida in ZFC; i cog a valle che citano assiomi HoTT tramite
annotazioni `@framework(hott, "...")` non cambiano questo fatto —
aggiungono metadati di citazione per l'audit del confine fidato.

## 8. Nota sulla denominazione della variante — `Tier.Check` {#8-variant-naming-note-tier-check}

Sia `core.architecture.types.Tier` sia `verum_kernel::arch::Tier`
nominano `Check` (non `TierCheck`) il livello di esecuzione di solo
type-checking. Il parser del kernel `verum_kernel::arch_parse::parse_tier`
accetta `Tier.Check` in `@arch_module(at_tier: Tier.Check)` e rifiuta
`Tier.TierCheck` con `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`.
Il test di allineamento incrociato `pin_tier_variants_aligned` impone
che entrambi i lati mantengano l'identificatore `Check`.
