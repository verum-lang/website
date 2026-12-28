---
sidebar_position: 3
title: "Boundary — tráfico tipado entre cogs"
description: "La primitiva Boundary: cada mensaje que cruza el borde de un cog pasa por una disciplina tipada de clases de mensajes, invariantes, codificación de transmisión y capa física."
slug: "/es/docs/architecture-types/primitives/boundary"
locale: "es"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — tráfico tipado entre cogs {#boundary-typed-cross-cog-traffic}

Una **frontera** (*boundary*) en ATS-V es el borde de un cog: el punto
en el que los datos cruzan desde el interior del cog hacia el exterior
(o viceversa). El registro `Boundary` describe *qué* cruza el borde y
*bajo qué disciplina*. Donde la [primitiva Capability](./capability.md)
responde «¿qué puede *hacer* este cog?», la primitiva Boundary responde
«¿qué cruza los *bordes* del cog, y cómo?».

Las fronteras están tipadas y se comprueban mediante la banda de
antipatrones de ontología:
[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(invariante `preserves` declarado no respetado),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(tipo de mensaje entre módulos no declarado) y
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(frontera de red sin `AuthenticatedFirst`).

## 1. El registro Boundary {#1-the-boundary-record}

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

Seis campos en `core.architecture.types.Boundary` (espejo de
`verum_kernel::arch::Boundary`), cada uno portando una faceta diferente
de la disciplina entre bordes.

## 2. `MessageType` — qué clases de mensajes cruzan {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Cuatro variantes (reflejadas en el lado del núcleo como
`Typed { name, schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }` y `Raw`):

- **`TypedMessage(name, schema_hash)`** — un valor estructurado con un
  nombre estable y un identificador de esquema (p. ej.,
  `("UserCreated", "user_v3.proto")`). El caso estándar para mensajes
  de aplicación.
- **`CapabilityTransfer(capability_tag)`** — una capacidad entregada a
  través de la frontera. Las capacidades que cruzan una frontera se
  rastrean por separado de los datos y se exponen en las auditorías
  arquitectónicas.
- **`ControlFrame(kind)`** — tramas a nivel de protocolo (`ack`,
  `ping`, negociación, latido) que transportan señales de control en el
  protocolo.
- **`RawMessage`** — bytes opacos; se usa para protocolos externos cuyo
  esquema es desconocido para el verificador.

Una `Boundary` que lista `RawMessage` en su `messages_in` acepta bytes
opacos y renuncia a una comprobación de esquema más estricta sobre esos
mensajes. Enviar o recibir un tipo de mensaje no declarado a través de
una frontera dispara
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — qué debe cumplirse al cruzar el borde {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Cinco invariantes canónicos:

- **`AllOrNothing`** — atómico: o todo el mensaje cruza el borde o nada
  de él lo hace. Las lecturas parciales de mensajes entrantes o las
  escrituras parciales de mensajes salientes violan el invariante.
- **`DeterministicSerialisation`** — el mismo valor se serializa en los
  mismos bytes cada vez. Las codificaciones no canónicas (por ejemplo,
  el orden de iteración desordenado de un `Map` en una carga útil
  serializada) violan este invariante.
- **`AuthenticatedFirst`** — la autenticación se completa antes de
  procesar cualquier byte de carga útil. En el comprobador de
  antipatrones del núcleo (`verum_kernel::arch_anti_pattern`), una
  frontera de red que omite `AuthenticatedFirst` dispara
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  y una entrada de invariante que falla dispara
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Actualmente estas tres comprobaciones de frontera — `AP-012`,
  `AP-013`, `AP-014` — se ejercitan mediante `arch_probe` y pruebas
  unitarias del núcleo; `phase_ats_v` y `verum audit --arch-corpus` aún
  no pueblan sus entradas de `DiagnosticContext` a partir de recorridos
  de cuerpos de funciones.)
- **`BackpressureHonoured`** — las escrituras salientes respetan las
  señales de control de flujo sin colas sin límite; violarlo dispara
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — invariante con nombre específico del
  proyecto resuelto en tiempo de auditoría.

## 4. `WireEncoding` — cómo se disponen los bytes {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Cinco codificaciones (reflejadas en el lado del núcleo como
`VerumNative`, `ProtoBuf { schema_path }`, `Json { schema_url }`,
`MsgPack` y `RawBytes`):

- **`VerumNative`** — la codificación binaria canónica de Verum; la
  predeterminada para tráfico interno de Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers que hace referencia a
  una ruta de esquema `.proto`.
- **`JsonEncoding(schema_url)`** — JSON que hace referencia a una URL o
  especificación de JSON Schema.
- **`MsgPack`** — codificación MessagePack.
- **`RawBytes`** — bytes opacos; señalado salvo que se justifique
  explícitamente.

La codificación de transmisión interactúa con `BoundaryInvariant`:
`VerumNative` admite la serialización determinista directamente,
mientras que `JsonEncoding` requiere un paso explícito de canonización
(como claves ordenadas) para respetar `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — dónde reside la frontera {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Cuatro capas físicas (el lado del núcleo denomina a la cuarta variante
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — dentro de una sola unidad de compilación Verum.
  Cruzar la frontera es una llamada directa.
- **`Intracess`** — dentro de un solo proceso del SO, entre cogs o
  hilos (por ejemplo, mediante canales).
- **`Ipc`** — entre dos procesos del SO en el mismo anfitrión (sockets
  de dominio Unix, memoria compartida o tuberías).
- **`NetworkLayer`** — entre anfitriones a través de un protocolo de
  red (TCP, UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Las
  fronteras de red requieren `BoundaryInvariant.AuthenticatedFirst`
  (`AP-014`).

La capa física restringe qué `WireEncoding` y qué `BoundaryInvariant`
son apropiados. Las fronteras `Intracrate` suelen usar `VerumNative` y
`AllOrNothing`; las fronteras `NetworkLayer` requieren disciplina
explícita de serialización, autenticación y contrapresión.

## 6. El campo `Shape.preserves` {#6-the-shape-preserves-field}

En `@arch_module(...)`, un cog declara los invariantes de frontera que
preserva su superficie pública mediante el campo `preserves`:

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

El campo `preserves` es la afirmación de invariantes comprobable que
porta `ModuleShape` (`Shape.preserves` del núcleo). Los registros
`Boundary` completos (incluidos `messages_in`, `messages_out`,
`capability_handoff`, `wire_encoding` y `physical_layer`) viven en
`core.architecture.types.Boundary` y alimentan las comprobaciones de
frontera de `DiagnosticContext` en el núcleo
(`boundary_invariant_status`, `dangling_message_types` y
`network_boundaries_without_auth`).

## 7. La comprobación de frontera en acción {#7-the-boundary-check-in-action}

Un ejemplo desarrollado del contrato `AP-012 InvariantViolation` exigido
por `verum_kernel::arch_anti_pattern` (tenga en cuenta que
`phase_ats_v` y `verum audit --arch-corpus` aún no pueblan
`boundary_invariant_status` a partir de recorridos del cuerpo —
actualmente este predicado se ejercita mediante `arch_probe` y pruebas
unitarias del núcleo). El cog declara `AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // lee el cuerpo antes de autenticar
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // comprobación de autenticación DESPUÉS de la lectura
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Al inspeccionar el manejador se observa acceso a la carga útil antes de
la autenticación:

1. `log.info(f"received: {req.body}")` observa `req.body` antes de que
   se complete la autenticación.
2. `validate_auth(auth)` se ejecuta únicamente después.

Forma del diagnóstico (`AP-012 InvariantViolation`, usando `help:` para
la corrección sugerida):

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

Código corregido:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // ahora después de la autenticación
    process(req)
}
```

## 8. Transferencia de capacidades a través de la frontera {#8-capability-transfer-across-the-boundary}

Una capacidad que cruza una frontera como valor se registra en la
ranura `Boundary.capability_handoff` y se empareja con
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

Tres antipatrones distintos protegen las fronteras y las entregas de
composición:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  se dispara cuando un mensaje que cruza la frontera está ausente de
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  se dispara cuando un par compuesto requiere una capacidad ausente del
  `exposes` del proveedor.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  se dispara cuando una cadena de composición multisalto
  (`chain_length >= 2`) escala privilegios más allá del ámbito
  declarado del llamador.

## 9. Fronteras multiformato {#9-cross-format-boundaries}

Cuando dos cogs se comunican a través de distintos valores de
`WireEncoding` (por ejemplo, `WireEncoding.VerumNative` dentro de un
servicio y `WireEncoding.ProtoBuf("api_v1.proto")` en un borde
externo), cada lado modela su borde con un registro `Boundary` tipado y
coloca la conversión en un módulo explícito de traducción de frontera:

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

Mantener explícita la codificación de transmisión en `Boundary` hace
auditables el anclaje de versiones de esquema y las obligaciones
`AuthenticatedFirst` sin introducir sintaxis especial.

## 10. Representación legible por máquina de la frontera {#10-machine-readable-boundary-rendering}

Como cualquier otra primitiva, `Boundary` se serializa limpiamente para
los informes y crónicas de auditoría:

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

Este es el tipo arquitectónico del borde del cog, hecho legible por
máquina.

## 11. Referencias cruzadas {#11-cross-references}

- [Primitiva Capability](./capability.md) — qué fluye *a través* de la
  ranura `capability_handoff` de la frontera.
- [Primitiva Composition](./composition.md) — cómo se componen las
  fronteras entre cogs.
- [Shape](./shape.md) — el portador agregado (`preserves`).
- [Antipatrón AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Antipatrón AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Antipatrón AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Antipatrón AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Antipatrón AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Tres ejes ortogonales](../orthogonality.md) — capacidad frente a
  propiedad frente a contexto.
