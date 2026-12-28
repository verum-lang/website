---
sidebar_position: 7
title: "CVE — crônica de revisões arquiteturais"
description: "A crônica de autoaplicação da §20.4 — como a especificação da arquitetura CVE evolui sob crítica, como os defeitos são registrados e como as revisões chegam a L4 ou L2 de acordo com o escopo."
slug: "/pt-br/docs/architecture-types/cve/architectural-revisions"
locale: "pt-br"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — crônica de revisões arquiteturais {#cve-architectural-revisions-chronicle}

## Autoaplicação de CVE do documento {#document-cve-declarations}

Esta página é autoaplicativa em L4 por construção: ela documenta
o procedimento pelo qual a lei arquitetural CVE-L4 evolui, e o
procedimento opera sobre este mesmo documento.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // todo registro de defeito carrega o esquema da §3
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema (a própria §1 da crônica prova o
fechamento em CVE do artefato da crônica — veja §1 abaixo). A
declaração `self_reference` é diferente de `Maybe.None` porque este
documento **é** o ponto fixo do operador sob si mesmo.

Uma lei arquitetural CVE-L4 sem um mecanismo explícito de revisão
torna-se dogma na mesma taxa em que seu sistema de conhecimento
hospedeiro evolui. Para evitar a ossificação, a arquitetura CVE
carrega um **procedimento explícito de revisão** em CVE-L4, simétrico
à crônica de auditoria em CVE-L5 (conforme
[seven-layers](./seven-layers.md)), mas operando sobre a própria
lei arquitetural.
Os defeitos são registrados contra a arquitetura, classificados por
tipo e resolvidos no estrato apropriado:

- **Revisão L4** — modifica a própria lei arquitetural
  (reescreve uma seção, adiciona uma primitiva esclarecedora,
  reformula os eixos).
- **Refinamento L2** — refina a camada metodológica de aplicação
  sem tocar na lei arquitetural (adiciona uma verificação de
  antipadrão, uma descarga de núcleo, um pino cruzado, ou
  refina critérios específicos de domínio para um eixo).

Esta página documenta a estrutura da crônica, o registro
`ArchitecturalDefect` do lado Verum que a operacionaliza, a
autoaplicação na primeira revisão (sete defeitos da arquitetura
anterior, todos resolvidos em L4 — veja §4 abaixo) e a segunda
revisão (operacionalização da higiene de articulação da §16 como
uma propriedade declarada tipada, fechando o
[invariante aberto 4](#open-invariant-4) — veja §7 abaixo).

## 1. A crônica como um artefato fechado em CVE {#1-the-chronicle-as-a-cve-closed-artefact}

A crônica de revisões arquiteturais está ela mesma sujeita ao
fechamento em CVE:

- **K (Construtiva)** — o formato do registro é totalmente
  especificado (veja §3 abaixo) e espelhado no registro
  `ArchitecturalDefect` do lado Verum.
- **V (Verificável)** — toda revisão registrada é validada contra
  três critérios fundamentais da autoauditoria da lei arquitetural:
  1. **Produtividade.** A aplicação do princípio produz artefatos
     que passam na auditoria CVE? Se corpora construídos segundo
     CVE entregam sistematicamente artefatos maduros `[T]`, o
     princípio demonstra produtividade. Se sistemas que declaram
     fidelidade a CVE se enchem de violadores `[I]`, o princípio
     não está sendo realmente aplicado ou está mal especificado.
  2. **Antifragilidade sob crítica.** Uma série de auditorias
     independentes e tentativas de refutação, registradas nesta
     crônica, deve deixar a arquitetura inalterada ou refinada
     sem destruição do núcleo fundamental. Se cada crítica destrói
     uma parte substancial, o princípio é instável.
  3. **Minimalidade da estratificação.** Sete camadas e três eixos
     devem oferecer uma separação limpa dos artefatos sem
     vazamentos entre camadas. Se os defeitos sistematicamente
     falham em se localizar em uma única camada, o princípio
     carrega categorias redundantes ou ausentes.
- **E (Executável)** — o procedimento de resolução é executável
  por meio do despacho metametodológico de L3: defeitos
  classificados como revisão L4 modificam a lei arquitetural;
  defeitos classificados como refinamento L2 modificam a camada
  metodológica sem tocar em L4. A lista
  [`AntiPatternCode`](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  do lado Verum (`core.architecture.anti_patterns.AntiPatternCode`)
  e o [registro `ArchitecturalDefect`](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`) tornam o
  procedimento tratável por máquina.

Isso fecha a recursão da lei arquitetural: sua evolução é
governada por ela mesma, sem apelo a uma autoridade externa.

A verificação da lei arquitetural pertence a um estrato diferente
da verificação de teoremas no nível de objeto. Afirmações no nível
de objeto (teoremas, programas, estatutos) estão sujeitas ao
fechamento completo em CVE⁺. Leis arquiteturais — as leis
**em relação às quais** o fechamento de outros artefatos é medido
— estão sujeitas à **verificação operacional**, não à verificação
formal: os critérios 1–3 acima. Isso não é uma isenção ou brecha;
é uma **autolocalização** correta da arquitetura em sua própria
camada (L4). Dentro de L4 aplicam-se critérios de maturidade
diferentes: produtividade operacional, invariância a ferramentas e
capacidade de gerar sistemas maduros. A arquitetura CVE atende a
esses critérios.

Essa verificação operacional é típica de leis arquiteturais (por
exemplo, a ISO/IEC/IEEE 15288 é verificada por meio da prática
industrial, não por meio de um teorema). Uma formalização futura
de CVE como um teorema L0 em uma metacategoria suficientemente rica
é possível (uma afirmação teórico-categórica sobre morfismos entre
categorias de artefatos de conhecimento). Tal formalização elevaria
CVE de L4 para L0 em um sistema mais rico sem revogar seu papel L4
no sistema original. É o padrão típico: meta-afirmações de um
sistema tornam-se objetos em um sistema mais rico.

## 2. Classificação de tipos de defeito {#defect-kinds}

Todo defeito registrado carrega um de quatro tipos canônicos
(`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`):

| Tipo | Variante | Semântica |
|---|---|---|
| **Falsa rejeição** | `DefectKind.FalseRejection` | O princípio rejeita sistematicamente artefatos que a prática mostrou serem maduros e duráveis. Evidência de que os predicados do princípio são excessivamente estritos. |
| **Falsa aceitação** | `DefectKind.FalseAcceptance` | O princípio admite sistematicamente ao status maduro artefatos que posteriormente se mostraram instáveis. Evidência de que os predicados do princípio são pouco estritos. |
| **Vazamento entre camadas** | `DefectKind.InterLayerLeak` | Um defeito não localizável em uma única camada da estratificação de sete camadas — evidência de que a estratificação atual é grossa demais, fina demais ou mal particionada. |
| **Outro** | `DefectKind.OtherDefect(reason)` | Defeitos fora dos três tipos canônicos; carrega uma descrição livre para triagem. |

O tipo determina o caminho de resolução. Defeitos de falsa rejeição
e falsa aceitação tipicamente se resolvem em L4 (o predicado está
errado); defeitos de vazamento entre camadas tipicamente se resolvem
em L2 (a leitura das fronteiras das camadas pela camada metodológica
está errada), mas podem escalar para L4 se a própria estratificação
precisar de revisão.

## 3. O registro `ArchitecturalDefect` {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // identificador breve
    arch_version: Text,          // versão da arquitetura contra a qual foi registrado
    submitted_on: Text,          // data absoluta (formato ISO)
    submitter: Text,             // identificador do autor do registro
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // ponteiro para um artefato concreto
                                 // que demonstra o defeito
    application_context: Text,   // domínio e tarefa nos quais o
                                 // defeito se manifestou
    observed_result: Text,       // o que aconteceu
    expected_result: Text,       // o que teria sido correto
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

O espelho no lado Rust é `verum_kernel::arch::ArchitecturalDefect`,
fixado por `pin_architectural_defect_format` em
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 4. A primeira entrada da crônica — autoaplicação {#first-entry}

O próprio procedimento de revisão da arquitetura foi aplicado pela
primeira vez à própria arquitetura. Sete defeitos foram registrados
contra a revisão anterior (v0.3) e resolvidos por meio desta
crônica, produzindo a v0.4. O primeiro defeito é apresentado na
forma completa de registro para ilustrar a disciplina; os seis
restantes são apresentados em forma abreviada (os campos completos
do registro conforme a §3 acima são recuperáveis a partir da
narrativa abreviada em cada caso).

### Defeito 1 — Desfoque semântico no eixo E {#defect-1-semantic-blur-on-the-e-axis}

**Registro (CVE-L4).**

| Campo | Valor |
|---|---|
| **Nome curto** | Desfoque semântico no eixo E |
| **Versão da arquitetura** | v0.3 |
| **Tipo** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **Artefato testemunha** | §2.3 da revisão anterior; a expressão isolada "working representation" sem desambiguar os sentidos |
| **Contexto de aplicação** | Auditoria CVE de programas com histórico de execução, mas sem prontidão estrutural atual para reimplantação |
| **Resultado observado** | O artefato obteve o status "E-closed" em virtude de execução passada, embora em sua forma atual não fosse implantável — o eixo E formal não refletia o estado operacional real |
| **Resultado esperado** | O eixo E exige **prontidão estrutural para implantação**, distinta do fato da execução presente e da crônica de uso passado |
| **Resolução proposta** | `Resolution.L4Revision` — introduzir desambiguação explícita dos três sentidos, fixar `StructuralReadiness` como a leitura canônica de E |
| **Resolução consolidada** | Nova seção desambiguando `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`; propagação pelo enunciado do princípio, pela regra decisória, pelo formato do registro de auditoria e pelo resultado principal; novo tipo `ExecutabilitySense` em ambos os lados; pino de solidez `executability_sense_canonical_unique` impõe a leitura canônica única; garante que os três sentidos não possam ser silenciosamente confundidos no momento da auditoria |

**Operacionalização (CVE-L0).**

- enum [`ExecutabilitySense`](./three-axes.md#three-senses) com
  três variantes em `core/architecture/types.vr`;
- pino de solidez `executability_sense_canonical_unique` em
  `core/architecture/types.vr`;
- campo `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` em
  `core/architecture/types.vr`;
- o formato de registro de auditoria carrega `e_sense` explicitamente.

### Defeito 2 — Critério de término de auditoria ausente {#defect-2-audit-termination-missing}

**Registro (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` — um elemento operacional ausente.

**Testemunha.** A regra decisória da §3.3 da revisão anterior
fixava as ações a tomar com um artefato defeituoso (reabastecer,
rebaixar, excluir), mas nenhum critério para encerrar o próprio
procedimento de auditoria.

**Observado.** A auditoria CVE derivava para um polimento perene
sem ponto de parada — o antipadrão *auditoria sem limites*.

**Resolução.** `Resolution.L4Revision` — introduzir um
[critério explícito de término de auditoria via propósito declarado](./overview.md#purpose-disclosure):
a auditoria é encerrada quando a configuração do artefato atende
aos limiares declarados em seu `Purpose`. O formato do registro de
auditoria ganhou os campos `Purpose` e `audit_complete?`; a regra
decisória esclarece que nenhuma das três ações se aplica quando o
propósito é satisfeito (a [quarta resolução](./seven-configurations.md#deciding-rule):
preservação sem alteração).

**Operacionalização (CVE-L0).**

- novos tipos `Purpose`, `CveThresholdK`, `CveThresholdV` e
  `CveThresholdE` em `core/architecture/types.vr` e
  `crates/verum_kernel/src/arch.rs`;
- campo `ShapeDeclarations.purpose: Maybe<Purpose>` em
  `core/architecture/types.vr`;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  dispara com severidade `Error` em qualquer cog com `strict: true`
  sem um `Purpose` declarado — predicado `check_boundless_audit` em
  `crates/verum_kernel/src/arch_anti_pattern.rs` (atualmente verifica
  `d.purpose.is_some()`; `k_min`/`v_min`/`e_min` são analisados e
  armazenados em `ShapeDeclarations` para consumidores de auditoria
  subsequentes).

### Defeito 3 — Universalismo cognitivo-metodológico implícito {#defect-3-implicit-cognitive-methodological-universalism}

**Registro (CVE-L4).**

**Tipo.** `DefectKind.FalseRejection` — o princípio rejeitava
sistematicamente artefatos maduros em zonas além da articulabilidade
analítica (a experiência viva de um mestre, estilo idiossincrático,
práticas holístico-relacionais).

**Testemunha.** A §1 da revisão anterior não declarava seu próprio
substrato; apresentava-se como o aparato universal-neutro sem zona
delimitada.

**Observado.** Artefatos em zonas de maestria não articuláveis eram
formalmente classificados como violadores `[I]`, embora sejam
maduros em seu próprio substrato (um modo diferente de julgamento
de maturidade em relação ao modo analítico-decomposicional de CVE).

**Resolução.** `Resolution.L4Revision` — declarar explicitamente o
[substrato analítico-decomposicional](./overview.md#substrate-disclosure);
afirmar a coigualdade de substratos alternativos; delimitar a
zona CVE ao *contorno articulável* de cada artefato; tornar
explícita a fronteira [zona CVE vs. fora da zona CVE](./overview.md#cve-zone).

**Operacionalização (CVE-L0).**

- novo tipo `CognitiveSubstrate` com quatro variantes
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) em
  `core/architecture/types.vr` e
  `crates/verum_kernel/src/arch.rs`;
- campo `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` em
  `core/architecture/types.vr`;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  dispara com severidade `Error` em um cog `[T]` em modo estrito sem
  um substrato declarado — predicado `check_implicit_substrate` em
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Defeito 4 — Sobre-extrapolação de Curry-Howard-Lawvere {#defect-4-curry-howard-lawvere-over-extrapolation}

**Registro (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Testemunha.** A §4 da revisão anterior intitulava-se "Base formal"
(não "ancoragem"); implicava que CHL é a ancoragem universal de
CVE em vez da mais desenvolvida entre várias ancoragens paralelas.

**Observado.** Domínios sem formalização CHL (teoria de controle,
protocolos distribuídos, design institucional) herdavam
silenciosamente uma semântica CHL que não satisfaziam; suas
ancoragens específicas de domínio permaneciam não reconhecidas.

**Resolução.** `Resolution.L4Revision` — renomear a §4 para
"Ancoragem formal"; adicionar a §4.5 com ancoragens paralelas de
domínio (teoria de autômatos, teoria de controle, protocolos
distribuídos, sistemas funcionais, design institucional);
distinguir *CVE metodológico* (antes da ancoragem formal) de
*CVE formal-ancorado* (depois).

**Operacionalização (CVE-L0).**

- novo tipo `FormalAnchoring` com sete variantes em
  `core/architecture/types.vr` e
  `crates/verum_kernel/src/arch.rs`;
- campo `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` em
  `core/architecture/types.vr`;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  dispara em qualquer cog `[T]` sob uma fundação não CHL
  (`CustomFoundation`) sem uma ancoragem declarada (`Error` em
  modo estrito, `Warning` caso contrário) — predicado
  `check_anchoring_overextension` em
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Defeito 5 — Linhagem culturalmente particular {#defect-5-culturally-particular-lineage}

**Registro (CVE-L4).**

**Tipo.** `DefectKind.FalseRejection` — ausência de citação de
tradições paralelas maduras de trabalho rigoroso do conhecimento.

**Testemunha.** A §19 da revisão anterior listava cinco linhas
fundacionais ocidentais sem declarar sua localização cultural.

**Observado.** Tradições paralelas (Nyāya indiano clássico,
kalām/uṣūl al-fiqh islâmico medieval, codificação chinesa do
direito, análise conceitual budista via Mādhyamika /
Dignāga–Dharmakīrti, silogística helenística) foram
silenciosamente omitidas da linhagem como se estivessem ausentes
ou fossem inferiores.

**Resolução.** `Resolution.L4Revision` — fixar a escolha como uma
constatação de *prontidão formal atual* (a linha
matemático-engenharia ocidental na qual CHL se cristalizou), não
uma preferência; registrar [tradições paralelas](./overview.md#lineage-boundary)
como uma direção aberta de pesquisa; **não** reivindicar
exclusividade ocidental; acolher ancoragens paralelas à medida que
sua formalização amadurece.

**Operacionalização (CVE-L0).**

- a [seção de fronteira de linhagem](./overview.md#lineage-boundary)
  documenta a escolha e as direções abertas;
- a variante `FormalAnchoring.CustomAnchoring(name)`
  (`core/architecture/types.vr`, espelhada por
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`)
  suporta ancoragens registradas pelo usuário a partir de qualquer
  tradição.

### Defeito 6 — Dogma de estratificação {#defect-6-stratification-dogma}

**Registro (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**Testemunha.** A §6 da revisão anterior chamava as sete camadas
de "o conjunto mínimo", sugerindo que esta é a única
estratificação correta.

**Observado.** Estratificações mais grossas ou mais finas eram
rejeitadas sem exame; revisar o número de camadas não era
considerado admissível.

**Resolução.** `Resolution.L4Revision` — reformular as sete
camadas como um **conjunto de trabalho** com possibilidade
explícita de revisão por meio desta própria crônica quando
observações sistemáticas mostrarem vazamentos entre camadas ou
duplicação de ferramentas. Tornar explícito que a escolha é
operacional, não dogmática.

**Operacionalização (CVE-L0).**

- a [introdução às sete camadas](./seven-layers.md) enquadra a
  estratificação como um conjunto de trabalho;
- a crônica é o mecanismo canônico para revisar o número de
  camadas quando justificado.

### Defeito 7 — Sobreinvestimento preditivo na especificação de práticas futuras {#defect-7-predictive-over-investment-in-future-practices-specification}

**Registro (CVE-L4).**

**Tipo.** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Testemunha.** A §21 da revisão anterior usava o modo indicativo
("AGI X exigirá fechamento em CVE Y"), o que vinculava a validade
de CVE à realização de cenários específicos.

**Observado.** A discussão de práticas futuras lia-se como
previsão; se um cenário deixasse de se materializar, a
aplicabilidade de CVE parecia ser minada.

**Resolução.** `Resolution.L4Revision` — reformular a §21 no
**modo condicional**: "se o domínio X surgir, seu fechamento em
CVE exige Y". A especificação permanece como uma afirmação
metodológica L3 sobre o que *seria exigido* para uma disciplina
ainda inexistente, não uma previsão de que a disciplina existirá.

**Operacionalização (CVE-L0).** Nenhuma no nível do sistema de
tipos — a disciplina do modo condicional é uma convenção de
redação para a especificação, não um predicado verificável sobre
código do usuário. Rastreado como o
[invariante aberto 6](#finding-r6) na §7 abaixo.

### Veredito resumido da primeira revisão {#summary-verdict-of-the-first-revision}

Todos os sete defeitos foram resolvidos em **L4 (revisão
arquitetural)** — eles diziam respeito à própria lei arquitetural,
não à metodologia de sua aplicação em qualquer domínio
particular. O **núcleo fundamental** — o fechamento triplo K/V/E,
a estratificação de sete camadas, o protocolo de auditoria e a
taxonomia de status — foi preservado inalterado. A revisão
**expandiu a autoconsciência explícita** do documento:

- próprio substrato cognitivo (analítico-decomposicional);
- fronteira da ancoragem formal (CHL epônima, ancoragens paralelas
  reconhecidas);
- localização cultural da linhagem (matemático-engenharia
  ocidental como constatação, não preferência);
- operacionalidade da estratificação (sete camadas como conjunto
  de trabalho);
- critério de término da auditoria (propósito declarado);
- status em modo condicional de especificações antecipatórias.

O núcleo não foi remontado. Esta é a **primeira demonstração
pública** da crônica de revisões arquiteturais em operação sobre
o próprio material da arquitetura — a transição da
autoaplicação L4 como descrição para a autoaplicação L4 como ação
observável.

A operacionalização do lado Verum das correções desses sete
defeitos reside em duas camadas:

- **Camada do sistema de tipos** — tipos em
  `core/architecture/types.vr` (espelhados em
  `crates/verum_kernel/src/arch.rs`):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **Camada de antipadrões** — entradas `AP-037`, `AP-038`,
  `AP-039` da lista canônica de 46 padrões para divulgação de
  propósito, substrato e ancoragem (`AP-033`..`AP-036` cobrem
  higiene de citação, hipótese, interpretação e personificação de
  observador, e `AP-040` fecha o invariante aberto 4 na §7 abaixo).

## 5. Como um novo defeito é registrado {#5-how-a-new-defect-gets-registered}

O procedimento espelha a §20.4 da especificação:

1. **Observar.** Um revisor ou pesquisador externo demonstra um
   caso em que o princípio da arquitetura (a) rejeita
   sistematicamente um artefato que a prática mostrou ser maduro,
   (b) admite ao status maduro um artefato que posteriormente se
   mostrou instável, ou (c) gera um vazamento entre camadas não
   resolvido pela estratificação atual.
2. **Documentar.** Preencher o registro `ArchitecturalDefect` com
   o artefato testemunha, contexto de aplicação e resultados
   observado e esperado.
3. **Triar.** A revisão metametodológica L3 classifica o defeito:
   ele reside na própria lei arquitetural (revisão L4 necessária)
   ou na metodologia de sua aplicação (refinamento L2 suficiente)?
   O campo `proposed_resolution` captura o veredito.
4. **Resolver.** Revisões L4 chegam em uma nova versão pública do
   documento de arquitetura. Refinamentos L2 chegam na camada
   metodológica (a documentação `architecture-types/*.md` neste
   site, os predicados `check_*` de `verum_kernel`, etc.) sem
   tocar no texto da especificação.
5. **Fixar.** Cada resolução é fixada por um teste de pino cruzado
   (núcleo ↔ Verum) que impede deriva silenciosa entre o texto da
   arquitetura e a implementação operacional.

## 6. Autoaplicação — a crônica da crônica {#6-self-application-the-chronicle-s-chronicle}

A crônica de revisões arquiteturais é ela mesma um artefato
arquitetural sujeito à evolução. O teste cruzado
[`pin_architectural_defect_format`](../cross-side-pin.md)
verifica que o formato canônico permanece estável entre versões;
o próprio formato é revisável em L4, mas apenas por meio de uma
entrada documentada na crônica.

Isso fecha a recursão: o mecanismo de evolução da arquitetura
evolui por meio de si mesmo, com um procedimento documentado e sem
autoridade externa. A propriedade emergente é a **antifragilidade
sob crítica** — cada auditoria publicada, cada análise de ataque
adversarial, cada revisão externa retroalimenta a crônica e
fortalece a arquitetura em vez de deslocá-la.

## 7. Invariantes abertos e limitações reconhecidas {#7-open-invariants}

O procedimento de revisão arquitetural opera sobre um conjunto
rastreado de **invariantes abertos** — limitações explícitas e
achados resolvidos registrados ao lado da formulação atual, cada
um com sua disposição concreta.

### Invariante aberto 1 — Redação do eixo V do Postulado `[P]` {#open-invariant-1}

A §3.5 da especificação descreve `[P]` como "C aceito, V ausente,
E aceito", enquanto a leitura operacional (espelhada em
`Lifecycle.Postulate(citation)` /
`verum_kernel::arch::Lifecycle::Postulate` e apresentada em
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
trata o eixo V como **delegado a uma base confiável externa**, não
ausente. As duas leituras concordam operacionalmente — a citação É
o V externo — enquanto a redação difere entre "ausente
internamente" e "externo". **Resolução:** a documentação usa
"V externo" de forma consistente; a semântica operacional é
inequívoca.

### Invariante aberto 2 — Eixo E da Definição "trivialmente executável" {#open-invariant-2}

A §3.5 da especificação descreve `[D]` como "E presente";
`seven-symbols.md` traduz isso como "executável no sentido
trivial — definições reduzem-se a si mesmas". As duas formulações
são equivalentes: a testemunha E de uma definição é o próprio
tipo. **Resolução:** consistente entre especificação e
implementação; sem defeito.

### Invariante aberto 3 — Redação de reivindicação universal vs. zona delimitada por substrato {#open-invariant-3}

A §22 da especificação declara CVE "a lei arquitetural universal
da engenharia do conhecimento"; a §1.5 da especificação delimita a
zona CVE ao substrato analítico-decomposicional. **Resolução:**
"universal" na §22 da especificação lê-se como "aplicável a todo
artefato que admita articulação explícita"; a maestria não
articulável situa-se fora da zona CVE por construção. A fronteira
é operacionalizada por
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
e divulgada via [divulgação de substrato](./overview.md#substrate-disclosure).
Sem defeito; a delimitação é explícita.

### Invariante aberto 4 — Disciplina de autorreferência da higiene de articulação (resolvido) {#open-invariant-4}

**Contexto:** A §16 da especificação formaliza "nunca auto-X,
sempre operador + ponto fixo" como uma regra de higiene de
articulação. Originalmente, `AP-006 RegisterMixing` e
`AP-036 ObserverImpersonation` cobriam colisões de registro, sem
uma verificação dedicada que disparasse sobre um `Shape`
autorreferencial que omite uma testemunha de operador.

**Resolução:** O invariante aberto 4 é fechado por tipos de primeira
classe e um antipadrão dedicado em ambos os lados:

1. **`FixpointClass`** — classificador por propriedade universal de
   um teorema de ponto fixo, o registro
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   com três enums componentes (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) e quatro construtores
   inteligentes (`fixpoint_class_banach`,
   `fixpoint_class_tarski`, `fixpoint_class_adamek`,
   `fixpoint_class_custom_fixpoint`). Veja
   [articulation-hygiene §8.1](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — registro `{ operator, fixed_point,
   fixpoint_class }` que empacota o par operador + ponto fixo como
   uma propriedade declarada de primeira classe.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — empacota a testemunha ao lado de `purpose`, `substrate`,
   `anchoring` e `e_sense`.
4. **`AP-040 SelfReferenceWithoutOperator`** — predicado do núcleo
   (`check_self_reference_without_operator`) que dispara (`Error` em
   modo estrito, `Warning` caso contrário) quando `ctx.self_module_path` é
   fornecido e o `Shape` do cog exibe um padrão auto-X (`self_path` em
   `composes_with`, tags de recurso `Read`/`Write` ou tags
   `CustomCapability` em `exposes`/`requires`) enquanto
   `declarations.self_reference` é `Maybe.None`. (Quando
   `ctx.self_module_path` está vazio, o predicado retorna `None`;
   a conexão de `self_module_path` em `phase_ats_v`, `verum arch check` e
   `verum audit --arch-corpus` é rastreada separadamente do predicado do
   núcleo e da sonda.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   ponte de descarga do núcleo em `core/architecture/anti_patterns.vr`.

O fechamento promove a §16 de um protocolo informal de revisão para
uma propriedade arquitetural tipada de L4 no catálogo do núcleo e na suíte
de sondas. Veja:

- [entrada `AP-040`](../anti-patterns/articulation.md#ap-040) para
  o predicado, escopo de detecção e receita de remediação.
- [Higiene de articulação §8](./articulation-hygiene.md#self-reference-spec)
  para a disciplina operador+ponto fixo e exemplos trabalhados.
- Lado do núcleo: `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` e
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Pinos cruzados: `pin_fixpoint_class_four_canonical` e
  `pin_self_reference_witness_format` em
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

### Invariante aberto 5 — Regenerabilidade em L5 sem predicado explícito {#open-invariant-5}

A §6.6 da especificação lista "regenerabilidade" (corpus
restaurável a partir de primitivas + regras de inferência) como uma
propriedade fundamental de L5. `verum audit --bundle` emite
diagnósticos de execução (`l4_load_bearing: false`) e não avalia
um predicado para **regenerabilidade de todo o corpus**.
**Resolução:** adiado. Converter a regenerabilidade em um predicado
executável exige especificar o conjunto de primitivas e as regras
de inferência sem ambiguidade; permanece rastreado como
`ArchitecturalDefect` com `kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
e `proposed_resolution: Resolution.L2Refinement`.

### Invariante aberto 6 — Convenção de cenários no modo condicional {#finding-r6}

A §21 da especificação usa o modo condicional conforme o Defeito 7
acima ("se o domínio X surgir, seu fechamento em CVE exige Y"). O
compilador não impõe modo gramatical sobre documentação em prosa;
um autor que escreve previsões no indicativo viola a convenção de
redação da especificação sem disparar um antipadrão.
**Resolução:** deliberada. A disciplina do modo condicional da §21
é uma convenção editorial para especificações, não um predicado
arquitetural verificável sobre código do usuário.

Esses seis itens formam a **superfície de invariantes abertos** da
arquitetura. Sistemas de conhecimento maduros mantêm uma crônica
explícita de ataques, defeitos e respostas — uniformemente uma
instância de um princípio: **fixar o histórico de críticas contra
o artefato e as respostas a elas**.

## 8. Referências cruzadas {#8-cross-references}

Marcadores de relação conforme a convenção introduzida em
[three-axes §5](./three-axes.md#5-cross-references):

- *enquadramento:* [Visão geral de CVE](./overview.md) — lei
  arquitetural universal de CVE (esta página narra sua evolução).
- *refinamento:* [Higiene de articulação](./articulation-hygiene.md)
  — disciplina de proibição de registro em L6 que a faixa CVE-AH
  operacionaliza.
- *operacionalização:* [Catálogo de antipadrões — faixa de higiene de articulação CVE](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — oito antipadrões concretos que implementam as primitivas
  fundamentais da arquitetura (higiene de citação, maturação de
  hipótese, interpretação em corpus maduro, personificação de
  observador, auditoria sem limites, substrato implícito,
  sobreextensão de ancoragem, autorreferência sem
  operador+ponto fixo).
- *operacionalização:* [Modelagem de ameaças adversariais — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — fechamentos de vetores de ataque contra as primitivas CVE-AH.
- *pino:* [Disciplina de pino cruzado](../cross-side-pin.md) —
  invariante que mantém alinhados a especificação, a superfície
  Verum e a implementação no núcleo.
