---
sidebar_position: 2
title: "Capability — 일급(first-class) 가능성"
description: "Capability 프리미티브: 모든 아키텍처 권한은 하나의 값이며, 합성에 걸쳐 보존되고, 컨텍스트 시스템과 직교합니다."
slug: "/ko/docs/architecture-types/primitives/capability"
locale: "ko"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — 일급(first-class) 가능성 {#capability-first-class-possibility}

**Capability**는 일급(first-class) 아키텍처 권한입니다. 이는 `Capability` 타입의 값으로, 명시적으로 선언되며 cog 합성 전반에 걸쳐 보존되고 컴파일 타임에 검사됩니다. Capability는 *"이 cog는 무엇을 할 수 있는가?"*라는 질문에 답합니다. *"런타임에 어떤 프로바이더가 연결되어야 하는가"*([컨텍스트 시스템](../../language/context-system.md))나 *"본문이 어떤 계산 속성을 지니는가"*([계산 속성](../../language/functions.md#purity-and-computational-properties))에 답하는 것이 아닙니다.

이 세 축의 직교성은 [세 가지 직교 축](../orthogonality.md)에 문서화되어 있습니다. 이 페이지에서는 Capability 프리미티브 자체에 집중합니다.

## 1. Capability 타입 {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

아홉 개의 배리언트가 전체 아키텍처 권한 표면을 포괄합니다. 각 배리언트는 감사자가 같은 종류의 두 Capability를 구분할 수 있을 만큼의 페이로드를 담고 있습니다. 예를 들어 `Read(File("./config"))`는 `Read(File("./users"))`와 구별됩니다.

보조 배리언트 타입들은 각 Capability의 *대상(target)*을 기술합니다.

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (라이브러리 이름, 심볼)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // 밀리초 단위 데드라인 기간

public type ExpirationPolicy is
    | AtUnixTime(Int)        // Unix 에포크 초
    | AfterDuration(Int)     // 밀리초 단위 기간
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

12개의 `NetProtocol` 배리언트는 ATS-V가 아키텍처 계층에서 추적하는 정규 전송 프로토콜 집합을 다룹니다. HTTP 계열은 배포된 구성에 대한 감사 검사가 서로 다르기 때문에 `Http`(HTTP/1.x)를 `Http2` 및 `Http3`와 구분합니다. `Http2`는 Rapid-Reset CVE-2023-44487 공격 표면을 지니며, `Http3`는 QUIC 전송 고려 사항을 도입하고, `Http`(1.x)는 고유한 운영 프로필을 가집니다. `WebSocket`, `Mqtt`, `Amqp` 배리언트는 방향 의미론이 일반적으로 `Bidirectional`인 양방향 메시지 큐 스타일 프로토콜을 다룹니다.

## 2. 두 슬롯 — `exposes` 대 `requires` {#2-the-two-slots-exposes-vs-requires}

cog의 `Shape`는 독립적으로 작성되는 두 가지 제약을 지닙니다.

- **`requires`**는 컴포넌트가 요구하는 Capability를 제한합니다. 컴파일러는 추론된 본문 사용을 이 제약과 비교합니다. 명시적 요구 사항 외부에서 인식된 사용은 `AP-001 CapabilityEscalation`에 해당합니다.
- **`exposes`**는 합성을 위해 다른 컴포넌트에 제공되는 Capability를 기술합니다. 이는 본문에 추가 권한을 부여하지 않으며, 본문 사용 추론만으로는 이 제공 표면을 검증하지 못합니다.

생략된 필드는 해당 표면에 대해 어떤 제약도 부과하지 않습니다. 명시적인 빈 리스트는 해당 표면을 비어 있도록 제약합니다. `foundation`이나 `lifecycle` 같은 메타데이터는 `requires: []`를 암시하지 않습니다. Capability 선언은 런타임 컨텍스트 프로바이더를 설치하지 않으며, 이는 [컨텍스트 시스템](../../language/context-system.md)에서 `provide`와 `using`의 역할입니다.

## 3. 합성에 걸친 Capability 보존 {#3-capability-conservation-across-composition}

구조적 합성 검사는 소비자의 요구 사항을 제공자의 노출된 Capability와 비교합니다. 이는 제공된 아키텍처 값을 검사할 뿐, 그 자체로 구현이 해당 Capability를 실제로 제공하는지, 런타임 프로바이더가 설치되어 있는지, 또는 컴포넌트를 교체해도 동작과 리소스 소유권이 보존되는지 증명하지는 않습니다.

컴파일러 Capability 추론은 해석된 호출을 통해 사실을 별도로 전파합니다. 헬퍼를 비공개(private)로 만들어도 해당 헬퍼가 요구하는 Capability는 제거되지 않습니다. 미해석 호출과 열린 행(open row)은 질의에 계속 표시되며, 불완전한 그래프로부터 그 부재를 추론할 수 없습니다. 건전한 구현 대응(implementation-correspondence) 주장을 위해서는 선택된 코드, 구성, 그리고 경계 계약에 대한 증거도 필요합니다.

## 4. 편의 생성자 {#4-ergonomic-constructors}

`Capability`, `Boundary`, 또는 `ModuleShape` 값을 프로그래밍 방식으로 생성하는 Verum 코드(예: Verum 측 감사 헬퍼, 테스트 픽스처, 또는 Shape 빌더)에서 `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`를 반복해서 작성하는 것은 번거롭습니다. 표준 라이브러리는 정규 `Capability` 배리언트를 직접 반환하는 13개의 **편의 Capability 빌더(ergonomic capability builders)**와 2개의 **`ExpirationPolicy` 빌더**를 [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)에서 제공합니다.

:::note{title="어트리뷰트 문법 대 라이브러리 빌더"}
`@arch_module(requires: [...], exposes: [...])` 어트리뷰트에서 커널 파서(`verum_kernel::arch_parse::parse_capability`)는 AST로부터 **정규 `Capability.<Variant>(...)` 생성자 형식**을 직접 파싱합니다. `@arch_module(...)` 애너테이션 내부에서는 정규 생성자를 사용하고, 라이브러리 수준에서 `Capability` 값을 생성하는 Verum 코드에서는 `capability_*` 함수를 사용하십시오.
:::

### 4.1 네트워크 Capability 빌더 {#4-1-network-capability-builders}

| 빌더 | 동등한 정규 형식 | 용도 |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 인바운드 (레거시 클라이언트) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 인바운드 (브라우저 + 최신 CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 인바운드 (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | 아웃바운드 HTTP (모든 버전, 추상) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC 서버 |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket 서버 |

### 4.2 영속성 Capability 빌더 {#4-2-persistence-capability-builders}

| 빌더 | 동등한 정규 형식 | 용도 |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL 연결 (예: `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | 파일 시스템 / 오브젝트 스토어 URI (예: `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka / NATS / Redis-Streams 토픽 |

### 4.3 Spawn Capability 빌더 {#4-3-spawn-capability-builders}

| 빌더 | 동등한 정규 형식 | 용도 |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | 구조적 동시성 spawn (정규 기본값) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | 운영자가 종료를 제어하는 장기 실행 데몬 |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | 명시적 데드라인 워커 |

### 4.4 시간 제한 Capability 빌더 {#4-4-time-bound-capability-builders}

| 빌더 | 동등한 정규 형식 | 용도 |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | 타입이 지정된 기간 후 만료되는 Capability (세션, 서명된 URL 임대) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | `Capability.TimeBound(...)`와 함께 직접 사용하기 위한 기저 `ExpirationPolicy` 형식 |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | 절대 데드라인을 위한 기저 `ExpirationPolicy` 형식 |

### 4.5 어트리뷰트 선언 대 라이브러리 생성 {#4-5-attribute-declaration-vs-library-construction}

`@arch_module(...)`에서 **정규** 배리언트 생성자를 사용하는 모듈 선언(`arch_parse`에 의해 직접 파싱됨):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

`core.architecture.types`의 편의 빌더를 사용하여 **Verum 라이브러리 코드**에서 정확히 동일한 Capability 리스트를 생성하는 예:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

두 방식 모두 정확히 동일한 정규 `Capability` 배리언트 값을 생성합니다. 교차 측 핀 스위트([cross-side-pin](../cross-side-pin.md), `pin_capability_variants_aligned` 경유)는 `core/architecture/types.vr`과 `verum_kernel` 사이에서 아홉 개의 `Capability` 배리언트, `capability_tag`, 그리고 `CapabilitySchema`를 고정하며, 13개의 `capability_*` 및 2개의 `expiration_*` 헬퍼 빌더는 해당 배리언트 위에 직접 구축된 순수 Verum 편의 생성자입니다.

### 4.6 정규 배리언트를 직접 사용하는 경우 {#4-6-when-to-use-canonical-variants-directly}

세 가지 상황에서는 정규 생성자가 필요하거나 더 적합합니다.

1. **`@arch_module(...)` 어트리뷰트**: 커널 어트리뷰트 파서는 정규 `Capability.<Variant>(...)` 생성자 형식을 직접 매칭합니다.
2. **패턴 매칭**: `exposes`나 `requires`를 순회하는 감사 소비자는 `Capability.Read(...)`, `Capability.Network(...)` 등에 대해 매칭합니다.
3. **비정형 Shape**: `Capability.Network(NetProtocol.Mqtt, NetDirection.Bidirectional)`에는 빌더가 없으며, 정규 생성자가 전체 `NetProtocol × NetDirection` 공간을 포괄합니다.

## 5. 행 기반(row-based) Capability 추론 {#5-row-based-capability-inference}

컴파일러는 행 기반 추이적 분석(`verum_kernel::arch_capability_inference` 및 `phase_ats_v`)을 통해 함수 본문으로부터 요구되는 Capability를 추론합니다.

- `canonical_ontology()`에 등록된 경로(예: `core.io.fs.read_file`, `core.net.tcp.connect`, `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)에 대한 직접 호출은 `computed` Capability 원자를 생성합니다.
- 호출 간선은 로컬 헬퍼(상호 재귀 SCC 포함)와 세션 내 이전에 컴파일된 모듈을 가로질러 요약을 추이적으로 전파합니다.
- 프로토콜 매개변수를 통한 호출은 프로토콜의 `@max_shape(...)` 상한을 `cited` 사실로 기여하며, 미해석 피호출자와 열린 콜백 행은 추측하지 않고 명시적으로 드러냅니다.

모듈이 `@arch_module(requires: [...])`를 작성했을 때, 해당 고정(pin) 범위를 벗어난 추론된 Capability가 있으면 `ATS-V-AP-001 CapabilityEscalation`이 발생합니다. 추론된 표면, 작성된 고정, 권한 상승, 사문화된 권한(dead rights), 미해석 호출은 다음 명령으로 직접 검사할 수 있습니다.

```bash
verum arch query --at src/avatar_store.vr --json
```

전체 질의 계약은 [ATS-V-2 추론 우선 아키텍처](../ats-v2-direction.md#what-ships-today)를 참조하십시오.

## 6. `consumes` 필드 {#6-the-consumes-field}

`ModuleShape`에서 `exposes` 및 `requires`와 나란히 위치하는 `consumes: List<Text>`는 cog가 소비하는 유한 리소스(예: 엔트로피 또는 연산 예산)를 선언합니다.

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

`requires`가 cog 본문에 허용되는 Capability를 나열하는 반면, `consumes`는 명시적인 소비 항목을 추적합니다. 다운스트림 회계(`AT-5` 종결 `kernel_arch_consumes_format_check`)에 자유 형식 문자열이 주입되는 것을 방지하기 위해 모든 항목은 반드시 다음 정규 문법과 일치해야 합니다.

```text
<resource_kind>/<positive_int> <unit>
```

여기서 `<unit>`은 `{bytes, ops, ms, ns}` 중 하나입니다. 형식이 잘못된 항목은 `Error` 심각도로 [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)를 발생시킵니다.

| 예제 항목 | 의미 |
|---------------|---------|
| `"randomness/16384 bytes"` | 암호학적 무작위성 16,384바이트 |
| `"compute/1000000 ops"` | 유한 연산 1,000,000회 |
| `"deadline/50 ms"` | 데드라인 예산 50밀리초 |
| `"timer/500 ns"` | 타이머 예산 500나노초 |

## 7. Capability — 속성 — 컨텍스트: 직교성 {#7-capability-property-context-the-orthogonality}

흔한 오해로 "Capability는 부수 효과와 같으며 단지 아키텍처적으로 적었을 뿐이다"라는 생각이 있습니다. 그렇지 않습니다. 이 세 개념은 *직교(orthogonal)*하며 서로 다른 역할을 수행합니다.

| 축 | 위치 | 검사 시점 | 비용 |
|------|----------------|-------------------|------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | 컴파일 타임 아키텍처 | 0 ns |
| **Property** | `fn f(...) -> T {...}`가 `PropertySet`(`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …)을 지님 | 컴파일 타임 함수 타입 | 0 ns |
| **Context** | `fn`의 `using [Database, Logger]` 절 | 컴파일 타임 DI 시그니처, 런타임 조회 | ~5–30 ns 조회 |

함수는 다음 세 가지를 동시에 가질 수 있습니다.

- `requires`가 `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`를 허용하는 cog에 속함.
- 계산 속성 `{Async, Fallible, IO}`를 지님(본문이 실제로 실패할 수 있는 비동기 I/O를 수행함).
- 컨텍스트 `using [Logger, MetricsSink]`를 요구함(런타임이 이러한 프로바이더를 제공해야 함).

세 축 각각은 서로 다른 측면을 다룹니다.

- 본문이 소속 cog의 작성된 `requires` 고정 범위를 벗어나 네트워크 I/O를 수행하는 함수는 `ATS-V-AP-001 CapabilityEscalation`입니다.
- 본문이 I/O를 수행하는 `pure fn`은 계산 속성 오류(`E503`, ATS-V가 아닌 타입 검사에서 포착)입니다.
- 호출 지점에서 `Logger`를 `provide`하지 않는 `using [Logger]` 함수는 컨텍스트 해석 오류(`E600`, ATS-V가 아닌 컨텍스트 시스템에서 포착)입니다.

전체 논의는 [세 가지 직교 축](../orthogonality.md)을 참조하십시오.

## 8. 부분구조적 수량(substructural quantity) {#8-substructural-quantity}

Capability의 다중성(multiplicity) — 즉 바인딩이 소거되는지, 정확히 한 번 사용되는지, 또는 자유롭게 사용되는지 — 은 `Capability` 배리언트 내부에 표현되지 *않습니다*. Verum은 `@quantity(0 | 1 | omega)`를 통해 바인딩에 양적 타입 이론(Quantitative Type Theory, QTT) 규율을 적용합니다.

| 수량 | 의미 |
|----------|---------|
| `0` | 소거됨(erased) — 컴파일 타임 / 증명 전용 바인딩, 런타임 사용 0회 |
| `1` | 선형(linear) — 바인딩을 정확히 한 번 사용해야 함 |
| `omega` | 무제한(unrestricted) — 바인딩을 자유롭게 사용할 수 있음(기본값) |

Capability *바인딩*은 해당 바인딩 위치의 수량 규율을 상속합니다. 정확히 한 번만 행사할 수 있는 선형 Capability는 `@quantity(1)` 아래에 바인딩됩니다(위반은 커널 테스트/프로브를 통해 실행되며 아직 `PhaseInputs`나 `verum audit --arch-corpus`에 연결되지 않은 `verum_kernel::arch_anti_pattern`의 `AP-002 CapabilityLeak` 및 `AP-016 CapabilityDuplication`에 해당합니다). `Capability` *타입* 자체는 작게 유지되며(아홉 개 배리언트) 다중성은 기존의 부분구조적(substructural) 표면에 위임합니다.

## 9. Capability와 컨텍스트 시스템 — 둘의 연결 {#9-capability-and-the-context-system-bridging-the-two}

컨텍스트 시스템(`using [Database, Logger]`)은 Verum의 런타임 DI 메커니즘이고, Capability 프리미티브는 Verum의 컴파일 타임 아키텍처 메커니즘입니다. 두 메커니즘은 비대칭적으로 협력합니다.

```text
context    →  capability  : using [Database, Logger]는 requires에 해당 리소스를 고정하는 근거가 됨
capability ↛  context     : Capability 선언은 런타임 프로바이더를 설치하거나 암시하지 않음
```

함수가 `Database`와 `Logger`에 의존하는 cog는 `@arch_module(requires: [...])`에 `Capability.Read(ResourceTag.Database("main"))` 및 `Capability.Read(ResourceTag.Logger)`와 같은 상응하는 아키텍처 고정을 기록하며, 호출 지점은 `provide`로 런타임 구현을 공급합니다. Capability 선언은 절대 런타임 프로바이더를 합성하지 않으며, 런타임 `provide` 블록도 cog의 작성된 `@arch_module(requires: [...])` 고정을 절대 확장하지 않습니다.

## 10. 사용자 정의 Capability {#10-custom-capabilities}

내장된 8개 배리언트 외의 Capability 태그가 필요한 코드베이스는 Verum 측에서 `Capability.CustomCapability(Text)`를 사용하고(`@arch_module(...)` 내부에서는 `Capability.Custom("tag")`) 사용합니다.

공격 벡터 `AT-1`(`core.architecture.anti_patterns`의 `kernel_arch_capability_ontology_check`)을 차단하기 위해, 사용자 정의 Capability 태그는 검증되지 않은 임의의 문자열이 **아닙니다**. `@arch_module(...)` 선언에 사용되는 모든 사용자 정의 태그는 반드시 정규 Capability 온톨로지(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`) 또는 코퍼스로 확장된 레지스트리에 등록되어야 합니다. 기준(baseline)으로 등록된 7개의 사용자 정의 태그는 다음과 같습니다.

- `"logger"`, `"metrics"`, `"tracing"` (관측 가능성)
- `"config_read"`, `"config_admin"` (구성; `config_admin`은 `transfers_privilege: true`를 설정함)
- `"supervisor_spawn"` (구조적 동시성 감독)
- `"kernel_intrinsic"` (커널 방전 호출; `transfers_privilege: true`)

등록되지 않은 사용자 정의 태그는 검사되지 않은 권한으로 조용히 통과하지 않고 ATS-V 단계에서 거부됩니다.

## 11. 실전 예제 — Capability 흐름 {#11-worked-example-capability-flow}

3개의 cog로 구성된 스택을 살펴보겠습니다.

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP 경계)             (Avatar 로직)              (S3 와이어 호출)
```

아키텍처 Shape는 다음과 같습니다.

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // 참고: Network를 노출하지 않음 — s3_client를 캡슐화합니다
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

아키텍처 검사는 다음을 확인합니다.

1. `storage.s3_client`는 `requires`에 아웃바운드 TCP를 고정하고 `exposes`에 이를 제공합니다.
2. `app.avatar_store`는 `storage.s3_client`(`exposes`가 아웃바운드 TCP 요구 사항을 충족함)와 합성되며, `Network`를 다시 노출하지 않고 상위 호출자에게 데이터베이스 읽기/쓰기만 노출합니다.
3. `app.web_handler`는 `app.avatar_store`(`exposes`가 `web_handler`의 데이터베이스 요구 사항을 충족함)와 합성되며 인바운드 HTTP를 노출합니다.

감사자는 세 개의 Shape를 읽고 스택 전반에 걸쳐 의도된 Capability 캡슐화를 확인할 수 있으며, `verum arch query`는 작성된 `requires` 고정에 대해 각 cog의 본문을 검증합니다.

## 12. Capability와 보안 경계 {#12-capability-and-security-boundaries}

ATS-V Capability는 샌드박스가 아니라 *아키텍처적* 규율입니다. 이는 감사자에게 *프로그램이 무엇을 할 수 있는지* 알려주지만, 그 자체만으로 악의적인 cog가 시스템 콜 계층에 도달하는 것을 막지는 못합니다. 런타임 샌드박싱에 대해서는 동일한 Capability 어휘 아래에서 런타임 레이블 흐름 제어를 구현하는 [security/regions](../../stdlib/security/regions.md) 및 [security/labels](../../stdlib/security/labels.md)를 참조하십시오.

아키텍처 Capability와 런타임 리전은 서로 협력합니다. `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`를 선언하고 런타임에 네트워크 접근을 제거하는 리전 내부에서 실행되는 cog는 아키텍처적으로는 올바르게 타입이 지정되지만 런타임 검사에는 *걸리게 됩니다*. 두 계층은 독립적인 품질 게이트입니다.

## 13. 상호 참조 {#13-cross-references}

- [세 가지 직교 축](../orthogonality.md) — Capability / Property / Context.
- [Boundary](./boundary.md) — cog 경계를 넘나드는 요소.
- [Shape](./shape.md) — 집계 운반체(aggregate carrier).
- [ATS-V-2 추론 우선 아키텍처](../ats-v2-direction.md) — 행 기반 Capability 추론 및 `verum arch query`.
- [안티패턴 AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [안티패턴 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [컨텍스트 시스템](../../language/context-system.md) — 의존성을 프로바이더로 노출하는 런타임 DI 메커니즘.
- [함수 — 순수성과 계산 속성](../../language/functions.md#purity-and-computational-properties) — 함수 수준의 계산 속성 시스템.
- [보안 Capability](../../stdlib/security/capabilities.md) — 런타임 레이블 흐름 강제.
