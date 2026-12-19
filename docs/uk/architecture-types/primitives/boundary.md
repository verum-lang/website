---
sidebar_position: 3
title: "Межа (Boundary) — типізований міжмодульний трафік"
description: "Примітив Boundary: кожне повідомлення, що перетинає межу cog, проходить крізь типізовану дисципліну видів повідомлень, інваріантів, дротового кодування та фізичного рівня."
slug: "/uk/docs/architecture-types/primitives/boundary"
locale: "uk"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "997d1f596cb042a5"
---

# Межа (Boundary) — типізований міжмодульний трафік {#boundary-typed-cross-cog-traffic}

**Межа (boundary)** в ATS-V — це край `cog`: точка, в якій дані
перетинають рубіж зсередини `cog` назовні (або навпаки). Запис
`Boundary` описує, *що* перетинає межу та *за якою дисципліною*.
Тоді як [примітив Capability](./capability.md) відповідає на запитання
«що дозволено *робити* цьому `cog`?», примітив `Boundary` відповідає на
запитання «що перетинає *краї* `cog` і яким чином?»

Межі є типізованими, перевіряються під час компіляції та є опорними
в антипатерні [`AP-002 BoundaryViolation`](../anti-patterns/classical.md#ap-002).
Кожна публічна функція, яка приймає аргументи ззовні `cog` або повертає
значення назовні, проходить через перевірку `Boundary`.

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

Шість полів, кожне з яких несе окрему грань дисципліни перетину межі.

## 2. `MessageType` — які види повідомлень перетинають межу {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(name: Text, schema: Text)
    | CapabilityTransfer(cap: Text)
    | ControlFrame(name: Text)
    | RawMessage;
```

Чотири види:

- **TypedMessage(name, schema)** — значення зі стабільною схемою
  (напр., `("UserCreated", "user_v3.proto")`). Найпоширеніший випадок
  для прикладних повідомлень.
- **CapabilityTransfer(cap)** — повноваження, яке передається через межу.
  Повноваження, що перетинають межу, відстежуються окремо від даних;
  хроніка аудиту передач повноважень перелічується через
  `verum audit --arch-discharges`.
- **ControlFrame(name)** — кадри рівня протоколу (рукостискання,
  підтвердження, heartbeat), які не несуть корисного навантаження, але
  беруть участь у протоколі.
- **RawMessage** — непрозорі байти; використовується для зовнішніх
  протоколів, схема яких невідома верифікатору.

Межа `Boundary`, що вказує `RawMessage` у своєму `messages_in`, по суті
заявляє: «я приймаю непрозорі байти» — і відмовляється від суворішої
перевірки цих повідомлень.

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

- **AllOrNothing** — атомарність: або повідомлення цілком перетинає
  межу, або не перетинає взагалі. Компілятор відхиляє часткові читання
  вхідних повідомлень і часткові записи вихідних повідомлень.
- **DeterministicSerialisation** — те саме значення щоразу серіалізується
  в ті самі байти. Компілятор відхиляє неканонічні кодування (напр.,
  порядок ітерації `HashMap` у серіалізованому корисному навантаженні).
- **AuthenticatedFirst** — перший оброблений байт повинен брати участь
  в автентифікації. Тіло функції, яке читає байти корисного навантаження
  до завершення рукостискання автентифікації, спричиняє
  `AP-002 BoundaryViolation`.
- **BackpressureHonoured** — функція дотримується сигналів керування
  потоком; тіло, яке пише назовні без перевірки прапорця зворотного тиску
  (back-pressure) отримувача, спричиняє `AP-002`.
- **CustomInvariant(name)** — специфічний для проєкту інваріант;
  розрядка цього інваріанта є відповідальністю проєкту.

## 4. `WireEncoding` — як розміщуються байти {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

П'ять кодувань:

- **VerumNative** — канонічне бінарне кодування Verum. Варіант за
  замовчуванням для трафіку всередині Verum.
- **ProtoBuf(schema)** — Google Protocol Buffers із зазначеною схемою.
  Верифікатор зчитує схему та підтверджує, що типи повідомлень `cog`
  узгоджуються зі схемою.
- **JsonEncoding(schema)** — JSON із JSON-Schema або оголошенням
  TypeScript. Така сама перевірка схеми, як для ProtoBuf.
- **MsgPack** — канонічне кодування MessagePack.
- **RawBytes** — непрозорі байти; верифікатор не перевіряє узгодженість
  зі схемою.

Дротове кодування визначає, які інваріанти `BoundaryInvariant` є
допустимими. Кодування `VerumNative` задовольняє
`DeterministicSerialisation` за побудовою; `JsonEncoding` — ні
(порядок ключів об'єкта залежить від реалізації) без явного кроку
канонізації.

## 5. `BoundaryPhysicalLayer` — де розташована межа {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Чотири фізичні рівні:

- **Intracrate** — межа всередині єдиної одиниці компіляції Verum.
  Перетин межі — це виклик функції.
- **Intracess** — межа всередині одного процесу ОС, потенційно між
  потоками. Перетин межі може включати операцію з каналом.
- **Ipc** — межа між двома процесами ОС на одному хості. Перетин
  задіює сокети домену Unix, спільну пам'ять тощо.
- **NetworkLayer** — межа між хостами. Перетин задіює виклик
  TCP / UDP / Unix-socket / TLS / QUIC / HTTP / gRPC.

Фізичний рівень обмежує, які варіанти `WireEncoding` та `BoundaryInvariant`
мають сенс. Межі `Intracrate` зазвичай використовують `VerumNative` та
`AllOrNothing`; межі `NetworkLayer` зазвичай використовують формат
серіалізації та явний зворотний тиск.

## 6. Поле `Shape.preserves` {#6-the-shape-preserves-field}

Анотація `@arch_module(...)` модуля `cog` не оголошує повний запис
`Boundary` явно. Натомість вона оголошує *інваріанти*, які зберігає
публічна поверхня `cog`:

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

Компілятор синтезує повний `Boundary` із сигнатур публічних функцій
`cog` (типи повідомлень), загальнопроєктної конфігурації дротового
кодування та фізичного рівня `cog`. Поле `preserves` є *перевірним
твердженням* — інваріантами, яких, як стверджується, дотримуються
публічні функції.

## 7. Перевірка межі в дії {#7-the-boundary-check-in-action}

Практичний приклад із діагностикою. `cog` оголошує `AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // <-- читає тіло
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // <-- перевірка auth ПІСЛЯ читання
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Компілятор обходить тіло послідовно:

1. `log.info(f"received: {req.body}")` — читає `req.body`. Компілятор
   фіксує це як перше спостереження вмісту вхідного повідомлення.
2. `validate_auth(auth)` — мала б бути автентифікатором. Але компілятор
   уже зафіксував читання вмісту на кроці 1.

Діагностика:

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

Перевірка межі обходить тіла функцій у порядку вихідного тексту;
діагностика вказує на *першу* операцію, що порушує інваріант, яку
зазвичай найпростіше виправити.

## 8. Передача повноважень через межу {#8-capability-transfer-across-the-boundary}

Повноваженню дозволено перетинати межу явно через слот
`capability_handoff`. Цей слот робить передачу типізованою подією:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    // неявно: capability_handoff перелічує кожне Capability,
    // що з'являється в сигнатурах публічних функцій як MessageType.CapabilityTransfer
)
module my_app.session_factory;

public fn create_session(...) -> SessionToken {
    SessionToken { capability: Capability.Read(ResourceTag.Database("user_data")) }
}
```

Компілятор зчитує тип повернення функції, знаходить значення `Capability`
і додає відповідний `CapabilityTransfer` до фактичного `messages_out`
модуля `cog`. Хроніка аудиту фіксує кожну передачу повноважень.

[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
спрацьовує, коли повноваження *стирається* під час проходження крізь
непозначену межу — `messages_out` модуля `cog` не перелічує відповідний
`CapabilityTransfer`, але тіло повертає значення `Capability`. Компілятор
виявляє пропуск.

## 9. Міжформатні межі — атрибут моста {#9-cross-format-boundaries-the-bridge-attribute}

Коли два `cog`-и використовують різні `WireEncoding`, їхня композиція
вимагає явного моста:

```verum
@arch_module(wire_encoding: WireEncoding.VerumNative)
module my_app.internal;

@arch_module(wire_encoding: WireEncoding.ProtoBuf("api_v1.proto"))
module my_app.external;

@bridge_encoding(from: WireEncoding.VerumNative,
                 to:   WireEncoding.ProtoBuf("api_v1.proto"))
public fn translate(internal: InternalMsg) -> ExternalMsg;
```

Функція-міст сама по собі є архітектурним артефактом і проходить аудит
як цитування в інвентарі `--framework-axioms`.

## 10. Подання межі на рівні `[I]` {#10-the-boundary-s-i-rendering}

Як і кожен інший примітив, `Boundary` відображається у хроніці аудиту.
Межа `Boundary` для `cog` подається так:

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

Це архітектурний тип краю `cog`, поданий у машинозчитному вигляді.

## 11. Перехресні посилання {#11-cross-references}

- [Примітив Capability](./capability.md) — що проходить *крізь* слот
  `capability_handoff` межі.
- [Примітив Composition](./composition.md) — як межі компонуються між
  `cog`.
- [Shape](./shape.md) — агрегований носій.
- [Антипатерн AP-002 BoundaryViolation](../anti-patterns/classical.md#ap-002).
- [Антипатерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Три ортогональні осі](../orthogonality.md) — межа проти властивості
  проти контексту.
