---
sidebar_position: 3
title: "Boundary — типизированный межмодульный трафик"
description: "Примитив Boundary: каждое сообщение, пересекающее границу cog, проходит через типизированную дисциплину видов сообщений, инвариантов, сетевого кодирования и физического уровня."
slug: "/ru/docs/architecture-types/primitives/boundary"
locale: "ru"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "997d1f596cb042a5"
---

# Boundary — типизированный межмодульный трафик {#boundary-typed-cross-cog-traffic}

**Граница (boundary)** в ATS-V — это край `cog`: точка, в которой
данные переходят изнутри `cog` наружу (или наоборот). Запись
`Boundary` описывает, *что* пересекает край и *по какой
дисциплине*. Там, где [примитив Capability](./capability.md)
отвечает на вопрос «что этот `cog` может *делать*?», примитив Boundary
отвечает на вопрос «что пересекает *границы* `cog` и как?».

Границы типизированы, проверяются во время компиляции и являются несущими
в антипаттерне [`AP-002 BoundaryViolation`](../anti-patterns/classical.md#ap-002).
Каждая публичная функция, принимающая аргументы извне `cog`
или возвращающая значения наружу, проходит проверку Boundary.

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

Шесть полей, каждое из которых несёт свой аспект
дисциплины пересечения границы.

## 2. `MessageType` — какие виды сообщений пересекают границу {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(name: Text, schema: Text)
    | CapabilityTransfer(cap: Text)
    | ControlFrame(name: Text)
    | RawMessage;
```

Четыре вида:

- **TypedMessage(name, schema)** — значение со стабильной
  схемой (например, `("UserCreated", "user_v3.proto")`). Самый
  частый случай для прикладных сообщений.
- **CapabilityTransfer(cap)** — возможность, передаваемая через
  границу. Возможности, пересекающие границу, отслеживаются
  отдельно от данных; хроника аудита передач возможностей
  доступна для перечисления через `verum audit --arch-discharges`.
- **ControlFrame(name)** — кадры уровня протокола (рукопожатие,
  подтверждение, heartbeat), которые не несут полезной нагрузки, но
  участвуют в протоколе.
- **RawMessage** — непрозрачные байты; используется для внешних протоколов,
  схема которых неизвестна верификатору.

Граница `Boundary`, перечисляющая `RawMessage` в своём `messages_in`,
говорит «я принимаю непрозрачные байты» и отказывается от более строгой проверки
этих сообщений.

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

- **AllOrNothing** — атомарность: либо сообщение пересекает границу
  целиком, либо не пересекает вовсе. Компилятор отклоняет частичное
  чтение входящих сообщений и частичную запись исходящих
  сообщений.
- **DeterministicSerialisation** — одно и то же значение каждый раз
  сериализуется в одни и те же байты. Компилятор отклоняет неканонические
  кодировки (например, порядок обхода `HashMap` в сериализуемой
  полезной нагрузке).
- **AuthenticatedFirst** — первый обрабатываемый байт должен
  участвовать в аутентификации. Тело функции, читающее
  байты полезной нагрузки до завершения рукопожатия аутентификации,
  вызывает `AP-002 BoundaryViolation`.
- **BackpressureHonoured** — функция соблюдает сигналы управления
  потоком; тело, выполняющее исходящую запись без проверки
  флага обратного давления (back-pressure) получателя, вызывает `AP-002`.
- **CustomInvariant(name)** — специфический для проекта инвариант;
  разрядка этого инварианта является ответственностью проекта.

## 4. `WireEncoding` — как уложены байты {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

Пять кодировок:

- **VerumNative** — каноническое двоичное кодирование Verum.
  Вариант по умолчанию для внутреннего трафика Verum.
- **ProtoBuf(schema)** — Google Protocol Buffers с указанной
  схемой. Верификатор читает схему и подтверждает, что типы
  сообщений `cog` согласованы со схемой.
- **JsonEncoding(schema)** — JSON с JSON-Schema или
  объявлением TypeScript. Та же проверка схемы, что и для ProtoBuf.
- **MsgPack** — каноническое кодирование MessagePack.
- **RawBytes** — непрозрачные байты; верификатор не проверяет
  согласованность со схемой.

Сетевое кодирование влияет на то, какие `BoundaryInvariant` являются
допустимыми. Кодировка `VerumNative` удовлетворяет
`DeterministicSerialisation` по построению; `JsonEncoding` —
нет (порядок ключей объекта определяется реализацией) без
явного шага канонизации.

## 5. `BoundaryPhysicalLayer` — где проходит граница {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

Четыре физических уровня:

- **Intracrate** — граница находится внутри одной единицы компиляции
  Verum. Пересечение границы — это вызов функции.
- **Intracess** — граница находится внутри одного процесса ОС,
  потенциально между потоками. Пересечение границы может
  включать операцию с каналом.
- **Ipc** — граница соединяет два процесса ОС на одном хосте.
  Пересечение включает доменные сокеты Unix, разделяемую память или
  аналогичные механизмы.
- **NetworkLayer** — граница соединяет разные хосты. Пересечение
  включает вызов TCP / UDP / Unix-сокета / TLS / QUIC / HTTP / gRPC.

Физический уровень ограничивает, какие `WireEncoding` и
`BoundaryInvariant` имеют смысл. Границы `Intracrate`
обычно используют `VerumNative` и `AllOrNothing`; границы
`NetworkLayer` обычно используют формат сериализации и явное
обратное давление (back-pressure).

## 6. Поле `Shape.preserves` {#6-the-shape-preserves-field}

Аннотация `@arch_module(...)` для `cog` не объявляет полную
запись `Boundary` явно. Вместо этого она объявляет
*инварианты*, которые сохраняет публичная поверхность `cog`:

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

Компилятор синтезирует полную запись `Boundary` из сигнатур
публичных функций `cog` (типов сообщений), общепроектной конфигурации
сетевого кодирования и физического уровня `cog`. Поле
`preserves` является *проверяемым утверждением* — инвариантами,
которые публичные функции обязаны соблюдать.

## 7. Проверка границы в действии {#7-the-boundary-check-in-action}

Разобранный пример с диагностикой. `cog` объявляет
`AuthenticatedFirst`:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // <-- чтение тела
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // <-- проверка auth ПОСЛЕ чтения
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

Компилятор обходит тело по порядку:

1. `log.info(f"received: {req.body}")` — читает `req.body`.
   Компилятор фиксирует это как первое обращение к содержимому
   входящего сообщения.
2. `validate_auth(auth)` — должен был быть аутентификатором. Но
   компилятор уже зарегистрировал чтение содержимого на шаге 1.

Диагностика:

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

Проверка границы обходит тела функций в порядке исходного кода;
диагностика указывает на *первую* операцию, нарушающую
инвариант, что обычно проще всего исправить.

## 8. Передача возможностей через границу {#8-capability-transfer-across-the-boundary}

Возможности разрешено пересекать границу явно через слот
`capability_handoff`. Этот слот делает передачу типизированным
событием:

```verum
@arch_module(
    preserves: [BoundaryInvariant.AllOrNothing],
    // неявно: capability_handoff перечисляет каждую Capability,
    // появляющуюся в сигнатурах публичных функций, как MessageType.CapabilityTransfer
)
module my_app.session_factory;

public fn create_session(...) -> SessionToken {
    SessionToken { capability: Capability.Read(ResourceTag.Database("user_data")) }
}
```

Компилятор читает возвращаемый тип функции, находит значение
`Capability` и добавляет соответствующий
`CapabilityTransfer` в эффективный `messages_out` для `cog`.
Хроника аудита регистрирует каждую передачу возможности.

[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
срабатывает, когда возможность *стирается* при прохождении через
неразмеченную границу — `messages_out` для `cog` не перечисляет
соответствующий `CapabilityTransfer`, но тело возвращает
значение `Capability`. Компилятор обнаруживает этот пропуск.

## 9. Межформатные границы — атрибут моста {#9-cross-format-boundaries-the-bridge-attribute}

Когда два `cog` используют разные `WireEncoding`, их композиция
требует явного моста:

```verum
@arch_module(wire_encoding: WireEncoding.VerumNative)
module my_app.internal;

@arch_module(wire_encoding: WireEncoding.ProtoBuf("api_v1.proto"))
module my_app.external;

@bridge_encoding(from: WireEncoding.VerumNative,
                 to:   WireEncoding.ProtoBuf("api_v1.proto"))
public fn translate(internal: InternalMsg) -> ExternalMsg;
```

Функция-мост сама является архитектурным артефактом и
подлежит аудиту как цитирование в реестре `--framework-axioms`.

## 10. Представление границы на уровне `[I]` {#10-the-boundary-s-i-rendering}

Как и любой другой примитив, `Boundary` отражается в хронике
аудита. Граница `Boundary` для `cog` отображается как:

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

Это архитектурный тип границы `cog`, представленный в
машиночитаемом виде.

## 11. Перекрёстные ссылки {#11-cross-references}

- [Примитив Capability](./capability.md) — что проходит *через*
  слот `capability_handoff` границы.
- [Примитив Composition](./composition.md) — как границы
  компонуются между `cog`.
- [Shape](./shape.md) — агрегатный носитель.
- [Антипаттерн AP-002 BoundaryViolation](../anti-patterns/classical.md#ap-002).
- [Антипаттерн AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [Три ортогональные оси](../orthogonality.md) — граница против
  свойства и контекста.
