---
title: "core.tracing — rastreamento distribuído (compatível com OpenTelemetry)"
description: "Identificadores, contextos de span, spans, amostradores, processadores, exportadores e propagação de W3C Trace Context — o substrato sobre o qual frameworks e drivers Verum realizam instrumentação."
status: partial
locale: "pt-br"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/pt-br/docs/stdlib/tracing"
---

# `core.tracing` — rastreamento distribuído {#core-tracing-distributed-tracing}

Primitivas de rastreamento compatíveis com OpenTelemetry. `core.tracing`
fornece identificadores, contextos de span, spans, amostradores,
processadores, exportadores e o formato de transmissão W3C Trace Context.
Ele foi projetado como o substrato único de rastreamento para a
plataforma: espera-se que middlewares de servidor (Weft), drivers de banco
de dados e camadas de RPC façam instrumentação contra esta superfície
para que spans de todas as camadas se conectem em um único trace.

O módulo segue a divisão do OpenTelemetry entre uma **API** (tipos que o
código de instrumentação manipula: `Span`, `SpanContext`, atributos) e um
**SDK** (o pipeline configurável: amostrador → processador → exportador,
conectado por meio de um `TracerProvider`).

Os estágios do pipeline são selecionados por meio de **enums de handle** —
`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — tipos variantes fechados que
cobrem todas as implementações integradas na árvore, cada um com uma
variante `…Custom` que transporta uma implementação do usuário para o
protocolo público correspondente (`Sampler`, `SpanProcessor`,
`SpanExporter`, `IdGenerator`). Os handles fazem despacho estático; as
variantes `…Custom` são a costura de compatibilidade futura para o
despacho de objetos de protocolo (consulte
[Limitações](#current-limitations)).

## Alinhamento com especificações {#spec-alignment}

| Especificação | Escopo |
|---------------|--------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, status, atributos, eventos, links |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Pipeline de amostrador / processador / exportador |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Codificação dos cabeçalhos HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atributos de escopo de processo (`service.name`, `service.version`) |

## Organização do módulo {#module-layout}

| Submódulo | Superfície pública |
|-----------|--------------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocolo `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — atributos de escopo de processo |
| `core.tracing.data` | Camada de dados imutável: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | Protocolo `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, funções fábrica |
| `core.tracing.exporter` | Protocolo `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | Protocolo `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (o handle ativo), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protocolo `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | Protocolo `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

O namespace plano `core.tracing.*` reexporta toda essa superfície; os
caminhos de submódulo acima são a forma canônica usada nesta página.

## Pipeline {#pipeline}

```mermaid
flowchart LR
    I["Instrumentação"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|exportar lote| E[ExporterHandle]
    E --> Back[(Backend)]
```

O SDK separa *decisão* (amostrador), *ciclo de vida* (processador) e
*envio* (exportador) para que cada um possa ser trocado de forma
independente. Um `TracerProvider` possui um amostrador, uma lista de
processadores (distribuídos em fan-out por meio de um composto quando há
mais de um), um gerador de IDs e um `Resource`; todo tracer que ele
entrega os compartilha. `Span.end()` congela o span em um `SpanData` e o
entrega ao processador anexado — encerrar um span é o que o torna
exportável; descartar um span sem chamar `end()` o perde, por projeto.

## Configuração {#setup}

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

Instale um provedor uma vez na inicialização e resolva um tracer para
cada componente. Em um encerramento ordenado, passe um timeout para
`global_tracer_provider().shutdown(timeout)`. O registro global mantém um
handle compartilhado para o provedor instalado. Chamadas repetidas a
`global_tracer_provider()` retornam handles para o mesmo provedor. Cada
chamada a `get_tracer(name, version)` cria um tracer para esse escopo e
versão, usando o provedor selecionado sob o mutex.

* Instalar um substituto mantém o provedor anterior e seus tracers
  utilizáveis para chamadores que ainda os mantêm. Para descarregar spans
  em buffer, chame `shutdown` no provedor anterior.
* Antes da instalação, `global_tracer_provider()` retorna um novo
  provedor no-op. Um provedor com lista de processadores vazia cria
  tracers no-op que propagam contextos pais. Um processador configurado
  seleciona um tracer do SDK.
* `ProcessorHandle.batch(...)` inicia seu worker com `spawn_detached`,
  portanto a exportação em lote requer o runtime assíncrono.
  `ProcessorHandle.simple(...)` é totalmente síncrono.

## Identificadores {#identifiers}

| Tipo | Bytes | Dígitos hex | Sentinela inválido |
|------|-------|-------------|--------------------|
| `TraceId` | 16 | 32 | tudo-zero |
| `SpanId`  |  8 | 16 | tudo-zero |

Ambos os identificadores são arrays simples de bytes de tamanho fixo
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), construídos com `from_bytes`,
inspecionados com `as_bytes()`, verificados com `is_invalid()` e
comparados com as implementações dos protocolos `Eq` / `Hash` / `Display`
(`Display` renderiza a forma hexadecimal canônica em minúsculas).

Codec hexadecimal:

* `to_hex()` produz a forma canônica em minúsculas (32 / 16 caracteres)
  usada pelo cabeçalho `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` aceita dígitos
  maiúsculos ou minúsculos e retorna `Maybe.None` se o comprimento
  estiver incorreto ou houver qualquer byte não hexadecimal.

Geração — `generate_trace_id()` / `generate_span_id()`:

* Os identificadores extraem palavras de 64 bits do intrínseco CSPRNG da
  plataforma — a mesma fonte usada pelos UUIDs da RFC 9562 — portanto
  são verdadeiramente aleatórios, atendem à expectativa de aleatoriedade
  do W3C Trace Context Level 2 e se distribuem uniformemente pelos bits
  inferiores nos quais `TraceIdRatio` se baseia.
* Ainda assim, nunca trate um ID de trace ou de span como um token de
  segurança. Implantações que precisem de um esquema diferente (formatos
  X-Ray, fluxos de teste com semente) instalam um gerador personalizado:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` seleciona a fonte:
`default_id_generator()` (o fluxo SplitMix64) ou
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(consulte a nota sobre estágios personalizados em
[Limitações](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` é a identidade segura para propagação de um span:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — o sentinela de "sem pai" (IDs tudo-zero).
* `is_valid()` — verdadeiro se e somente se ambos os IDs forem não nulos.
* `is_remote()` — verdadeiro quando o contexto foi extraído de
  cabeçalhos de entrada em vez de ter sido criado no processo.
* `is_sampled()` — atalho para `flags.is_sampled()`.
* `clone()` copia os IDs e as flags e faz cópia profunda das entradas de
  `trace_state` (barato no caso comum vazio).

`TraceFlags` encapsula o único byte de flags W3C: o bit 0 é *sampled*,
os bits 1–7 são reservados. `with_sampled(Bool)` retorna uma cópia
atualizada; `to_byte()` alimenta o codificador de cabeçalho.

`TraceState` é a lista de fornecedores da seção §3.3 do W3C — membros
ordenados `key=value` com os limites da especificação aplicados no
momento da mutação:

| Limite | Valor |
|--------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` segue estilo imutável: `with(key, value)` retorna um novo
estado com o membro **inserido no início** (o mutador mais recente vem
primeiro, conforme o W3C), substituindo qualquer membro anterior com a
mesma chave. Chaves/valores acima do limite ou uma lista cheia deixam o
estado inalterado. `get(&key)` retorna a primeira correspondência.

## Atributos {#attributes}

`AttributeValue` cobre as formas de valor do OpenTelemetry — quatro
escalares mais quatro arrays homogêneos:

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

`kind()` retorna a tag `AttributeKind` correspondente (`KText`, `KBool`,
…) para exportadores que fazem despacho pela forma sem desestruturação.
`AttributeValue` e `AttributeSet` implementam `Eq` (sensível à ordem
para o conjunto — a ordem de inserção faz parte do contrato).

`AttributeSet` é uma coleção chave/valor ordenada por inserção:

* `set(key, value) -> Bool` substitui no local se a chave existir e
  acrescenta ao final caso contrário. Retorna `false` — e **descarta
  silenciosamente** a inserção — quando `ATTRIBUTE_COUNT_LIMIT` (128)
  entradas são atingidas: o rastreamento nunca falha uma requisição
  porque a instrumentação dimensionou incorretamente um conjunto de
  atributos. O indicador serve para chamadores que contabilizam
  descartes.
* `get(&key)` é uma varredura linear pela primeira correspondência — a
  escala prevista é o orçamento de atributos por span do OTel, não um
  mapa de propósito geral.
* `entries()` expõe os pares ordenados `(Text, AttributeValue)` para os
  exportadores.

## `Resource` {#resource}

Um `Resource` identifica a entidade que produz telemetria e é anexado
(compartilhado, não copiado) a cada span iniciado pelos tracers do
provedor.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — o par comum
  `service.name` + `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — formas
  explícitas.
* `merge(&other)` — retorna um recurso mesclado em que os atributos de
  `other` vencem em caso de conflito de chave e a `schema_url` de
  `other` tem precedência quando presente (conforme a regra de mesclagem
  do SDK OTel).
* `Eq` compara conjuntos de atributos por valor (chaves E valores, na
  ordem de inserção) além da `schema_url`.

## Spans {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // padrão — sem papel específico
    | KindClient     // requisição de saída
    | KindServer     // requisição de entrada
    | KindProducer   // emite uma mensagem para entrega assíncrona
    | KindConsumer;  // recebe uma mensagem de entrega assíncrona
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Construtores: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Deixe `Unset` a menos que o resultado
seja definitivamente conhecido — caso contrário, os backends inferem o
status a partir da semântica do protocolo. `set_status` impõe o
reticulado de transição do OTel:

| Atual | `Ok` solicitado | `Error` solicitado |
|-------|-----------------|--------------------|
| `Unset` | aplicado | aplicado |
| `Ok`    | ignorado | aplicado |
| `Error` | ignorado | ignorado (final) |

### Iniciando um span {#starting-a-span}

`start_span` recebe o conjunto completo de argumentos — nome, tipo
(`kind`), atributos iniciais, links e um contexto pai explícito. Não há
parâmetros com valor padrão; passe valores vazios explicitamente:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // ou extraído de cabeçalhos de entrada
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

Para um span com gravação (`recording`), o tracer do SDK:

1. herda o `TraceId` do pai quando o pai é válido, gerando um novo caso
   contrário;
2. gera um novo `SpanId`;
3. consulta o amostrador;
4. define a flag *sampled* se e somente se a decisão for `RecordAndSample`
   e adota o `TraceState` retornado pelo amostrador;
5. em `Drop`, retorna um **span sem gravação que ainda transporta o
   contexto válido** — a continuidade de `traceparent` sobrevive a saltos
   descartados pela amostragem;
6. registra `parent_span_id` quando o pai é válido;
7. captura tanto o instante inicial monotônico quanto a hora de início do
   relógio de parede (a âncora de exportação);
8. carimba o `Resource` compartilhado e o escopo/versão de
   instrumentação do tracer;
9. invoca `on_start(&context, parent)` nos processadores do provedor.

### Mutando um span ativo {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // com atributos
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Semântica de concorrência e ciclo de vida:

* `Span.clone()` retorna outro handle para a mesma gravação. Cada handle
  carrega o contexto imutável para propagação. Formatar um span em
  gravação bloqueia brevemente seu estado para ler o nome atual.
* Todo handle observa renomeações e conclusão. Encerrar um span sela os
  dados sob seu lock. Tentativas posteriores de registrar atributos,
  nomes e eventos não têm efeito.
* `is_recording()` é livre de locks.
* Limites por span: `SPAN_EVENT_LIMIT` = 128 eventos,
  `SPAN_LINK_LIMIT` = 128 links, limite de atributos de
  `ATTRIBUTE_COUNT_LIMIT`. Adições acima do limite são descartadas
  silenciosamente.
* `record_exception(type, message)` emite um evento `"exception"` com
  os atributos `exception.type` e `exception.message`.
* `span.context()` retorna uma cópia do `SpanContext` em qualquer ponto
  da vida do span, sem travamento.

### Encerrando um span {#ending-a-span}

```verum
span.end();                    // congela agora + entrega ao processador
span.end_at(explicit_instant); // reprodução / testes
```

`end()` registra o instante atual. `end_at(instant)` usa o instante
fornecido. A primeira chamada por qualquer handle sela o span e libera
seu lock antes de passar o `SpanData` imutável ao processador. Chamadas
subsequentes retornam imediatamente, inclusive chamadas por meio de um
clone. O nome final permanece disponível para formatação.

`SpanData` é a forma exportada: nome, contexto, `parent_span_id`, tipo
(`kind`), instantes monotônicos de início/fim (`duration()` é derivado),
as âncoras de relógio de parede `start_system_time()` /
`end_system_time()`, atributos, eventos, links, status final, o
`Resource` compartilhado e o escopo/versão de instrumentação.
Processadores e exportadores consomem apenas `SpanData`.


## Amostradores {#samplers}

A amostragem baseada na origem (*head-based sampling*) decide no momento
de `start_span` se o span é gravado e se é exportado.

```verum
public type SamplingDecision is
    | Drop             // não gravado, não exportado (o contexto ainda se propaga)
    | RecordOnly       // gravado para inspeção local, nunca exportado
    | RecordAndSample; // gravado E exportado (define a flag sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // adotado pelo contexto do novo span
};
```

`SamplerHandle` seleciona o amostrador; funções fábrica constroem os
amostradores padrão:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Handle | Regra de decisão |
|--------|------------------|
| `always_on()` | `RecordAndSample` sempre |
| `always_off()` | `Drop` sempre |
| `trace_id_ratio(r)` | Determinístico pelo ID de trace: amostrado se e somente se os 63 bits inferiores do ID ficarem abaixo de `r · 2^63`; IDs de trace idênticos sempre concordam, e `r = 1.0` é exato (sem caso extremo de overflow) |
| `parent_based(root)` | Spans raiz consultam `root`; spans filhos seguem a flag *sampled* do pai (ligação padrão do OTel: pais amostrados → ligado, não amostrados → desligado) |
| `custom_sampler(shared_dyn)` | Implementação de `Sampler` do usuário — consulte a nota sobre estágios personalizados |

O padrão do construtor, quando `with_sampler` não é chamado, é
`parent_based(always_on())` — seguir o pai e amostrar todas as raízes
locais.

O contrato do protocolo `Sampler` é **puro**: `should_sample` deve ser
livre de efeitos colaterais, pois executa em linha na thread que iniciar
o span. `TraceIdRatio` baseia-se nos 8 bytes INFERIORES do ID de trace
(mascarados para 63 bits) conforme a orientação de probabilidade
consistente do OTel — os mesmos bytes que o W3C Trace Context Level 2
designa como aleatórios e os bytes que o gerador de IDs padrão torna
aleatórios.

## Processadores {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` seleciona o estágio:

| Handle | Modo | Quando usar |
|--------|------|-------------|
| `ProcessorHandle.simple(exporter)` | Síncrono — `on_end` exporta cada span amostrado como um lote de um elemento | Desenvolvimento, testes, ferramentas de baixo volume |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Canal limitado + tarefa worker desanexada | Cargas de trabalho em produção |
| `ProcessorHandle.composite(children)` | Fan-out; cada filho recebe sua própria cópia de `SpanData`; resultados agregam pelo critério primeira-falha-vence | Múltiplos destinos |
| `ProcessorHandle.noop()` | Descarta tudo | Padrão estrutural |
| `ProcessorHandle.custom(shared_dyn)` | Implementação de `SpanProcessor` do usuário — consulte a nota sobre estágios personalizados | — |

Exportadores recebem apenas spans **amostrados**: tanto `simple` quanto
`batch` ignoram spans não amostrados (`RecordOnly`) em `on_end`, conforme
o contrato do SDK OTel.

Configuração de `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // capacidade do canal limitado; padrão 2048
    scheduled_delay: Duration,     // cadência de descarga; padrão 5 s
    max_export_batch_size: Int,    // limiar de exportação; padrão 512
    export_timeout: Duration,      // prazo repassado a flush/shutdown do exportador; padrão 30 s
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` enfileira um span amostrado sem bloquear seu chamador. Uma fila
cheia incrementa `BatchProcessor.dropped_spans()`. A tarefa em segundo
plano exporta ao atingir `max_export_batch_size` ou quando
`scheduled_delay` expira. Ela mantém um receptor durante toda a vida útil
do processador.

`force_flush(timeout)` e `shutdown(timeout)` enfileiram uma requisição e
aguardam que o exportador a confirme. A thread chamadora pode fazer esse
processador avançar enquanto aguarda. Ambas as operações usam um único
prazo entre o enfileiramento e a confirmação. Uma fila cheia nesse prazo
retorna `QueueFull`, uma requisição não respondida retorna `Timeout` e
um processador fechado retorna `ShutDown`.

## Exportadores {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` seleciona o destino:

| Handle | Comportamento |
|--------|---------------|
| `ExporterHandle.noop()` | Descarta tudo |
| `ExporterHandle.stdout()` | Uma linha legível por humanos por span; um mutex serializa lotes concorrentes |
| `ExporterHandle.in_memory(exp)` | Clones compartilham um buffer de saída. `lines_len()` conta suas entradas e `take_text()` as drena. |
| `ExporterHandle.custom(shared_dyn)` | Implementação de `SpanExporter` do usuário — consulte a nota sobre estágios personalizados |

Formato de linha de `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Exportações após `shutdown` falham com `ExportErrorKind.ShutDown`.
Exportadores de protocolo de rede (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin,
formatos de fornecedores) ficam fora da árvore por projeto: vivem em cogs
separados e implementam o protocolo de três métodos em vez de serem
distribuídos dentro de `core.tracing`.

### Erros estruturados de pipeline {#structured-pipeline-errors}

Cada estágio reporta por meio de `TraceExportResult`:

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

Os construtores fixam o contrato de elegibilidade para nova tentativa
(`timeout` / `transport` / `queue_full` são passíveis de retentativa;
`serialization` / `shut_down` / `internal` são permanentes).
`TraceExportResult.combine(other)` agrega resultados de múltiplos estágios
com critério primeira-falha-vence — `force_flush` / `shutdown` do provedor
e o processador composto o utilizam.

## Propagação de W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` é a implementação canônica sobre o par de cabeçalhos
`traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Lado do servidor — cabeçalhos de entrada → SpanContext pai
let parent = prop.extract(&request_headers);   // is_remote == true

// Lado do cliente — cabeçalhos de saída
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Formato dos cabeçalhos:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Semântica do codec:

* **Inject** não escreve nada para um contexto inválido; `tracestate` só é
  emitido quando não está vazio.
* **Extract** compara nomes de cabeçalho sem diferenciar maiúsculas e
  minúsculas em ASCII, analisa estritamente (exatamente 55 bytes, versão
  literalmente `"00"`, hifens nos deslocamentos fixos, dígitos
  hexadecimais insensíveis a maiúsculas/minúsculas), rejeita IDs de trace
  ou de span tudo-zero conforme o mandato do W3C e retorna
  `SpanContext.invalid()` em qualquer má-formação — os chamadores apenas
  ramificam sobre `is_valid()`. Contextos extraídos são marcados com
  `is_remote = true`.
* **Análise de `tracestate`** remove espaços em branco opcionais ao redor
  de cada membro, ignora membros malformados em vez de falhar o
  cabeçalho, limita rigidamente os membros aceitos a 32 e ignora
  completamente cabeçalhos com mais de 4096 bytes, de modo que um
  upstream hostil não possa contrabandear estado ilimitado.

Funções de conveniência para cabeçalho único, úteis nas bordas onde não
há um mapa completo de cabeçalhos envolvido:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" quando ctx é inválido
let ctx2 = extract_traceparent(&value);       // contexto inválido em falha de análise
```

## Integração com o sistema de contextos {#context-system-integration}

`core.context.standard` declara um **contexto** `Tracer` — a costura de
injeção de dependência para código que deseja rastreamento sem nomear um
tracer concreto:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

O tipo `Span` do contexto **é** `core.tracing.span.Span` — não existe
definição paralela. Testes fornecem um mock; a produção instala um
provedor que delega para `core.tracing.get_tracer(...)`. Nenhum provedor
de produção pronto conectando o contexto ao `TracerProvider` global é
distribuído em `core.tracing`, portanto as aplicações conectam essa
delegação diretamente. Consulte [`stdlib/context`](/pt-br/docs/stdlib/context)
para o sistema de contextos em si.

## Referência de limites {#limits-reference}

| Constante | Módulo | Valor |
|-----------|--------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 por `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Fila de lote / tamanho do lote / atraso / timeout de exportação | `processor` | 2048 / 512 / 5 s / 30 s (padrões) |

Toda imposição de limite é *descarte silencioso* — a instrumentação nunca
lança exceção, nunca bloqueia e nunca falha a requisição rastreada. Os
únicos indicadores observáveis são o retorno `Bool` de `AttributeSet.set`
e `BatchProcessor.dropped_spans()`.

## Notas de desempenho {#performance-notes}

Orçamentos de projeto para o caminho quente:

| Operação | Modelo de custo |
|----------|-----------------|
| `generate_trace_id` / `generate_span_id` | duas / uma extrações de palavra CSPRNG via o intrínseco da plataforma |
| Mutador em um span não gravado / encerrado | uma verificação de `Bool` + um carregamento atômico relaxado, retorno imediato — sem lock |
| Mutador em um span em gravação | aquisição de mutex + atualização de estado copy-on-write (limitada pelos limites por span) |
| `tracer.start_span` | uma alocação de `SpanInner` + uma de `Shared<Mutex<…>>` + match em linha de amostrador + uma leitura de relógio de parede |
| `on_end` em lote | único `try_send` em um canal limitado |
| Despacho de handle (amostrador / processador / exportador) | um match de variante — sem busca dinâmica |
| `W3CTraceContext.inject` | codificação hexadecimal de largura fixa em duas strings de cabeçalho |
| `SpanContext.clone()` | copia IDs + flags; faz cópia profunda das entradas de trace-state (normalmente zero) |

## Limitações {#current-limitations}

1. **Estágios de pipeline personalizados (`…Custom`) não podem ser
   invocados.** O despacho de objetos de protocolo (`Shared<dyn Sampler>`
   e afins) não está implementado no interpretador VBC: construir e
   configurar um estágio personalizado funciona, mas a primeira chamada
   a ele entra em pânico. As variantes de handle de mundo fechado cobrem
   todos os estágios integrados na árvore; amostradores, processadores e
   exportadores de terceiros exigem despacho de objetos de protocolo
   antes de poderem executar.
2. **`SpanProcessor.on_start` recebe o contexto do span, não o `Span`
   ativo** — processadores personalizados podem observar inícios de span,
   mas não podem enriquecer o span no local.
3. **Os exportadores integrados na árvore são `noop`, `stdout` e
   `in_memory`.** Exportadores OTLP e de fornecedores são cogs separados
   por trás do protocolo `SpanExporter` e herdam a limitação 1.
4. **Sem propagação em processo de "span atual".** O parentesco é
   explícito — passe o `SpanContext` pai para `start_span`; a
   propagação entre processos via cabeçalhos W3C tem suporte completo.
5. **O contexto de DI `Tracer` não tem provedor de produção integrado**
   — as aplicações o conectam diretamente a `get_tracer`.
6. **O comportamento em tempo de execução do worker em lote e partes do
   nível AOT têm cobertura parcial de conformidade.** As suítes de
   identificador, contexto, span e amostrador passam sob AOT; as suítes
   restantes permanecem parciais.

## Veja também {#see-also}

- [`stdlib/metrics`](/pt-br/docs/stdlib/metrics) — instrumentação
  agregada; complementar a traces por evento.
- [`stdlib/context`](/pt-br/docs/stdlib/context) — o sistema de
  contextos que hospeda a costura de DI `Tracer`.
- [`stdlib/net/weft`](/pt-br/docs/stdlib/net/weft/overview) — a camada
  de middleware do lado do servidor que este módulo foi projetado para
  instrumentar.
