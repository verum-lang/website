---
sidebar_position: 1
title: "Arquitetura como Tipos (ATS-V)"
description: "O Sistema de Tipos Arquiteturais do Verum — tornando a própria arquitetura um artefato tipado e verificado pelo compilador. Oito primitivos, quarenta e seis antipadrões, superfície para duplo público."
slug: "/pt-br/docs/architecture-types"
locale: "pt-br"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Arquitetura como Tipos (ATS-V) {#architecture-as-types-ats-v}

O **Sistema de Tipos Arquiteturais para Verum (ATS-V)** é o arcabouço
que promove a intenção arquitetural — *quem pode fazer o quê, através
de qual fronteira, sob qual disciplina* — da prosa para o sistema de
tipos. Um diagrama é uma captura instantânea no tempo; uma `Shape` do
ATS-V é uma obrigação verificada pelo compilador que viaja junto com
o código.

Esta página é o ponto de entrada conceitual. Ela apresenta os oito
primitivos, sua disciplina composicional, o catálogo canônico de 46
antipadrões e a superfície para duplo público (ergonomia voltada para
o desenvolvedor + rigor voltado para o auditor) que o ATS-V expõe.

## Início rápido {#quick-start}

Anote um módulo com `@arch_module(...)` e, em seguida, inspecione e verifique sua forma arquitetural pela CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # capacidades inferidas vs marcação @arch_module
verum arch check src/config_loader.vr              # executa o catálogo de antipadrões contra @arch_module
verum arch explain [COG]                           # resumo legível de Shape (atualmente stub de Shape padrão)
verum arch catalog                                 # lista códigos canônicos ATS-V-AP-NNN
```

## 1. O problema da deriva {#1-the-drift-problem}

Todo sistema de longa duração carrega dois artefatos arquiteturais:

- Um **mapa** — diagramas (C4 / UML / ArchiMate), READMEs em prosa,
  esboços em quadro branco.
- Um **território** — o código em execução: assinaturas de função,
  fronteiras de módulos, capacidades em tempo de execução, binários
  implantados.

Os dois se distanciam no exato momento em que a equipe publica uma
versão. Mapas ficam atrás das refatorações; refatorações quebram
invariantes que os mapas codificavam; a base de código torna-se a
única fonte autoritativa, mas a base de código não narra *por que*
tem a forma que tem. Revisores precisam reconstruir a intenção a
partir de `grep`, `blame` e memória tribal.

O ATS-V elimina a deriva **colapsando o mapa no território**. A
intenção arquitetural é expressa na mesma sintaxe de superfície que
tipos comuns — variantes, registros, protocolos, atributos — e é
verificada pelo mesmo compilador que verifica `Int + Int : Int`.
Existe exatamente uma única fonte de verdade, e ela é o código.

## 2. Os oito primitivos arquiteturais {#2-the-eight-architectural-primitives}

Toda anotação do ATS-V é construída a partir de oito primitivos
centrais por cog (pareados com as superfícies de atestação CVE e de
nível de corpus), cada um expresso por meio da sintaxe existente do
Verum. Nenhum deles introduz uma nova produção gramatical: variantes,
registros, atributos e protocolos já presentes na linguagem carregam
toda a carga.

| Primitivo | Portador | Pergunta que responde |
|-----------|----------|-----------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (variante) | O que este cog pode *fazer*? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (registro) | O que atravessa a borda do cog e sob qual disciplina? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Quais outros cogs podem compor-se legalmente com este? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (variante) | Em qual estágio de maturação este artefato está? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (variante) | Qual perfil metateórico o corpus de provas habita? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (variante) | Onde este código é executado? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (variante) | Qual estrato de admissibilidade lógica (construtivo → clássico → +reflexão → absoluto) ele ocupa? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (`Shape` do núcleo) | O portador agregado — uma `Shape` *é* uma impressão digital arquitetural tipada. |

Um cog (a unidade de compilação) declara sua `Shape` por meio do
atributo `@arch_module(...)` em sua declaração `module …;`.

### Forma mínima {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

O compilador lê isso como uma obrigação. Toda afirmação declarada —
*eu exijo estas capacidades, exponho aquelas para composição, preservo
estes invariantes de fronteira, executo neste nível, meu corpus de
provas repousa nesta fundação* — é verificada contra o corpo real do
código e contra o grafo de cogs ao redor.

### Forma estrita de nível de produção {#production-grade-strict-form}

Cogs de produção em modo estrito fornecem fechamento CVE completo
junto aos [primitivos CVE](./primitives/cve.md) sob `declarations:`,
usando construtores canônicos `Capability.<Variant>(...)` em atributos
`@arch_module(...)`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Resumo dos principais campos** (veja
[primitives/overview](./primitives/overview.md) para detalhes
aprofundados):

| Campo | Tipo | Onde ler |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | primitivos por cog | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | listas de capacidades + invariantes de fronteira | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | arestas do grafo de composição | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | superfície de atestação CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (ou registro `cve_closure`) | citações de descarregamento por eixo (obrigatório em modo estrito) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | indica se o cog impõe presença completa de fechamento CVE e CVE-AH | [audit-protocol](./audit-protocol.md) |

## 3. Verificação de tipos arquiteturais — o que o compilador faz {#3-architectural-type-checking-what-the-compiler-does}

Um verificador de tipos comum pergunta: *o valor que flui para este
espaço tem o tipo certo?* O verificador de tipos arquiteturais faz a
mesma pergunta um nível acima: *o cog que flui para este espaço de
composição tem a Shape certa, e o corpo do cog permanece dentro de sua
restrição de capacidade declarada?*

A verificação é estrutural, não nominal:

- **Corpo vs `requires`** — a inferência transitiva de capacidades
  baseada em linhas extrai capacidades exercidas por chamadas
  reconhecidas no corpo do cog e as verifica contra uma lista
  `requires` explicitamente declarada (`AP-001 CapabilityEscalation`).
  Omitir `requires` não impõe restrição; `requires: []` fixa o corpo
  em zero capacidades exigidas.
- **Composição (`B.requires ⊆ A.exposes`)** — se `Shape.exposes` do
  cog A contém `Capability.Read(ResourceTag.Database("ledger"))` e
  `Shape.requires` do cog B a lista, a verificação de composição
  estrutural admite a passagem; caso contrário, a composição rejeita
  com um código RFC estável (`AP-018 MissingHandoff`,
  `AP-005 FoundationDrift`, …) apontando para ambos os cogs pelo nome.

Inspecione superfícies inferidas vs fixadas diretamente com
`verum arch query --at FILE [--json]` ou verifique um arquivo com
`verum arch check FILE [--strict]` (veja
[arquitetura orientada a inferência do ATS-V-2](./ats-v2-direction.md)).

Diagnósticos arquiteturais emergem sob a mesma infraestrutura de
diagnóstico que erros de tipo comuns — mesmos ponteiros de trecho,
mesma integração LSP, mesmo fluxo `verum check`. A arquitetura não é
mais uma etapa separada de revisão; ela faz parte do compilador.

A fase do ATS-V (`phase_ats_v`) executa em **todo caminho que analisa
um módulo** — `verum check`, `verum build`, `verum run`, arquivo único
ou modo projeto — no momento em que as declarações do módulo existem.
Um `@arch_module(...)` malformado é, por si só, um erro de compilação,
nunca silêncio: um campo desconhecido (`UnknownField`, com sugestão de
grafia), um valor de enumeração desconhecido (`UnknownVariant` — por
exemplo, um estrato fora de `{LFnd, LCls, LClsTop, LAbs}`) ou um
argumento obrigatório ausente nomeiam exatamente o que o analisador
sintático não pôde aceitar. Um módulo sem nenhum `@arch_module(...)`
passa de forma vacante — a anotação é opcional, o julgamento do que
você anota não é.

## 4. O catálogo de quarenta e seis antipadrões {#4-the-forty-six-anti-pattern-catalog}

A verificação acima é a base; sobre ela, o ATS-V empilha um catálogo
canônico de **quarenta e seis** defeitos arquiteturais, cada um
registrado como um predicado em `verum_kernel::arch_anti_pattern` e
espelhado em `core.architecture.anti_patterns`. O catálogo divide-se em
cinco faixas:

- **Núcleo de capacidade / composição (`AP-001` .. `AP-010`)** —
  escalonamento de capacidade, vazamento de capacidade, ciclo de
  dependência, mistura de níveis, deriva de fundação, mistura de
  registros, transposição de transações / recursos, regressão de
  ciclo de vida, completude de fechamento CVE. Veja
  [antipadrões clássicos](./anti-patterns/classical.md).

- **Ontologia de fronteira / ciclo de vida / capacidade (`AP-011` .. `AP-026`)** —
  admissibilidade de estrato, invariantes de fronteira, tipos de
  mensagem pendentes, travessias de rede não autenticadas, disciplina
  `@deterministic`, variantes de capacidade lineares / relevantes,
  passagens ausentes, rebaixamentos de fundação, contratos de
  persistência e limite temporal, lavagem de capacidades, ciclo de vida
  transitivo, deriva entre declaração e corpo, alinhamento entre
  fundação e conteúdo. Veja
  [antipadrões de ontologia de fronteira / ciclo de vida / capacidade](./anti-patterns/articulation.md).

- **Modal-temporal (`AP-027` .. `AP-032`)** — inconsistência temporal,
  fragilidade contrafactual, adjunto ausente, violação de propriedade
  universal, evolução fantasma, refatoração não equivalente segundo
  Yoneda. Veja
  [antipadrões modal-temporais](./anti-patterns/mtac.md) e o
  [conjunto de primitivos MTAC](./mtac.md).

- **Higiene de articulação CVE (`AP-033` .. `AP-040`)** —
  operacionaliza os conceitos estruturantes da
  [arquitetura CVE](./cve/overview.md): uso de citação retratada,
  hipótese sem plano de maturação, interpretação em corpus maduro,
  personificação de observador, auditoria sem limites, substrato
  implícito, sobre-extensão de ancoragem, autorreferência sem operador
  + ponto fixo. Veja
  [faixa de higiene de articulação CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Honestidade de provas e antimanipulação de recompensas (`AP-041` .. `AP-046`)** —
  contratos vazios (`ensures true`, `requires == ensures`, premissas
  insatisfatíveis), vazamentos silenciosos de `admit`/`sorry`, campos
  de testemunha meramente `Bool`, testemunhas de não vacuidade
  ausentes, builtins ou axiomas não certificados e controles negativos
  semânticos ausentes. Veja
  [faixa de honestidade de provas](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Cada antipadrão publica:

1. **Um código RFC estável** (`ATS-V-AP-NNN`) — o código nunca muda,
   mesmo quando a explicação em prosa é reescrita.
2. **Um predicado de verificação** — a condição formal sob a qual o
   padrão é disparado.
3. **Uma sonda executável** — o menor contraexemplo sintético
   `Shape` + `DiagnosticContext` pareado com a linha de base limpa em
   `verum_kernel::arch_probe`.
4. **Uma receita de remediação** — a transformação concreta de código
   que resolve o defeito.

O catálogo completo é enumerável via `verum audit --arch-discharges` e
`verum arch catalog`, sendo, portanto, parte da interface externa do
corpus, e não uma preocupação privada do compilador.

## 5. O alinhamento CVE — Construtivo / Verificável / Executável {#5-the-cve-alignment-constructive-verifiable-executable}

O primitivo `Lifecycle` do ATS-V carrega a **taxonomia canônica de
sete símbolos do CVE**:

| Glifo | Variante | Construtivo | Verificável | Executável |
|-------|----------|-------------|-------------|------------|
| `[T]` | `Theorem(since)` | sim | sim | sim |
| `[D]` | `Definition` | sim | trivial | sim |
| `[C]` | `Conditional(conds)` | condicional | condicional | condicional |
| `[P]` | `Postulate(citation)` | sim | externo | sim |
| `[H]` | `Hypothesis(confidence)` | parcial | ausente | ausente |
| `[I]` | `Interpretation(reason)` | ausente | ausente | ausente |
| `[✗]` | `Retracted(reason, repl)` | n/a (retirado) | — | — |

CVE é o *quadro universal de corretude* que o Verum aplica a toda
proposição, não apenas à arquitetura. Um corpo de função é tipado em
CVE: *ele carrega um construtor (C), admite uma verificação (V),
reduz-se a código executável (E)?* Um enunciado de teorema é tipado
em CVE. Uma Shape arquitetural é tipada em CVE. Os sete símbolos são
a taxonomia transversal que permite ao auditor enumerar, por glifo,
exatamente quais posições estão maduras (`[T]`/`[D]`) e quais ainda
devem um descarregamento (`[H]`/`[I]`).

O arcabouço CVE completo — três eixos, sete configurações, sete
camadas L0..L6 — está documentado em:

- [CVE — três eixos](./cve/three-axes.md) — Construtivo, Verificável
  e Executável como dimensões ortogonais.
- [CVE — sete configurações](./cve/seven-configurations.md) — a
  tabela-verdade sobre os três eixos e o que cada célula significa.
- [CVE — sete símbolos](./cve/seven-symbols.md) — a taxonomia
  canônica de glifos usada em Lifecycle, relatórios de auditoria e na
  superfície para duplo público.
- [CVE — sete camadas](./cve/seven-layers.md) — de L0 (objeto) até
  L6 (antifilosófica), e por que as subcamadas internas L0..L7 do
  ATS-V habitam apenas CVE-L4.
- [Higiene de articulação](./cve/articulation-hygiene.md) — a
  disciplina de proibição de registro de CVE-L6.

## 6. Três eixos ortogonais — Capacidade, Propriedade, Contexto {#6-three-orthogonal-axes-capability-property-context}

O Verum carrega três dimensões independentes que são rotineiramente
confundidas. O ATS-V torna a ortogonalidade explícita e verificável.

| Eixo | Portador | Fase | Custo | O que rastreia |
|------|----------|------|-------|----------------|
| **Capacidade** | `@arch_module(requires: …, exposes: …)`, enum `Capability` | arquitetural em tempo de compilação | 0 ns | O que o cog tem *permissão* para fazer |
| **Propriedade** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | tempo de compilação em tipos de função | 0 ns | O que o *corpo* da função realmente faz |
| **Contexto** | `using [Database, Logger, Clock]` | DI em tempo de execução | ~5–30 ns de busca | Quais provedores a função precisa *agora* |

Os três compõem-se livremente. Uma função pode simultaneamente:

- Pertencer a um cog restrito por
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (ela tem permissão arquitetural para abrir conexões TCP de saída).
- Carregar propriedades computacionais `{Async, Fallible, IO}` (seu
  corpo realmente realiza E/S assíncrona que pode falhar).
- Exigir contexto em tempo de execução `using [Logger, MetricsSink]`
  (o chamador precisa fornecer essas dependências com `provide`).

Cada falha pertence à sua própria camada:

- Um corpo que exerce uma capacidade reconhecida fora da lista
  `requires` declarada em seu cog dispara
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Uma `pure fn` que invoca uma operação `{IO}` ou `{Mutates}` falha
  na verificação de propriedades computacionais (`E503`).
- Um ponto de chamada que invoca uma função `using [...]` sem um
  `provide` envolvente falha na verificação de contexto (`E600`).

Para a discussão completa, veja [Três eixos ortogonais](./orthogonality.md).

## 7. A superfície para duplo público {#7-the-dual-audience-surface}

O ATS-V possui dois públicos simultâneos, e cada artefato produzido
por ele é renderizado para ambos:

**Superfície do desenvolvedor** — concisa, ergonômica, opcional.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

A anotação é lida em segundos. O compilador emite zero diagnósticos
quando o corpo corresponde; não se pede ao desenvolvedor que repita
qualquer informação já inferível a partir do código.

**Superfície do auditor** — exaustiva, legível por máquina, obrigatória.

```bash
$ verum arch query --at src/checkout.vr --json # linhas de capacidade inferidas vs fixadas
$ verum audit --arch-discharges                # 46 antipadrões + intrínsecos arquiteturais do núcleo
$ verum audit --counterfactual                 # o que muda se trocarmos uma decisão?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # verificação de 3 slots: substituição + NbE + invólucro de política kernel_v0
$ verum audit --reflection-tower               # diagnósticos estruturais de reflexão (structural_only; sem reprodução de teoremas)
$ verum audit --bundle                         # diagnósticos de execução de portas atuais; sem afirmação de prova agregada
```

O auditor vê códigos RFC estáveis, citações, dependências transitivas
do grafo de provas e inventários de axiomas de arcabouço — nada disso
precisou ser mantido manualmente pelo desenvolvedor. A mesma fonte
produz ambas as visões.

O layout detalhado está em
[Superfície para duplo público](./dual-audience.md); as portas de
auditoria estão catalogadas em
[Protocolo de auditoria](./audit-protocol.md).

## 8. Além das verificações estáticas — raciocínio modal e contrafactual {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

O ATS-V não é apenas um verificador estático de formas. Ele carrega
três mecanismos de raciocínio que operam sobre o grafo arquitetural:

- **[Cálculo Arquitetural Modal-Temporal (MTAC)](./mtac.md)** —
  primitivos para falar sobre *quando* uma decisão arquitetural foi
  tomada (`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`),
  *quem* a observa e *sob qual modalidade* ela vale. Seis operadores
  da Lógica Arquitetural Modal (`Necessity` □, `Possibility` ◇,
  `Eventually` ◇F, `Always` □G, `Until` U, `CounterfactualImpl` ⇨)
  compõem-se com cinco observadores canônicos de Yoneda (`EndUser`,
  `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).

- **[Mecanismo de raciocínio contrafactual](./counterfactual.md)** —
  um avaliador não destrutivo que responde a perguntas do tipo *e se?*
  sobre o grafo arquitetural. Troque uma decisão, mude uma Foundation
  ou altere um conjunto de capacidades — o mecanismo informa quais
  invariantes valem em ambos os cenários (`HoldsBoth` — estável),
  apenas na base (`HoldsBaseOnly` — regressão), apenas na alternativa
  (`HoldsAltOnly` — melhoria) ou em nenhum (`HoldsNeither` —
  instável). Um relatório contrafactual é um artefato de primeira
  classe; ele carrega uma forma JSON versionada por esquema e é
  adequado para armazenamento de longo prazo em crônicas de auditoria.

- **[Analisador de adjunções](./adjunctions.md)** — reconhece quatro
  adjunções canônicas no grafo de design (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, além de `CustomAdjunction`). Cada instância
  vem com um manifesto de preservação/ganho descrevendo quais
  invariantes são conservados ao longo do movimento e quais obrigações
  são ganhas.

## 9. Autoaplicação — o ATS-V tipa a si mesmo {#9-self-application-ats-v-types-itself}

Pela disciplina *sem conceitos estrangeiros*, o próprio ATS-V é um
cog Verum: `core.architecture.types` declara sua própria anotação
`@arch_module(...)`. As definições de tipo para `Capability`,
`Boundary`, `Lifecycle`, `ModuleShape`, etc. vivem em arquivos `.vr`
que o mesmíssimo verificador de tipos valida. Não existe válvula de
escape privilegiada. Se o sistema de tipos do ATS-V rejeitar uma
Shape, isso inclui Shapes pertencentes à sua própria implementação.

Isso é mais do que estética. A autoaplicação é o *teste* de que os
primitivos do ATS-V são suficientes. Um primitivo de que o próprio
ATS-V precisa, mas não consegue expressar em sua própria superfície, é,
por construção, um primitivo que não pertence ao conjunto canônico.

Para a auto-atestação formal, veja
[Autoaplicação](./self-application.md).

## 10. O que esta seção contém {#10-what-this-section-contains}

Esta categoria se ramifica a partir desta visão geral nos seguintes
documentos substanciais. Cada um é autocontido — você pode ler
qualquer um deles como ponto de partida e seguir as referências
cruzadas internas de volta aos demais.

```text
architecture-types/
├── index.md                         (esta página)
│
├── primitives/
│   ├── overview.md                  · resumo dos primitivos
│   ├── capability.md                · possibilidade de primeira classe
│   ├── boundary.md                  · disciplina de tráfego tipado entre cogs
│   ├── composition.md               · álgebra de composição de cogs
│   ├── lifecycle.md                 · taxonomia de 7 símbolos CVE
│   ├── foundation.md                · perfil metateórico
│   ├── tier.md                      · posicionamento de execução
│   ├── stratum.md                   · estrato de admissibilidade lógica
│   ├── shape.md                     · portador agregado
│   ├── cve.md                       · declarações de atestação CVE
│   └── corpus.md                    · invariantes de corpus entre cogs
│
├── cve/
│   ├── overview.md                  · o quadro universal de corretude
│   ├── three-axes.md                · dimensões C / V / E
│   ├── seven-configurations.md      · semântica de tabela-verdade
│   ├── seven-symbols.md             · taxonomia canônica de glifos
│   ├── seven-layers.md              · estratificação L0 .. L6
│   ├── articulation-hygiene.md      · disciplina de autoaplicação CVE-L6
│   └── architectural-revisions.md   · crônica de revisões L4
│
├── anti-patterns/
│   ├── overview.md                  · o catálogo de 46 padrões + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · índice completo de padrões AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capacidade / Propriedade / Contexto — três eixos
├── mtac.md                          · cálculo arquitetural modal-temporal
├── counterfactual.md                · mecanismo de raciocínio contrafactual
├── adjunctions.md                   · adjunções arquiteturais canônicas
├── audit-protocol.md                · o fluxo de trabalho de auditoria do corpus
├── dual-audience.md                 · superfície do desenvolvedor vs superfície do auditor
├── self-application.md              · ATS-V anotado pelo ATS-V
├── operationalisation.md            · auxiliares de dados puros e pinos de solidez
├── ats-v2-direction.md              · arquitetura orientada a inferência e verum arch query
├── red-team.md                      · modelagem adversarial de ameaças — vetores de ataque e fechamentos
└── cross-side-pin.md                · disciplina de alinhamento núcleo ↔ Verum
```

A biblioteca `core/architecture/` do lado Verum possui onze arquivos
de submódulo reexportados por `mod.vr` que expõem a camada
operacional do ATS-V: `types.vr`, `capability_ontology.vr`,
`anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`,
`yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr` e `parse.vr`.
Cada um entrega seus tipos, funções auxiliares e pontes de axiomas
`@kernel_discharge(...)` para a contraparte do lado do núcleo em
`crates/verum_kernel/src/arch*.rs`. Veja
[operacionalização](./operationalisation.md) para o catálogo completo
e [pino entre lados](./cross-side-pin.md) para a garantia de
alinhamento que mantém ambos os lados sincronizados.

Um leitor novo em tipagem arquitetural deve seguir o caminho
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
Um leitor vindo de engenharia de verificação pode preferir
**[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Onde o ATS-V se encaixa no panorama mais amplo do Verum {#11-where-ats-v-fits-in-the-wider-verum-picture}

O ATS-V é uma das três dimensões de sistema de tipos que se
intersectam no Verum:

- O **sistema de tipos de valores** — Hindley-Milner com
  refinamentos, tipos dependentes, linearidade e polimorfismo de
  linhas. Documentado em [Linguagem → Tipos](/pt-br/docs/language/types).
- A **escada de verificação** — estratégias semânticas ordenadas de
  `runtime` até `certified` e `synthesize` (com nove níveis ordenados
  de `VerifyStrategy` em `core.architecture.types` e treze
  palavras-chave gramaticais `@verify(...)`). Documentada em
  [Verificação](/pt-br/docs/category/verification).
- O **sistema de tipos arquiteturais** — o que *esta* categoria cobre.

As três dimensões compartilham o mesmo compilador, a mesma
infraestrutura de diagnóstico e a mesma fronteira confiável. Um
defeito no maquinário de verificação não pode tornar o ATS-V
inconsistente; um defeito no verificador arquitetural não pode
injetar teoremas falsos no corpus de provas. A ortogonalidade é
estrutural, não apenas estilística.

Para a visão de alto nível que une as três, veja
[Filosofia → Princípios](/pt-br/docs/foundations/principles).
