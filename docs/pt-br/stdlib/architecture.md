---
sidebar_position: 4
title: arquitetura
description: "Biblioteca do Sistema de Tipos Arquitetônicos ATS-V — primitivas canônicas, construtores inteligentes, tipos de especificação CVE, catálogo de 46 antipadrões, MTAC, contrafactual, adjunção, Yoneda, composição, corpus, ontologia de capacidades e orquestração de fase."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em todas as 11 suítes de submódulos em core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus e phase). Pontes de descarga no núcleo e paridade AOT nativa são acompanhadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/pt-br/docs/stdlib/architecture"
---

# `core.architecture` — Sistema de Tipos Arquitetônicos ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` é o lado nativo em Verum do **Sistema de Tipos
Arquitetônicos (ATS-V)**. Ele espelha as primitivas do núcleo de provas em
`crates/verum_kernel/src/arch*.rs`, mantidas alinhadas contra desvios pela
suíte de testes de alinhamento entre lados em
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Camada de anel (Ring):** Ring 5 (`domain`) em `core/rings.toml`.
- **Caminho de mount:** `core.architecture` (reexporta tipos, auxiliares
  puros e pontes de descarga no núcleo de `types`, `capability_ontology`,
  `anti_patterns`, `mtac`, `counterfactual`, `adjunction`, `yoneda`,
  `composition`, `corpus`, `phase` e `parse`).
- **Quando escolher `core.architecture` vs alternativas:** use
  `@arch_module(...)` e `core.architecture` para declarar e inspecionar
  fronteiras arquitetônicas no nível de cog, capacidades, fundamentos,
  ciclos de vida e invariantes de refatoração. Para injeção de
  dependências em tempo de execução use [`core.context`](./context.md);
  para certificados de prova e descarga de táticas use [`core.proof`](./proof.md).

## Disciplina de reutilização em vez de invenção {#reuse-over-invention-discipline}

O ATS-V não introduz um sistema de tipos separado nem novas produções
gramaticais. Ele se apoia em três mecanismos existentes de Verum:

1. **Um atributo tipado** — `@arch_module(...)` — analisado por meio da
   sintaxe padrão de argumentos de atributo em `grammar/verum.ebnf`.
2. **Esta biblioteca** — tipos soma comuns de Verum, registros e funções
   puras que espelham as primitivas do lado do núcleo.
3. **Pontes de descarga no núcleo** — axiomas `@kernel_discharge("<intrinsic>")`
   que vinculam análises estáticas não decidíveis ao núcleo de provas,
   seguindo o mesmo padrão de `core.verify.separation_soundness`
   e `core.verify.codegen_soundness`.

A disciplina de uso subestrutural (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) acopla-se ortogonalmente no local da vinculação via
`@quantity(...)` em vez de duplicar variantes de `Capability`.

## Escolhendo um submódulo ATS-V {#choosing-an-atsv-submodule}

| Necessidade | Use | Superfície principal |
| --- | --- | --- |
| Declarar capacidades de módulo, fronteiras, níveis, estratos e ciclos de vida | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Registrar capacidades personalizadas ou inspecionar o catálogo de 46 antipadrões | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Modelar evolução arquitetônica, trade-offs contrafactuais e refatorações adjuntas | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Verificar equivalência de Yoneda para cinco observadores, composição tipada `A ⊗ B` e invariantes de corpus | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Injeção de dependências em tempo de execução ou descarga formal de certificados de prova | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Início rápido {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Declarações de módulo, sintaxe de atributo e cobertura {#module-declarations-attribute-syntax-and-coverage}

### Escopo de imposição {#enforcement-scope}

- **Porta de cobertura da biblioteca padrão:** a cobertura de atestação
  `@arch_module(...)` em `core/` é completa — todo arquivo `.vr` que
  contenha um cabeçalho `module core;` ou `module core.<path>;` declara
  uma única fronteira de módulo `@arch_module(...)` válida e analisada,
  imposta continuamente pelo teste de alinhamento entre lados
  `pin_universal_arch_module_coverage_in_core` em
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **O que é excluído ou rejeitado:** arquivos sem cabeçalho `module core...;`
  não são verificados por essa porta de cobertura da stdlib. Comentários que
  mencionam `@arch_module`, atributos colocados em funções e atributos
  colocados em submódulos inline não contam como declarações no nível de
  arquivo. Atributos `@arch_module(...)` repetidos na mesma fronteira de
  módulo ou nomes de campo repetidos dentro de um único atributo são
  rejeitados como declarações duplicadas.
- **Módulos de usuário sem anotação:** durante a compilação, módulos sem
  uma declaração `@arch_module(...)` recebem
  `shape_default_for_unannotated()` e passam nas verificações de forma vacua
  em modo brando (`strict: false`).
- **Escopo da verificação:** a porta de cobertura valida a presença do
  atributo e a sintaxe dos argumentos; ela não estabelece a correção
  funcional nem a completude da análise arquitetônica de um módulo.

### Sintaxe de argumentos do atributo (`:` vs `=`) {#attribute-argument-syntax-vs}

A sintaxe canônica de `@arch_module(...)` usa argumentos nomeados separados
por dois-pontos (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

O analisador de atributos do núcleo (`crates/verum_kernel/src/arch_parse.rs`)
também aceita argumentos nomeados separados por igual (`field = value`), como:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Ambas as formas mapeiam para o mesmo despacho de analisador de 13 campos.
Argumentos posicionais sem nome de campo são sempre rejeitados com
`ArchParseError.InvalidValue`.

### Intenção autoral e `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` identifica uma definição, não um teorema provado.
Não adicione rótulos de teorema, invariantes preservados ou testemunhos de
prova apenas para satisfazer cobertura. Adicione somente as restrições e
evidências que o módulo realmente fornece. Em particular, um campo
`requires` ou `exposes` omitido registra `false` em
`ModuleShape.capability_fields` (`CapabilityFieldPresence`) e não impõe
nenhuma restrição autoral, ao passo que uma lista explicitamente vazia
(`requires: []`) registra `true` e restringe aquela superfície a ser vazia.

Uma declaração ainda deve ser interpretada em conjunto com as operações
resolvidas pelo compilador, as entradas de análise disponíveis e qualquer
evidência verificada de forma independente. Veja
[arquitetura inferida e fixada](../architecture-types/ats-v2-direction.md)
para os papéis separados de declarações, dependências inferidas e
obrigações de prova.

## Elenco de módulos {#module-roster}

| Arquivo | Papel |
| --- | --- |
| `types.vr` | Primitivas canônicas (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), construtores inteligentes `capability_*`, tipos de especificação CVE e auxiliares puros |
| `parse.vr` | Tipo de erro de análise de `@arch_module(...)` (`ArchParseError`) e o elenco canônico de 13 campos (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registro de capacidades personalizadas (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Catálogo de 46 padrões (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), auxiliares puros de elenco e pontes de descarga no núcleo |
| `mtac.vr` | Cálculo Arquitetônico Modal-Temporal (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Raciocínio contrafactual não destrutivo (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Analisador de adjunção de refatorações (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Verificador de equivalência de Yoneda (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Composição tipada `A ⊗ B` (`CompositionResult`) e ponte de associatividade |
| `corpus.vr` | Invariantes entre cogs (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Superfície do orquestrador de fase de compilação (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Raiz do módulo guarda-chuva e reexportações |

## Campos canônicos de `@arch_module` e erros do analisador (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` retorna os exatos 13 nomes de campo
aceitos dentro de `@arch_module(...)`, fixados por
`arch_module_field_count_invariant()`.

| Campo | Formato de valor aceito | Significado |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Capacidades expostas externamente pelo módulo |
| `requires` | `List<Capability>` | Capacidades exigidas de módulos pares |
| `preserves` | `List<BoundaryInvariant>` | Invariantes de fronteira respeitados entre chamadas internas |
| `consumes` | `List<Text>` | Orçamentos de recursos lineares/afins no formato `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms` ou `ns`) |
| `at_tier` | `Tier` | Nível de execução permitido (`Interp`, `Aot`, `Gpu`, `Check` ou `MultiTier([...])`) |
| `foundation` | `Foundation` | Perfil de fundamento metateórico (padrão `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Posição no espaço de módulos MSFS (padrão `MsfsStratum.LFnd`; `LAbs` é proibido) |
| `lifecycle` | `Lifecycle` | Estágio de maturação epistêmica |
| `cve_closure_C` | `Text` | Caminho de testemunho construtivo (eixo K/C de `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Passo da escada de verificação (eixo V de `CveClosure`) |
| `cve_closure_E` | `Text` | Ponto de entrada executável ou comando de auditoria (eixo E de `CveClosure`) |
| `composes_with` | `List<Text>` | Caminhos de módulos pares compostos com este cog |
| `strict` | `Bool` | Alternância de modo estrito (`true` transforma fechamento CVE ausente e avisos brandos em erros rígidos) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` expõe o enum de cinco variantes `ArchParseError`
— implementando `Display`, `Debug`, `PartialEq` e `Eq` — junto com
`arch_parse_error_tag(e: ArchParseError) -> Text`:

| Variante | `arch_parse_error_tag` | Quando é levantado |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | O nome do campo está fora do elenco de 13 campos (inclui sugestão de grafia aproximada quando disponível) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | O valor do argumento tem formato de AST incorreto ou foi passado posicionalmente |
| `MissingRequired { field: Text }` | `"missing_required"` | Um campo obrigatório foi omitido em modo estrito |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Nome de variante não reconhecido para `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier`, etc. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | A expressão passada ao analisador não é uma chamada `@arch_module(...)` |

Do lado do núcleo (`crates/verum_kernel/src/arch_parse.rs`), atributos
`@arch_module` duplicados ou nomes de campos duplicados em um único
atributo são adicionalmente rejeitados com um erro de declaração duplicada.

## Primitivas canônicas e construtores inteligentes (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Capacidades e famílias de tags {#capabilities-and-tag-families}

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
    | CustomCapability(Text);
```

Tipos de tags de apoio:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (milissegundos), `OnEvent(Text)`, com os auxiliares `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` e `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` com o fallback conservador `capability_schema_inferred_default()`.

#### Construtores inteligentes de `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Construtor | Assinatura | Valor `Capability` equivalente |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Fronteiras, fundamentos, níveis, estratos e ciclos de vida {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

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

- **Tipos auxiliares de fronteira:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) e `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Subsunção de fundamentos (`foundation_directly_subsumed_by`):** reflexiva em todas as variantes não personalizadas mais duas inclusões canônicas sem ponte — `Mltt` em `Cic` e `Hott` em `Cubical`. Pares entre paradigmas distintos (como `ZfcTwoInacc` e `Hott`) exigem um `@framework(bridge_corpus, ...)` explícito. Marcar `Foundation.Hott` ou `Foundation.Cubical` em código implementado no Verum padrão (`ZfcTwoInacc`) dispara `FoundationForgery` (`ATS-V-AP-023`).
- **Compatibilidade de níveis (`tier_compatible_with`):** reflexiva em `Interp`, `Aot` e `Gpu`, e pertinência de conjunto contra `MultiTier`. `Tier.Check` (apenas verificação de tipos) é incompatível com todo nível executável.
- **Admissibilidade de estrato (`stratum_is_admissible`):** `true` para `LFnd`, `LCls` e `LClsTop`; `false` exclusivamente para `LAbs` (reivindicar `LAbs` dispara `ATS-V-AP-011`).
- **Poset de classificação de ciclo de vida (`lifecycle_rank` e `lifecycle_cve_glyph`):**
  `Theorem` (classificação 6, `"T"`) `>` `Definition` / `Conditional` (classificação 5, `"D"` / `"C"`) `>` `Postulate` (classificação 4, `"P"`) `>` `Plan` (classificação 3, `"Plan"`) `>` `Hypothesis` (classificação 2, `"H"`) `>` `Interpretation` (classificação 1, `"I"`, rejeitado em corpora maduros por `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (classificação 0, `"✗"` / `"O"`).
- **Fechamento CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` ordena as nove estratégias de `Runtime` (0) passando por `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` até `Synthesize` (8) via `verify_strategy_rank`. `cve_closure_degree(cve)` conta os eixos preenchidos (`0..=3`), e `cve_closure_is_fully_closed(cve)` vale se e somente se todos os três eixos estiverem definidos. `CveAxisMode` (`Positive`, `Partial`, `Absent`) e `seven_configurations_closure_witness(c, v, e)` mapeiam cada tripla no espaço de configuração de 27 células para seu glifo de ciclo de vida produtivo canônico (`"[T]"`, `"[C]"`, `"[H]"` ou `"[I]"`).

### `ModuleShape` e fixações puras de solidez {#moduleshape-and-pure-soundness-pins}

`ModuleShape` é a impressão digital agregada construída a partir de
`@arch_module(...)` (`exposes`, `requires`,
`capability_fields: CapabilityFieldPresence`, `preserves`, `consumes`,
`at_tier`, `foundation`, `stratum`, `cve_closure`, `lifecycle`,
`composes_with`, `strict` e `declarations: Maybe<ShapeDeclarations>`).
Auxiliares puros de tag (`tier_tag`, `stratum_tag`, `foundation_tag`,
`lifecycle_tag`, `verify_strategy_tag`, `capability_tag`,
`cve_axis_mode_tag`) e fixações de invariantes decidíveis
(`lifecycle_rank_strict_order_holds`, `stratum_l_abs_unique_inadmissible`,
`foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`,
`seven_configurations_closure_exhaustive`) executam diretamente em Verum
sem cruzar para o núcleo.

## Tipos de especificação CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` operacionaliza as primitivas de lei arquitetônica
CVE empacotadas opcionalmente dentro de `ShapeDeclarations` (construído
vazio via `shape_declarations_empty()`).

| Tipo | Variantes / Campos | Auxiliares puros e semântica |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Apenas `StructuralReadiness` é o conteúdo canônico do eixo CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Cogs `[T]` em modo estrito sem divulgação explícita disparam `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Reivindicações não CHL sem ancoragem disparam `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — limiar suficiente no eixo construtivo |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — limiar suficiente no eixo de verificação |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — limiar suficiente de prontidão estrutural |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Encerra auditorias estritas assim que os limiares são atingidos; omiti-lo em modo estrito dispara `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` modifica a lei arquitetônica; `L2Refinement` refina a metodologia) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Registro estruturado de proveniência para defeitos abertos contra a própria arquitetura |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Classificador de ponto fixo por propriedade universal com construtores inteligentes `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Rearticula formatos de módulo autorreferenciais como `(T_X, Fix(T_X))`; ausência em formatos autorreferenciais dispara `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Marcador de teste: `self_reference_witness_unspecified()`. |

`FixpointCategory` possui as variantes `CompleteMetricSpace`,
`CompleteLattice`, `CocompleteCategory` e `CustomCategory(Text)`;
`EndomorphismClass` possui `Contracting`, `Monotone`, `ContinuousFunctor` e
`CustomEndomorphismClass(Text)`; `FixpointTheorem` possui `Banach`,
`Tarski`, `Adamek` e `Custom(Text)`.

## Ontologia de capacidades personalizadas (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Toda `Capability.CustomCapability(name)` usada em uma declaração
`@arch_module(...)` deve constar em `ATS_V_CANONICAL_CAPABILITIES` (ou em
um registro estendido por corpus). Nomes personalizados não registrados
falham na verificação da ontologia de capacidades, impedindo que um cog
fabrique tags privilegiadas inline.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Descrição |
| --- | --- | --- |
| `"logger"` | `false` | Coletor de registro estruturado para emissão de registros de log |
| `"metrics"` | `false` | Emissor de métricas para contadores, gauges e histogramas |
| `"tracing"` | `false` | Emissor de spans de rastreamento distribuído |
| `"config_read"` | `false` | Acesso somente leitura ao repositório de configuração |
| `"config_admin"` | `true` | Mutação de configuração em nível administrativo |
| `"supervisor_spawn"` | `false` | Criação de tarefa filha em uma árvore de supervisão estruturada |
| `"kernel_intrinsic"` | `true` | Invocação de uma intrínseca do núcleo via `@kernel_discharge` |

Todas as entradas canônicas carregam atualmente `deprecation: Maybe.None`.

## Elenco de antipadrões (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` enumera 46 antipadrões canônicos distribuídos em cinco
faixas, cada um mapeado para um código estável `ATS-V-AP-NNN` por
`anti_pattern_code_str` e um identificador curto por `anti_pattern_name`.
`anti_pattern_full_roster()` retorna todas as 46 entradas (fixadas por
`anti_pattern_roster_size_invariant()`), e
`anti_pattern_is_proof_honesty` identifica a faixa de honestidade de prova.

| Faixa | Códigos | Padrões representativos |
| --- | --- | --- |
| Núcleo de capacidades e composição | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Extensões de fronteira, ciclo de vida e ontologia | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Ramos modal-temporais do MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Faixa de higiene de articulação CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Faixa de honestidade de prova e antimanipulação de recompensa | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Cada `AntiPatternViolation` carrega `code`, `severity: Severity`
(`Error`, `Warning` ou `Hint`, etiquetado por `severity_tag`), `summary`,
`human_message` e `auto_fix_suggestion: Maybe<Text>`.
`DiagnosticContext` fornece `cog_name` e `parent_module: Maybe<Text>`
(padrão via `diagnostic_context_default()`).

## Cálculo Arquitetônico Modal-Temporal (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

O MTAC modela a arquitetura como um funtor de tempo, decisões e
observadores para formatos de módulo usando `TimePoint` (`Past(Int)`,
`Now`, `Future(Int)`, `Counterfactual(Text)`), `Decision` /
`DecisionOption`, `Observer` (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`), `ArchProposition` (`HasCapability(Text)`,
`FoundationStable`, `PublicApiUnchanged`, `CustomProposition(Text)`),
`ModalAssertion`, `ArchEvolution` (`ComplexityClass`, `Reversibility`),
`CounterfactualPair` e `AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Auxiliares puros e fixações de solidez: `time_point_tag`,
`time_point_precedes` (reticulado não linear; ramos contrafactuais
distintos são incomparáveis), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (elenco exato de cinco observadores,
fixado por `observer_roster_size_invariant`), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`) e `time_counterfactual_branches_isolated`.

## Raciocínio contrafactual (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

A avaliação não destrutiva «e se» compara decisões de `ModuleShape` base e
alternativas ao longo de 11 projeções de linha de base `ArchMetric` mais
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) e avalia cada proposição de
estabilidade para um `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`).

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Auxiliares puros e fixações: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (retorna `true` se e somente se
`invariant_evaluations` não for vazia e toda entrada for
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` e `empty_invariants_unstable_pin`.

## Analisador de adjunção (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modela refatorações como pares de funtores adjuntos `F: Old → New ⊣ G: New → Old`
em quatro reconhecedores canônicos (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) mais `CustomAdjunction(Text)`
com `RefactoringDirection` (`Forward` ou `Backward`). A análise retorna
um `AdjunctionAnalysis` carregando `PreservedCoverage`, `GainedCoverage`
e `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`). Cadeias sequenciais compõem-se
via `RefactoringChain` e `ChainAnalysis`; cadeias vazias são rejeitadas
por `chain_acceptance_predicate` (fixado por `empty_chain_rejected_pin`
e `verdict_acceptance_uniqueness_pin`). Auxiliares puros:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds` e `all_gain_holds`.

## Verificador de equivalência de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` agrega registros `ObserverAgreement` (`AgreementStatus`:
`Agree` ou `Disagree`) comparando projeções `ShapeObservation`
(`EndUserView`, `PeerCogView`, `StakeholderView`, `AuditorView`,
`AdversaryView`) ao longo do elenco canônico de cinco observadores:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` retorna `true` se e somente se
`agreements` não for vazia e `all_agreements_agree` valer;
`count_disagreements` contabiliza entradas `Disagree`, e a ponte de núcleo
`kernel_arch_yoneda_canonical_roster_complete` exige que o elenco completo
de cinco observadores esteja presente. Auxiliares de suporte e fixações:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` e
`agreement_status_disjoint_pin`.

## Composição (`composition.vr`) {#composition-composition-vr}

A composição tipada `A ⊗ B` retorna `CompositionResult`
(`Composed(ModuleShape)` ou `Rejected(List<AntiPatternViolation>)`)
com os auxiliares `composition_result_is_composed`,
`composition_result_tag` e `composition_result_violation_count`. A
composição bem-formada verifica o fluxo de capacidades (`B.requires ⊆ A.exposes`),
a compatibilidade de fundamentos, a compatibilidade de níveis, a
admissibilidade de estrato (sem `LAbs`) e a aciclicidade; a
associatividade `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` é respaldada por
`kernel_arch_composition_associative`.

## Invariantes de corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

A verificação entre cogs checa quatro regras canônicas `CorpusInvariant`
ao longo do grafo de dependências montado (retornadas por
`corpus_invariant_full_list`, fixadas por
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — o grafo de composição é acíclico em todos os cogs.
- `FoundationConsistency` (`"foundation_consistency"`) — os cogs compartilham um fundamento ou declaram um `@framework(bridge_corpus, ...)` explícito.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — nenhum cog declara `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — toda capacidade exigida é exposta por um cog produtor ou registrada com `transfers_privilege: true` em `capability_ontology`.

`CorpusReport` agrega `total_cogs` e `violations: List<CorpusViolation>`
com os auxiliares `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` e `corpus_report_is_load_bearing`.

## Orquestrador de fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` espelha o controlador de fase do núcleo em
`crates/verum_kernel/src/arch_phase.rs` (conectado ao pipeline do
compilador entre a inferência de tipos e a geração de código VBC em
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). A fase percorre
todo módulo sem saída antecipada para que todos os erros de análise e
violações de antipadrões surjam em uma única passagem.

Expõe `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` e os auxiliares puros
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
e `composition_verification_is_load_bearing`.

## Pontes de descarga no núcleo (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Toda verificação arquitetônica não decidível em `core.architecture` é
declarada como um axioma `@framework(ats_v, ...)` portando uma anotação
`@kernel_discharge("<intrinsic>")` que roteia diretamente para o núcleo
de provas:

| Submódulo | Axiomas `@kernel_discharge` | Preocupação descarregada |
| --- | --- | --- |
| `anti_patterns.vr` (núcleo base) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Capacidade central, fronteira, composição, ciclo de vida, fundamento, fechamento CVE, despacho completo de 46 padrões e testemunho de solidez ponta a ponta |
| `anti_patterns.vr` (fechamentos de endurecimento) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Validação de capacidade personalizada registrada, completude completa de Yoneda em cinco observadores, fechamento CVE incondicional para `Lifecycle.Theorem` e validação de gramática de recursos `consumes` |
| `anti_patterns.vr` (higiene de articulação CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Descarga por padrão para `ATS-V-AP-033` até `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Invariantes estruturais modal-temporais e `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Motor contrafactual não destrutivo de métricas e invariantes |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Classificação de refatorações adjuntas e análise de cadeias |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Verificador de equivalência de Yoneda para cinco observadores |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Boa formação de `A ⊗ B` e fixação de associatividade |
| `corpus.vr` | `kernel_arch_corpus_verify` | Percorredor de invariantes de corpus entre cogs (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Controlador da fase ATS-V no compilador (`run_arch_phase`) |

## Alinhamento entre lados {#cross-side-alignment}

As primitivas do lado do núcleo residem em `crates/verum_kernel/src/arch*.rs`,
e `crates/verum_kernel/tests/k_arch_v_alignment.rs` fixa ambos os lados em
conjunto para que qualquer desvio de variante, campo, tag ou auxiliar falhe
na CI antes da integração. Isso segue a mesma disciplina de fonte única da
verdade que `crates/verum_common/src/well_known_types.rs` e
`core/base/primitives.vr`.

## Status {#status}

| Arquivo | Status | Suíte de conformidade |
| --- | --- | --- |
| `mod.vr` | **partial** | — (reexportações guarda-chuva de submódulos verificados) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## Veja também {#see-also}

- [Arquitetura inferida e fixada](../architecture-types/ats-v2-direction.md) — papéis separados de declarações autorais, dependências inferidas e obrigações de prova.
- [Stdlib → proof](./proof.md) — descarga e certificados do núcleo de provas.
- [Stdlib → math](./math.md) — estratos MSFS e registros de frameworks referenciados por `@arch_module`.
- [Stdlib → action](./action.md) — atuações do lado DC e verificação de coerência.
