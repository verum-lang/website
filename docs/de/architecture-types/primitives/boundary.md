---
sidebar_position: 3
title: "Boundary — typisierter Cog-übergreifender Datenverkehr"
description: "Das Boundary-Primitiv: Jede Nachricht, die eine Cog-Grenze überquert, durchläuft eine typisierte Disziplin aus Nachrichtenarten, Invarianten, Wire-Encoding und physischer Schicht."
slug: "/de/docs/architecture-types/primitives/boundary"
locale: "de"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "997d1f596cb042a5"
---

# Boundary — typisierter Cog-übergreifender Datenverkehr {#boundary-typed-cross-cog-traffic}

Eine **Boundary** in ATS-V ist die Grenze eines Cogs: der Punkt, an dem
Daten von innerhalb des Cogs nach außen übertreten (oder umgekehrt). Der
`Boundary`-Record beschreibt, *was* die Grenze überquert und *unter
welcher Disziplin*. Während das [Capability-Primitiv](./capability.md)
beantwortet „Was darf dieses Cog *tun*?“, beantwortet das Boundary-Primitiv
„Was überquert die *Grenzen* des Cogs, und wie?“

Boundaries sind typisiert, werden zur Kompilierzeit geprüft und sind tragend
im Anti-Pattern [`AP-002 BoundaryViolation`](../anti-patterns/classical.md#ap-002).
Jede öffentliche Funktion, die Argumente von außerhalb des Cogs entgegennimmt
oder Werte nach außen zurückgibt, durchläuft die Boundary-Prüfung.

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

Sechs Felder, von denen jedes eine andere Facette der grenzüberschreitenden
Disziplin trägt.

## 2. `MessageType` — welche Nachrichtenarten die Grenze überqueren {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(name: Text, schema: Text)
    | CapabilityTransfer(cap: Text)
    | ControlFrame(name: Text)
    | RawMessage;
```

Vier Arten:

- **TypedMessage(name, schema)** — ein Wert mit einem stabilen
  Schema (z. B. `("UserCreated", "user_v3.proto")`). Der häufigste
  Fall für Anwendungsnachrichten.
- **CapabilityTransfer(cap)** — eine Capability, die über die Grenze
  hinweg übergeben wird. Capabilities, die eine Grenze überqueren, werden
  getrennt von Daten verfolgt; eine Audit-Chronik der Capability-Übergaben
  lässt sich über `verum audit --arch-discharges` auflisten.
- **ControlFrame(name)** — Frames auf Protokollebene (Handshake,
  Bestätigung, Heartbeat), die keine Nutzlast tragen, aber am Protokoll
  teilnehmen.
- **RawMessage** — opake Bytes; verwendet für fremde Protokolle,
  deren Schema dem Verifier unbekannt ist.

Eine Boundary, die `RawMessage` in ihren `messages_in` aufführt,
besagt „Ich akzeptiere opake Bytes“ und verzichtet damit auf eine strengere
Prüfung dieser Nachrichten.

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

- **AllOrNothing** — atomar: Entweder überquert die gesamte Nachricht
  die Grenze oder gar keine. Der Compiler weist partielles Lesen
  eingehender Nachrichten sowie partielles Schreiben ausgehender
  Nachrichten zurück.
- **DeterministicSerialisation** — derselbe Wert serialisiert jedes Mal
  zu exakt denselben Bytes. Der Compiler weist nicht-kanonische Kodierungen
  zurück (z. B. HashMap-Iterationsreihenfolge in einer serialisierten
  Nutzlast).
- **AuthenticatedFirst** — das erste zu verarbeitende Byte muss an der
  Authentifizierung teilnehmen. Ein Funktionsrumpf, der Nutzlast-Bytes
  liest, bevor der Authentifizierungs-Handshake abgeschlossen ist,
  löst `AP-002 BoundaryViolation` aus.
- **BackpressureHonoured** — die Funktion respektiert Flusssteuerungs-Signale;
  ein Rumpf, der nach außen schreibt, ohne das Backpressure-Flag des
  Empfängers zu prüfen, löst `AP-002` aus.
- **CustomInvariant(name)** — projektspezifische Invariante; die
  Entladung (Discharge) der Invariante liegt in der Verantwortung des Projekts.

## 4. `WireEncoding` — wie Bytes angeordnet sind {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Fünf Kodierungen:

- **VerumNative** — Verums kanonische Binärkodierung. Der Standard für
  Verum-internen Datenverkehr.
- **ProtoBuf(schema)** — Google Protocol Buffers mit dem benannten
  Schema. Der Verifier liest das Schema und bestätigt, dass die
  Nachrichtentypen des Cogs mit dem Schema konsistent sind.
- **JsonEncoding(schema)** — JSON mit einem JSON-Schema oder einer
  TypeScript-Deklaration. Dieselbe Schema-Verifikation wie bei ProtoBuf.
- **MsgPack** — kanonische MessagePack-Kodierung.
- **RawBytes** — opake Bytes; der Verifier prüft keine
  Schema-Konsistenz.

Das Wire-Encoding beeinflusst, welche `BoundaryInvariant`-Varianten
zulässig sind. Die `VerumNative`-Kodierung erfüllt
`DeterministicSerialisation` bereits per Konstruktion; `JsonEncoding`
erfüllt dies ohne einen expliziten Kanonisierungsschritt nicht
(die Reihenfolge von Objektschlüsseln ist implementierungsabhängig).

## 5. `BoundaryPhysicalLayer` — wo die Boundary liegt {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Vier physische Schichten:

- **Intracrate** — die Grenze liegt innerhalb einer einzigen Verum-Übersetzungseinheit.
  Das Überqueren der Grenze ist ein Funktionsaufruf.
- **Intracess** — die Grenze liegt innerhalb eines einzigen OS-Prozesses,
  potenziell über Threads hinweg. Das Überqueren der Grenze kann eine
  Channel-Operation umfassen.
- **Ipc** — die Grenze überspannt zwei OS-Prozesse auf demselben Host.
  Das Überqueren umfasst Unix-Domain-Sockets, Shared Memory oder Ähnliches.
- **NetworkLayer** — die Grenze überspannt Hosts. Das Überqueren
  umfasst einen TCP- / UDP- / Unix-Socket- / TLS- / QUIC- / HTTP- / gRPC-Aufruf.

Die physische Schicht schränkt ein, welche `WireEncoding`- und
`BoundaryInvariant`-Varianten sinnvoll sind. `Intracrate`-Boundaries
verwenden typischerweise `VerumNative` und `AllOrNothing`; `NetworkLayer`-Boundaries
verwenden typischerweise ein Serialisierungsformat und expliziten Backpressure.

## 6. Das Feld `Shape.preserves` {#6-the-shape-preserves-field}

Die `@arch_module(...)`-Annotation eines Cogs deklariert keinen vollständigen
`Boundary`-Record explizit. Stattdessen deklariert sie die *Invarianten*,
welche die öffentliche Oberfläche des Cogs bewahrt:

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

Der Compiler synthetisiert die vollständige `Boundary` aus den öffentlichen
Funktionssignaturen des Cogs (Nachrichtentypen), der projektweiten
Wire-Encoding-Konfiguration und der physischen Schicht des Cogs. Das Feld
`preserves` ist die *prüfbare Behauptung* — die Invarianten, deren Einhaltung
für die öffentlichen Funktionen zugesichert wird.

## 7. Die Boundary-Prüfung in Aktion {#7-the-boundary-check-in-action}

Ein ausgearbeitetes Beispiel mit Diagnoseausgabe. Das Cog deklariert
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // <-- liest Body
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // <-- Auth-Prüfung NACH dem Lesen
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Der Compiler durchläuft den Rumpf der Reihe nach:

1. `log.info(f"received: {req.body}")` — liest `req.body`. Der
   Compiler vermerkt dies als die erste Beobachtung eingehenden
   Nachrichteninhalts.
2. `validate_auth(auth)` — wäre der Authentifikator. Doch der Compiler
   hat bereits in Schritt 1 einen Lesezugriff auf den Inhalt registriert.

Diagnoseausgabe:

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

Die Boundary-Prüfung durchläuft Funktionsrümpfe in Quellcode-Reihenfolge; die
Diagnose lokalisiert die *erste* Operation, welche die Invariante verletzt — was
typischerweise am einfachsten zu beheben ist.

## 8. Capability-Übertragung über die Grenze hinweg {#8-capability-transfer-across-the-boundary}

Eine Capability darf eine Grenze explizit über den Slot `capability_handoff`
überqueren. Dieser Slot macht die Übertragung zu einem typisierten Ereignis:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    // implizit: capability_handoff listet jede Capability auf,
    // die in öffentlichen Funktionssignaturen als MessageType.CapabilityTransfer erscheint
)
module my_app.session_factory;

public fn create_session(...) -> SessionToken {
    SessionToken { capability: Capability.Read(ResourceTag.Database("user_data")) }
}
```

Der Compiler liest den Rückgabetyp der Funktion, findet einen
`Capability`-Wert und fügt das entsprechende `CapabilityTransfer` zum
effektiven `messages_out` des Cogs hinzu. Die Audit-Chronik zeichnet
jede Capability-Übergabe auf.

[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
löst aus, wenn eine Capability durch den Transit über eine unmarkierte
Grenze *gelöscht* (erased) wird — das `messages_out` des Cogs führt das
entsprechende `CapabilityTransfer` nicht auf, aber der Rumpf gibt einen
`Capability`-Wert zurück. Der Compiler erkennt das Versäumnis.

## 9. Formatübergreifende Grenzen — das Bridge-Attribut {#9-cross-format-boundaries-the-bridge-attribute}

Wenn zwei Cogs unterschiedliche `WireEncoding`-Varianten verwenden, erfordert
ihre Komposition eine explizite Bridge:

```verum
@arch_module(wire_encoding: WireEncoding.VerumNative)
module my_app.internal;

@arch_module(wire_encoding: WireEncoding.ProtoBuf("api_v1.proto"))
module my_app.external;

@bridge_encoding(from: WireEncoding.VerumNative,
                 to:   WireEncoding.ProtoBuf("api_v1.proto"))
public fn translate(internal: InternalMsg) -> ExternalMsg;
```

Die Bridge-Funktion ist selbst ein architektonisches Artefakt und wird als
Referenz im `--framework-axioms`-Inventar auditiert.

## 10. Die `[I]`-Darstellung der Boundary {#10-the-boundary-s-i-rendering}

Wie jedes andere Primitiv erscheint auch Boundary in der Audit-Chronik.
Die Boundary eines Cogs wird dargestellt als:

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
- [Shape](./shape.md) — der aggregierende Träger.
- [Anti-Pattern AP-002 BoundaryViolation](../anti-patterns/classical.md#ap-002).
- [Anti-Pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Drei orthogonale Achsen](../orthogonality.md) — Boundary vs.
  Eigenschaft vs. Kontext.
