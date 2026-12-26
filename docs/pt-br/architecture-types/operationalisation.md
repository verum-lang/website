---
sidebar_position: 90
title: "Operacionalização — auxiliares de dados puros e pinos de solidez"
description: "Como conceitos metodológicos de ATS-V são expostos como `public fn` no lado Verum: ranques de ciclo de vida, admissibilidade de estrato, subsunção de fundação, classificações modais e listas de observadores. Além da disciplina de pinos de solidez que detecta desvios antes da CI."
slug: "/pt-br/docs/architecture-types/operationalisation"
locale: "pt-br"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Operacionalização — auxiliares de dados puros e pinos de solidez {#operationalisation-pure-data-helpers-and-soundness-pins}

O ATS-V vive em três camadas:

1. **Superfície declarativa** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … a sintaxe que os cogs usam para se anotar.
2. **Operacionalização** — auxiliares `public fn` em arquivos `.vr`
   que computam propriedades metodologicamente significativas a partir
   dos tipos de superfície: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Descarga no núcleo** — axiomas `@kernel_discharge(...)` para
   invariantes que a superfície declarativa não consegue decidir
   localmente (inferência de fluxo de capacidades, análise em nível de
   corpo, verificação formal automatizada).

Esta página enumera a superfície da camada 2 e os **pinos de
solidez** — funções no lado Verum que detectam desvios entre os
próprios auxiliares.

## 1. Por que uma terceira camada {#1-why-a-third-layer}

Uma propriedade decidível apenas a partir dos tipos de superfície —
como `lifecycle_rank`, uma expressão `match` com nove ramos — não
pertence a um axioma do núcleo. Esconder computações sobre dados puros
atrás de FFI quebra três coisas:

1. **Descoberta.** O LSP não consegue completar campos que o editor
   não consegue avaliar. `@arch_module(lifecycle: …)` deve permitir
   que o editor compute o ranque em linha.
2. **Provas no lado Verum.** Teoremas sobre ordenação de ciclo de
   vida / subsunção de fundação / etc. precisam de predicados em
   Verum, não de funções em Rust.
3. **Desvio entre os dois lados.** Sem uma contraparte no lado Verum,
   não há nada contra o que comparar — a função em Rust torna-se
   silenciosamente a fonte da verdade.

A camada de operacionalização corrige isso: os auxiliares vivem em
`.vr` ao lado de seus tipos; os cogs provam propriedades sobre eles; o
teste de pino entre os dois lados compara ambos os lados.

## 2. Auxiliares expostos por `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Construtor ergonômico `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Construtor ergonômico `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Construtor ergonômico `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Construtores ergonômicos `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Construtores ergonômicos `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Construtores ergonômicos `Capability.Network(...)` (6 funções). |
| `tier_tag(t)`                          | `Tier → Text`                        | Rótulo estável de token único para JSON de auditoria. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Compatibilidade chamador-chamado — identidade, pertinência ao conjunto `MultiTier` ou ponte explícita (`Check` é incompatível com níveis executáveis). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Rótulo de auditoria estável. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Verdadeiro sse `s ≠ LAbs` (fechamento de fronteira α de AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Rótulo de auditoria estável. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Reflexivo + inclusões canônicas: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Rótulo de auditoria estável. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Glifo CVE de caractere único (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, mais o legado `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Conjunto parcialmente ordenado de ranques para `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Verdadeiro sse o ciclo de vida for `[I]` Interpretation (proibido em corpus maduro). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Rótulo estável para os três sentidos da §2.3.0 (`structural_readiness` é canônico para E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Verdadeiro sse o sentido for o conteúdo canônico de CVE-E (apenas `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Rótulo estável para as variantes de substrato da §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Padrão para anotações ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Rótulo estável para as variantes de ancoragem da §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Padrão para artefatos nativos Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Rótulo estável para o limiar K em `Purpose` declarado. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Rótulo estável para o limiar V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Rótulo estável para o limiar E (no sentido `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Propósito padrão não especificado; cogs em modo estrito `[T]` DEVEM sobrescrever. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Rótulo estável para o tipo de defeito arquitetural da §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Rótulo estável para o caminho de resolução da §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Construtores inteligentes para classes de ponto fixo por propriedade universal. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Rótulo estável para a classe de ponto fixo da §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Verdadeiro sse `Banach`, `Tarski` ou `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Construtor padrão (apenas para testes); cogs de produção DEVEM fornecer caminhos concretos de `operator`/`fixed_point`. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Registro vazio de declarações; padrões preenchidos no momento da auditoria. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — número de eixos CVE presentes. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Verdadeiro sse todos os três eixos estiverem presentes. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Rótulo estável (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Mapa total de migração de 27 ramos de `CveAxisMode³` para glifos CVE produtivos. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Rótulo de auditoria estável. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Ordem estrita na escada ν de Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Rótulo de auditoria estável. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Esquema conservador para capacidades `Custom` não resolvidas. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `ModuleShape` vazio para cogs sem `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Rótulo de auditoria estável. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Ordem parcial cronológica; `false` para pares incomparáveis. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Verdadeiro sse `d.chosen` for `Maybe.Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Rótulo de auditoria estável. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | A lista canônica de 5 observadores (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Rótulo de auditoria estável. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Verdadeiro sse `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Verdadeiro sse `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Rótulo de auditoria estável. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Igualdade espelhada de pares `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Código RFC estável `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Nome curto canônico. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Todos os 46 códigos (`AP-001`..`AP-046`) para percursos em tempo de execução. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Verdadeiro sse `c` pertencer à faixa de honestidade de prova (`AP-041`..`AP-046`). |
| `severity_tag(s)`                 | `Severity → Text`                | Rótulo de auditoria estável. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Inicialização padrão para contexto fornecido pelo chamador. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Verdadeiro sse a composição foi bem-sucedida. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Rótulo de auditoria estável (`composed` ou `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Número de violações em um resultado `Rejected`. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Rótulo de auditoria estável. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Nome curto canônico. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Os quatro invariantes de linha de base. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Acumulador inicial vazio. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Verdadeiro sse `r.violations` estiver vazio. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Verdadeiro sse não houver erros de análise sintática E não houver violações. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Acumulador inicial vazio. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Verdadeiro sse todo módulo for vinculante (`is_load_bearing`). |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Soma das violações em todos os módulos. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Soma dos erros de análise sintática em todos os módulos. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Contagem de módulos com `@arch_module(...)` explícito. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Verdadeiro sse toda etapa de composição for bem-sucedida. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Rótulo de auditoria estável. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | Os 13 nomes de campos base fixados de `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Pino: o tamanho da lista base é exatamente 13. |

`core.architecture.parse.ArchParseError` expõe as 5 variantes de erro
canônicas do Verum (`UnknownField`, `InvalidValue`, `MissingRequired`,
`UnknownVariant`, `NotAnArchModuleAttribute`) e implementa `Display`,
`Debug`, `PartialEq` e `Eq` (enquanto `verum_kernel::arch_parse::ArchParseError`
adiciona uma 6ª variante exclusiva do núcleo, `DuplicateDeclaration`, para
declarações ou campos repetidos).

Além dos 13 nomes de campos base fixados (`exposes`,
`requires`, `preserves`, `consumes`, `at_tier`, `foundation`,
`stratum`, `lifecycle`, `cve_closure_C`, `cve_closure_V_strategy`,
`cve_closure_E`, `composes_with`, `strict`),
`verum_kernel::arch_parse::parse_arch_module` aceita os campos de
registro `declarations` (`ShapeDeclarations`) e `cve_closure`
(`CveClosure`, equivalente aos três campos planos `cve_closure_*`).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Rótulo de auditoria estável (12 ramos). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Rótulo de ramo estável para serialização sem vazar carga interna. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Rótulo de auditoria estável (4 ramos). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Verdadeiro sse o ramo for `HoldsBoth` — o único ramo estável. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Estabilidade agregada — lista vazia produz `false` (recusa de estabilidade por ausência de evidência). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Conta entradas onde `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Rótulo de auditoria estável (5 ramos). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Rótulo de auditoria estável. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Rótulo de auditoria estável (4 ramos). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Verdadeiro sse o ramo for `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Verdadeiro sse cada entrada de cobertura preservada tiver `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Verdadeiro sse cada entrada de cobertura ganha tiver `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Verdadeiro sse toda etapa for aceita E a cadeia não estiver vazia. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Auxiliar | Tipo | Finalidade |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Rótulo de tipo de observador estável para a projeção de Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Rótulo de auditoria estável. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Verdadeiro sse cada entrada for `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Espelho de `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` é sólido sse não vazio E todos os acordos concordam. O fechamento AT-3 exige adicionalmente a lista canônica completa de 5 observadores. |

## 3. Pinos de solidez {#3-soundness-pins}

Um **pino de solidez** é uma função no lado Verum que afirma uma
propriedade não trivial dos auxiliares, derivável apenas a partir dos
próprios auxiliares. Os pinos funcionam como especificação executável —
eles falham de forma ruidosa se as implementações dos auxiliares se
desviarem de seu contrato, e formam a base natural para provas mais
fortes em nível Verum.

### 3.1 Pinos em `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Primitivas da especificação de arquitetura CVE (fechamento AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — apenas StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — todos os três limiares definidos
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom distintos
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — construtores inteligentes canônicos
public fn seven_configurations_closure_exhaustive() -> Bool; // fechamento CveAxisMode³ de 27 células
```

Cada um avalia para `true` em uma implementação correta; o teste de
pino entre os dois lados os exercita.

### 3.2 Pinos em `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Pinos em `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 base + 8 CVE-AH + 6 honestidade de prova)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Pinos em `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth exclusivamente estável
public fn empty_invariants_unstable_pin() -> Bool;        // lista vazia => instável

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted único sucesso
public fn empty_chain_rejected_pin() -> Bool;             // cadeia vazia rejeitada

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // vazio => não equivalente
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree distintos
```

## 4. Garantia de alinhamento entre os dois lados {#4-cross-side-alignment-guarantee}

Os auxiliares no lado Verum espelham computações no lado Rust em
`verum_kernel::arch::*`. Desvios quebram o verificador de tipos
arquiteturais, portanto [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
fixa ambos os lados — contagens de variantes, cadeias de rótulos,
presença de auxiliares — e falha na CI diante de qualquer divergência.

## 5. Por que os auxiliares são dados puros {#5-why-the-helpers-are-pure-data}

Uma propriedade é *decidível sobre dados puros* se sua avaliação exigir
apenas os valores da entrada — nenhum estado do núcleo, nenhuma FFI,
nenhum solucionador de verificação, nenhuma travessia da AST além da
própria entrada. Todos os auxiliares acima satisfazem isso:

- `lifecycle_rank` faz correspondência de padrões sobre a variante —
  9 ramos, tempo constante.
- `stratum_is_admissible` faz correspondência sobre a variante — 4
  ramos.
- `foundation_directly_subsumed_by` faz correspondência sobre o par —
  análise de casos finita.
- `tier_compatible_with` tem essencialmente a mesma forma, com um
  percurso interno limitado `tier_list_contains`.
- `cve_closure_degree` conta discriminantes `Maybe.Some` em um registro de
  três campos.
- `time_point_precedes` faz correspondência sobre o par — futuros
  ramificados são explicitamente incomparáveis.

O que *não* é dado puro:

- **Inferência de fluxo de capacidades.** Determinar o conjunto de
  capacidades que o corpo de uma função realmente exerce exige
  percorrer a AST tipada. Isso permanece no núcleo e na fase ATS-V do
  compilador (`AP-001 CapabilityEscalation`).
- **Verificação de invariantes de fronteira.** Se o código real de
  passagem de mensagens do cog preserva os invariantes declarados é
  uma propriedade em nível de corpo, não em nível de Shape.
- **Detecção de ciclos no grafo de composição.** Exige a visão completa
  do grafo de módulos, não um único Shape.

Esses permanecem axiomas `@kernel_discharge(...)`. A disciplina: *se*
uma propriedade é decidível apenas a partir dos tipos de superfície,
ela se torna uma `public fn`; caso contrário, permanece um axioma de
descarga no núcleo.

## 6. Atributos tipados auxiliares {#6-auxiliary-typed-attributes}

Além de `@arch_module(...)`, `verum_kernel::arch_parse` fornece
analisadores sintáticos para quatro atributos tipados auxiliares que
complementam o portador principal com anotações focadas e ortogonais.
Todos os quatro usam a gramática padrão de atributos de Verum (`@name`
ou `@name(...)` com `named_arg_list`) — nenhuma nova produção gramatical
foi introduzida.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Suspende a proibição `AP-004 TierMixing` para a função anotada. Uma
ponte não elimina o custo da transição entre níveis; ela a declara
intencional para que a crônica de auditoria possa registrar toda
transição entre níveis para revisão.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

O tipo no lado do núcleo é `verum_kernel::arch::BridgeTier`; o
analisador é `verum_kernel::arch_parse::parse_bridge_tier`. Uma ponte
nula (`from == to`) é analisável, porém sinalizada pelo verificador
arquitetural.

### 6.2 `@deterministic` {#6-2-deterministic}

Um atributo marcador (sem argumentos) que declara que uma função deve
produzir saída idêntica para entradas idênticas entre execuções,
hospedeiros e domínios de relógio. Consumido por
`AP-015 DeterministicViolation`: invocações de primitivas não
determinísticas (`Random`, relógio do sistema, metadados do sistema de
arquivos, rede) dentro da função marcada disparam a violação.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Analisado por `verum_kernel::arch_parse::parse_deterministic`
(argumentos são rejeitados com `ArchParseError.InvalidValue`). O
determinismo é o fundamento da verificação por reprodução e dos testes
de simulação determinística.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Anexa uma afirmação tipada do Cálculo Arquitetural Modal-Temporal a uma
função ou cog via `verum_kernel::arch_parse::parse_mtac_decision`.
Cada `MtacDecisionAttr` é um compromisso arquitetural indexado no
tempo, testemunhado por observador e tipado modalmente.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Todos os quatro campos são obrigatórios; a ausência de qualquer um
levanta `ArchParseError.MissingRequired`. O analisador do atributo
aceita grafias de variantes sem parâmetros (`TimePoint.Now`, todas as
cinco variantes canônicas de `Observer`,
`ArchProposition.FoundationStable` / `PublicApiUnchanged` e todas as
seis modalidades MAL `Necessity`, `Possibility`, `Eventually`,
`Always`, `Until`, `Counterfactual` / `CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Atributo de escopo para invariantes entre cogs, analisado por
`verum_kernel::arch_parse::parse_arch_corpus`. Onde `@arch_module(...)`
descreve o Shape de um único cog, `@arch_corpus(...)` descreve
propriedades válidas sobre todo o corpus.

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

Ambos os campos são opcionais; campos ausentes assumem por padrão a
lista canônica de 4 invariantes e nenhuma ponte declarada. As
declarações `foundation_bridges` autorizam a composição entre
fundações para os pares nomeados (prevenindo `AP-005 FoundationDrift`).

## 7. Rótulo de fundação — convenção de uso {#7-foundation-tag-usage-convention}

O tipo enum `Foundation` possui sete habitantes, com `ZfcTwoInacc` como
padrão ativo em todo o corpus da biblioteca padrão. As demais variantes
têm papéis precisos definidos pela metateoria:

| Rótulo | Quando usar |
|---|---|
| `Foundation.ZfcTwoInacc` | **PADRÃO.** O código-fonte `.vr` do cog é implementado na metateoria padrão de Verum (ZFC + 2 fortemente inacessíveis). Os cogs da biblioteca padrão usam este rótulo, incluindo `core/math/hott.vr` e `core/math/cubical.vr`, que expõem primitivas HoTT/cubicais, mas são eles próprios implementados em ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **RESERVADO.** Para cogs cuja semântica de código-fonte `.vr` exige a fundação nomeada para ser sólida — isto é, cogs que (a) usam construtos exclusivos dessa fundação (por exemplo, univalência como igualdade definicional, não como axioma) e (b) têm predicados de refinamento cujos valores-verdade dependem dos axiomas da própria fundação. Mantido para o grafo de subsunção (`foundation_directly_subsumed_by`) e extensibilidade multifundação. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Para fundações definidas pelo usuário admitidas por meio do mecanismo de registro `@framework(corpus, ...)`. |

**Pino arquitetural (`AP-023 FoundationForgery`)**: rotular um cog com
`Foundation.Hott` (ou qualquer variante diferente de `ZfcTwoInacc`)
quando o código-fonte `.vr` é de fato implementado em ZFC é, por si só,
um defeito. O verificador arquitetural levanta `AP-023` quando a
fundação declarada não corresponde aos axiomas citados.

O rótulo `Foundation.ZfcTwoInacc` aplica-se, portanto, corretamente a
`core/math/hott.vr` (e correlatos), porque a implementação é sólida em
ZFC; cogs dependentes que citam axiomas HoTT por meio de anotações
`@framework(hott, "...")` não mudam isso — eles adicionam metadados de
citação para auditoria de fronteira confiável.

## 8. Nota sobre nomenclatura de variante — `Tier.Check` {#8-variant-naming-note-tier-check}

Tanto `core.architecture.types.Tier` quanto `verum_kernel::arch::Tier`
nomeiam o nível de execução somente de verificação de tipos como `Check`
(não `TierCheck`). O analisador do núcleo
`verum_kernel::arch_parse::parse_tier` aceita `Tier.Check` em
`@arch_module(at_tier: Tier.Check)` e rejeita `Tier.TierCheck` com
`ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`. O teste de
alinhamento entre os dois lados `pin_tier_variants_aligned` impõe que
ambos os lados mantenham o identificador `Check`.
