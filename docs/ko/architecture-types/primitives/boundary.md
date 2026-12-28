---
sidebar_position: 3
title: "Boundary — 타입화된 교차 cog 트래픽"
description: "Boundary 프리미티브: cog 경계를 넘는 모든 메시지는 메시지 종류, 불변량, 와이어 인코딩, 물리 계층으로 구성된 타입화된 규율을 통과합니다."
slug: "/ko/docs/architecture-types/primitives/boundary"
locale: "ko"
canonicalId: "architecture-types/primitives/boundary"
canonicalSha256: "ac4162aa954df659"
---

# Boundary — 타입화된 교차 cog 트래픽 {#boundary-typed-cross-cog-traffic}

ATS-V에서 **경계(boundary)**는 cog의 가장자리, 즉 데이터가 cog 내부에서 외부로(또는 그 반대로) 건너가는 지점입니다. `Boundary` 레코드는 경계를 *무엇이* 건너며 *어떤 규율 아래에서* 건너는지를 기술합니다. [Capability 프리미티브](./capability.md)가 "이 cog는 무엇을 *할 수 있는가*?"에 답한다면, Boundary 프리미티브는 "cog의 *가장자리*를 무엇이, 어떻게 건너는가?"에 답합니다.

경계는 온톨로지 안티패턴 대역을 통해 타입화되고 검사됩니다: [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)(선언된 `preserves` 불변량이 지켜지지 않음), [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)(선언되지 않은 교차 모듈 메시지 타입), 그리고 [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)(`AuthenticatedFirst`가 없는 네트워크 경계).

## 1. Boundary 레코드 {#1-the-boundary-record}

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

`core.architecture.types.Boundary`(`verum_kernel::arch::Boundary`를 미러링함)의 여섯 필드는 각각 교차 경계 규율의 서로 다른 측면을 담고 있습니다.

## 2. `MessageType` — 어떤 종류의 메시지가 건너가는가 {#2-messagetype-what-kinds-of-message-cross}

```verum
public type MessageType is
    | TypedMessage(Text, Text)
    | CapabilityTransfer(Text)
    | ControlFrame(Text)
    | RawMessage;
```

네 가지 배리언트(커널 측에서는 `Typed { name, schema_hash }`, `CapabilityTransfer { capability_tag }`, `Control { kind }`, `Raw`로 미러링됨):

- **`TypedMessage(name, schema_hash)`** — 안정적인 이름과 스키마 식별자를 가진 구조화된 값입니다(예: `("UserCreated", "user_v3.proto")`). 애플리케이션 메시지의 표준 사례입니다.
- **`CapabilityTransfer(capability_tag)`** — 경계를 넘어 전달되는 권한입니다. 경계를 건너는 권한은 데이터와 별도로 추적되며 아키텍처 감사에 표출됩니다.
- **`ControlFrame(kind)`** — 프로토콜 내에서 제어 신호를 전달하는 프로토콜 수준 프레임(`ack`, `ping`, 핸드셰이크, 하트비트)입니다.
- **`RawMessage`** — 불투명한 바이트열입니다. 검증기가 스키마를 알지 못하는 외부 프로토콜에 사용됩니다.

`messages_in`에 `RawMessage`를 나열한 `Boundary`는 불투명한 바이트열을 허용하며 해당 메시지에 대한 더 엄격한 스키마 검사를 포기합니다. 경계를 가로질러 선언되지 않은 메시지 타입을 송수신하면 [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)이 발생합니다.

## 3. `BoundaryInvariant` — 경계를 넘어 유지되어야 하는 조건 {#3-boundaryinvariant-what-must-hold-across-the-edge}

```verum
public type BoundaryInvariant is
    | AllOrNothing
    | DeterministicSerialisation
    | AuthenticatedFirst
    | BackpressureHonoured
    | CustomInvariant(Text);
```

다섯 가지 표준 불변량:

- **`AllOrNothing`** — 원자적입니다. 전체 메시지가 경계를 건너거나 전혀 건너지 않아야 합니다. 인바운드 메시지의 부분 읽기나 아웃바운드 메시지의 부분 쓰기는 이 불변량을 위반합니다.
- **`DeterministicSerialisation`** — 동일한 값은 매번 동일한 바이트열로 직렬화됩니다. 비표준 인코딩(예: 직렬화된 페이로드에서 순서가 없는 `Map` 순회 순서)은 이 불변량을 위반합니다.
- **`AuthenticatedFirst`** — 페이로드 바이트가 처리되기 전에 인증이 완료됩니다. 커널 안티패턴 검사기(`verum_kernel::arch_anti_pattern`)에서 `AuthenticatedFirst`를 생략한 네트워크 경계는 [`AP-014 UnauthenticatedCrossing`](../anti-patterns/articulation.md#ap-014)을 발생시키며, 실패하는 불변량 항목은 [`AP-012 InvariantViolation`](../anti-patterns/articulation.md#ap-012)을 발생시킵니다. (현재 이 세 가지 경계 검사 — `AP-012`, `AP-013`, `AP-014` — 는 `arch_probe`와 커널 단위 테스트를 통해 실행되며, `phase_ats_v`와 `verum audit --arch-corpus`는 아직 함수 본문 순회로부터 해당 `DiagnosticContext` 입력을 채우지 않습니다.)
- **`BackpressureHonoured`** — 아웃바운드 쓰기가 무제한 큐 없이 흐름 제어 신호를 준수합니다. 이를 위반하면 `AP-012 InvariantViolation`이 발생합니다.
- **`CustomInvariant(name)`** — 감사 시점에 해결되는 프로젝트별 명명된 불변량입니다.

## 4. `WireEncoding` — 바이트가 배치되는 방식 {#4-wireencoding-how-bytes-are-laid-out}

```verum
public type WireEncoding is
    | VerumNative
    | ProtoBuf(Text)
    | JsonEncoding(Text)
    | MsgPack
    | RawBytes;
```

다섯 가지 인코딩(커널 측에서는 `VerumNative`, `ProtoBuf { schema_path }`, `Json { schema_url }`, `MsgPack`, `RawBytes`로 미러링됨):

- **`VerumNative`** — Verum의 표준 이진 인코딩입니다. Verum 내부 트래픽의 기본값입니다.
- **`ProtoBuf(schema_path)`** — `.proto` 스키마 경로를 참조하는 Protocol Buffers입니다.
- **`JsonEncoding(schema_url)`** — JSON Schema URL 또는 명세를 참조하는 JSON입니다.
- **`MsgPack`** — MessagePack 인코딩입니다.
- **`RawBytes`** — 불투명한 바이트열입니다. 명시적으로 정당화되지 않으면 플래그가 지정됩니다.

와이어 인코딩은 `BoundaryInvariant`와 상호작용합니다. `VerumNative`는 결정적 직렬화를 직접 지원하는 반면, `JsonEncoding`은 `DeterministicSerialisation`을 준수하기 위해(키 정렬과 같은) 명시적인 정규화 단계를 필요로 합니다.

## 5. `BoundaryPhysicalLayer` — 경계가 위치하는 곳 {#5-boundaryphysicallayer-where-the-boundary-lives}

```verum
public type BoundaryPhysicalLayer is
    | Intracrate
    | Intracess
    | Ipc
    | NetworkLayer;
```

네 가지 물리 계층(커널 측에서는 네 번째 배리언트의 이름을 `BoundaryPhysicalLayer::Network`로 지정함):

- **`Intracrate`** — 단일 Verum 컴파일 단위 내부입니다. 경계를 건너는 것은 직접 호출입니다.
- **`Intracess`** — 단일 OS 프로세스 내부에서 cog 또는 스레드 간(예: 채널을 통한) 통신입니다.
- **`Ipc`** — 동일 호스트의 두 OS 프로세스 간(Unix 도메인 소켓, 공유 메모리, 또는 파이프) 통신입니다.
- **`NetworkLayer`** — 네트워크 프로토콜(TCP, UDP, TLS, QUIC, HTTP, gRPC, WebSocket, MQTT, AMQP)을 통한 호스트 간 통신입니다. 네트워크 경계에는 `BoundaryInvariant.AuthenticatedFirst`가 필요합니다(`AP-014`).

물리 계층은 어떤 `WireEncoding`과 `BoundaryInvariant`가 적절한지를 제약합니다. `Intracrate` 경계는 일반적으로 `VerumNative`와 `AllOrNothing`을 사용하며, `NetworkLayer` 경계는 명시적 직렬화, 인증, 그리고 배압(backpressure) 규율을 요구합니다.

## 6. `Shape.preserves` 필드 {#6-the-shape-preserves-field}

`@arch_module(...)`에서 cog는 자신의 공개 표면이 보존하는 경계 불변량을 `preserves` 필드를 통해 선언합니다:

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

`preserves` 필드는 `ModuleShape`(커널 `Shape.preserves`)에 실리는 검사 가능한 불변량 주장입니다. (`messages_in`, `messages_out`, `capability_handoff`, `wire_encoding`, `physical_layer`를 포함한) 전체 `Boundary` 레코드는 `core.architecture.types.Boundary`에 위치하며 커널의 `DiagnosticContext` 경계 검사(`boundary_invariant_status`, `dangling_message_types`, `network_boundaries_without_auth`)에 입력됩니다.

## 7. 실제 경계 검사 사례 {#7-the-boundary-check-in-action}

`verum_kernel::arch_anti_pattern`이 강제하는 `AP-012 InvariantViolation` 계약의 실전 예제입니다(`phase_ats_v`와 `verum audit --arch-corpus`는 아직 본문 순회에서 `boundary_invariant_status`를 채우지 않으며, 현재 이 술어는 `arch_probe`와 커널 단위 테스트를 통해 실행됩니다). cog는 `AuthenticatedFirst`를 선언합니다:

```verum
@arch_module(preserves: [BoundaryInvariant.AuthenticatedFirst])
module my_app.api.handler;

public fn handle_request(req: &Request) -> Response {
    log.info(f"received: {req.body}");           // 인증 전에 본문을 읽음
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {                    // 읽기 이후에 인증 검사
        return Response.new(StatusCode.new(401));
    }
    process(req)
}
```

핸들러를 검사하면 인증 이전에 페이로드에 접근하는 것이 드러납니다:

1. `log.info(f"received: {req.body}")`는 인증이 완료되기 전에 `req.body`를 관찰합니다.
2. `validate_auth(auth)`는 그 이후에야 실행됩니다.

진단 형식(`AP-012 InvariantViolation`, 권장 수정 사항에 `help:` 사용):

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

수정된 코드:

```verum
public fn handle_request(req: &Request) -> Response {
    let auth = req.headers.get("Authorization");
    if !validate_auth(auth) {
        return Response.new(StatusCode.new(401));
    }
    log.info(f"received: {req.body}");           // 이제 인증 이후임
    process(req)
}
```

## 8. 경계를 가로지르는 권한 전달 {#8-capability-transfer-across-the-boundary}

값으로서 경계를 건너는 권한은 `Boundary.capability_handoff` 슬롯에 기록되며 `MessageType.CapabilityTransfer(tag)`와 쌍을 이룹니다:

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

세 가지 구별된 안티패턴이 경계와 합성 인계(handoff)를 보호합니다:

- [`AP-013 DanglingMessageType`](../anti-patterns/articulation.md#ap-013)은 경계를 건너는 메시지가 `messages_in` / `messages_out`에 없을 때 발생합니다.
- [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)은 합성된 동료가 제공자의 `exposes`에 없는 권한을 요구할 때 발생합니다.
- [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)은 다중 홉 합성 체인(`chain_length >= 2`)이 호출자의 선언된 범위를 넘어 권한을 상승시킬 때 발생합니다.

## 9. 교차 포맷 경계 {#9-cross-format-boundaries}

두 cog가 서로 다른 `WireEncoding` 값(예: 서비스 내부에서는 `WireEncoding.VerumNative`, 외부 경계에서는 `WireEncoding.ProtoBuf("api_v1.proto")`)을 가로질러 통신할 때, 각 측은 자신의 경계를 타입화된 `Boundary` 레코드로 모델링하고 변환을 명시적 경계 변환 모듈에 배치합니다:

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

`Boundary`에 와이어 인코딩을 명시적으로 유지하면 특수 목적 구문을 도입하지 않고도 스키마 버전 고정과 `AuthenticatedFirst` 의무를 감사 가능하게 만들 수 있습니다.

## 10. 기계 판독 가능한 경계 표현 {#10-machine-readable-boundary-rendering}

다른 모든 프리미티브와 마찬가지로 `Boundary`는 감사 보고서와 연대기를 위해 깔끔하게 직렬화됩니다:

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

이것이 기계 판독 가능하게 만들어진 cog 경계의 아키텍처 타입입니다.

## 11. 상호 참조 {#11-cross-references}

- [Capability 프리미티브](./capability.md) — 경계의 `capability_handoff` 슬롯을 *통과해* 흐르는 대상입니다.
- [Composition 프리미티브](./composition.md) — cog 간에 경계가 합성되는 방식입니다.
- [Shape](./shape.md) — 집계 전달체(`preserves`)입니다.
- [안티패턴 AP-012 InvariantViolation](../anti-patterns/articulation.md#ap-012).
- [안티패턴 AP-013 DanglingMessageType](../anti-patterns/articulation.md#ap-013).
- [안티패턴 AP-014 UnauthenticatedCrossing](../anti-patterns/articulation.md#ap-014).
- [안티패턴 AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
- [안티패턴 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022).
- [세 가지 직교 축](../orthogonality.md) — Capability 대 Property 대 Context.
