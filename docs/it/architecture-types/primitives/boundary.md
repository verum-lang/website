---
sidebar_position: 3
title: "Boundary — traffico tipizzato tra cog"
description: "La primitiva Boundary: ogni messaggio che attraversa il confine di un cog passa attraverso una disciplina tipizzata di tipi di messaggio, invarianti, codifica su filo e livello fisico."
slug: "/it/docs/architecture-types/primitives/boundary"
locale: "it"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — traffico tipizzato tra cog {#boundary-typed-cross-cog-traffic}

Un **confine** (`Boundary`) in ATS-V è il bordo di un cog: il punto
in cui i dati passano dall'interno del cog all'esterno (o viceversa).
Il record `Boundary` descrive *cosa* attraversa il confine e *sotto
quale disciplina*. Laddove la [primitiva Capability](./capability.md)
risponde a «che cosa può *fare* questo cog?», la primitiva Boundary
risponde a «che cosa attraversa i *confini* del cog, e come?»

I confini sono tipizzati e verificati tramite la fascia di
anti-pattern ontologici: [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(invariante `preserves` dichiarato non rispettato),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(tipo di messaggio tra moduli non dichiarato) e
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(confine di rete privo di `AuthenticatedFirst`).

## 1. Il record Boundary {#1-the-boundary-record}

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

Sei campi in `core.architecture.types.Boundary` (speculari a
`verum_kernel::arch::Boundary`), ciascuno portatore di una diversa
sfaccettatura della disciplina di attraversamento del confine.

## 2. `MessageType` — quali tipi di messaggio attraversano il confine {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Quattro varianti (rispecchiate sul lato kernel come `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }` e `Raw`):

- **`TypedMessage(name, schema_hash)`** — un valore strutturato con
  un nome stabile e un identificatore di schema (ad es.
  `("UserCreated", "user_v3.proto")`). Il caso standard per i
  messaggi applicativi.
- **`CapabilityTransfer(capability_tag)`** — una capability ceduta
  attraverso il confine. Le capability che attraversano un confine
  sono tracciate separatamente dai dati ed emergono negli audit
  architetturali.
- **`ControlFrame(kind)`** — frame a livello di protocollo (`ack`,
  `ping`, handshake, heartbeat) che trasportano segnali di controllo
  nel protocollo.
- **`RawMessage`** — byte opachi; usato per protocolli esterni il cui
  schema è sconosciuto al verificatore.

Un `Boundary` che elenca `RawMessage` in `messages_in` accetta byte
opachi e rinuncia a controlli di schema più rigorosi su tali
messaggi. Inviare o ricevere un tipo di messaggio non dichiarato
attraverso un confine fa scattare
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — ciò che deve valere attraverso il confine {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Cinque invarianti canonici:

- **`AllOrNothing`** — atomico: o l'intero messaggio attraversa il
  confine oppure non ne passa nulla. Letture parziali di messaggi in
  ingresso o scritture parziali di messaggi in uscita violano
  l'invariante.
- **`DeterministicSerialisation`** — lo stesso valore si serializza
  ogni volta negli stessi byte. Codifiche non canoniche (per esempio,
  l'ordine di iterazione non ordinato di `Map` in un payload
  serializzato) violano questo invariante.
- **`AuthenticatedFirst`** — l'autenticazione si completa prima che
  venga elaborato qualsiasi byte di payload. Nel verificatore di
  anti-pattern del kernel (`verum_kernel::arch_anti_pattern`), un
  confine di rete che omette `AuthenticatedFirst` fa scattare
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  e una voce di invariante non rispettata fa scattare
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Oggi questi tre controlli sui confini — `AP-012`, `AP-013`, `AP-014` —
  sono esercitati tramite `arch_probe` e test unitari del kernel;
  `phase_ats_v` e `verum audit --arch-corpus` non popolano ancora i
  rispettivi input di `DiagnosticContext` a partire da scansioni del
  corpo delle funzioni.)
- **`BackpressureHonoured`** — le scritture in uscita rispettano i
  segnali di controllo del flusso senza code illimitate; violarlo fa
  scattare `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — invariante nominato specifico del
  progetto, risolto al momento dell'audit.

## 4. `WireEncoding` — come sono disposti i byte {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Cinque codifiche (rispecchiate sul lato kernel come `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack` e
`RawBytes`):

- **`VerumNative`** — la codifica binaria canonica di Verum; il
  valore predefinito per il traffico interno a Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers con riferimento a un
  percorso di schema `.proto`.
- **`JsonEncoding(schema_url)`** — JSON con riferimento a un URL o a
  una specifica di JSON Schema.
- **`MsgPack`** — codifica MessagePack.
- **`RawBytes`** — byte opachi; segnalato a meno che non sia
  esplicitamente giustificato.

La codifica su filo interagisce con `BoundaryInvariant`:
`VerumNative` supporta direttamente la serializzazione deterministica,
mentre `JsonEncoding` richiede un passo esplicito di canonicalizzazione
(come le chiavi ordinate) per onorare `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — dove risiede il confine {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Quattro livelli fisici (il lato kernel chiama la quarta variante
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — all'interno di una singola unità di compilazione
  Verum. L'attraversamento del confine è una chiamata diretta.
- **`Intracess`** — all'interno di un singolo processo del sistema
  operativo, tra cog o thread (per esempio tramite canali).
- **`Ipc`** — tra due processi del sistema operativo sullo stesso host
  (socket di dominio Unix, memoria condivisa o pipe).
- **`NetworkLayer`** — tra host diversi su un protocollo di rete (TCP,
  UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). I confini di
  rete richiedono `BoundaryInvariant.AuthenticatedFirst` (`AP-014`).

Il livello fisico vincola quali `WireEncoding` e quali
`BoundaryInvariant` siano appropriati. I confini `Intracrate` usano
tipicamente `VerumNative` e `AllOrNothing`; i confini `NetworkLayer`
richiedono serializzazione esplicita, autenticazione e disciplina di
contropressione.

## 6. Il campo `Shape.preserves` {#6-the-shape-preserves-field}

In `@arch_module(...)`, un cog dichiara gli invarianti di confine che
la sua superficie pubblica preserva tramite il campo `preserves`:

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

Il campo `preserves` è l'asserzione di invariante verificabile
portata su `ModuleShape` (nel kernel `Shape.preserves`). I record
`Boundary` completi (inclusi `messages_in`, `messages_out`,
`capability_handoff`, `wire_encoding` e `physical_layer`) risiedono
in `core.architecture.types.Boundary` e alimentano i controlli sui
confini di `DiagnosticContext` del kernel (`boundary_invariant_status`,
`dangling_message_types` e `network_boundaries_without_auth`).

## 7. Il controllo del confine in azione {#7-the-boundary-check-in-action}

Un esempio svolto del contratto `AP-012 InvariantViolation` applicato
da `verum_kernel::arch_anti_pattern` (si noti che `phase_ats_v` e
`verum audit --arch-corpus` non popolano ancora
`boundary_invariant_status` a partire da scansioni del corpo — oggi
questo predicato è esercitato tramite `arch_probe` e test unitari del
kernel). Il cog dichiara `AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // reads body before auth
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // auth check AFTER read
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

L'ispezione del gestore mostra un accesso al payload prima
dell'autenticazione:

1. `log.info(f"received: {req.body}")` osserva `req.body` prima che
   l'autenticazione si completi.
2. `validate_auth(auth)` viene eseguito solo dopo.

Forma della diagnostica (`AP-012 InvariantViolation`, che usa `help:`
per il rimedio suggerito):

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

Codice corretto:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // now after auth
    process(req)
}
```

## 8. Trasferimento di capability attraverso il confine {#8-capability-transfer-across-the-boundary}

Una capability che attraversa un confine come valore è registrata
nello slot `Boundary.capability_handoff` e abbinata a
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

Tre anti-pattern distinti sorvegliano i confini e i passaggi di
consegne nella composizione:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  scatta quando un messaggio che attraversa il confine è assente da
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  scatta quando un pari composto richiede una capability assente da
  `exposes` del fornitore.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  scatta quando una catena di composizione multi-hop
  (`chain_length >= 2`) amplia i privilegi oltre l'ambito dichiarato
  dal chiamante.

## 9. Confini tra formati diversi {#9-cross-format-boundaries}

Quando due cog comunicano attraverso valori diversi di `WireEncoding`
(per esempio `WireEncoding.VerumNative` all'interno di un servizio e
`WireEncoding.ProtoBuf("api_v1.proto")` su un bordo esterno), ciascun
lato modella il proprio bordo con un record `Boundary` tipizzato e
colloca la conversione in un modulo esplicito di traduzione di confine:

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

Mantenere esplicita la codifica su filo su `Boundary` rende
verificabili in audit il fissaggio della versione di schema e gli
obblighi `AuthenticatedFirst` senza introdurre sintassi per casi
speciali.

## 10. Rappresentazione machine-readable del confine {#10-machine-readable-boundary-rendering}

Come ogni altra primitiva, `Boundary` si serializza in modo pulito
per report e cronache di audit:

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

Questo è il tipo architetturale del bordo del cog, reso
machine-readable.

## 11. Riferimenti incrociati {#11-cross-references}

- [Primitiva Capability](./capability.md) — ciò che scorre
  *attraverso* lo slot `capability_handoff` del confine.
- [Primitiva Composition](./composition.md) — come i confini si
  compongono tra cog.
- [Shape](./shape.md) — il portatore aggregato (`preserves`).
- [Anti-pattern AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Anti-pattern AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Anti-pattern AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Anti-pattern AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Anti-pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Tre assi ortogonali](../orthogonality.md) — capability rispetto a
  proprietà rispetto a contesto.
