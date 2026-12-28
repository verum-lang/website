---
sidebar_position: 3
title: "Boundary — typisierter Cog-übergreifender Datenverkehr"
description: "Das Boundary-Primitiv: Jede Nachricht, die eine Cog-Grenze überquert, durchläuft eine typisierte Disziplin aus Nachrichtenarten, Invarianten, Wire-Encoding und physischer Schicht."
slug: "/de/docs/architecture-types/primitives/boundary"
locale: "de"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — typisierter Cog-übergreifender Datenverkehr {#boundary-typed-cross-cog-traffic}

Eine **Boundary** in ATS-V ist die Grenze eines Cogs: der Punkt, an dem
Daten von innerhalb des Cogs nach außen übertreten (oder umgekehrt). Der
`Boundary`-Record beschreibt, *was* die Grenze überquert und *unter
welcher Disziplin*. Während das [Capability-Primitiv](./capability.md)
beantwortet „Was darf dieses Cog *tun*?“, beantwortet das Boundary-Primitiv
„Was überquert die *Grenzen* des Cogs, und wie?“

Boundaries werden über das Ontologie-Anti-Pattern-Band typisiert und
geprüft: [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(deklarierte `preserves`-Invariante nicht eingehalten),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(nicht deklarierter modulübergreifender Nachrichtentyp) und
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(Netzwerkgrenze ohne `AuthenticatedFirst`).

## 1. Der Boundary-Record {#1-the-boundary-record}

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

Sechs Felder in `core.architecture.types.Boundary` (als Spiegel von
`verum_kernel::arch::Boundary`), von denen jedes eine andere Facette der
grenzüberschreitenden Disziplin trägt.

## 2. `MessageType` — welche Nachrichtenarten die Grenze überqueren {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Vier Varianten (auf Kernel-Seite gespiegelt als `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`, `Control { kind }`
und `Raw`):

- **`TypedMessage(name, schema_hash)`** — ein strukturierter Wert mit
  einem stabilen Namen und Schema-Bezeichner (z. B. `("UserCreated",
  "user_v3.proto")`). Der Standardfall für Anwendungsnachrichten.
- **`CapabilityTransfer(capability_tag)`** — eine Capability, die über
  die Grenze hinweg übergeben wird. Capabilities, die eine Grenze
  überqueren, werden getrennt von Daten verfolgt und in
  Architektur-Audits ausgewiesen.
- **`ControlFrame(kind)`** — Frames auf Protokollebene (`ack`, `ping`,
  Handshake, Heartbeat), die Steuersignale im Protokoll tragen.
- **`RawMessage`** — opake Bytes; verwendet für fremde Protokolle,
  deren Schema dem Verifier unbekannt ist.

Eine `Boundary`, die `RawMessage` in ihren `messages_in` aufführt,
akzeptiert opake Bytes und verzichtet damit auf eine strengere
Schemaprüfung dieser Nachrichten. Das Senden oder Empfangen eines nicht
deklarierten Nachrichtentyps über eine Grenze hinweg löst
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013) aus.

## 3. `BoundaryInvariant` — was über die Grenze hinweg gelten muss {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Fünf kanonische Invarianten:

- **`AllOrNothing`** — atomar: Entweder überquert die gesamte Nachricht
  die Grenze oder gar keine. Partielles Lesen eingehender Nachrichten
  oder partielles Schreiben ausgehender Nachrichten verletzt die
  Invariante.
- **`DeterministicSerialisation`** — derselbe Wert serialisiert jedes Mal
  zu exakt denselben Bytes. Nicht-kanonische Kodierungen (beispielsweise
  ungeordnete `Map`-Iterationsreihenfolge in einer serialisierten
  Nutzlast) verletzen diese Invariante.
- **`AuthenticatedFirst`** — die Authentifizierung wird abgeschlossen,
  bevor irgendein Nutzlast-Byte verarbeitet wird. Im
  Kernel-Anti-Pattern-Prüfer (`verum_kernel::arch_anti_pattern`) löst eine
  Netzwerkgrenze, die `AuthenticatedFirst` auslässt,
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
  aus, und ein fehlschlagender Invarianten-Eintrag löst
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
  aus. (Heute werden diese drei Boundary-Prüfungen — `AP-012`, `AP-013`,
  `AP-014` — über `arch_probe` und Kernel-Unit-Tests ausgeübt;
  `phase_ats_v` und `verum audit --arch-corpus` befüllen ihre
  `DiagnosticContext`-Eingaben noch nicht aus Funktionsrumpf-Durchläufen.)
- **`BackpressureHonoured`** — ausgehende Schreibvorgänge respektieren
  Flusssteuerungs-Signale ohne unbegrenzte Warteschlangen; Verstöße
  lösen `AP-012 InvariantViolation` aus.
- **`CustomInvariant(name)`** — projektspezifische benannte Invariante,
  die zur Audit-Zeit aufgelöst wird.

## 4. `WireEncoding` — wie Bytes angeordnet sind {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Fünf Kodierungen (auf Kernel-Seite gespiegelt als `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack` und
`RawBytes`):

- **`VerumNative`** — Verums kanonische Binärkodierung; der Standard für
  Verum-internen Datenverkehr.
- **`ProtoBuf(schema_path)`** — Protocol Buffers unter Verweis auf einen
  `.proto`-Schemapfad.
- **`JsonEncoding(schema_url)`** — JSON unter Verweis auf eine
  JSON-Schema-URL oder -Spezifikation.
- **`MsgPack`** — MessagePack-Kodierung.
- **`RawBytes`** — opake Bytes; wird beanstandet, sofern nicht explizit
  begründet.

Das Wire-Encoding interagiert mit `BoundaryInvariant`: `VerumNative`
unterstützt deterministische Serialisierung direkt, während
`JsonEncoding` einen expliziten Kanonisierungsschritt (wie sortierte
Schlüssel) benötigt, um `DeterministicSerialisation` einzuhalten.

## 5. `BoundaryPhysicalLayer` — wo die Boundary liegt {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Vier physische Schichten (die Kernel-Seite benennt die vierte Variante
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — innerhalb einer einzigen Verum-Übersetzungseinheit.
  Das Überqueren der Grenze ist ein direkter Aufruf.
- **`Intracess`** — innerhalb eines einzigen OS-Prozesses, über Cogs oder
  Threads hinweg (beispielsweise über Channels).
- **`Ipc`** — über zwei OS-Prozesse auf demselben Host hinweg
  (Unix-Domain-Sockets, Shared Memory oder Pipes).
- **`NetworkLayer`** — über Hosts hinweg über ein Netzwerkprotokoll
  (TCP, UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP).
  Netzwerkgrenzen erfordern `BoundaryInvariant.AuthenticatedFirst`
  (`AP-014`).

Die physische Schicht bestimmt, welche `WireEncoding`- und
`BoundaryInvariant`-Varianten angemessen sind. `Intracrate`-Boundaries
verwenden typischerweise `VerumNative` und `AllOrNothing`;
`NetworkLayer`-Boundaries erfordern explizite Serialisierungs-,
Authentifizierungs- und Backpressure-Disziplin.

## 6. Das Feld `Shape.preserves` {#6-the-shape-preserves-field}

In `@arch_module(...)` deklariert ein Cog die Grenzinvarianten, welche
seine öffentliche Oberfläche bewahrt, über das Feld `preserves`:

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

Das Feld `preserves` ist die prüfbare Invariantenaussage auf `ModuleShape`
(Kernel `Shape.preserves`). Vollständige `Boundary`-Records
(einschließlich `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding` und `physical_layer`) leben in
`core.architecture.types.Boundary` und speisen die Boundary-Prüfungen im
`DiagnosticContext` des Kernels (`boundary_invariant_status`,
`dangling_message_types` und `network_boundaries_without_auth`).

## 7. Die Boundary-Prüfung in Aktion {#7-the-boundary-check-in-action}

Ein ausgearbeitetes Beispiel des durch `verum_kernel::arch_anti_pattern`
durchgesetzten `AP-012 InvariantViolation`-Vertrags (beachten Sie, dass
`phase_ats_v` und `verum audit --arch-corpus` `boundary_invariant_status`
noch nicht aus Rumpfdurchläufen befüllen — heute wird dieses Prädikat
über `arch_probe` und Kernel-Unit-Tests ausgeübt). Das Cog deklariert
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // liest Body vor der Auth-Prüfung
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // Auth-Prüfung NACH dem Lesen
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Die Inspektion des Handlers zeigt einen Nutzlastzugriff vor der
Authentifizierung:

1. `log.info(f"received: {req.body}")` beobachtet `req.body`, bevor die
   Authentifizierung abgeschlossen ist.
2. `validate_auth(auth)` läuft erst danach.

Diagnoseform (`AP-012 InvariantViolation`, mit `help:` für die
vorgeschlagene Abhilfe):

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

Korrigierter Code:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // jetzt nach der Auth-Prüfung
    process(req)
}
```

## 8. Capability-Übertragung über die Grenze hinweg {#8-capability-transfer-across-the-boundary}

Eine Capability, die eine Grenze als Wert überquert, wird im Slot
`Boundary.capability_handoff` verzeichnet und mit
`MessageType.CapabilityTransfer(tag)` gepaart:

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

Drei eigenständige Anti-Patterns schützen Grenz- und
Kompositionsübergaben:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  löst aus, wenn eine Nachricht, welche die Grenze überquert, in
  `messages_in` / `messages_out` fehlt.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  löst aus, wenn ein komponierter Peer eine Capability verlangt, die im
  `exposes` des Providers fehlt.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  löst aus, wenn eine mehrstufige Kompositionskette (`chain_length >= 2`)
  Privilegien über den deklarierten Geltungsbereich des Aufrufers hinaus
  eskaliert.

## 9. Formatübergreifende Grenzen {#9-cross-format-boundaries}

Wenn zwei Cogs über verschiedene `WireEncoding`-Werte hinweg
kommunizieren (beispielsweise `WireEncoding.VerumNative` innerhalb eines
Dienstes und `WireEncoding.ProtoBuf("api_v1.proto")` an einer externen
Kante), modelliert jede Seite ihre Kante mit einem typisierten
`Boundary`-Record und legt die Umwandlung in ein explizites
Grenzübersetzungsmodul:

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

Das Wire-Encoding auf `Boundary` explizit zu halten, macht
Schemaversions-Pinning und `AuthenticatedFirst`-Verpflichtungen
auditierbar, ohne Sonderfallsyntax einzuführen.

## 10. Maschinenlesbare Boundary-Darstellung {#10-machine-readable-boundary-rendering}

Wie jedes andere Primitiv serialisiert `Boundary` sauber für
Auditberichte und Chroniken:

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

Dies ist der architektonische Typ der Cog-Grenze — maschinenlesbar
dargestellt.

## 11. Querverweise {#11-cross-references}

- [Capability-Primitiv](./capability.md) — was *durch* den
  `capability_handoff`-Slot der Boundary fließt.
- [Composition-Primitiv](./composition.md) — wie Boundaries
  über Cogs hinweg komponiert werden.
- [Shape](./shape.md) — der aggregierende Träger (`preserves`).
- [Anti-Pattern AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Anti-Pattern AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Anti-Pattern AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Anti-Pattern AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Anti-Pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Drei orthogonale Achsen](../orthogonality.md) — Capability vs.
  Eigenschaft vs. Kontext.
