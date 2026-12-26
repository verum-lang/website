---
sidebar_position: 92
title: "Alinhamento entre lados — testes de pinagem núcleo ↔ Verum"
description: "Como as declarações `core.architecture.*` do lado Verum permanecem alinhadas com os enums, structs e auxiliares `verum_kernel::arch*` do lado Rust. Disciplina de pinagem, detecção de deriva e o inventário bidirecional completo."
slug: "/pt-br/docs/architecture-types/cross-side-pin"
locale: "pt-br"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Alinhamento entre lados — testes de pinagem núcleo ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

O ATS-V divide sua implementação entre dois lados:

- O **lado Verum** (`core/architecture/*.vr`) é a superfície que os
  cogs veem quando escrevem `@arch_module(...)` e auxiliares de
  análise de dados puros: tipos, variantes, funções auxiliares e
  axiomas `@kernel_discharge(...)`.
- O **lado do núcleo** (`crates/verum_kernel/src/arch*.rs`) é a
  implementação em Rust que analisa `@arch_module(...)`, constrói
  `Shape`s, executa o catálogo de 46 padrões (`AP-001`..`AP-046`) e
  descarrega invariantes arquiteturais por meio de intrínsecos.

Ambos os lados devem concordar. O analisador sintático aceita a string de variante
`"Check"` para construir `verum_kernel::arch::Tier::Check`; se o tipo no lado Verum fosse
nomeado `Tier.TierCheck`, nenhum cog conseguiria produzir uma declaração
analisável. A suíte de testes de pinagem entre lados elimina essa
categoria de deriva silenciosa.

## 1. O que permanece sincronizado {#1-what-stays-in-sync}

A disciplina de pinagem cobre **cada variante compartilhada, cada marca de
variante, cada função auxiliar pinada, cada tamanho de elenco e cada
código RFC estável** do sistema de tipos arquiteturais. Consulte a §10 para
o inventário bidirecional completo em todos os módulos `core/architecture/*.vr`
e `crates/verum_kernel/src/arch*.rs`.

### 1.1 Primitivas de capacidade/fronteira {#1-1-capability-boundary-primitives}

| Elemento | Lado Verum | Lado do núcleo | Formato / variantes |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (registro) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 campos |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 campos |

### 1.2 Ciclo de vida / fundação / nível / estrato {#1-2-lifecycle-foundation-tier-stratum}

| Elemento | Lado Verum | Lado do núcleo | Variantes |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 canônicas + 2 legadas) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Primitivas CVE (Construtivo / Verificável / Executável) {#1-3-cve-primitives-constructive-verifiable-executable}

| Elemento | Lado Verum | Lado do núcleo | Formato / variantes |
|---|---|---|---|
| `Purpose` (registro) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 campos (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 campos |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 campos (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 campos |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (registro) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 campos |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 campos |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 campos |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Taxonomia de defeitos {#1-4-defect-taxonomy}

| Elemento | Lado Verum | Lado do núcleo | Formato / variantes |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 campos |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 campos |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | registro (espelho resumido Verum / contexto completo do núcleo) |

### 1.5 Nível de corpus {#1-5-corpus-level}

| Elemento | Lado Verum | Lado do núcleo | Formato / variantes |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | registro |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | registro |

Para a análise de atributos, `core.architecture.parse.ArchParseError` espelha as
5 variantes canônicas de erro do Verum (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) e implementa
`Display`, `Debug`, `PartialEq` e `Eq`, enquanto
`verum_kernel::arch_parse::ArchParseError` adiciona uma 6ª variante exclusiva do
núcleo, `DuplicateDeclaration`, para declarações ou campos repetidos sem
precedência implícita de sobrescrita.

### 1.6 Alinhamento de funções auxiliares {#1-6-helper-function-alignment}

A suíte de pinagem garante que os métodos pinados do núcleo `tag()` / `code()` /
`rank()` / predicados possuam auxiliares `public fn` correspondentes no lado Verum
em `core/architecture/*.vr`:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 construtores ergonômicos de capacidades em `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 construtores ergonômicos de `ExpirationPolicy`
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. O contrato dos testes de pinagem {#2-the-pin-test-contract}

A suíte de pinagem entre lados reside em
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (executada via
`cargo test -p verum_kernel --test k_arch_v_alignment`) e
organiza seus invariantes em nove faixas estruturais:

| Faixa | Cobertura |
|---|---|
| Alinhamento de variantes e formatos | O conjunto de variantes e as strings de marca de cada enum compartilhado (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, primitivas CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Pinagens de elenco e fechamento | Tamanhos exatos de elenco (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) e `seven_configurations_closure_exhaustive` exaustivo de 27 células |
| Presença de módulos e reexportações | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` e reexportações irmãs em `core/architecture/mod.vr` |
| Presença de auxiliares, analisadores e verificações | Funções `check_*` para todos os 46 antipadrões, verificações e axiomas de equipe vermelha, analisadores de atributos tipados, tipos auxiliares de atributos e auxiliares de operacionalização para `counterfactual`, `adjunction` e `yoneda` |
| Cobertura e registro da biblioteca padrão | Cobertura de `@arch_module(...)` em `core/math/`, `core/verify/`, `core/proof/`, cobertura universal em `core/` e `frameworks/registry.vr` vs `frameworks/mod.vr` |
| Ontologia de capacidades e dados de equipe vermelha | `canonical_capability_registry()` estático do núcleo (7 marcas canônicas) ↔ `capability_ontology.vr` e propagação de `PhaseInputs` |
| Pipeline do compilador e inferência de capacidades | `Session.arch_shape_registry`, slots `PhaseInputs` entre cogs, agregação de citações `@framework` em todo o módulo, ontologia de inferência de capacidades em nível de corpo e percorredores de AST |
| Percorredor de pares transitivos | Percorredor DFS `arch_transitive.rs`, propagação de `PhaseInputs`, resolvedores `Session` e verificação de vivacidade de profundidade `≥ 2` |
| Higiene de arquivos públicos | `pin_no_internal_references_in_arch_vr` garante que `core/architecture/*.vr` não contenha referências de caminhos de especificação internos |

**Os três invariantes estruturais:**

1. **Igualdade do conjunto de variantes.** Para cada enum pinado na §1, o conjunto
   de marcas de variantes produzido pelos métodos `tag()` / `code()` /
   `name()` do lado do núcleo é igual ao elenco canônico pinado, e cada
   token de variante correspondente existe no lado Verum.
2. **Pinagem de tamanho de elenco.** Cada auxiliar de elenco completo
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) é pinado ao seu
   tamanho exato ou domínio exaustivo. Estender um catálogo exige
   atualizar a pinagem no mesmo conjunto de alterações.
3. **Presença de auxiliares.** Cada auxiliar de operacionalização deve existir
   como `public fn <helper_name>` em `core/architecture/*.vr`, enquanto
   o sistema de tipos do Rust impõe a contraparte no lado do núcleo.

Quando a CI executa a suíte de pinagem, uma deriva em qualquer direção falha com
um diagnóstico que nomeia o elemento ausente ou incompatível.

## 3. Por que um teste real em vez de um comentário {#3-why-a-real-test-rather-than-a-comment}

Comentários afirmando que "o alinhamento entre lados está pinado" sem um
teste executável criam um *invariante mentiroso*: a declaração no lado Verum
pode divergir silenciosamente do analisador do núcleo (por
exemplo, declarando `| TierCheck` quando `verum_kernel::arch_parse::parse_tier`
aceita apenas `"Check"`). `pin_tier_variants_aligned` afirma explicitamente
tanto que `| Check` está presente quanto que `| TierCheck` está
ausente, transformando a regra de alinhamento em uma verificação imposta pela compilação
em vez de prosa.

## 4. Adicionando uma nova variante — o fluxo de trabalho {#4-adding-a-new-variant-the-workflow}

Adicionar um novo conceito arquitetural (uma nova variante `Capability`, um
novo estágio `Lifecycle` ou um novo código de antipadrão) segue um
conjunto de alterações de formato fixo:

1. **Atualize primeiro o lado do núcleo.** Adicione a variante do enum em Rust
   em `crates/verum_kernel/src/arch*.rs`, seu ramo `tag()` / `code()` /
   `name()` e quaisquer métodos `impl` ou extensões `check_*`.
2. **Atualize o lado Verum.** Adicione a variante ao arquivo
   `core/architecture/*.vr` correspondente, mais seu ramo auxiliar `public fn`
   e reexportação em `core/architecture/mod.vr`, se aplicável.
3. **Atualize o teste de pinagem.** Incremente o tamanho esperado do elenco e adicione
   a nova variante/marca/verificação a
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Atualize a documentação.** Estenda a página de catálogo relevante
   (antipadrões, primitivas, MTAC, CVE) para descrever a nova
   variante.

Um conjunto de alterações que omita qualquer uma das etapas de código falha imediatamente na CI.

## 5. Pinagens de disciplina da biblioteca padrão {#5-stdlib-discipline-pins}

Além do alinhamento de superfície núcleo ↔ Verum,
`k_arch_v_alignment.rs` impõe invariantes de disciplina da biblioteca padrão sobre
`core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Todo arquivo `.vr` diretamente sob `core/math/` deve portar uma
declaração de autoatestação `@arch_module(...)` (com um piso de
pelo menos 60 arquivos). Subdiretórios (`frameworks/`, `foundations/`)
são verificados pela pinagem de cobertura universal e pela pinagem de registro.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Todo alvo público `mount core.math.frameworks.X` em
`core/math/frameworks/mod.vr` deve ser registrado via
`registry_register(r, framework_record_new(...))` em
`core/math/frameworks/registry.vr`:

- Todos os 15 alvos canônicos de `mount` (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) aparecem em `mod.vr`.
- Todos os 29 frameworks registrados — 15 do nível Standard (7 pacotes de
  citação + 6 implementações fundacionais `zfc_two_inacc`, `hott`,
  `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) mais
  14 entradas VerifiedExtension (4 extensões diakrisis + 4 catálogos
  MSFS + 6 entradas de aritmética limitada) — aparecem em
  `registry.vr`.
- `populate_full_canonical` e `expected_full_canonical_count()`
  são expostos e correspondem à contagem literal exata de 29 registros.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Todos os doze arquivos sob `core/architecture/*.vr` não devem conter
referências de caminhos de especificação internos, mantendo a superfície da biblioteca padrão
autocontida.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

A função estática do núcleo `verum_kernel::arch::canonical_capability_registry()`
retorna as mesmas 7 marcas canônicas de capacidade (`logger`, `metrics`,
`tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
`kernel_intrinsic`) declaradas em
`core/architecture/capability_ontology.vr`. Adicionar uma nova capacidade
canônica exige atualizar ambos os lados e esta pinagem em conjunto.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` preenche
`DiagnosticContext.capability_ontology_registry` a partir de
`canonical_capability_registry()` por padrão, ativando verificações de
ontologia de capacidades personalizadas AT-1 em compilações reais do compilador em vez de
apenas em testes unitários isolados.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` chama
`run_arch_phase_one_with` (não `run_arch_phase_one` isolado) e
constrói `PhaseInputs` com `foreign_foundation_constructs`
extraído via `extract_foreign_foundation_constructs`, ativando
`AP-026 FoundationContentMismatch` em compilações reais.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Todo arquivo `.vr` diretamente sob `core/verify/` e `core/proof/`
deve portar uma declaração de autoatestação `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

A biblioteca padrão `core/` mantém **100% de cobertura de `@arch_module`**
em todos os arquivos `.vr` que portam módulo: todo arquivo `.vr` recursivamente
sob `core/` (excluindo `target/`) que seja analisado com um cabeçalho
`module core...;` deve portar metadados válidos de fronteira de módulo
`@arch_module(...)` aceitos por `verum_fast_parser::FastParser` e
`verum_kernel::arch_parse::declared_arch_shape_of_module`. Isso afirma cobertura
completa de declaração com zero arquivos portadores de módulo sem anotação
(não cobertura de provas ou conformidade de módulo), sustentada pelo piso de
sanidade contra regressão em `k_arch_v_alignment.rs` (pelo menos 1500 cogs
anotados) contra exclusão acidental de diretórios. Arquivos sem cabeçalho
`module core...;` são ignorados automaticamente.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Três pinagens de operacionalização afirmam que
`core/architecture/counterfactual.vr`, `adjunction.vr` e
`yoneda.vr` fornecem suas superfícies completas de auxiliares `public fn`
de marca, predicado e pinagem de solidez.

## 6. Pinagens do pipeline do compilador e inferência de capacidades {#6-compiler-pipeline-and-capability-inference-pins}

Seis pinagens travam a fronteira entre `verum_kernel` e
`verum_compiler` para que a resolução entre cogs e a inferência de capacidades em nível de corpo
sejam executadas em compilações reais:

- **`pin_phase_inputs_cross_cog_fields_present`** — verifica que
  `PhaseInputs` expõe `composed_foundations`, `cited_lifecycles`
  e `callee_tiers`, e que `run_arch_phase_one_with` propaga
  todos os três para `DiagnosticContext` (ativando `AP-005`, `AP-009`
  e `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — verifica
  que `verum_compiler::session::Session` expõe
  `arch_shape_registry`, `register_arch_shape`,
  `resolve_composed_foundations`, `resolve_cited_lifecycles` e
  `resolve_callee_tiers`, e que `ats_v_phase.rs` os chama via
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`**
  — verifica que `ats_v_phase.rs` percorre `module.items` via
  `collect_module_wide_foreign_foundations(module)` para que `AP-026` enxergue
  citações `@framework(...)` em todo o corpo do módulo.
- **`pin_capability_inference_ontology_present`** — verifica que
  `verum_kernel::arch_capability_inference::ontology_size()` tenha pelo
  menos 30 entradas, caminhos canônicos da biblioteca padrão (como
  `core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`)
  sejam resolvidos via `lookup_capability` e caminhos desconhecidos retornem `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** —
  verifica que `PhaseInputs.inferred_used_capabilities` se propaga
  para `DiagnosticContext.inferred_used_capabilities` para `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  verifica que `ats_v_phase.rs` conecta tanto a travessia por item
  (`infer_used_capabilities_in_item`) quanto a inferência modular transitiva
  baseada em linhas (`infer_module_summaries`, `extract_module_facts`,
  `walk_expr_for_facts`) através de `lookup_capability`.

## 7. Pinagens do percorredor de pares transitivos {#7-transitive-peer-walker-pins}

O fechamento transitivo multi-salto (`AP-019` + `AP-024`) possui sua própria
faixa de quatro pinagens travando a fronteira núcleo ↔ compilador para
travessia DFS entre cogs.

O percorredor reside no lado do núcleo em
`crates/verum_kernel/src/arch_transitive.rs`. Dois adaptadores de política
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) compõem sobre
`for_each_transitive_peer` e filtram visitas por `depth ≥ 2` —
verificações diretas de um salto já são tratadas pela superfície padrão
de resolução de pares. A `Session` do compilador expõe
`resolve_transitive_lifecycle_regressions` e
`resolve_foundation_downgrades`, preenchendo os campos correspondentes de
`PhaseInputs` (`transitive_lifecycle_regressions`,
`foundation_downgrades`) que se propagam para `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Afirma que `crates/verum_kernel/src/arch_transitive.rs` fornece
a superfície canônica:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` é o limite de profundidade seguro contra ciclos.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Afirma tanto que `PhaseInputs` expõe
`transitive_lifecycle_regressions` e `foundation_downgrades` quanto
que `run_arch_phase_one_with` os propaga para `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Afirma que `crates/verum_compiler/src/session.rs` expõe
`resolve_transitive_lifecycle_regressions` e
`resolve_foundation_downgrades` e que
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` os invoca
e preenche os campos correspondentes de `PhaseInputs`.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Uma pinagem funcional de vivacidade que constrói um registro de três cogs
(teorema `start` → teorema `A` → hipótese `B`), invoca
`resolve_transitive_lifecycle_regressions` e afirma que
exatamente uma cadeia de regressão é relatada com `intermediate = "A"`
e `terminal = "B"`. A aresta direta `start → A` não
regride; apenas a cadeia de profundidade 2 passando por `A` até `B` viola.

Qualquer resolvedor multi-salto adicional nesta faixa compõe sobre
`for_each_transitive_peer` em vez de duplicar a travessia DFS
e a prevenção de ciclos.

## 8. Integração com pacote de diagnóstico {#8-diagnostic-bundle-integration}

A porta `verum audit --arch-discharges` (também invocada por
`verum audit --bundle`, que emite diagnósticos de execução vinculados
à execução com `l4_load_bearing: false`) itera a lista estática
`arch_intrinsics` em `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` pina todas as **20**
entradas percorridas por `audit.rs`:

- **Base (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Superfície (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Motor operacional (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Fechamentos de equipe vermelha (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Além disso, `crates/verum_kernel/src/intrinsic_dispatch.rs` e
`core/architecture/anti_patterns.vr` registram **8 intrínsecos
CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), totalizando 28 intrínsecos `kernel_arch_*`
na tabela de despacho do núcleo.

## 9. Referência cruzada {#9-cross-reference}

- [Superfície de operacionalização](./operationalisation.md)
- [Modelagem de ameaças adversarial — vetores de ataque fechados](./red-team.md)
- [Visão geral do catálogo de antipadrões](./anti-patterns/overview.md)

## 10. Comparação completa do inventário bidirecional {#10-full-bidirectional-inventory-diff}

O ecossistema de tipos arquiteturais divide-se em três zonas entre
`core/architecture/*.vr` e `crates/verum_kernel/src/arch*.rs`.

### 10.1 Zona espelhada compartilhada (84 tipos) {#10-1-shared-zone-47-types-alignment-pinned}

Tanto declarações em Rust (`pub enum` / `pub struct` em
`crates/verum_kernel/src/arch*.rs`) quanto em Verum (`public type` em
`core/architecture/*.vr`) existem para **84 tipos**
em dez módulos pareados:

| Módulo pareado (`core/architecture/` ↔ `verum_kernel::`) | Contagem | Tipos |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | As primitivas de capacidade/fronteira, ciclo de vida/fundação/nível/estrato, CVE, ponto fixo, defeito, `CapabilityFieldPresence` e `ModuleShape`/`Shape` listadas em §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 variantes Verum implementando `Display`, `Debug`, `PartialEq`, `Eq`; o núcleo adiciona a 6ª variante `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Enums centrais, tamanhos de elenco e superfícies auxiliares nesses dez
módulos são pinados por `crates/verum_kernel/tests/k_arch_v_alignment.rs`
e reexportados através de `core/architecture/mod.vr`.

### 10.2 Zona exclusiva do núcleo (24 tipos) — elementos internos de analisador, fase e solucionador {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Estes tipos Rust existem apenas no lado do núcleo porque são
**representações internas de atributos, encanamento de fase, descritores de
sonda, estado de inferência de linhas ou estado de percorredor DFS** que código
`.vr` de usuário nunca constrói diretamente:

| Arquivo | Tipos exclusivos do núcleo | Papel |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Tabela de metadados de ciclo de vida por variante e cargas úteis analisadas dos atributos `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` e `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Classificação/metadados de faixa do catálogo e entradas internas de defeitos para `AP-006`, `AP-009`, `AP-024` e `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Entrada da tabela de ontologia estática caminho de chamada → `Capability` para inferência em nível de corpo |
| `arch_phase.rs` | `PhaseInputs` | Entradas fornecidas pelo compilador encaminhadas por `run_arch_phase_one_with` para `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Tipos sintéticos do conjunto de sondas de vivacidade para autoteste de antipadrões |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Estado do solucionador de inferência de capacidades interprocedural polimórfica em linhas |
| `arch_transitive.rs` | `PeerVisit` | Registro de visita por passo emitido por `for_each_transitive_peer` |

Manter elementos internos transientes de analisador, fase e solucionador no lado do núcleo
evita vincular módulos `.vr` voltados ao usuário a layouts internos instáveis
do compilador.

### 10.3 Zona exclusiva Verum (1 tipo) — registro do catálogo de ontologia de capacidades {#10-3-verum-only-zone-37-types-analysis-libraries}

| Módulo | Tipo exclusivo Verum | Finalidade |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Registro por capacidade (`name`, descrição, flag de privilégio, metadados de depreciação) que dá suporte a `ATS_V_CANONICAL_CAPABILITIES` para fechamento de AT-1 |

No lado do núcleo, `verum_kernel::arch::canonical_capability_registry()`
expõe os nomes de marca canônicos diretamente como `Vec<String>`, e
`pin_capability_ontology_aligned` verifica a igualdade exata do conjunto de marcas
entre ambos os lados.

### 10.4 Lendo o inventário {#10-4-reading-the-inventory}

Para auditar a integridade do alinhamento de um dado conceito (por exemplo,
`ResourceTag` ou `CounterfactualReport`):

1. Localize o tipo na §1 ou na §10.1 para confirmar seu módulo no lado Verum
   e sua contraparte no lado do núcleo.
2. Abra `crates/verum_kernel/tests/k_arch_v_alignment.rs` e procure
   a pinagem correspondente:
   - Pinagens em nível de variante (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators`, etc.).
   - Pinagens de módulo/auxiliar (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Pinagens de reexportação e cobertura da biblioteca padrão
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
