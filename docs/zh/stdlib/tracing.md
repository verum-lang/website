---
sidebar_position: 44
title: "core.tracing — 分布式追踪（兼容 OpenTelemetry）"
description: "兼容 OpenTelemetry 的标识符、Span 上下文、活动 Span、采样器、处理器、导出器（noop、stdout、in-memory、file）、W3C Trace Context 传播以及 TracingTracer 上下文提供程序。"
status: partial
status_detail: "core-tests/tracing 中全部 12 个子模块均已通过解释器一致性测试套件（id、attribute、context、resource、span、sampler、exporter、processor 与 pipeline 为 stable；propagation、provider 与 tracer 为 partial）。自定义协议对象阶段、批量工作线程运行时路径以及完整的原生 AOT 对等性仍为部分支持。"
locale: "zh"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/zh/docs/stdlib/tracing"
---

# `core.tracing` — 分布式追踪 {#core-tracing-distributed-tracing}

**层级：**Ring 3（`runtime`）· **挂载：**`mount core.tracing.*;` 或按子模块挂载 `mount core.tracing.<submodule>.*;`

`core.tracing` 提供 Verum 与 OpenTelemetry 兼容的追踪底座：128 位/64 位标识符、W3C Trace Context 传播、活动 `Span` 句柄、头部采样器、同步与批量处理器、树内导出器（`NoopExporter`、`StdoutExporter`、`InMemoryExporter`、`FileExporter`）以及面向 `core.context.standard.Tracer` 的生产级 `TracingTracer` 提供程序。

本模块将 **API**（埋点代码接触的类型：`Span`、`SpanContext`、`AttributeSet`、`AttributeValue`、`SpanKind`、`SpanStatus`）与 **SDK**（通过 `TracerProvider` 配置的可定制 `采样器 → 处理器 → 导出器` 流水线）分离。流水线各阶段通过封闭句柄枚举（`SamplerHandle`、`ProcessorHandle`、`ExporterHandle`、`IdGeneratorHandle` 与 `TracerHandle`）进行静态分派；前四个枚举均携带一个用于用户协议实现的 `*Custom` 逃生变体（参见[限制](#current-limitations)），而 `TracerHandle` 则在 `ThSdk(Shared<SdkTracer>)` 与 `ThNoop(NoopTracer)` 之间分派。

## 选择追踪组件 {#choosing-a-tracing-component}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 在埋点代码中创建 Span、附加属性/事件/链接并记录状态 | `Span`、`SpanContext`、`AttributeSet`、`SpanKind`、`SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| 控制头部采样率或基于父 Span 的采样继承 | `always_on`、`always_off`、`trace_id_ratio`、`parent_based`、`SamplerHandle` | `core.tracing.sampler` |
| 以同步、批量或向多个接收端的方式转发已完成的 Span | `SimpleProcessor`、`BatchProcessor`、`CompositeProcessor`、`ProcessorHandle` | `core.tracing.processor` |
| 将 Span 输出到标准输出、内存测试捕获、文件或直接丢弃 | `NoopExporter`、`StdoutExporter`、`InMemoryExporter`、`FileExporter`、`ExporterHandle` | `core.tracing.exporter` |
| 传播 W3C `traceparent`/`tracestate` 请求头或桥接 `core.context.standard.Tracer` | `W3CTraceContext`、`inject_traceparent`、`extract_traceparent`、`TracingTracer` | `core.tracing.{propagation, provider}` |
| 收集聚合计数器、仪表与延迟直方图而非逐请求追踪 | [`core.metrics`](./metrics) | 同级遥测模块 |

## 规范对齐 {#spec-alignment}

| 规范 | 覆盖范围 |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API、`SpanKind`、状态格、属性、事件、链接 |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | 采样器、处理器、导出器与 `TracerProvider` 流水线 |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP 请求头编解码器 |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | 进程级属性（`service.name`、`service.version`、`schema_url`） |

## 模块布局 {#module-layout}

| 子模块 | 公开接口 |
| --- | --- |
| `core.tracing.id` | `TraceId`、`SpanId`、`generate_trace_id`、`generate_span_id`、`IdGenerator` 协议、`DefaultIdGenerator`、`IdGeneratorHandle`、`default_id_generator`、`custom_id_generator` |
| `core.tracing.context` | `SpanContext`、`TraceFlags`、`TraceState`、`TRACESTATE_MAX_MEMBERS`、`TRACESTATE_MAX_KEY_LEN`、`TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`、`AttributeKind`、`AttributeSet`、`ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — 进程级遥测属性 |
| `core.tracing.data` | 冻结数据层与核心实现：`SpanKind`、`SpanStatus`、`SpanStatusCode`、`SpanEvent`、`SpanLink`、`SpanData`、`TraceExportResult`、`ExportError`、`ExportErrorKind`、`clone_event_list`、`clone_link_list` |
| `core.tracing.sampler` | `Sampler` 协议、`SamplingDecision`、`SamplingResult`、`SamplerHandle`、`AlwaysOn`、`AlwaysOff`、`TraceIdRatio`、`ParentBased`、`always_on`、`always_off`、`trace_id_ratio`、`parent_based`、`custom_sampler` |
| `core.tracing.exporter` | `SpanExporter` 协议、`ExporterHandle`、`NoopExporter`、`StdoutExporter`、`InMemoryExporter`、`FileExporter` |
| `core.tracing.processor` | `SpanProcessor` 协议、`ProcessorHandle`、`SimpleProcessor`、`BatchProcessor`、`BatchConfig`、`CompositeProcessor` |
| `core.tracing.span` | `Span`（活动句柄）、`SpanInner`、`SPAN_EVENT_LIMIT`、`SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` 协议、`TracerHandle`、`SdkTracer`、`NoopTracer`、`TracerProvider`、`TracerProviderBuilder`、`get_tracer`、`set_global_tracer_provider`、`global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — 将 `core.context.standard.Tracer` 桥接至全局 `TracerProvider` 的生产级提供程序 |
| `core.tracing.propagation` | `TextMapPropagator` 协议、`W3CTraceContext`、`inject_traceparent`、`extract_traceparent` |

伞形命名空间 `core.tracing.*` 重导出了上述主要接口，包括 `FileExporter` 与 `TracingTracer`。

## 快速开始 {#quick-start}

构建本地 `TracerProvider`，启动一个带属性的已采样 `Span`，往返传播其 W3C `traceparent` 请求头，标记其状态，然后优雅关闭流水线：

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

## 流水线 {#pipeline}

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

每个 `TracerProvider` 拥有一个采样器、一个可选的处理器（当注册多个处理器时通过 `CompositeProcessor` 扇出）、一个 ID 生成器以及一个共享的 `Resource`。通过 `Span.end()` 结束 Span 会将其冻结为 `SpanData` 并投递给已挂载的处理器；按设计，未调用 `end()` 就被丢弃的 Span 将被直接抛弃。

## 配置与初始化 {#setup}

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

在启动时安装一次提供程序，并为每个组件解析一次追踪器（tracer）：

- 安装新的替代提供程序时，先前的提供程序以及已分发出去的任何追踪器仍可继续使用；如果先前的提供程序持有尚未刷出的 Span，请先对其调用 `shutdown(timeout)`。

### 选择导出器 {#choosing-an-exporter}

| 导出器 | 句柄构造函数 | 最适合 |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | 生产环境基准测试或以极低开销禁用遥测 |
| `StdoutExporter` | `ExporterHandle.stdout()` | 本地 CLI 开发与容器日志采集器 |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | 断言精确导出 `SpanData` 的单元测试与集成测试 |
| `FileExporter` | `ExporterHandle.file(path)` | 将追踪数据离线捕获到本地 JSONL/日志文件 |
- 在安装任何提供程序之前，`global_tracer_provider()` 返回一个新的空操作（no-op）提供程序。不含任何处理器的提供程序会创建 `NoopTracer` 句柄，它仍会传播有效的父上下文。
- `ProcessorHandle.batch(...)` 与 `ProcessorHandle.batch_with(...)` 使用 `spawn_detached` 派生后台工作线程，因此需要处于活动状态的异步运行时。`ProcessorHandle.simple(...)` 则是同步的。

## 标识符（`core.tracing.id`） {#identifiers-core-tracing-id}

| 类型 | 字节数 | 十六进制位数 | 无效哨兵值 |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | 全零 |
| `SpanId` | 8 | 16 | 全零 |

两个类型均包装定长字节数组（`[UInt8; 16]` 与 `[UInt8; 8]`），可通过 `from_bytes` 或 `invalid()` 构造，通过 `as_bytes()` 与 `is_invalid()` 检查，通过 `to_hex()`（小写）与 `from_hex(&[Byte]) -> Maybe<Self>`（不区分大小写，长度错误或存在非十六进制字节时返回 `Maybe.None`）转换，并实现了 `PartialEq`、`Eq`、`Hash`、`Display`（规范小写十六进制）与 `Debug`。

### ID 生成 {#id-generation}

`generate_trace_id()` 与 `generate_span_id()` 从平台 CSPRNG 内建函数（`@intrinsic("random_u64")`）抽取 64 位字——与 RFC 9562 UUID 使用相同的熵源——从而保证输出非零且在 `TraceIdRatio` 使用的低 63 位上均匀分布。尽管如此，请勿将 trace ID 或 span ID 用作安全令牌。

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` 可选择 `default_id_generator()`（`DefaultIdGenerator`，委托给平台 CSPRNG `generate_trace_id()` / `generate_span_id()`）或 `custom_id_generator(Shared<dyn IdGenerator>)`（受下文自定义阶段限制约束）。

## `SpanContext`、`TraceFlags` 与 `TraceState`（`core.tracing.context`） {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` 是全零的“无父级”哨兵值；当且仅当 `trace_id` 与 `span_id` 均非零时，`is_valid()` 为 `true`。
- 访问器（`trace_id()`、`span_id()`、`flags()`、`trace_state()`、`is_remote()`、`is_sampled()`）返回拥有所有权的副本。
- `TraceFlags` 包装 W3C 标志字节（`new`、`default`、`sampled`、`is_sampled`、`with_sampled(Bool)`、`to_byte()`）。
- `TraceState` 是一个不可变风格的 W3C §3.3 厂商列表（`empty`、`len`、`is_empty`、`get(&key) -> Maybe<Text>`、`with(key, value) -> TraceState`、`entries()`、`clone()`）。`with` 按 W3C 规则将新增/更新的键前置到列表头部，并拒绝空键或超过 `TRACESTATE_MAX_KEY_LEN`（256）、`TRACESTATE_MAX_VALUE_LEN`（256）或 `TRACESTATE_MAX_MEMBERS`（32）的条目。

## 属性与 `Resource`（`core.tracing.attribute`、`core.tracing.resource`） {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` 涵盖八种 OpenTelemetry 值变体：`Text(Text)`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`TextArray(List<Text>)`、`BoolArray(List<Bool>)`、`IntArray(List<Int>)` 和 `FloatArray(List<Float>)`，具有 `.kind() -> AttributeKind`（`KText` .. `KFloatArray`）与基于值的 `Eq`。

`AttributeSet`（`new`、`with_capacity`、`len`、`is_empty`、`get(&key) -> Maybe<AttributeValue>`、`set(key, value) -> Bool`、`entries()`、`clone()`）保留插入顺序，并实现了 `PartialEq` 与 `Eq`（对顺序敏感）。`set` 原地替换已存在的键，并在达到 `ATTRIBUTE_COUNT_LIMIT`（`128`）个条目后静默丢弃后续插入并返回 `false`，从而确保埋点绝不会导致被追踪的请求失败。

`Resource` 将进程级共享属性附加到每个 Span 上：

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

构造器与方法：`Resource.empty()`、`Resource.service(&name, &version)`、`Resource.from_attributes(set)`、`.with_attribute(key, value)`、`.with_schema_url(url)`、`.merge(&other)`（键冲突与非空 `schema_url` 以 `other` 为准）、`.attributes()`、`.schema_url()`、`.attributes_count()`、`.clone()` 以及 `Eq`。

## Span（`core.tracing.span`、`core.tracing.data`） {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` 与 `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`：`KindInternal`、`KindClient`、`KindServer`、`KindProducer`、`KindConsumer`。
- `SpanStatusCode`：`Unset`、`Ok`、`Error`。
- `SpanStatus`：`SpanStatus.unset()`、`SpanStatus.ok()`、`SpanStatus.error(description)`、`.code()`、`.description()`。

`Span.set_status` 强制执行 OpenTelemetry 状态转换格：

| 当前状态 | 请求 `Ok` | 请求 `Error` |
| --- | --- | --- |
| `Unset` | 应用 | 应用 |
| `Ok` | 忽略 | 应用 |
| `Error` | 忽略 | 忽略（终态） |

### 启动、修改与结束 Span {#starting-mutating-and-ending-a-span}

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

关键生命周期保证：

- 被采样丢弃（`SamplingDecision.Drop`）的 Span 会返回一个带有有效 `SpanContext` 的非记录 `Span`，以确保出站 `traceparent` 请求头保留链路连续性。
- `Span.clone()` 共享同一个记录与完成状态，且 `Span` 实现了 `Display` 与 `Debug`。`context()` 与 `is_recording()` 是无锁操作。
- 上限会被静默强制执行：`ATTRIBUTE_COUNT_LIMIT`（128）、`SPAN_EVENT_LIMIT`（128）、`SPAN_LINK_LIMIT`（128）。
- `end()` 与 `end_at(instant)` 具有幂等性：首次调用在锁保护下密封 Span 并释放锁，随后将不可变的 `SpanData` 投递给处理器。后续的修改和 `end()` 调用均为空操作。
- `SpanData` 为 `name()`、`context()`、`parent_span_id()`、`kind()`、`start_time()`、`start_system_time()`、`end_time()`、`duration()`、`end_system_time()`、`attributes()`、`events()`、`links()`、`status()`、`resource()`、`instrumentation_scope()` 和 `instrumentation_version()` 公开了返回自有值的访问器。

## 采样器（`core.tracing.sampler`） {#samplers-core-tracing-sampler}

`SamplingDecision` 具有三个变体：`Drop`（不记录、不导出，上下文仍继续传播）、`RecordOnly`（仅本地记录，永不导出）以及 `RecordAndSample`（记录并导出，设置已采样标志）。

| 工厂函数（`SamplerHandle`） | 决策规则 |
| --- | --- |
| `always_on()` | 无条件返回 `RecordAndSample` |
| `always_off()` | 无条件返回 `Drop` |
| `trace_id_ratio(r: Float)` | 基于 `TraceId` 低 63 位的确定性采样：当且仅当 `key < r * 2^63` 时采样（`r >= 1.0` 时全部采样且不溢出） |
| `parent_based(root)` | 根 Span 咨询 `root`；子 Span 遵循父级的已采样标志（默认 `TracerProvider` 采样器为 `parent_based(always_on())`） |
| `custom_sampler(Shared<dyn Sampler>)` | 用户 `Sampler` 实现（参见[限制](#current-limitations)） |

## 处理器（`core.tracing.processor`） {#processors-core-tracing-processor}

| 句柄（`ProcessorHandle`） | 模式 | 说明 |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | 同步（`SimpleProcessor`） | 在 `on_end` 时将每个已采样的 Span 作为单元素批次导出 |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 异步工作线程（`BatchProcessor`） | 有界通道 + 分离的工作任务；队列满时丢弃并递增 `dropped_spans()` |
| `ProcessorHandle.composite(children)` | 扇出（`CompositeProcessor`） | 将 `SpanData` 克隆给每个子处理器（最后一个直接接管所有权）；`force_flush` / `shutdown` 按首个失败优先原则合并结果 |
| `ProcessorHandle.noop()` | 空操作 | 丢弃所有 Span |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | 自定义 | 用户 `SpanProcessor` 实现（参见[限制](#current-limitations)） |

`BatchConfig.default()` 将 `max_queue_size` 设为 `2048`、`scheduled_delay` 设为 `5 s`、`max_export_batch_size` 设为 `512`、`export_timeout` 设为 `30 s`（构建器方法：`with_queue_size`、`with_scheduled_delay`、`with_max_export_batch_size`、`with_export_timeout`）。`SimpleProcessor` 与 `BatchProcessor` 均会跳过未采样的（`RecordOnly`）Span。`force_flush(timeout)` 与 `shutdown(timeout)` 作为排空屏障运行，在入队与工作线程确认之间共享同一个截止时间，并在失败时返回 `QueueFull`、`Timeout` 或 `ShutDown`。

## 导出器（`core.tracing.exporter`） {#exporters-core-tracing-exporter}

`SpanExporter` 扩展自 `Send + Sync`，包含 `export(&self, spans: &List<SpanData>) -> TraceExportResult`、`force_flush(&self, timeout: Duration) -> TraceExportResult` 与 `shutdown(&self, timeout: Duration) -> TraceExportResult`。

| 句柄（`ExporterHandle`） | 具体类型 | 行为 |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | 丢弃所有 Span |
| `ExporterHandle.stdout()` | `StdoutExporter` | 由互斥锁串行化的按行输出至标准输出的人类可读 Span 记录 |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | 用于测试的共享内存缓冲区（`lines_len()`、`take_text()`、`clone()`） |
| `ExporterHandle.file(path: Text)` | `FileExporter` | 将换行符分隔的 Span 行追加写入 `path`（每批次执行读-追加-写；适用于开发/测试体量；I/O 错误返回 `ExportErrorKind.Transport`） |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | 自定义 | 用户 `SpanExporter` 实现（参见[限制](#current-limitations)） |

`StdoutExporter`、`InMemoryExporter` 与 `FileExporter` 生成的渲染行格式如下：

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### 结构化流水线错误 {#structured-pipeline-errors}

`TraceExportResult` 为 `Success | Failure(ExportError)`，支持 `is_success()`、`is_failure()`、`clone()` 以及首个失败优先的 `combine(other)`。

`ExportErrorKind` 对导出失败进行分类，并实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`：

| 变体 | `Display` | `Debug` | 默认 `retryable` 构造器 |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)`（`true`） |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)`（`true`） |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)`（`false`） |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()`（`true`） |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()`（`false`） |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)`（`false`） |

`ExportError` 携带 `kind: ExportErrorKind`、`message: Text` 与 `retryable: Bool`（可通过 `kind()`、`message()`、`is_retryable()`、`clone()` 访问，另提供 `ExportError.new(kind, message, retryable)`）。`ExportError` 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`：`Display` 与 `Debug` 均格式化为 `export error [<kind>, <retryable|permanent>]: <message>`，相等性则按结构比较 `(kind, message, retryable)`。

## W3C Trace Context 传播（`core.tracing.propagation`） {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` 针对 HTTP 请求头列表 `List<(Text, Text)>` 实现了 `TextMapPropagator`（`inject`、`extract`、`fields`），并辅以单请求头辅助函数 `inject_traceparent(&ctx) -> Text` 与 `extract_traceparent(&raw) -> SpanContext`。

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // 有效时 is_remote == true

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- `traceparent` 格式：`00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`（严格 55 字节，版本 `"00"`，提取时不区分十六进制大小写，拒绝全零的 trace/span ID）。
- `tracestate` 解析会裁剪可选空白符，跳过畸形条目，上限为 32 个成员，并忽略超过 4096 字节的请求头。

## 上下文系统集成（`core.tracing.provider`） {#context-system-integration-core-tracing-provider}

`core.context.standard` 声明了 `context Tracer`，而 `core.tracing.provider.TracingTracer`（重导出为 `core.tracing.TracingTracer`）是附带的生产级提供程序，将该依赖注入接缝桥接到全局 `TracerProvider`：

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

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | 从全局提供程序解析一个具名 `TracerHandle`，并带有空的活动 Span 栈 |
| `start_span` | `fn(&self, name: Text) -> Span` | 自动以最内层活动 Span 为父级（若栈为空则启动新的根 Span）启动 Span，并将其压入内部可变的 LIFO 栈 |
| `end_span` | `fn(&self, span: Span)` | 调用 `span.end()` 并移除匹配 `span.context().span_id()` 的最内层栈条目（乱序结束会保留内层 Span 处于打开状态） |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | 在最内层活动 Span 上设置一个 `Text` 属性 |
| `add_event` | `fn(&self, name: Text)` | 向最内层活动 Span 添加一个带时间戳的事件 |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | 返回最内层活动 Span 的 32 位十六进制 W3C trace ID，或 `Maybe.None` |

## 限制与性能预算 {#limits-and-performance-budgets}

| 常量 / 限制 | 模块 | 值 |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 每个 `AttributeSet` 最多 128 项 |
| `SPAN_EVENT_LIMIT` | `span` | 每个 `Span` 最多 128 个事件 |
| `SPAN_LINK_LIMIT` | `span` | 每个 `Span` 最多 128 个链接 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` 队列 / 批次 / 延迟 / 超时 | `processor` | 2048 / 512 / 5 s / 30 s |

所有限制均以静默方式强制执行，不会抛出错误或阻塞被追踪的请求。在热路径上，未采样或已结束的 Span 仅通过一次 `Bool` 检查和一次原子加载即可短路返回；记录型变更会获取每个 Span 各自的互斥锁，并在上述上限内执行写时复制；句柄分派则编译为直接变体匹配。

## 限制 {#current-limitations}

1. **自定义（`*Custom`）流水线阶段尚不可调用。** VBC 解释器中的协议对象动态分派（`Shared<dyn Sampler>`、`Shared<dyn SpanProcessor>`、`Shared<dyn SpanExporter>`、`Shared<dyn IdGenerator>`）尚未就绪：构造并配置自定义阶段可以成功，但调用时会触发 panic。在协议对象动态分派落地前，请使用树内的封闭世界句柄。
2. **`SpanProcessor.on_start` 接收的是 `&SpanContext`，而非活动 `Span`。** 处理器可以观测到 Span 启动，但无法在 `on_start` 期间原地修改 Span 属性。
3. **树内导出器仅包括 `noop`、`stdout`、`in_memory` 与 `file`。** 线协议导出器（OTLP/gRPC、OTLP/HTTP、Jaeger、Zipkin）位于 `SpanExporter` 之后的树外，并受限制 1 约束。`FileExporter` 每批次执行读-追加-写，适用于开发/测试体量而非高吞吐量生产流。
4. **`TracerHandle.start_span` 需要显式指定父级。** 直接调用 `TracerHandle.start_span` 时必须传入显式的 `&SpanContext` 父级；若需在任务内自动按 LIFO 追踪当前 Span 作为父级，请通过 `Tracer` 依赖注入上下文使用 `TracingTracer`。
5. **部分原生 AOT 对等性与批量工作线程覆盖。** 标识符、上下文、Span 与采样器套件已在 AOT 下通过；完整的原生对等性与异步批量工作线程覆盖仍为部分支持。

## 状态 {#status}

| 子模块 | 状态 | 一致性测试套件 |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| 端到端投递流水线 | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## 另请参阅 {#see-also}

- [`core.metrics`](/zh/docs/stdlib/metrics) — 与单事件追踪互补的聚合指标埋点。
- [`core.context`](/zh/docs/stdlib/context) — 承载 `Tracer` 上下文接缝的依赖注入系统。
- [`core.net`](/zh/docs/stdlib/net) — 在服务间传播 W3C Trace Context 请求头的网络协议栈。
