---
sidebar_position: 10
title: "Três eixos ortogonais — Capacidade, Propriedade, Contexto"
description: "Por que Verum mantém três dimensões independentes de rastreamento estático, o que cada uma rastreia e por que fundi-las é um erro de categoria."
slug: "/pt-br/docs/architecture-types/orthogonality"
locale: "pt-br"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Três eixos ortogonais — Capacidade, Propriedade, Contexto {#three-orthogonal-axes-capability-property-context}

Uma leitura equivocada comum de Verum é: *"capacidades, propriedades e
o sistema de contextos descrevem o que uma função faz — certamente são
a mesma coisa em três sintaxes?"* Não são. Os três são **ortogonais**:
cada um rastreia um aspecto diferente, executa em uma fase diferente,
tem um custo diferente e falha por um motivo diferente. Confundi-los é
um erro de categoria que deixa bases de código subespecificadas de
maneiras sutis.

Esta página explica, com exemplos, por que Verum mantém os três
distintos, como eles cooperam e que tipo de defeito cada um captura que
os outros não conseguem.

## 1. Os três eixos — em resumo {#1-the-three-axes-at-a-glance}

| Eixo | Onde vive | O que rastreia | Fase | Custo | Modo de falha |
|------|-----------|----------------|------|-------|---------------|
| **Capacidade** | `@arch_module(exposes: [...], requires: [...])` | O que o cog tem *permissão* para fazer | arquitetural em tempo de compilação | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — o corpo exerce uma capacidade além de sua restrição explícita `requires` |
| **Propriedade** | `PropertySet` carregado nos tipos de função (verificações `pure fn`) | O que o *corpo* da função realmente faz | tipo de função em tempo de compilação | 0 ns | `E503` — uma `pure fn` invoca uma operação `IO`, `Async`, `Mutates`, `FFI` ou `Spawns` |
| **Contexto** | Cláusula `using [Database, Logger]` em `fn` | Quais provedores o tempo de execução deve injetar *agora* | assinatura de DI em tempo de compilação; consulta em tempo de execução | ~5–30 ns | `E600` / `E613` — `provide` ausente no local de chamada ou contexto não declarado em `using [...]` |

Três eixos, três fases, três superfícies de falha — escolhidos porque
correspondem a três *perguntas de engenharia* diferentes que um revisor
faz a uma função:

- *"Isso é permitido nesta parte do sistema?"* — capacidade.
- *"O que esta função realmente computa?"* — propriedade.
- *"Do que esta função precisa no momento da chamada?"* — contexto.

Um único mecanismo não consegue responder às três sem perder precisão em
pelo menos duas delas.

## 2. A ortogonalidade, demonstrada {#2-the-orthogonality-demonstrated}

Considere quatro funções, cada uma carregando diferentes combinações
dos três eixos:

### 2.1 Aritmética pura — nenhum dos três {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capacidade:** nenhuma — computação pura.
- **Propriedade:** `{Pure}` — sem E/S, assincronia, mutação ou
  leituras/escritas externas.
- **Contexto:** nenhum — nenhum provedor necessário.

A função mais simples possível. Todos os três eixos estão em zero. O
verificador de tipos confirma cada um separadamente; nenhum é implicado
pelos demais.

### 2.2 Registro de log — propriedade + contexto, capacidade em nível de cog {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capacidade:** o *cog* declara `Capability.Read(ResourceTag.Logger)`
  (ou a capacidade personalizada canônica grafada como
  `Capability.Custom("logger")` dentro de `@arch_module(...)`,
  correspondendo à variante Verum `Capability.CustomCapability("logger")` em
  `core.architecture.types.Capability`) em
  seu `requires` ao fixar sua superfície arquitetural de capacidades. A
  função em si não introduz uma nova declaração arquitetural.
- **Propriedade:** `{IO}` — o corpo realiza E/S via `Logger`.
- **Contexto:** `using [Logger]` — o tempo de execução deve injetar um
  provedor `Logger`.

Uma função que *usa* um contexto carrega um requisito de DI em tempo de
execução, enquanto o cog fixa separadamente capacidades arquiteturais.
Uma função que possui uma propriedade computacional não exige
necessariamente um contexto (por exemplo, `{IO}` causado por operações
diretas em arquivo sem nenhum provedor de contexto).

### 2.3 Escrita direta em arquivo — capacidade + propriedade, sem contexto {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capacidade:** o pino arquitetural do cog contabiliza
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Propriedade:** `{IO, Fallible}` — o corpo realiza E/S de arquivo
  que pode falhar.
- **Contexto:** nenhum — `write_bytes` é uma função livre em
  `core.io.file`, não um provedor obtido de `using [...]`.

Capacidades e propriedades caminham juntas aqui, enquanto contextos não.
A função alcança o arquivo por meio de uma camada de biblioteca sem
estado; a lista de contextos em tempo de execução está vazia.

### 2.4 A tripla completa — saída gRPC + DI + propriedade {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capacidade:** o cog fixa
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` (para
  gRPC de saída), `Capability.Read(ResourceTag.Logger)` e
  `Capability.Custom("tracing")` em `@arch_module(...)` (representada como
  `Capability.CustomCapability("tracing")` no enum `Capability` do Verum e
  registrada em `core.architecture.capability_ontology`).
- **Propriedade:** `{Async, Fallible, IO}`.
- **Contexto:** `using [FraudClient, Logger, Tracer]`.

Todos os três eixos são não triviais. Cada um captura uma classe
diferente de defeito:

- *Capacidade* captura: o cog fixa `requires` sem permitir gRPC de
  saída, mas o corpo o exerce — `ATS-V-AP-001`.
- *Propriedade* captura: uma `pure fn` invoca `fetch_score` — erro de
  propriedade computacional (`E503`).
- *Contexto* captura: o local de chamada não faz `provide` de um
  `FraudClient` — erro de verificação de contexto (`E600`).

Remover qualquer um dos eixos permitiria silenciosamente que uma dessas
classes de defeito passasse despercebida.

## 3. Por que não unificá-los? {#3-why-not-unify-them}

Um instinto natural de design é "isso parece redundante; vamos colapsar
os três em um único mecanismo". As razões contra:

### 3.1 Níveis de abstração diferentes {#3-1-different-abstraction-levels}

- **Capacidade** vive no nível do *cog* — um fato arquitetural estático
  sobre a unidade de compilação.
- **Propriedade** vive no nível da *função* — um fato estático sobre o
  corpo de uma função particular e seus chamados.
- **Contexto** vive no nível da *chamada* — uma dependência dinâmica
  resolvida por chamada por meio de escopos `provide`.

Cada um é significativo em um escopo diferente. Um único eixo em
qualquer um desses escopos perde informação nos outros.

### 3.2 Públicos diferentes {#3-2-different-audiences}

- Capacidade fala com o **arquiteto/auditor**: "o que este cog pode
  fazer?"
- Propriedade fala com o **chamador**: "o que devo esperar ao invocar
  isto?"
- Contexto fala com o **tempo de execução/operador**: "quais provedores
  devo conectar?"

Um mecanismo unificado forçaria cada público a peneirar informações
endereçadas aos outros.

### 3.3 Perfis de custo diferentes {#3-3-different-cost-profiles}

- Verificações de Capacidade e Propriedade ocorrem puramente em tempo de
  compilação; custo zero.
- Resolução de Contexto ocorre em tempo de execução — a consulta de
  provedor custa ~5–30 ns por chamada.

Promover contexto para o nível arquitetural (capacidade) perde seu
despacho dinâmico; rebaixar capacidade para o tempo de execução perde a
aplicação em tempo de compilação. A assimetria de custo força a divisão.

### 3.4 Recuperações de falha diferentes {#3-4-different-failure-recoveries}

- Uma falha de capacidade é um defeito *arquitetural* — as chamadas
  reais do cog excedem seu pino `requires` declarado.
- Uma incompatibilidade de propriedade é um erro de *contrato de
  função* — uma `pure fn` viola seu limite de pureza.
- Uma falha de resolução de contexto é um erro de *conexão* (wiring) —
  o escopo envolvente não fez `provide` da dependência exigida.

Cada categoria de erro exige uma disciplina de remediação diferente.

## 4. Como cooperam — a cadeia de implicação {#4-how-they-cooperate-the-implication-chain}

Os três eixos são independentes na falha, mas relacionados na
suficiência:

```text
contexto    →  capacidade   :  using [Database] motiva fixar Read(Database) em requires
propriedade →  capacidade   :  {IO} / Reads(Network) / Writes(FileSystem) do corpo reflete E/S do cog
capacidade  ↛  propriedade  :  declarar uma capacidade NÃO implica que todo corpo de função a use
propriedade ↛  contexto     :  {IO} do corpo NÃO implica DI orientada a contexto
```

Como o compilador verifica a fronteira hoje:

- A inferência de capacidades baseada em linhas (`phase_ats_v` e
  `verum arch query`) extrai átomos de capacidade de chamadas primitivas
  reconhecidas em corpos de função, propaga-os transitivamente através
  de chamadas resolvidas e limites `@max_shape` de protocolos, e os
  julga contra um pino autoral `@arch_module(requires: [...])`.
- `exposes` declara independentemente a superfície oferecida a cogs
  pares durante a composição (`B.requires ⊆ A.exposes`); ela não amplia
  o que o corpo tem permissão de exercer.
- A superdeclaração é exposta separadamente como `dead_rights` quando a
  superfície inferida está fechada; a subdeclaração contra um pino
  `requires` explícito é o erro de escalonamento `AP-001`.

## 5. A divisão entre tempo de compilação e tempo de execução {#5-the-compile-time-runtime-split}

O trabalho em tempo de compilação acontece em fases sequenciais:

```text
   ┌──────────────────────────────────────────┐
   │  Fase 1: verificação de tipos de valor   │
   │  (Hindley-Milner + refinamentos)         │
   │                                          │
   │  → verifica propriedades computacionais  │
   │  → verifica assinaturas de contexto(E6xx)│
   └────────────┬─────────────────────────────┘
                │
                ▼
   ┌──────────────────────────────────────────┐
   │  Fase 2: verificação arquitetural ATS-V  │
   │  (phase_ats_v: Shape + inferência linha) │
   │                                          │
   │  → verifica disciplina de capacidades    │
   │  → verifica pinos de fronteira e ciclo   │
   │  → verifica entradas de honestidade prova│
   └────────────┬─────────────────────────────┘
                │
                ▼
   ┌──────────────────────────────────────────┐
   │  Fase 3: catálogo de antipadrões         │
   │  (46 verificações com código RFC)        │
   │                                          │
   │  → AP-001 .. AP-046                      │
   └──────────────────────────────────────────┘
```

A verificação de tipos de valor e a verificação arquitetural ATS-V são
camadas independentes; o catálogo de 46 padrões consome o `Shape`
analisado, a superfície de capacidades inferida, o registro entre cogs e
as entradas de honestidade de prova.

Em tempo de execução, *apenas* a DI do sistema de contextos persiste.
Capacidades e propriedades computacionais são apagadas; elas existem
somente em tempo de compilação.

## 6. Superfícies de diagnóstico concretas {#6-concrete-diagnostic-surfaces}

Cada eixo possui sua própria família de diagnósticos com códigos de erro
estáveis:

### 6.1 Diagnósticos de capacidade — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Diagnósticos de propriedades computacionais — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Diagnósticos de contexto — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Consulte o [Glossário](/pt-br/docs/reference/glossary) e a
[Visão geral dos antipadrões](./anti-patterns/overview.md) para a
terminologia canônica e o registro `ATS-V-AP-NNN`.

## 7. Exemplo prático — o mesmo código, três perspectivas {#7-worked-example-the-same-code-three-perspectives}

Uma única função vista a partir de cada eixo:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

A mesma função sob cada ângulo:

| Ângulo | O que nos diz |
|--------|---------------|
| **Arquiteto** (eixo de capacidade) | O pino `requires` deste cog permite gRPC de saída, leitura do banco de dados `users`, registro de log e leitura da configuração `fraud`; sua superfície `exposes` oferece leitura do banco de dados a pares. |
| **Chamador** (eixo de propriedade) | Esta função carrega `{Async, Fallible, IO}` — ela suspende, pode retornar `Err` e realiza E/S. |
| **Operador** (eixo de contexto) | Em tempo de execução, o local de chamada deve fazer `provide` de um provedor `FraudClient`, um `Logger` e um `Config`. |

Três públicos, três especificações independentes, todas carregadas pelo
mesmo código. Nenhuma das três é derivável das outras sem perda de
informação.

## 8. A ortogonalidade aplicada — escolhendo o eixo certo {#8-the-orthogonality-applied-choosing-the-right-axis}

Um guia para revisores de código:

- *"Este cog nunca deve escrever em disco."* → Restrição de
  **Capacidade**. Expresse via `@arch_module(requires: [...])` e conte
  com `AP-001` (e `verum arch query`) para impor.
- *"Esta função não deve realizar E/S nem mutar o estado do chamador."* →
  Restrição de **Propriedade**. Marque a função como `pure fn` para que
  o compilador rejeite `IO`, `Async`, `Mutates`, `ReadsExternal`,
  `WritesExternal`, `FFI` e `Spawns`.
- *"Esta chamada precisa de um logger agora."* → Restrição de
  **Contexto**. Expresse via `using [Logger]` na função.

Escolha o eixo que corresponde ao nível de granularidade. Uma restrição
de capacidade aplica-se a *todo* o código no cog; uma restrição de
propriedade aplica-se a *uma* função; uma restrição de contexto
aplica-se a *uma* chamada.

## 9. Confusões comuns esclarecidas {#9-common-confusions-resolved}

### "`using [Logger]` já não é uma capacidade?" {#isn-t-using-logger-already-a-capability}

Não. `using [Logger]` é uma *ligação de DI em tempo de execução* — um
provedor `Logger` deve ser fornecido via `provide` no local de chamada.
A capacidade arquitetural correspondente é
`Capability.Read(ResourceTag.Logger)` (ou a grafia
`Capability.Custom("logger")` em `@arch_module(...)`, representada como
`Capability.CustomCapability("logger")` em
`core.architecture.types.Capability`), que é uma permissão arquitetural em
tempo de compilação em `@arch_module(...)`. Os dois vivem em camadas
diferentes e respondem a perguntas diferentes.

### "Efeitos algébricos não são exatamente isto?" {#aren-t-algebraic-effects-exactly-this}

Verum *não* possui efeitos algébricos. O sistema de propriedades
computacionais rastreia `PropertySet` (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`, `Divergent`, `Allocates`, `Deallocates`,
`ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`, além de `Reads` /
`Writes` / `SpawnsKind` com rótulo de recurso) em tempo de compilação
com zero maquinário de manipuladores. O sistema de contextos é injeção
de dependência com verificação estática de requisitos, não manipuladores
de efeitos algébricos. Chamar propriedades computacionais de "efeitos
algébricos" distorce ambos os mecanismos.

### "Por que não colocar capacidades em funções em vez de cogs?" {#why-not-put-capabilities-on-functions-instead-of-cogs}

Linhas de capacidade por função existem como a visão *inferida*
(`verum arch query` emite `functions[].atoms` e variáveis de linha
`open_over` por função, e costuras de protocolo limitam implementações
via `@max_shape(...)`). O pino de capacidade *declarado* primário vive
no nível do cog porque a revisão arquitetural tem granularidade de cog —
auditores inspecionam módulos e costuras de composição em vez de manter
anotações duplicadas em cada auxiliar privado.

## 10. Referências cruzadas {#10-cross-references}

- [Primitiva Capability](./primitives/capability.md) — o tipo de
  permissão arquitetural.
- [Funções — pureza e propriedades computacionais](../language/functions.md#purity-and-computational-properties) —
  verificação em nível de função de `pure fn` e `PropertySet`.
- [Sistema de contextos](../language/context-system.md) — o mecanismo de
  DI em tempo de execução (`context`, `provide`, `using`).
- [Arquitetura orientada à inferência ATS-V-2](./ats-v2-direction.md) —
  inferência de capacidades baseada em linhas e `verum arch query`.
- [Antipadrão AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Antipadrão AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — escalonamento de capacidades em múltiplos saltos através de cadeias
  de composição.
- [Verificação → portões de solidez](../verification/soundness-gates.md)
  — portões de verificação em nível de auditoria entre lançamentos.
