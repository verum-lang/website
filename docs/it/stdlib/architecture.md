---
sidebar_position: 4
title: architecture
description: "Libreria dell'Architectural Type System ATS-V — tipi canonici, catalogo di 46 anti-pattern, MTAC, ragionamento controfattuale, aggiunzione, Yoneda, composizione, corpus e orchestrazione delle fasi."
status: regression-only
locale: "it"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/it/docs/stdlib/architecture"
---

# `core.architecture` — Architectural Type System ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` è il lato nativo Verum dell'**Architectural
Type System (ATS-V)**. Rispecchia le primitive lato kernel in
`crates/verum_kernel/src/arch*.rs` tramite il test di allineamento tra
i due lati in `crates/verum_kernel/tests/k_arch_v_alignment.rs`, che fa
fallire la CI a ogni scostamento.

## Disciplina del riutilizzo rispetto all'invenzione {#reuse-over-invention-discipline}

L'estensione ATS-V NON è intenzionalmente un sistema di tipi separato. Essa
riutilizza la superficie linguistica esistente:

1. **Un solo attributo tipizzato** — `@arch_module(...)` — riconosciuto dal
   dispatch interno al compilatore mediante la forma generica `identifier(args)`
   in `grammar/verum.ebnf`.
2. **Questa libreria** — dichiarazioni native Verum `type X is variant_list` e
   record che rispecchiano le primitive lato kernel.
3. **Ponti di scarico verso il kernel per modulo** dichiarati come assiomi
   `@kernel_discharge(<intrinsic>)` — uno per ciascun sottosistema architetturale,
   seguendo lo stesso schema di `core.verify.separation_soundness` e
   `core.verify.codegen_soundness`.

Zero nuove parole chiave; zero nuove produzioni grammaticali; tutto riutilizza
i meccanismi esistenti di attributi, assiomi e allineamento tra i due lati.

## Dichiarazioni dei moduli e copertura {#module-declarations-and-coverage}

Ogni modulo sotto `core/` deve recare una dichiarazione `@arch_module(...)`
analizzata dal parser. Il controllo `pin_universal_arch_module_coverage_in_core`
in `crates/verum_kernel/tests/k_arch_v_alignment.rs` verifica gli attributi
dei moduli e ne valida gli argomenti tramite il parser degli attributi architetturali.
Un commento che contenga il nome dell'attributo non costituisce una dichiarazione.
Il controllo segnala le dichiarazioni mancanti o malformate; non stabilisce la
correttezza funzionale né la completezza dell'analisi architetturale di un modulo.

`Lifecycle.Definition` identifica una definizione anziché un teorema dimostrato.
Non aggiungere etichette di teoremi, invarianti preservati o testimoni di prova
al solo scopo di soddisfare la copertura. Aggiungi soltanto i vincoli e le evidenze
che il modulo fornisce effettivamente. In particolare, un campo `requires` o
`exposes` omesso non impone alcun vincolo esplicito, mentre una lista esplicitamente
vuota vincola tale superficie a essere vuota. Un valore inferito o predefinito non
costituisce prova di intento esplicito dell'autore.

Il vocabolario tipizzato è condiviso con `core.architecture.types`. Una
dichiarazione deve comunque essere interpretata insieme alle operazioni risolte
dal compilatore, agli input di analisi disponibili e a eventuali evidenze
verificate in modo indipendente. Vedi
[architettura inferita e fissata](../architecture-types/ats-v2-direction.md)
per i ruoli distinti di dichiarazioni, dipendenze inferite e obblighi di prova.

## Elenco dei moduli {#module-roster}

| File | Cosa fornisce |
|---|---|
| `types.vr` | Primitive canoniche — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, oltre ai tipi della specifica dell'architettura CVE (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Catalogo a 46 pattern — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, helper puri e 20 ponti `@kernel_discharge` |
| `mtac.vr` | Calcolo Architetturale Modale-Temporale — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` ed elenco canonico dei 5 osservatori |
| `adjunction.vr` | Analizzatore di aggiunzioni per il refactoring — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Ragionamento controfattuale non distruttivo — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Verificatore di equivalenza di Yoneda — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Superficie dell'orchestratore della fase di compilazione ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Invarianti tra cog — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` e 4 controlli di base |
| `composition.vr` | Composizione tipizzata `A ⊗ B` — `CompositionResult` e vincolo di associatività |
| `parse.vr` | Tipo di errore del parser `@arch_module(...)` — `ArchParseError` (5 varianti) e vincolo sull'elenco canonico a 13 campi (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Nomi registrati di capability personalizzate (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Radice del modulo e riesportazioni |

## Primitive canoniche (`types.vr`) {#canonical-primitives-types-vr}

Ogni variante sottostante è dichiarata in `core/architecture/types.vr`. Una
capability specifica le operazioni che un cog può eseguire su una risorsa etichettata.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // registrata in capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // predefinita in @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fondazionale — la maggior parte dei moduli risiede qui
    | LCls
    | LClsTop
    | LAbs;

// Nove fasi del ciclo di vita; la maggior parte porta un Text di giustificazione o una lista di condizioni.
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Un'intestazione di modulo può descrivere definizioni senza asserire una prova. Per
esempio, il modulo dei codici di errore Windows dichiara:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Catalogo degli anti-pattern (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 anti-pattern canonici organizzati in cinque fasce, ciascuno contrassegnato da
una stringa di codice stabile `ATS-V-AP-NNN` restituita da `anti_pattern_code_str`:

- **AP-001..010** — nucleo di capability e composizione (es. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — estensioni di confine, ciclo di vita e ontologia delle capability (es. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — rami modali-temporali MTAC (es. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — fascia di igiene dell'articolazione CVE (es. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — fascia di onestà delle prove e anti-reward-hacking (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Ogni `AntiPatternViolation` trasporta `code`, `severity`, `summary`,
`human_message` e `auto_fix_suggestion: Maybe<Text>`, mentre
`DiagnosticContext` fornisce `cog_name` e `parent_module`.

```verum
public type Severity is
    | Error     // errore bloccante — fa fallire gli audit rigorosi
    | Warning   // non bloccante — predefinito in modalità soft
    | Hint;     // suggerimento migliorativo
```

## Calcolo Architetturale Modale-Temporale (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC formalizza l'evoluzione temporale e con diramazioni decisionali delle
forme architetturali utilizzando `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair` e `AdjunctionWitness`:

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Ragionamento controfattuale (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Analisi «what if» non distruttiva sulle metriche architetturali:
«questo refactoring preserverebbe l'invariante X se scegliessimo una decisione
alternativa?». Entrambe le decisioni restano forme tipizzate; il motore calcola
metriche comparative senza mutare i registri sorgente.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` vale sse `invariant_evaluations` non è vuota e
ogni valutazione ha stato `InvariantStatus.HoldsBoth`.

## Analizzatore di aggiunzioni (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modella i refactoring architetturali come coppie di funtori aggiunti
`F: Old → New ⊣ G: New → Old`, riconoscendo quattro aggiunzioni canoniche
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) più `CustomAdjunction(Text)`. L'analisi produce
un `AdjunctionAnalysis` con verdetto `Accepted`, `BrokenAdjointPair`,
`PreservationFailure` o `GainClaimFailure`, e compone sequenze tramite
`RefactoringChain` / `ChainAnalysis`.

## Verificatore di equivalenza di Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` è un record che riassume l'accordo degli osservatori lungo
l'elenco canonico dei cinque osservatori (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Due forme architetturali sono Yoneda-equivalenti sse `agreements` non è
vuota e ogni osservatore canonico proietta `AgreementStatus.Agree`.
Ispeziona direttamente `agreements` per vedere le `ShapeObservation` base e
alternativa di ciascun osservatore e individuare qualsiasi osservatore in
disaccordo; `disagreement_count` riassume il numero di voci `Disagree`.

## Composizione (`composition.vr`) {#composition-composition-vr}

La composizione tipizzata `A ⊗ B` produce `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) ed è
soggetta al vincolo di associatività `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` per ogni
terna compatibile a coppie.

## Invarianti di corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Gli invarianti tra cog valgono sull'intero grafo delle dipendenze anziché su
un singolo modulo. I quattro controlli canonici di `CorpusInvariant` sono:

- `NoCircularDependencies` — il grafo di composizione è aciclico su tutti i cog.
- `FoundationConsistency` — tutti i cog condividono la stessa fondazione, oppure le coppie tra fondazioni diverse dichiarano esplicitamente un `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` — nessun cog dichiara `MsfsStratum.LAbs`.
- `CapabilityClosure` — ogni capability richiesta è esposta da un cog produttore oppure registrata con `transfers_privilege: true` in `capability_ontology`.

Ogni `CorpusViolation` trasporta `kind`, `summary`, `human_message` e
`affected_cogs`.

## Orchestratore di fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` rispecchia `verum_kernel::arch_phase`, che viene eseguito
tra l'inferenza dei tipi e la generazione di codice VBC (collegato in
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). La superficie lato Verum
espone `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, gli helper puri di verifica portante e aggregazione
(`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`) e il ponte
`@kernel_discharge("kernel_arch_phase_orchestrator")` supportato da
`verum_kernel::arch_phase::run_arch_phase`.

## Stato {#status}

| File | Stato |
|---|---|
| `mod.vr` | **non documentato** — radice del modulo e riesportazioni |
| `types.vr` | **non verificato** — primitive canoniche — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **non verificato** — catalogo a 46 pattern e ponti — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **non verificato** — primitive MTAC ed helper — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **non verificato** — metriche controfattuali e report — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **non verificato** — analizzatore e catena di refactoring — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **non verificato** — verificatore ed elenco degli osservatori — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **solo regressione** — composizione `⊗` e vincolo di associatività — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **solo regressione** — 4 invarianti di base — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **solo regressione** — superficie dell'orchestratore — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **solo regressione** — errore del parser e vincolo dell'elenco a 13 campi — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **non verificato** — registro delle capability personalizzate — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Allineamento tra i due lati {#cross-side-alignment}

Le primitive lato kernel risiedono in `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` è il vincolo tra i due
lati: qualsiasi scostamento (una nuova variante su un lato, un campo rinominato
sull'altro o una discrepanza nelle fasce di severità) fa fallire la CI prima
del merge.

Questo segue la stessa disciplina di allineamento di
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — un'unica fonte di verità canonica sul lato
kernel, una proiezione nativa Verum sul lato libreria e un test di
allineamento che fallisce in caso di scostamento.
