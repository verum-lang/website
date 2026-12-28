---
sidebar_position: 2
title: "Capability — possibilidade de primeira classe"
description: "A primitiva Capability: toda permissão arquitetural é um valor, conservado na composição e ortogonal ao sistema de contextos."
slug: "/pt-br/docs/architecture-types/primitives/capability"
locale: "pt-br"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — possibilidade de primeira classe {#capability-first-class-possibility}

Uma **capacidade** (*capability*) é uma permissão arquitetural de primeira
classe: um valor do tipo `Capability`, declarado explicitamente, conservado
na composição de cogs e verificado em tempo de compilação. As capacidades
respondem à pergunta *"o que este cog pode fazer?"* — e não *"quais
provedores devem ser conectados em tempo de execução"* (esse é o papel do
[sistema de contextos](../../language/context-system.md)), nem *"quais
propriedades computacionais o corpo carrega"* (esse é o papel das
[propriedades computacionais](../../language/functions.md#purity-and-computational-properties)).

A ortogonalidade desses três eixos está documentada em
[Três eixos ortogonais](../orthogonality.md). Esta página concentra-se
na própria primitiva `Capability`.

## 1. O tipo capability {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Nove variantes cobrem toda a superfície de permissões arquiteturais.
Cada variante carrega carga útil suficiente para que auditores possam
distinguir duas capacidades do mesmo tipo — `Read(File("./config"))` é
distinto de `Read(File("./users"))`.

Os tipos de variante auxiliares descrevem os *alvos* de cada
capacidade:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (nome_biblioteca, símbolo)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // duração do prazo limite em milissegundos

public type ExpirationPolicy is
    | AtUnixTime(Int)        // segundos na época Unix
    | AfterDuration(Int)     // duração em milissegundos
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

As 12 variantes de `NetProtocol` cobrem o conjunto canônico de protocolos
de rede que o ATS-V rastreia na camada arquitetural. A família HTTP
distingue `Http` (HTTP/1.x) de `Http2` e `Http3` porque as verificações
de auditoria em relação à configuração implantada diferem — `Http2`
expõe a superfície da vulnerabilidade Rapid-Reset CVE-2023-44487, `Http3`
introduz considerações de transporte QUIC e `Http` (1.x) possui seu
próprio perfil operacional. As variantes `WebSocket`, `Mqtt` e `Amqp`
cobrem protocolos bidirecionais no estilo de fila de mensagens em que a
semântica de direção é tipicamente `Bidirectional`.

## 2. Os dois campos — `exposes` vs `requires` {#2-the-two-slots-exposes-vs-requires}

O `Shape` de um cog carrega duas restrições definidas de forma independente:

- **`requires`** limita as capacidades que o componente requer. O compilador
  compara o uso inferido do corpo com essa restrição. Um uso reconhecido
  fora de um requisito explícito constitui um `AP-001 CapabilityEscalation`.
- **`exposes`** descreve capacidades oferecidas a outros componentes para
  composição. Ele não concede permissões adicionais ao corpo, e a inferência
  de uso do corpo por si só não verifica essa superfície oferecida.

Um campo omitido não impõe nenhuma restrição sobre aquela superfície. Uma
lista vazia explícita a restringe a vazia. Metadados como `foundation` ou
`lifecycle` não implicam `requires: []`. Declarações de capacidade não
instalam provedores de contexto em tempo de execução; esse é o papel de
`provide` e `using` no [sistema de contextos](../../language/context-system.md).

## 3. Conservação de capacidades na composição {#3-capability-conservation-across-composition}

A verificação estrutural de composição compara os requisitos de um
consumidor com as capacidades expostas de um provedor. Isso verifica os
valores arquiteturais fornecidos; por si só, não prova que a implementação
entrega essas capacidades, que um provedor de tempo de execução está
instalado ou que a substituição de um componente preserva o comportamento
e a posse de recursos.

A inferência de capacidades do compilador propaga fatos separadamente por
meio de chamadas resolvidas. Tornar um auxiliar privado não remove suas
capacidades requeridas. Chamadas não resolvidas e linhas abertas permanecem
visíveis na consulta, e sua ausência não pode ser inferida a partir de um
grafo incompleto. Uma afirmação sólida de correspondência de implementação
também exige evidências para o código selecionado, a configuração e o
contrato de fronteira.

## 4. Construtores ergonômicos {#4-ergonomic-constructors}

Em código Verum que constrói valores de `Capability`, `Boundary` ou
`ModuleShape` programaticamente (por exemplo, auxiliares de auditoria no
lado Verum, fixtures de teste ou construtores de shapes), escrever
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` repetidamente
é verboso. A biblioteca padrão fornece treze **construtores ergonômicos de
capacidade** e dois **construtores de `ExpirationPolicy`** em
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
que retornam diretamente as variantes canônicas de `Capability`.

:::note{title="Sintaxe de atributo vs construtores de biblioteca"}
Nos atributos `@arch_module(requires: [...], exposes: [...])`, o parser
do núcleo (`verum_kernel::arch_parse::parse_capability`) analisa **formas
canônicas de construtor `Capability.<Variante>(...)`** diretamente a partir
da AST. Use os construtores canônicos dentro de anotações `@arch_module(...)`
e use as funções `capability_*` em código Verum que constrói valores
`Capability` no nível de biblioteca.
:::

### 4.1 Construtores de capacidade de rede {#4-1-network-capability-builders}

| Construtor | Forma canônica equivalente | Uso |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 de entrada (clientes legados) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 de entrada (navegador + CLI moderna) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 de entrada (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | HTTP de saída (qualquer versão, abstrato) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Servidor gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Servidor WebSocket |

### 4.2 Construtores de capacidade de persistência {#4-2-persistence-capability-builders}

| Construtor | Forma canônica equivalente | Uso |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | Conexão SQL (por ex., `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Sistema de arquivos / URI de armazenamento de objetos (por ex., `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Tópico Kafka / NATS / Redis-Streams |

### 4.3 Construtores de capacidade de criação de tarefas {#4-3-spawn-capability-builders}

| Construtor | Forma canônica equivalente | Uso |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Criação de tarefa com concorrência estruturada (o padrão canônico) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Daemon de longa duração com encerramento controlado pelo operador |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Worker com prazo limite explícito |

### 4.4 Construtores de capacidade com limite temporal {#4-4-time-bound-capability-builders}

| Construtor | Forma canônica equivalente | Uso |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capacidade que expira após uma duração tipada (sessões, concessões de URL assinada) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | A forma subjacente `ExpirationPolicy` para uso direto com `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | A forma subjacente `ExpirationPolicy` para prazos limites absolutos |

### 4.5 Declaração em atributo vs construção em biblioteca {#4-5-attribute-declaration-vs-library-construction}

Uma declaração de módulo usando construtores de variantes **canônicas**
em `@arch_module(...)` (analisada diretamente por `arch_parse`):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Construindo exatamente a mesma lista de capacidades em **código de
biblioteca Verum** usando os construtores ergonômicos de
`core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Ambos produzem exatamente os mesmos valores de variantes canônicas de
`Capability`. A suíte de fixação cruzada ([cross-side-pin](../cross-side-pin.md),
via `pin_capability_variants_aligned`) fixa as nove variantes de
`Capability`, `capability_tag` e `CapabilitySchema` entre
`core/architecture/types.vr` e `verum_kernel`; os treze construtores
auxiliares `capability_*` e os dois `expiration_*` são construtores de
conveniência em Verum puro construídos diretamente sobre essas variantes.

### 4.6 Quando usar variantes canônicas diretamente {#4-6-when-to-use-canonical-variants-directly}

Três situações exigem ou favorecem os construtores canônicos:

1. **Atributos `@arch_module(...)`**: o parser de atributos do núcleo
   faz correspondência direta com as formas canônicas de construtor
   `Capability.<Variante>(...)`.
2. **Correspondência de padrões (*pattern matching*)**: um consumidor de
   auditoria que percorre `exposes` ou `requires` faz correspondência
   contra `Capability.Read(...)`, `Capability.Network(...)`, etc.
3. **Formas incomuns**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` não possui construtor dedicado — os
   construtores canônicos cobrem todo o espaço `NetProtocol × NetDirection`.

## 5. Inferência de capacidades baseada em linhas {#5-row-based-capability-inference}

O compilador infere as capacidades requeridas a partir dos corpos de funções
por meio de análise transitiva baseada em linhas
(`verum_kernel::arch_capability_inference` e `phase_ats_v`):

- Chamadas diretas a caminhos registrados em `canonical_ontology()` (por
  exemplo `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)
  produzem átomos de capacidade `computed`.
- Arestas de chamada propagam resumos transitivamente entre auxiliares
  locais (incluindo SCCs mutuamente recursivos) e módulos previamente
  compilados na sessão.
- Chamadas por meio de parâmetros de protocolo contribuem com o limite
  `@max_shape(...)` do protocolo como um fato `cited`; alvos de chamada
  não resolvidos e linhas de callback abertas são expostos explicitamente
  em vez de adivinhados.

Quando um módulo declara `@arch_module(requires: [...])`, qualquer
capacidade inferida fora dessa restrição dispara
`ATS-V-AP-001 CapabilityEscalation`. Inspecione a superfície inferida,
as restrições declaradas, escalações, direitos mortos e chamadas não
resolvidas diretamente via:

```bash
verum arch query --at src/avatar_store.vr --json
```

Consulte [Arquitetura orientada à inferência ATS-V-2](../ats-v2-direction.md#what-ships-today)
para obter o contrato completo de consulta.

## 6. O campo `consumes` {#6-the-consumes-field}

Adjacente a `exposes` e `requires` em `ModuleShape` está
`consumes: List<Text>`, que declara recursos limitados despendidos pelo
cog (como entropia ou orçamentos de computação):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Enquanto `requires` lista as capacidades permitidas para o corpo do cog,
`consumes` rastreia entradas explícitas de dispêndio. Para impedir a
injeção de strings em formato livre na contabilidade a jusante (fechamento
de `AT-5` `kernel_arch_consumes_format_check`), toda entrada DEVE
corresponder à gramática canônica:

```text
<resource_kind>/<positive_int> <unit>
```

em que `<unit>` é uma dentre `{bytes, ops, ms, ns}`. Entradas malformadas
disparam [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
com severidade `Error`.

| Exemplo de entrada | Significado |
|--------------------|-------------|
| `"randomness/16384 bytes"` | 16 384 bytes de aleatoriedade criptográfica |
| `"compute/1000000 ops"` | 1 000 000 operações de computação limitadas |
| `"deadline/50 ms"` | 50 milissegundos de orçamento de prazo limite |
| `"timer/500 ns"` | 500 nanossegundos de orçamento de temporizador |

## 7. Capacidade — propriedade — contexto: a ortogonalidade {#7-capability-property-context-the-orthogonality}

Uma leitura incorreta comum: "capacidade é o mesmo que efeito colateral,
apenas escrito arquiteturalmente". Não é. Os três conceitos são
*ortogonais* e desempenham papéis diferentes.

| Eixo | Onde reside | Quando é verificado | Custo |
|------|-------------|---------------------|-------|
| **Capacidade** | `@arch_module(requires: [...], exposes: [...])` | arquitetural em tempo de compilação | 0 ns |
| **Propriedade** | `fn f(...) -> T {...}` carrega `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | tipo de função em tempo de compilação | 0 ns |
| **Contexto** | cláusula `using [Database, Logger]` em `fn` | assinatura de DI em tempo de compilação, busca em tempo de execução | ~5–30 ns na busca |

Uma função pode, simultaneamente:

- Pertencer a um cog cujo `requires` permite
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Carregar propriedades computacionais `{Async, Fallible, IO}` (seu corpo
  de fato executa E/S assíncrona que pode falhar).
- Exigir contexto `using [Logger, MetricsSink]` (o tempo de execução
  deve fornecer esses provedores).

Cada um dos três eixos cobre um aspecto distinto:

- Uma função cujo corpo exerce E/S de rede fora da restrição `requires`
  declarada em seu cog constitui um `ATS-V-AP-001 CapabilityEscalation`.
- Uma `pure fn` cujo corpo executa E/S constitui um erro de propriedade
  computacional (`E503`, capturado pela verificação de tipos, não pelo
  ATS-V).
- Uma função `using [Logger]` cujo ponto de chamada não faz `provide` de
  um `Logger` constitui um erro de resolução de contexto (`E600`, capturado
  pelo sistema de contextos, não pelo ATS-V).

Para a discussão completa, consulte [Três eixos ortogonais](../orthogonality.md).

## 8. Quantidade subestrutural {#8-substructural-quantity}

A multiplicidade de uma capacidade — se uma vinculação é apagada, usada
exatamente uma vez ou usada livremente — *não* é expressa dentro da
variante `Capability`. Verum implementa uma disciplina de Teoria de Tipos
Quantitativa (QTT) nas vinculações por meio de `@quantity(0 | 1 | omega)`:

| Quantidade | Significado |
|------------|-------------|
| `0` | apagada — vinculação apenas de tempo de compilação / prova, zero usos em tempo de execução |
| `1` | linear — a vinculação deve ser usada exatamente uma vez |
| `omega` | irrestrita — a vinculação pode ser usada livremente (o padrão) |

Uma *vinculação* de capacidade herda a disciplina de quantidade do seu
ponto de vinculação. Uma capacidade linear — aquela que pode ser exercida
exatamente uma vez — é vinculada sob `@quantity(1)` (violações
correspondem a `AP-002 CapabilityLeak` e `AP-016 CapabilityDuplication`
em `verum_kernel::arch_anti_pattern`, que são exercitados via testes/sondas
do núcleo e ainda não estão conectados a `PhaseInputs` ou
`verum audit --arch-corpus`). O *tipo* `Capability` em si permanece
pequeno (nove variantes) e delega a multiplicidade à superfície
subestrutural existente.

## 9. Capacidade e o sistema de contextos — conectando os dois {#9-capability-and-the-context-system-bridging-the-two}

O sistema de contextos (`using [Database, Logger]`) é o mecanismo de DI em
tempo de execução do Verum; a primitiva de capacidade é o mecanismo
arquitetural em tempo de compilação do Verum. Eles cooperam de forma
assimétrica:

```text
context    →  capability  : using [Database, Logger] motiva fixar esses recursos em requires
capability ↛  context     : declarar uma capacidade NÃO instala nem implica um provedor em tempo de execução
```

Um cog cujas funções dependem de `Database` e `Logger` registra
restrições arquiteturais correspondentes em `@arch_module(requires: [...])`
— como `Capability.Read(ResourceTag.Database("main"))` e
`Capability.Read(ResourceTag.Logger)` — enquanto os pontos de chamada
fornecem implementações em tempo de execução com `provide`. Declarações
de capacidade nunca sintetizam provedores em tempo de execução, e blocos
`provide` em tempo de execução nunca ampliam a restrição
`@arch_module(requires: [...])` declarada por um cog.

## 10. Capacidades personalizadas {#10-custom-capabilities}

Bases de código que precisam de marcadores de capacidade além das oito
variantes nativas usam `Capability.CustomCapability(Text)` no lado Verum
(e `Capability.Custom("tag")` dentro de `@arch_module(...)`).

Para fechar o vetor de ataque `AT-1` (`kernel_arch_capability_ontology_check`
em `core.architecture.anti_patterns`), marcadores de capacidade
personalizados **não** são strings arbitrárias não validadas: todo marcador
personalizado usado em uma declaração `@arch_module(...)` deve estar
registrado na ontologia canônica de capacidades
(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`) ou
em um registro estendido do corpus. Os sete marcadores personalizados
registrados na linha de base são:

- `"logger"`, `"metrics"`, `"tracing"` (observabilidade)
- `"config_read"`, `"config_admin"` (configuração; `config_admin`
  define `transfers_privilege: true`)
- `"supervisor_spawn"` (supervisão de concorrência estruturada)
- `"kernel_intrinsic"` (invocação de descarga do núcleo;
  `transfers_privilege: true`)

Marcadores personalizados não registrados são rejeitados na fase ATS-V em
vez de passarem silenciosamente como privilégios não verificados.

## 11. Exemplo prático — fluxo de capacidades {#11-worked-example-capability-flow}

Considere uma pilha de três cogs:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (fronteira HTTP)        (lógica de Avatar)        (chamadas S3 na rede)
```

Os shapes arquiteturais:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // NOTA: NÃO expõe Network — encapsula o s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

O que as verificações arquiteturais confirmam:

1. `storage.s3_client` fixa TCP de saída em `requires` e o oferece em
   `exposes`.
2. `app.avatar_store` compõe com `storage.s3_client` (cujo `exposes`
   satisfaz o requisito de TCP de saída) e expõe apenas leitura/escrita em
   banco de dados para chamadores a montante, sem reexpor `Network`.
3. `app.web_handler` compõe com `app.avatar_store` (cujo `exposes`
   satisfaz os requisitos de banco de dados de `web_handler`) e expõe
   HTTP de entrada.

Um auditor lê os três Shapes e enxerga o encapsulamento de capacidades
pretendido ao longo da pilha; `verum arch query` verifica o corpo de cada
cog em relação à sua restrição `requires` declarada.

## 12. Capacidade e fronteiras de segurança {#12-capability-and-security-boundaries}

As capacidades ATS-V são uma disciplina *arquitetural*, não uma sandbox.
Elas informam aos auditores *o que o programa pode fazer*; por si sós, não
impedem que um cog malicioso alcance a camada de syscalls. Para isolamento
em tempo de execução (*sandboxing*), consulte
[security/regions](../../stdlib/security/regions.md) e
[security/labels](../../stdlib/security/labels.md), que implementam o
controle de fluxo de rótulos em tempo de execução sob o mesmo vocabulário
de capacidades.

Capacidades arquiteturais e regiões em tempo de execução cooperam: um cog
que declara `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` e
executa dentro de uma região que remove acesso à rede em tempo de
execução é bem-tipado arquiteturalmente, mas *irá* disparar a verificação
em tempo de execução. As duas camadas são portões de qualidade
independentes.

## 13. Referências cruzadas {#13-cross-references}

- [Três eixos ortogonais](../orthogonality.md) — Capacidade /
  Propriedade / Contexto.
- [Boundary](./boundary.md) — o que cruza a borda do cog.
- [Shape](./shape.md) — o portador agregado.
- [Arquitetura orientada à inferência ATS-V-2](../ats-v2-direction.md) —
  inferência de capacidades baseada em linhas e `verum arch query`.
- [Antipadrão AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Antipadrão AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Sistema de contextos](../../language/context-system.md) — o mecanismo de
  DI em tempo de execução que expõe dependências como provedores.
- [Funções — pureza e propriedades computacionais](../../language/functions.md#purity-and-computational-properties) —
  o sistema de propriedades computacionais em nível de função.
- [Capacidades de segurança](../../stdlib/security/capabilities.md) —
  a imposição de fluxo de rótulos em tempo de execução.
