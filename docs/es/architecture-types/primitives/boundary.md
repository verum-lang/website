---
sidebar_position: 3
title: "Boundary — tráfico tipado entre cogs"
description: "La primitiva Boundary: cada mensaje que cruza el borde de un cog pasa por una disciplina tipada de clases de mensajes, invariantes, codificación de transmisión y capa física."
slug: "/es/docs/architecture-types/primitives/boundary"
locale: "es"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "997d1f596cb042a5"
---

# Boundary — tráfico tipado entre cogs {#boundary-typed-cross-cog-traffic}

Una **frontera** (*boundary*) en ATS-V es el borde de un cog: el punto en el que
los datos cruzan desde el interior del cog hacia el exterior (o viceversa). El
registro `Boundary` describe *qué* cruza el borde y *bajo
qué disciplina*. Donde la [primitiva Capability](./capability.md)
responde «¿qué puede *hacer* este cog?», la primitiva Boundary responde
«¿qué cruza los *bordes* del cog, y cómo?».

Las fronteras están tipadas, se comprueban en tiempo de compilación y son portantes
en el antipatrón [`AP-002 BoundaryViolation`](../anti-patterns/classical.md#ap-002).
Toda función pública que acepta argumentos desde
fuera del cog o devuelve valores al exterior pasa por
la comprobación de Boundary.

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

Seis campos, cada uno portando una faceta diferente de la disciplina
entre bordes.

## 2. `MessageType` — qué clases de mensajes cruzan {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(name: Text, schema: Text)
    | CapabilityTransfer(cap: Text)
    | ControlFrame(name: Text)
    | RawMessage;
```

Cuatro clases:

- **TypedMessage(name, schema)** — un valor con un esquema
  estable (p. ej., `("UserCreated", "user_v3.proto")`). El caso más
  común para mensajes de aplicación.
- **CapabilityTransfer(cap)** — una capacidad que se transfiere a través de
  la frontera. Las capacidades que cruzan una frontera se rastrean
  por separado de los datos; una crónica de auditoría de transferencias
  de capacidades es enumerable mediante `verum audit --arch-discharges`.
- **ControlFrame(name)** — tramas a nivel de protocolo (negociación,
  confirmación, latido) que no llevan carga útil pero
  participan en el protocolo.
- **RawMessage** — bytes opacos; se usa para protocolos externos
  cuyo esquema es desconocido para el verificador.

Una Boundary que lista `RawMessage` en su `messages_in` está
diciendo «acepto bytes opacos» y renuncia a una comprobación más estricta de
esos mensajes.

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

- **AllOrNothing** — atómico: o todo el mensaje cruza
  el borde o nada lo hace. El compilador rechaza lecturas
  parciales de mensajes entrantes y escrituras parciales de mensajes
  salientes.
- **DeterministicSerialisation** — el mismo valor se serializa en
  los mismos bytes cada vez. El compilador rechaza codificaciones
  no canónicas (p. ej., orden de iteración de HashMap en una carga útil
  serializada).
- **AuthenticatedFirst** — el primer byte que se procese debe
  participar en la autenticación. Un cuerpo de función que lee
  bytes de carga útil antes de completar la negociación de autenticación
  dispara `AP-002 BoundaryViolation`.
- **BackpressureHonoured** — la función respeta las señales de
  control de flujo; un cuerpo que escribe hacia el exterior sin comprobar el
  indicador de contrapresión del receptor dispara `AP-002`.
- **CustomInvariant(name)** — invariante específico del proyecto; la
  descarga del invariante es responsabilidad del proyecto.

## 4. `WireEncoding` — cómo se disponen los bytes {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Cinco codificaciones:

- **VerumNative** — la codificación binaria canónica de Verum. La
  predeterminada para tráfico interno de Verum.
- **ProtoBuf(schema)** — Google Protocol Buffers con el esquema
  nombrado. El verificador lee el esquema y confirma que los tipos
  de mensaje del cog son consistentes con el esquema.
- **JsonEncoding(schema)** — JSON con un JSON-Schema o
  declaración TypeScript. Misma verificación de esquema que ProtoBuf.
- **MsgPack** — codificación canónica MessagePack.
- **RawBytes** — bytes opacos; el verificador no comprueba
  consistencia de esquema.

La codificación de transmisión afecta qué `BoundaryInvariant` son
admisibles. La codificación `VerumNative` satisface
`DeterministicSerialisation` por construcción; `JsonEncoding`
no lo hace (el orden de las claves de objeto depende de la implementación) sin
un paso explícito de canonización.

## 5. `BoundaryPhysicalLayer` — dónde reside la frontera {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Cuatro capas físicas:

- **Intracrate** — la frontera está dentro de una sola unidad de compilación
  Verum. Cruzar la frontera es una llamada a función.
- **Intracess** — la frontera está dentro de un solo proceso del SO,
  potencialmente entre hilos. Cruzar la frontera puede
  implicar una operación de canal.
- **Ipc** — la frontera abarca dos procesos del SO en el mismo anfitrión.
  Cruzar implica sockets de dominio Unix, memoria compartida o
  similar.
- **NetworkLayer** — la frontera abarca anfitriones. Cruzar
  implica una llamada TCP / UDP / socket Unix / TLS / QUIC / HTTP / gRPC.

La capa física restringe qué `WireEncoding` y
`BoundaryInvariant` tienen sentido. Las fronteras `Intracrate`
típicamente usan `VerumNative` y `AllOrNothing`; las fronteras `NetworkLayer`
típicamente usan un formato de serialización y contrapresión
explícita.

## 6. El campo `Shape.preserves` {#6-the-shape-preserves-field}

La anotación `@arch_module(...)` de un cog no declara un registro
`Boundary` completo de forma explícita. En su lugar, declara los
*invariantes* que la superficie pública del cog preserva:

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

El compilador sintetiza el `Boundary` completo a partir de las firmas
de funciones públicas del cog (tipos de mensaje), la configuración global de
codificación de transmisión del proyecto y la capa física del cog. El
campo `preserves` es la *afirmación verificable* — los invariantes que
se afirma que las funciones públicas respetan.

## 7. La comprobación de frontera en acción {#7-the-boundary-check-in-action}

Un ejemplo desarrollado con diagnósticos. El cog declara
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // <-- lee el cuerpo
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // <-- verificación de autenticación DESPUÉS de la lectura
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

El compilador recorre el cuerpo en orden:

1. `log.info(f"received: {req.body}")` — lee `req.body`. El
   compilador registra esto como la primera observación del contenido
   del mensaje entrante.
2. `validate_auth(auth)` — sería el autenticador. Pero el
   compilador ya registró una lectura de contenido en el paso 1.

Diagnóstico:

```text
error[ATS-V-AP-002]: boundary violation
  --> src/handler.vr:8:5
   |
 8 |     log.info(f"received: {req.body}");
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ first byte of inbound
   |                                     message is consumed
   |                                     BEFORE validate_auth.
   |
note: cog declares preserves [AuthenticatedFirst, ...]
help: move authentication BEFORE any access to req.body.
```

Código corregido:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // // ahora después de la autenticación
    process(req)
}
```

La comprobación de frontera recorre los cuerpos de las funciones en orden de código fuente; el
diagnóstico localiza la *primera* operación que viola el
invariante, que suele ser la más fácil de corregir.

## 8. Transferencia de capacidades a través de la frontera {#8-capability-transfer-across-the-boundary}

Se permite que una capacidad cruce una frontera explícitamente mediante la
ranura `capability_handoff`. La ranura convierte la transferencia en un
evento tipado:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    // implícito: capability_handoff lista cada Capability
    // que aparece en firmas de funciones públicas como MessageType.CapabilityTransfer
)
module my_app.session_factory;

public fn create_session(...) -> SessionToken {
    SessionToken { capability: Capability.Read(ResourceTag.Database("user_data")) }
}
```

El compilador lee el tipo de retorno de la función, encuentra un
valor `Capability` y añade el correspondiente
`CapabilityTransfer` al `messages_out` efectivo del cog.
La crónica de auditoría registra cada entrega de capacidad.

[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
se dispara cuando una capacidad se *borra* al transitar por una
frontera no marcada — el `messages_out` del cog no lista
el `CapabilityTransfer` correspondiente, pero el cuerpo devuelve
un valor Capability. El compilador detecta la omisión.

## 9. Fronteras multiformato — el atributo puente {#9-cross-format-boundaries-the-bridge-attribute}

Cuando dos cogs usan diferentes `WireEncoding`, componerlos
requiere un puente explícito:

```verum
@arch_module(wire_encoding: WireEncoding.VerumNative)
module my_app.internal;

@arch_module(wire_encoding: WireEncoding.ProtoBuf("api_v1.proto"))
module my_app.external;

@bridge_encoding(from: WireEncoding.VerumNative,
                 to:   WireEncoding.ProtoBuf("api_v1.proto"))
public fn translate(internal: InternalMsg) -> ExternalMsg;
```

La función puente es en sí misma un artefacto arquitectónico y se
audita como una cita en el inventario `--framework-axioms`.

## 10. La representación `[I]` de la frontera {#10-the-boundary-s-i-rendering}

Como cualquier otra primitiva, Boundary aparece en la crónica de
auditoría. La Boundary de un cog se representa como:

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

Este es el tipo arquitectónico del borde del cog, hecho
legible por máquina.

## 11. Referencias cruzadas {#11-cross-references}

- [Primitiva Capability](./capability.md) — qué fluye *a través* de
  la ranura `capability_handoff` de la frontera.
- [Primitiva Composition](./composition.md) — cómo se componen las fronteras
  entre cogs.
- [Shape](./shape.md) — el portador agregado.
- [Antipatrón AP-002 BoundaryViolation](../anti-patterns/classical.md#ap-002).
- [Antipatrón AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Tres ejes ortogonales](../orthogonality.md) — frontera frente a
  propiedad frente a contexto.