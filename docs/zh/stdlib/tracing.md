---
title: "core.tracing — 分布式追踪（兼容 OpenTelemetry）"
description: "标识符、Span 上下文、Span、采样器、处理器、导出器以及 W3C Trace Context 传播 —— Verum 框架与驱动程序进行埋点的基础设施。"
status: partial
locale: "zh"
canonicalId: "stdlib/tracing"
canonicalSha256: "61f5cf63ba14e1a5"
slug: "/zh/docs/stdlib/tracing"
---

# `core.tracing` —— 分布式追踪 {#core-tracing-distributed-tracing}

兼容 OpenTelemetry 的追踪原语。`core.tracing` 提供标识符、Span 上下文、Span、采样器、处理器、导出器以及 W3C Trace Context 线缆格式。它被设计为整个平台的统一追踪底座：服务端中间件（Weft）、数据库驱动程序与 RPC 层都将基于该接口进行埋点，从而使各层的 Span 能够拼接为同一条完整的调用链追踪（trace）。

本模块遵循 OpenTelemetry 将 **API**（埋点代码接触的类型：`Span`、`SpanContext`、属性）与 **SDK**（可配置的流水线：采样器 → 处理器 → 导出器，通过 `TracerProvider` 装配）分离的设计。

流水线各阶段通过**句柄枚举**进行选择——`SamplerHandle`、`ProcessorHandle`、`ExporterHandle`、`IdGeneratorHandle`、`TracerHandle`——它们是覆盖树内全部实现的封闭变体类型，并且各自含有一个 `…Custom` 变体，用于承载用户对相应公开协议（`Sampler`、`SpanProcessor`、`SpanExporter`、`IdGenerator`）的实现。内置句柄采用静态分派；`…Custom` 变体则是面向协议对象动态分派的前向兼容接缝（参见[当前限制](#current-limitations)）。

## 规范对齐 {#spec-alignment}

| 规范 | 覆盖范围 |
|------|----------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API、`SpanKind`、状态、属性、事件、链接 |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | 采样器 / 处理器 / 导出器流水线 |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP 请求头编码 |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | 进程级属性（`service.name`、`service.version`） |

## 模块布局 {#module-layout}

| 子模块 | 公开接口 |
|--------|----------|
| `core.tracing.id` | `TraceId`、`SpanId`、`generate_trace_id`、`generate_span_id`、`IdGenerator` 协议、`DefaultIdGenerator`、`IdGeneratorHandle`、`default_id_generator`、`custom_id_generator` |
| `core.tracing.context` | `SpanContext`、`TraceFlags`、`TraceState` |
| `core.tracing.attribute` | `AttributeValue`、`AttributeKind`、`AttributeSet`、`ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` —— 进程级属性 |
| `core.tracing.data` | 冻结数据层：`SpanKind`、`SpanStatus`、`SpanStatusCode`、`SpanEvent`、`SpanLink`、`SpanData`、`TraceExportResult`、`ExportError`、`ExportErrorKind` |
| `core.tracing.sampler` | `Sampler` 协议、`SamplingDecision`、`SamplingResult`、`SamplerHandle`、`AlwaysOn`、`AlwaysOff`、`TraceIdRatio`、`ParentBased`、工厂函数 |
| `core.tracing.exporter` | `SpanExporter` 协议、`ExporterHandle`、`NoopExporter`、`StdoutExporter`、`InMemoryExporter` |
| `core.tracing.processor` | `SpanProcessor` 协议、`ProcessorHandle`、`SimpleProcessor`、`BatchProcessor`、`BatchConfig`、`CompositeProcessor` |
| `core.tracing.span` | `Span`（活跃句柄）、`SpanInner`、`SPAN_EVENT_LIMIT`、`SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` 协议、`TracerHandle`、`SdkTracer`、`NoopTracer`、`TracerProvider`、`TracerProviderBuilder`、`get_tracer`、`set_global_tracer_provider`、`global_tracer_provider` |
| `core.tracing.propagation` | `TextMapPropagator` 协议、`W3CTraceContext`、`inject_traceparent`、`extract_traceparent` |

扁平化的 `core.tracing.*` 命名空间重导出了上述全部接口；上表列出的子模块路径为本页使用的规范形式。

## 流水线 {#pipeline}

```mermaid
flowchart LR
    I["埋点代码"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[("后端")]
```

SDK 将*决策*（采样器）、*生命周期*（处理器）与*传输*（导出器）解耦，使每一环都可以独立替换。一个 `TracerProvider` 持有一个采样器、一组处理器（当多于一个时通过组合处理器扇出）、一个 ID 生成器以及一个 `Resource`；由它分发出的所有 tracer 共享这些组件。`Span.end()` 将 Span 冻结为 `SpanData` 并递交给关联的处理器——结束一个 Span 才会使其可被导出；未调用 `end()` 即被丢弃的 Span 会被刻意丢弃。

## 初始化配置 {#setup}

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

在启动时安装一次 provider，随后为各个组件获取 tracer。在优雅退出时，向 `global_tracer_provider().shutdown(timeout)` 传入超时时长。全局注册表持有指向已安装 provider 的共享句柄。多次调用 `global_tracer_provider()` 会返回指向同一个 provider 的句柄。每次调用 `get_tracer(name, version)` 都会使用在互斥锁保护下选定的 provider，为该作用域与版本创建一个 tracer。

* 安装新的替换 provider 后，先前的 provider 及其 tracer 对仍持有它们的调用方依然可用。若要刷新其中缓冲的 Span，请对先前的 provider 调用 `shutdown`。
* 在尚未安装之前，`global_tracer_provider()` 返回一个全新的空操作（no-op）provider。处理器列表为空的 provider 会创建仅传播父上下文的空操作 tracer；配置了处理器则会选用 SDK tracer。
* `ProcessorHandle.batch(...)` 通过 `spawn_detached` 启动其工作任务，因此批处理导出需要异步运行时。`ProcessorHandle.simple(...)` 则完全同步。

## 标识符 {#identifiers}

| 类型 | 字节数 | 十六进制位数 | 无效哨兵值 |
|------|--------|--------------|------------|
| `TraceId` | 16 | 32 | 全零 |
| `SpanId`  |  8 | 16 | 全零 |

两种标识符都是普通的定长字节数组（`bytes: [UInt8; 16]` / `[UInt8; 8]`），通过 `from_bytes` 构造，通过 `as_bytes()` 查看，通过 `is_invalid()` 检查，并实现了 `Eq` / `Hash` / `Display` 协议（`Display` 会渲染为规范的小写十六进制字符串）。

十六进制编解码：

* `to_hex()` 生成 `traceparent` 请求头所使用的规范小写形式（32 / 16 个字符）。
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` 接受大写或小写十六进制字符，并在长度不符或存在非十六进制字节时返回 `Maybe.None`。

ID 生成——`generate_trace_id()` / `generate_span_id()`：

* 标识符通过平台 CSPRNG 内建原语抽取 64 位字——与 RFC 9562 UUID 使用相同的熵源——因此具有真随机性，满足 W3C Trace Context Level 2 对随机性的要求，并且能够均匀分布于 `TraceIdRatio` 所依赖的低位比特上。
* 即便如此，切勿将 trace id 或 span id 用作安全令牌。若部署需要不同的生成方案（如 X-Ray 格式、带种子的测试流），可安装自定义生成器：

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` 用于选择生成器来源：`default_id_generator()`（SplitMix64 流）或 `custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`（关于自定义阶段，参见[当前限制](#current-limitations)）。

## `SpanContext`、`TraceFlags`、`TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` 是 Span 可安全跨边界传播的身份标识：

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` —— “无父级”哨兵值（全零 ID）。
* `is_valid()` —— 当且仅当两个 ID 均非全零时为 true。
* `is_remote()` —— 当上下文是从入站请求头中提取（而非在当前进程内创建）时为 true。
* `is_sampled()` —— `flags.is_sampled()` 的简写。
* `clone()` 会复制 ID 与标志位，并对 `trace_state` 条目执行深拷贝（在常见的空状态情形下开销极低）。

`TraceFlags` 封装了单个 W3C 标志字节：第 0 位为 *sampled*，第 1–7 位保留。`with_sampled(Bool)` 返回更新后的副本；`to_byte()` 供请求头编码器使用。

`TraceState` 是 W3C §3.3 定义的厂商列表——按顺序排列的 `key=value` 成员集合，在变更时强制执行规范限制：

| 限制项 | 值 |
|--------|----|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` 采用不可变风格：`with(key, value)` 返回一个将新成员**前置插入**的新状态（按 W3C 规范，最近修改者排在最前），同时替换掉任何同键的旧成员。若键/值超长或列表已满，则保持状态不变。`get(&key)` 返回第一个匹配项。

## 属性 {#attributes}

`AttributeValue` 涵盖 OpenTelemetry 的值形态——四种标量类型加四种同构数组：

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

`kind()` 返回对应的 `AttributeKind` 标签（`KText`、`KBool` 等），以便导出器无需解构即可按形态分派。`AttributeValue` 与 `AttributeSet` 均实现了 `Eq`（对集合而言是顺序敏感的——插入顺序是其契约的一部分）。

`AttributeSet` 是一个按插入顺序排列的键值对集合：

* `set(key, value) -> Bool` 在键已存在时原地替换，否则追加到末尾。当条目数达到 `ATTRIBUTE_COUNT_LIMIT`（128）后，它会返回 `false` 并**静默丢弃**新增条目：追踪系统绝不会因埋点对属性集合大小估算失误而导致请求失败。返回的布尔值供需要统计丢弃次数的调用方使用。
* `get(&key)` 采用线性首次匹配扫描——其设计规模面向 OTel 单 Span 属性预算，而非通用映射表。
* `entries()` 暴露有序的 `(Text, AttributeValue)` 键值对列表供导出器读取。

## `Resource` {#resource}

`Resource` 用于标识产生遥测数据的实体，并以共享（而非拷贝）的方式附加到该 provider 的 tracer 所启动的每一个 Span 上。

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` —— 常用的 `service.name` + `service.version` 组合。
* `Resource.empty()`、`Resource.from_attributes(set)` —— 显式构造形式。
* `merge(&other)` —— 返回合并后的资源：键冲突时 `other` 的属性胜出，且当 `other` 存在 `schema_url` 时优先采用它（遵循 OTel SDK 合并规则）。
* `Eq` 按值比较属性集合（键和值均按插入顺序比对）以及 `schema_url`。

## Span {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // 默认值 —— 无特定角色
    | KindClient     // 出站请求
    | KindServer     // 入站请求
    | KindProducer   // 发送异步投递消息
    | KindConsumer;  // 接收异步投递消息
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

构造器：`SpanStatus.unset()`、`SpanStatus.ok()`、`SpanStatus.error(description)`。除非结果已明确知晓，否则请保持为 `Unset`——否则后端会根据协议语义推断状态。`set_status` 强制遵循 OTel 状态转换格（lattice）：

| 当前状态 | 请求设置为 `Ok` | 请求设置为 `Error` |
|----------|-----------------|--------------------|
| `Unset`  | 应用 | 应用 |
| `Ok`     | 忽略 | 应用 |
| `Error`  | 忽略 | 忽略（终态） |

### 启动 Span {#starting-a-span}

`start_span` 接收完整的参数集合——名称、类型、初始属性、链接以及显式的父上下文。没有默认参数；请显式传入空值：

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // 或从入站请求头提取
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

对于需要记录的 Span，SDK tracer 会：

1. 若父上下文有效则继承其 `TraceId`，否则生成一个新的；
2. 生成新的 `SpanId`；
3. 咨询采样器；
4. 当且仅当采样决策为 `RecordAndSample` 时设置 *sampled* 标志，并采纳采样器返回的 `TraceState`；
5. 当决策为 `Drop` 时，返回一个**仍携带有效上下文的非记录 Span**——从而保证 `traceparent` 连续性能够跨越被采样丢弃的跳点；
6. 当父上下文有效时记录 `parent_span_id`；
7. 同时捕获单调开始时间点与挂钟开始时间（作为导出锚点）；
8. 写入共享的 `Resource` 以及 tracer 的埋点作用域/版本；
9. 在 provider 的处理器上调用 `on_start(&context, parent)`。

### 修改活跃中的 Span {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // 带属性的事件
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

并发与生命周期语义：

* `Span.clone()` 返回指向同一份记录状态的另一个句柄。每个句柄都携带着用于传播的不可变上下文。对正在记录中的 Span 进行格式化时，会短暂加锁以读取当前名称。
* 所有句柄都能观测到重命名和结束状态。结束 Span 会在持锁期间封存数据；此后任何记录属性、名称或事件的尝试均不产生效果。
* `is_recording()` 是无锁的。
* 单 Span 上限：`SPAN_EVENT_LIMIT` = 128 条事件，`SPAN_LINK_LIMIT` = 128 条链接，属性上限由 `ATTRIBUTE_COUNT_LIMIT` 规定。超出上限的添加操作会被静默丢弃。
* `record_exception(type, message)` 会发出一条名为 `"exception"` 的事件，附带 `exception.type` 与 `exception.message` 属性。
* `span.context()` 可在 Span 生命周期的任意时刻无锁返回 `SpanContext` 的副本。

### 结束 Span {#ending-a-span}

```verum
span.end();                    // 立即冻结并递交给处理器
span.end_at(explicit_instant); // 重放 / 测试
```

`end()` 记录当前单调时间点；`end_at(instant)` 使用传入的时间点。来自任意句柄的首次调用会封存该 Span，并在将不可变的 `SpanData` 递交给处理器之前释放锁。后续调用（包括通过克隆句柄发起的调用）会立即返回。最终的名称仍可用于格式化输出。

`SpanData` 是用于导出的冻结形态：包含名称、上下文、`parent_span_id`、类型、单调开始/结束时间点（`duration()` 由此派生）、挂钟 `start_system_time()` / `end_system_time()` 时间锚点、属性、事件、链接、最终状态、共享的 `Resource` 以及埋点作用域/版本。处理器与导出器仅消费 `SpanData`。

## 采样器 {#samplers}

基于头部的采样在 `start_span` 调用时即决定该 Span 是否被记录以及是否被导出。

```verum
public type SamplingDecision is
    | Drop             // 不记录、不导出（上下文仍会传播）
    | RecordOnly       // 记录用于本地检查，但永不导出
    | RecordAndSample; // 记录并导出（设置 sampled 标志）

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // 由新 Span 的上下文采纳
};
```

`SamplerHandle` 用于选择采样器；工厂函数用于构建标准采样器：

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| 句柄 | 决策规则 |
|------|----------|
| `always_on()` | 始终返回 `RecordAndSample` |
| `always_off()` | 始终返回 `Drop` |
| `trace_id_ratio(r)` | 按 trace id 确定性采样：当且仅当 ID 的低 63 位缩放后低于 `r · 2^63` 时采样；相同的 trace id 总是得出一致结论，且 `r = 1.0` 为精确匹配（不存在溢出边界问题） |
| `parent_based(root)` | 根 Span 咨询 `root`；子 Span 遵循父级上下文的 sampled 标志（OTel 默认连接方式：父级已采样 → 开启，未采样 → 关闭） |
| `custom_sampler(shared_dyn)` | 用户自定义的 `Sampler` 实现——参见“自定义阶段”说明 |

若未调用 `with_sampler`，构建器的默认值为 `parent_based(always_on())`——遵循父级设置，并对所有本地根 Span 全量采样。

`Sampler` 协议契约要求其为**纯函数**：`should_sample` 必须无副作用，因为它会在启动 Span 的任意线程上内联执行。`TraceIdRatio` 依据 OTel 一致性概率指南对 trace id 的**低 8 字节**（掩码至 63 位）进行判定——这正是 W3C Trace Context Level 2 指定为随机数的字节段，也是默认 ID 生成器所随机化的字节段。

## 处理器 {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` 用于选择处理阶段：

| 句柄 | 模式 | 适用场景 |
|------|------|----------|
| `ProcessorHandle.simple(exporter)` | 同步 —— `on_end` 将每个被采样的 Span 作为单元素批次直接导出 | 开发、测试、低吞吐工具 |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 有界通道 + 分离工作任务 | 生产环境负载 |
| `ProcessorHandle.composite(children)` | 扇出；每个子处理器获得各自的 `SpanData` 副本；结果按首个失败优先聚合 | 多输出目标 |
| `ProcessorHandle.noop()` | 丢弃全部数据 | 结构默认占位 |
| `ProcessorHandle.custom(shared_dyn)` | 用户自定义的 `SpanProcessor` 实现——参见“自定义阶段”说明 | — |

导出器仅接收**被采样**的 Span：遵循 OTel SDK 契约，`simple` 与 `batch` 在 `on_end` 中都会跳过未采样（`RecordOnly`）的 Span。

`BatchProcessor` 配置：

```verum
public type BatchConfig is {
    max_queue_size: Int,           // 有界通道容量；默认 2048
    scheduled_delay: Duration,     // 刷新周期；默认 5 秒
    max_export_batch_size: Int,    // 导出批大小阈值；默认 512
    export_timeout: Duration,      // 传递给导出器 flush/shutdown 的截止时间；默认 30 秒
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` 会非阻塞地将被采样的 Span 入队。队列已满时会递增 `BatchProcessor.dropped_spans()`。后台任务在达到 `max_export_batch_size` 或 `scheduled_delay` 到期时执行导出，并在处理器的整个生命周期内持有一个接收端。

`force_flush(timeout)` 与 `shutdown(timeout)` 会将控制请求入队，并等待导出器确认。调用线程在等待期间可以推进该处理器。这两个操作在入队和等待确认之间共享同一个截止时间。若截止时间到时队列仍满则返回 `QueueFull`，若请求未获响应则返回 `Timeout`，若处理器已关闭则返回 `ShutDown`。

## 导出器 {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` 用于选择输出目标：

| 句柄 | 行为 |
|------|------|
| `ExporterHandle.noop()` | 丢弃全部数据 |
| `ExporterHandle.stdout()` | 每个 Span 输出一行人类可读文本；通过互斥锁串行化并发批次 |
| `ExporterHandle.in_memory(exp)` | 克隆体共享同一个输出缓冲区。`lines_len()` 统计条目数，`take_text()` 将其排空取出。 |
| `ExporterHandle.custom(shared_dyn)` | 用户自定义的 `SpanExporter` 实现——参见“自定义阶段”说明 |

`ExporterHandle.stdout()` 的输出行格式：

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

在 `shutdown` 之后发起的导出会失败并返回 `ExportErrorKind.ShutDown`。线缆协议导出器（OTLP/gRPC、OTLP/HTTP、Jaeger、Zipkin 及各厂商格式）按设计位于树外：它们位于独立的 cog 中，并实现上述三方法协议。目前 `core.tracing` 内部不内置任何线缆协议导出器。

### 结构化流水线错误 {#structured-pipeline-errors}

每个阶段都通过 `TraceExportResult` 报告结果：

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

构造器明确锁定了可重试性契约（`timeout` / `transport` / `queue_full` 可重试；`serialization` / `shut_down` / `internal` 为永久性错误）。`TraceExportResult.combine(other)` 按首个失败优先的方式聚合多阶段结果——provider 的 `force_flush` / `shutdown` 与组合处理器均使用该方法。

## W3C Trace Context 传播 {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` 是基于 `traceparent` / `tracestate` 请求头对的规范实现：

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// 服务端 —— 入站请求头 → 父级 SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// 客户端 —— 出站请求头
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

请求头格式：

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

编解码语义：

* **Inject** 对于无效上下文不写入任何内容；仅当 `tracestate` 非空时才输出该请求头。
* **Extract** 按 ASCII 大小写不敏感匹配请求头名称，严格解析 `traceparent`（长度恰好为 55 字节，版本号字面量为 `"00"`，固定偏移处为连字符，十六进制数字不区分大小写），按 W3C 要求拒绝全零 trace id 或 span id，并在遇到任意格式错误时返回 `SpanContext.invalid()`——调用方只需对 `is_valid()` 分支即可。提取出的上下文会标记为 `is_remote = true`。
* **`tracestate` 解析**会裁剪每个成员两侧的可选空白符，遇到格式错误的成员时跳过而不是令整个请求头解析失败，将接受的成员数硬性限制在 32 个以内，并直接忽略超过 4096 字节的请求头，从而防止恶意上游夹带无界状态。

单请求头便捷函数，适用于无需操作完整请求头映射表的边界场景：

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // 当 ctx 无效时返回 ""
let ctx2 = extract_traceparent(&value);       // 解析失败时返回无效上下文
```

## 上下文系统集成 {#context-system-integration}

`core.context.standard` 声明了一个 `Tracer` **上下文**——供希望进行追踪而又不愿指名具体 tracer 实现的代码使用的依赖注入接缝：

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

该上下文的 `Span` 类型**就是** `core.tracing.span.Span`——不存在另一套并行定义。测试代码可提供模拟实现；生产环境则安装委托给 `core.tracing.get_tracer(...)` 的 provider。目前尚未提供将该上下文桥接到全局 `TracerProvider` 的现成生产级 provider，因此应用程序暂需自行编写该层委托桥接。有关上下文系统本身的详细信息，请参阅 [`stdlib/context`](/zh/docs/stdlib/context)。

## 限制参考 {#limits-reference}

| 常量 | 所在模块 | 值 |
|------|----------|----|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 每个 `AttributeSet` 128 项 |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| 批处理队列 / 批大小 / 延迟 / 导出超时 | `processor` | 2048 / 512 / 5 秒 / 30 秒（默认值） |

所有上限强制策略均为*静默丢弃*——埋点代码绝不会抛出异常、绝不会阻塞、也绝不会导致被追踪的请求失败。仅有的可观测指示器是 `AttributeSet.set` 的 `Bool` 返回值与 `BatchProcessor.dropped_spans()`。

## 性能说明 {#performance-notes}

热路径的设计预算如下：

| 操作 | 开销模型 |
|------|----------|
| `generate_trace_id` / `generate_span_id` | 通过平台内建原语执行两次 / 一次 CSPRNG 字抽取 |
| 对未记录或已结束 Span 的修改操作 | 一次 `Bool` 检查 + 一次 relaxed 原子加载，立即返回——无锁 |
| 对记录中 Span 的修改操作 | 获取互斥锁 + 写时复制状态更新（受单 Span 上限约束） |
| `tracer.start_span` | 一次 `SpanInner` + 一次 `Shared<Mutex<…>>` 分配 + 内联采样器匹配 + 一次挂钟时间读取 |
| 批处理 `on_end` | 在有界通道上执行单次 `try_send` |
| 句柄分派（采样器 / 处理器 / 导出器） | 单次变体模式匹配——无动态查找 |
| `W3CTraceContext.inject` | 固定宽度的十六进制编码，写入两个请求头字符串 |
| `SpanContext.clone()` | 复制 ID 与标志位；深拷贝 trace-state 条目（通常为零条） |

## 当前限制 {#current-limitations}

1. **自定义（`…Custom`）流水线阶段尚无法调用。**
   协议对象动态分派（`Shared<dyn Sampler>` 及相关类型）在 VBC（Verum 字节码）解释器中尚未就绪：构造和配置自定义阶段可以工作，但首次调用其方法时会触发 panic。封闭世界的句柄变体已覆盖所有内置阶段；一旦该语言级缺口补齐，`…Custom` 变体无需任何 API 变更即可生效。在此之前，第三方采样器 / 处理器 / 导出器尚无法运行。
2. **`SpanProcessor.on_start` 接收的是 Span 的上下文，而非活跃的 `Span`。**
   自定义处理器（一旦具备分派能力）可以观测 Span 的启动，但无法原地向该 Span 补充数据。
3. **内置导出器仅包含 `noop`、`stdout` 与 `in_memory`。**
   OTLP 与厂商导出器位于实现 `SpanExporter` 协议的独立 cog 中，目前同样受限于第 1 条限制。
4. **尚无进程内“当前 Span”自动传播机制。**
   父子关联需显式传递——请将父级 `SpanContext` 传入 `start_span`；通过 W3C 请求头的跨进程传播则已完整支持。
5. **`Tracer` 依赖注入上下文尚无现成的生产级 provider。**
   应用程序需自行将其桥接到 `get_tracer`。
6. **批处理工作线程的运行时行为以及部分 AOT 层级仍在补齐一致性固定测试。**
   标识符、上下文、Span 与采样器测试套件在 AOT 下已全绿通过；其余套件正随编译器开发工作同步推进。

## 另见 {#see-also}

- [`stdlib/metrics`](/zh/docs/stdlib/metrics) —— 聚合指标埋点；与逐事件追踪互补。
- [`stdlib/context`](/zh/docs/stdlib/context) —— 承载 `Tracer` 依赖注入接缝的上下文系统。
- [`stdlib/net/weft`](/zh/docs/stdlib/net/weft/overview) —— 本模块重点服务于埋点的服务端中间件层。
