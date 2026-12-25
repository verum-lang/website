---
title: "core.tracing — tracciamento distribuito (compatibile con OpenTelemetry)"
description: "Identificatori, contesti di span, span, campionatori, processori, esportatori e propagazione W3C Trace Context — il substrato su cui si strumentano i framework e i driver Verum."
status: partial
locale: "it"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/it/docs/stdlib/tracing"
---

# `core.tracing` — tracciamento distribuito {#core-tracing-distributed-tracing}

Primitive di tracciamento compatibili con OpenTelemetry. `core.tracing`
fornisce identificatori, contesti di span, span, campionatori, processori,
esportatori e il formato di trasmissione W3C Trace Context. È progettato
come l'unico substrato di tracciamento della piattaforma: middleware server
(Weft), driver di database e livelli RPC devono strumentarsi su questa
superficie affinché gli span provenienti da ogni livello si ricompongano
in un'unica traccia.

Il modulo segue la separazione OpenTelemetry tra un'**API** (tipi toccati
dal codice di strumentazione: `Span`, `SpanContext`, attributi) e un
**SDK** (la pipeline configurabile: campionatore → processore → esportatore,
collegata attraverso un `TracerProvider`).

Le fasi della pipeline sono selezionate tramite **enumerazioni di handle** —
`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`,
`TracerHandle` — tipi variante chiusi che coprono ogni implementazione
inclusa nell'albero, ciascuno con una variante `…Custom` che trasporta
un'implementazione utente del corrispondente protocollo pubblico (`Sampler`,
`SpanProcessor`, `SpanExporter`, `IdGenerator`). Gli handle eseguono il
dispatch in modo statico; le varianti `…Custom` sono il punto di giunzione
per la compatibilità futura con il dispatch tramite oggetti di protocollo
(vedere [Limitazioni](#current-limitations)).

## Allineamento alle specifiche {#spec-alignment}

| Specifica | Ambito |
|------|-------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, stato, attributi, eventi, collegamenti |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Pipeline campionatore / processore / esportatore |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Codifica degli header HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Attributi a livello di processo (`service.name`, `service.version`) |

## Struttura del modulo {#module-layout}

| Sottomodulo | Superficie pubblica |
|-----------|----------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocollo `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — attributi a livello di processo |
| `core.tracing.data` | Livello dati congelato: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | protocollo `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, funzioni factory |
| `core.tracing.exporter` | protocollo `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | protocollo `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (l'handle attivo), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | protocollo `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | protocollo `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Il namespace piatto `core.tracing.*` riesporta l'intera superficie;
i percorsi dei sottomoduli sopra indicati sono la forma canonica usata
in questa pagina.

## Pipeline {#pipeline}

```mermaid
flowchart LR
    I["Strumentazione"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|esporta batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

L'SDK separa *decisione* (campionatore), *ciclo di vita* (processore) e
*spedizione* (esportatore) così da poter sostituire ciascuno in modo
indipendente. Un `TracerProvider` possiede un campionatore, una lista di
processori (distribuiti tramite un composito quando ve ne è più di uno),
un generatore di id e un `Resource`; ogni tracer che distribuisce li
condivide. `Span.end()` congela lo span in un `SpanData` e lo consegna
al processore collegato — terminare uno span è ciò che lo rende esportabile;
abbandonare uno span senza chiamare `end()` lo perde, per progettazione.

## Configurazione iniziale {#setup}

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

Installare un provider una volta all'avvio e risolvere un tracer per ogni
componente. Alla chiusura ordinata, passare un timeout a
`global_tracer_provider().shutdown(timeout)`. Il registro globale mantiene
un handle condiviso verso il provider installato. Chiamate ripetute a
`global_tracer_provider()` restituiscono handle allo stesso provider. Ogni
chiamata a `get_tracer(name, version)` crea un tracer per quell'ambito e
quella versione, utilizzando il provider selezionato sotto mutex.

* L'installazione di un sostituto lascia utilizzabili il provider precedente e
  i relativi tracer per i chiamanti che li detengono ancora. Per svuotare
  gli span bufferizzati, chiamare `shutdown` sul provider precedente.
* Prima dell'installazione, `global_tracer_provider()` restituisce un nuovo
  provider no-op. Un provider con una lista di processori vuota crea tracer
  no-op che propagano i contesti padre. Un processore configurato seleziona
  un tracer SDK.
* `ProcessorHandle.batch(...)` avvia il proprio worker con `spawn_detached`,
  pertanto l'esportazione in batch richiede il runtime asincrono.
  `ProcessorHandle.simple(...)` è completamente sincrono.

## Identificatori {#identifiers}

| Tipo | Byte | Cifre esadecimali | Sentinella non valida |
|------|-------|------------|------------------|
| `TraceId` | 16 | 32 | tutto zeri |
| `SpanId`  |  8 | 16 | tutto zeri |

Entrambi gli identificatori sono semplici array di byte a dimensione fissa
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), costruiti con `from_bytes`,
ispezionati con `as_bytes()`, verificati con `is_invalid()` e confrontati
con le implementazioni dei protocolli `Eq` / `Hash` / `Display` (`Display`
produce la rappresentazione esadecimale minuscola canonica).

Codec esadecimale:

* `to_hex()` produce la forma canonica minuscola (32 / 16 caratteri)
  usata dall'header `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` accetta cifre maiuscole
  o minuscole e restituisce `Maybe.None` in caso di lunghezza errata o
  di qualsiasi byte non esadecimale.

Generazione — `generate_trace_id()` / `generate_span_id()`:

* Gli identificatori estraggono parole a 64 bit dall'intrinsic CSPRNG della
  piattaforma — la stessa sorgente usata dagli UUID RFC 9562 — quindi sono
  veramente casuali, soddisfano il requisito di casualità di W3C Trace
  Context Level 2 e si distribuiscono uniformemente sui bit bassi su cui
  si basa `TraceIdRatio`.
* Ciononostante, non trattare mai un id di traccia o di span come un token
  di sicurezza. I deployment che necessitano di uno schema diverso (formati
  X-Ray, flussi di test con seed) installano un generatore personalizzato:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` seleziona la sorgente:
`default_id_generator()` (il flusso SplitMix64) oppure
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(vedere la nota sulle fasi personalizzate in
[Limitazioni](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` è l'identità sicura per la propagazione di uno span:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — la sentinella «nessun padre» (id tutti a zero).
* `is_valid()` — vero se e solo se entrambi gli id sono non nulli.
* `is_remote()` — vero quando il contesto è stato estratto da header in
  ingresso anziché essere creato nel processo.
* `is_sampled()` — scorciatoia per `flags.is_sampled()`.
* `clone()` copia gli id e i flag ed esegue una copia profonda delle voci
  di `trace_state` (economico nel caso comune vuoto).

`TraceFlags` racchiude il singolo byte dei flag W3C: il bit 0 è *sampled*,
i bit 1–7 sono riservati. `with_sampled(Bool)` restituisce una copia
aggiornata; `to_byte()` alimenta il codificatore dell'header.

`TraceState` è la lista dei vendor W3C §3.3 — membri ordinati `key=value`
con i limiti di specifica applicati al momento della mutazione:

| Limite | Valore |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` è in stile immutabile: `with(key, value)` restituisce un nuovo
stato con il membro **anteposto** (l'ultimo modificatore viene per primo,
secondo W3C), sostituendo qualsiasi membro precedente con la stessa chiave.
Chiavi/valori fuori misura o una lista piena lasciano lo stato invariato.
`get(&key)` restituisce la prima corrispondenza.

## Attributi {#attributes}

`AttributeValue` copre le forme di valore OpenTelemetry — quattro scalari
più quattro array omogenei:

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

`kind()` restituisce il tag `AttributeKind` corrispondente (`KText`,
`KBool`, …) per gli esportatori che eseguono il dispatch sulla forma
senza destrutturare. `AttributeValue` e `AttributeSet` implementano `Eq`
(sensibile all'ordine per l'insieme — l'ordine di inserimento fa parte
del contratto).

`AttributeSet` è una collezione chiave/valore ordinata per inserimento:

* `set(key, value) -> Bool` sostituisce sul posto se la chiave esiste,
  altrimenti accoda. Restituisce `false` — e **scarta silenziosamente**
  l'inserimento — una volta raggiunte `ATTRIBUTE_COUNT_LIMIT` (128) voci:
  il tracciamento non fa mai fallire una richiesta perché la strumentazione
  ha sovradimensionato un insieme di attributi. L'indicatore serve ai
  chiamanti che tengono traccia dei conteggi degli scarti.
* `get(&key)` è una scansione lineare alla prima corrispondenza — la scala
  prevista è il budget di attributi per span di OTel, non una mappa
  generica.
* `entries()` espone le coppie ordinate `(Text, AttributeValue)` per gli
  esportatori.

## `Resource` {#resource}

Un `Resource` identifica l'entità che produce la telemetria ed è allegato
(condiviso, non copiato) a ogni span avviato dai tracer del provider.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — la coppia comune
  `service.name` + `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — forme esplicite.
* `merge(&other)` — restituisce una risorsa unita in cui gli attributi
  di `other` prevalgono in caso di conflitto di chiavi e `schema_url` di
  `other` ha la precedenza quando presente (secondo la regola di fusione
  dell'SDK OTel).
* `Eq` confronta gli insiemi di attributi per valore (chiavi E valori,
  in ordine di inserimento) più `schema_url`.

## Span {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // predefinito — nessun ruolo specifico
    | KindClient     // richiesta in uscita
    | KindServer     // richiesta in ingresso
    | KindProducer   // emetti un messaggio per la consegna asincrona
    | KindConsumer;  // ricevi un messaggio da consegna asincrona
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Costruttori: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Lasciare `Unset` a meno che l'esito
non sia noto in modo definitivo — altrimenti i backend inferiscono lo
stato dalla semantica del protocollo. `set_status` applica il reticolo
di transizione OTel:

| Corrente | `Ok` richiesto | `Error` richiesto |
|---------|----------------|-------------------|
| `Unset` | applicato | applicato |
| `Ok`    | ignorato | applicato |
| `Error` | ignorato | ignorato (definitivo) |

### Avvio di uno span {#starting-a-span}

`start_span` accetta l'insieme completo di argomenti — nome, tipo,
attributi iniziali, collegamenti e un contesto padre esplicito. Non ci
sono parametri con valori predefiniti; passare esplicitamente i valori
vuoti:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // oppure estratto dagli header in ingresso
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

Per uno span registrante il tracer SDK:

1. eredita il `TraceId` del padre quando il padre è valido, altrimenti ne
   genera uno nuovo;
2. genera un nuovo `SpanId`;
3. consulta il campionatore;
4. imposta il flag *sampled* se e solo se la decisione era `RecordAndSample`
   e adotta il `TraceState` restituito dal campionatore;
5. in caso di `Drop`, restituisce uno **span non registrante che trasporta
   comunque il contesto valido** — la continuità di `traceparent`
   sopravvive ai salti esclusi dal campionamento;
6. registra `parent_span_id` quando il padre è valido;
7. acquisisce sia l'istante di avvio monotono sia l'ora di inizio
   dell'orologio di sistema (l'ancora di esportazione);
8. imprime il `Resource` condiviso e l'ambito/versione di strumentazione
   del tracer;
9. invoca `on_start(&context, parent)` sui processori del provider.

### Mutazione di uno span attivo {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // con attributi
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Semantica di concorrenza e ciclo di vita:

* `Span.clone()` restituisce un altro handle alla stessa registrazione.
  Ogni handle trasporta il contesto immutabile per la propagazione. La
  formattazione di uno span registrante acquisisce brevemente il lock del
  suo stato per leggere il nome corrente.
* Ogni handle osserva le ridenominazioni e il completamento. Terminare
  uno span ne sigilla i dati sotto lock. Tentativi successivi di
  registrare attributi, nomi ed eventi non hanno alcun effetto.
* `is_recording()` è privo di lock.
* Limiti per span: `SPAN_EVENT_LIMIT` = 128 eventi,
  `SPAN_LINK_LIMIT` = 128 collegamenti, limite sugli attributi da
  `ATTRIBUTE_COUNT_LIMIT`. Le aggiunte oltre il limite vengono scartate
  silenziosamente.
* `record_exception(type, message)` emette un evento `"exception"` con
  gli attributi `exception.type` ed `exception.message`.
* `span.context()` restituisce una copia dello `SpanContext` in qualsiasi
  momento della vita dello span, senza acquisire lock.

### Chiusura di uno span {#ending-a-span}

```verum
span.end();                    // congela ora + consegna al processore
span.end_at(explicit_instant); // replay / test
```

`end()` registra l'istante corrente. `end_at(instant)` utilizza l'istante
fornito. La prima chiamata da qualsiasi handle sigilla lo span e rilascia
il lock prima di passare lo `SpanData` immutabile al processore. Ulteriori
chiamate ritornano immediatamente, incluse le chiamate attraverso un clone.
Il nome finale rimane disponibile per la formattazione.

`SpanData` è la forma esportata: nome, contesto, `parent_span_id`,
tipo, istanti monotoni di inizio/fine (`duration()` è derivato), le ancore
di orologio di sistema `start_system_time()` / `end_system_time()`,
attributi, eventi, collegamenti, stato finale, il `Resource` condiviso e
l'ambito/versione di strumentazione. Processori ed esportatori consumano
esclusivamente `SpanData`.

## Campionatori {#samplers}

Il campionamento head-based decide al momento di `start_span` se lo span
viene
registrato e se viene esportato.

```verum
public type SamplingDecision is
    | Drop             // non registrato, non esportato (il contesto si propaga comunque)
    | RecordOnly       // registrato per ispezione locale, mai esportato
    | RecordAndSample; // registrato ED esportato (imposta il flag sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // adottato dal contesto del nuovo span
};
```

`SamplerHandle` seleziona il campionatore; le funzioni factory costruiscono
quelli standard:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Handle | Regola decisionale |
|--------|---------------|
| `always_on()` | `RecordAndSample` sempre |
| `always_off()` | `Drop` sempre |
| `trace_id_ratio(r)` | Deterministico per id di traccia: campionato se e solo se i 63 bit bassi dell'id scalano sotto `r · 2^63`; id di traccia identici concordano sempre, e `r = 1.0` è esatto (nessun caso limite di overflow) |
| `parent_based(root)` | Gli span radice consultano `root`; gli span figli seguono il flag sampled del padre (configurazione predefinita OTel: padri campionati → attivo, non campionati → spento) |
| `custom_sampler(shared_dyn)` | Implementazione utente di `Sampler` — vedere la nota sulle fasi personalizzate |

Il valore predefinito del builder, quando `with_sampler` non viene chiamato,
è `parent_based(always_on())` — segue il padre, campiona tutte le radici
locali.

Il contratto del protocollo `Sampler` è **puro**: `should_sample` deve
essere privo di effetti collaterali, poiché viene eseguito inline su
qualunque thread avvii lo span. `TraceIdRatio` si basa sugli 8 byte BASSI
dell'id di traccia (mascherati a 63 bit) secondo la guida sulla probabilità
coerente di OTel — gli stessi byte che W3C Trace Context Level 2 designa
come casuali, e i byte che il generatore di id predefinito randomizza.

## Processori {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` seleziona la fase:

| Handle | Modalità | Quando usarlo |
|--------|------|-------------|
| `ProcessorHandle.simple(exporter)` | Sincrono — `on_end` esporta ogni span campionato come batch singolo | Sviluppo, test, strumenti a basso volume |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Canale limitato + task worker distaccato | Carichi di lavoro in produzione |
| `ProcessorHandle.composite(children)` | Fan-out; ogni figlio riceve la propria copia di `SpanData`; i risultati si aggregano con politica first-failure-wins | Destinazioni multiple |
| `ProcessorHandle.noop()` | Scarta tutto | Valore predefinito strutturale |
| `ProcessorHandle.custom(shared_dyn)` | Implementazione utente di `SpanProcessor` — vedere la nota sulle fasi personalizzate | — |

Gli esportatori ricevono solo gli span **campionati**: sia `simple` sia
`batch` saltano gli span non campionati (`RecordOnly`) in `on_end`,
secondo il contratto dell'SDK OTel.

Configurazione di `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // capacità del canale limitato; predefinito 2048
    scheduled_delay: Duration,     // cadenza di svuotamento; predefinito 5 s
    max_export_batch_size: Int,    // soglia di esportazione; predefinito 512
    export_timeout: Duration,      // scadenza passata a flush/shutdown dell'esportatore; predefinito 30 s
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` accoda uno span campionato senza bloccare il chiamante. Una coda
piena incrementa `BatchProcessor.dropped_spans()`. Il task in background
esporta al raggiungimento di `max_export_batch_size` o allo scadere di
`scheduled_delay`. Mantiene un solo ricevitore per tutta la durata del
processore.

`force_flush(timeout)` e `shutdown(timeout)` accodano una richiesta e
attendono che l'esportatore la confermi. Il thread chiamante può far
avanzare questo processore mentre attende. Entrambe le operazioni usano
un'unica scadenza tra accodamento e conferma. Una coda piena a tale
scadenza restituisce `QueueFull`, una richiesta senza risposta restituisce
`Timeout` e un processore chiuso restituisce `ShutDown`.

## Esportatori {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` seleziona la destinazione:

| Handle | Comportamento |
|--------|-----------|
| `ExporterHandle.noop()` | Scarta tutto |
| `ExporterHandle.stdout()` | Una riga leggibile per span; un mutex serializza i batch concorrenti |
| `ExporterHandle.in_memory(exp)` | I cloni condividono un buffer di output. `lines_len()` conta le sue voci e `take_text()` le svuota. |
| `ExporterHandle.custom(shared_dyn)` | Implementazione utente di `SpanExporter` — vedere la nota sulle fasi personalizzate |

Formato di riga di `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Le esportazioni dopo `shutdown` falliscono con `ExportErrorKind.ShutDown`.
Gli esportatori per protocolli di rete (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin,
formati dei fornitori) sono esclusi dall'albero per progettazione: vivono
in cog separati e implementano il protocollo a tre metodi anziché essere
distribuiti all'interno di `core.tracing`.

### Errori strutturati della pipeline {#structured-pipeline-errors}

Ogni fase segnala gli errori tramite `TraceExportResult`:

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

I costruttori fissano il contratto di ripetibilità (`timeout` / `transport` /
`queue_full` sono ripetibili; `serialization` / `shut_down` / `internal`
sono permanenti). `TraceExportResult.combine(other)` aggrega i risultati
di più fasi con politica first-failure-wins — la usano `force_flush` /
`shutdown` del provider e il processore composito.

## Propagazione W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` è l'implementazione canonica sulla coppia di header
`traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Lato server — header in ingresso → SpanContext padre
let parent = prop.extract(&request_headers);   // is_remote == true

// Lato client — header in uscita
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Formato degli header:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Semantica del codec:

* **Inject** non scrive nulla per un contesto non valido; `tracestate`
  viene emesso solo quando non è vuoto.
* **Extract** confronta i nomi degli header in ASCII senza distinzione tra
  maiuscole e minuscole, analizza in modo rigoroso (esattamente 55 byte,
  versione letteralmente `"00"`, trattini agli offset fissi, cifre
  esadecimali senza distinzione tra maiuscole e minuscole), rifiuta id di
  traccia o span tutti a zero come imposto da W3C e restituisce
  `SpanContext.invalid()` per qualsiasi malformazione — i chiamanti
  devono solo diramare su `is_valid()`. I contesti estratti sono marcati
  con `is_remote = true`.
* **Analisi di `tracestate`** rimuove gli spazi bianchi opzionali attorno
  a ciascun membro, salta i membri malformati anziché far fallire
  l'intero header, limita rigidamente i membri accettati a 32 e ignora
  del tutto gli header più lunghi di 4096 byte, in modo che un upstream
  ostile non possa introdurre stato illimitato.

Funzioni di comodità per singolo header, utili ai margini dove non è
coinvolta una mappa completa di header:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" quando ctx non è valido
let ctx2 = extract_traceparent(&value);       // contesto non valido in caso di errore di parsing
```

## Integrazione con il sistema di contesti {#context-system-integration}

`core.context.standard` dichiara un **contesto** `Tracer` — il punto di
giunzione per la dependency injection destinato al codice che desidera
il tracciamento senza nominare un tracer concreto:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Il tipo `Span` del contesto **è** `core.tracing.span.Span` — non esiste
alcuna definizione parallela. I test forniscono un mock; la produzione
installa un provider che delega a `core.tracing.get_tracer(...)`. In
`core.tracing` non è incluso alcun provider pronto per la produzione che
colleghi il contesto al `TracerProvider` globale, quindi le applicazioni
collegano direttamente tale delega. Vedere
[`stdlib/context`](/it/docs/stdlib/context) per il sistema di contesti stesso.

## Riferimento ai limiti {#limits-reference}

| Costante | Modulo | Valore |
|----------|--------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 per `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Coda batch / dimensione batch / ritardo / timeout esportazione | `processor` | 2048 / 512 / 5 s / 30 s (predefiniti) |

Tutte le applicazioni dei limiti avvengono mediante *scarto silenzioso* —
la strumentazione non lancia mai eccezioni, non blocca mai e non fa mai
fallire la richiesta tracciata. Gli unici indicatori osservabili sono il
valore di ritorno Bool di `AttributeSet.set` e `BatchProcessor.dropped_spans()`.

## Note sulle prestazioni {#performance-notes}

Budget di progettazione per il percorso critico:

| Operazione | Modello di costo |
|-----------|-----------|
| `generate_trace_id` / `generate_span_id` | due / una estrazione di parola CSPRNG tramite l'intrinsic della piattaforma |
| Mutatore su uno span non registrante / terminato | un controllo Bool + un caricamento atomico relaxed, ritorno immediato — nessun lock |
| Mutatore su uno span registrante | acquisizione del mutex + aggiornamento copy-on-write dello stato (limitato dai limiti per span) |
| `tracer.start_span` | una allocazione `SpanInner` + una `Shared<Mutex<…>>` + match inline del campionatore + una lettura dell'orologio di sistema |
| `on_end` batch | singolo `try_send` su un canale limitato |
| Dispatch dell'handle (campionatore / processore / esportatore) | un match sulla variante — nessuna ricerca dinamica |
| `W3CTraceContext.inject` | codifica esadecimale a larghezza fissa in due stringhe di header |
| `SpanContext.clone()` | copia id + flag; copia profonda delle voci di trace-state (di solito zero) |

## Limitazioni {#current-limitations}

1. **Le fasi personalizzate (`…Custom`) della pipeline non possono essere invocate.**
   Il dispatch degli oggetti di protocollo (`Shared<dyn Sampler>` e simili)
   non è implementato nell'interprete VBC: costruire e configurare una fase
   personalizzata funziona, ma la prima chiamata verso di essa va in panic.
   Le varianti di handle a mondo chiuso coprono ogni fase inclusa nell'albero;
   campionatori, processori ed esportatori di terze parti richiedono il
   dispatch degli oggetti di protocollo prima di poter essere eseguiti.
2. **`SpanProcessor.on_start` riceve il contesto dello span, non lo `Span` attivo** —
   i processori personalizzati possono osservare l'avvio degli span ma non
   possono arricchire lo span sul posto.
3. **Gli esportatori inclusi nell'albero sono `noop`, `stdout` e `in_memory`.**
   OTLP e gli esportatori dei fornitori sono cog separati dietro il
   protocollo `SpanExporter` e ereditano la limitazione 1.
4. **Nessuna propagazione in-process dello «span corrente».** La relazione
   padre-figlio è esplicita — passare lo `SpanContext` padre a `start_span`;
   la propagazione tra processi tramite header W3C è completamente supportata.
5. **Il contesto DI `Tracer` non ha un provider predefinito integrato per la produzione** —
   le applicazioni lo collegano direttamente a `get_tracer`.
6. **Il comportamento a runtime del worker batch e parti del livello AOT
   hanno una copertura di conformità parziale.** Le suite di identificatori,
   contesto, span e campionatore passano in AOT; le suite rimanenti restano
   parziali.

## Vedi anche {#see-also}

- [`stdlib/metrics`](/it/docs/stdlib/metrics) — strumentazione aggregata;
  complementare alle tracce per singolo evento.
- [`stdlib/context`](/it/docs/stdlib/context) — il sistema di contesti
  che ospita il punto di giunzione DI `Tracer`.
- [`stdlib/net/weft`](/it/docs/stdlib/net/weft/overview) — il livello
  middleware lato server che questo modulo è progettato per strumentare.