---
sidebar_position: 44
title: "core.tracing — rastreamento distribuído (compatível com OpenTelemetry)"
description: "Identificadores compatíveis com OpenTelemetry, contextos de span, spans ativos, amostradores, processadores, exportadores (noop, stdout, em memória, arquivo), propagação W3C Trace Context e o provedor de contexto TracingTracer."
status: partial
status_detail: "As suítes de conformidade no interpretador passam em todos os 12 submódulos em core-tests/tracing (stable em id, attribute, context, resource, span, sampler, exporter, processor e pipeline; partial em propagation, provider e tracer). Estágios personalizados de objeto de protocolo, caminhos de runtime do worker em lote e paridade completa em AOT nativo permanecem parciais."
locale: "pt-br"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/pt-br/docs/stdlib/tracing"
---

# `core.tracing` — rastreamento distribuído {#core-tracing-distributed-tracing}

**Camada:** Anel 3 (`runtime`) · **Montagem:** `mount core.tracing.*;` ou por submódulo `mount core.tracing.<submódulo>.*;`

`core.tracing` fornece o substrato de rastreamento compatível com OpenTelemetry
do Verum: identificadores de 128 bits/64 bits, propagação W3C Trace Context,
handles ativos `Span`, amostradores baseados em cabeça (head-based),
processadores síncronos e em lote, exportadores incluídos na árvore
(`NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`) e o
provedor de produção `TracingTracer` para `core.context.standard.Tracer`.

O módulo separa a **API** (tipos tocados pela instrumentação: `Span`,
`SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) do
**SDK** (o pipeline configurável amostrador → processador → exportador
configurado via `TracerProvider`). Os estágios do pipeline despacham
estaticamente através de enums de handle fechados (`SamplerHandle`,
`ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle` e `TracerHandle`); os
quatro primeiros carregam uma variante de escape `*Custom` para implementações
de protocolo do usuário (veja [Limitações](#current-limitations)), enquanto
`TracerHandle` despacha entre `ThSdk(Shared<SdkTracer>)` e `ThNoop(NoopTracer)`.

## Escolhendo um componente de rastreamento {#choosing-a-tracing-component}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Criar spans, anexar atributos/eventos/links e registrar status em código instrumentado | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Controlar taxas de amostragem baseadas em cabeça (head-based) ou herança baseada no pai | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Encaminhar spans concluídos de forma síncrona, em lote ou para múltiplos destinos | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Emitir spans para stdout, captura de testes em memória, arquivos ou descarte | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Propagar cabeçalhos W3C `traceparent`/`tracestate` ou conectar `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Coletar contadores agregados, medidores (gauges) e histogramas de latência em vez de rastros por requisição | [`core.metrics`](./metrics) | Módulo irmão de telemetria |

## Alinhamento com especificações {#spec-alignment}

| Especificação | Escopo |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, reticulado de status, atributos, eventos, links |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Amostrador, processador, exportador e pipeline `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Codec de cabeçalhos HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atributos globais de processo (`service.name`, `service.version`, `schema_url`) |

## Estrutura do módulo {#module-layout}

| Submódulo | Superfície pública |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocolo `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — atributos de telemetria globais ao processo |
| `core.tracing.data` | Camada de dados congelada e implementações centrais: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Protocolo `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Protocolo `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Protocolo `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (handle ativo), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protocolo `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — provedor de produção que conecta `core.context.standard.Tracer` ao `TracerProvider` global |
| `core.tracing.propagation` | Protocolo `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

O namespace agregador `core.tracing.*` reexporta esta superfície primária,
incluindo `FileExporter` e `TracingTracer`.

## Início rápido {#quick-start}

Construa um `TracerProvider` local, inicie um `Span` amostrado com atributos, faça a ida e volta do seu cabeçalho W3C `traceparent`, marque seu status e encerre o pipeline de forma limpa:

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

## Pipeline {#pipeline}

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

Um `TracerProvider` detém um amostrador, um processador opcional (distribuído
por meio de `CompositeProcessor` quando múltiplos processadores são
registrados), um gerador de IDs e um `Resource` compartilhado. Encerrar um span
via `Span.end()` congela-o em `SpanData` e o entrega ao processador conectado;
descartar um span sem chamar `end()` o descarta por design.

## Configuração {#setup}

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

Instale um provedor uma vez na inicialização e resolva um tracer uma vez por
componente:

- Instalar um substituto mantém utilizáveis o provedor anterior e quaisquer
  tracers já entregues; chame `shutdown(timeout)` no provedor anterior antes,
  caso ele retenha spans em buffer.

### Escolhendo um exportador {#choosing-an-exporter}

| Exportador | Construtor de handle | Melhor para |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Benchmarks de produção ou telemetria desativada com sobrecarga mínima |
| `StdoutExporter` | `ExporterHandle.stdout()` | Desenvolvimento local de CLI e coletores de log em contêineres |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Testes unitários e de integração que verificam `SpanData` exportados exatos |
| `FileExporter` | `ExporterHandle.file(path)` | Captura offline de traces para arquivos JSONL/log locais |

- Antes de qualquer provedor ser instalado, `global_tracer_provider()` retorna
  um novo provedor no-op. Um provedor com zero processadores cria handles
  `NoopTracer` que ainda propagam contextos-pai válidos.
- `ProcessorHandle.batch(...)` e `ProcessorHandle.batch_with(...)` criam um
  worker em segundo plano com `spawn_detached` e portanto exigem um runtime
  assíncrono ativo. `ProcessorHandle.simple(...)` é síncrono.

## Identificadores (`core.tracing.id`) {#identifiers-core-tracing-id}

| Tipo | Bytes | Dígitos hex | Sentinela inválido |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | todo zerado |
| `SpanId` | 8 | 16 | todo zerado |

Ambos os tipos encapsulam arranjos de bytes de tamanho fixo (`[UInt8; 16]` e
`[UInt8; 8]`), são construídos via `from_bytes` ou `invalid()`, inspecionados
via `as_bytes()` e `is_invalid()`, convertidos via `to_hex()` (minúsculas) e
`from_hex(&[Byte]) -> Maybe<Self>` (hexadecimal insensível a
maiúsculas/minúsculas, retorna `Maybe.None` para comprimento errado ou bytes não
hexadecimais) e implementam `PartialEq`, `Eq`, `Hash`, `Display` (hexadecimal
canônico em minúsculas) e `Debug`.

### Geração de IDs {#id-generation}

`generate_trace_id()` e `generate_span_id()` extraem palavras de 64 bits do
intrínseco CSPRNG da plataforma (`@intrinsic("random_u64")`) — a mesma fonte de
entropia usada pelos UUIDs RFC 9562 — garantindo saída diferente de zero e
distribuição uniforme pelos 63 bits baixos usados por `TraceIdRatio`. Ainda
assim, não trate IDs de trace ou de span como tokens de segurança.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` seleciona ou `default_id_generator()`
(`DefaultIdGenerator`, delegando ao CSPRNG da plataforma `generate_trace_id()` /
`generate_span_id()`) ou `custom_id_generator(Shared<dyn IdGenerator>)`
(sujeito à limitação de estágio personalizado abaixo).

## `SpanContext`, `TraceFlags` e `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` é o sentinela todo zerado de "sem pai"; `is_valid()`
  é `true` sse tanto `trace_id` quanto `span_id` forem diferentes de zero.
- Os acessores (`trace_id()`, `span_id()`, `flags()`, `trace_state()`,
  `is_remote()`, `is_sampled()`) retornam cópias com posse.
- `TraceFlags` encapsula o byte de flags W3C (`new`, `default`, `sampled`,
  `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` é uma lista de fornecedores W3C §3.3 em estilo imutável (`empty`,
  `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`,
  `entries()`, `clone()`). `with` antecipa chaves novas/atualizadas conforme as
  regras da W3C e rejeita chaves vazias ou entradas que excedam
  `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) ou
  `TRACESTATE_MAX_MEMBERS` (32).

## Atributos e `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` cobre oito variantes de valores do OpenTelemetry: `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` e `FloatArray(List<Float>)`, com
`.kind() -> AttributeKind` (`KText` .. `KFloatArray`) e `Eq` baseado em valor.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`,
`get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`,
`clone()`) preserva a ordem de inserção e implementa `PartialEq` e `Eq`
(sensível à ordem). `set` substitui chaves existentes no lugar e descarta
inserções silenciosamente assim que `ATTRIBUTE_COUNT_LIMIT` (`128`) entradas são
atingidas, retornando `false` para que a instrumentação nunca cause falha em
uma requisição rastreada.

`Resource` anexa atributos compartilhados no nível de processo a todo span:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Construtores e métodos: `Resource.empty()`, `Resource.service(&name, &version)`,
`Resource.from_attributes(set)`, `.with_attribute(key, value)`,
`.with_schema_url(url)`, `.merge(&other)` (`other` vence em conflitos de chave
e em `schema_url` não vazio), `.attributes()`, `.schema_url()`,
`.attributes_count()`, `.clone()` e `Eq`.

## Spans (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` e `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` impõe o reticulado de transição do OpenTelemetry:

| Status atual | `Ok` solicitado | `Error` solicitado |
| --- | --- | --- |
| `Unset` | aplicado | aplicado |
| `Ok` | ignorado | aplicado |
| `Error` | ignorado | ignorado (final) |

### Iniciando, mutando e encerrando um span {#starting-mutating-and-ending-a-span}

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

Garantias principais do ciclo de vida:

- Spans excluídos da amostragem (`SamplingDecision.Drop`) retornam um `Span`
  não gravador que transporta um `SpanContext` válido para que cabeçalhos
  `traceparent` de saída preservem a continuidade do trace.
- `Span.clone()` compartilha o mesmo estado de gravação e conclusão, e `Span`
  implementa `Display` e `Debug`. `context()` e `is_recording()` são livres de
  bloqueios.
- Limites são impostos silenciosamente: `ATTRIBUTE_COUNT_LIMIT` (128),
  `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` e `end_at(instant)` são idempotentes: a primeira chamada sela o span
  sob bloqueio e libera o bloqueio antes de entregar `SpanData` imutável ao
  processador. Mutações e chamadas `end()` subsequentes não fazem nada.
- `SpanData` expõe acessores com posse para `name()`, `context()`,
  `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`,
  `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`,
  `links()`, `status()`, `resource()`, `instrumentation_scope()` e
  `instrumentation_version()`.

## Amostradores (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` tem três variantes: `Drop` (não gravado, não exportado,
contexto ainda propaga), `RecordOnly` (gravado localmente, nunca exportado) e
`RecordAndSample` (gravado e exportado, define a flag de amostragem).

| Fábrica (`SamplerHandle`) | Regra de decisão |
| --- | --- |
| `always_on()` | `RecordAndSample` incondicionalmente |
| `always_off()` | `Drop` incondicionalmente |
| `trace_id_ratio(r: Float)` | Determinística nos 63 bits baixos de `TraceId`: amostrado sse `key < r * 2^63` (`r >= 1.0` amostra tudo sem overflow) |
| `parent_based(root)` | Spans raiz consultam `root`; spans filhos seguem a flag de amostragem do pai (o amostrador padrão de `TracerProvider` é `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Implementação personalizada de `Sampler` (veja [Limitações](#current-limitations)) |

## Processadores (`core.tracing.processor`) {#processors-core-tracing-processor}

| Handle (`ProcessorHandle`) | Modo | Notas |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Síncrono (`SimpleProcessor`) | Exporta cada span amostrado como um lote de 1 elemento em `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Worker assíncrono (`BatchProcessor`) | Canal limitado + tarefa worker destacada; descarta quando a fila está cheia e incrementa `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Distribuição fan-out (`CompositeProcessor`) | Clona `SpanData` para cada filho (o último assume a posse); `force_flush` / `shutdown` combinam com prioridade para a primeira falha |
| `ProcessorHandle.noop()` | No-op | Descarta todos os spans |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Personalizado | Implementação personalizada de `SpanProcessor` (veja [Limitações](#current-limitations)) |

`BatchConfig.default()` define `max_queue_size = 2048`, `scheduled_delay = 5 s`,
`max_export_batch_size = 512` e `export_timeout = 30 s` (construtores:
`with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`,
`with_export_timeout`). Tanto `SimpleProcessor` quanto `BatchProcessor` ignoram
spans não amostrados (`RecordOnly`). `force_flush(timeout)` e `shutdown(timeout)`
atuam como barreiras de drenagem com um prazo compartilhado entre o
enfileiramento e a confirmação do worker, retornando `QueueFull`, `Timeout` ou
`ShutDown` em caso de falha.

## Exportadores (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` estende `Send + Sync` com
`export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` e
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Handle (`ExporterHandle`) | Tipo concreto | Comportamento |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Descarta todos os spans |
| `ExporterHandle.stdout()` | `StdoutExporter` | Linha legível por humanos serializada por mutex por span em stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Buffer em memória compartilhado para testes (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Anexa linhas de span delimitadas por quebra de linha em `path` (leitura-anexação-escrita por lote; adequado a volumes de dev/teste; erros de E/S retornam `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Personalizado | Implementação personalizada de `SpanExporter` (veja [Limitações](#current-limitations)) |

Formato de linha renderizado produzido por `StdoutExporter`, `InMemoryExporter`
e `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Erros estruturados de pipeline {#structured-pipeline-errors}

`TraceExportResult` é `Success | Failure(ExportError)` com `is_success()`,
`is_failure()`, `clone()` e `combine(other)` mantendo a primeira falha.

`ExportErrorKind` classifica falhas de exportação e implementa `Display`,
`Debug`, `PartialEq` e `Eq`:

| Variante | `Display` | `Debug` | Construtor padrão de `retryable` |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` transporta `kind: ExportErrorKind`, `message: Text` e
`retryable: Bool` (acessíveis via `kind()`, `message()`, `is_retryable()`,
`clone()`, além de `ExportError.new(kind, message, retryable)`).
`ExportError` implementa `Display`, `Debug`, `PartialEq` e `Eq`: tanto
`Display` quanto `Debug` formatam como
`export error [<kind>, <retryable|permanent>]: <message>`, e a igualdade
compara `(kind, message, retryable)` estruturalmente.

## Propagação W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` implementa `TextMapPropagator` (`inject`, `extract`,
`fields`) sobre listas de cabeçalhos HTTP `List<(Text, Text)>`, complementado
pelos auxiliares de cabeçalho único `inject_traceparent(&ctx) -> Text` e
`extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true quando válido

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Formato de `traceparent`:
  `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>` (estritamente 55
  bytes, versão `"00"`, hexadecimal insensível a maiúsculas/minúsculas na
  extração, IDs de trace/span totalmente zerados são rejeitados).
- A análise de `tracestate` remove espaços em branco opcionais, ignora entradas
  malformadas, limita a 32 membros e ignora cabeçalhos acima de 4096 bytes.

## Integração com o sistema de contextos (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` declara `context Tracer`, e
`core.tracing.provider.TracingTracer` (reexportado como
`core.tracing.TracingTracer`) é o provedor de produção distribuído que conecta
essa junção de DI ao `TracerProvider` global:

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

### API de `TracingTracer` {#tracingtracer-api}

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Resolve um `TracerHandle` nomeado do provedor global com uma pilha vazia de spans abertos |
| `start_span` | `fn(&self, name: Text) -> Span` | Inicia um span automaticamente vinculado ao span aberto mais interno (ou uma nova raiz quando a pilha estiver vazia) e o empilha na pilha LIFO com mutabilidade interior |
| `end_span` | `fn(&self, span: Span)` | Chama `span.end()` e remove a entrada mais interna da pilha que corresponda a `span.context().span_id()` (encerramentos fora de ordem mantêm spans internos abertos) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Define um atributo `Text` no span aberto mais interno |
| `add_event` | `fn(&self, name: Text)` | Adiciona um evento com carimbo de tempo ao span aberto mais interno |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Retorna o ID de trace W3C de 32 caracteres hexadecimais do span aberto mais interno, ou `Maybe.None` |

## Limites e orçamentos de desempenho {#limits-and-performance-budgets}

| Constante / Limite | Módulo | Valor |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 por `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 por `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 por `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Fila / lote / atraso / timeout de `BatchConfig.default()` | `processor` | 2048 / 512 / 5 s / 30 s |

Toda imposição de limite descarta silenciosamente sem lançar exceções nem
bloquear a requisição rastreada. No caminho quente, spans não gravadores ou já
encerrados fazem curto-circuito com uma verificação `Bool` e uma carga atômica;
mutações de gravação adquirem o mutex por span e executam copy-on-write limitado
pelos tetos acima; o despacho de handle compila para um `match` direto por
variante.

## Limitações {#current-limitations}

1. **Estágios de pipeline personalizados (`*Custom`) ainda não podem ser invocados.** O despacho de objeto de protocolo (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) ainda não está operacional no interpretador VBC: construir e configurar um estágio personalizado funciona, mas invocá-lo entra em pânico. Use os handles fechados incluídos na árvore até que o despacho de objetos de protocolo chegue.
2. **`SpanProcessor.on_start` recebe `&SpanContext`, não o `Span` ativo.** Processadores podem observar inícios de span, mas não podem mutar atributos de span no lugar durante `on_start`.
3. **Os exportadores incluídos na árvore são `noop`, `stdout`, `in_memory` e `file`.** Exportadores de protocolo wire (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) residem fora da árvore atrás de `SpanExporter` e herdam a limitação 1. `FileExporter` usa leitura-anexação-escrita por lote e destina-se a volumes de dev/teste em vez de fluxos de produção de alta vazão.
4. **Vinculação explícita de pai em `TracerHandle.start_span`.** Chamadas diretas a `TracerHandle.start_span` exigem um `&SpanContext` pai explícito; para vinculação automática LIFO ao span atual dentro de uma tarefa, use `TracingTracer` por meio do contexto de DI `Tracer`.
5. **Paridade parcial de AOT nativo e cobertura do worker em lote.** Suítes de identificador, contexto, span e amostrador passam sob AOT; paridade nativa completa e cobertura do worker assíncrono em lote permanecem parciais.

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Pipeline de entrega ponta a ponta | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Veja também {#see-also}

- [`core.metrics`](/pt-br/docs/stdlib/metrics) — instrumentação agregada complementar ao rastreamento por evento.
- [`core.context`](/pt-br/docs/stdlib/context) — sistema de injeção de dependências que hospeda a junção de contexto `Tracer`.
- [`core.net`](/pt-br/docs/stdlib/net) — pilha de rede onde cabeçalhos W3C Trace Context propagam entre serviços.
