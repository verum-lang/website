---
sidebar_position: 3
title: "Boundary — типизированный межмодульный трафик"
description: "Примитив Boundary: каждое сообщение, пересекающее границу cog, проходит через типизированную дисциплину видов сообщений, инвариантов, сетевого кодирования и физического уровня."
slug: "/ru/docs/architecture-types/primitives/boundary"
locale: "ru"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — типизированный межмодульный трафик {#boundary-typed-cross-cog-traffic}

**Граница (boundary)** в ATS-V — это край `cog`: точка, в которой
данные переходят изнутри `cog` наружу (или наоборот). Запись
`Boundary` описывает, *что* пересекает край и *по какой дисциплине*.
Там, где [примитив Capability](./capability.md) отвечает на вопрос «что
этот `cog` может *делать*?», примитив Boundary отвечает на вопрос «что
пересекает *границы* `cog` и как?».

Границы типизированы и проверяются в полосе антипаттернов онтологии:
[`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)
(объявленный инвариант `preserves` не соблюдён),
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
(необъявленный межмодульный тип сообщения) и
[`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)
(сетевая граница без `AuthenticatedFirst`).

## 1. Запись `Boundary` {#1-the-boundary-record}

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

Шесть полей в `core.architecture.types.Boundary` (зеркально отражающей
`verum_kernel::arch::Boundary`), каждое из которых несёт свой аспект
дисциплины пересечения границы.

## 2. `MessageType` — какие виды сообщений пересекают границу {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

Четыре варианта (зеркально отражённые на стороне ядра как `Typed { name,
schema_hash }`, `CapabilityTransfer { capability_tag }`, `Control { kind }`
и `Raw`):

- **`TypedMessage(name, schema_hash)`** — структурированное значение со
  стабильным именем и идентификатором схемы (например, `("UserCreated",
  "user_v3.proto")`). Стандартный случай для прикладных сообщений.
- **`CapabilityTransfer(capability_tag)`** — возможность, передаваемая
  через границу. Возможности, пересекающие границу, отслеживаются
  отдельно от данных и выводятся в архитектурных аудитах.
- **`ControlFrame(kind)`** — кадры уровня протокола (`ack`, `ping`,
  рукопожатие, heartbeat), переносящие управляющие сигналы протокола.
- **`RawMessage`** — непрозрачные байты; используется для внешних
  протоколов, схема которых неизвестна верификатору.

Граница `Boundary`, перечисляющая `RawMessage` в своём `messages_in`,
принимает непрозрачные байты и отказывается от более строгой проверки
схемы для этих сообщений. Отправка или приём необъявленного типа
сообщения через границу вызывает
[`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013).

## 3. `BoundaryInvariant` — что должно сохраняться на границе {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

Пять канонических инвариантов:

- **`AllOrNothing`** — атомарность: либо сообщение пересекает границу
  целиком, либо не пересекает вовсе. Частичное чтение входящих сообщений
  или частичная запись исходящих сообщений нарушают этот инвариант.
- **`DeterministicSerialisation`** — одно и то же значение каждый раз
  сериализуется в одни и те же байты. Неканонические кодировки
  (например, неупорядоченный порядок обхода `Map` в сериализуемой
  полезной нагрузке) нарушают этот инвариант.
- **`AuthenticatedFirst`** — аутентификация завершается до обработки
  любого байта полезной нагрузки. В средстве проверки антипаттернов ядра
  (`verum_kernel::arch_anti_pattern`) сетевая граница, опускающая
  `AuthenticatedFirst`, вызывает
  [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014),
  а нарушенная запись инварианта вызывает
  [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012).
  (Сегодня эти три проверки границ — `AP-012`, `AP-013`, `AP-014` —
  проверяются через `arch_probe` и модульные тесты ядра; `phase_ats_v`
  и `verum audit --arch-corpus` ещё не заполняют свои входные данные
  `DiagnosticContext` при обходе тел функций.)
- **`BackpressureHonoured`** — исходящая запись соблюдает сигналы
  управления потоком без неограниченных очередей; нарушение вызывает
  `AP-012 InvariantViolation`.
- **`CustomInvariant(name)`** — специфический для проекта именованный
  инвариант, разрешаемый на этапе аудита.

## 4. `WireEncoding` — как уложены байты {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Пять кодировок (зеркально отражённые на стороне ядра как `VerumNative`,
`ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack` и
`RawBytes`):

- **`VerumNative`** — каноническое двоичное кодирование Verum; вариант
  по умолчанию для внутреннего трафика Verum.
- **`ProtoBuf(schema_path)`** — Protocol Buffers со ссылкой на путь к
  схеме `.proto`.
- **`JsonEncoding(schema_url)`** — JSON со ссылкой на URL или
  спецификацию JSON Schema.
- **`MsgPack`** — кодирование MessagePack.
- **`RawBytes`** — непрозрачные байты; помечается проверкой, если не
  обосновано явно.

Сетевое кодирование взаимодействует с `BoundaryInvariant`:
`VerumNative` напрямую поддерживает детерминированную сериализацию,
тогда как `JsonEncoding` требует явного шага канонизации (например,
сортировки ключей) для соблюдения `DeterministicSerialisation`.

## 5. `BoundaryPhysicalLayer` — где проходит граница {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Четыре физических уровня (на стороне ядра четвёртый вариант называется
`BoundaryPhysicalLayer::Network`):

- **`Intracrate`** — внутри одной единицы компиляции Verum. Пересечение
  границы — это прямой вызов.
- **`Intracess`** — внутри одного процесса ОС, между `cog` или потоками
  (например, через каналы).
- **`Ipc`** — между двумя процессами ОС на одном хосте (доменные сокеты
  Unix, разделяемая память или каналы `pipe`).
- **`NetworkLayer`** — между хостами по сетевому протоколу (TCP, UDP,
  TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP). Сетевые границы требуют
  `BoundaryInvariant.AuthenticatedFirst` (`AP-014`).

Физический уровень ограничивает, какие `WireEncoding` и
`BoundaryInvariant` уместны. Границы `Intracrate` обычно используют
`VerumNative` и `AllOrNothing`; границы `NetworkLayer` требуют явной
сериализации, аутентификации и дисциплины обратного давления
(backpressure).

## 6. Поле `Shape.preserves` {#6-the-shape-preserves-field}

В `@arch_module(...)` модуль `cog` объявляет граничные инварианты,
которые сохраняет его публичная поверхность, через поле `preserves`:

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

Поле `preserves` является проверяемым утверждением об инвариантах на
`ModuleShape` (в ядре `Shape.preserves`). Полные записи `Boundary`
(включая `messages_in`, `messages_out`, `capability_handoff`,
`wire_encoding` и `physical_layer`) живут в
`core.architecture.types.Boundary` и питают проверки границ в
`DiagnosticContext` ядра (`boundary_invariant_status`,
`dangling_message_types` и `network_boundaries_without_auth`).

## 7. Проверка границы в действии {#7-the-boundary-check-in-action}

Разобранный пример контракта `AP-012 InvariantViolation`,
обеспечиваемого `verum_kernel::arch_anti_pattern` (обратите внимание, что
`phase_ats_v` и `verum audit --arch-corpus` ещё не заполняют
`boundary_invariant_status` при обходе тел — сегодня этот предикат
проверяется через `arch_probe` и модульные тесты ядра). `cog` объявляет
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // чтение тела до аутентификации
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // проверка auth ПОСЛЕ чтения
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Инспекция обработчика показывает доступ к полезной нагрузке до аутентификации:

1. `log.info(f"received: {req.body}")` обращается к `req.body` до
   завершения аутентификации.
2. `validate_auth(auth)` выполняется только после этого.

Форма диагностики (`AP-012 InvariantViolation`, использующая `help:` для
предлагаемого исправления):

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

Исправленный код:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // теперь после аутентификации
    process(req)
}
```

## 8. Передача возможностей через границу {#8-capability-transfer-across-the-boundary}

Возможность, пересекающая границу как значение, фиксируется в слоте
`Boundary.capability_handoff` и сопоставляется с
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

Передачи через границы и при композиции охраняются тремя различными
антипаттернами:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)
  срабатывает, когда сообщение, пересекающее границу, отсутствует в
  `messages_in` / `messages_out`.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
  срабатывает, когда скомпонованный смежный модуль требует возможность,
  отсутствующую в `exposes` поставщика.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
  срабатывает, когда многошаговая цепочка композиции
  (`chain_length >= 2`) повышает привилегии сверх объявленной области
  вызывающей стороны.

## 9. Межформатные границы {#9-cross-format-boundaries}

Когда два `cog` общаются через разные значения `WireEncoding` (например,
`WireEncoding.VerumNative` внутри сервиса и
`WireEncoding.ProtoBuf("api_v1.proto")` на внешней границе), каждая
сторона моделирует свой край типизированной записью `Boundary` и
помещает преобразование в явный модуль трансляции границ:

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

Явное задание сетевого кодирования в `Boundary` делает фиксацию версии
схемы и обязательства `AuthenticatedFirst` доступными для аудита без
введения специального синтаксиса.

## 10. Машиночитаемое представление границы {#10-machine-readable-boundary-rendering}

Как и любой другой примитив, `Boundary` чисто сериализуется для отчётов
и хроник аудита:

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

Это архитектурный тип границы `cog`, представленный в машиночитаемом
виде.

## 11. Перекрёстные ссылки {#11-cross-references}

- [Примитив Capability](./capability.md) — что проходит *через* слот
  `capability_handoff` границы.
- [Примитив Composition](./composition.md) — как границы компонуются
  между `cog`.
- [Shape](./shape.md) — агрегатный носитель (`preserves`).
- [Антипаттерн AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [Антипаттерн AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [Антипаттерн AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [Антипаттерн AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [Антипаттерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Три ортогональные оси](../orthogonality.md) — возможность против
  свойства и контекста.
