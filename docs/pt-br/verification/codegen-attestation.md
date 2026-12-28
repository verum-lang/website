---
sidebar_position: 11
title: "Atestação de geração de código — compilação verificada no estilo CompCert"
description: "Atestação de descarga pelo núcleo por passagem para as seis passagens de geração de código, rastreando os status Discharged, DischargedByFramework, AdmittedWithIou e NotYetAttested."
slug: "/pt-br/docs/verification/codegen-attestation"
locale: "pt-br"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Atestação de geração de código — compilação verificada no estilo CompCert {#codegen-attestation-compcert-style-verified-compilation}

Uma prova de `theorem T` só é sólida até o ponto em que o *compilador*
que produziu o binário em execução é sólido. O pipeline de verificação do
Verum conduz as provas por `verum_kernel`; o pipeline de geração de código
(VBC → LLVM → código de máquina) as conduz por seis
passagens canônicas. A **atestação de geração de código** é a superfície
de auditoria que rastreia, *por passagem*, se o invariante de preservação
semântica da passagem é descarregado pelo núcleo, admitido com um IOU
publicado ou não atestado (`NotYetAttested`).

A disciplina espelha o **CompCert** (Leroy 2009), que anexa *teoremas de
simulação* por passagem provando que cada fase do compilador preserva o
comportamento observável. O manifesto de atestação do Verum em `verum_kernel::codegen_attestation`
registra o invariante, a obrigação de prova e o status de descarga de cada passagem para que
as passagens possam avançar individualmente de IOUs admitidos para provas de
arcabouço citadas ou provas descarregadas pelo núcleo.

Esta página documenta os seis identificadores de passagem, os quatro status de
atestação, o registro `PassAttestation` e esquema JSON, e o portão de auditoria.

## Início rápido {#quick-start}

Modele o status de atestação por passagem registrado ao longo das passagens canônicas de geração de código do Verum:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. As seis passagens canônicas de geração de código {#1-the-six-canonical-codegen-passes}

O pipeline de geração de código AOT do Verum percorre seis passagens canônicas:

```text
   VBC bytecode
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  invariante genérico de regalloc
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  alocador linear-scan
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  forma final da LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  fronteira caixa-preta da LLVM
   └──────────────────────────┘
        ↓
   binário nativo
```

Cada entrada em `CodegenPassId` carrega um *invariante de simulação* afirmando
que a passagem preserva o comportamento observável, pareado com um intrínseco de
descarga pelo núcleo chamado `kernel_<pass_tag>_preserves_semantics` e um módulo
de citação em `core/verify/codegen_soundness/<pass_tag>.vr`.

| Passagem | Tag | Implementação | Intrínseco do núcleo |
|------|-----|----------------|------------------|
| Rebaixamento de VBC | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| Construção SSA | `ssa_construction` | `mem2reg` da LLVM (delegado) | `kernel_ssa_construction_preserves_semantics` |
| Alocação de Registradores | `register_allocation` | invariante genérico | `kernel_register_allocation_preserves_semantics` |
| Regalloc Linear-Scan | `linear_scan_regalloc` | o alocador padrão | `kernel_linear_scan_regalloc_preserves_semantics` |
| Emissão de LLVM IR | `llvm_emission` | cauda do pipeline AOT | `kernel_llvm_emission_preserves_semantics` |
| Emissão de Código de Máquina | `machine_code_emission` | backend da LLVM (caixa-preta) | `kernel_machine_code_emission_preserves_semantics` |

A fronteira `MachineCodeEmission` é a *transição de confiança* —
além desse ponto, o trabalho acontece dentro da LLVM, que está fora da
TCB do Verum. A atestação nessa passagem é, portanto, um
*marcador de fronteira* (cuja carga útil diz «confiamos na LLVM neste
ponto») em vez de uma prova de descarga interna.

## 2. Os quatro status de atestação {#2-the-four-attestation-statuses}

`AttestationStatus` é um alias de tipo para a enumeração canônica
[`DischargeStatus`](./trusted-kernel.md) compartilhada com o
manifesto `kernel_v0`. Fonte única da verdade em todo manifesto do Verum
que rastreia descarga de solidez.

`DischargeStatus` possui quatro construtores:

| Status                  | Carga útil | Significado |
|-------------------------|---------|---------|
| `Discharged`            | —       | Provado internamente pelo núcleo. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — p. ex., `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Resolvido por um arcabouço de origem registrado. |
| `AdmittedWithIou`       | `{ iou }` — o identificador da obrigação nomeada mas não resolvida. | Lacuna explicitamente admitida; não é limpo em auditoria. |
| `NotYetAttested`        | —       | Nenhuma atestação registrada; confiado apenas por revisão de código. |

| Status | Limpo em auditoria | Significado |
|--------|:-----------:|---------|
| `Discharged` | Sim | A passagem carrega uma prova de simulação *descarregada pelo núcleo*. A obrigação de prova associada foi mecanizada e reverificada através da base confiável. |
| `DischargedByFramework` | Sim | O IOU da passagem é **resolvido** por uma prova de origem examinada em um arcabouço registrado (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). A tripla de citação `(lemma_path, framework, citation)` fixa um artefato específico de origem que um revisor pode verificar independentemente. **Aceitável para L4.** |
| `AdmittedWithIou { iou }` | Não | A passagem é admitida com um IOU de propriedade estrutural *nomeado mas não resolvido*. A carga útil `iou` nomeia o lema ausente — explícita sobre a lacuna, e não aceitável para L4 sem uma citação de origem fixada ou prova no núcleo. |
| `NotYetAttested` | Não | A passagem *não* possui atestação — confiada apenas por revisão de código. |

### 2.1 O ciclo de vida da descarga {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (sem prova)        (IOU nomeado mas    (resolvido por prova      (provado,
                       não resolvido)      citada de origem)         verificado pelo núcleo)
   confiado por       lacuna honesta com   delegação de confiança    estrutural
   revisão de código  lema ausente         aceitável para L4         paridade com CompCert
```

Cada transição reduz a superfície de extensão de confiança em um
nível. O predicado `is_audit_clean()` retorna verdadeiro para os
dois estados mais à direita; ambos são aceitáveis para L4 para o veredito
*limpo* do portão de auditoria.

Cada passagem em `verum_kernel::codegen_attestation::manifest()` carrega
`AdmittedWithIou` com um IOU concreto da literatura (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 e Wang-Wilke-Leroy
POPL 2020 §6) e uma declaração correspondente `core/verify/codegen_soundness/<tag>.vr`.
A promoção para `DischargedByFramework` requer fixar cada
citação de origem como uma tripla estruturada `(lemma_path, framework, citation)`.

Para um exemplo prático de entradas `DischargedByFramework`, o manifesto
`kernel_v0` registra suas seis regras descarregadas por arcabouço — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` e `K-Sub` — com
citações `mathlib4` / `lean4_stdlib`. Veja [kernel_v0](./kernel-v0.md) §7.

## 3. O registro PassAttestation {#3-the-passattestation-record}

Cada entrada em `verum_kernel::codegen_attestation::manifest()` é um
`PassAttestation` carregando quatro campos (com `kernel_intrinsic` derivado via
`pass.kernel_intrinsic_name()` e incluído no relatório JSON de auditoria):

| Campo               | Papel |
|---------------------|------|
| `pass`              | Identificador `CodegenPassId` da passagem de geração de código sendo atestada (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| Enunciado de uma linha do comportamento observável que a passagem preserva. |
| `proof_obligation`  | Teorema concreto de simulação ou obrigação de fronteira necessária para descarregar o invariante. |
| `status`            | O status de atestação (`AttestationStatus`, alias para `DischargeStatus`). |

`proof_obligation` enuncia o objetivo formal de simulação literalmente no
relatório de auditoria:

- **Rebaixamento de VBC**: para todo termo AST bem tipado `e` e contexto de
  avaliação `K`, `K[e] ⇓ v` sse `lower(K)[lower(e)] ⇓ lower(v)` na semântica
  operacional da VBC.
- **Construção SSA**: para todo sítio `alloca` `a` elevado a um valor SSA
  `v`, carregamentos dominados pelo armazenamento definidor de `a` avaliam para `store(v)`
  após `mem2reg`.
- **Alocação de Registradores**: a cobertura de intervalo de vida de cada
  registrador virtual concorda com o fluxo de dados de entrada em todo ponto do programa.

Os invariantes e obrigações aparecem literalmente na saída da auditoria para que
auditores possam inspecioná-los diretamente sem tradução.

## 4. O portão de auditoria — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` lê `verum_kernel::codegen_attestation::manifest()`,
faz verificação cruzada de que toda entrada não pendente possui tanto um arquivo de
citação `core/verify/codegen_soundness/<tag>.vr` correspondente quanto um despachante
intrínseco `kernel_<tag>_preserves_semantics` registrado, imprime um resumo em texto simples ou
JSON (`--format plain|json`) e grava
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

O relatório JSON registra `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed` e o vetor completo por passagem
(`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`). Citações `.vr` ausentes ou despachantes
do núcleo ausentes reprovam a verificação cruzada.

## 5. O diagrama de delegação de confiança {#5-the-trust-delegation-diagram}

A camada de atestação de geração de código situa-se *entre* a prova do lado
do núcleo de `theorem T` e o binário em execução:

```text
   theorem T ─[ reverificação no núcleo ]─────► prova admitida
                                                    │
                                                    │ usuário invoca verum build
                                                    ▼
   VBC bytecode do programa de T
                │
                │  seis passagens de geração de código, cada uma carregando
                │  uma atestação de preservação semântica
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → prova núcleo│
                │  DischargedByFramework → prova citada│
                │  AdmittedWithIou       → IOU nomeado │
                │  NotYetAttested        → só revisão  │
                └──────────────────────────────────────┘
                │
                ▼
   binário em execução que satisfaz operacionalmente T
```

Um binário é totalmente verificado sse *toda* passagem descarrega. Caso contrário, a
crônica de auditoria registra a lacuna explicitamente — quais passagens estão descarregadas,
quais delegam para arcabouços citados, quais carregam IOUs e quais dependem
apenas de revisão — para que a fronteira de confiança permaneça enumerável.

## 6. Por que isso importa na prática {#6-why-this-matters-in-practice}

Sem atestação de geração de código, a lacuna «o núcleo admitiu `T`, mas
a LLVM pode compilá-lo incorretamente» fica invisível para a crônica de auditoria.
Um erro (digamos) na construção SSA produziria silenciosamente um binário
que viola `T`, mesmo que `verum verify` relate sucesso.

O CompCert demonstrou que essa lacuna pode ser rastreada e fechada por passagem para
um compilador C realista. O Verum aplica a mesma disciplina de atestação por
passagem ao pipeline VBC → LLVM → código de máquina.

O papel do portão de auditoria é a contabilidade explícita da fronteira de confiança:
auditores lendo a crônica de um binário compilado pelo Verum veem quais passagens têm
provas descarregadas, quais carregam IOUs nomeados e quais dependem de revisão de código.

## 7. Portões de auditoria de mecanização relacionados {#7-the-mechanisation-roadmap}

O rastreamento de mecanização por área reside em `verum_kernel::mechanisation_roadmap`
e `verum_kernel::codegen_attestation`, exposto por meio de três flags de auditoria:

- `verum audit --htt-roadmap` — tabela de cobertura da mecanização da
  Teoria de Topos Superior de Lurie (`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — tabela de cobertura da mecanização de
  categorias localmente apresentáveis de Adámek-Rosický.
- `verum audit --codegen-attestation` — rastreador de atestação de geração de
  código por passagem (este portão).

## 8. Referências cruzadas {#8-cross-references}

- [Núcleo confiável](./trusted-kernel.md) — a camada de descarga do núcleo
  sobre a qual a atestação de geração de código se apoia.
- [Arquitetura de três núcleos](./two-kernel-architecture.md) — a
  verificação diferencial no núcleo.
- [Torre de reflexão](./reflection-tower.md) — a camada de
  metassolidez.
- [Portões de solidez](./soundness-gates.md) — a formalização em nível
  de predicados.
- [Protocolo de auditoria](../architecture-types/audit-protocol.md) —
  o catálogo completo de portões de auditoria.
- [Arquitetura → geração de código](../architecture/codegen.md) — o
  pipeline de geração de código em nível de implementação.
- [Arquitetura → bytecode VBC](../architecture/vbc-bytecode.md)
  — a entrada para `VbcLowering`.
