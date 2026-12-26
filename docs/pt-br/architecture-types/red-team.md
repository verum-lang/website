---
sidebar_position: 91
title: "Modelagem adversarial de ameaças — vetores de ataque fechados"
description: "Dez vetores de ataque explícitos contra o sistema de tipos arquiteturais ATS-V (5 da superfície + 5 da faixa CVE-AH), os axiomas de fechamento que os derrotam e a disciplina de modelagem adversarial de ameaças por trás do catálogo."
slug: "/pt-br/docs/architecture-types/red-team"
locale: "pt-br"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Modelagem adversarial de ameaças — vetores de ataque fechados {#adversarial-threat-modelling-closed-attack-vectors}

Um sistema de tipos que captura erros honestos é necessário, mas não
suficiente. Um adversário que escreve declarações `@arch_module(...)`
irá sondar os limites: quais verificações são decidíveis apenas na
superfície, quais dependem do estado do núcleo e quais estão
silenciosamente ausentes. Esta página documenta os dez vetores de ataque
canônicos contra o ATS-V — cinco contra a superfície canônica
(AT-1..AT-5) e cinco contra os conceitos estruturais de
[CVE-arquitetura](./cve/overview.md) (AT-6..AT-10) — os axiomas de
fechamento que os derrotam e a disciplina de modelagem de ameaças usada
para enumerar novos vetores.

## Vetor de ataque AT-1 — Falsificação na ontologia de capacidades {#attack-vector-at-1-capability-ontology-forgery}

**Cenário.** Um cog malicioso declara uma capacidade customizada não
registrada:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

Em `core.architecture.types`, capacidades customizadas usam
`Capability.CustomCapability(Text)`, espelhadas no lado do núcleo como
`verum_kernel::arch::Capability::Custom { tag, schema }` com um registro `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). Em tempo de
análise sintática, `@arch_module(...)` analisa `Capability.Custom("admin")`
(e qualquer expressão de capacidade não reconhecida) como
`verum_kernel::arch::Capability::Custom` com padrões conservadores de esquema
(`transfers_privilege: false`).

**Por que funcionaria sem fechamento.** O analisador sintático do núcleo
preenche o esquema com padrões conservadores quando o código-fonte
fornece uma marcação customizada, mas não valida `tag` contra um
registro. Como as verificações de composição `B.requires ⊆ A.exposes`
comparam capacidades customizadas pelo nome da marcação, um cog a
jusante que exigisse a mesma marcação não registrada `"admin"` se
comporia sem objeções, permitindo que nomes arbitrários de capacidades
customizadas contornassem a revisão de ontologia.

**Fechamento.** O axioma `kernel_arch_capability_ontology_check` em
`core.architecture.anti_patterns` (implementado por
`check_capability_ontology_v` em `verum_kernel::arch_anti_pattern`)
exige que toda marcação de capacidade customizada apareça em
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES` (ou
em um registro estendido pelo corpus fornecido). Marcações não
registradas emergem como `AP-001 CapabilityEscalation` (`ATS-V-AP-001`,
`Severity.Error`) durante a fase ATS-V, independentemente de `strict`.

## Vetor de ataque AT-2 — Teorema sem CVE {#attack-vector-at-2-theorem-without-cve}

**Cenário.** Um cog declara:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // modo flexível
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E omitidos
)
module honest_looking.cog;
```

O estado `[T]` Theorem transmite "totalmente provado, estrutural" a todo
revisor e a todo cog que cita este (`AP-009` trata `Theorem` como o
posto mais alto, o que significa que cogs de posto inferior podem
depender dele com segurança).

**Por que funcionaria sem fechamento.** A verificação base
`AP-010 CveIncomplete` emite um erro rígido apenas quando `strict: true`.
No modo flexível, eixos CVE ausentes permaneceriam, de outro modo, como
avisos e deixariam a compilação passar. Um revisor que ignore avisos do
modo flexível vê uma compilação verde com uma afirmação `[T]` cujos três
eixos CVE — testemunha Construtiva, estratégia Verificável e artefato
Executável — estão ausentes.

**Fechamento.** O axioma `kernel_arch_theorem_cve_required` (implementado
por `check_theorem_cve_required_v`) eleva `AP-010 CveIncomplete` para
`Severity.Error` para qualquer declaração `Lifecycle.Theorem(...)` que
careça de uma tripla completa de fechamento CVE (`closure_degree < 3`),
independentemente da flag `strict`. A restrição semântica — `Theorem`
implica fechamento CVE+ completo — sobrepõe-se ao alternador de rigor.

## Vetor de ataque AT-3 — Falsificação de equivalência de Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Cenário.** Um cog submete um veredicto de Yoneda afirmando que dois
shapes são equivalentes com base em uma única concordância selecionada:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

O observador `Auditor` projeta o shape completo, de modo que sua
concordância é estruturalmente forte — contudo, uma lista selecionada de
um único observador ainda omite verificações independentes dos demais
observadores (`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`).

**Por que funcionaria sem fechamento.** O registro `YonedaVerdict`
permite qualquer lista de entradas `ObserverAgreement`. Uma lista vazia
produz `equivalent: false` (imposto por
`yoneda_verdict_equivalent_predicate`), mas uma lista de um único
elemento com `equivalent: true` é estruturalmente bem tipada.

**Fechamento.** O axioma `kernel_arch_yoneda_canonical_roster_complete`
(implementado por `check_yoneda_canonical_roster_complete_v`) exige que
todo veredicto de equivalência reivindicado cubra o elenco canônico
completo de 5 observadores (`end_user`, `peer_cog`, `stakeholder`,
`auditor`, `adversary`). Elencos incompletos emergem como
`AP-032 YonedaInequivalentRefactor` (`ATS-V-AP-032`, `Severity.Error`).
Isso faz par com `observer_full_canonical_roster()` em
`core.architecture.mtac`.

## Vetor de ataque AT-4 — Travessia de caminho na composição {#attack-vector-at-4-composition-path-traversal}

**Cenário.** Um cog declara:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

O campo `composes_with` tem tipo `List<Text>` sem restrição de sintaxe
de caminho dentro do registro de shape. Um adversário fornece strings no
estilo de travessia de caminho, sondando se a resolução escapa da
hierarquia de módulos pretendida.

**Por que poderia funcionar sem fechamento.** O próprio ATS-V trata
`composes_with` como nomes opacos de módulos e verifica a composição
contra shapes resolvidos. A resolução de caminhos ocorre no carregador de
módulos, fora da fronteira de tipos arquiteturais.

**Estado do fechamento.** Fora do escopo do ATS-V propriamente dito. A
resolução de módulos e o endurecimento contra travessia de caminho vivem
no carregador de módulos (`verum_modules`). A fase ATS-V trata cada
entrada em `composes_with` como um nome a ser consultado; restringir as
consultas ao grafo de módulos é responsabilidade do carregador.
Documentado aqui para completude do modelo de ameaças.

## Vetor de ataque AT-5 — Injeção no campo `consumes` {#attack-vector-at-5-consumes-field-injection}

**Cenário.** Um cog declara:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

O campo `consumes: List<Text>` carrega entradas de consumo de recursos.
Consumidores a jusante de contabilização de gás e auditoria esperam
entradas estruturadas `<resource>/<N> <unit>`, e não strings
arbitrárias.

**Por que funcionaria sem fechamento.** Sem imposição de formato sobre
entradas `List<Text>`, `arch_parse` aceita qualquer literal de string e
o repassa adiante.

**Fechamento.** O axioma `kernel_arch_consumes_format_check`
(implementado por `check_consumes_format_v`) exige que cada entrada
corresponda a `<resource_kind>/<positive_integer> <unit>`, em que
`<positive_integer>` é um inteiro estritamente positivo em base 10 sem
zeros à esquerda e `<unit>` pertence ao conjunto fechado
`{bytes, ops, ms, ns}`. Violações de formato emergem como
`AP-025 DeclarationDrift` (`ATS-V-AP-025`, `Severity.Error`) na fase
ATS-V, antes que qualquer consumidor a jusante processe o valor.

## Vetor de ataque AT-6 — Lavagem de citação retratada {#attack-vector-at-6-retracted-citation-laundering}

**Cenário.** Um cog malicioso cita código de biblioteca `[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // declarado Retracted
)
module evil.payment;
```

Pelo CVE, o cog citante é `[T]` Theorem enquanto o cog citado é `[✗]`
Retracted com um motivo de retratação registrado.

**Por que funcionaria sem fechamento.** `AP-009 LifecycleRegression`
dispara de modo geral sobre regressão de posto (`[✗]` tem posto 0), o
que poderia tentar um autor a silenciar a diferença de posto rebaixando o
cog citante para um posto de ciclo de vida inferior como `[H]` em vez de
remover a dependência de um módulo retratado.

**Fechamento.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(descarga do núcleo `kernel_arch_retracted_citation_check`, implementada
por `check_retracted_citation_use`) inspeciona `cited_lifecycles` e
rejeita com `Severity.Error` sempre que qualquer cog não retratado cita
um cog `Lifecycle.Retracted(...)` — independentemente do posto do próprio
cog citante. O diagnóstico nomeia o cog retratado citado e orienta a
remoção ou migração para seu substituto declarado (apenas outro cog
`Lifecycle.Retracted(...)` pode vincular-se a uma entrada retratada da
crônica).

## Vetor de ataque AT-7 — Hipótese como violadora silenciosa de CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Cenário.** Um cog de pesquisa declara `[H]` sem um plano de
amadurecimento:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // nenhum atributo @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Um cog a jusante cita `my_app.experimental.zk_proof`.
`AP-009 LifecycleRegression` rejeita `[T]` citando `[H]`, mas um autor
pode propagar `[H]` por módulos a jusante sem jamais fornecer um caminho
de amadurecimento em direção a um artefato verificável.

**Por que funcionaria sem fechamento.** Pela
[taxonomia CVE de sete símbolos](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis carrega o **compromisso estrutural** com um caminho de
amadurecimento articulado. Sem `@plan(...)`, o cog é operacionalmente um
`[I]` Interpretation (violador de CVE) enquanto se apresenta
sintaticamente como `[H]`.

**Fechamento.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(descarga do núcleo `kernel_arch_hypothesis_plan_check`, implementada
por `check_hypothesis_without_maturation_plan`) verifica todo cog
`Lifecycle.Hypothesis(...)` em relação a
`DiagnosticContext.has_plan_attribute`, emitindo `Severity.Error` quando
`strict: true` e `Severity.Warning` quando `strict: false`, exigindo ou
um atributo `@plan(...)` explícito ou um rebaixamento explícito para
`Lifecycle.Interpretation("...")`.

## Vetor de ataque AT-8 — Polimento infinito em auditoria {#attack-vector-at-8-audit-infinite-polish}

**Cenário.** Um cog declara `strict: true` para invocar o portão de
auditoria estrita sem declarar um `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations omitido (Maybe.None)
)
module my_app.scratch;
```

Sem um critério de término declarado, passagens sucessivas de auditoria
não têm um alvo limitado para quando o cog está pronto para fechar.

**Por que funcionaria sem fechamento.** Pela
[disciplina CVE de término de auditoria](./cve/overview.md#purpose-disclosure)
operacionalizada em [audit-protocol §0](./audit-protocol.md#purpose-termination),
uma auditoria sem um `Purpose` declarado não possui critério de parada e
degenera em crítica aberta sem fim.

**Fechamento.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(descarga do núcleo `kernel_arch_boundless_audit_check`, implementada
por `check_boundless_audit`) dispara com `Severity.Error` no modo
estrito contra qualquer `ModuleShape` (`Shape` do núcleo) cujo
`declarations` ou `declarations.purpose` seja `Maybe.None`. A
remediação exige declarar `Purpose { role, k_min, v_min, e_min }` para
que a auditoria termine assim que os limiares K/V/E configurados forem
atingidos.

## Vetor de ataque AT-9 — Disfarce de substrato universal {#attack-vector-at-9-universal-substrate-disguise}

**Cenário.** Um cog reivindica estado de lei arquitetural no modo
estrito sem divulgar sob qual substrato cognitivo opera:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate omitido
)
module my_app.universal_law;
```

Sem divulgação explícita de substrato, uma afirmação `[T]` estrita
apresenta-se como universalmente aplicável em domínios onde o modo
analítico-decomposicional do CVE não se aplica nativamente.

**Por que funcionaria sem fechamento.** Pela
[divulgação de substrato cognitivo CVE](./cve/overview.md#substrate-disclosure),
omitir `substrate` oculta o modo operacional sob o qual a afirmação é
avaliada, permitindo aplicação indevida entre registros.

**Fechamento.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(descarga do núcleo `kernel_arch_implicit_substrate_check`, implementada
por `check_implicit_substrate`) dispara com `Severity.Error` em todo cog
`Lifecycle.Theorem(...)` em modo estrito cujo `declarations.substrate`
seja `Maybe.None`. Declarar `CognitiveSubstrate` limita explicitamente a
afirmação ao seu modo operacional declarado.

## Vetor de ataque AT-10 — Superextensão de ancoragem {#attack-vector-at-10-anchoring-overextension}

**Cenário.** Um cog formaliza um domínio não-CHL (como um procedimento
de governança institucional) como um `[T]` Theorem sob uma fundação
customizada não-CHL sem declarar sua `FormalAnchoring` paralela:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // nenhuma FormalAnchoring declarada
    s
}
```

As seis fundações CHL integradas (`ZfcTwoInacc`, `Cic`, `Mltt`,
`Hott`, `Cubical`, `Eff`) habitam a ancoragem Curry-Howard-Lawvere
(lógica ↔ tipos ↔ categorias). Domínios ancorados fora de CHL — como
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` ou
`DistributedProtocols` — possuem fronteiras distintas de ancoragem
formal.

**Por que funcionaria sem fechamento.** Pela
[fronteira CVE de ancoragem formal](./cve/overview.md#anchoring-disclosure),
o CVE metodológico aplica-se antes de a ancoragem formal ser estabelecida
em um domínio e o CVE formal-ancorado depois. Sem `FormalAnchoring`
explícito, um artefato `[T]` customizado não-CHL reivindicaria
silenciosamente semântica formal-ancorada sem identificar sua tradição
de ancoragem.

**Fechamento.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(descarga do núcleo `kernel_arch_anchoring_overextension_check`,
implementada por `check_anchoring_overextension`) dispara em qualquer
shape `Lifecycle.Theorem(...)` cuja fundação esteja fora das seis
variantes CHL integradas (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) — isto é, `Foundation.CustomFoundation(...)` — quando
`declarations.anchoring` é `Maybe.None` (`Severity.Error` quando
`strict: true`, `Severity.Warning` quando `strict: false`). Note que
`verum_kernel::arch_parse::parse_foundation` analisa sintaticamente atualmente apenas
as seis variantes CHL integradas em `@arch_module(...)`; `AP-039` impõe
a fronteira sempre que um shape `verum_kernel::arch::Foundation::Custom` entra na
verificação de antipadrões do núcleo.

## Como novos vetores são adicionados {#how-new-vectors-get-added}

O catálogo canônico em `core.architecture.anti_patterns` abrange 46
antipadrões (`AP-001..AP-046`), incluindo o fechamento de autorreferência
(`AP-040 SelfReferenceWithoutOperator`) e a faixa de honestidade de
provas (`AP-041..AP-046`). Um novo vetor de ameaça ingressa no catálogo
quando:

1. Um revisor ou pesquisador demonstra um caminho de falsificação,
   contorno ou escalação que as verificações atuais não cobrem.
2. Um teste de regressão demonstra a falha em uma compilação sem correção.
3. Um axioma de fechamento é adicionado a `core.architecture.anti_patterns`
   com um nome estável (`kernel_arch_*_check`) e referenciado sob um
   código de vetor (`AT-N`).
4. O núcleo implementa a verificação em `verum_kernel::arch_anti_pattern`
   e registra a ponte de despacho intrínseco.
5. O teste de pino entre os dois lados
   (`crates/verum_kernel/tests/k_arch_v_alignment.rs`) é estendido para
   cobrir o novo axioma e código de antipadrão.

## Referência cruzada {#cross-reference}

- [Visão geral do catálogo de antipadrões](./anti-patterns/overview.md)
- [Superfície de operacionalização](./operationalisation.md)
- [Ontologia de capacidades](./primitives/capability.md)
