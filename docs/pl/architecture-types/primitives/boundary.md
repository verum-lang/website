---
sidebar_position: 3
title: "Boundary — typowany ruch między cogami"
description: "Prymityw Boundary: każdy komunikat przekraczający krawędź coga przechodzi przez typowaną dyscyplinę rodzajów komunikatów, niezmienników, kodowania transmisyjnego i warstwy fizycznej."
slug: "/pl/docs/architecture-types/primitives/boundary"
locale: "pl"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — typowany ruch między cogami {#boundary-typed-cross-cog-traffic}

**Granica (`Boundary`)** w ATS-V to krawędź coga: punkt, w którym dane
przechodzą z wnętrza coga na zewnątrz (lub odwrotnie). Rekord `Boundary`
opisuje, *co* przekracza krawędź i *w ramach jakiej dyscypliny*. Tam, gdzie
[prymityw Capability](./capability.md) odpowiada na pytanie *„co temu cogowi
wolno robić?”*, prymityw `Boundary` odpowiada na pytanie *„co przekracza
krawędzie coga i w jaki sposób?”*.

Granice są typowane i sprawdzane przez pasmo ontologiczne antywzorców:
[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(zadeklarowany niezmiennik `preserves` nie jest respektowany),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(niezadeklarowany typ komunikatu międzymodułowego) oraz
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(granica sieciowa bez `AuthenticatedFirst`).

## 1. Rekord Boundary {#1-the-boundary-record}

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

Sześć pól w `core.architecture.types.Boundary` (odzwierciedlających
`verum_kernel::arch::Boundary`), z których każde przenosi inny aspekt
dyscypliny przekraczania krawędzi.

## 2. `MessageType` — jakie rodzaje komunikatów przekraczają granicę {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Cztery warianty (odzwierciedlone po stronie jądra jako `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`, `Control { kind }`
oraz `Raw`):

- **`TypedMessage(name, schema_hash)`** — ustrukturyzowana wartość ze stabilną
  nazwą i identyfikatorem schematu (np. `("UserCreated", "user_v3.proto")`).
  Standardowy przypadek dla komunikatów aplikacyjnych.
- **`CapabilityTransfer(capability_tag)`** — uprawnienie przekazywane przez
  granicę. Uprawnienia przekraczające granicę są śledzone oddzielnie od
  danych i ujawniane w audytach architektonicznych.
- **`ControlFrame(kind)`** — ramki poziomu protokołu (`ack`, `ping`,
  uzgadnianie, sygnał życia), które przenoszą sygnały sterujące w protokole.
- **`RawMessage`** — nieprzezroczyste bajty; stosowane w przypadku obcych
  protokołów, których schemat jest nieznany weryfikatorowi.

`Boundary`, które wymienia `RawMessage` w `messages_in`, akceptuje
nieprzezroczyste bajty i rezygnuje ze ściślejszego sprawdzania schematu dla
tych komunikatów. Wysłanie lub odebranie niezadeklarowanego typu komunikatu
przez granicę wyzwala
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — co musi zachodzić na krawędzi {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Pięć kanonicznych niezmienników:

- **`AllOrNothing`** — atomowość: albo cały komunikat przekracza krawędź, albo
  nie przechodzi nic. Częściowe odczyty komunikatów przychodzących lub częściowe
  zapisy komunikatów wychodzących naruszają ten niezmiennik.
- **`DeterministicSerialisation`** — ta sama wartość serializuje się za każdym
  razem do tych samych bajtów. Niekanoniczne kodowania (na przykład
  nieuporządkowana kolejność iteracji po `Map` w zserializowanym ładunku)
  naruszają ten niezmiennik.
- **`AuthenticatedFirst`** — uwierzytelnienie kończy się przed przetworzeniem
  jakiegokolwiek bajtu ładunku. W mechanizmie sprawdzania antywzorców jądra
  (`verum_kernel::arch_anti_pattern`) granica sieciowa pomijająca
  `AuthenticatedFirst` wyzwala
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  a niespełniony wpis niezmiennika wyzwala
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Obecnie te trzy sprawdzenia granic — `AP-012`, `AP-013`, `AP-014` —
  są weryfikowane przez `arch_probe` i testy jednostkowe jądra;
  `phase_ats_v` oraz `verum audit --arch-corpus` nie wypełniają jeszcze
  swoich danych wejściowych `DiagnosticContext` z przejść po ciele
  funkcji.)
- **`BackpressureHonoured`** — zapisy wychodzące respektują sygnały kontroli
  przepływu bez nieograniczonych kolejek; naruszenie tej zasady wyzwala
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — specyficzny dla projektu nazwany niezmiennik
  rozstrzygany podczas audytu.

## 4. `WireEncoding` — jak ułożone są bajty {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Pięć kodowań (odzwierciedlonych po stronie jądra jako `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack` oraz `RawBytes`):

- **`VerumNative`** — kanoniczne kodowanie binarne Verum; wartość domyślna
  dla ruchu wewnątrz Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers wskazujące ścieżkę do
  schematu `.proto`.
- **`JsonEncoding(schema_url)`** — JSON wskazujący URL lub specyfikację
  JSON Schema.
- **`MsgPack`** — kodowanie MessagePack.
- **`RawBytes`** — nieprzezroczyste bajty; oznaczane ostrzeżeniem, o ile nie
  zostaną jawnie uzasadnione.

Kodowanie transmisyjne współdziała z `BoundaryInvariant`: `VerumNative`
bezpośrednio wspiera deterministyczną serializację, podczas gdy `JsonEncoding`
wymaga jawnego etapu kanonizacji (takiego jak posortowane klucze), aby
dochować `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — gdzie leży granica {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Cztery warstwy fizyczne (po stronie jądra czwarty wariant nosi nazwę
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — wewnątrz pojedynczej jednostki kompilacji Verum.
  Przekroczenie granicy jest bezpośrednim wywołaniem.
- **`Intracess`** — wewnątrz pojedynczego procesu systemu operacyjnego, między
  cogami lub wątkami (na przykład przez kanały).
- **`Ipc`** — pomiędzy dwoma procesami systemu operacyjnego na tym samym
  hoście (gniazda uniksowe, pamięć współdzielona lub potoki).
- **`NetworkLayer`** — pomiędzy hostami przez protokół sieciowy (TCP, UDP,
  TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Granice sieciowe wymagają
  `BoundaryInvariant.AuthenticatedFirst` (`AP-014`).

Warstwa fizyczna ogranicza to, które warianty `WireEncoding` i
`BoundaryInvariant` są odpowiednie. Granice `Intracrate` zazwyczaj używają
`VerumNative` i `AllOrNothing`; granice `NetworkLayer` wymagają jawnej
serializacji, uwierzytelniania oraz dyscypliny przeciwciśnienia (backpressure).

## 6. Pole `Shape.preserves` {#6-the-shape-preserves-field}

W `@arch_module(...)` cog deklaruje niezmienniki granicy zachowywane przez
jego publiczną powierzchnię za pomocą pola `preserves`:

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

Pole `preserves` jest sprawdzalnym twierdzeniem o niezmienniku przenoszonym na
`ModuleShape` (`Shape.preserves` w jądrze). Pełne rekordy `Boundary` (w tym
`messages_in`, `messages_out`, `capability_handoff`, `wire_encoding` oraz
`physical_layer`) rezydują w `core.architecture.types.Boundary` i zasilają
sprawdzenia granic w `DiagnosticContext` jądra (`boundary_invariant_status`,
`dangling_message_types` oraz `network_boundaries_without_auth`).

## 7. Sprawdzanie granicy w praktyce {#7-the-boundary-check-in-action}

Opracowany przykład kontraktu `AP-012 InvariantViolation` egzekwowanego
przez `verum_kernel::arch_anti_pattern` (uwaga: `phase_ats_v` oraz
`verum audit --arch-corpus` nie wypełniają jeszcze
`boundary_invariant_status` z przejść po ciele funkcji — obecnie ten
predykat jest weryfikowany przez `arch_probe` i testy jednostkowe jądra).
Cog deklaruje `AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // odczyt ciała przed uwierzytelnieniem
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // sprawdzenie uwierzytelnienia PO odczycie
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Inspekcja procedury obsługi wykazuje dostęp do ładunku przed uwierzytelnieniem:

1. `log.info(f"received: {req.body}")` odczytuje `req.body` przed zakończeniem
   uwierzytelnienia.
2. `validate_auth(auth)` wykonuje się dopiero później.

Postać diagnostyki (`AP-012 InvariantViolation`, używająca `help:` dla
sugerowanej naprawy):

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

Poprawiony kod:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // teraz po uwierzytelnieniu
    process(req)
}
```

## 8. Przekazywanie uprawnień przez granicę {#8-capability-transfer-across-the-boundary}

Uprawnienie przekraczające granicę jako wartość jest rejestrowane w slocie
`Boundary.capability_handoff` i parowane z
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

Trzy odrębne antywzorce strzegą granic oraz przekazywania uprawnień w kompozycji:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  uruchamia się, gdy komunikatu przekraczającego granicę brakuje w
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  uruchamia się, gdy komponowany sąsiad wymaga uprawnienia nieobecnego w
  `exposes` dostawcy.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  uruchamia się, gdy wieloskokowy łańcuch kompozycji (`chain_length >= 2`)
  eskaluje uprawnienia ponad zadeklarowany zakres wywołującego.

## 9. Granice międzyformatowe {#9-cross-format-boundaries}

Gdy dwa cogi komunikują się za pośrednictwem różnych wartości `WireEncoding`
(na przykład `WireEncoding.VerumNative` wewnątrz usługi i
`WireEncoding.ProtoBuf("api_v1.proto")` na zewnętrznej krawędzi), każda strona
modeluje swoją krawędź za pomocą typowanego rekordu `Boundary`, a konwersję
umieszcza w jawnym module translacji granicy:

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

Utrzymywanie jawnego kodowania transmisyjnego w `Boundary` sprawia, że
kotwiczenie wersji schematów oraz zobowiązania `AuthenticatedFirst` są
audytowalne bez wprowadzania specjalnej składni.

## 10. Zapis granicy czytelny maszynowo {#10-machine-readable-boundary-rendering}

Podobnie jak każdy inny prymityw, `Boundary` serializuje się czysto do
raportów audytowych i kronik:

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

Jest to architektoniczny typ krawędzi coga, wyrażony w postaci czytelnej
maszynowo.

## 11. Odsyłacze {#11-cross-references}

- [Prymityw Capability](./capability.md) — co przepływa *przez* slot
  `capability_handoff` granicy.
- [Prymityw Composition](./composition.md) — jak granice komponują się między
  cogami.
- [Shape](./shape.md) — zagregowany nośnik (`preserves`).
- [Antywzorzec AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Antywzorzec AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Antywzorzec AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Antywzorzec AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Antywzorzec AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Trzy ortogonalne osie](../orthogonality.md) — uprawnienie vs własność vs
  kontekst.
