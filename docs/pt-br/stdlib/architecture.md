---
sidebar_position: 4
title: arquitetura
description: "Biblioteca do Sistema de Tipos Arquitetônicos ATS-V — tipos canônicos, catálogo de 46 antipadrões, MTAC, contrafactual, adjunção, Yoneda, composição, corpus e orquestração de fase."
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/pt-br/docs/stdlib/architecture"
---

# `core.architecture` — Sistema de Tipos Arquitetônicos ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` é o lado nativo em Verum do **Sistema de Tipos
Arquitetônicos (ATS-V)**. Ele espelha as primitivas do lado do núcleo em
`crates/verum_kernel/src/arch*.rs` por meio do teste de fixação entre lados em
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, que falha na CI em caso de
qualquer divergência.

## Disciplina de reutilização em vez de invenção {#reuse-over-invention-discipline}

A extensão ATS-V intencionalmente NÃO é um sistema de tipos separado. Ela
reutiliza a superfície existente da linguagem:

1. **Um atributo tipado** — `@arch_module(...)` — reconhecido pelo
   despacho interno do compilador usando a forma genérica `identifier(args)`
   em `grammar/verum.ebnf`.
2. **Esta biblioteca** — declarações nativas em Verum de `type X is variant_list`
   e registros que espelham as primitivas do lado do núcleo.
3. **Pontes de descarga no núcleo por módulo** declaradas como axiomas
   `@kernel_discharge(<intrinsic>)` — uma por subsistema arquitetônico,
   seguindo o mesmo padrão de
   `core.verify.separation_soundness` e
   `core.verify.codegen_soundness`.

Zero novas palavras-chave; zero novas produções gramaticais; tudo reutiliza
o maquinário existente de atributos, axiomas e fixação entre lados.

## Declarações de módulo e cobertura {#module-declarations-and-coverage}

Todo módulo sob `core/` deve carregar uma declaração `@arch_module(...)`
analisada sintaticamente. A porta `pin_universal_arch_module_coverage_in_core` em
`crates/verum_kernel/tests/k_arch_v_alignment.rs` verifica atributos de módulo
e valida seus argumentos por meio do analisador de atributos de arquitetura. Um
comentário contendo o nome do atributo não é uma declaração. A porta relata
declarações ausentes ou malformadas; ela não estabelece corretude funcional
nem completude da análise arquitetônica de um módulo.

`Lifecycle.Definition` identifica uma definição, e não um teorema provado.
Não adicione rótulos de teorema, invariantes preservados ou testemunhas de prova
apenas para satisfazer a cobertura. Adicione somente as restrições e evidências
que o módulo realmente fornece. Em particular, um campo `requires` ou `exposes`
omitido não impõe restrição de autoria, enquanto uma lista explicitamente vazia
restringe essa superfície a ser vazia. Um valor inferido ou padrão não é
evidência de intenção de autoria.

O vocabulário tipado é compartilhado com `core.architecture.types`. Uma declaração
ainda deve ser interpretada em conjunto com as operações resolvidas pelo compilador,
as entradas de análise disponíveis e quaisquer evidências verificadas de forma
independente. Consulte
[arquitetura inferida e fixada](../architecture-types/ats-v2-direction.md)
para os papéis separados de declarações, dependências inferidas e obrigações de
prova.

## Elenco de módulos {#module-roster}

| Arquivo | O que fornece |
|---|---|
| `types.vr` | Primitivas canônicas — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, além dos tipos da especificação de arquitetura CVE (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Catálogo de 46 padrões — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, auxiliares puros e 20 pontes de descarga no núcleo |
| `mtac.vr` | Cálculo Arquitetônico Modal-Temporal — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` e elenco canônico de 5 observadores |
| `adjunction.vr` | Analisador de adjunções para refatoração — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Raciocínio contrafactual não destrutivo — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Verificador de equivalência de Yoneda — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Superfície do orquestrador da fase de compilação ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Invariantes entre cogs — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` e 4 verificações de linha de base |
| `composition.vr` | Composição tipada `A ⊗ B` — `CompositionResult` e fixação de associatividade |
| `parse.vr` | Tipo de erro do analisador de `@arch_module(...)` — `ArchParseError` (5 variantes) e fixação do elenco canônico de 13 campos (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Nomes de capacidades personalizadas registrados (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Raiz do módulo e reexportações |

## Primitivas canônicas (`types.vr`) {#canonical-primitives-types-vr}

Cada variante abaixo é declarada em `core/architecture/types.vr`. Uma
capacidade especifica as operações que um cog pode executar em um recurso etiquetado.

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
    | CustomCapability(Text);   // registrado em capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // padrão em @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fundacional — a maioria dos módulos vive aqui
    | LCls
    | LClsTop
    | LAbs;

// Nove estágios de ciclo de vida; a maioria carrega um Text de justificativa ou lista de condições.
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

Um cabeçalho de módulo pode descrever definições sem afirmar uma prova. Por
exemplo, o módulo de códigos de erro do Windows declara:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Elenco de antipadrões (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 antipadrões canônicos organizados em cinco faixas, cada um carregando uma
string de código estável `ATS-V-AP-NNN` retornada por `anti_pattern_code_str`:

- **AP-001..010** — núcleo de capacidades e composição (ex.: `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — extensões de fronteira, ciclo de vida e ontologia de capacidades (ex.: `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — ramos modais-temporais de MTAC (ex.: `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — faixa de higiene de articulação CVE (ex.: `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — faixa de honestidade de prova e combate a reward-hacking (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Cada `AntiPatternViolation` carrega `code`, `severity`, `summary`,
`human_message` e `auto_fix_suggestion: Maybe<Text>`, enquanto
`DiagnosticContext` fornece `cog_name` e `parent_module`.

```verum
public type Severity is
    | Error     // erro rígido — falha auditorias estritas
    | Warning   // não bloqueante — padrão do modo suave
    | Hint;     // melhoria consultiva
```

## Cálculo Arquitetônico Modal-Temporal (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

O MTAC formaliza a evolução temporal e por ramificação de decisões de
formas arquitetônicas usando `TimePoint`, `Decision`, `Observer`,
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

## Raciocínio contrafactual (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Análise não destrutiva de tipo "e se" sobre métricas arquitetônicas:
"esta refatoração preservaria o invariante X se escolhêssemos uma decisão
alternativa?". Ambas as decisões permanecem formas tipadas; o motor computa
métricas comparativas sem mutar os registros de origem.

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

`overall_stable` é verdadeiro se, e somente se, `invariant_evaluations` for
não vazio e toda avaliação tiver o status `InvariantStatus.HoldsBoth`.

## Analisador de adjunções (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modela refatorações arquitetônicas como pares de funtores adjuntos
`F: Old → New ⊣ G: New → Old`, reconhecendo quatro adjunções canônicas
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) além de `CustomAdjunction(Text)`. A análise produz
um `AdjunctionAnalysis` com veredito `Accepted`, `BrokenAdjointPair`,
`PreservationFailure` ou `GainClaimFailure`, e compõe sequências por meio de
`RefactoringChain` / `ChainAnalysis`.

## Verificador de equivalência de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` é um registro que resume a concordância entre observadores no
elenco canônico de cinco observadores (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Duas formas arquitetônicas são equivalentes segundo Yoneda se, e somente se,
`agreements` for não vazio e todo observador canônico projetar `AgreementStatus.Agree`.
Inspecione `agreements` diretamente para ver a `ShapeObservation` base e
alternativa de cada observador e identificar qualquer observador discordante;
`disagreement_count` resume o número de entradas `Disagree`.

## Composição (`composition.vr`) {#composition-composition-vr}

A composição tipada `A ⊗ B` produz `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) e está
sujeita à fixação de associatividade `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` para toda
tripla compatível aos pares.

## Invariantes de corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Invariantes entre cogs valem em todo o grafo de dependências, e não apenas em
um único módulo. As quatro verificações canônicas de `CorpusInvariant` são:

- `NoCircularDependencies` — o grafo de composição é acíclico entre todos os cogs.
- `FoundationConsistency` — todos os cogs compartilham uma fundação, ou pares entre fundações distintas declaram um `@framework(bridge_corpus, ...)` explícito.
- `NoLAbsClaim` — nenhum cog declara `MsfsStratum.LAbs`.
- `CapabilityClosure` — toda capacidade requerida é exposta por um cog produtor ou registrada com `transfers_privilege: true` em `capability_ontology`.

Cada `CorpusViolation` carrega `kind`, `summary`, `human_message` e
`affected_cogs`.

## Orquestrador de fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` espelha `verum_kernel::arch_phase`, que executa
entre a inferência de tipos e a geração de código VBC (conectado em
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). A superfície do lado Verum
expõe `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, auxiliares puros de sustentação e agregação
(`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`) e a ponte
`@kernel_discharge("kernel_arch_phase_orchestrator")` respaldada por
`verum_kernel::arch_phase::run_arch_phase`.

## Status {#status}

| Arquivo | Status |
|---|---|
| `mod.vr` | **não documentado** — raiz do módulo e reexportações |
| `types.vr` | **não verificado** — primitivas canônicas — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **não verificado** — catálogo de 46 padrões e pontes — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **não verificado** — primitivas e auxiliares MTAC — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **não verificado** — métricas contrafactuais e relatório — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **não verificado** — analisador e cadeia de refatoração — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **não verificado** — verificador e elenco de observadores — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **somente regressão** — composição `⊗` e fixação de associatividade — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **somente regressão** — 4 invariantes de linha de base — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **somente regressão** — superfície do orquestrador — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **somente regressão** — erro do analisador e fixação do elenco de 13 campos — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **não verificado** — registro de capacidades personalizadas — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Alinhamento entre lados {#cross-side-alignment}

As primitivas do lado do núcleo residem em `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` é a fixação entre
lados: qualquer divergência (uma nova variante de um lado, um campo renomeado do outro
ou uma incompatibilidade na faixa de severidade) falha na CI antes da mesclagem.

Isso segue a mesma disciplina de alinhamento de
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — uma única fonte de verdade canônica no
lado do núcleo, uma projeção nativa em Verum no lado da biblioteca e um
teste de fixação falhando em caso de divergência.
