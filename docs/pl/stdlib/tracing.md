---
sidebar_position: 44
title: "core.tracing — śledzenie rozproszone (zgodne z OpenTelemetry)"
description: "Identyfikatory zgodne z OpenTelemetry, konteksty spanów, aktywne spany, próbniki, procesory, eksportery (noop, stdout, in-memory, file), propagacja W3C Trace Context oraz dostawca kontekstu TracingTracer."
status: partial
status_detail: "Zestawy zgodności w interpreterze przechodzą we wszystkich 12 podmodułach w core-tests/tracing (stable dla id, attribute, context, resource, span, sampler, exporter, processor i pipeline; partial dla propagation, provider i tracer). Niestandardowe etapy oparte na obiektach protokołów, ścieżki uruchomieniowe zadań wsadowych oraz pełna natywna równoważność AOT pozostają częściowe."
locale: "pl"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/pl/docs/stdlib/tracing"
---

# `core.tracing` — śledzenie rozproszone {#core-tracing-distributed-tracing}

**Warstwa:** Pierścień 3 (`runtime`) · **Import:** `mount core.tracing.*;` lub per podmoduł `mount core.tracing.<submodule>.*;`

`core.tracing` dostarcza podłoże śledzenia zgodne z OpenTelemetry w Verum:
128-bitowe/64-bitowe identyfikatory, propagację W3C Trace Context, aktywne
uchwyty `Span`, próbniki typu head-based, synchroniczne i wsadowe procesory,
wbudowane eksportery (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`,
`FileExporter`) oraz produkcyjnego dostawcę `TracingTracer` dla
`core.context.standard.Tracer`.

Moduł oddziela **API** (typy, których dotyka kod instrumentacji: `Span`,
`SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) od
**SDK** (konfigurowalnego potoku próbnik → procesor → eksporter spiętego przez
`TracerProvider`). Etapy potoku wykonują dyspozycję statycznie przez zamknięte
typy wyliczeniowe uchwytów (`SamplerHandle`, `ProcessorHandle`,
`ExporterHandle`, `IdGeneratorHandle` oraz `TracerHandle`); pierwsze cztery
zawierają wariant ratunkowy `*Custom` dla implementacji protokołów użytkownika
(zobacz [Ograniczenia](#current-limitations)), natomiast `TracerHandle` wykonuje
dyspozycję między `ThSdk(Shared<SdkTracer>)` a `ThNoop(NoopTracer)`.

## Wybór komponentu śledzenia {#choosing-a-tracing-component}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Tworzenie spanów, dołączanie atrybutów/zdarzeń/łączy i zapisywanie statusu w kodzie instrumentacji | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Sterowanie współczynnikami próbkowania head-based lub dziedziczeniem po rodzicu | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Przekazywanie zakończonych spanów synchronicznie, wsadowo lub do wielu odbiorników | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Emitowanie spanów na stdout, przechwytywanie testowe w pamięci, zapis do plików lub odrzucanie | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Propagacja nagłówków W3C `traceparent`/`tracestate` lub pomost do `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Zbieranie zagregowanych liczników, wskaźników (gauges) i histogramów opóźnień zamiast śladów pojedynczych żądań | [`core.metrics`](./metrics) | Pokrewny moduł telemetrii |

## Zgodność ze specyfikacjami {#spec-alignment}

| Specyfikacja | Zakres |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, krata statusów, atrybuty, zdarzenia, łącza |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Potok próbnika, procesora, eksportera i `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Kodek nagłówków HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atrybuty ogólnoprocesowe (`service.name`, `service.version`, `schema_url`) |

## Struktura modułu {#module-layout}

| Podmoduł | Powierzchnia publiczna |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protokół `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — ogólnoprocesowe atrybuty telemetrii |
| `core.tracing.data` | Zamrożona warstwa danych i główne implementacje: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Protokół `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Protokół `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Protokół `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (aktywny uchwyt), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protokół `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — produkcyjny dostawca łączący `core.context.standard.Tracer` z globalnym `TracerProvider` |
| `core.tracing.propagation` | Protokół `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Parasolowa przestrzeń nazw `core.tracing.*` reeksportuje tę podstawową powierzchnię,
w tym `FileExporter` oraz `TracingTracer`.

## Szybki start {#quick-start}

Zbuduj lokalny `TracerProvider`, uruchom próbkowany `Span` z atrybutami, wykonaj konwersję w obie strony jego nagłówka W3C `traceparent`, ustaw jego status i czysto zamknij potok:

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

## Potok {#pipeline}

```mermaid
flowchart LR
    I[Instrumentacja] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|eksport wsadu| E[ExporterHandle]
    E --> Back[(Backend)]
```

`TracerProvider` jest właścicielem jednego próbnika, opcjonalnego procesora
(rozsyłanego przez `CompositeProcessor`, gdy zarejestrowano wiele procesorów),
generatora identyfikatorów oraz jednego współdzielonego `Resource`. Zakończenie
spana przez `Span.end()` zamraża go w `SpanData` i dostarcza do podłączonego
procesora; porzucenie spana bez wywołania `end()` celowo go odrzuca.

## Konfiguracja {#setup}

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

Zainstaluj dostawcę raz podczas rozruchu i rozwiąż trasera raz na komponent:

- Zainstalowanie zamiennika pozostawia poprzedniego dostawcę i wszelkie wydane
  już trasery zdatnymi do użytku; wywołaj najpierw `shutdown(timeout)` na
  poprzednim dostawcy, jeśli przechowuje buforowane spany.

### Wybór eksportera {#choosing-an-exporter}

| Eksporter | Konstruktor uchwytu | Najlepszy do |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Benchmarki produkcyjne lub wyłączona telemetria z minimalnym narzutem |
| `StdoutExporter` | `ExporterHandle.stdout()` | Lokalny rozwój aplikacji CLI i kolektory logów kontenerowych |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Testy jednostkowe i integracyjne sprawdzające dokładne wyeksportowane `SpanData` |
| `FileExporter` | `ExporterHandle.file(path)` | Zapis śladów offline do lokalnych plików JSONL/logów |
- Przed zainstalowaniem jakiegokolwiek dostawcy `global_tracer_provider()` zwraca
  świeżego dostawcę bezoperacyjnego (no-op). Dostawca z zerową liczbą
  procesorów tworzy uchwyty `NoopTracer`, które nadal propagują poprawne
  konteksty nadrzędne.
- `ProcessorHandle.batch(...)` i `ProcessorHandle.batch_with(...)` uruchamiają
  zadanie robocze w tle za pomocą `spawn_detached` i dlatego wymagają aktywnego
  środowiska uruchomieniowego async. `ProcessorHandle.simple(...)` jest synchroniczne.

## Identyfikatory (`core.tracing.id`) {#identifiers-core-tracing-id}

| Typ | Bajty | Cyfry hex | Nieprawidłowy wartownik |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | same zera |
| `SpanId` | 8 | 16 | same zera |

Oba typy opakowują tablice bajtów o stałym rozmiarze (`[UInt8; 16]` i `[UInt8; 8]`),
konstruują się przez `from_bytes` lub `invalid()`, udostępniają inspekcję przez
`as_bytes()` i `is_invalid()`, konwertują przez `to_hex()` (małe litery) i
`from_hex(&[Byte]) -> Maybe<Self>` (niezależnie od wielkości liter, zwraca
`Maybe.None` przy złej długości lub bajtach niebędących cyframi szesnastkowymi)
oraz implementują `PartialEq`, `Eq`, `Hash`, `Display` (kanoniczny hex małymi
literami) i `Debug`.

### Generowanie identyfikatorów {#id-generation}

`generate_trace_id()` oraz `generate_span_id()` pobierają 64-bitowe słowa z
platformowej funkcji wbudowanej CSPRNG (`@intrinsic("random_u64")`) — tego
samego źródła entropii, z którego korzystają identyfikatory UUID RFC 9562 —
gwarantując niezerowe wyjście i rozkład jednostajny na młodszych 63 bitach
używanych przez `TraceIdRatio`. Mimo to nie należy traktować identyfikatorów
śladów ani spanów jako tokenów bezpieczeństwa.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` wybiera albo `default_id_generator()` (`DefaultIdGenerator`,
delegujący do platformowego CSPRNG `generate_trace_id()` / `generate_span_id()`),
albo `custom_id_generator(Shared<dyn IdGenerator>)` (podlegające opisanemu
niżej ograniczeniu niestandardowych etapów).

## `SpanContext`, `TraceFlags` i `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` jest całkowicie wyzerowanym wartownikiem „brak rodzica”;
  `is_valid()` ma wartość `true` wtedy i tylko wtedy, gdy zarówno `trace_id`, jak
  i `span_id` są niezerowe.
- Akcesory (`trace_id()`, `span_id()`, `flags()`, `trace_state()`,
  `is_remote()`, `is_sampled()`) zwracają własnościowe kopie.
- `TraceFlags` opakowuje bajt flag W3C (`new`, `default`, `sampled`,
  `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` to niemutowalna w stylu lista dostawców W3C §3.3 (`empty`, `len`,
  `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`,
  `entries()`, `clone()`). `with` dopisuje nowe/zaktualizowane klucze na początku
  zgodnie z regułami W3C i odrzuca puste klucze lub wpisy przekraczające
  `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) lub
  `TRACESTATE_MAX_MEMBERS` (32).

## Atrybuty i `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` obejmuje osiem wariantów wartości OpenTelemetry: `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` i `FloatArray(List<Float>)`,
z metodą `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) oraz równością `Eq`
opartą na wartości.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`,
`get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`,
`clone()`) zachowuje kolejność wstawiania oraz implementuje `PartialEq` i `Eq`
(równość jest wrażliwa na kolejność). `set` zastępuje istniejące klucze w miejscu i po cichu odrzuca wstawienia po
osiągnięciu `ATTRIBUTE_COUNT_LIMIT` (`128`) wpisów, zwracając `false`, dzięki
czemu instrumentacja nigdy nie powoduje błędu śledzonego żądania.

`Resource` dołącza współdzielone atrybuty ogólnoprocesowe do każdego spana:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Konstruktory i metody: `Resource.empty()`, `Resource.service(&name, &version)`,
`Resource.from_attributes(set)`, `.with_attribute(key, value)`,
`.with_schema_url(url)`, `.merge(&other)` (`other` wygrywa przy konfliktach
kluczy i niepustym `schema_url`), `.attributes()`, `.schema_url()`,
`.attributes_count()`, `.clone()` oraz `Eq`.

## Spany (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` i `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` egzekwuje kratę przejść OpenTelemetry:

| Bieżący status | Żądanie `Ok` | Żądanie `Error` |
| --- | --- | --- |
| `Unset` | zastosowano | zastosowano |
| `Ok` | zignorowano | zastosowano |
| `Error` | zignorowano | zignorowano (końcowy) |

### Rozpoczynanie, mutowanie i kończenie spana {#starting-mutating-and-ending-a-span}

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

Kluczowe gwarancje cyklu życia:

- Spany odfiltrowane przez próbkowanie (`SamplingDecision.Drop`) zwracają
  nierejestrujący `Span` przenoszący poprawny `SpanContext`, dzięki czemu
  wychodzące nagłówki `traceparent` zachowują ciągłość śladu.
- `Span.clone()` współdzieli ten sam stan rejestracji i zakończenia, a `Span`
  implementuje `Display` oraz `Debug`. `context()` i `is_recording()` są
  bezblokadowe.
- Limity są egzekwowane po cichu: `ATTRIBUTE_COUNT_LIMIT` (128),
  `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` i `end_at(instant)` są idempotentne: pierwsze wywołanie pieczętuje
  spana pod blokadą i zwalnia blokadę przed dostarczeniem niemutowalnego
  `SpanData` do procesora. Kolejne mutacje i wywołania `end()` są bezoperacyjne.
- `SpanData` udostępnia własnościowe akcesory dla `name()`, `context()`,
  `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`,
  `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`,
  `links()`, `status()`, `resource()`, `instrumentation_scope()` oraz
  `instrumentation_version()`.

## Próbniki (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` ma trzy warianty: `Drop` (nierejestrowany, nieeksportowany,
kontekst nadal się propaguje), `RecordOnly` (rejestrowany lokalnie, nigdy nie
eksportowany) oraz `RecordAndSample` (rejestrowany i eksportowany, ustawia flagę
sampled).

| Fabryka (`SamplerHandle`) | Reguła decyzji |
| --- | --- |
| `always_on()` | Bezwarunkowo `RecordAndSample` |
| `always_off()` | Bezwarunkowo `Drop` |
| `trace_id_ratio(r: Float)` | Deterministycznie po młodszych 63 bitach `TraceId`: próbkowany wtedy i tylko wtedy, gdy `key < r * 2^63` (`r >= 1.0` próbkuje wszystkie bez przepełnienia) |
| `parent_based(root)` | Spany główne odpytują `root`; spany potomne podążają za flagą sampled rodzica (domyślny próbnik `TracerProvider` to `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Implementacja `Sampler` użytkownika (zob. [Ograniczenia](#current-limitations)) |

## Procesory (`core.tracing.processor`) {#processors-core-tracing-processor}

| Uchwyt (`ProcessorHandle`) | Tryb | Uwagi |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Synchroniczny (`SimpleProcessor`) | Eksportuje każdy próbkowany span jako 1-elementowy wsad w `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Asynchroniczne zadanie robocze (`BatchProcessor`) | Ograniczony kanał + odłączone zadanie robocze; odrzuca przy pełnej kolejce i zwiększa `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Rozsyłanie (`CompositeProcessor`) | Klonuje `SpanData` do każdego potomka (ostatni przejmuje własność); `force_flush` / `shutdown` łączą w trybie first-failure-wins |
| `ProcessorHandle.noop()` | Bezoperacyjny | Odrzuca wszystkie spany |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Niestandardowy | Implementacja `SpanProcessor` użytkownika (zob. [Ograniczenia](#current-limitations)) |

`BatchConfig.default()` ustawia `max_queue_size = 2048`, `scheduled_delay = 5 s`,
`max_export_batch_size = 512` oraz `export_timeout = 30 s` (konstruktory:
`with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`,
`with_export_timeout`). Zarówno `SimpleProcessor`, jak i `BatchProcessor`
pomijają niepróbkowane (`RecordOnly`) spany. `force_flush(timeout)` oraz
`shutdown(timeout)` działają jako bariery opróżniające z jednym wspólnym
terminem dla zakolejkowania i potwierdzenia zadania roboczego, zwracając
`QueueFull`, `Timeout` lub `ShutDown` w razie niepowodzenia.

## Eksportery (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` rozszerza `Send + Sync` o metody
`export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` oraz
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Uchwyt (`ExporterHandle`) | Konkretny typ | Zachowanie |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Odrzuca wszystkie spany |
| `ExporterHandle.stdout()` | `StdoutExporter` | Czytelny dla człowieka wiersz na każdy span zapisywany na stdout z serializacją muteksem |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Współdzielony bufor w pamięci do testów (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Dopisuje wiersze spanów rozdzielane znakiem nowej linii do `path` (odczyt-dopisanie-zapis na wsad; odpowiedni dla wolumenów dev/test; błędy I/O zwracają `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Niestandardowy | Implementacja `SpanExporter` użytkownika (zob. [Ograniczenia](#current-limitations)) |

Renderowany format wiersza generowany przez `StdoutExporter`, `InMemoryExporter`
oraz `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Ustrukturyzowane błędy potoku {#structured-pipeline-errors}

`TraceExportResult` to `Success | Failure(ExportError)` z metodami
`is_success()`, `is_failure()`, `clone()` oraz `combine(other)`
zachowującym pierwszy błąd.

`ExportErrorKind` klasyfikuje błędy eksportu i implementuje `Display`,
`Debug`, `PartialEq` oraz `Eq`:

| Wariant | `Display` | `Debug` | Domyślny konstruktor `retryable` |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` niesie `kind: ExportErrorKind`, `message: Text` oraz
`retryable: Bool` (dostępne przez `kind()`, `message()`,
`is_retryable()`, `clone()` oraz `ExportError.new(kind, message,
retryable)`). `ExportError` implementuje `Display`, `Debug`, `PartialEq`
i `Eq`: zarówno `Display`, jak i `Debug` formatują się jako
`export error [<kind>, <retryable|permanent>]: <message>`, a równość
porównuje `(kind, message, retryable)` strukturalnie.

## Propagacja W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` implementuje `TextMapPropagator` (`inject`, `extract`,
`fields`) nad listami nagłówków HTTP `List<(Text, Text)>`, uzupełniony o
funkcje pomocnicze pojedynczego nagłówka `inject_traceparent(&ctx) -> Text` i
`extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true, gdy poprawny

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Format `traceparent`: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`
  (ściśle 55 bajtów, wersja `"00"`, przy wyodrębnianiu hex niezależny od
  wielkości liter, całkowicie zerowe identyfikatory trace/span są odrzucane).
- Parsowanie `tracestate` przycina opcjonalne białe znaki, pomija zniekształcone
  wpisy, ogranicza liczbę elementów do 32 i ignoruje nagłówki przekraczające 4096 bajtów.

## Integracja z systemem kontekstów (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` deklaruje `context Tracer`, a
`core.tracing.provider.TracingTracer` (reeksportowany jako
`core.tracing.TracingTracer`) jest dostarczanym dostawcą produkcyjnym łączącym
to złącze DI z globalnym `TracerProvider`:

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

### API `TracingTracer` {#tracingtracer-api}

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Rozwiązuje nazwany `TracerHandle` z globalnego dostawcy z pustym stosem otwartych spanów |
| `start_span` | `fn(&self, name: Text) -> Span` | Rozpoczyna span automatycznie podpięty do najbardziej wewnętrznego otwartego spana (lub nowy korzeń przy pustym stosie) i odkłada go na wewnętrznie mutowalny stos LIFO |
| `end_span` | `fn(&self, span: Span)` | Wywołuje `span.end()` i usuwa najbardziej wewnętrzny wpis stosu pasujący do `span.context().span_id()` (zakończenia poza kolejnością pozostawiają wewnętrzne spany otwarte) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Ustawia atrybut `Text` na najbardziej wewnętrznym otwartym spanie |
| `add_event` | `fn(&self, name: Text)` | Dodaje zdarzenie ze znacznikiem czasu do najbardziej wewnętrznego otwartego spana |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Zwraca 32-znakowy hex identyfikatora śladu W3C najbardziej wewnętrznego otwartego spana albo `Maybe.None` |

## Limity i budżety wydajnościowe {#limits-and-performance-budgets}

| Stała / Limit | Moduł | Wartość |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 na `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 na `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 na `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Kolejka / wsad / opóźnienie / timeout `BatchConfig.default()` | `processor` | 2048 / 512 / 5 s / 30 s |

Każde egzekwowanie limitu odrzuca nadmiar po cichu, bez rzucania błędów ani
blokowania śledzonego żądania. Na gorącej ścieżce nierejestrujące lub zakończone
spany przerywają wykonanie szybko jednym sprawdzeniem `Bool` i jednym odczytem
atomowym; mutacje rejestrujące przejmują muteks spana i wykonują kopiowanie
przy zapisie ograniczone powyższymi limitami; dyspozycja uchwytów kompiluje się
do bezpośredniego dopasowania wariantów.

## Ograniczenia {#current-limitations}

1. **Niestandardowe etapy potoku (`*Custom`) nie mogą być jeszcze wywoływane.** Dyspozycja obiektów protokołowych (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) nie działa jeszcze w interpreterze VBC: skonstruowanie i skonfigurowanie niestandardowego etapu powiedzie się, ale jego wywołanie panikuje. Używaj zamkniętych wbudowanych uchwytów do czasu wdrożenia dyspozycji obiektów protokołowych.
2. **`SpanProcessor.on_start` otrzymuje `&SpanContext`, a nie aktywny `Span`.** Procesory mogą obserwować starty spanów, ale nie mogą modyfikować atrybutów spana w miejscu podczas `on_start`.
3. **Wbudowane eksportery to `noop`, `stdout`, `in_memory` i `file`.** Eksportery protokołów sieciowych (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) znajdują się poza drzewem za `SpanExporter` i dziedziczą ograniczenie 1. `FileExporter` używa odczytu-dopisania-zapisu na wsad i jest przeznaczony dla wolumenów dev/test, a nie wysoko przepustowych strumieni produkcyjnych.
4. **Jawne podpinanie rodzica w `TracerHandle.start_span`.** Bezpośrednie wywołania `TracerHandle.start_span` wymagają jawnego rodzica `&SpanContext`; dla automatycznego podpinania bieżącego spana w porządku LIFO w obrębie zadania użyj `TracingTracer` przez kontekst DI `Tracer`.
5. **Częściowa równoważność natywnego AOT oraz pokrycie zadań wsadowych.** Zestawy identyfikatorów, kontekstów, spanów i próbników przechodzą pod AOT; pełna równoważność natywna i pokrycie asynchronicznych zadań wsadowych pozostają częściowe.

## Status {#status}

| Podmoduł | Status | Zestaw zgodności |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Potok dostarczania od końca do końca | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Zobacz także {#see-also}

- [`core.metrics`](/pl/docs/stdlib/metrics) — instrumentacja agregująca uzupełniająca śledzenie poszczególnych zdarzeń.
- [`core.context`](/pl/docs/stdlib/context) — system wstrzykiwania zależności udostępniający złącze kontekstu `Tracer`.
- [`core.net`](/pl/docs/stdlib/net) — stos sieciowy, w którym nagłówki W3C Trace Context propagują się między usługami.
