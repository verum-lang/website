---
sidebar_position: 1
title: "As oito primitivas arquiteturais"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum e Shape — as oito primitivas nativas de Verum sobre as quais o ATS-V é construído."
slug: "/pt-br/docs/architecture-types/primitives"
locale: "pt-br"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# As primitivas arquiteturais {#the-architectural-primitives}

O Sistema de Tipos Arquiteturais para Verum (ATS-V) não importa
conceitos estrangeiros. Toda afirmação arquitetural — capacidade,
fronteira, ciclo de vida, disciplina de composição — é expressa na
*sintaxe existente de Verum*: variantes, registros, atributos e
protocolos. As primitivas listadas abaixo compõem o vocabulário canônico.

As oito primeiras (primitivas por cog) descrevem a intenção
arquitetural de um único cog. A nona (CVE) é a forma como um cog atesta
sua própria descarga Construtiva / Verificável / Executável. A décima
(Corpus) abrange propriedades entre cogs que nenhum cog isolado pode
atestar sozinho.

Esta página é um tour guiado. Cada primitiva possui seu próprio
documento de aprofundamento vinculado na tabela; leitores novos no
ATS-V devem ler esta página em ordem e, em seguida, acompanhar os
aprofundamentos na sequência em que aparecem em seu próprio trabalho.

## 1. Visão geral das primitivas {#1-the-primitives-at-a-glance}

### Primitivas por cog {#per-cog-primitives}

| # | Primitiva | Superfície em Verum | Pergunta que responde | Aprofundamento |
|---|-----------|---------------------|-----------------------|----------------|
| 1 | **Capability** | `type Capability is …` (variante) | O que este cog pode *fazer*? | [detalhes](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (registro) | O que cruza a borda do cog, e como? | [detalhes](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Com quais cogs pares este cog se compõe? | [detalhes](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (variante) | Em qual estágio CVE está este artefato? | [detalhes](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (variante) | Qual perfil metateórico sustenta o corpus de provas? | [detalhes](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (variante) | Onde este código é executado? | [detalhes](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (variante) | Qual estrato de admissibilidade lógica ele ocupa? | [detalhes](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (`Shape` do núcleo) | O portador agregado — um `ModuleShape` *é* a impressão digital arquitetural. | [detalhes](./shape.md) |

### Primitiva de atestação de descarga {#discharge-attestation-primitive}

| # | Primitiva | Superfície em Verum | Pergunta que responde | Aprofundamento |
|---|-----------|---------------------|-----------------------|----------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Como o cog atesta sua descarga Construtiva / Verificável / Executável? | [detalhes](./cve.md) |

### Primitiva entre cogs {#cross-cog-primitive}

| # | Primitiva | Superfície em Verum | Pergunta que responde | Aprofundamento |
|---|-----------|---------------------|-----------------------|----------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Qual é a aparência do *grafo inteiro de cogs* em conjunto? | [detalhes](./corpus.md) |

## 2. O agregado — `Shape` {#2-the-aggregate-shape}

Todo cog declara sua intenção arquitetural por meio do atributo
`@arch_module(...)`. O compilador lê o atributo no portador do núcleo
`verum_kernel::arch::Shape`, espelhado na biblioteca padrão como
`core.architecture.types.ModuleShape` — um registro de 13 campos que
combina as primitivas por cog, flags de presença de capacidades
declaradas pelo autor, a tripla de fechamento CVE, declarações CVE
opcionais e uma flag de rigor (`strict`):

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` é o tipo arquitetural do cog. Dois cogs com shapes
compatíveis compõem diretamente sob `A ⊗ B`; cogs cujas fundações ou
níveis de execução divergem exigem uma ponte explícita (veja
[composição](./composition.md)).

## 3. Como `@arch_module` é mapeado para `Shape` {#3-how-archmodule-reads-onto-shape}

A anotação aceita argumentos nomeados em qualquer ordem — todo campo é
opcional no modo flexível e assume por padrão
`shape_default_for_unannotated()`. Uma anotação mínima é:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…que produz um shape com restrições `exposes` / `requires` omitidas
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (o
padrão), `MsfsStratum.LFnd`, `strict: false` e `declarations: Maybe.None`.

Uma declaração `Theorem` completa em modo estrito fornece o fechamento
CVE e `ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

O compilador valida cada campo individualmente durante a análise
sintática e, em seguida, verifica o shape em relação ao corpo do cog e
ao registro de pares. Declarar uma capacidade em `requires` que o corpo
não exerce é conservador (exposto como `dead_rights` por `verum arch query`
quando o grafo de chamadas está fechado, ou sinalizado como aviso por
`AP-017 OrphanCapability` para capacidades relevantes); o oposto — o
corpo exercer uma capacidade reconhecida fora da lista `requires`
declarada — é [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. A disciplina de "nenhuma nova gramática" {#4-the-discipline-of-no-new-grammar}

Toda primitiva usa uma de três formas gramaticais já existentes em Verum:

- **Tipos variantes** (`type X is A | B(T) | …`) carregam enumerações:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding`, etc.
- **Tipos registro** (`type X is { … }`) carregam agregados: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Atributos** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) carregam anotações anexadas a
  declarações.

Não existe palavra-chave `architecture`. Não existe palavra-chave
`capability`. Não existe forma especial de declaração `module …` para
cogs arquiteturais. A disciplina é *estrita*: uma extensão que exigisse
uma nova produção gramatical seria evidência de que a primitiva não
pertence ao conjunto canônico.

Isso traz benefícios de três maneiras:

1. **Reutilização de ferramentas.** O LSP, o formatador, o analisador
   sintático, o verificador de tipos e o expansor de macros funcionam no
   código ATS-V com zero regras gramaticais de caso especial.
2. **Ergonomia de migração.** Uma base de código pode adotar o ATS-V de
   forma incremental — anotando um cog por vez — sem dias de corte
   obrigatório, sem divisão de versões do parser e sem atualizações do
   servidor de linguagem.
3. **Autoaplicação.** O próprio cog `core.architecture.types` do ATS-V
   é anotado com `@arch_module(...)`. O verificador de tipos que valida o
   código de aplicação também valida as próprias primitivas do ATS-V.
   Não há válvula de escape privilegiada.

## 5. Lendo as primitivas sem contexto prévio {#5-reading-primitives-without-context}

A página de aprofundamento de cada primitiva é autocontida. Você pode
ler [capability](./capability.md) sem antes ler [boundary](./boundary.md).
As referências cruzadas dentro dos aprofundamentos apontam todas para
outros documentos desta categoria e para tipos relacionados da biblioteca
padrão `core/` — nunca para especificações internas.

Um leitor que ingressa no sistema sem exposição prévia à tipagem
arquitetural obterá o maior aproveitamento lendo na seguinte ordem:

1. **[Lifecycle](./lifecycle.md)** — a taxonomia CVE de 7 símbolos.
   Lifecycle é a primitiva mais simples e a que mais aparece em revisões
   de código.
2. **[Capability](./capability.md)** — o tipo de "permissão" de primeira
   classe. Capacidades são a unidade de autoridade arquitetural e são
   conservadas ao longo da composição.
3. **[Shape](./shape.md)** — o agregado. Uma vez que Lifecycle e
   Capability sejam familiares, o restante dos campos de `ModuleShape` é
   lido com facilidade.
4. **[Foundation](./foundation.md)** — o perfil metateórico.
   Especialmente importante para equipes que misturam corpora de provas.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — posicionamento
   de execução e posicionamento de admissibilidade lógica. A maioria dos
   cogs usa os padrões (`MultiTier([Interp, Aot])` ou `Aot`, `LFnd`);
   esses campos importam principalmente para pontes entre níveis e
   estratificação de corpora de provas.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   a disciplina do tráfego entre cogs. A maioria dos cogs usa padrões
   sensatos; essas primitivas tornam-se estruturais em projetos com
   múltiplos cogs.

## 6. A disciplina por meio de um exemplo {#6-the-discipline-by-example}

Um pequeno exemplo prático mostra como as primitivas se interligam.
Temos um cog de liquidação de pagamentos cuja intenção arquitetural é:

- Artefato da classe *Teorema* (estrutural, com fechamento CVE completo e
  `Purpose` / `CognitiveSubstrate` declarados).
- Exige leituras no banco de dados do livro-razão (`ledger`), escritas
  de liquidação (`settlement`), gRPC de saída para um detector de fraude
  e leituras de logger/configuração, enquanto oferece persistência de
  liquidação a chamadores a montante.
- Compõe-se com `payment.fraud` e `payment.audit`.
- Executa no nível 1 AOT em uma fundação ZFC + 2-inacc, estrato `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

A fase ATS-V lê isso como oito obrigações interligadas:

1. **Lifecycle** — declara `[T]` Theorem; o fechamento CVE completo é
   obrigatório (`AP-010`), e no modo estrito `Purpose` (`AP-037`) e
   `CognitiveSubstrate` (`AP-038`) são exigidos.
2. **Foundation** — o corpus de provas usa `ZfcTwoInacc`; citações
   estrangeiras a HoTT ou Cubical exigem uma ponte por funtor (`AP-005`,
   `AP-026`).
3. **Stratum** — estabelece-se em `LFnd`; declarar `LAbs` é rejeitado
   incondicionalmente (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — o corpo visa o nível 1 AOT; níveis incompatíveis de pares
   disparam `AP-004 TierMixing` (o parser de `@bridge_tier(...)` existe
   em `verum_kernel::arch_parse`, embora `check_tier_mixing` ainda não
   consulte `@bridge_tier` para suprimir incompatibilidades).
5. **Capability `requires`** — fixa o que o corpo pode exercer (leituras
   do livro-razão, escritas de liquidação, gRPC de saída, logger e
   configuração). Qualquer capacidade reconhecida no corpo fora de
   `requires` dispara `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — declara a superfície oferecida aos pares
   compositores (`B.requires ⊆ A.exposes`, imposto por `AP-018 MissingHandoff`
   em `verum_kernel::arch_composition` e sondas do núcleo; ainda não
   conectado em `phase_ats_v`); ela não amplia as permissões do próprio
   corpo.
7. **Invariantes de Boundary** — declara semântica tudo-ou-nada,
   tratamento autenticado primeiro e respeito à contrapressão
   (`AP-012 InvariantViolation` e `AP-014 UnauthenticatedCrossing` vivem
   em `verum_kernel::arch_anti_pattern` e são exercitados por
   `arch_probe` / testes unitários em vez de populados a partir de
   percursos de corpo em `phase_ats_v` atualmente).
8. **Composition** — declara arestas de saída para pares `payment.fraud`
   e `payment.audit` para ordenação de ciclo de vida entre pares
   (`AP-009` / `AP-024`) e compatibilidade de fundação entre pares
   (`AP-005` / `AP-019`); a detecção de ciclos (`AP-003`) executa em
   `verum audit --arch-corpus` sobre arestas `mount` resolvidas (ainda
   não conectada a partir de `composes_with` em `phase_ats_v`).

Essas obrigações vivem no sistema de tipos. A fase ATS-V emite
diagnósticos estáveis `ATS-V-AP-NNN` para cada violação juntamente com
os erros de tipo comuns.

## 7. Onde cada primitiva se integra ao restante do sistema {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitiva | Conecta-se a … |
|-----------|----------------|
| **Capability** | o sistema de propriedades (`PropertySet`), o sistema de contextos (`using [...]`), inferência de capacidades baseada em linhas (`verum arch query`) e [Três eixos ortogonais](../orthogonality.md). |
| **Boundary** | codificação de transmissão (`core.encoding`), contrapressão (`core.runtime`) e autenticação (`core.security`). |
| **Composition** | o sistema de módulos (`mount`), `core.architecture.composition` e dependências de pacotes de cog (`verum package`). |
| **Lifecycle** | CVE (os [sete símbolos](../cve/seven-symbols.md)), relatórios de auditoria e amadurecimento de corpora de provas. |
| **Foundation** | o inventário de axiomas de arcabouço (`verum audit --framework-axioms`), classificação de fundações (`verum audit --foundation-profiles`) e exportação de provas. |
| **Tier** | o pipeline bytecode VBC + LLVM AOT + GPU; `verum run --interp` vs `--aot`. |
| **Stratum** | admissibilidade lógica (`AP-011`) e a disciplina da [Coordenada MSFS](../../verification/msfs-coord.md). |
| **Shape** | o portador agregado — consumido por `verum arch check`, `verum arch query`, `verum inspect` e todos os portões de auditoria do ATS-V. |

Cada conexão está documentada dentro do aprofundamento correspondente.

## 8. O que a anotação ATS-V *não* é {#8-what-ats-v-annotation-is-not}

Alguns esclarecimentos que evitam leituras equivocadas comuns.

- **`@arch_module(...)` não é um sistema de permissões em tempo de execução.**
  É um *tipo* — uma especificação arquitetural estática verificada em
  relação ao corpo e ao grafo de pares. A conexão de dependências em
  tempo de execução é tarefa do
  [sistema de contextos](../../language/context-system.md).
- **Um `ModuleShape` não possui representação por chamada em tempo de execução.**
  O compilador verifica `Shape` estaticamente em tempo de compilação com
  zero sobrecarga de despacho em tempo de execução. Para auditoria da
  cadeia de suprimentos sem código-fonte, binários AOT incorporam um
  manifesto JSON somente leitura `VERUM_SHAPE_MANIFEST_v1` legível via
  `verum inspect <binary> [--json]`.
- **Sobredeclarar `requires` é conservador, não um erro de escalação.**
  A *subdeclaração* (o corpo usa X fora de uma lista `requires` declarada)
  dispara `AP-001`. Entradas não utilizadas sobredeclaradas aparecem
  como `dead_rights` em `verum arch query` assim que o grafo de chamadas
  é fechado (e capacidades relevantes não utilizadas emitem um aviso via
  `AP-017`).
- **`requires: []` não é o mesmo que omitir `requires`.** Uma lista vazia
  explícita restringe o corpo a zero capacidades exigidas
  (`capability_fields.requires == true`); omitir `requires` deixa o
  corpo irrestrito (`capability_fields.requires == false`). Em contraste,
  `composes_with: []` simplesmente declara não haver pares de composição
  de saída.

## 9. Referências cruzadas {#9-cross-references}

- [Capability — possibilidade de primeira classe](./capability.md)
- [Boundary — tráfego tipado entre cogs](./boundary.md)
- [Composition — a álgebra de composição de cogs](./composition.md)
- [Lifecycle — taxonomia CVE de 7 símbolos](./lifecycle.md)
- [Foundation — perfil metateórico](./foundation.md)
- [Tier — posicionamento de execução](./tier.md)
- [Stratum — estrato de admissibilidade lógica](./stratum.md)
- [Shape — portador agregado](./shape.md)
- [CVE — primitivas Construtiva / Verificável / Executável](./cve.md)
- [Corpus — primitivas entre cogs](./corpus.md)
- [Três eixos ortogonais](../orthogonality.md) — capacidade vs
  propriedade vs contexto.
- [Visão geral de antipadrões](../anti-patterns/overview.md) — os
  quarenta e seis defeitos canônicos que o ATS-V detecta em cinco faixas
  (`AP-001`..`AP-046`).
- [Protocolo de auditoria](../audit-protocol.md) — como executar os
  portões de auditoria que consomem Shapes.
