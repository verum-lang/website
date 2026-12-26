---
sidebar_position: 10
title: "세 가지 직교 축 — Capability, Property, Context"
description: "Verum이 정적 추적의 독립적인 세 차원을 유지하는 이유, 각 차원이 추적하는 대상, 그리고 이들을 병합하는 것이 왜 범주 오류(category error)인지 설명합니다."
slug: "/ko/docs/architecture-types/orthogonality"
locale: "ko"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# 세 가지 직교 축 — Capability, Property, Context {#three-orthogonal-axes-capability-property-context}

Verum에 대한 흔한 오해가 있습니다. *"Capability, 계산 속성(Property), 컨텍스트 시스템(Context)은 모두 함수가 무엇을 하는지 설명하는데, 결국 같은 것을 세 가지 구문으로 표현한 것 아닌가요?"* 그렇지 않습니다. 이 셋은 **서로 직교(orthogonal)**합니다. 각각은 서로 다른 측면을 추적하고, 서로 다른 단계에서 실행되며, 서로 다른 비용이 들고, 서로 다른 이유로 실패합니다. 이들을 혼동하는 것은 코드베이스를 미묘한 방식으로 불완전하게 명세하게 만드는 범주 오류(category error)입니다.

이 페이지에서는 예제를 통해 Verum이 왜 이 셋을 구별해 유지하는지, 어떻게 협력하는지, 그리고 다른 축이 잡지 못하는 어떤 종류의 버그를 각 축이 잡아내는지 설명합니다.

## 1. 한눈에 보는 세 가지 축 {#1-the-three-axes-at-a-glance}

| 축 | 위치 | 추적 대상 | 단계 | 비용 | 실패 모드 |
|----|------|-----------|------|------|-----------|
| **Capability(권한)** | `@arch_module(exposes: [...], requires: [...])` | cog가 하도록 *허용된* 작업 | 컴파일 타임 아키텍처 | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — 본문이 명시적 `requires` 제약을 넘어서는 권한을 행사함 |
| **Property(계산 속성)** | 함수 타입에 실린 `PropertySet` (`pure fn` 검사) | 함수 *본문*이 실제로 수행하는 작업 | 컴파일 타임 함수 타입 | 0 ns | `E503` — `pure fn`이 `IO`, `Async`, `Mutates`, `FFI`, 또는 `Spawns` 연산을 호출함 |
| **Context(컨텍스트)** | `fn`의 `using [Database, Logger]` 절 | 런타임이 *지금* 주입해야 하는 제공자(provider) | 컴파일 타임 DI 시그니처; 런타임 조회 | ~5–30 ns | `E600` / `E613` — 호출 지점에 `provide`가 누락되었거나 `using [...]`에 선언되지 않은 컨텍스트 사용 |

세 개의 축, 세 개의 단계, 세 개의 실패 표면 — 이는 리뷰어가 함수에 대해 묻는 서로 다른 세 가지 *엔지니어링 질문*에 대응하기 위해 선택되었습니다:

- *"시스템의 이 부분에서 이것이 허용되는가?"* — Capability.
- *"이 함수는 실제로 무엇을 계산하는가?"* — Property.
- *"이 함수는 호출되는 순간 무엇이 필요한가?"* — Context.

단일 메커니즘으로는 이 중 적어도 두 가지에서 정밀도를 잃지 않고서는 세 질문 모두에 답할 수 없습니다.

## 2. 직교성의 실증 {#2-the-orthogonality-demonstrated}

세 축의 서로 다른 조합을 지닌 네 가지 함수를 살펴봅시다:

### 2.1 순수 산술 — 셋 중 어느 것도 없음 {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** 없음 — 순수 계산입니다.
- **Property:** `{Pure}` — I/O, 비동기, 가변 상태 변경, 외부 읽기/쓰기가 없습니다.
- **Context:** 없음 — 제공자가 필요하지 않습니다.

가능한 가장 단순한 함수입니다. 세 축 모두 0입니다. 타입 검사기는 각각을 별도로 확인하며, 어느 하나도 다른 것들로부터 함축되지 않습니다.

### 2.2 로깅 — Property + Context, cog 수준 Capability {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** *cog*는 자신의 아키텍처 권한 표면을 고정할 때 `requires`에 `Capability.Read(ResourceTag.Logger)`(또는 `@arch_module(...)` 내부에서 `Capability.Custom("logger")`로 표기하며 `core.architecture.types.Capability`의 Verum 배리언트 `Capability.CustomCapability("logger")`에 대응하는 표준 커스텀 권한)를 선언합니다. 함수 자체는 새로운 아키텍처 선언을 도입하지 않습니다.
- **Property:** `{IO}` — 본문이 `Logger`를 통해 I/O를 수행합니다.
- **Context:** `using [Logger]` — 런타임이 `Logger` 제공자를 주입해야 합니다.

컨텍스트를 *사용하는* 함수는 런타임 DI 요구 사항을 가지며, 한편 cog는 아키텍처 권한을 별도로 고정합니다. 계산 속성을 가진 함수가 반드시 컨텍스트를 요구하는 것은 아닙니다(예: 컨텍스트 제공자 없이 직접 파일 연산으로 인해 발생하는 `{IO}`).

### 2.3 직접 파일 쓰기 — Capability + Property, Context 없음 {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** cog의 아키텍처 핀은 `Capability.Write(ResourceTag.File("/tmp/dump"))`를 반영합니다.
- **Property:** `{IO, Fallible}` — 본문이 실패할 수 있는 파일 I/O를 수행합니다.
- **Context:** 없음 — `write_bytes`는 `using [...]`에서 가져오는 제공자가 아니라 `core.io.file`에 있는 자유 함수입니다.

여기서는 Capability와 Property가 함께 움직이지만 Context는 그렇지 않습니다. 함수는 상태 비저장(stateless) 라이브러리 계층을 통해 파일에 접근하며, 런타임 컨텍스트 목록은 비어 있습니다.

### 2.4 완전한 3중 조합 — gRPC 아웃바운드 + DI + Property {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** cog는 `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`(아웃바운드 gRPC용), `Capability.Read(ResourceTag.Logger)`, 그리고 `@arch_module(...)`의 `Capability.Custom("tracing")`(Verum `Capability` 열거형에서는 `Capability.CustomCapability("tracing")`으로 표현되며 `core.architecture.capability_ontology`에 등록됨)을 고정합니다.
- **Property:** `{Async, Fallible, IO}`.
- **Context:** `using [FraudClient, Logger, Tracer]`.

세 축 모두 비자명합니다. 각각은 서로 다른 부류의 버그를 잡아냅니다:

- *Capability*가 잡아내는 버그: cog가 아웃바운드 gRPC를 허용하지 않고 `requires`를 고정했는데 본문이 이를 행사하는 경우 — `ATS-V-AP-001`.
- *Property*가 잡아내는 버그: `pure fn`이 `fetch_score`를 호출하는 경우 — 계산 속성 오류(`E503`).
- *Context*가 잡아내는 버그: 호출 지점이 `FraudClient`를 `provide`하지 않는 경우 — 컨텍스트 검사 오류(`E600`).

세 축 중 어느 하나라도 제거하면 이러한 버그 부류 중 하나가 조용히 빠져나가게 됩니다.

## 3. 왜 하나로 통합하지 않는가? {#3-why-not-unify-them}

자연스러운 설계 본능은 "중복처럼 보이니 셋을 하나의 메커니즘으로 합치자"는 것입니다. 이에 반대하는 이유는 다음과 같습니다:

### 3.1 서로 다른 추상화 수준 {#3-1-different-abstraction-levels}

- **Capability**는 *cog* 수준에 존재합니다 — 컴파일 단위에 관한 정적 아키텍처 사실입니다.
- **Property**는 *함수* 수준에 존재합니다 — 특정 함수의 본문과 피호출자에 관한 정적 사실입니다.
- **Context**는 *호출* 수준에 존재합니다 — `provide` 스코프를 통해 호출마다 해결되는 동적 의존성입니다.

각각은 서로 다른 스코프에서 의미를 가집니다. 이들 스코프 중 어느 하나에만 맞춘 단일 축은 다른 스코프에서의 정보를 잃게 됩니다.

### 3.2 서로 다른 대상 독자 {#3-2-different-audiences}

- Capability는 **아키텍트/감사자**에게 말합니다: "이 cog는 무엇을 할 수 있는가?"
- Property는 **호출자**에게 말합니다: "이것을 호출할 때 무엇을 기대해야 하는가?"
- Context는 **런타임/운영자**에게 말합니다: "어떤 제공자들을 연결해야 하는가?"

통합된 메커니즘은 모든 대상 독자가 다른 대상을 향한 정보까지 걸러내며 읽도록 강요할 것입니다.

### 3.3 서로 다른 비용 프로필 {#3-3-different-cost-profiles}

- Capability와 Property 검사는 순수 컴파일 타임 검사로, 비용이 0입니다.
- Context 해결은 런타임 작업으로, 제공자 조회에 호출당 ~5–30 ns의 비용이 듭니다.

Context를 아키텍처 수준(Capability)으로 승격하면 동적 디스패치를 잃게 되고, Capability를 런타임으로 강등하면 컴파일 타임 강제를 잃게 됩니다. 비용의 비대칭성이 이 분리를 강제합니다.

### 3.4 서로 다른 실패 복구 방식 {#3-4-different-failure-recoveries}

- Capability 실패는 *아키텍처* 결함입니다 — cog의 실제 호출이 선언된 `requires` 핀을 초과했습니다.
- Property 불일치는 *함수 계약* 오류입니다 — `pure fn`이 순수성 경계를 위반했습니다.
- Context 해결 실패는 *연결(wiring)* 오류입니다 — 감싸는 스코프가 필요한 의존성을 `provide`하지 않았습니다.

각 오류 범주는 서로 다른 수정 규율을 요구합니다.

## 4. 협력 방식 — 함축 사슬 {#4-how-they-cooperate-the-implication-chain}

세 축은 실패 면에서는 독립적이지만, 충분성 면에서는 연관되어 있습니다:

```text
context     →  capability   :  using [Database]는 requires에 Read(Database)를 고정할 동기를 부여함
property    →  capability   :  본문의 {IO} / Reads(Network) / Writes(FileSystem)는 cog I/O를 반영함
capability  ↛  property     :  권한을 선언했다고 해서 모든 함수 본문이 이를 사용하는 것은 아님
property    ↛  context      :  본문의 {IO}가 컨텍스트 기반 DI를 함축하지는 않음
```

오늘날 컴파일러가 경계를 검사하는 방식:

- 행 기반(Row-based) 권한 추론(`phase_ats_v` 및 `verum arch query`)은 함수 본문 내 인식된 프리미티브 호출로부터 권한 원자를 추출하고, 해결된 호출과 프로토콜 `@max_shape` 경계를 넘어 전이적으로 전파한 뒤, 작성된 `@arch_module(requires: [...])` 핀에 대조하여 판정합니다.
- `exposes`는 합성 시 동료 cog에게 제공되는 표면을 독립적으로 선언하며(`B.requires ⊆ A.exposes`), 본문이 행사할 수 있는 범위를 넓히지는 않습니다.
- 과잉 선언은 추론된 표면이 닫혀 있을 때 `dead_rights`로 별도 표출되며, 명시적 `requires` 핀 대비 과소 선언이 `AP-001` 상승(escalation) 오류입니다.

## 5. 컴파일 타임 / 런타임 분리 {#5-the-compile-time-runtime-split}

컴파일 타임 작업은 순차적인 단계로 진행됩니다:

```text
   ┌─────────────────────────────────────┐
   │  Phase 1: 값 타입 검사               │
   │  (Hindley-Milner + 정제 타입)       │
   │                                     │
   │  → 계산 속성 검사                   │
   │  → 컨텍스트 시그니처 검사 (E6xx)     │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 2: ATS-V 아키텍처 검사        │
   │  (phase_ats_v: Shape + 행 추론)     │
   │                                     │
   │  → 권한 규율 검사                   │
   │  → 경계 및 생명주기 핀 검사          │
   │  → 증명 정직성 입력 검사             │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 3: 안티패턴 카탈로그          │
   │  (46개의 RFC 코드화된 검사)          │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

값 타입 검사와 ATS-V 아키텍처 검사는 독립적인 계층입니다. 46개 패턴 카탈로그는 파싱된 `Shape`, 추론된 권한 표면, 교차 cog 레지스트리, 그리고 증명 정직성 입력을 소비합니다.

런타임에는 *오직* 컨텍스트 시스템 DI만 남습니다. Capability와 계산 속성은 소거되며, 이들은 컴파일 타임 전용입니다.

## 6. 구체적인 진단 표면 {#6-concrete-diagnostic-surfaces}

각 축은 안정적인 오류 코드를 가진 고유한 진단 패밀리를 갖습니다:

### 6.1 Capability 진단 — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 계산 속성 진단 — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 컨텍스트 진단 — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

표준 용어와 `ATS-V-AP-NNN` 레지스트리에 대해서는 [용어집](/ko/docs/reference/glossary)과 [안티패턴 개요](./anti-patterns/overview.md)를 참고하십시오.

## 7. 실전 예제 — 같은 코드, 세 가지 관점 {#7-worked-example-the-same-code-three-perspectives}

각 축에서 바라본 단일 함수입니다:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

각 관점에서 본 동일한 함수:

| 관점 | 알려주는 내용 |
|------|---------------|
| **아키텍트** (Capability 축) | 이 cog의 `requires` 핀은 아웃바운드 gRPC, `users` 데이터베이스 읽기, 로깅, `fraud` 설정 읽기를 허용하며, `exposes` 표면은 동료에게 데이터베이스 읽기를 제공합니다. |
| **호출자** (Property 축) | 이 함수는 `{Async, Fallible, IO}`를 가집니다 — 일시 중단될 수 있고, `Err`를 반환할 수 있으며, I/O를 수행합니다. |
| **운영자** (Context 축) | 런타임에 호출 지점은 `FraudClient`, `Logger`, `Config` 제공자를 `provide`해야 합니다. |

세 대상 독자, 세 개의 독립적인 명세, 모두 동일한 코드에 담겨 있습니다. 셋 중 어느 것도 정보 손실 없이 다른 것들로부터 도출될 수 없습니다.

## 8. 직교성의 적용 — 올바른 축 선택하기 {#8-the-orthogonality-applied-choosing-the-right-axis}

코드 리뷰어를 위한 지침:

- *"이 cog는 절대 디스크에 쓰면 안 된다."* → **Capability** 제약. `@arch_module(requires: [...])`를 통해 표현하고 `AP-001`(및 `verum arch query`)에 의존하여 강제하십시오.
- *"이 함수는 I/O를 수행하거나 호출자 상태를 변경해서는 안 된다."* → **Property** 제약. 함수를 `pure fn`으로 표시하여 컴파일러가 `IO`, `Async`, `Mutates`, `ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`를 거부하도록 하십시오.
- *"이 호출에는 지금 로거가 필요하다."* → **Context** 제약. 함수에 `using [Logger]`를 통해 표현하십시오.

세분성 수준에 맞는 축을 선택하십시오. Capability 제약은 cog 내의 *모든* 코드에 적용되고, Property 제약은 *하나의* 함수에 적용되며, Context 제약은 *하나의* 호출에 적용됩니다.

## 9. 흔한 혼동 해소 {#9-common-confusions-resolved}

### "`using [Logger]`가 이미 Capability 아닌가요?" {#isn-t-using-logger-already-a-capability}

아닙니다. `using [Logger]`는 *런타임 DI 바인딩*입니다 — 호출 지점에서 `provide`를 통해 `Logger` 제공자가 공급되어야 합니다. 이에 대응하는 아키텍처 권한은 `Capability.Read(ResourceTag.Logger)`(또는 `@arch_module(...)` 표기인 `Capability.Custom("logger")`, `core.architecture.types.Capability`에서는 `Capability.CustomCapability("logger")`로 표현됨)이며, 이는 `@arch_module(...)` 내의 컴파일 타임 아키텍처 허가입니다. 둘은 서로 다른 계층에 존재하며 서로 다른 질문에 답합니다.

### "대수적 이펙트가 정확히 이것 아닌가요?" {#aren-t-algebraic-effects-exactly-this}

Verum에는 대수적 이펙트가 *없습니다*. 계산 속성 시스템은 핸들러 메커니즘 없이 컴파일 타임에 `PropertySet`(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, `Allocates`, `Deallocates`, `ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`, 그리고 리소스 태그가 지정된 `Reads` / `Writes` / `SpawnsKind`)을 추적합니다. 컨텍스트 시스템은 대수적 이펙트 핸들러가 아니라 정적 요구 사항 검사를 갖춘 의존성 주입입니다. 계산 속성을 "대수적 이펙트"라고 부르는 것은 두 메커니즘 모두를 잘못 설명하는 것입니다.

### "왜 Capability를 cog 대신 함수에 두지 않나요?" {#why-not-put-capabilities-on-functions-instead-of-cogs}

함수별 권한 행(row)은 *추론된* 뷰로 존재합니다(`verum arch query`는 함수별 `functions[].atoms` 및 `open_over` 행 변수를 출력하며, 프로토콜 경계는 `@max_shape(...)`를 통해 구현을 제한합니다). 주된 *선언적* 권한 핀이 cog 수준에 놓이는 이유는 아키텍처 검토가 cog 단위로 이루어지기 때문입니다 — 감사자는 모든 비공개 헬퍼마다 중복 주석을 유지하는 대신 모듈과 합성 경계를 검사합니다.

## 10. 상호 참조 {#10-cross-references}

- [Capability 프리미티브](./primitives/capability.md) — 아키텍처 허가 타입입니다.
- [함수 — 순수성과 계산 속성](../language/functions.md#purity-and-computational-properties) — 함수 수준의 `pure fn` 및 `PropertySet` 검사입니다.
- [컨텍스트 시스템](../language/context-system.md) — 런타임 DI 메커니즘(`context`, `provide`, `using`)입니다.
- [ATS-V-2 추론 우선 아키텍처](./ats-v2-direction.md) — 행 기반 권한 추론과 `verum arch query`입니다.
- [안티패턴 AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [안티패턴 AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) — 합성 체인을 가로지르는 다중 홉 권한 상승입니다.
- [검증 → 건전성 게이트](../verification/soundness-gates.md) — 릴리스 전반의 감사 수준 검증 게이트입니다.
