---
title: core.tracing — śledzenie rozproszone (zgodne z OpenTelemetry)
description: Identyfikatory, konteksty spanów, spany, próbniki, procesory, eksportery oraz propagacja W3C Trace Context — podłoże, względem którego instrumentują się frameworki i sterowniki Verum.
status: partial
locale: "pl"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/pl/docs/stdlib/tracing"
---

# `core.tracing` — śledzenie rozproszone {#core-tracing-distributed-tracing}

Prymitywy śledzenia zgodne z OpenTelemetry. Moduł `core.tracing`
dostarcza identyfikatory, konteksty spanów, spany, próbniki, procesory,
eksportery oraz format przewodowy W3C Trace Context. Został zaprojektowany
jako jedyne podłoże śledzenia dla całej platformy: oprogramowanie
pośredniczące serwera (Weft), sterowniki baz danych oraz warstwy RPC mają
instrumentować się względem tego interfejsu, aby spany z każdej warstwy
łączyły się w jeden ślad.

Moduł podąża za podziałem OpenTelemetry na **API** (typy, których dotyka
kod instrumentacji: `Span`, `SpanContext`, atrybuty) oraz **SDK**
(konfigurowalny potok: próbnik → procesor → eksporter, spięty przez
`TracerProvider`).

Etapy potoku wybiera się poprzez **wyliczenia uchwytowe** —
`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — zamknięte typy wariantowe
obejmujące każdą wbudowaną implementację, z których każdy ma wariant
`…Custom` przenoszący implementację użytkownika odpowiedniego
publicznego protokołu (`Sampler`, `SpanProcessor`, `SpanExporter`,
`IdGenerator`). Uchwyty wykonują dyspozycję statycznie; warianty
`…Custom` stanowią złącze zgodności w przód dla dyspozycji obiektów
protokołowych (zobacz [Ograniczenia](#current-limitations)).

## Zgodność ze specyfikacjami {#spec-alignment}

| Specyfikacja | Zakres |
|------|-------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, status, atrybuty, zdarzenia, łącza |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Potok próbnik / procesor / eksporter |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Kodowanie nagłówków HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atrybuty o zasięgu procesu (`service.name`, `service.version`) |

## Układ modułu {#module-layout}

| Podmoduł | Publiczny interfejs |
|-----------|----------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protokół `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — atrybuty o zasięgu procesu |
| `core.tracing.data` | Zamrożona warstwa danych: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | protokół `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, funkcje fabrykujące |
| `core.tracing.exporter` | protokół `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | protokół `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (uchwyt aktywnego spana), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | protokół `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | protokół `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Płaska przestrzeń nazw `core.tracing.*` reeksportuje cały ten interfejs;
powyższe ścieżki podmodułów stanowią formę kanoniczną używaną na tej stronie.

## Potok {#pipeline}

```mermaid
flowchart LR
    I["Instrumentacja"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|eksport partii| E[ExporterHandle]
    E --> Back[(Backend)]
```

SDK oddziela *decyzję* (próbnik), *cykl życia* (procesor) oraz
*wysyłkę* (eksporter), dzięki czemu każdy z tych etapów można wymieniać
niezależnie. `TracerProvider` jest właścicielem jednego próbnika, listy
procesorów (rozdzielanych przez procesor złożony, gdy jest ich więcej niż
jeden), generatora identyfikatorów oraz jednego obiektu `Resource`; każdy
wydany przez niego tracer współdzieli te komponenty. `Span.end()` zamraża
span do postaci `SpanData` i dostarcza go do podłączonego procesora —
zakończenie spana jest tym, co czyni go gotowym do eksportu; porzucenie
spana bez wywołania `end()` celowo powoduje jego utratę.

## Konfiguracja {#setup}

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

Zainstaluj dostawcę raz przy starcie i pobierz tracer dla każdego
komponentu. Przy uporządkowanym zamykaniu przekaż limit czasu do
`global_tracer_provider().shutdown(timeout)`. Globalny rejestr przechowuje
współdzielony uchwyt do zainstalowanego dostawcy. Kolejne wywołania
`global_tracer_provider()` zwracają uchwyty do tego samego dostawcy. Każde
wywołanie `get_tracer(name, version)` tworzy tracer dla tego zakresu i tej
wersji, korzystając z dostawcy wybranego pod muteksem.

* Zainstalowanie zamiennika pozostawia poprzedniego dostawcę i jego
  tracery używalnymi dla wywołujących, którzy wciąż je posiadają. Aby
  opróżnić zbuforowane spany, wywołaj `shutdown` na poprzednim dostawcy.
* Przed instalacją `global_tracer_provider()` zwraca świeżego dostawcę
  bezczynnego (no-op). Dostawca z pustą listą procesorów tworzy bezczynne
  tracery, które propagują konteksty nadrzędne. Skonfigurowany procesor
  wybiera tracer SDK.
* `ProcessorHandle.batch(...)` uruchamia swojego robota roboczego za
  pomocą `spawn_detached`, więc eksport wsadowy wymaga asynchronicznego
  środowiska uruchomieniowego. `ProcessorHandle.simple(...)` jest w pełni
  synchroniczny.

## Identyfikatory {#identifiers}

| Typ | Bajty | Cyfry szesnastkowe | Wartość wartownicza (nieprawidłowa) |
|------|-------|------------|------------------|
| `TraceId` | 16 | 32 | same zera |
| `SpanId`  |  8 | 16 | same zera |

Oba identyfikatory są zwykłymi tablicami bajtów o stałym rozmiarze
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), konstruowanymi przez `from_bytes`,
inspekcjonowanymi za pomocą `as_bytes()`, sprawdzanymi przez `is_invalid()`
oraz porównywanymi dzięki implementacjom protokołów `Eq` / `Hash` /
`Display` (`Display` formatuje kanoniczny zapis szesnastkowy małymi
literami).

Kodek szesnastkowy:

* `to_hex()` wytwarza kanoniczną postać małymi literami (32 / 16 znaków)
  używaną przez nagłówek `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` akceptuje wielkie i małe
  cyfry oraz zwraca `Maybe.None` przy błędnej długości lub dowolnym bajcie
  niebędącym cyfrą szesnastkową.

Generowanie — `generate_trace_id()` / `generate_span_id()`:

* Identyfikatory pobierają 64-bitowe słowa z platformowej operacji
  wewnętrznej CSPRNG — tego samego źródła, z którego korzystają UUID
  według RFC 9562 — są więc prawdziwie losowe, spełniają oczekiwanie
  losowości W3C Trace Context Level 2 i rozkładają się równomiernie na
  młodszych bitach, na których opiera się `TraceIdRatio`.
* Mimo to nigdy nie traktuj identyfikatora śladu ani spana jako tokenu
  bezpieczeństwa. Wdrożenia potrzebujące innego schematu (formatów X-Ray,
  ziarnowanych strumieni testowych) instalują własny generator:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` wybiera źródło:
`default_id_generator()` (strumień SplitMix64) lub
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(zobacz uwagę o niestandardowych etapach w sekcji
[Ograniczenia](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` to bezpieczna dla propagacji tożsamość spana:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — wartość wartownicza „brak rodzica” (same zera).
* `is_valid()` — prawda wtedy i tylko wtedy, gdy oba identyfikatory są niezerowe.
* `is_remote()` — prawda, gdy kontekst został wyekstrahowany z
  przychodzących nagłówków, a nie utworzony w ramach tego procesu.
* `is_sampled()` — skrót dla `flags.is_sampled()`.
* `clone()` kopiuje identyfikatory i flagi oraz wykonuje głęboką kopię
  wpisów `trace_state` (tanie w typowym przypadku pustej listy).

`TraceFlags` opakowuje pojedynczy bajt flag W3C: bit 0 to *sampled*, bity
1–7 są zarezerwowane. `with_sampled(Bool)` zwraca zaktualizowaną kopię;
`to_byte()` zasila koder nagłówków.

`TraceState` to lista dostawców z W3C §3.3 — uporządkowane elementy
`key=value` z limitami specyfikacji egzekwowanymi w momencie mutacji:

| Limit | Wartość |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` jest w stylu niemutowalnym: `with(key, value)` zwraca nowy
stan z elementem **dodanym na początku** (najnowszy modyfikujący znajduje
się jako pierwszy, zgodnie z W3C), zastępując dowolny wcześniejszy element
o tym samym kluczu. Zbyt długie klucze/wartości lub pełna lista pozostawiają
stan bez zmian. `get(&key)` zwraca pierwsze dopasowanie.

## Atrybuty {#attributes}

`AttributeValue` obejmuje kształty wartości OpenTelemetry — cztery
skalary oraz cztery jednorodne tablice:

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

`kind()` zwraca pasujący znacznik `AttributeKind` (`KText`, `KBool`, …)
dla eksporterów dokonujących dyspozycji po kształcie bez destrukturyzacji.
`AttributeValue` i `AttributeSet` implementują `Eq` (wrażliwe na kolejność
dla zbioru — kolejność wstawiania jest częścią jego kontraktu).

`AttributeSet` jest kolekcją klucz/wartość uporządkowaną według kolejności
wstawiania:

* `set(key, value) -> Bool` zastępuje wartość w miejscu, jeśli klucz
  istnieje, w przeciwnym razie dopisuje na końcu. Zwraca `false` — i **po
  cichu odrzuca** wstawienie — po osiągnięciu `ATTRIBUTE_COUNT_LIMIT` (128)
  wpisów: śledzenie nigdy nie powoduje awarii żądania dlatego, że
  instrumentacja źle oszacowała rozmiar zbioru atrybutów. Zwracany
  wskaźnik służy wywołującym śledzącym liczbę odrzuceń.
* `get(&key)` wykonuje liniowe skanowanie do pierwszego dopasowania —
  docelową skalą jest budżet atrybutów na span według OTel, a nie mapa
  ogólnego przeznaczenia.
* `entries()` udostępnia uporządkowane pary `(Text, AttributeValue)` dla
  eksporterów.

## `Resource` {#resource}

`Resource` identyfikuje podmiot wytwarzający telemetrię i jest dołączany
(współdzielony, nie kopiowany) do każdego spana uruchamianego przez tracery
danego dostawcy.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — typowa para `service.name` +
  `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — jawne formy.
* `merge(&other)` — zwraca scalony zasób, w którym przy konflikcie kluczy
  wygrywają atrybuty `other`, a `schema_url` z `other` ma pierwszeństwo,
  jeśli występuje (zgodnie z regułą scalania OTel SDK).
* `Eq` porównuje zbiory atrybutów przez wartość (klucze ORAZ wartości, w
  kolejności wstawiania) oraz `schema_url`.

## Spany {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // domyślny — brak szczególnej roli
    | KindClient     // żądanie wychodzące
    | KindServer     // żądanie przychodzące
    | KindProducer   // wysłanie komunikatu do dostarczenia asynchronicznego
    | KindConsumer;  // odebranie komunikatu z dostarczenia asynchronicznego
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Konstruktory: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Pozostaw `Unset`, chyba że wynik jest
ostatecznie znany — w przeciwnym razie backendy wnioskują status z
semantyki protokołu. `set_status` egzekwuje kratę przejść OTel:

| Bieżący | Żądano `Ok` | Żądano `Error` |
|---------|----------------|-------------------|
| `Unset` | zastosowano | zastosowano |
| `Ok`    | zignorowano | zastosowano |
| `Error` | zignorowano | zignorowano (końcowy) |

### Rozpoczynanie spana {#starting-a-span}

`start_span` przyjmuje pełny zestaw argumentów — nazwę, rodzaj, początkowe
atrybuty, łącza oraz jawny kontekst nadrzędny. Nie ma parametrów
domyślnych; puste wartości należy przekazać jawnie:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // lub wyekstrahowany z nagłówków przychodzących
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

Dla rejestrującego spana tracer SDK:

1. dziedziczy `TraceId` rodzica, gdy rodzic jest prawidłowy, w przeciwnym
   razie generuje nowy;
2. generuje nowy `SpanId`;
3. konsultuje próbnik;
4. ustawia flagę *sampled* wtedy i tylko wtedy, gdy decyzja brzmiała
   `RecordAndSample`, oraz przejmuje zwrócony przez próbnik `TraceState`;
5. przy `Drop` zwraca **nierejestrujący span, który nadal przenosi
   prawidłowy kontekst** — ciągłość `traceparent` przetrwa przeskoki
   pominięte przez próbkowanie;
6. zapisuje `parent_span_id`, gdy rodzic jest prawidłowy;
7. przechwytuje zarówno monotoniczną chwilę startu, jak i zegarowy czas
   startu (kotwicę eksportu);
8. stempluje współdzielony `Resource` oraz zakres/wersję instrumentacji
   tracera;
9. wywołuje `on_start(&context, parent)` na procesorach dostawcy.

### Mutowanie aktywnego spana {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // z atrybutami
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Semantyka współbieżności i cyklu życia:

* `Span.clone()` zwraca kolejny uchwyt do tego samego nagrania. Każdy
  uchwyt niesie niemutowalny kontekst na potrzeby propagacji. Formatowanie
  rejestrującego spana na krótko blokuje jego stan w celu odczytania
  bieżącej nazwy.
* Każdy uchwyt obserwuje zmiany nazwy i zakończenie. Zakończenie spana
  opieczętowuje dane pod jego muteksem. Późniejsze próby zapisania
  atrybutów, nazw i zdarzeń nie przynoszą efektu.
* `is_recording()` nie używa blokad (lock-free).
* Limity na span: `SPAN_EVENT_LIMIT` = 128 zdarzeń, `SPAN_LINK_LIMIT` =
  128 łączy, limit atrybutów z `ATTRIBUTE_COUNT_LIMIT`. Dodania ponad
  limit są po cichu odrzucane.
* `record_exception(type, message)` emituje zdarzenie `"exception"` z
  atrybutami `exception.type` i `exception.message`.
* `span.context()` zwraca kopię `SpanContext` w dowolnym momencie życia
  spana, bez blokowania.

### Kończenie spana {#ending-a-span}

```verum
span.end();                    // zamroź teraz + dostarcz do procesora
span.end_at(explicit_instant); // odtwarzanie / testy
```

`end()` rejestruje bieżącą chwilę. `end_at(instant)` używa dostarczonej
chwili. Pierwsze wywołanie z dowolnego uchwytu opieczętowuje span i zwalnia
jego muteks przed przekazaniem niemutowalnego `SpanData` do procesora.
Kolejne wywołania wracają natychmiast, włącznie z wywołaniami przez klon.
Ostateczna nazwa pozostaje dostępna do formatowania.

`SpanData` jest eksportowaną postacią: nazwa, kontekst, `parent_span_id`,
rodzaj, monotoniczne chwile startu/końca (`duration()` jest wyprowadzane),
zegarowe kotwice `start_system_time()` / `end_system_time()`, atrybuty,
zdarzenia, łącza, końcowy status, współdzielony `Resource` oraz zakres/wersja
instrumentacji. Procesory i eksportery konsumują wyłącznie `SpanData`.

## Próbniki {#samplers}

Próbkowanie na początku śladu (head-based sampling) decyduje w momencie
`start_span`, czy span ma być rejestrowany i czy ma być eksportowany.

```verum
public type SamplingDecision is
    | Drop             // nierejestrowany, nieeksportowany (kontekst nadal propaguje)
    | RecordOnly       // rejestrowany do inspekcji lokalnej, nigdy nieeksportowany
    | RecordAndSample; // rejestrowany ORAZ eksportowany (ustawia flagę sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // przejmowany przez kontekst nowego spana
};
```

`SamplerHandle` wybiera próbnik; funkcje fabrykujące budują te standardowe:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Uchwyt | Reguła decyzji |
|--------|---------------|
| `always_on()` | Zawsze `RecordAndSample` |
| `always_off()` | Zawsze `Drop` |
| `trace_id_ratio(r)` | Deterministycznie na podstawie identyfikatora śladu: próbkowany wtedy i tylko wtedy, gdy młodsze 63 bity identyfikatora mieszczą się poniżej `r · 2^63`; identyczne identyfikatory śladu zawsze są zgodne, a `r = 1.0` jest dokładne (brak problemu brzegowego z przepełnieniem) |
| `parent_based(root)` | Spany główne (root) konsultują `root`; spany potomne podążają za flagą sampled rodzica (domyślne okablowanie OTel: próbkowany rodzic → włączone, niepróbkowany → wyłączone) |
| `custom_sampler(shared_dyn)` | Implementacja `Sampler` użytkownika — zobacz uwagę o niestandardowych etapach |

Domyślną wartością konstruktora, gdy `with_sampler` nie zostanie wywołane,
jest `parent_based(always_on())` — podążaj za rodzicem, próbkuj wszystkie
lokalne spany główne.

Kontrakt protokołu `Sampler` jest **czysty**: `should_sample` musi być
pozbawione efektów ubocznych, ponieważ działa bezpośrednio w wątku, który
rozpoczyna span. `TraceIdRatio` opiera się na MŁODSZYCH 8 bajtach
identyfikatora śladu (zamaskowanych do 63 bitów) zgodnie z wytycznymi OTel
dotyczącymi spójnego prawdopodobieństwa — są to dokładnie te same bajty,
które W3C Trace Context Level 2 wyznacza jako losowe i które losuje
domyślny generator identyfikatorów.

## Procesory {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` wybiera etap:

| Uchwyt | Tryb | Kiedy używać |
|--------|------|-------------|
| `ProcessorHandle.simple(exporter)` | Synchroniczny — `on_end` eksportuje każdy próbkowany span jako partię jednoelementową | Programowanie, testy, narzędzia o małym natężeniu ruchu |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Ograniczony kanał + odłączone zadanie robocze | Obciążenia produkcyjne |
| `ProcessorHandle.composite(children)` | Rozgałęzienie (fan-out); każde dziecko dostaje własną kopię `SpanData`; wyniki agregują się w trybie pierwsze-niepowodzenie-wygrywa | Wiele ujść |
| `ProcessorHandle.noop()` | Odrzuca wszystko | Wartość domyślna dla struktury |
| `ProcessorHandle.custom(shared_dyn)` | Implementacja `SpanProcessor` użytkownika — zobacz uwagę o niestandardowych etapach | — |

Eksportery otrzymują wyłącznie **próbkowane** spany: zarówno `simple`,
jak i `batch` pomijają niepróbkowane (`RecordOnly`) spany w `on_end`,
zgodnie z kontraktem OTel SDK.

Konfiguracja `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // pojemność ograniczonego kanału; domyślnie 2048
    scheduled_delay: Duration,     // rytm opróżniania; domyślnie 5 s
    max_export_batch_size: Int,    // próg eksportu; domyślnie 512
    export_timeout: Duration,      // limit czasu przekazywany eksporterowi przy flush/shutdown; domyślnie 30 s
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` kolejkuje próbkowany span bez blokowania wywołującego. Pełna
kolejka zwiększa licznik `BatchProcessor.dropped_spans()`. Zadanie w tle
eksportuje przy osiągnięciu `max_export_batch_size` lub po wygaśnięciu
`scheduled_delay`. Utrzymuje ono jednego odbiorcę przez cały czas życia
procesora.

`force_flush(timeout)` i `shutdown(timeout)` kolejkują żądanie i czekają,
aż eksporter je potwierdzi. Wątek wywołujący może posuwać naprzód ten
procesor w trakcie oczekiwania. Obie operacje dzielą jeden limit czasu na
kolejkowanie i potwierdzenie. Pełna kolejka po upływie tego terminu zwraca
`QueueFull`, nieodpowiedziane żądanie zwraca `Timeout`, a zamknięty procesor
zwraca `ShutDown`.

## Eksportery {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` wybiera ujście:

| Uchwyt | Zachowanie |
|--------|-----------|
| `ExporterHandle.noop()` | Odrzuca wszystko |
| `ExporterHandle.stdout()` | Jeden czytelny dla człowieka wiersz na span; muteks serializuje współbieżne partie |
| `ExporterHandle.in_memory(exp)` | Klony współdzielą bufor wyjściowy. `lines_len()` zlicza jego wpisy, a `take_text()` je opróżnia. |
| `ExporterHandle.custom(shared_dyn)` | Implementacja `SpanExporter` użytkownika — zobacz uwagę o niestandardowych etapach |

Kształt wiersza `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Eksporty po wywołaniu `shutdown` kończą się niepowodzeniem z błędem
`ExportErrorKind.ShutDown`. Eksportery protokołów przewodowych (OTLP/gRPC,
OTLP/HTTP, Jaeger, Zipkin, formaty dostawców) są celowo umieszczone poza
głównym drzewem źródeł: żyją w osobnych cogach i implementują
trzymetodowy protokół zamiast być dostarczane wewnątrz `core.tracing`.

### Ustrukturyzowane błędy potoku {#structured-pipeline-errors}

Każdy etap raportuje błędy poprzez `TraceExportResult`:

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

Konstruktory utrwalają kontrakt ponawiania (`timeout` / `transport` /
`queue_full` nadają się do ponowienia; `serialization` / `shut_down` /
`internal` są trwałe). `TraceExportResult.combine(other)` agreguje wyniki
wieloetapowe w trybie pierwsze-niepowodzenie-wygrywa — korzystają z tego
`force_flush` / `shutdown` dostawcy oraz procesor złożony.

## Propagacja W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` jest kanoniczną implementacją dla pary nagłówków
`traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Strona serwera — nagłówki przychodzące → nadrzędny SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// Strona klienta — nagłówki wychodzące
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Format nagłówków:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Semantyka kodeka:

* **Inject** nie zapisuje niczego dla nieprawidłowego kontekstu;
  `tracestate` jest emitowane wyłącznie wtedy, gdy jest niepuste.
* **Extract** dopasowuje nazwy nagłówków bez rozróżniania wielkości liter
  ASCII, parsuje rygorystycznie (dokładnie 55 bajtów, wersja dosłownie
  `"00"`, myślniki na stałych pozycjach, cyfry szesnastkowe bez
  rozróżniania wielkości liter), odrzuca identyfikatory śladu lub spana
  złożone z samych zer zgodnie z wymogiem W3C oraz zwraca
  `SpanContext.invalid()` przy dowolnym zniekształceniu — wywołujący
  rozgałęziają się wyłącznie po `is_valid()`. Wyekstrahowane konteksty są
  oznaczane jako `is_remote = true`.
* **Parsowanie `tracestate`** przycina opcjonalne białe znaki wokół
  każdego elementu, pomija zniekształcone elementy zamiast odrzucać cały
  nagłówek, narzuca twardy limit 32 akceptowanych elementów oraz całkowicie
  ignoruje nagłówki dłuższe niż 4096 bajtów, dzięki czemu wrogi nadawca
  nie może przemycić nieograniczonego stanu.

Funkcje pomocnicze dla pojedynczego nagłówka, przydatne na brzegach, gdzie
pełna mapa nagłówków nie bierze udziału:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" gdy ctx jest nieprawidłowy
let ctx2 = extract_traceparent(&value);       // nieprawidłowy kontekst przy błędzie parsowania
```

## Integracja z systemem kontekstów {#context-system-integration}

`core.context.standard` deklaruje **kontekst** `Tracer` — złącze
wstrzykiwania zależności dla kodu chcącego prowadzić śledzenie bez
wskazywania konkretnego tracera:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Typ `Span` tego kontekstu **jest** typem `core.tracing.span.Span` — nie
istnieje równoległa definicja. Testy dostarczają atrapę (mock); produkcja
instaluje dostawcę delegującego do `core.tracing.get_tracer(...)`. W
`core.tracing` nie jest dostarczany gotowy dostawca produkcyjny łączący
ten kontekst z globalnym `TracerProvider`, więc aplikacje same spinają tę
delegację. Zobacz [`stdlib/context`](/pl/docs/stdlib/context), aby poznać
sam system kontekstów.

## Zestawienie limitów {#limits-reference}

| Stała | Moduł | Wartość |
|----------|--------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 na `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Kolejka partii / rozmiar partii / opóźnienie / limit czasu eksportu | `processor` | 2048 / 512 / 5 s / 30 s (domyślne) |

Całe egzekwowanie limitów polega na *cichym odrzucaniu* — instrumentacja
nigdy nie rzuca wyjątków, nigdy nie blokuje i nigdy nie powoduje awarii
śledzonego żądania. Jedynymi obserwowalnymi wskaźnikami są wartość `Bool`
zwracana przez `AttributeSet.set` oraz `BatchProcessor.dropped_spans()`.

## Uwagi o wydajności {#performance-notes}

Budżety projektowe dla gorącej ścieżki:

| Operacja | Model kosztu |
|-----------|-----------|
| `generate_trace_id` / `generate_span_id` | dwa / jedno pobranie słowa CSPRNG przez platformową operację wewnętrzną |
| Mutator na nierejestrującym / zakończonym spanie | jedno sprawdzenie `Bool` + jeden luźny odczyt atomowy, natychmiastowy powrót — brak blokady |
| Mutator na rejestrującym spanie | zajęcie muteksu + aktualizacja stanu metodą copy-on-write (ograniczona przez limity na span) |
| `tracer.start_span` | jedna alokacja `SpanInner` + jedna alokacja `Shared<Mutex<…>>` + bezpośrednie dopasowanie próbnika + jeden odczyt zegara ściennego |
| `on_end` dla partii | pojedyncze `try_send` na ograniczonym kanale |
| Dyspozycja uchwytu (próbnik / procesor / eksporter) | jedno dopasowanie wariantu — brak dynamicznego wyszukiwania |
| `W3CTraceContext.inject` | kodowanie szesnastkowe o stałej szerokości do dwóch ciągów nagłówków |
| `SpanContext.clone()` | kopiuje identyfikatory + flagi; wykonuje głęboką kopię wpisów trace-state (zwykle zero) |

## Ograniczenia {#current-limitations}

1. **Niestandardowe (`…Custom`) etapy potoku nie mogą być wywoływane.**
   Dyspozycja obiektów protokołowych (`Shared<dyn Sampler>` i pokrewne)
   nie jest zaimplementowana w interpreterze VBC: utworzenie i
   skonfigurowanie niestandardowego etapu działa, ale pierwsze wywołanie
   w niego powoduje panikę. Zamknięty zbiór wariantów uchwytów obejmuje
   każdy wbudowany etap; próbniki, procesory i eksportery firm trzecich
   wymagają dyspozycji obiektów protokołowych, zanim będą mogły działać.
2. **`SpanProcessor.on_start` otrzymuje kontekst spana, a nie aktywny
   `Span`** — niestandardowe procesory mogą obserwować rozpoczęcia
   spanów, ale nie mogą wzbogacać spana w miejscu.
3. **Wbudowane eksportery to `noop`, `stdout` oraz `in_memory`.** OTLP i
   eksportery dostawców są osobnymi cogami za protokołem `SpanExporter` i
   dziedziczą ograniczenie 1.
4. **Brak wewnątrzprocesowej propagacji „bieżącego spana”.** Relacja
   rodzicielstwa jest jawna — przekaż nadrzędny `SpanContext` do
   `start_span`; propagacja międzyprocesowa przez nagłówki W3C jest w
   pełni wspierana.
5. **Kontekst DI `Tracer` nie ma wbudowanego dostawcy produkcyjnego** —
   aplikacje łączą go bezpośrednio z `get_tracer`.
6. **Zachowanie robota wsadowego w czasie wykonania oraz części poziomu
   AOT mają częściowe pokrycie testami zgodności.** Zestawy dla
   identyfikatorów, kontekstu, spana i próbnika przechodzą w AOT;
   pozostałe zestawy pozostają częściowe.

## Zobacz też {#see-also}

- [`stdlib/metrics`](/pl/docs/stdlib/metrics) — instrumentacja agregująca;
  uzupełnienie dla śledzenia poszczególnych zdarzeń.
- [`stdlib/context`](/pl/docs/stdlib/context) — system kontekstów
  udostępniający złącze DI `Tracer`.
- [`stdlib/net/weft`](/pl/docs/stdlib/net/weft/overview) — warstwa
  oprogramowania pośredniczącego po stronie serwera, do instrumentacji
  której zaprojektowano ten moduł.
