---
sidebar_position: 3
title: "Межа (Boundary) — типізований міжкоговий трафік"
description: "Примітив Boundary: кожне повідомлення, що перетинає межу кога, проходить крізь типізовану дисципліну видів повідомлень, інваріантів, дротового кодування та фізичного рівня."
slug: "/uk/docs/architecture-types/primitives/boundary"
locale: "uk"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Межа (Boundary) — типізований міжкоговий трафік {#boundary-typed-cross-cog-traffic}

**Межа (boundary)** в ATS-V — це край кога: точка, в якій дані
перетинають рубіж зсередини кога назовні (або навпаки). Запис `Boundary`
описує, *що* перетинає межу та *за якою дисципліною*. Тоді як
[примітив Capability](./capability.md) відповідає на запитання «що
дозволено *робити* цьому когу?», примітив `Boundary` відповідає на
запитання «що перетинає *краї* кога і яким чином?»

Межі типізуються й перевіряються через смугу антипатернів онтології:
[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(оголошений інваріант у `preserves` не дотримується),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(неоголошений міжмодульний тип повідомлення) та
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(мережева межа без `AuthenticatedFirst`).

## 1. Запис `Boundary` {#1-the-boundary-record}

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

Шість полів у `core.architecture.types.Boundary` (що дзеркально
відтворює `verum_kernel::arch::Boundary`), кожне з яких несе окрему
грань дисципліни перетину межі.

## 2. `MessageType` — які види повідомлень перетинають межу {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Чотири варіанти (дзеркально відтворені на боці ядра як
`Typed { name, schema_hash }`, `CapabilityTransfer { capability_tag }`,
`Control { kind }` і `Raw`):

- **`TypedMessage(name, schema_hash)`** — структуроване значення зі
  стабільною назвою та ідентифікатором схеми (напр., `("UserCreated",
  "user_v3.proto")`). Стандартний випадок для прикладних повідомлень.
- **`CapabilityTransfer(capability_tag)`** — повноваження, яке
  передається через межу. Повноваження, що перетинають межу,
  відстежуються окремо від даних і відображаються в архітектурних
  аудитах.
- **`ControlFrame(kind)`** — кадри рівня протоколу (`ack`, `ping`,
  рукостискання, heartbeat), що несуть керувальні сигнали в протоколі.
- **`RawMessage`** — непрозорі байти; використовується для зовнішніх
  протоколів, схема яких невідома верифікатору.

Межа `Boundary`, що вказує `RawMessage` у своєму `messages_in`, приймає
непрозорі байти й відмовляється від суворішої перевірки схеми для цих
повідомлень. Надсилання або отримання неоголошеного типу повідомлення
через межу спричиняє
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — що має виконуватися через межу {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

П'ять канонічних інваріантів:

- **`AllOrNothing`** — атомарність: або повідомлення цілком перетинає
  межу, або не перетинає взагалі. Часткові читання вхідних повідомлень
  або часткові записи вихідних повідомлень порушують цей інваріант.
- **`DeterministicSerialisation`** — те саме значення щоразу
  серіалізується в ті самі байти. Неканонічні кодування (наприклад,
  невпорядкований порядок ітерації `Map` у серіалізованому корисному
  навантаженні) порушують цей інваріант.
- **`AuthenticatedFirst`** — автентифікація завершується до того, як
  буде оброблено бодай один байт корисного навантаження. У перевірнику
  антипатернів ядра (`verum_kernel::arch_anti_pattern`) мережева межа,
  що опускає `AuthenticatedFirst`, спричиняє
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  а запис інваріанта, що не проходить перевірку, спричиняє
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (На сьогодні ці три межові перевірки — `AP-012`, `AP-013`, `AP-014` —
  перевіряються через `arch_probe` та модульні тести ядра; `phase_ats_v`
  і `verum audit --arch-corpus` ще не заповнюють свої вхідні дані
  `DiagnosticContext` з обходів тіл функцій.)
- **`BackpressureHonoured`** — вихідні записи дотримуються сигналів
  керування потоком без необмежених черг; порушення спричиняє
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — специфічний для проєкту іменований
  інваріант, що розв'язується під час аудиту.

## 4. `WireEncoding` — як розміщуються байти {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

П'ять кодувань (дзеркально відтворених на боці ядра як `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack` та
`RawBytes`):

- **`VerumNative`** — канонічне бінарне кодування Verum; варіант за
  замовчуванням для трафіку всередині Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers із посиланням на шлях
  схеми `.proto`.
- **`JsonEncoding(schema_url)`** — JSON із посиланням на URL JSON Schema
  або специфікацію.
- **`MsgPack`** — кодування MessagePack.
- **`RawBytes`** — непрозорі байти; позначається як попередження, якщо
  не обґрунтовано явно.

Дротове кодування взаємодіє з `BoundaryInvariant`: `VerumNative`
підтримує детерміновану серіалізацію напряму, тоді як `JsonEncoding`
потребує явного кроку канонізації (наприклад, відсортованих ключів)
для дотримання `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — де розташована межа {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Чотири фізичні рівні (на боці ядра четвертий варіант називається
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — усередині єдиної одиниці компіляції Verum. Перетин
  межі — це прямий виклик.
- **`Intracess`** — усередині одного процесу ОС, між когами або
  потоками (наприклад, через канали).
- **`Ipc`** — між двома процесами ОС на одному хості (сокети домену
  Unix, спільна пам'ять або канали `pipe`).
- **`NetworkLayer`** — між хостами через мережевий протокол (TCP, UDP,
  TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Мережеві межі
  вимагають `BoundaryInvariant.AuthenticatedFirst` (`AP-014`).

Фізичний рівень обмежує, які варіанти `WireEncoding` і
`BoundaryInvariant` доречні. Межі `Intracrate` зазвичай використовують
`VerumNative` та `AllOrNothing`; межі `NetworkLayer` вимагають явної
серіалізації, автентифікації та дисципліни зворотного тиску.

## 6. Поле `Shape.preserves` {#6-the-shape-preserves-field}

У `@arch_module(...)` ког оголошує межові інваріанти, які зберігає його
публічна поверхня, через поле `preserves`:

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

Поле `preserves` є перевірюваним твердженням про інваріант у
`ModuleShape` (в ядрі `Shape.preserves`). Повні записи `Boundary`
(включно з `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding` та `physical_layer`) живуть у
`core.architecture.types.Boundary` і живлять межові перевірки
`DiagnosticContext` ядра (`boundary_invariant_status`,
`dangling_message_types` і `network_boundaries_without_auth`).

## 7. Перевірка межі в дії {#7-the-boundary-check-in-action}

Практичний приклад контракту `AP-012 InvariantViolation`, що
забезпечується модулем `verum_kernel::arch_anti_pattern` (зверніть увагу,
що `phase_ats_v` і `verum audit --arch-corpus` ще не заповнюють
`boundary_invariant_status` з обходів тіл — на сьогодні цей предикат
перевіряється через `arch_probe` і модульні тести ядра). Ког оголошує
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // читає тіло до автентифікації
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // перевірка auth ПІСЛЯ читання
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Перевірка обробника виявляє звернення до корисного навантаження до
автентифікації:

1. `log.info(f"received: {req.body}")` спостерігає `req.body` до
   завершення автентифікації.
2. `validate_auth(auth)` виконується лише після цього.

Форма діагностики (`AP-012 InvariantViolation`, із використанням `help:`
для запропонованого виправлення):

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

Виправлений код:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // тепер після автентифікації
    process(req)
}
```

## 8. Передача повноважень через межу {#8-capability-transfer-across-the-boundary}

Повноваження, яке перетинає межу як значення, фіксується у слоті
`Boundary.capability_handoff` у парі з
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

Три окремі антипатерни захищають передачі через межі та композицію:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  спрацьовує, коли повідомлення, що перетинає межу, відсутнє у
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  спрацьовує, коли скомпонований сусід вимагає повноваження, відсутнього
  в `exposes` постачальника.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  спрацьовує, коли багатокроковий ланцюг композиції (`chain_length >= 2`)
  підвищує привілеї понад оголошену область дії сторони виклику.

## 9. Міжформатні межі {#9-cross-format-boundaries}

Коли два коги спілкуються через різні значення `WireEncoding`
(наприклад, `WireEncoding.VerumNative` усередині сервісу та
`WireEncoding.ProtoBuf("api_v1.proto")` на зовнішньому краї), кожна
сторона моделює свій край типізованим записом `Boundary` і розміщує
перетворення в явному модулі трансляції межі:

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

Явне збереження дротового кодування у `Boundary` робить фіксацію версії
схеми та зобов'язання `AuthenticatedFirst` піддатними аудиту без
запровадження спеціального синтаксису.

## 10. Машиночитане подання межі {#10-machine-readable-boundary-rendering}

Як і кожен інший примітив, `Boundary` чисто серіалізується для звітів
і хронік аудиту:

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

Це архітектурний тип краю кога, поданий у машиночитаному вигляді.

## 11. Перехресні посилання {#11-cross-references}

- [Примітив Capability](./capability.md) — що проходить *крізь* слот
  `capability_handoff` межі.
- [Примітив Composition](./composition.md) — як межі компонуються між
  когами.
- [Shape](./shape.md) — агрегований носій (`preserves`).
- [Антипатерн AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Антипатерн AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Антипатерн AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Антипатерн AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Антипатерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Три ортогональні осі](../orthogonality.md) — повноваження проти
  властивості проти контексту.
