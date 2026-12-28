---
sidebar_position: 5
title: "Mapa de módulos do núcleo — inventário da infraestrutura confiável"
description: "Cada módulo no crate verum_kernel, o que ele faz, qual confiança ele carrega e como as portas de auditoria o consomem."
slug: "/pt-br/docs/verification/kernel-module-map"
locale: "pt-br"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# Mapa de módulos do núcleo {#kernel-module-map}

O crate `verum_kernel` contém verificadores de provas, mecanismos de inferência,
registros de metadados e auditorias de diagnóstico. Pertencer a este crate não
confere autoridade de prova a todos os módulos. Este mapa distingue seus papéis;
uma revisão de confiança deve seguir o caminho de admissão específico usado por um
certificado.

Para a visão geral da arquitetura em camadas, consulte
[Núcleo confiável](./trusted-kernel.md). Para as portas de auditoria que
consomem esses módulos, consulte
[Protocolo de auditoria](../architecture-types/audit-protocol.md).

---

## Início rápido {#quick-start}

Classifique a fronteira de confiança em camadas do Verum entre o núcleo irredutível central e a camada de auditoria diferencial:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Inspecionando um contexto de tipagem em Verum {#inspecting-a-typing-context-in-verum}

Na biblioteca padrão, `core.verify.kernel_soundness.judgment.Context` detém uma sequência ordenada de associações de nomes e tipos. Crie um contexto vazio com `Context.new()` e estenda-o com `bind`. Quando duas associações compartilham um nome, `context_lookup` toma emprestado o tipo mais recente. Um nome ausente retorna `Maybe.None`. `context_length` conta todas as associações, incluindo as sombreadas. Use `core_term_head` para inspecionar a forma externa de um termo emprestado enquanto o contexto retém sua carga útil.

## 1. Camada de confiança A — o núcleo irredutível {#1-trust-layer-a-the-irreducible-core}

O mínimo que deve ser confiado para garantir solidez:

| Módulo | Papel |
|--------|-------|
| `proof_checker` | Verificador Π/Σ/Id, de tipos indutivos indexados de primeira ordem e de `Let` transparente baseado em substituição (17 regras): `infer` / `check` bidirecional, tratamento de universos, `whnf` limitado por combustível e substituição que evita captura. |
| `proof_checker_nbe` | Verificador por normalização por avaliação (NbE) usando clausuras e citação indexada por nível. Consulte [testes diferenciais](./two-kernel-architecture.md) para verificações de concordância em julgamentos fornecidos. |
| `proof_checker_meta` | Operações de elevação de universo, incluindo `shift_universes` e `shift_universes_in_context`. Uma transformação de termo não estabelece um teorema de autoconsistência. |
| `support` | Família compartilhada de normalizadores de `CoreTerm` (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` sobre um driver limitado por `NORMALIZE_STEP_LIMIT`), `substitute` que evita captura, `definitional_eq` / `definitional_eq_with_axioms` e os validadores de envelope fail-closed `replay_smt_cert` / `replay_smt_cert_with_obligation` (que validam o esquema/hash do envelope e retornam `Err(KernelError::UnsupportedSmtCertificate)`). As operações de cofibração e intervalo residem separadamente em `cofibration.rs` e `interval.rs`. |
| `term` | O tipo de dados `CoreTerm` — representação de termo de prova. 32 construtores cobrindo `Var` / `Constructor` / `Universe` / Π / Σ + cúbico (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + refinamento + quociente (`Quotient` / `QuotIntro` / `QuotElim`) + indutivo (`Inductive` / `Elim`) + envelope SMT (`SmtProof`) + axioma de arcabouço + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`). |
| `ctx` | Contexto de tipagem (`Context`) + atribuição de axioma de arcabouço (`FrameworkId`). Superfície: `extend` / `lookup` / `depth`; cada axioma registrado carrega um `FrameworkId` para que `verum audit --framework-axioms` possa enumerar o conjunto completo de confiança externa. |
| `errors` | `CheckError` / `KernelError` — a superfície de erros do núcleo. |
| `verdict` | `VerificationVerdict` canônico, incluindo `StructuralOnly`. A agregação preserva obrigações estruturais; elas não podem se tornar provas descarregadas pela combinação com julgamentos aceitos não relacionados. |
| `canonical_battery` | A bateria canônica de 24 certificados — fonte única da verdade compartilhada por `verum audit --differential-kernel` (núcleo N em processo) e `--differential-lean-checker` (Rust ↔ Lean). Cada `CanonicalCert` carrega seu próprio `expected_outcome` (sem tabela de consulta paralela). |
| `equivalence` | Alfa-equivalência da sintaxe `CoreTerm` nomeada, comparando nomes vinculados por posição de vinculador incluindo sombreamento léxico enquanto preserva a identidade de nomes livres. |
| `antichain` | Canonicalização compartilhada (`minimal`) para formas normais de reticulados distributivos finitos usadas pelas álgebras de intervalo e cofibração. |
| `record_telescope` | Operações de registro nomeado elaboradas para as regras Σ ordinárias do núcleo via substituição ordenada e planos de escrita parcial. |

O caminho de admissão nativo portátil em `verum_proof` usa os verificadores de
substituição e normalização para um julgamento exato. A certificação de código-fonte
adiciona o analisador sintático e o elaborador com escopo a esse caminho. Outras
regras de `CoreTerm`, adaptadores de solucionadores e manifestos de bootstrap têm
obrigações de confiança separadas; citar um verificador nativo não estabelece a
correção desses adaptadores.

---

## 2. Camada de confiança B — a camada diferencial e de registro {#2-trust-layer-b-the-differential-and-registry-layer}

| Módulo | Papel |
|--------|-------|
| `differential` | Estrutura de testes diferenciais de núcleo — executa cada certificado em todos os núcleos registrados. |
| `differential_fuzz` | Fuzzer de mutação baseado em propriedades sobre o registro de núcleos (gramática de mutação de 11 variantes). |
| `kernel_registry` | Trait de registro de N núcleos `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algoritmo C) + agregador `verify_all` que produz um `AgreementVerdict`. |

Esses módulos expõem a confiança de *implementação do núcleo* em tempo de
auditoria (`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Camada de confiança C — o registro de auditoria e a metassolidez {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Módulo | Papel |
|--------|-------|
| `zfc_self_recognition` | O registro de auditoria `KernelRuleId` de 7 regras + decomposição ZFC + inacessível por regra. |
| `reflection_tower` | Pegadas declaradas e diagnósticos de reflexão finita; `StructuralOnly`, sem descarregamento de prova ([torre de reflexão](./reflection-tower.md)). |
| `reflection` | Primitivas de reflexão em metanível (codificação de Gödel, reflexão de termos). |
| `godel_coding` | Numeração de Gödel para manipulação de provas em metanível. |

Esses módulos organizam a metateoria pretendida e seus diagnósticos. Uma amostra
finita, uma pegada cardinal declarada ou uma entrada bibliográfica não é uma prova
do teorema matemático nomeado. Em particular, este registro não estabelece uma
forma de contornar os teoremas da incompletude de Gödel.

---

## 4. Sistema de tipos arquiteturais (ATS-V) {#4-architectural-type-system-ats-v}

| Módulo | Papel |
|--------|-------|
| `arch` | Seis primitivas arquiteturais de nível superior — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (as relações de composição residem em `arch_composition`, e a classificação de estratos MSFS em `MsfsStratum`). |
| `arch_parse` | Analisador de argumentos nomeados de `@arch_module(...)` → `Shape`. |
| `arch_phase` | A fase de verificação de tipos arquiteturais — conectada ao pipeline do compilador. |
| `arch_anti_pattern` | O catálogo de 46 antipadrões (`ATS-V-AP-001`..`ATS-V-AP-046`) com códigos de erro estáveis cobrindo arquitetura estrutural, MTAC, higiene de articulação e honestidade de provas. |
| `arch_composition` | Álgebra de composição `Shape ⊗ Shape`. |
| `arch_corpus` | Invariantes de corpus entre cogs (detecção de ciclos, regressão transitiva de ciclo de vida). |
| `arch_mtac` | Primitivas do Cálculo Arquitetural Modal-Temporal (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Sondas executáveis de contraexemplo — uma sonda falsificável `Shape` + `DiagnosticContext` por código do elenco de antipadrões. |
| `arch_rows` | Álgebra de linhas de capacidades orientada à inferência (reticulado sem topo `⊤`, produto de proveniência, composição `carry(T)` e verificações de fluxo de domínio). |
| `arch_counterfactual` | Motor de raciocínio contrafactual + extração de métricas. |
| `arch_adjunction` | Analisador de adjunções para refatoração (4 adjunções canônicas). |
| `arch_yoneda` | Verificador de equivalência de Yoneda conforme a especificação ATS-V §20.7. |
| `arch_capability_inference` | Ontologia de capacidades — resolvedor de chamada de primitiva → `Capability` alimentando `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Travessia transitiva de grafo de pares para verificações ATS-V em múltiplos saltos (AP-019 FoundationDowngrade, etc.). |

Para a documentação da superfície, consulte
[Arquitetura como Tipos](../architecture-types/index.md).

---

## 5. Metas de verificação e despachantes {#5-verification-goals-dispatchers}

| Módulo | Papel |
|--------|-------|
| `verification_goal` | Tipo unificado `VerificationGoal` — a superfície única de verificação que cobre contratos de função, proposições de teoremas e predicados de tipos de refinamento. |
| `separation_logic` | Primitivas de lógica de separação sensíveis ao heap — a superfície de verificação para programas com estado ([lógica de separação](./separation-logic.md)). |
| `cert` | Envelope não confiável de solucionador `SmtCertificate` (versionado por esquema, carregando bytes de rastro opacos e um hash de obrigação). `replay_smt_cert` valida metadados do envelope e rejeita todos os envelopes reconhecidos com `KernelError::UnsupportedSmtCertificate` porque rastros opacos de solucionadores carecem de reconstrução de prova verificada; solucionadores automatizados não são removidos da TCB por este envelope. |
| `intrinsic_dispatch` | Despacho de diagnósticos intrínsecos. Sinalizadores computados e citações produzem evidência estrutural; eles não provam o teorema nomeado por uma anotação. |
| `inductive` | Registro de tipos indutivos + analisador de positividade estrita (`K-Pos`). |
| `infer` | Maquinário de inferência de tipos para a superfície mais ampla do núcleo. |

---

## 6. Infraestrutura categórica e cúbica {#6-categorical-and-cubical-infrastructure}

Uma parte substancial do núcleo fornece primitivas ∞-categóricas e cúbicas
usadas pelos corpora de provas. Cada módulo corresponde a uma estrutura
matemática nomeada:

| Módulo | Estrutura matemática |
|--------|----------------------|
| `adjoint_functor` | Teorema do Funtor Adjunto (HTT 5.5.2.9 / Special AFT) — regra algorítmica de núcleo V0 construindo pares adjuntos L ⊣ R a partir de condições de conjunto-solução. |
| `cartesian_fibration` | Fibrações cartesianas / cocartesianas (HTT 3.1) + Straightening / Unstraightening (HTT 3.2.0.1) — regras algorítmicas de núcleo. |
| `cofibration` | Cálculo cúbico de cofibrações — subsunção de intervalo e álgebra de fórmulas de face. |
| `factorisation` | Sistemas de fatoração em (∞,1)-categorias — regra algorítmica de núcleo V0 (HTT 5.2.8). |
| `grothendieck` | Construção de ∞-Grothendieck (HTT 5.1.4) — regra algorítmica de núcleo. |
| `infinity_category` | Infraestrutura nativa de núcleo (∞,n)-categórica. |
| `infinity_topos` | Infraestrutura de (∞,1)-topos — regra algorítmica de núcleo (Lurie HTT 6.1). |
| `interval` | Álgebra livre de intervalo de De Morgan (`IntervalLiteral` / `IntervalExpr`), distinta de cofibrações de extremidade e termos de universo fibrante. |
| `limits_colimits` | Limites e colimites em (∞,1)-categorias — regra algorítmica de núcleo (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Bicategoria de frações de Pronk (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Subcategorias reflexivas (HTT 5.2.7) — regra algorítmica de núcleo. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Regras derivadas estritas de `Glue` sobre uma face total ou cobertura parcial finita (`GlueCover`), incluindo projeção especializada de campo `Equiv<T, A>` e substituição de intervalo em coordenada única. |
| `truncation` | n-truncamento τ_{≤n} para (∞,1)-categorias — regra algorítmica de núcleo V0 (HTT 5.5.6). |
| `universe_ascent` | Regra de núcleo de coerência categórica `K-Universe-Ascent` + `UniverseTier` — verifica se aplicações de metaclassificadores `M_stack(α)` ascendem a hierarquia de universos de forma sólida. |
| `whitehead` | Critério de Whitehead para (∞,n)-equivalência — regra algorítmica de núcleo V0 (HTT 1.2.4.3 generalizado). |
| `yoneda` | Mergulho de Yoneda + ∞-extensões de Kan — regras algorítmicas de núcleo. |

Esses módulos citam a literatura matemática publicada; seu conteúdo
é admitido sob marcadores `@framework(...)` visíveis na
[auditoria de axiomas de arcabouço](./framework-axioms.md).

---

## 7. Adaptadores de solidez {#7-soundness-adapters}

| Módulo | Papel |
|--------|-------|
| `axiom` | Construtor `CoreTerm::Axiom` — o único caminho de uma citação externa para um termo verificável pelo núcleo. |
| `framework_citation` | `@framework(name, "...")` → camada de dados `FrameworkCitation` + coletor de manifesto. |
| `accessibility` | Adámek-Rosický 1.26 — fechamento algorítmico por colimites λ-filtrados de categorias κ-acessíveis (o segundo pivô estrutural do MSFS após a construção de Grothendieck HTT 5.1.4; desbloqueia o Passo 4 da parte β do MSFS §6.1 e a construção do Lema 10.3 (ι, r) baseada em AR-AFT). |
| `foundation_profile` | O enum `FoundationProfile` — 10 variantes abrangendo a família ZFC (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), a família MLTT (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical` e `Cic`. Orienta a classificação de fundamentação por corpus + filtragem de auditoria. |
| `foreign_system` | O enum `ForeignSystem` — fonte única da verdade para os 7 sistemas de provas externos contra os quais o Verum exporta / reverifica (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Registra resultados de ponte explicitamente assumidos em um `BridgeAudit` para consumidores dos auxiliares de ida e volta e coerência. |
| `eps_mu` | Verifica condições em termos de articulação e atuação fornecidos. A testemunha τ geral permanece uma suposição de ponte. O inventário de esquemas, portanto, omite a regra geral de tipagem `K_Eps_Mu`. |
| `depth` | Testemunhas de profundidade de iteração M para a família de refinamento — tanto `m_depth` (de valor finito, Diakrisis T-2f*, usada pela linha de base `K-Refine`) quanto `m_depth_omega` (de valor ordinal via prefixo na forma normal de Cantor abaixo de ε₀, estratificação transfinita do Teorema 136.T, usada por `K-Refine-omega`). |

### 7a. O submódulo `soundness/` {#7a-the-soundness-submodule}

O submódulo `soundness/` contém emissores de modelos de regras para assistentes de
provas externos. Eles são separados da certificação nativa de código-fonte. Um
modelo gerado pode assumir suas próprias regras de tipagem, postular um resultado ou
provar uma afirmação sobre uma representação simplificada; a aceitação por um
provador externo isoladamente não estabelece a solidez da implementação do Verum nem
a correspondência com um teorema original do corpus. Os módulos incluem:

| Módulo | Papel |
|--------|-------|
| `soundness::mod` | Detém o inventário canônico de status de regras, suposições IOU registradas e verificações de deriva. Registra recusas nativas e julgamentos de modelo ausentes separadamente. |
| `soundness::lean` | Emite os esquemas abstratos `Typing` suportados e suas provas de construtores em Lean. |
| `soundness::coq` | Emite os esquemas abstratos `Typing` suportados e suas provas de construtores em Coq. |
| `soundness::isabelle` | Emite uma prova para o fragmento estrutural cobrindo variáveis, universos, funções dependentes e pares dependentes. |
| `soundness::agda` | Emite um inventário de regras em Cubical Agda. O artefato registra citações e omissões e não fornece provas de tipagem. |
| `soundness::discharge_status` | Define o `DischargeStatus` separado usado pelos manifestos de atestação de bootstrap e geração de código. |
| `soundness::kernel_v0_manifest` | A tabela de verificadores de manifesto `kernel_v0` (10 regras de bootstrap: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Analisador de resolução de dependências. Relata `dependencies_resolved` separadamente de `proof_status` e `unverified_theorems`; ele não verifica a tipagem de aplicações de prova. |
| `soundness::corpus_export` | Serializador de corpus por fundamentação. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | Tradutores de AST → expressão / script de tática por fundamentação. |

`verum audit --trust-extension-report` classifica as regras em
`canonical_rules()` como `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported` ou `ModelUnavailable`. A classificação `Proved`
diz respeito ao esquema abstrato da regra. [Axiomas de arcabouço](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Atestação de geração de código {#8-codegen-attestation}

| Módulo | Papel |
|--------|-------|
| `codegen_attestation` | Manifesto de descarregamento de núcleo por passo da geração de código (teoremas de simulação no estilo CompCert). |

A porta de auditoria `verum audit --codegen-attestation` percorre a
invariante por passo de cada etapa da geração de código.

---

## 9. Táticas + infraestrutura de provas {#9-tactic-proof-infrastructure}

| Módulo | Papel |
|--------|-------|
| `tactic_elaborator` | Elaboração de tática para termo de prova — conecta corpos de prova em Verum (blocos `proof { ... }`) a valores `Certificate` verificáveis pelo núcleo via `CoreTerm`. |
| `tactics_industrial` | Infraestrutura de táticas de grau industrial — táticas de produção (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) que fecham submetas por procedimentos de decisão ou recursão estrutural, e **não** por delegação SMT. |
| `proof_tree` | `KernelProofNode` + base de reprodução de árvores de prova para consumo nativo do Verum, canônico e no formato de prova ALETHE. |
| `proof_view` | Explorador interativo de estado de prova — superfície atual para percorrer passo a passo a árvore de inferência do núcleo. |
| `mechanisation_roadmap` | Os manifestos do roteiro de mecanização HTT + Adámek-Rosický — regra algorítmica de núcleo V0 fixando a trajetória desde admissões citadas até descarregamentos totalmente verificados pelo núcleo. |

---

## 10. Ida e volta + formato cruzado {#10-round-trip-cross-format}

| Módulo | Papel |
|--------|-------|
| `round_trip` | Compara termos fornecidos por meio de operações estruturais e de forma canônica. `check_round_trip_v2` registra as suposições de ponte que utiliza. O inventário de esquemas omite a regra geral de tipagem `K_Round_Trip`. |
| `cross_format_gate` | Porta rígida de CI entre formatos — matriz de cobertura rastreando quais provas são exportadas para qual provador, expondo lacunas ao pipeline de auditoria. |

Esses módulos registram verificações de tradução e cobertura. A fronteira pública de
admissão de [exportação de provas](./proof-export.md) permanece separada: uma
exportação externa com perdas é rejeitada em vez de ser emitida como um certificado.

---

## 11. Desempenho + cache {#11-performance-caching}

| Módulo | Papel |
|--------|-------|
| `normalize_cache` | `NormalizeCache` — memorização em DashMap para `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` indexada por um hash estrutural estável; o caminho rápido de `definitional_eq`. |
| `ordinal` | Aritmética ordinal nativa para o núcleo — forma normal de Cantor com extensões para grandes cardinais; consumida pelo maquinário de profundidade modal (`depth::m_depth_omega`) e pela torre de reflexão. |

---

## 12. O ponto de entrada da biblioteca {#12-the-library-entry-point}

| Módulo | Papel |
|--------|-------|
| `lib` | O arquivo `lib.rs` do crate — reexporta a API pública mais o código de integração (a constante `KERNEL_RULE_NAMES`, a reexportação da API pública `KernelProofNode`, o auxiliar `record_inference`, etc.). |

---

## 13. Resumo da contagem de módulos {#13-module-count-summary}

```text
Camada A — núcleo irredutível e sintaxe central : 12 arquivos
Camada B — diferencial / registro               :  3 arquivos (incl. KernelV0Kernel em kernel_registry.rs)
Camada C — metassolidez                         :  4 arquivos
ATS-V                                           : 14 arquivos (incl. arch_probe, arch_rows, arch_capability_inference, arch_transitive)
Metas de verificação / despachantes             :  6 arquivos
Infraestrutura categórica e cúbica              : 19 arquivos (16 de nível superior + 3 arquivos sob total_glue/)
Adaptadores de solidez                          : 20 arquivos (8 de nível superior + 12 arquivos sob soundness/)
Atestação de geração de código                  :  1 arquivo
Táticas / árvore de prova                       :  5 arquivos
Ida e volta / formato cruzado                   :  2 arquivos
Desempenho / cache                              :  2 arquivos
Ponto de entrada da biblioteca                  :  1 arquivo (lib.rs)
                                                  ───────────
                                                    89 arquivos .rs no total
```

O núcleo irredutível da Camada A (`proof_checker.rs` + o driver auxiliar
`support.rs` que toda regra do núcleo consome para normalização e igualdade
definicional) é a base confiável legível por auditores. Todo o restante ou cita
a Camada A ou consome sua saída. `cargo test -p verum_kernel --lib` fixa uma
extensa suíte de testes de biblioteca mais testes de integração contra essa
fronteira.

---

## 14. Referências cruzadas {#14-cross-references}

- [Núcleo confiável](./trusted-kernel.md) — a arquitetura de regras em três
  camadas.
- [Arquitetura de três núcleos](./two-kernel-architecture.md) — Camada B.
- [Torre de reflexão](./reflection-tower.md) — Camada C.
- [Lógica de separação](./separation-logic.md) — a superfície de usuário do
  módulo `separation_logic`.
- [Axiomas de arcabouço](./framework-axioms.md) — o inventário de citações
  que consome `framework_citation`.
- [Arquitetura como Tipos](../architecture-types/index.md) — os módulos
  `arch_*`.
- [Protocolo de auditoria](../architecture-types/audit-protocol.md) — as portas
  que consomem tudo o que foi listado acima.
