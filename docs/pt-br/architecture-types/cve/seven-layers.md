---
sidebar_position: 5
title: "CVE — sete camadas (L0 .. L6)"
description: "As mesmas três perguntas do CVE produzem respostas diferentes nas camadas de objeto, prova, método, fundamento, forma, comunicação e arcabouço. A estratificação em sete camadas organiza as portas de auditoria do Verum."
slug: "/pt-br/docs/architecture-types/cve/seven-layers"
locale: "pt-br"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — sete camadas (L0 .. L6) {#cve-seven-layers-l0-l6}

## Autoaplicação CVE do documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definição da estratificação em sete camadas
(as camadas são definidas aqui; revisões passam pela
[crônica de revisões arquiteturais](./architectural-revisions.md)).

O arcabouço CVE faz três perguntas: *construtivo? verificável?
executável?* Fazer essas perguntas sobre *o mesmo artefato* em
diferentes camadas de abstração produz respostas diferentes — e as
camadas devem ser mantidas distintas para evitar erros de
categoria.

A estratificação tem significado operacional: uma verificação de
fechamento CVE em uma camada usa um conjunto de ferramentas e, em
outra, um conjunto diferente. **Misturar camadas** é uma fonte
típica de defeitos elusivos que se escondem na falta de clareza
sobre *em qual nível* uma asserção vive. O conjunto de sete
camadas é um **conjunto de trabalho** que proporciona separação
limpa entre os tipos de artefatos que cada ferramenta operacional
endereça; estratificações mais grosseiras misturam classes de
ferramentas dentro de uma mesma camada, enquanto estratificações
mais finas geram duplicatas entre camadas. A escolha é
operacional, não dogmática; uma revisão do número de camadas é
registrada por meio da
[crônica de revisões arquiteturais](./architectural-revisions.md)
quando observações sistemáticas mostram que a estratificação
atual gera vazamentos entre camadas ou duplicação de ferramentas.

O Verum estratifica a aplicação do CVE em **sete camadas**, de L0
a L6. Cada porta de auditoria mira uma camada específica;
`verum audit --bundle` orquestra as portas configuradas e registra
diagnósticos de execução por porta sem confundir obrigações
específicas de cada camada (veja a §9 abaixo).

Esta página apresenta as sete camadas, o que cada camada pergunta
e qual porta de auditoria opera em cada uma delas.

## 1. Visão geral das sete camadas {#1-the-seven-layers-at-a-glance}

| Camada | Objeto da pergunta CVE | Exemplo de indagação |
|---|---|---|
| **L0** | O objeto em si — código, valor, enunciado de teorema | "`add(2, 3) = 5` é C-V-E?" |
| **L1** | A prova — o termo de prova ou certificado | "A *prova* de `add(2, 3) = 5` é C-V-E?" |
| **L2** | O método de prova — a tática / estratégia de verificação | "A *tática* utilizada é C-V-E?" |
| **L3** | O fundamento do método de prova — a metateoria | "ZFC + 2-inacc é C-V-E?" |
| **L4** | A forma arquitetural que sustenta a prova | "O `Shape` do cog é C-V-E?" |
| **L5** | A comunicação da prova a um leitor | "O relatório de auditoria é C-V-E?" |
| **L6** | O próprio arcabouço — CVE aplicado ao CVE | "O CVE é C-V-E?" |

Cada porta de auditoria possui uma camada. Combinar o veredito de
uma porta com portas de camadas diferentes sem normalização é um
erro de categoria.

## 2. L0 — o objeto {#2-l0-the-object}

**Objeto:** o artefato cuja corretude está em jogo — o corpo de
uma função, um valor, o enunciado de um teorema, uma constante de
configuração.

**Pergunta C:** o artefato possui um construtor — há um
procedimento que o produz?

**Pergunta V:** o artefato possui uma verificação — há um
procedimento que o verifica?

**Pergunta E:** o artefato reduz-se a código executável?

**Porta de auditoria nesta camada:** `verum check` e
`verum verify` operam em L0. O verificador de tipos confirma C; o
motor de verificação formal checa V; o compilador AOT confirma E.

**Exemplo:** uma função `@verify(formal)` em um cog de
processamento de pagamentos. L0 pergunta: *esta função é
construtivamente definida, formalmente verificável e compilável em
AOT?* O compilador responde às três.

## 3. L1 — a prova {#3-l1-the-proof}

**Objeto:** não o artefato, mas a sua prova — o termo de prova, o
certificado de prova, a testemunha de descarga do núcleo.

**Pergunta C:** a prova possui um termo de prova construtivo?

**Pergunta V:** o termo de prova é reverificável?

**Pergunta E:** o termo de prova reduz-se a um artefato
computacional (tipicamente um no-op)?

**Porta de auditoria nesta camada:** `verum audit --kernel-recheck`
percorre todo item reverificável pelo núcleo no conjunto de
módulos do projeto e reverifica seu termo de prova contra a base
confiável.

**Por que esta camada é distinta de L0:** uma função pode estar
correta (L0) sem que uma prova explícita seja entregue (L1). Uma
função pode possuir uma prova (L1 C-positivo) que o núcleo não
reverifica (L1 V-ausente).

## 4. L2 — o método de prova {#4-l2-the-proof-method}

**Objeto:** *como* a prova foi produzida — a tática, o backend de
verificação ou a busca de síntese.

**Pergunta C:** a tática é construtiva?

**Pergunta V:** a saída da tática é reverificável de forma
independente do motor de busca específico?

**Pergunta E:** a tática executa?

**Porta de auditoria nesta camada:** `verum audit --kernel-soundness`
verifica desvios na lista de regras e emite arquivos de modelo de
regras abstrato para **Coq** (`kernel_soundness.v`) e **Lean 4**
(`KernelSoundness.lean`) sob `target/audit-reports/kernel-soundness/`
(a opção separada `--external-prover-replay` aciona provadores
externos); `verum smt-stats` lê a telemetria de roteamento de
sessão (`smt-stats.json`) persistida por `verum build` (os
subcomandos `check` e `verify` atualmente não chamam
`smt_stats::persist_stats`) e relata contagens de metas,
desfechos, despacho anonimizado de estratégias
(`Single-engine routing`, `Parallel (thorough)`, `Cross-validated`)
e detalhamentos por teoria.

**Por que esta camada é distinta de L1:** um certificado de prova
(L1) pode ser reverificável (L1 V-positivo) independentemente de o
backend de verificação de origem (L2 E-positivo) ainda estar
disponível. Se o backend de busca mudar, o veredito de L1 não é
afetado, enquanto o veredito de L2 muda.

## 5. L3 — a metateoria {#5-l3-the-meta-theory}

**Objeto:** a base metateórica sob a qual o método de prova é
sólido — ZFC, ZFC + N inacessíveis, HoTT etc.

**Pergunta C:** a própria metateoria é construtiva (por exemplo,
CIC) ou clássica (por exemplo, ZFC + LEM)?

**Pergunta V:** a consistência da metateoria é provável a partir
de um sistema mais forte?

**Pergunta E:** a metateoria admite extração de programas?

**Porta de auditoria nesta camada:** `verum audit --reflection-tower`
inspeciona os quatro estágios de reflexão nomeados (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) e emite diagnósticos estruturais
(`proof_status: "structural_only"`, `load_bearing: false`, zero
descargas de prova — provas de teoremas exigem reprodução
vinculada ao enunciado). `verum audit --framework-axioms` enumera
toda citação `@framework(...)` a corpora externos.

**Por que esta camada é distinta de L2:** uma tática (L2) pode
usar LEM internamente; a solidez de LEM é uma questão de L3 (a
metateoria admite isso?), não uma questão de L2 (a tática
executa?).

## 6. L4 — a forma arquitetural {#6-l4-the-architectural-shape}

**Objeto:** o `Shape` `@arch_module(...)` do cog — suas
capacidades, ciclo de vida, fundamento, nível, estrato e
declarações CVE.

**Pergunta C:** o `Shape` é realizado construtivamente?

**Pergunta V:** o verificador de tipos arquitetural admite o
`Shape` frente ao corpo?

**Pergunta E:** o `Shape` é apagado de forma limpa em tempo de
compilação sem artefatos em tempo de execução?

**Portas de auditoria nesta camada:**

- `verum audit --arch-discharges` despacha as 20 intrínsecas de
  núcleo do ATS-V em `audit.rs` (correspondentes ao elenco de 28
  entradas `ARCH_CLAIMS` e ao catálogo de 46 padrões
  `AP-001`..`AP-046`).
- `verum audit --arch-corpus` e a fase `phase_ats_v` do compilador
  verificam cogs anotados em todo o projeto contra o subconjunto
  conectado do catálogo de 46 padrões (declarações por cog,
  capacidades inferidas, ciclos em arestas de montagem, verificações
  de fundamento/ciclo de vida entre pares e regras de honestidade de
  prova; predicados do núcleo não conectados permanecem exercitados
  via `arch_probe` e testes do núcleo).
- `verum audit --counterfactual` executa a bateria de solidez
  contrafactual de cinco entradas sobre a linha de base de 11
  métricas.
- `verum audit --adjunctions` verifica os quatro reconhecedores
  canônicos de adjunção de refatoração.

**Por que L4 é distinta:** L4 é onde os compromissos arquiteturais
encontram o corpo do cog. Passar pelas verificações estruturais de
L4 confirma que as formas declaradas e os predicados de antipadrões
estão alinhados — isso não descarrega obrigações de prova de
teoremas de L0/L1, e `verum audit --bundle` define explicitamente
`l4_load_bearing: false` (veja a §9 abaixo).

## 7. L5 — a comunicação {#7-l5-the-communication}

**Objeto:** como o veredito é comunicado a um leitor — a saída JSON
de auditoria, o texto de hover do LSP, a mensagem diagnóstica.

**Pergunta C:** o relatório é construtivamente produzível?

**Pergunta V:** o relatório é autoconsistente (válido pelo esquema,
campos com referências cruzadas)?

**Pergunta E:** o relatório executa, no sentido de ser analisável
por ferramentas subsequentes?

**Porta de auditoria nesta camada:** cada subcomando de auditoria
emite um relatório JSON versionado sob `target/audit-reports/`;
consumidores subsequentes despacham com base nos campos explícitos
`schema_version` e de autoridade de prova de cada relatório.

**Por que esta camada importa:** um projeto pode passar em suas
verificações de L4 e ainda assim produzir JSON de auditoria
inconsistente (campos ausentes, qualificadores de escopo
suprimidos). L5 captura erros de relatório e esquema, e não erros
em nível de objeto.

## 8. L6 — o próprio arcabouço {#9-l6--the-frame-itself}

**Objeto:** CVE aplicado ao CVE. *O arcabouço CVE é C-V-E?*

**Pergunta C:** o arcabouço pode ser realizado em código? (Sim — o
enum `Lifecycle` do Verum, o despachante de auditoria, o executor
de portas.)

**Pergunta V:** o arcabouço admite reverificação? (Sim — testes de
pino cruzados verificam o alinhamento de variantes, glifos e
auxiliares entre `core/architecture/*.vr` e
`crates/verum_kernel/src/arch*.rs`.)

**Pergunta E:** o arcabouço executa? (Sim — cada porta de
auditoria é um subcomando executável.)

**Governança nesta camada:** as proibições de registro de L6
servem como critérios de revisão de articulação sobre alegações e
crônicas de auditoria, complementadas no nível do sistema de tipos
pela banda de higiene de articulação CVE (`AP-033`..`AP-040`).
`verum audit --bundle` executa diagnósticos de execução
configurados (`l4_load_bearing: false`) e não implementa uma prova
universal automatizada de autoaplicação em L6 (consulte
[Higiene de articulação §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. A alegação de portância de L4 {#9-the-l4-load-bearing-claim}

As sete camadas descrevem obrigações distintas; uma saída de
processo bem-sucedida não as descarrega. `verum audit --bundle`
emite diagnósticos de execução vinculados à execução e define
`l4_load_bearing` como `false`. Ele não importa artefatos legados
como evidência atual nem prova uma afirmação universal sobre todas
as camadas do corpus. A admissão de prova exige o enunciado exato,
as suposições e a testemunha verificada para cada obrigação.
Consulte [reprodução nativa](../../tooling/native-proof-replay.md).

## 10. Por que uma estratificação? {#10-why-a-stratification-at-all}

Uma objeção natural: *"se toda camada faz as mesmas três
perguntas, por que não achatar tudo?"* Os motivos:

1. **Vereditos diferentes em camadas diferentes.** Uma função pode
   ser sólida em L0 (o corpo está correto) enquanto carece de um
   certificado de prova reverificado em L1. Achatar perderia a
   distinção.
2. **Portas diferentes em camadas diferentes.** A entrada e a saída
   de cada porta são específicas da camada. Um arcabouço achatado
   não saberia como combinar `--kernel-recheck` (L1) com
   `--arch-discharges` (L4).
3. **Responsabilidades diferentes em camadas diferentes.** L0 é
   responsabilidade do desenvolvedor; L1 é do verificador; L3 é da
   metateoria; L6 é do projetista do arcabouço. Achatar confundiria
   as responsabilidades.

Conforme observado na introdução e registrado no
[Defeito 6 da crônica de revisões arquiteturais](./architectural-revisions.md#first-entry),
a estratificação em sete camadas é um **conjunto de trabalho**
operacional, e não dogma: ela mantém essas classes de ferramentas
e responsabilidades claramente separadas, e o número de camadas
permanece passível de revisão por meio da crônica caso sejam
observados vazamentos sistemáticos entre camadas ou duplicações de
ferramentas.

## 11. Mapeamento para a estratificação universal da arquitetura CVE {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Declarações da seção.** `FormalAnchoring`:
> `CurryHowardLawvere` — a estratificação universal é enquadrada
> em termos categoriais CHL. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definição (define o
> mapeamento; não é um teorema).

As sete camadas do Verum acima são um **refinamento operacional**
da estratificação universal em sete camadas da arquitetura CVE. A
estratificação universal, aplicável a todo sistema de conhecimento
(teorias matemáticas, corpora científicos, sistemas jurídicos,
arquiteturas neurais), distingue sete classes de objetos por nível
de abstração:

| Camada CVE universal | Classe de objeto | O que vive aqui |
|---|---|---|
| **CVE-L0 — Objeto** | afirmações concretas com conteúdo temático | teoremas, definições, programas executáveis com especificações verificadas, modelos físicos com predições declaradas, leis vigentes, modelos treinados com pesos fixos |
| **CVE-L1 — Metalinguagem** | afirmações SOBRE objetos L0 | metateoremas (Gödel, Tarski, Lawvere), classificações de sistemas formais, teoremas de impossibilidade (*no-go*), teoremas sobre os limites do aprendizado algorítmico |
| **CVE-L2 — Metodológica** | protocolos de produção de L0/L1 | a [taxonomia de status em sete símbolos](./seven-symbols.md), higiene de articulação, disciplina de propósito declarado, protocolos de revisão de código, padrões de revisão por pares |
| **CVE-L3 — Metametodológica** | disciplina de construção de L2 | procedimento de revisão da arquitetura, a crônica de revisões, especificações antecipatórias para disciplinas ainda inexistentes |
| **CVE-L4 — Arquitetural** | a ancoragem formal do próprio CVE | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), invariância de Yoneda, ancoragens de domínio paralelas (teoria dos autômatos, teoria de controle, protocolos distribuídos, sistemas funcionais, desenho institucional) |
| **CVE-L5 — Estrutural** | invariantes em nível de corpus | regenerabilidade, antifragilidade, minimalidade, acesso estratificado, a crônica de auditoria como propriedade do corpus |
| **CVE-L6 — Antifilosófica** | proibições estruturais de registro | ontodeclarações, apelos tradicionais como justificativas, apelos fenomenológicos, apelos de autoridade, gestos interpretativos (consulte [higiene de articulação](./articulation-hygiene.md)) |

As duas estratificações são **refinamentos compatíveis** da mesma
lei arquitetural:

| Camada Verum | Camada CVE universal dentro da qual opera | Relação |
|---|---|---|
| Verum L0 (o objeto — código, valor, enunciado de teorema) | CVE-L0 | refinamento de afirmação concreta |
| Verum L1 (o termo de prova / certificado) | CVE-L0 | refinamento de afirmação concreta (a prova também é um objeto) |
| Verum L2 (o método de prova — tática / estratégia de verificação) | CVE-L2 (metodológica) | a tática do Verum É um protocolo metodológico |
| Verum L3 (a metateoria) | CVE-L4 (arquitetural) | a metateoria faz parte da ancoragem formal |
| Verum L4 (a forma arquitetural) | CVE-L4 (arquitetural) | correspondência de nome: a forma do Verum é a lei arquitetural operacionalizada |
| Verum L5 (o relatório de auditoria) | CVE-L5 (estrutural) | o relatório É um artefato estrutural em nível de corpus |
| Verum L6 (o próprio arcabouço) | CVE-L6 (antifilosófica) | correspondência de nome: autoaplicação do CVE a si mesmo |

Ambas as estratificações alinham-se em L4 como a camada de *forma
arquitetural*; os diagnósticos arquiteturais por porta relatam as
verificações de forma de L4 separadamente da reprodução de provas
de L0/L1, e `verum audit --bundle` mantém `l4_load_bearing: false`
para que resumos diagnósticos nunca sejam confundidos com provas
formais. Discrepâncias em outros pontos são convenções de
apresentação, não discordância arquitetural.

Para a maior parte do trabalho de engenharia em Verum, a
estratificação local é o vocabulário operacional; para trabalhos
interdomínios de arquitetura CVE (por exemplo, aplicar CVE a um
sistema de conhecimento não Verum), o mapeamento universal é
canônico.

## 12. Subcamadas L0..L7 próprias do ATS-V — esclarecimento {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

O ATS-V usa *subcamadas internas* L0..L7 (por exemplo, primitivas
arquiteturais em L0, anotações em nível de cog em L1, verificações
entre cogs em L2, padrões de catálogo em L3, ...) para organizar
sua própria implementação. Essas subcamadas vivem *inteiramente
dentro* de CVE-L4 — são granularidade em nível de implementação
para a camada de forma arquitetural.

O conflito de nomenclatura é desambiguado por prefixo:

- Ao discutir o arcabouço universal CVE, prefixe com `CVE-Ln`:
  CVE-L0, CVE-L4, CVE-L6.
- Ao discutir a pilha de verificação do Verum (a estratificação
  primária desta página), prefixe com `Verum-Ln`: Verum-L0,
  Verum-L4 (corresponde a CVE-L4 pelo nome).
- Ao discutir a organização interna do ATS-V (subcamadas dentro de
  Verum-L4 = CVE-L4), prefixe com `ATS-V-Ln`: ATS-V-L0, ATS-V-L4.

Documentação que mistura as convenções sem prefixo é candidata à
verificação de higiene de articulação em L6 —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
na banda de higiene de articulação do CVE (`CveAh`).

## 13. Referências cruzadas {#13-cross-references}

Marcadores de relação conforme a convenção introduzida em
[three-axes §5](./three-axes.md#5-cross-references):

- *arcabouço:* [Visão geral do CVE](./overview.md) — lei
  arquitetural universal do CVE.
- *arcabouço:* [Três eixos](./three-axes.md) — eixos C/V/E que esta
  estratificação organiza.
- *refinamento:* [Sete configurações](./seven-configurations.md)
  — tabela-verdade que especializa os mesmos eixos.
- *refinamento:* [Sete símbolos canônicos](./seven-symbols.md)
  — taxonomia de glifos que especializa os mesmos eixos.
- *especialização:* [Higiene de articulação](./articulation-hygiene.md)
  — disciplina de proibição de registro em CVE-L6 na camada mais
  alta.
- *operacionalização:* [Protocolo de auditoria](../audit-protocol.md)
  — executor de portas que combina diagnósticos entre camadas.
