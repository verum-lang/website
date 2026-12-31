---
sidebar_position: 44
title: "core.tracing — 분산 추적(OpenTelemetry 호환)"
description: "OpenTelemetry 호환 식별자, 스팬 컨텍스트, 라이브 스팬, 샘플러, 프로세서, 익스포터(noop, stdout, in-memory, file), W3C Trace Context 전파 및 TracingTracer 컨텍스트 프로바이더입니다."
status: partial
status_detail: "core-tests/tracing의 12개 하위 모듈 전체에서 인터프리터 적합성 스위트가 통과합니다(id, attribute, context, resource, span, sampler, exporter, processor 및 pipeline은 stable, propagation, provider 및 tracer는 partial). 사용자 정의 프로토콜 객체 단계, 배치 워커 런타임 경로 및 전체 네이티브 AOT 동등성은 부분적입니다."
locale: "ko"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/ko/docs/stdlib/tracing"
---

# `core.tracing` — 분산 추적 {#core-tracing-distributed-tracing}

**계층:** Ring 3 (`runtime`) · **마운트:** `mount core.tracing.*;` 또는 하위 모듈별 `mount core.tracing.<submodule>.*;`

`core.tracing`은 Verum의 OpenTelemetry 호환 추적 기반 계층을 제공합니다: 128비트/64비트 식별자, W3C Trace Context 전파, 라이브 `Span` 핸들, 헤드 기반 샘플러, 동기 및 배치 프로세서, 내장 익스포터(`NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`), 그리고 `core.context.standard.Tracer`용 프로덕션 `TracingTracer` 프로바이더를 포함합니다.

이 모듈은 계측 코드가 다루는 **API**(`Span`, `SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`)와 `TracerProvider`로 구성되는 **SDK**(샘플러 → 프로세서 → 익스포터 파이프라인)를 분리합니다. 파이프라인 단계들은 닫힌 핸들 열거형(`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`, 및 `TracerHandle`)을 통해 정적으로 디스패치되며, 앞의 네 가지는 사용자 프로토콜 구현을 위한 `*Custom` 탈출 배리언트를 가지고([제한 사항](#current-limitations) 참조), `TracerHandle`은 `ThSdk(Shared<SdkTracer>)`와 `ThNoop(NoopTracer)` 사이에서 디스패치됩니다.

## 추적 컴포넌트 선택하기 {#choosing-a-tracing-component}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 계측 코드에서 스팬 생성, 속성/이벤트/링크 부착 및 상태 기록 | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| 헤드 기반 샘플링 비율 또는 부모 기반 상속 제어 | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| 완료된 스팬을 동기, 배치 또는 다중 싱크로 전달 | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| 스팬을 표준 출력, 인메모리 테스트 캡처, 파일로 내보내거나 폐기 | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| W3C `traceparent`/`tracestate` 헤더 전파 또는 `core.context.standard.Tracer` 브리지 | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| 요청별 추적 대신 집계 카운터, 게이지 및 지연 시간 히스토그램 수집 | [`core.metrics`](./metrics) | 형제 텔레메트리 모듈 |

## 명세 준수 {#spec-alignment}

| 명세 | 범위 |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API, `SpanKind`, 상태 격자, 속성, 이벤트, 링크 |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | 샘플러, 프로세서, 익스포터 및 `TracerProvider` 파이프라인 |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP 헤더 코덱 |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | 프로세스 전역 속성 (`service.name`, `service.version`, `schema_url`) |

## 모듈 구성 {#module-layout}

| 하위 모듈 | 공개 표면 |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, `IdGenerator` 프로토콜, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — 프로세스 전역 텔레메트리 속성 |
| `core.tracing.data` | 불변 데이터 계층 및 핵심 구현: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | `Sampler` 프로토콜, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | `SpanExporter` 프로토콜, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | `SpanProcessor` 프로토콜, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (라이브 핸들), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` 프로토콜, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — `core.context.standard.Tracer`를 전역 `TracerProvider`에 연결하는 프로덕션 프로바이더 |
| `core.tracing.propagation` | `TextMapPropagator` 프로토콜, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

엄브렐러 `core.tracing.*` 네임스페이스는 `FileExporter`와 `TracingTracer`를 포함한 이 주요 표면을 재내보냅니다.

## 빠른 시작 {#quick-start}

로컬 `TracerProvider`를 구성하고 속성이 포함된 샘플링된 `Span`을 시작한 뒤, W3C `traceparent` 헤더를 왕복 변환하고 상태를 표시한 다음 파이프라인을 깔끔하게 종료합니다:

```verum
mount core.collections.List;
mount core.time.duration.Duration;
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.SpanContext;
mount core.tracing.data.{SpanKind, SpanLink, SpanStatus};
mount core.tracing.exporter.ExporterHandle;
mount core.tracing.processor.ProcessorHandle;
mount core.tracing.propagation.{extract_traceparent, inject_traceparent};
mount core.tracing.resource.Resource;
mount core.tracing.sampler.always_on;
mount core.tracing.tracer.TracerProvider;

fn main() {
    let provider = TracerProvider.builder()
        .with_resource(Resource.service(&"billing".to_text(), &"1.0".to_text()))
        .with_sampler(always_on())
        .with_processor(ProcessorHandle.simple(ExporterHandle.noop()))
        .build();

    let tracer = provider.tracer(&"billing.api".to_text(), &"1.0".to_text());
    let mut attrs = AttributeSet.new();
    let _ = attrs.set("http.method", AttributeValue.Text("POST"));
    let links: List<SpanLink> = List.new();

    let span = tracer.start_span(
        &"charge_card".to_text(),
        SpanKind.KindServer,
        attrs,
        links,
        &SpanContext.invalid(),
    );
    assert(span.is_recording());

    // W3C traceparent propagation round-trip
    let header = inject_traceparent(&span.context());
    let extracted = extract_traceparent(&header);
    assert(extracted.is_valid());
    assert_eq(extracted.trace_id(), span.context().trace_id());

    span.set_status(SpanStatus.ok());
    span.end();
    assert(!span.is_recording());
    assert(provider.shutdown(Duration.from_secs(1)).is_success());
}
```

## 파이프라인 {#pipeline}

```mermaid
flowchart LR
    I[Instrumentation] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

`TracerProvider`는 하나의 샘플러, 하나의 선택적 프로세서(여러 프로세서가 등록되면 `CompositeProcessor`를 통해 팬아웃됨), 하나의 ID 생성기, 그리고 하나의 공유 `Resource`를 소유합니다. `Span.end()`를 통해 스팬을 종료하면 스팬이 `SpanData`로 동결되어 연결된 프로세서로 전달되며, `end()`를 호출하지 않고 스팬을 드롭하면 설계상 폐기됩니다.

## 설정 {#setup}

```verum
mount core.tracing.tracer.{
    TracerProvider, set_global_tracer_provider, global_tracer_provider, get_tracer,
};
mount core.tracing.resource.Resource;
mount core.tracing.sampler.{always_on, parent_based};
mount core.tracing.processor.ProcessorHandle;
mount core.tracing.exporter.ExporterHandle;
mount core.time.duration.Duration;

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
// ...
let _ = global_tracer_provider().shutdown(Duration.from_secs(5));
```

시작 시 프로바이더를 한 번 설치하고 컴포넌트마다 트레이서를 한 번씩 얻으십시오:

- 교체용 프로바이더를 설치하더라도 이전 프로바이더와 이미 발급된 트레이서는 계속 사용할 수 있습니다. 이전 프로바이더가 버퍼링된 스팬을 보유하고 있다면 먼저 `shutdown(timeout)`을 호출하십시오.

### 익스포터 선택하기 {#choosing-an-exporter}

| 익스포터 | 핸들 생성자 | 가장 적합한 용도 |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | 최소 오버헤드가 필요한 프로덕션 벤치마크 또는 텔레메트리 비활성화 |
| `StdoutExporter` | `ExporterHandle.stdout()` | 로컬 CLI 개발 및 컨테이너 로그 수집기 |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | 내보낸 `SpanData`를 정확히 단언하는 단위 및 통합 테스트 |
| `FileExporter` | `ExporterHandle.file(path)` | 로컬 JSONL/로그 파일로의 오프라인 트레이스 캡처 |
- 어떤 프로바이더도 설치되기 전에 `global_tracer_provider()`는 새 no-op 프로바이더를 반환합니다. 프로세서가 0개인 프로바이더는 유효한 부모 컨텍스트를 계속 전파하는 `NoopTracer` 핸들을 생성합니다.
- `ProcessorHandle.batch(...)`와 `ProcessorHandle.batch_with(...)`는 `spawn_detached`로 백그라운드 워커를 생성하므로 활성 비동기 런타임이 필요합니다. `ProcessorHandle.simple(...)`은 동기식입니다.

## 식별자 (`core.tracing.id`) {#identifiers-core-tracing-id}

| 타입 | 바이트 | 16진수 자릿수 | 무효 센티넬 |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | 모두 0 |
| `SpanId` | 8 | 16 | 모두 0 |

두 타입 모두 고정 크기 바이트 배열(`[UInt8; 16]` 및 `[UInt8; 8]`)을 감싸며, `from_bytes` 또는 `invalid()`로 생성하고, `as_bytes()`와 `is_invalid()`로 검사하며, `to_hex()`(소문자)와 `from_hex(&[Byte]) -> Maybe<Self>`(대소문자 구분 없는 16진수, 길이가 틀리거나 16진수 바이트가 아니면 `Maybe.None` 반환)로 변환하고, `PartialEq`, `Eq`, `Hash`, `Display`(정규 소문자 16진수) 및 `Debug`를 구현합니다.

### ID 생성 {#id-generation}

`generate_trace_id()`와 `generate_span_id()`는 플랫폼 CSPRNG 내장 함수(`@intrinsic("random_u64")`)—RFC 9562 UUID가 사용하는 것과 동일한 엔트로피 소스—에서 64비트 워드를 추출하여 0이 아닌 출력과 `TraceIdRatio`가 사용하는 하위 63비트 전반의 균일 분포를 보장합니다. 그렇더라도 트레이스나 스팬 ID를 보안 토큰으로 취급하지 마십시오.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle`은 `default_id_generator()`(플랫폼 CSPRNG `generate_trace_id()` / `generate_span_id()`에 위임하는 `DefaultIdGenerator`) 또는 `custom_id_generator(Shared<dyn IdGenerator>)`(아래 사용자 정의 단계 제한 사항 적용) 중 하나를 선택합니다.

## `SpanContext`, `TraceFlags` 및 `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()`는 모두 0인 "부모 없음" 센티넬이며, `is_valid()`는 `trace_id`와 `span_id`가 모두 0이 아닐 때만 `true`입니다.
- 접근자(`trace_id()`, `span_id()`, `flags()`, `trace_state()`, `is_remote()`, `is_sampled()`)는 소유된 복사본을 반환합니다.
- `TraceFlags`는 W3C 플래그 바이트를 감쌉니다(`new`, `default`, `sampled`, `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState`는 불변 스타일의 W3C §3.3 벤더 리스트입니다(`empty`, `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`, `entries()`, `clone()`). `with`는 W3C 규칙에 따라 새/갱신 키를 앞에 추가하며 빈 키나 `TRACESTATE_MAX_KEY_LEN`(256), `TRACESTATE_MAX_VALUE_LEN`(256), `TRACESTATE_MAX_MEMBERS`(32)를 초과하는 항목을 거부합니다.

## 속성 및 `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue`는 8가지 OpenTelemetry 값 배리언트(`Text(Text)`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`, `BoolArray(List<Bool>)`, `IntArray(List<Int>)`, `FloatArray(List<Float>)`)를 다루며, `.kind() -> AttributeKind`(`KText` .. `KFloatArray`)와 값 기반 `Eq`를 제공합니다.

`AttributeSet`(`new`, `with_capacity`, `len`, `is_empty`, `get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`, `clone()`)은 삽입 순서를 보존하며 `PartialEq`와 `Eq`를 구현합니다(순서에 민감). `set`은 기존 키를 제자리에서 교체하며, `ATTRIBUTE_COUNT_LIMIT`(`128`)개 항목에 도달하면 계측이 추적 대상 요청을 실패시키지 않도록 삽입을 조용히 버리고 `false`를 반환합니다.

`Resource`는 모든 스팬에 공유 프로세스 전역 속성을 부착합니다:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

생성자 및 메서드: `Resource.empty()`, `Resource.service(&name, &version)`, `Resource.from_attributes(set)`, `.with_attribute(key, value)`, `.with_schema_url(url)`, `.merge(&other)`(키 충돌 및 비어 있지 않은 `schema_url`에서 `other`가 우선), `.attributes()`, `.schema_url()`, `.attributes_count()`, `.clone()`, `Eq`.

## 스팬 (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` 및 `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status`는 OpenTelemetry 전이 격자를 강제합니다:

| 현재 상태 | `Ok` 요청 | `Error` 요청 |
| --- | --- | --- |
| `Unset` | 적용 | 적용 |
| `Ok` | 무시 | 적용 |
| `Error` | 무시 | 무시 (최종 상태) |

### 스팬 시작, 변경 및 종료 {#starting-mutating-and-ending-a-span}

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.SpanContext;

let parent = SpanContext.invalid();
let mut attrs = AttributeSet.new();
let _ = attrs.set("http.method", AttributeValue.Text("GET"));
let links: List<SpanLink> = List.new();

let span = tracer.start_span(
    &"handle_request".to_text(),
    SpanKind.KindServer,
    attrs,
    links,
    &parent,
);

span.set_attribute("http.status_code", AttributeValue.Int(200));
span.add_event_now("request.validated");
span.add_link(SpanLink.new(parent, AttributeSet.new()));
span.update_name("handle_request GET /orders");
span.record_exception(&"TimeoutError".to_text(), &"upstream timed out".to_text());
span.set_status(SpanStatus.ok());
span.end();
```

주요 수명주기 보장 사항:

- 샘플링에서 제외된(`SamplingDecision.Drop`) 스팬은 아웃바운드 `traceparent` 헤더가 트레이스 연속성을 보존하도록 유효한 `SpanContext`를 담은 비기록 `Span`을 반환합니다.
- `Span.clone()`은 동일한 기록 및 완료 상태를 공유하며, `Span`은 `Display`와 `Debug`를 구현합니다. `context()`와 `is_recording()`은 락프리입니다.
- 상한은 조용히 강제됩니다: `ATTRIBUTE_COUNT_LIMIT`(128), `SPAN_EVENT_LIMIT`(128), `SPAN_LINK_LIMIT`(128).
- `end()`와 `end_at(instant)`는 멱등적입니다: 첫 번째 호출이 락 아래에서 스팬을 봉인하고, 프로세서에 불변 `SpanData`를 전달하기 전에 락을 해제합니다. 이후의 변경 및 `end()` 호출은 no-op입니다.
- `SpanData`는 `name()`, `context()`, `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`, `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`, `links()`, `status()`, `resource()`, `instrumentation_scope()` 및 `instrumentation_version()`에 대한 소유된 접근자를 노출합니다.

## 샘플러 (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision`은 세 가지 배리언트를 가집니다: `Drop`(기록 안 함, 내보내지 않음, 컨텍스트는 계속 전파), `RecordOnly`(로컬에만 기록, 내보내지 않음), `RecordAndSample`(기록 및 내보내기, sampled 플래그 설정).

| 팩토리 (`SamplerHandle`) | 결정 규칙 |
| --- | --- |
| `always_on()` | 무조건 `RecordAndSample` |
| `always_off()` | 무조건 `Drop` |
| `trace_id_ratio(r: Float)` | `TraceId`의 하위 63비트에 대해 결정론적: `key < r * 2^63`일 때만 샘플링 (`r >= 1.0`이면 오버플로 없이 모두 샘플링) |
| `parent_based(root)` | 루트 스팬은 `root`에 질의하고, 자식 스팬은 부모의 sampled 플래그를 따름 (기본 `TracerProvider` 샘플러는 `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | 사용자 `Sampler` 구현 ([제한 사항](#current-limitations) 참조) |

## 프로세서 (`core.tracing.processor`) {#processors-core-tracing-processor}

| 핸들 (`ProcessorHandle`) | 모드 | 비고 |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | 동기 (`SimpleProcessor`) | `on_end` 시 샘플링된 각 스팬을 1개 원소 배치로 내보냄 |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 비동기 워커 (`BatchProcessor`) | 유계 채널 + 분리된 워커 태스크; 큐가 가득 차면 드롭하고 `dropped_spans()` 증가 |
| `ProcessorHandle.composite(children)` | 팬아웃 (`CompositeProcessor`) | 각 자식에 `SpanData` 복제(마지막 자식이 소유권 인수); `force_flush` / `shutdown`은 첫 번째 실패 우선 결합 |
| `ProcessorHandle.noop()` | No-op | 모든 스팬 폐기 |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | 사용자 정의 | 사용자 `SpanProcessor` 구현 ([제한 사항](#current-limitations) 참조) |

`BatchConfig.default()`는 `max_queue_size = 2048`, `scheduled_delay = 5 s`, `max_export_batch_size = 512`, `export_timeout = 30 s`를 설정합니다(빌더: `with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`, `with_export_timeout`). `SimpleProcessor`와 `BatchProcessor`는 모두 샘플링되지 않은(`RecordOnly`) 스팬을 건너뜁니다. `force_flush(timeout)`과 `shutdown(timeout)`은 큐 적재와 워커 확인 전반에 걸쳐 하나의 공유 마감 시간을 가지는 드레인 장벽으로 동작하며, 실패 시 `QueueFull`, `Timeout` 또는 `ShutDown`을 반환합니다.

## 익스포터 (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter`는 `Send + Sync`를 확장하며 `export(&self, spans: &List<SpanData>) -> TraceExportResult`, `force_flush(&self, timeout: Duration) -> TraceExportResult`, `shutdown(&self, timeout: Duration) -> TraceExportResult`를 제공합니다.

| 핸들 (`ExporterHandle`) | 구체적 타입 | 동작 |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | 모든 스팬 폐기 |
| `ExporterHandle.stdout()` | `StdoutExporter` | 뮤텍스로 직렬화하여 스팬당 사람이 읽을 수 있는 한 줄을 stdout에 출력 |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | 테스트용 공유 인메모리 버퍼 (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | 줄바꿈으로 구분된 스팬 라인을 `path`에 추가 (배치당 read-append-write; 개발/테스트 볼륨에 적합; I/O 오류는 `ExportErrorKind.Transport` 반환) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | 사용자 정의 | 사용자 `SpanExporter` 구현 ([제한 사항](#current-limitations) 참조) |

`StdoutExporter`, `InMemoryExporter`, `FileExporter`가 렌더링하는 라인 형식:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### 구조화된 파이프라인 오류 {#structured-pipeline-errors}

`TraceExportResult`는 `Success | Failure(ExportError)`이며 `is_success()`, `is_failure()`, `clone()` 및 첫 번째 실패를 유지하는 `combine(other)`를 가집니다.

`ExportErrorKind`는 내보내기 실패를 분류하며 `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다:

| 배리언트 | `Display` | `Debug` | 기본 `retryable` 생성자 |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError`는 `kind: ExportErrorKind`, `message: Text`, `retryable: Bool`을 담고 있습니다(`kind()`, `message()`, `is_retryable()`, `clone()` 및 `ExportError.new(kind, message, retryable)`을 통해 접근 가능). `ExportError`는 `Display`, `Debug`, `PartialEq`, `Eq`를 구현하며, `Display`와 `Debug`는 모두 `export error [<kind>, <retryable|permanent>]: <message>` 형식으로 포맷되고 동등성은 `(kind, message, retryable)`을 구조적으로 비교합니다.

## W3C Trace Context 전파 (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()`는 HTTP 헤더 리스트 `List<(Text, Text)>` 위에서 `TextMapPropagator`(`inject`, `extract`, `fields`)를 구현하며, 단일 헤더 헬퍼 `inject_traceparent(&ctx) -> Text` 및 `extract_traceparent(&raw) -> SpanContext`로 보완됩니다.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // 유효할 때 is_remote == true

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- `traceparent` 형식: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>` (엄격히 55바이트, 버전 `"00"`, 추출 시 대소문자 구분 없는 16진수, 모두 0인 트레이스/스팬 ID 거부).
- `tracestate` 파싱은 선택적 공백을 잘라내고, 잘못된 형식의 항목을 건너뛰며, 최대 32개 멤버로 제한하고, 4096바이트를 초과하는 헤더는 무시합니다.

## 컨텍스트 시스템 통합 (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard`는 `context Tracer`를 선언하며, `core.tracing.provider.TracingTracer`(`core.tracing.TracingTracer`로 재내보내기됨)는 이 DI 이음매를 전역 `TracerProvider`에 연결하는 기본 제공 프로덕션 프로바이더입니다:

```verum
mount core.tracing.{
    TracerProvider, set_global_tracer_provider, TracingTracer,
    ProcessorHandle, ExporterHandle, Resource,
};
mount core.context.standard.Tracer;

fn process_order(order_id: Text) using [Tracer] {
    let span = Tracer.start_span("process_order");

    Tracer.add_attribute("order.id", order_id);
    Tracer.add_event("order.validated");
    let _tid: Maybe<Text> = Tracer.current_trace_id();
    Tracer.end_span(span.clone());
}

fn main() {
    set_global_tracer_provider(
        TracerProvider.builder()
            .with_resource(Resource.service(&"order-service".to_text(), &"1.0.0".to_text()))
            .with_processor(ProcessorHandle.simple(ExporterHandle.file("/tmp/orders.trace")))
            .build()
    );

    provide Tracer = TracingTracer.new("order-service", "1.0.0") {
        process_order("ord-42");
    }
}
```

### `TracingTracer` API {#tracingtracer-api}

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | 빈 열린 스팬 스택을 가지고 전역 프로바이더로부터 명명된 `TracerHandle` 해석 |
| `start_span` | `fn(&self, name: Text) -> Span` | 가장 안쪽의 열린 스팬을 자동으로 부모로 삼아(스택이 비어 있으면 새 루트) 스팬을 시작하고 내부 가변 LIFO 스택에 푸시 |
| `end_span` | `fn(&self, span: Span)` | `span.end()`를 호출하고 `span.context().span_id()`와 일치하는 가장 안쪽 스택 항목을 제거(순서를 벗어난 종료는 안쪽 스팬을 열린 상태로 유지) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | 가장 안쪽의 열린 스팬에 `Text` 속성 설정 |
| `add_event` | `fn(&self, name: Text)` | 가장 안쪽의 열린 스팬에 타임스탬프가 찍힌 이벤트 추가 |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | 가장 안쪽의 열린 스팬의 32자리 16진수 W3C 트레이스 ID 반환, 없으면 `Maybe.None` |

## 상한 및 성능 예산 {#limits-and-performance-budgets}

| 상수 / 상한 | 모듈 | 값 |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | `AttributeSet`당 128 |
| `SPAN_EVENT_LIMIT` | `span` | `Span`당 128 |
| `SPAN_LINK_LIMIT` | `span` | `Span`당 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` 큐 / 배치 / 지연 / 타임아웃 | `processor` | 2048 / 512 / 5 s / 30 s |

모든 상한 강제는 예외를 던지거나 추적 대상 요청을 블로킹하지 않고 조용히 항목을 버립니다. 핫 경로에서 비기록 스팬이나 종료된 스팬은 `Bool` 검사 한 번과 원자적 로드 한 번으로 단락 평가(short-circuit)되며, 기록 변이는 스팬별 뮤텍스를 획득하고 위의 상한으로 제한된 쓰기 시 복사(copy-on-write)를 수행하고, 핸들 디스패치는 직접 배리언트 매치로 컴파일됩니다.

## 제한 사항 {#current-limitations}

1. **사용자 정의(`*Custom`) 파이프라인 단계는 아직 호출할 수 없습니다.** 프로토콜 객체 디스패치(`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`)는 VBC 인터프리터에서 아직 작동하지 않으므로, 사용자 정의 단계를 생성하고 구성하는 것은 성공하지만 호출하면 패닉이 발생합니다. 프로토콜 객체 디스패치가 지원될 때까지 닫힌 집합의 내장 핸들을 사용하십시오.
2. **`SpanProcessor.on_start`는 라이브 `Span`이 아니라 `&SpanContext`를 받습니다.** 프로세서는 스팬 시작을 관측할 수는 있지만 `on_start` 도중에 스팬 속성을 제자리에서 변경할 수는 없습니다.
3. **내장 익스포터는 `noop`, `stdout`, `in_memory`, `file`입니다.** 와이어 프로토콜 익스포터(OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin)는 `SpanExporter` 뒤의 외부 구현에 속하며 제한 사항 1을 상속받습니다. `FileExporter`는 배치당 read-append-write를 사용하므로 고처리량 프로덕션 스트림보다는 개발/테스트 볼륨을 대상으로 합니다.
4. **`TracerHandle.start_span`의 명시적 부모 지정.** 직접적인 `TracerHandle.start_span` 호출은 명시적인 `&SpanContext` 부모를 요구합니다. 태스크 내에서 자동 LIFO 현재 스팬 부모 지정을 사용하려면 `Tracer` DI 컨텍스트를 통해 `TracingTracer`를 사용하십시오.
5. **부분적인 네이티브 AOT 동등성 및 배치 워커 커버리지.** 식별자, 컨텍스트, 스팬 및 샘플러 스위트는 AOT에서 통과하지만, 전체 네이티브 동등성과 비동기 배치 워커 커버리지는 아직 부분적입니다.

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| 종단 간 전달 파이프라인 | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## 함께 보기 {#see-also}

- [`core.metrics`](./metrics.md) — 이벤트별 추적을 보완하는 집계 계측.
- [`core.context`](./context.md) — `Tracer` 컨텍스트 이음매를 호스팅하는 의존성 주입 시스템.
- [`core.net`](./net.md) — 서비스 간에 W3C Trace Context 헤더가 전파되는 네트워킹 스택.
