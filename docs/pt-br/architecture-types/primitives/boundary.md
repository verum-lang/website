---
sidebar_position: 3
title: "Boundary — tráfego tipado entre cogs"
description: "A primitiva Boundary: toda mensagem que cruza a borda de um cog passa por uma disciplina tipada de tipos de mensagem, invariantes, codificação de fio e camada física."
slug: "/pt-br/docs/architecture-types/primitives/boundary"
locale: "pt-br"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — tráfego tipado entre cogs {#boundary-typed-cross-cog-traffic}

Uma **fronteira** (*boundary*) no ATS-V é a borda de um cog: o ponto em
que dados cruzam de dentro do cog para fora (ou vice-versa). O registro
`Boundary` descreve *o que* cruza a borda e *sob qual disciplina*. Onde
a [primitiva Capability](./capability.md) responde "o que este cog pode
*fazer*?", a primitiva Boundary responde "o que cruza as *bordas* do
cog, e como?"

Fronteiras são tipadas e verificadas por meio da faixa de antipadrões
de ontologia: [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(invariante `preserves` declarado não honrado),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(tipo de mensagem entre módulos não declarado) e
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(fronteira de rede sem `AuthenticatedFirst`).

## 1. O registro Boundary {#1-the-boundary-record}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};
```

Seis campos em `core.architecture.types.Boundary` (espelhando
`verum_kernel::arch::Boundary`), cada um carregando uma faceta
diferente da disciplina através da borda.

## 2. `MessageType` — que tipos de mensagem cruzam {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Quatro variantes (espelhadas no lado do núcleo como `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }` e `Raw`):

- **`TypedMessage(name, schema_hash)`** — um valor estruturado com nome
  e identificador de esquema estáveis (por exemplo, `("UserCreated",
  "user_v3.proto")`). O caso padrão para mensagens de aplicação.
- **`CapabilityTransfer(capability_tag)`** — uma capacidade repassada
  através da fronteira. Capacidades que cruzam uma fronteira são
  rastreadas separadamente de dados e expostas em auditorias
  arquiteturais.
- **`ControlFrame(kind)`** — quadros em nível de protocolo (`ack`,
  `ping`, handshake, heartbeat) que transportam sinais de controle no
  protocolo.
- **`RawMessage`** — bytes opacos; usado para protocolos estrangeiros
  cujo esquema é desconhecido pelo verificador.

Uma `Boundary` que lista `RawMessage` em seu `messages_in` aceita bytes
opacos e abre mão de uma verificação de esquema mais estrita nessas
mensagens. Enviar ou receber um tipo de mensagem não declarado através
de uma fronteira dispara
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — o que deve valer através da borda {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Cinco invariantes canônicos:

- **`AllOrNothing`** — atômico: ou a mensagem inteira cruza a borda, ou
  nada dela cruza. Leituras parciais de mensagens de entrada ou escritas
  parciais de mensagens de saída violam o invariante.
- **`DeterministicSerialisation`** — o mesmo valor serializa para os
  mesmos bytes todas as vezes. Codificações não canônicas (por exemplo,
  ordem de iteração não ordenada de `Map` em uma carga serializada)
  violam este invariante.
- **`AuthenticatedFirst`** — a autenticação é concluída antes que
  qualquer byte de carga útil seja processado. No verificador de
  antipadrões do núcleo (`verum_kernel::arch_anti_pattern`), uma
  fronteira de rede que omite `AuthenticatedFirst` dispara
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  e uma entrada de invariante com falha dispara
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Atualmente, essas três verificações de fronteira — `AP-012`,
  `AP-013`, `AP-014` — são exercitadas via `arch_probe` e testes
  unitários do núcleo; `phase_ats_v` e `verum audit --arch-corpus`
  ainda não populam suas entradas de `DiagnosticContext` a partir de
  percursos de corpo de função.)
- **`BackpressureHonoured`** — escritas de saída respeitam sinais de
  controle de fluxo sem filas ilimitadas; violá-lo dispara
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — invariante nomeado específico do projeto,
  resolvido no momento da auditoria.

## 4. `WireEncoding` — como os bytes são dispostos {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Cinco codificações (espelhadas no lado do núcleo como `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack` e
`RawBytes`):

- **`VerumNative`** — a codificação binária canônica de Verum; o padrão
  para tráfego intra-Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers referenciando um
  caminho de esquema `.proto`.
- **`JsonEncoding(schema_url)`** — JSON referenciando uma URL ou
  especificação de JSON Schema.
- **`MsgPack`** — codificação MessagePack.
- **`RawBytes`** — bytes opacos; sinalizados a menos que explicitamente
  justificados.

A codificação de fio interage com `BoundaryInvariant`: `VerumNative`
suporta serialização determinística diretamente, enquanto `JsonEncoding`
exige uma etapa explícita de canonização (como chaves ordenadas) para
honrar `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — onde a fronteira vive {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Quatro camadas físicas (o lado do núcleo nomeia a quarta variante como
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — dentro de uma única unidade de compilação Verum.
  Cruzar a fronteira é uma chamada direta.
- **`Intracess`** — dentro de um único processo do SO, entre cogs ou
  threads (por exemplo, via canais).
- **`Ipc`** — entre dois processos do SO no mesmo hospedeiro (soquetes
  de domínio Unix, memória compartilhada ou pipes).
- **`NetworkLayer`** — entre hospedeiros sobre um protocolo de rede
  (TCP, UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Fronteiras
  de rede exigem `BoundaryInvariant.AuthenticatedFirst` (`AP-014`).

A camada física restringe quais `WireEncoding` e `BoundaryInvariant`
são apropriados. Fronteiras `Intracrate` normalmente usam `VerumNative`
e `AllOrNothing`; fronteiras `NetworkLayer` exigem serialização
explícita, autenticação e disciplina de contrapressão (*backpressure*).

## 6. O campo `Shape.preserves` {#6-the-shape-preserves-field}

Em `@arch_module(...)`, um cog declara os invariantes de fronteira que
sua superfície pública preserva por meio do campo `preserves`:

```verum
@arch_module(
    preserves: [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
)
module my_app.api.handler;
```

O campo `preserves` é a afirmação de invariante verificável carregada em
`ModuleShape` (no núcleo `Shape.preserves`). Registros `Boundary`
completos (incluindo `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding` e `physical_layer`) vivem em
`core.architecture.types.Boundary` e alimentam as verificações de
fronteira de `DiagnosticContext` do núcleo
(`boundary_invariant_status`, `dangling_message_types` e
`network_boundaries_without_auth`).

## 7. A verificação de fronteira em ação {#7-the-boundary-check-in-action}

Um exemplo prático do contrato de `AP-012 InvariantViolation` imposto
por `verum_kernel::arch_anti_pattern` (observe que `phase_ats_v` e
`verum audit --arch-corpus` ainda não populam
`boundary_invariant_status` a partir de percursos de corpo — atualmente
esse predicado é exercitado via `arch_probe` e testes unitários do
núcleo). O cog declara `AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // lê o corpo antes da autenticação
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // verificação de autenticação APÓS a leitura
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Inspecionar o manipulador mostra acesso à carga útil antes da autenticação:

1. `log.info(f"received: {req.body}")` observa `req.body` antes que a
   autenticação seja concluída.
2. `validate_auth(auth)` executa apenas depois.

Formato do diagnóstico (`AP-012 InvariantViolation`, usando `help:` para
a remediação sugerida):

```text
error: [ATS-V ATS-V-AP-012] InvariantViolation (in `my_app.api.handler`): 1 boundary invariant(s) declared but not preserved: api.handler::AuthenticatedFirst
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ inbound payload read before validate_auth
   |
note: A `@arch_module(preserves: [...])` declaration is a load-bearing claim.
help: Either remove the invariant from `preserves` or move authentication before any access to req.body.
```

Código corrigido:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // agora após a autenticação
    process(req)
}
```

## 8. Transferência de capacidade através da fronteira {#8-capability-transfer-across-the-boundary}

Uma capacidade que cruza uma fronteira como um valor é registrada no
espaço `Boundary.capability_handoff` e pareada com
`MessageType.CapabilityTransfer(tag)`:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    exposes:   [Capability.Read(ResourceTag.Database("user_data"))],
)
module my_app.session_factory;

public fn create_session(user_id: UserId) -> SessionToken {
    SessionToken {
        owner:      user_id,
        capability: Capability.Read(ResourceTag.Database("user_data")),
    }
}
```

Três antipadrões distintos protegem os repasses de fronteira e
composição:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  dispara quando uma mensagem que cruza a fronteira está ausente de
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  dispara quando um par composto exige uma capacidade ausente do
  `exposes` do provedor.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  dispara quando uma cadeia de composição em múltiplos saltos
  (`chain_length >= 2`) escala privilégios além do escopo declarado
  pelo chamador.

## 9. Fronteiras entre formatos {#9-cross-format-boundaries}

Quando dois cogs se comunicam através de valores diferentes de
`WireEncoding` (por exemplo, `WireEncoding.VerumNative` dentro de um
serviço e `WireEncoding.ProtoBuf("api_v1.proto")` em uma borda externa),
cada lado modela sua borda com um registro `Boundary` tipado e coloca a
conversão em um módulo explícito de tradução de fronteira:

```verum
mount core.architecture.types.{
    Boundary,
    BoundaryInvariant,
    BoundaryPhysicalLayer,
    MessageType,
    WireEncoding,
};

public fn external_api_boundary() -> Boundary {
    Boundary {
        messages_in:        [MessageType.TypedMessage("Request", "api_v1.proto")],
        messages_out:       [MessageType.TypedMessage("Response", "api_v1.proto")],
        capability_handoff: [],
        invariants:         [
            BoundaryInvariant.AllOrNothing,
            BoundaryInvariant.AuthenticatedFirst,
        ],
        wire_encoding:      WireEncoding.ProtoBuf("api_v1.proto"),
        physical_layer:     BoundaryPhysicalLayer.NetworkLayer,
    }
}
```

Manter a codificação de fio explícita em `Boundary` torna a fixação de
versão de esquema e as obrigações `AuthenticatedFirst` auditáveis sem
introduzir sintaxe de caso especial.

## 10. Renderização de fronteira legível por máquina {#10-machine-readable-boundary-rendering}

Como qualquer outra primitiva, `Boundary` serializa de forma limpa para
relatórios de auditoria e crônicas:

```json
{
  "cog": "my_app.api.handler",
  "boundary": {
    "messages_in":  ["TypedMessage(\"Request\", \"http_v1.proto\")"],
    "messages_out": ["TypedMessage(\"Response\", \"http_v1.proto\")"],
    "capability_handoff": [],
    "invariants": ["AllOrNothing", "AuthenticatedFirst"],
    "wire_encoding": "ProtoBuf(\"http_v1.proto\")",
    "physical_layer": "NetworkLayer"
  }
}
```

Esse é o tipo arquitetural da borda do cog, tornado legível por máquina.

## 11. Referências cruzadas {#11-cross-references}

- [Primitiva Capability](./capability.md) — o que flui *através* do
  espaço `capability_handoff` da fronteira.
- [Primitiva Composition](./composition.md) — como fronteiras se compõem
  entre cogs.
- [Shape](./shape.md) — o portador agregado (`preserves`).
- [Antipadrão AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Antipadrão AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Antipadrão AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Antipadrão AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Antipadrão AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Três eixos ortogonais](../orthogonality.md) — capacidade vs
  propriedade vs contexto.
