---
sidebar_position: 13
title: "Protocolo de auditoria — executando os portões"
description: "Como executar, interpretar e arquivar os portões de auditoria arquitetural. O agregador de pacote, a semântica por portão e a superfície dupla de veredicto."
slug: "/pt-br/docs/architecture-types/audit-protocol"
locale: "pt-br"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Protocolo de auditoria — executando os portões {#audit-protocol-running-the-gates}

O maquinário em tempo de compilação do ATS-V emite diagnósticos; o **protocolo
de auditoria** é o fluxo de trabalho em tempo de execução que converte esses
diagnósticos em relatórios arquiváveis adequados para aprovação formal. O
protocolo gira em torno de uma única superfície CLI (`verum audit ...`) com um
pequeno conjunto de portões que se compõem em um **agregador de pacote**
de nível superior.

Esta página documenta:

1. O catálogo de portões de auditoria e o que cada um verifica.
2. O agregador de pacote e o escopo de sua evidência.
3. Como ler as saídas JSON, arquivá-las e integrá-las na CI.
4. A superfície dupla de veredicto (resumo voltado ao desenvolvedor + detalhe
   voltado ao auditor).

## 0. Terminação via Purpose declarado {#purpose-termination}

Uma auditoria ingênua não possui critério embutido de terminação: cada inspeção
pode revelar um refinamento, e o protocolo deriva para um polimento infinito.
Conforme
[CVE — terminação de auditoria via Purpose declarado](./cve/overview.md#purpose-disclosure),
a auditoria fecha relativamente ao **propósito declarado** de cada artefato:
o papel para o qual ele é construído, com limiares explícitos nos eixos K/V/E.

O campo `Shape.declarations.purpose: Maybe<Purpose>` do lado Verum carrega
esta declaração:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

A auditoria está **completa** quando a configuração de cada artefato atende
aos seus limiares declarados. A invocação em modo estrito contra uma Shape
sem `Purpose` declarado é a colisão canônica de registro
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037): a auditoria
não possui critério de terminação e degenera em crítica perene.

**Quatro funções de cada rodada de auditoria** (conforme
[CVE — terminação de auditoria via Purpose declarado](./cve/overview.md#purpose-disclosure)):

1. **Diferenciadora** — determina em qual eixo o artefato está fechado e em
   qual não está.
2. **Direcionadora de metas** — compara a configuração observada com os
   limiares declarados.
3. **Tradutora** — converte defeitos observados em uma das três ações:
   reabastecer (Ação A), rebaixar (Ação B), excluir (Ação C).
4. **Terminadora** — emite o veredicto "auditoria completa" ou "outra rodada
   necessária".

A quarta função é o que distingue auditoria de crítica perene. Sem uma função
terminadora explícita, as três primeiras operam em vazio.

## 1. O catálogo de portões de auditoria — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` expõe cada portão como uma flag. As flags de portão despacham
por meio de uma cadeia `if / else if` mutuamente exclusiva (um portão por
invocação; apenas flags modificadoras como `--format`, `--backend`, `--strict`,
`--docker`, `--no-coord`, `--details` e `--direct-only` combinam-se com um
portão). O catálogo organiza seus portões em oito faixas:

### 1.1 Faixa de solidez do núcleo {#1-1-kernel-soundness-band}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--kernel-rules` | A lista de regras de inferência da base confiável (uma linha por regra com citação) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Reverifica cada teorema do projeto contra a base confiável | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Inventário abstrato de regras, cobertura por backend e arquivos de esquema Lean / Coq | `kernel-soundness/` (multi-arquivo) |
| `--trust-extension-report` | Instantâneo por regra classificando cada regra do núcleo por status de quitação / citação | `trust-extension/report.json` |
| `--external-prover-replay` | Executa o catálogo de esquemas de kernel-soundness via Lake (Lean 4), `coqc` (Coq/Rocq) e Isabelle; suporta `--backend` e `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Concordância certificado a certificado entre Rust ↔ `ReferenceChecker` em Lean sobre a bateria canônica | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | O manifesto auto-hospedado em Verum de `kernel_v0` vs sistema de arquivos | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Registro de intrínsecos do núcleo — cada entrada de despacho `kernel_*` | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Inventário de evidências de intrínsecos; status estrutural e zero quitações de prova | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Concordância entre três slots de núcleo (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Fuzzer de propriedades por mutação sobre o registro do núcleo | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Pegadas declaradas e diagnósticos finitos de reflexão, sem reprodução de teoremas | `reflection-tower.json` |
| `--codegen-attestation` | Status por passo de quitação pelo núcleo na geração de código (6 passos de codegen) | `codegen-attestation.json` |

### 1.2 Faixa ATS-V (tipos arquiteturais) {#1-2-ats-v-architectural-types-band}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--arch-discharges` | O catálogo de antipadrões de 46 padrões e 20 intrínsecos de núcleo ATS-V | `arch-discharges.json` |
| `--arch-coverage` | Densidade de anotações + relatório de Shape ausente | `arch-coverage.json` |
| `--arch-corpus` | Inventário por Lifecycle de cogs anotados | `arch-corpus.json` |
| `--counterfactual` | Bateria de cenários não destrutivos sobre Shapes | `counterfactual.json` |
| `--adjunctions` | Detecção de adjunções arquiteturais (4 pares canônicos) | `adjunctions.json` |
| `--yoneda` | Verificador de equivalência de Yoneda conforme spec §20.7 | `yoneda.json` |

### 1.3 Faixa de axiomas de framework + citações {#1-3-framework-axiom-citation-band}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--framework-axioms` | Lista de citações — cada marcador `@framework(name, "...")` | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Detecta pares de citações cujas provas são mutuamente inconsistentes | stdout (`--format plain\|json`) |
| `--framework-soundness` | Classificador de metadados de citação do lado do corpus; referências não certificam provas | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Inventário de fundação por cog (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Enumeração de marcadores `@accessibility(λ)` Diakrisis Axi-4 | stdout (`--format plain\|json`) |
| `--soundness-iou` | Regras não resolvidas por categoria, com contagens distintas para admissões, referências não verificadas, operações não suportadas e julgamentos de modelo ausentes | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Caminhador do grafo de aplicação para impacto de teoremas dependentes | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Resolução de dependências, com obrigações de teoremas não verificados relatadas separadamente | `apply-graph.json` |
| `--bridge-discharge` | Reprodução de locais de chamada `apply kernel_*_strict(...)` em corpo de prova via `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Admissões de marcadores de ponte + suas dívidas de citação | stdout (`--format plain\|json`) |

### 1.4 Faixa de higiene + coerência {#1-4-hygiene-coherence-band}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--hygiene` | Verificação de higiene de articulação: cada self-X fatora-se como `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Percorre funções livres de nível superior e rejeita ocorrências brutas não fatoradas de `self` (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | Enumeração de coord MSFS por cog (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Consistência de coord MSFS entre cogs (portão do supremo das coords citadas) | stdout (`--format plain\|json`) |
| `--no-coord` | Modificador em `verum audit` simples que ignora a auditoria padrão de coord por teorema | modificador para `verum audit` simples |
| `--coherent` | Coerência operacional: veredictos de certificado bidirecional α/ε | stdout (`--format plain\|json`) |
| `--epsilon` | Auditoria de promulgação do lado ε (dualidade Diakrisis 108.T) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Classificação sintática de corpo de prova em 9 categorias (sem reprodução de provas); pareia com `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Faixa de formato cruzado + exportação {#1-5-cross-format-export-band}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--round-trip` | Classificação de status de ida e volta da dualidade AC/OC 108.T (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Emissão por teorema em Coq (`.v`) e Lean 4 (`.lean`) verificada por `coqc` / `lean` (suporta `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Portão rígido de CI entre formatos nos backends estrangeiros obrigatórios (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | Grafo de classificação ontológica OWL 2 FS para o corpus | stdout (`--format plain\|json`) |

### 1.6 Faixa de mecanização e cobertura {#16-roadmap-coverage-band}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--htt-roadmap` | Cobertura de mecanização da Higher Topos Theory de Lurie (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Cobertura de mecanização de categorias localmente apresentáveis e acessíveis de Adámek–Rosický (1994) | stdout (`--format plain\|json`) |
| `--manifest-coverage` | Status de ligação dos campos de manifesto `Verum.toml` (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Topologia de classificação de Segurança Multinível (MLS) (funções/parâmetros classificados, fronteiras `@declassify`, contextos sink) | `mls-coverage.json` |
| `--verify-ladder` | Enumeração da escada de estratégia de verificação por cog | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | A verificação de monotonicidade ν-ordinal na escada de verificação | stdout (`--format plain\|json`) |

### 1.7 Faixa do lado de ferramentas {#1-7-tooling-side-band}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--proof-term-library` | Inventário de exemplos canônicos de termos de prova | `proof-term-library.json` |
| `--signatures` | Auditoria de assinaturas de proveniência de ida e volta entre formatos | `signatures.json` |
| `--attribute-registry` | Exportação do registro de atributos do compilador (`name`, `category`, `doc`) | `attribute-registry.json` (com `--format json`) |
| `--stdlib-layers` | Classificação em camadas da stdlib embarcada (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Auditoria de integridade e recibo de teoremas do arquivo de provas VBC embarcado | `proof-archive.{md,json}` |
| `--docker` | Modificador de backend de contêiner para `--cross-format-roundtrip` (executa `coqc` / `lean` em imagens canônicas) | modificador para `--cross-format-roundtrip` |

### 1.8 Agregador {#1-8-aggregator}

| Flag | Verifica | Saída |
|------|----------|-------|
| `--bundle` | Diagnósticos atuais de execução dos portões com identidade de execução e executável; nenhuma alegação agregada de prova | `bundle.json` |

Recibos vinculados à execução possuem identidades de invocação distintas mesmo
quando as entradas permanecem inalteradas. Resultados semânticos determinísticos
não tornam duas execuções a mesma execução.

## 2. O agregador de pacote {#2-the-bundle-aggregator}

`verum audit --bundle` orquestra os portões de auditoria configurados e
registra seus resultados de execução sob um novo ID de execução e hash de
executável. Ele não importa arquivos de relatório legados, cujas entradas e
invocação são desvinculadas. `checks_passed` relata a execução dos portões
configurados; `l4_load_bearing` é falso. O pacote não constitui evidência de
prova nem uma reprodução implícita de cada teorema de um repositório. Veja
[reprodução nativa](../tooling/native-proof-replay.md) para recibos de prova
de execução exata.

O significado de sucesso é específico de cada portão. Resolução de dependências,
consistência de metadados, amostras diagnósticas finitas e reprodução de
certificados respondem a perguntas diferentes. Um resultado positivo em um não
quita uma obrigação não verificada em outro.
`verum_kernel::verdict::VerificationVerdict::StructuralOnly` preserva essa distinção durante a
agregação de veredictos.

Para um fluxo de admissão de provas, arquive o enunciado fonte exato, suas
suposições explícitas, o recibo de elaboração e o resultado nativo do
certificado. Uma auditoria arquitetural verde ou a compilação externa
bem-sucedida de um esqueleto gerado não podem substituir esses artefatos.

## 3. Semântica portão por portão {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — o portão do catálogo {#3-1-arch-discharges-the-catalog-gate}

Despacha os 20 intrínsecos de quitação de núcleo do ATS-V (8 básicos, 4 de
superfície, 4 de motor operacional e 4 intrínsecos de fechamento adversarial)
e enumera todas as 46 entradas do
[catálogo de 46 padrões](./anti-patterns/overview.md)
(`AP-001`..`AP-046`) com códigos RFC estáveis e URLs de documentação,
gravando `target/audit-reports/arch-discharges.json`. O portão encerra com
código diferente de zero se qualquer intrínseco listado falhar no despacho.

A verificação de antipadrões por cog executa em `phase_ats_v` durante a
compilação e em todo o corpus sob `--arch-corpus`. O ATS-V **não** possui
atributo de supressão nem sobrescrita global de supressão: travessias
intencionais são declaradas por meio de pontes tipadas ou testemunhas (veja
[Pontes e testemunhas explícitas](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — bateria de cenários não destrutivos {#3-2-counterfactual-non-destructive-scenario-battery}

O portão contrafactual executa uma bateria sintética cobrindo cada produto
cartesiano canônico de
[`ArchProposition`](./mtac.md)
com o [conjunto base de 11 métricas `ArchMetric`](./counterfactual.md).
Cada entrada da bateria pergunta:

> *Dada esta Shape, se alterarmos uma primitiva, o invariante
> continua valendo?*

O portão da CLI executa uma bateria fixa de pinagem com 5 entradas que testa
intencionalmente todos os quatro resultados de `InvariantStatus` (`HoldsBoth`
na entrada 1, `HoldsNeither` nas entradas 2 e 3, `HoldsAltOnly` na entrada 4 e
`HoldsBaseOnly` na entrada 5), passando (`load_bearing: true`) se e somente se
cada entrada corresponder ao seu `expected_status` (`pin_ok: true`).

O JSON de saída carrega o `InvariantStatus` observado e esperado de cada
entrada da bateria (quatro braços: `HoldsBoth` / `HoldsBaseOnly` /
`HoldsAltOnly` / `HoldsNeither`) para que auditores possam confirmar que todos
os quatro ramos permanecem vivos sem reexecutar o portão.

### 3.3 `--differential-kernel` — concordância entre três slots de núcleo {#3-3-differential-kernel-two-kernel-agreement}

Executa a bateria canônica de certificados através do registro de **3 slots**
`verum_kernel::kernel_registry::KernelRegistry::default()`:

1. **`proof_checker`** (Algoritmo A) — verificação bidirecional de tipos
   com substituição explícita + WHNF (`verum_proof::proof_checker`,
   reexportado em `verum_kernel::proof_checker`), a base confiável no
   estilo LCF.
2. **`proof_checker_nbe`** (Algoritmo B) — normalização por avaliação
   independente com closures + citação indexada por nível
   (`verum_proof::proof_checker_nbe`, reexportado em
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Slot C) — invólucro de consistência de metadados de
   bootstrap em torno do Algoritmo A
   (`verum_kernel::kernel_registry::KernelV0Kernel`), verificando a aceitação
   do certificado mais a limpeza do manifesto, pegada fundacional limitada e
   despacho de intrínsecos estritos (não é uma implementação independente de
   verificação de termos).

Por certificado, o portão emite `verum_kernel::kernel_registry::AgreementVerdict`:

- `Unanimous` (etiqueta JSON `"unanimous_accept"`) — todos os núcleos
  registrados aceitam o certificado.
- `UnanimousReject` (etiqueta JSON `"unanimous_reject"`) — todos os núcleos
  registrados rejeitam (controle negativo intencional).
- `Disagreement` (etiqueta JSON `"disagreement"`) — os núcleos discordam,
  listando os nomes dos núcleos `accepting` e `rejecting` (reprova o portão;
  indica um bug de divergência entre verificadores).
- `Incomplete` (etiqueta JSON `"incomplete"`) — um verificador falhou em
  concluir operacionalmente ou menos de dois núcleos distintos executaram.

A concordância diz respeito aos certificados fornecidos. Ela não significa que
cada teorema fonte foi elaborado e verificado, e não constitui uma prova da
solidez dos próprios verificadores. Qualquer discordância reprova a auditoria.

### 3.4 `--differential-kernel-fuzz` — fuzzing de propriedades por mutação {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Construído em camada sobre `--differential-kernel`. Toma a lista de
certificados canônicos, aplica uma gramática de mutação de 11 variantes
(elevações de universo, trocas de subtermos, reescritas de ligadores, injeções
de aplicação, ...) e executa cada mutante através de cada núcleo. O invariante
de propriedade: todo mutante produz concordância unânime entre os núcleos.
Qualquer discordância é um bug do núcleo.

A campanha é limitada (padrão de 500 iterações, semente determinística
xorshift64*) para que discordâncias sejam reproduzíveis entre execuções.

### 3.5 `--reflection-tower` — diagnósticos estruturais {#3-5-reflection-tower-structural-diagnostics}

Inspeciona os quatro estágios nomeados do modelo: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` e
`AbsoluteBoundaryEmpty`. Seus dados consistem em pegadas de regras declaradas,
amostras finitas de testemunhas e citações.

O relatório carrega `proof_status: "structural_only"` e
`load_bearing: false`. Contagens positivas de estágios e amostras permanecem
disponíveis como diagnósticos; ambas as contagens de quitação de prova são
zero. O comando retorna diferente de zero porque nenhuma prova das obrigações
matemáticas nomeadas foi reproduzida.

Comparar índices cardinais declarados não estabelece um limite de
consistência. Verificar um número finito de índices de universo não estabelece
estabilização universal. Veja [Torre de reflexão](../verification/reflection-tower.md)
para o contrato completo de campos.

### 3.6 `--codegen-attestation` — status de quitação por passo {#3-6-codegen-attestation-per-pass-discharge-status}

O pipeline de codegen de Verum é uma cadeia de passos (rebaixamento VBC,
construção de SSA, alocação de registradores, alocação linear-scan, emissão
LLVM, emissão de código de máquina). Cada passo possui um invariante de solidez
publicado (por exemplo, "alocação de registradores preserva a semântica do
programa"). O portão codegen-attestation relata por passo:

- `Discharged` — o invariante possui uma prova publicada interna a Verum.
- `DischargedByFramework` — o invariante é resolvido por uma prova anterior
  citada em um framework registrado `(lemma_path, framework, citation)`.
- `AdmittedWithIou` — o invariante é admitido com uma dívida nomeada, porém não
  resolvida, citando literatura externa publicada (CompCert, Vellvm,
  CompCertELF, ...) e uma declaração correspondente em
  `core/verify/codegen_soundness/<tag>.vr`.
- `NotYetAttested` — o invariante é confiado apenas por revisão de código, sem
  nenhuma atestação registrada.

Todos os seis passos em `verum_kernel::codegen_attestation::manifest()`
carregam `AdmittedWithIou` com citações bibliográficas e declarações `.vr`
correspondentes; entradas individuais avançam para `DischargedByFramework` ou
`Discharged` à medida que suas provas de simulação são mecanizadas.

### 3.7 `--framework-axioms` — lista de citações {#3-7-framework-axioms-citation-roster}

Percorre cada marcador `@framework(name, "citation")` em axiomas, teoremas e
lemas; agrupa por framework; emite o inventário estruturado. Esta *é* a
fronteira externa de confiança do projeto.

Auditores que leem o inventário devem conseguir enumerar, por citação,
exatamente de quais corpora externos a solidez de provas do projeto depende.
Incompatibilidades de fundação e citação são capturadas por
[`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023) (a
fundação declarada contradiz o corpus `@framework` citado) e
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(o corpo do código usa construtos de uma fundação estrangeira sem uma ponte),
enquanto `--coord-consistency` sinaliza teoremas verificados que carecem de
citações `@framework(...)`.

### 3.8 `--kernel-soundness` — modelos externos de regras {#3-8-kernel-soundness-external-rule-models}

Emite arquivos de modelo de regras em `target/audit-reports/kernel-soundness/`.
Esses modelos e suas suposições devem ser revisados separadamente. Um
assistente externo aceitar uma definição ou axiomatização gerada não prova
que ela representa fielmente a implementação de Verum ou um teorema fonte. Esta
auditoria é distinta do comando público `verum export`, que rejeita exportações
de teoremas estrangeiros não suportadas. Veja
[Exportação de provas](../verification/proof-export.md).

## 4. Esquema JSON {#4-json-schema}

Versões de esquema pertencem a tipos individuais de relatório. Consumidores
devem despachar pelo tipo de relatório e sua versão suportada, não assumir que
todos os comandos de auditoria compartilham um único esquema.

| Relatório | Versão | Campos de autoridade de prova |
|---|---|---|
| `--proof-honesty` | `3` | Classificação sintática em nove categorias de corpo de prova (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); nenhum resultado de reprodução de provas. A honestidade de especificações (`ARH-001` proposição `true` vazia/padrão, `ARH-002` pós-condição vazia/tautologia, `ARH-003` eco de suposição `ensures ⊆ requires`, `ARH-004` pré-condição contraditória) é aplicada separadamente em `crates/verum_verification/src/contract_honesty.rs` com travessia limitada em profundidade (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` conta derivações abstratas de esquema de tipagem. `external_replay` é `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` e `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Classificações de regras, citações não resolvidas e justificativas. |
| `--soundness-iou` | `3` | Totais e linhas separados para cada tipo de regra não resolvida. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, contagens diagnósticas positivas e contagens de quitação separadas iguais a zero. |

O relatório apply-graph expõe `dependencies_resolved` para cada teorema
separadamente de `proof_status` e do total `unverified_theorems`. Esquemas
desconhecidos exigem um adaptador explícito; não interprete silenciosamente a
ausência de status de prova como certificação bem-sucedida.

Para relatórios de intrínsecos, `computed`, `cited` e `needs_structural_args`
descrevem a origem da evidência. Para relatórios de reflexão,
`diagnostic_holds` descreve uma observação e `discharges: false` declara seu
limite de prova. Preserve essas distinções em painéis e arquivos.

## 5. Integração com CI {#5-ci-integration}

Um pipeline de CI típico executa `verum audit --bundle` em cada PR e na ponta
da branch principal:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Dois padrões que vale estabelecer:

1. **Arquive todo bundle.json na main.** Os arquivos `bundle.json` formam a
   *crônica de auditoria* do projeto — um registro ordenado cronologicamente do
   veredicto de cada revisão. Auditores revisam a crônica, não apenas o
   instantâneo mais recente.
2. **Compare veredictos por portão entre PRs.** Um PR que muda
   `arch-discharges` de `ok` para `violations` é mais informativo do que a
   contagem absoluta de violações. A CI deve destacar deltas.

## 6. A superfície dupla de veredicto {#6-the-dual-verdict-surface}

A saída simples oferece um resumo conciso para o desenvolvedor; o JSON preserva
observações detalhadas para revisão e arquivamento. Ambos devem reter o escopo
do resultado. Uma interface de usuário não deve transformar `structural_only`
em um selo de verificado apenas porque todas as flags diagnósticas são
positivas.

## 7. O que significa "load-bearing" {#7-what-load-bearing-means}

Interprete `load_bearing` sob o contrato do relatório que o produziu. Uma
verificação de consistência arquitetural não é uma prova de cada teorema do
projeto. Uma reprodução nativa bem-sucedida estabelece um julgamento formal
particular sob suas suposições declaradas; a correspondência com a fonte é
uma parte separada da certificação em nível de fonte.

As auditorias de intrínsecos, reflexão e apply-graph não carregam os termos de
prova necessários para suas obrigações matemáticas nomeadas. Suas observações
estruturais permanecem úteis, mas não podem adquirir autoridade de prova por
meio de um resumo de pacote, uma citação ou uma verificação bem-sucedida de
um enunciado diferente.

## 8. Pinos de vivacidade — a auditoria da auditoria {#8-liveness-pins-the-audit-s-audit}

Uma pergunta natural: *"como saber se os portões de auditoria não estão
passando silenciosamente?"* A resposta de Verum são **pinos de vivacidade** —
entradas sintéticas projetadas para *reprovar* no portão. Cada portão é
distribuído com ao menos um pino de vivacidade:

- A suíte de testes unitários de `verum_kernel`
  (`crates/verum_kernel/src/kernel_registry.rs`) fixa um
  `AlwaysAcceptKernel` sintético ao lado dos núcleos reais para que qualquer
  regressão de aceitação silenciosa em `KernelRegistry::verify_all` reprove
  na CI (enquanto o portão `--differential-kernel` da CLI executa
  `KernelRegistry::default()` com os três slots reais: `proof_checker`,
  `proof_checker_nbe` e `kernel_v0`).

Esses controles negativos detectam aceitação silenciosa e diagnósticos
quebrados nos casos exercitados. Eles fortalecem a evidência de teste, mas
não constituem uma prova de solidez do verificador nem certificam declarações
não testadas do corpus.

## 9. Intrínsecos diagnósticos adversariais {#9-adversarial-diagnostic-intrinsics}

O registro de intrínsecos inclui verificações que tratam de padrões de ataque
sobre a superfície declarativa do ATS-V. Seus resultados são diagnósticos
estruturais, não provas das declarações de axiomas anotadas. Veja
[modelagem de ameaças adversariais](./red-team.md) para o catálogo de ataques:

| Intrínseco | Padrão | Propósito diagnóstico |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Toda `Capability.CustomCapability(tag)` deve ter sua `tag` registrada antes de passar pela fase ATS-V. Bloqueia injeção de capacidades falsas de alto privilégio. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` exige fechamento CVE completo independentemente da flag `strict` — o status de Teorema implica semanticamente CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Um veredicto de equivalência de Yoneda só é vinculante quando a lista `agreements` abrange toda a lista canônica de 5 observadores. Bloqueia fabricação por observador único. |
| `kernel_arch_consumes_format_check`                | AT-5   | Entradas do campo `consumes` devem corresponder a `<resource>/<positive_int> <unit>`. Violações de formato aparecem como AP-025 DeclarationDrift. |

AT-4 (travessia de caminho de composição na resolução de `composes_with`) é
delegado ao carregador de módulos; documentado por completude em
[modelagem de ameaças adversariais](./red-team.md).

Esses nomes possuem declarações em Verum e braços `dispatch_intrinsic`
correspondentes. Verificações de alinhamento entre lados, incluindo
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, conseguem detectar deriva
entre esses registros. O alinhamento não fornece uma prova de um teorema
anotado: seu enunciado, premissas e termo de prova ainda exigem verificação
efetiva.

## 10. A camada transitiva de resolução de pares {#10-the-transitive-peer-resolution-layer}

A maioria das verificações do ATS-V é *local* — elas inspecionam a forma
declarada de um único cog contra seu próprio corpo. Duas verificações operam
no nível *entre cogs*: AP-019 `FoundationDowngrade` e AP-024
`TransitiveLifecycleRegression`. Ambas percorrem o grafo `composes_with`, mas
os percursos comportam-se de forma diferente das verificações locais em dois
aspectos:

1. **O grafo é construído incrementalmente.** A forma `@arch_module(...)`
   analisada de cada cog é registrada conforme é compilada, construindo um
   registro de pares com escopo de sessão. Um par não registrado quando o
   resolvedor executa é silenciosamente ignorado (sem falso positivo). A
   arquitetura de passo único é preservada.
2. **O percurso é sensível à profundidade.** A deriva direta de um salto já é
   capturada pela verificação padrão de resolução de pares. A camada transitiva
   caminha *mais fundo* — apenas profundidade `≥ 2` — de modo que produz uma
   classe diagnóstica estritamente diferente.

### 10.1 O caminhador transitivo {#10-1-the-transitive-walker}

Um caminhador em profundidade itera o grafo de pares a partir de um cog
inicial, visitando todo cog alcançável com prevenção de ciclos e um fusível de
profundidade de **32** saltos (suficiente para todo grafo real observado).
Cada visita carrega o `path` percorrido, a `shape` do cog visitado e a
`depth` atual; chamadores filtram por `depth ≥ 2` para isolar a classe
transitiva.

Dois adaptadores de política usam o caminhador:

- `resolve_transitive_lifecycle_regressions` — relata qualquer par alcançável
  cujo `Lifecycle.rank()` seja estritamente **menor que** o do cog inicial
  (`Theorem(6) > ... > Retracted(0)`), expondo a tupla
  `(intermediate, terminal, regressed_lifecycle)`.
- `resolve_transitive_foundation_downgrades` — relata qualquer par alcançável
  cuja `foundation` seja distinta da fundação do cog inicial e mutuamente não
  subsumida a ela, expondo a tupla `(peer, peer_foundation, self_foundation)`.

Ambos os adaptadores são *funções puras* sobre o instantâneo do registro de
pares — reexecutáveis, determinísticos e idempotentes.

### 10.2 Ligação ao pipeline de auditoria {#10-2-wiring-into-the-audit-pipeline}

A fase ATS-V de cada cog chama os dois adaptadores contra o registro de pares
da sessão, preenchendo dois novos campos de contexto diagnóstico. Os emissores
regulares de AP-019 e AP-024 então os consomem junto aos achados de aresta
direta, de modo que o relatório de auditoria de um único cog contém tanto
violações imediatas quanto transitivas.

O caminho rápido por atributo (usado quando nenhum registro de pares está
disponível) deixa esses campos vazios: alegações entre cogs só são suportadas
no ponto de entrada ciente do registro que tira um instantâneo do grafo de
pares antes de resolver.

### 10.3 Verificando a camada {#10-3-verifying-the-layer}

A suíte de fixação entre lados inclui quatro pinos dedicados a esta camada; veja
[Testes de fixação entre lados §7](./cross-side-pin#7-transitive-peer-walker-pins)
para o contrato completo.

Observe que `verum audit --arch-discharges` despacha os 20 `arch_intrinsics`
estáticos e enumera `AntiPatternCode::full_list()` sem percorrer grafos por
cog; a resolução transitiva de ciclo de vida e fundação executa via
`verum_kernel::arch_transitive` durante os passos de compilação cientes de
sessão (`phase_ats_v`), enquanto `verum audit --arch-corpus` relata resumos de
violações por cog (`{"code", "name", "summary"}`) sobre o corpus analisado.

### 10.4 Reutilizando o caminhador {#10-4-reusing-the-walker}

Antipadrões entre cogs que exijam travessia sensível à profundidade podem
compartilhar este caminhador para que a prevenção de ciclos e o limite de
profundidade de 32 saltos permaneçam uniformes em todo o catálogo de
auditoria:

- AP-018 `MissingHandoff` — inspeciona arestas diretas em busca de
  capacidades exigidas de pares ausentes em `exposes`; transferências
  transitivas de capacidade através de cogs intermediários ficam fora de sua
  verificação de aresta direta.
- AP-022 `CapabilityLaundering` — realiza seu próprio percurso em múltiplos
  saltos na cadeia de privilégios em vez de compartilhar o caminhador
  transitivo de pares.

Adaptadores que precisam apenas da *primeira* violação podem interromper
antecipadamente a travessia — uma otimização útil para grafos de pares com
alto fan-out.

## 11. Referências cruzadas {#11-cross-references}

- [Visão geral dos antipadrões](./anti-patterns/overview.md) — o catálogo de 46
  padrões que o portão `--arch-discharges` consome.
- [Modelagem de ameaças adversariais](./red-team.md) — exposição detalhada
  dos vetores de ataque AT-1..AT-10 e seus fechamentos.
- [Testes de fixação entre lados](./cross-side-pin.md) — disciplina de
  alinhamento núcleo ↔ Verum que evita deriva no catálogo de quitações.
- [Superfície de operacionalização](./operationalisation.md) — os auxiliares de
  dados puros que os relatórios de auditoria citam.
- [Raciocínio contrafactual](./counterfactual.md) — o motor subjacente para o
  portão `--counterfactual`.
- [Adjunções](./adjunctions.md) — o reconhecedor para o portão
  `--adjunctions`.
- [Verificação → portões de solidez](../verification/soundness-gates.md) — a
  formalização em nível de predicado de cada portão.
- [Verificação → núcleo confiável](../verification/trusted-kernel.md) — a base
  confiável contra a qual os portões kernel-recheck e differential-kernel
  verificam.
- [Ferramentas → CLI](../tooling/cli.md) — a superfície completa da CLI
  `verum audit`.
