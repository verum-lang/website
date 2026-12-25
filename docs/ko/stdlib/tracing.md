---
title: "core.tracing — 분산 추적(OpenTelemetry 호환)"
description: "식별자, 스팬 컨텍스트, 스팬, 샘플러, 프로세서, 익스포터 및 W3C Trace Context 전파 — Verum 프레임워크와 드라이버가 계측 대상으로 삼는 기반 계층입니다."
status: partial
locale: "ko"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/ko/docs/stdlib/tracing"
---

# `core.tracing` — 분산 추적 {#core-tracing-distributed-tracing}

OpenTelemetry 호환 추적 기본 요소입니다. `core.tracing`은 식별자,
스팬 컨텍스트, 스팬, 샘플러, 프로세서, 익스포터 및 W3C Trace Context
와이어 형식을 제공합니다. 플랫폼의 단일 추적 기반 계층으로 설계되어,
서버 미들웨어(Weft), 데이터베이스 드라이버, RPC 계층이 이 인터페이스에
맞춰 계측함으로써 모든 계층의 스팬이 하나의 추적(trace)으로 연결됩니다.

이 모듈은 OpenTelemetry의 **API**(계측 코드가 다루는 타입: `Span`,
`SpanContext`, 속성)와 **SDK**(구성 가능한 파이프라인: 샘플러 →
프로세서 → 익스포터, `TracerProvider`를 통해 연결) 간의 분리를 따릅니다.

파이프라인 단계는 **핸들 열거형**(handle enums) — `SamplerHandle`,
`ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`,
`TracerHandle` — 을 통해 선택됩니다. 이는 트리 내 모든 구현을 포괄하는
닫힌 배리언트 타입이며, 각 핸들에는 해당하는 공개 프로토콜(`Sampler`,
`SpanProcessor`, `SpanExporter`, `IdGenerator`)의 사용자 구현을 담는
`…Custom` 배리언트가 있습니다. 핸들은 정적으로 디스패치되며, `…Custom`
배리언트는 프로토콜 객체 디스패치를 위한 전방 호환성 접점입니다
([제약 사항](#current-limitations) 참조).

## 명세 정합성 {#spec-alignment}

| 명세 | 범위 |
|------|------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API, `SpanKind`, 상태, 속성, 이벤트, 링크 |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | 샘플러 / 프로세서 / 익스포터 파이프라인 |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP 헤더 인코딩 |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | 프로세스 전역 속성(`service.name`, `service.version`) |

## 모듈 구성 {#module-layout}

| 하위 모듈 | 공개 인터페이스 |
|-----------|----------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, `IdGenerator` 프로토콜, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — 프로세스 전역 속성 |
| `core.tracing.data` | 동결된(frozen) 데이터 계층: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | `Sampler` 프로토콜, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, 팩토리 함수 |
| `core.tracing.exporter` | `SpanExporter` 프로토콜, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | `SpanProcessor` 프로토콜, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span`(활성 핸들), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` 프로토콜, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | `TextMapPropagator` 프로토콜, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

평면화된 `core.tracing.*` 네임스페이스는 이 전체 인터페이스를
재내보내기(re-export)하며, 위의 하위 모듈 경로가 이 페이지에서 사용하는
표준 형식입니다.

## 파이프라인 {#pipeline}

```mermaid
flowchart LR
    I["계측(Instrumentation)"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[("백엔드")]
```

SDK는 *결정*(샘플러), *생명주기*(프로세서), *전송*(익스포터)을 분리하여
각각을 독립적으로 교체할 수 있도록 합니다. 하나의 `TracerProvider`는
샘플러 1개, 프로세서 목록(둘 이상일 경우 composite을 통해 팬아웃),
ID 생성기 1개, `Resource` 1개를 소유하며, 이 프로바이더가 발급하는 모든
트레이서는 이를 공유합니다. `Span.end()`는 스팬을 `SpanData`로 동결하여
연결된 프로세서에 전달합니다 — 스팬을 종료해야만 내보낼 수 있으며,
`end()` 없이 스팬을 드롭하면 설계상 해당 스팬은 유실됩니다.

## 설정 {#setup}

```verum
mount core.tracing.tracer.{TracerProvider, set_global_tracer_provider, global_tracer_provider, get_tracer};
mount core.tracing.resource.{Resource};
mount core.tracing.sampler.{always_on, parent_based};
mount core.tracing.processor.{ProcessorHandle};
mount core.tracing.exporter.{ExporterHandle};
let service_name = "weft-edge".to_text();
let scope_name = "edge.handler".to_text();
let version = "1.0".to_text();
set_global_tracer_provider(
    TracerProvider.builder()
        .with_resource(Resource.service(&service_name, &version))
        .with_sampler(parent_based(always_on()))
        .with_processor(ProcessorHandle.simple(ExporterHandle.stdout()))
        .build()
);

let tracer = get_tracer(&scope_name, &version);

```

시작 시 프로바이더를 한 번 설치하고 각 컴포넌트마다 트레이서를 가져옵니다.
정상 종료 시에는 `global_tracer_provider().shutdown(timeout)`에 타임아웃을
전달하십시오. 전역 레지스트리는 설치된 프로바이더에 대한 공유 핸들을
보유합니다. `global_tracer_provider()`를 반복 호출하면 동일한 프로바이더에
대한 핸들을 반환합니다. `get_tracer(name, version)`를 호출할 때마다 뮤텍스
아래에서 선택된 프로바이더를 사용하여 해당 스코프와 버전에 대한
트레이서를 생성합니다.

* 교체 프로바이더를 설치하더라도 기존 프로바이더와 그 트레이서를 계속
  보유하고 있는 호출자는 이를 그대로 사용할 수 있습니다. 버퍼링된
  스팬을 플러시하려면 이전 프로바이더에서 `shutdown`을 호출하십시오.
* 설치 전에는 `global_tracer_provider()`가 새 no-op 프로바이더를
  반환합니다. 프로세서 목록이 비어 있는 프로바이더는 부모 컨텍스트를
  전파하는 no-op 트레이서를 생성합니다. 프로세서가 구성된 경우에는
  SDK 트레이서가 선택됩니다.
* `ProcessorHandle.batch(...)`는 `spawn_detached`로 워커를 스폰하므로
  배치 내보내기에는 비동기 런타임이 필요합니다. `ProcessorHandle.simple(...)`은
  완전히 동기적으로 동작합니다.

## 식별자 {#identifiers}

| 타입 | 바이트 | 16진수 자릿수 | 무효 센티널 |
|------|-------|------------|------------------|
| `TraceId` | 16 | 32 | 모두 0 |
| `SpanId`  |  8 | 16 | 모두 0 |

두 식별자 모두 고정 크기 바이트 배열(`bytes: [UInt8; 16]` / `[UInt8; 8]`)이며,
`from_bytes`로 생성하고 `as_bytes()`로 조회하며 `is_invalid()`로 검사하고,
`Eq` / `Hash` / `Display` 프로토콜 구현으로 비교합니다(`Display`는 표준
소문자 16진수를 렌더링합니다).

16진수 코덱:

* `to_hex()`는 `traceparent` 헤더에서 사용하는 표준 소문자 형식(32 / 16자)을
  생성합니다.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>`는 대문자 또는 소문자
  자릿수를 모두 허용하며, 길이가 잘못되었거나 16진수가 아닌 바이트가 있으면
  `Maybe.None`을 반환합니다.

생성 — `generate_trace_id()` / `generate_span_id()`:

* 식별자는 플랫폼 CSPRNG 인트린식(RFC 9562 UUID가 사용하는 것과 동일한
  소스)에서 64비트 워드를 추출하므로 진정한 무작위성을 가지며, W3C Trace
  Context Level 2의 무작위성 기대치를 충족하고, `TraceIdRatio`가 키로
  사용하는 하위 비트들에 균등하게 분포합니다.
* 그럼에도 불구하고 추적 ID나 스팬 ID를 보안 토큰으로 취급해서는 안
  됩니다. 다른 스킴(X-Ray 형식, 시드된 테스트 스트림)이 필요한 배포에서는
  커스텀 생성기를 설치합니다:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle`은 소스를 선택합니다: `default_id_generator()`(SplitMix64
스트림) 또는 `custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
([제약 사항](#current-limitations)의 커스텀 단계 참고 사항을 확인하십시오).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext`는 전파에 안전한 스팬의 식별 정보입니다:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — "부모 없음" 센티널(모두 0인 ID).
* `is_valid()` — 두 ID가 모두 0이 아닐 때만 `true`.
* `is_remote()` — 프로세스 내부에서 생성된 것이 아니라 인바운드 헤더에서
  추출된 컨텍스트일 때 `true`.
* `is_sampled()` — `flags.is_sampled()`의 축약형.
* `clone()`은 ID와 플래그를 복사하고 `trace_state` 항목을 깊은 복사합니다
  (비어 있는 일반적인 경우에는 비용이 매우 낮습니다).

`TraceFlags`는 단일 W3C 플래그 바이트를 감쌉니다: 비트 0은 *sampled*이고,
비트 1–7은 예약되어 있습니다. `with_sampled(Bool)`은 갱신된 복사본을
반환하고, `to_byte()`는 헤더 인코더에 값을 전달합니다.

`TraceState`는 W3C §3.3 벤더 목록으로, 변경 시점에 명세 제한을 강제하는
순서 있는 `key=value` 멤버들입니다:

| 제한 | 값 |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState`는 불변 스타일입니다: `with(key, value)`는 멤버를 **앞에
추가**한(W3C 규정에 따라 가장 최근 변경자가 맨 앞에 옴) 새 상태를
반환하며, 동일한 키를 가진 이전 멤버가 있으면 대체합니다. 크기 제한을
초과한 키/값이거나 목록이 가득 찬 경우 상태는 변경되지 않습니다.
`get(&key)`는 첫 번째 일치 항목을 반환합니다.

## 속성 {#attributes}

`AttributeValue`는 OpenTelemetry 값 형태(스칼라 4종과 동종 배열 4종)를
다룹니다:

```verum
public type AttributeValue is
    | Text(Text)
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | TextArray(List<Text>)
    | BoolArray(List<Bool>)
    | IntArray(List<Int>)
    | FloatArray(List<Float>);
```

`kind()`는 구조 분해 없이 형태에 따라 분기하려는 익스포터를 위해
일치하는 `AttributeKind` 태그(`KText`, `KBool`, …)를 반환합니다.
`AttributeValue`와 `AttributeSet`은 `Eq`를 구현합니다(집합의 경우
순서에 민감함 — 삽입 순서가 계약의 일부입니다).

`AttributeSet`은 삽입 순서를 유지하는 키/값 컬렉션입니다:

* `set(key, value) -> Bool`은 키가 이미 존재하면 제자리에서 교체하고,
  그렇지 않으면 끝에 추가합니다. `ATTRIBUTE_COUNT_LIMIT`(128)개 항목에
  도달하면 `false`를 반환하고 삽입을 **조용히 드롭**합니다: 계측이
  속성 집합 크기를 잘못 지정했다는 이유로 추적이 요청을 실패하게 만들지는
  않습니다. 이 반환값 지시자는 드롭 횟수를 추적하는 호출자를 위한
  것입니다.
* `get(&key)`는 선형 첫 일치 스캔입니다 — 의도된 규모는 범용 맵이
  아니라 OTel 스팬당 속성 예산입니다.
* `entries()`는 익스포터를 위해 순서 있는 `(Text, AttributeValue)` 쌍을
  노출합니다.

## `Resource` {#resource}

`Resource`는 원격 측정 데이터를 생성하는 엔티티를 식별하며, 프로바이더의
트레이서가 시작하는 모든 스팬에 부착(복사가 아닌 공유)됩니다.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — 일반적인 `service.name` +
  `service.version` 쌍.
* `Resource.empty()`, `Resource.from_attributes(set)` — 명시적 형식.
* `merge(&other)` — 키 충돌 시 `other`의 속성이 우선하고, `other`의
  `schema_url`이 존재할 경우 우선권을 가지는(OTel SDK 병합 규칙에 따름)
  병합된 리소스를 반환합니다.
* `Eq`는 속성 집합을 값 기준(삽입 순서대로 키와 값 모두)과
  `schema_url`로 비교합니다.

## 스팬 {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // 기본값 — 특정 역할 없음
    | KindClient     // 발신 요청
    | KindServer     // 수신 요청
    | KindProducer   // 비동기 전달용 메시지 발행
    | KindConsumer;  // 비동기 전달로부터 메시지 수신
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

생성자: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. 결과가 확실히 알려진 경우가 아니라면
`Unset` 상태로 두십시오 — 그렇지 않으면 백엔드가 프로토콜 시맨틱스로부터
상태를 추론합니다. `set_status`는 OTel 전이 격자(transition lattice)를
강제합니다:

| 현재 상태 | `Ok` 요청됨 | `Error` 요청됨 |
|---------|----------------|-------------------|
| `Unset` | 적용됨 | 적용됨 |
| `Ok`    | 무시됨 | 적용됨 |
| `Error` | 무시됨 | 무시됨(최종) |

### 스팬 시작하기 {#starting-a-span}

`start_span`은 전체 인자 집합(이름, 종류, 초기 속성, 링크, 명시적
부모 컨텍스트)을 받습니다. 기본값이 적용되는 매개변수는 없으므로 빈
값을 명시적으로 전달하십시오:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // 또는 인바운드 헤더에서 추출
let mut attrs = AttributeSet.new();
let _ = attrs.set("http.method".into(), AttributeValue.Text("GET".into()));
let links: List<SpanLink> = List.new();

let span = tracer.start_span(
    &"handle_request".into(),
    SpanKind.KindServer,
    attrs,
    links,
    &parent,
);
```

기록(recording) 스팬에 대해 SDK 트레이서는 다음을 수행합니다:

1. 부모가 유효하면 부모의 `TraceId`를 상속하고, 그렇지 않으면 새 ID를
   생성합니다.
2. 새 `SpanId`를 생성합니다.
3. 샘플러에 질의합니다.
4. 결정이 `RecordAndSample`일 때만 *sampled* 플래그를 설정하고,
   샘플러가 반환한 `TraceState`를 채택합니다.
5. `Drop`인 경우 **유효한 컨텍스트는 여전히 유지하는 비기록(non-recording)
   스팬**을 반환합니다 — 샘플링에서 제외된 홉을 거치더라도 `traceparent`
   연속성이 유지됩니다.
6. 부모가 유효한 경우 `parent_span_id`를 기록합니다.
7. 단조(monotonic) 시작 시점과 벽시계(wall-clock) 시작 시간(내보내기
   기준점)을 모두 캡처합니다.
8. 공유 `Resource`와 트레이서의 계측 스코프/버전을 기록합니다.
9. 프로바이더의 프로세서들에서 `on_start(&context, parent)`를 호출합니다.

### 활성 스팬 변경하기 {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // 속성 포함
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

동시성 및 생명주기 시맨틱스:

* `Span.clone()`은 동일한 기록 대상에 대한 또 다른 핸들을 반환합니다.
  각 핸들은 전파를 위한 불변 컨텍스트를 보유합니다. 기록 스팬을
  포맷팅할 때는 현재 이름을 읽기 위해 상태를 잠시 잠급니다.
* 모든 핸들은 이름 변경과 완료를 관측합니다. 스팬을 종료하면 잠금
  하에 데이터가 봉인됩니다. 이후에 속성, 이름, 이벤트를 기록하려는
  시도는 아무런 효과를 내지 않습니다.
* `is_recording()`은 락프리(lock-free)입니다.
* 스팬당 상한: `SPAN_EVENT_LIMIT` = 이벤트 128개, `SPAN_LINK_LIMIT` =
  링크 128개, 속성 상한은 `ATTRIBUTE_COUNT_LIMIT`. 상한을 초과하는
  추가는 조용히 드롭됩니다.
* `record_exception(type, message)`는 `exception.type` 및
  `exception.message` 속성을 포함한 `"exception"` 이벤트를 방출합니다.
* `span.context()`는 스팬 생명주기의 어느 시점에서든 잠금 없이
  `SpanContext`의 복사본을 반환합니다.

### 스팬 종료하기 {#ending-a-span}

```verum
span.end();                    // 지금 동결 + 프로세서에 전달
span.end_at(explicit_instant); // 리플레이 / 테스트
```

`end()`는 현재 시점을 기록합니다. `end_at(instant)`는 전달된 시점을
사용합니다. 어떤 핸들에서든 첫 번째 호출이 스팬을 봉인하고, 불변
`SpanData`를 프로세서에 전달하기 전에 잠금을 해제합니다. 복제본을 통한
호출을 포함해 이후의 호출은 즉시 반환됩니다. 최종 이름은 포맷팅을
위해 계속 유지됩니다.

`SpanData`는 내보내지는 형식입니다: 이름, 컨텍스트, `parent_span_id`,
종류, 단조 시작/종료 시점(`duration()`이 파생됨), 벽시계
`start_system_time()` / `end_system_time()` 기준점, 속성, 이벤트, 링크,
최종 상태, 공유 `Resource`, 그리고 계측 스코프/버전을 포함합니다.
프로세서와 익스포터는 `SpanData`만 소비합니다.

## 샘플러 {#samplers}

헤드 기반(head-based) 샘플링은 `start_span` 시점에 스팬을 기록할지
여부와 내보낼지 여부를 결정합니다.

```verum
public type SamplingDecision is
    | Drop             // 기록하지 않음, 내보내지 않음 (컨텍스트는 계속 전파)
    | RecordOnly       // 로컬 검사용으로 기록하지만 내보내지 않음
    | RecordAndSample; // 기록하고 내보냄 (sampled 플래그 설정)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // 새 스팬의 컨텍스트가 채택
};
```

`SamplerHandle`이 샘플러를 선택하며, 팩토리 함수들이 표준 샘플러들을
생성합니다:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| 핸들 | 결정 규칙 |
|--------|---------------|
| `always_on()` | 항상 `RecordAndSample` |
| `always_off()` | 항상 `Drop` |
| `trace_id_ratio(r)` | 추적 ID에 의한 결정적 판정: ID의 하위 63비트를 스케일한 값이 `r · 2^63` 미만일 때만 샘플링됨. 동일한 추적 ID는 항상 같은 결과를 내며, `r = 1.0`은 정확하게 처리됨(오버플로 예외 상황 없음) |
| `parent_based(root)` | 루트 스팬은 `root`에 질의하고, 자식 스팬은 부모의 sampled 플래그를 따름(OTel 기본 배선: 샘플링된 부모 → on, 샘플링되지 않은 부모 → off) |
| `custom_sampler(shared_dyn)` | 사용자 `Sampler` 구현 — 커스텀 단계 참고 사항 참조 |

`with_sampler`를 호출하지 않았을 때 빌더의 기본값은
`parent_based(always_on())`입니다 — 부모를 따르고 모든 로컬 루트를
샘플링합니다.

`Sampler` 프로토콜 계약은 **순수(pure)**해야 합니다: `should_sample`은
스팬을 시작하는 스레드에서 인라인으로 실행되므로 부수 효과가 없어야
합니다. `TraceIdRatio`는 OTel 일관된 확률(consistent-probability)
지침에 따라 추적 ID의 하위 8바이트(63비트로 마스킹됨)를 기준으로
삼습니다 — 이는 W3C Trace Context Level 2가 무작위로 지정한 바이트와
동일하며 기본 ID 생성기가 무작위화하는 바이트입니다.

## 프로세서 {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle`이 단계를 선택합니다:

| 핸들 | 모드 | 사용 시점 |
|--------|------|-------------|
| `ProcessorHandle.simple(exporter)` | 동기식 — `on_end`가 샘플링된 각 스팬을 크기 1의 배치로 즉시 내보냄 | 개발, 테스트, 저트래픽 도구 |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 유계 채널 + 분리된(detached) 워커 태스크 | 프로덕션 워크로드 |
| `ProcessorHandle.composite(children)` | 팬아웃; 각 자식은 자체 `SpanData` 복사본을 받으며, 결과는 첫 실패 우선(first-failure-wins)으로 집계됨 | 다중 싱크 |
| `ProcessorHandle.noop()` | 모든 것을 폐기 | 구조적 기본값 |
| `ProcessorHandle.custom(shared_dyn)` | 사용자 `SpanProcessor` 구현 — 커스텀 단계 참고 사항 참조 | — |

익스포터는 **샘플링된** 스팬만 전달받습니다: OTel SDK 계약에 따라
`simple`과 `batch` 모두 `on_end`에서 샘플링되지 않은(`RecordOnly`)
스팬은 건너뜁니다.

`BatchProcessor` 구성:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // 유계 채널 용량; 기본값 2048
    scheduled_delay: Duration,     // 플러시 주기; 기본값 5 s
    max_export_batch_size: Int,    // 내보내기 임계값; 기본값 512
    export_timeout: Duration,      // 익스포터 flush/shutdown에 전달되는 데드라인; 기본값 30 s
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end`는 호출자를 블로킹하지 않고 샘플링된 스팬을 큐에 넣습니다.
큐가 가득 차면 `BatchProcessor.dropped_spans()`가 증가합니다. 백그라운드
태스크는 `max_export_batch_size`에 도달하거나 `scheduled_delay`가
만료될 때 내보내기를 수행합니다. 이 태스크는 프로세서의 수명 동안
단일 수신자(receiver)를 유지합니다.

`force_flush(timeout)`과 `shutdown(timeout)`은 요청을 큐에 넣고
익스포터가 이를 확인 응답(acknowledge)할 때까지 대기합니다. 호출 스레드는
대기하는 동안 이 프로세서를 진행시킬 수 있습니다. 두 연산 모두 큐
삽입과 확인 응답 전체에 걸쳐 하나의 데드라인을 사용합니다. 해당
데드라인 시점에 큐가 가득 차 있으면 `QueueFull`, 응답 없는 요청은
`Timeout`, 닫힌 프로세서는 `ShutDown`을 반환합니다.

## 익스포터 {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle`이 싱크를 선택합니다:

| 핸들 | 동작 |
|--------|-----------|
| `ExporterHandle.noop()` | 모든 것을 폐기 |
| `ExporterHandle.stdout()` | 스팬당 사람이 읽을 수 있는 한 줄 출력; 뮤텍스가 동시 배치를 직렬화 |
| `ExporterHandle.in_memory(exp)` | 복제본들이 하나의 출력 버퍼를 공유함. `lines_len()`은 항목 수를 세고 `take_text()`는 버퍼를 비워 꺼냄. |
| `ExporterHandle.custom(shared_dyn)` | 사용자 `SpanExporter` 구현 — 커스텀 단계 참고 사항 참조 |

`ExporterHandle.stdout()` 출력 줄 형식:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

`shutdown` 이후의 내보내기는 `ExportErrorKind.ShutDown`으로 실패합니다.
와이어 프로토콜 익스포터(OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin, 벤더
형식)는 설계상 트리 외부에 위치합니다: 이들은 `core.tracing` 내부에
포함되는 대신 별도의 cog에 위치하며 이 3-메서드 프로토콜을 구현합니다.

### 구조화된 파이프라인 오류 {#structured-pipeline-errors}

모든 단계는 `TraceExportResult`를 통해 결과를 보고합니다:

```verum
public type TraceExportResult is Success | Failure(ExportError);

public type ExportErrorKind is
    Timeout | Transport | Serialization | QueueFull | ShutDown | Internal;

public type ExportError is {
    kind: ExportErrorKind,
    message: Text,
    retryable: Bool,
};
```

생성자들은 재시도 가능 여부 계약을 고정합니다(`timeout` / `transport` /
`queue_full`은 재시도 가능, `serialization` / `shut_down` / `internal`은
영구적 오류). `TraceExportResult.combine(other)`는 다단계 결과를 첫
실패 우선(first-failure-wins)으로 집계합니다 — 프로바이더의
`force_flush` / `shutdown`과 복합(composite) 프로세서가 이를 사용합니다.

## W3C Trace Context 전파 {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext`는 `traceparent` / `tracestate` 헤더 쌍에 대한 표준
구현체입니다:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// 서버 측 — 인바운드 헤더 → 부모 SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// 클라이언트 측 — 아웃바운드 헤더
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

헤더 형식:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

코덱 시맨틱스:

* **Inject**는 유효하지 않은 컨텍스트에 대해서는 아무것도 기록하지
  않으며, `tracestate`는 비어 있지 않을 때만 방출됩니다.
* **Extract**는 헤더 이름을 ASCII 대소문자 구분 없이 일치시키고,
  엄격하게 파싱하며(정확히 55바이트, 버전 리터럴 `"00"`, 고정 오프셋의
  하이픈, 대소문자 구분 없는 16진수 자릿수), W3C 규정에 따라 모두 0인
  추적 ID나 스팬 ID를 거부하고, 형식 오류가 있으면
  `SpanContext.invalid()`를 반환합니다 — 호출자는 `is_valid()`만으로
  분기하면 됩니다. 추출된 컨텍스트는 `is_remote = true`로 표시됩니다.
* **`tracestate` 파싱**은 각 멤버 앞뒤의 선택적 공백을 제거하고,
  잘못된 형식의 멤버는 헤더 전체를 실패시키는 대신 건너뛰며, 허용되는
  멤버 수를 32개로 엄격히 제한하고, 4096바이트보다 긴 헤더는 즉시
  무시하므로 악의적인 업스트림이 무한한 상태를 밀어 넣을 수 없습니다.

전체 헤더 맵이 사용되지 않는 경계 지점에서 유용한 단일 헤더 편의
함수들:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // ctx가 유효하지 않으면 ""
let ctx2 = extract_traceparent(&value);       // 파싱 실패 시 무효 컨텍스트
```

## 컨텍스트 시스템 통합 {#context-system-integration}

`core.context.standard`는 구체적인 트레이서를 명시하지 않고 추적을
원하는 코드를 위한 의존성 주입 접점인 `Tracer` **컨텍스트**를
선언합니다:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

이 컨텍스트의 `Span` 타입은 **바로** `core.tracing.span.Span`입니다 —
별도의 병렬 정의는 없습니다. 테스트에서는 모의(mock) 구현을 제공하고,
프로덕션에서는 `core.tracing.get_tracer(...)`에 위임하는 프로바이더를
설치합니다. 컨텍스트를 전역 `TracerProvider`에 연결하는 기성 프로덕션
프로바이더는 `core.tracing`에 포함되어 있지 않으므로 애플리케이션이
해당 위임을 직접 연결합니다. 컨텍스트 시스템 자체에 대해서는
[`stdlib/context`](/ko/docs/stdlib/context)를 참조하십시오.

## 제한 사항 참조 {#limits-reference}

| 상수 | 모듈 | 값 |
|----------|--------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | `AttributeSet`당 128개 |
| `SPAN_EVENT_LIMIT` | `span` | 128개 |
| `SPAN_LINK_LIMIT` | `span` | 128개 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32개 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| 배치 큐 / 배치 크기 / 지연 / 내보내기 타임아웃 | `processor` | 2048 / 512 / 5 s / 30 s (기본값) |

모든 제한 적용은 *조용한 드롭(silent drop)* 방식으로 이루어집니다 —
계측은 절대 예외를 던지거나, 블로킹하거나, 추적 대상 요청을 실패시키지
않습니다. 관측 가능한 유일한 지시자는 `AttributeSet.set`의 Bool
반환값과 `BatchProcessor.dropped_spans()`입니다.

## 성능 참고 사항 {#performance-notes}

핫 패스(hot path)에 대한 설계 예산:

| 연산 | 비용 모델 |
|-----------|-----------|
| `generate_trace_id` / `generate_span_id` | 플랫폼 인트린식을 통한 2회 / 1회 CSPRNG 워드 추출 |
| 비기록 / 종료된 스팬에 대한 변경자 | Bool 검사 1회 + relaxed atomic 로드 1회, 즉시 반환 — 락 없음 |
| 기록 중인 스팬에 대한 변경자 | 뮤텍스 획득 + copy-on-write 상태 갱신(스팬당 제한에 의해 유계됨) |
| `tracer.start_span` | `SpanInner` 1개 + `Shared<Mutex<…>>` 1회 할당 + 인라인 샘플러 매칭 + 벽시계 읽기 1회 |
| 배치 `on_end` | 유계 채널에 대한 단일 `try_send` |
| 핸들 디스패치 (샘플러 / 프로세서 / 익스포터) | 단일 배리언트 매칭 — 동적 조회 없음 |
| `W3CTraceContext.inject` | 두 헤더 문자열로의 고정 너비 16진수 인코딩 |
| `SpanContext.clone()` | ID + 플래그 복사; trace-state 항목 깊은 복사(보통 0개) |

## 제약 사항 {#current-limitations}

1. **커스텀(`…Custom`) 파이프라인 단계는 호출할 수 없습니다.**
   VBC(Verum 바이트코드) 인터프리터에서 프로토콜 객체 디스패치
   (`Shared<dyn Sampler>` 등)가 아직 구현되지 않았습니다: 커스텀
   단계를 생성하고 구성하는 것은 동작하지만, 이에 대한 첫 번째 호출에서
   패닉이 발생합니다. 닫힌 세계 핸들 배리언트가 트리 내 모든 단계를
   포괄하며, 서드파티 샘플러, 프로세서, 익스포터가 실행되려면 프로토콜
   객체 디스패치가 먼저 지원되어야 합니다.
2. **`SpanProcessor.on_start`는 활성 `Span`이 아니라 스팬의 컨텍스트를
   받습니다** — 커스텀 프로세서는 스팬 시작을 관측할 수는 있지만 스팬을
   제자리에서 보강(enrich)할 수는 없습니다.
3. **트리 내 익스포터는 `noop`, `stdout`, `in_memory`뿐입니다.** OTLP 및
   벤더 익스포터는 `SpanExporter` 프로토콜 뒤에 있는 별도의 cog이며
   제약 사항 1을 상속합니다.
4. **프로세스 내 "현재 스팬" 전파가 없습니다.** 부모 지정은
   명시적입니다 — `start_span`에 부모 `SpanContext`를 전달하십시오.
   W3C 헤더를 통한 프로세스 간 전파는 완전히 지원됩니다.
5. **`Tracer` DI 컨텍스트에는 내장 프로덕션 프로바이더가 없습니다** —
   애플리케이션이 이를 `get_tracer`에 직접 연결해야 합니다.
6. **배치 워커의 런타임 동작과 AOT 티어의 일부는 적합성 커버리지가
   부분적입니다.** 식별자, 컨텍스트, 스팬, 샘플러 스위트는 AOT에서
   통과하며, 나머지 스위트는 부분적인 상태입니다.

## 참고 자료 {#see-also}

- [`stdlib/metrics`](/ko/docs/stdlib/metrics) — 집계 계측; 이벤트별
  추적과 상호 보완적입니다.
- [`stdlib/context`](/ko/docs/stdlib/context) — `Tracer` DI 접점을
  호스팅하는 컨텍스트 시스템입니다.
- [`stdlib/net/weft`](/ko/docs/stdlib/net/weft/overview) — 이 모듈이
  계측 대상으로 삼도록 설계된 서버 측 미들웨어 계층입니다.
