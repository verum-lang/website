---
title: "core.tracing — Verteiltes Tracing (OpenTelemetry-kompatibel)"
description: "Identifikatoren, Span-Kontexte, Spans, Sampler, Prozessoren, Exporter und W3C-Trace-Context-Propagierung — das Substrat, gegen das Verum-Frameworks und -Treiber instrumentieren."
status: partial
locale: "de"
canonicalId: "stdlib/tracing"
canonicalSha256: "61f5cf63ba14e1a5"
slug: "/de/docs/stdlib/tracing"
---

# `core.tracing` — Verteiltes Tracing {#core-tracing-distributed-tracing}

OpenTelemetry-kompatible Tracing-Primitive. `core.tracing` liefert
Identifikatoren, Span-Kontexte, Spans, Sampler, Prozessoren, Exporter sowie das
W3C-Trace-Context-Übertragungsformat. Es ist als das einheitliche
Tracing-Substrat der Plattform konzipiert: Server-Middleware (Weft),
Datenbanktreiber und RPC-Schichten sollen gegen diese Oberfläche
instrumentieren, sodass Spans aus jeder Schicht zu einem einzigen Trace
zusammengefügt werden.

Das Modul folgt der OpenTelemetry-Aufteilung in eine **API** (Typen, die
Instrumentierungscode berührt: `Span`, `SpanContext`, Attribute) und ein **SDK**
(die konfigurierbare Pipeline: Sampler → Prozessor → Exporter, verdrahtet über
einen `TracerProvider`).

Pipeline-Stufen werden über **Handle-Enums** ausgewählt — `SamplerHandle`,
`ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`, `TracerHandle` —
geschlossene Variantentypen, die jede Implementierung im Quellbaum abdecken,
jeweils mit einer `…Custom`-Variante, die eine Benutzerimplementierung des
zugehörigen öffentlichen Protokolls (`Sampler`, `SpanProcessor`, `SpanExporter`,
`IdGenerator`) trägt. Die Handles dispatchen statisch; die
`…Custom`-Varianten bilden die Vorwärtskompatibilitäts-Nahtstelle für
Protokollobjekt-Dispatch (siehe [Aktuelle Einschränkungen](#current-limitations)).

## Spezifikationsabgleich {#spec-alignment}

| Spezifikation | Umfang |
|------|-------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span`-API, `SpanKind`, Status, Attribute, Events, Links |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Sampler-/Prozessor-/Exporter-Pipeline |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent`- / `tracestate`-HTTP-Header-Kodierung |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Prozessweite Attribute (`service.name`, `service.version`) |

## Modulaufbau {#module-layout}

| Submodul | Öffentliche Oberfläche |
|-----------|----------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, Protokoll `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — prozessweite Attribute |
| `core.tracing.data` | Eingefrorene Datenschicht: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | Protokoll `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, Fabrikkfunktionen |
| `core.tracing.exporter` | Protokoll `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | Protokoll `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (das Live-Handle), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protokoll `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | Protokoll `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Der flache Namensraum `core.tracing.*` re-exportiert diese gesamte Oberfläche;
die oben genannten Submodulpfade sind die auf dieser Seite verwendete
kanonische Form.

## Pipeline {#pipeline}

```mermaid
flowchart LR
    I[Instrumentierung] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|Batch exportieren| E[ExporterHandle]
    E --> Back[(Backend)]
```

Das SDK trennt *Entscheidung* (Sampler), *Lebenszyklus* (Prozessor) und
*Versand* (Exporter), damit jede Komponente unabhängig ausgetauscht werden
kann. Ein `TracerProvider` besitzt einen Sampler, eine Liste von Prozessoren
(bei mehr als einem über einen Composite verteilt), einen ID-Generator und eine
`Resource`; jeder von ihm ausgegebene Tracer teilt sich diese Komponenten.
`Span.end()` friert den Span zu einem `SpanData` ein und übergibt ihn an den
angehängten Prozessor — das Beenden eines Spans macht ihn erst exportierbar;
wird ein Span ohne `end()` verworfen, geht er absichtlich verloren.

## Einrichtung {#setup}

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

Installieren Sie beim Start einmalig einen Provider und lösen Sie für jede
Komponente einen Tracer auf. Übergeben Sie beim geordneten Beenden ein
Timeout an `global_tracer_provider().shutdown(timeout)`. Die globale
Registrierung hält ein gemeinsam genutztes Handle auf den installierten
Provider. Wiederholte Aufrufe von `global_tracer_provider()` liefern Handles
auf denselben Provider zurück. Jeder Aufruf von `get_tracer(name, version)`
erzeugt einen Tracer für diesen Scope und diese Version unter Verwendung des
unter dem Mutex ausgewählten Providers.

* Die Installation eines Ersatzes lässt den vorherigen Provider und seine
  Tracer für Aufrufer, die sie noch halten, weiter nutzbar. Um gepufferte Spans
  zu leeren, rufen Sie `shutdown` auf dem vorherigen Provider auf.
* Vor der Installation liefert `global_tracer_provider()` einen frischen
  No-op-Provider. Ein Provider mit leerer Prozessorliste erzeugt No-op-Tracer,
  die Elternkontexte propagieren. Ein konfigurierter Prozessor wählt einen
  SDK-Tracer.
* `ProcessorHandle.batch(...)` startet seinen Worker über `spawn_detached`,
  sodass Batch-Export die Async-Laufzeit erfordert. `ProcessorHandle.simple(...)`
  arbeitet vollständig synchron.

## Identifikatoren {#identifiers}

| Typ | Bytes | Hex-Ziffern | Ungültiger Sentinel |
|------|-------|------------|------------------|
| `TraceId` | 16 | 32 | nur Nullen |
| `SpanId`  |  8 | 16 | nur Nullen |

Beide Identifikatoren sind einfache Byte-Arrays fester Größe
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), konstruiert mit `from_bytes`, inspiziert
mit `as_bytes()`, geprüft mit `is_invalid()` und verglichen über die
Protokollimplementierungen `Eq` / `Hash` / `Display` (`Display` rendert das
kanonische Kleinschreibungs-Hex-Format).

Hex-Codec:

* `to_hex()` erzeugt die kanonische Kleinschreibungsform (32 / 16 Zeichen), die
  der `traceparent`-Header verwendet.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` akzeptiert Groß- und
  Kleinbuchstaben und gibt bei falscher Länge oder einem Nicht-Hex-Byte
  `Maybe.None` zurück.

Erzeugung — `generate_trace_id()` / `generate_span_id()`:

* Identifikatoren beziehen 64-Bit-Wörter aus dem Plattform-CSPRNG-Intrinsic —
  derselben Quelle, die auch RFC-9562-UUIDs nutzen — sodass sie echt zufällig
  sind, die Zufälligkeitsanforderung von W3C Trace Context Level 2 erfüllen und
  sich gleichmäßig über die niedrigen Bits verteilen, auf die `TraceIdRatio`
  prüft.
* Behandeln Sie dennoch eine Trace- oder Span-ID niemals als Sicherheitstoken.
  Deployments, die ein anderes Schema benötigen (X-Ray-Formate, deterministische
  Test-Streams), installieren einen benutzerdefinierten Generator:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` wählt die Quelle: `default_id_generator()` (der
SplitMix64-Stream) oder `custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(siehe den Hinweis zu benutzerdefinierten Stufen unter
[Aktuelle Einschränkungen](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` ist die propagierungssichere Identität eines Spans:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — der „kein Eltern-Span“-Sentinel (lauter Null-IDs).
* `is_valid()` — wahr genau dann, wenn beide IDs ungleich null sind.
* `is_remote()` — wahr, wenn der Kontext aus eingehenden Headern extrahiert
  und nicht prozessintern erzeugt wurde.
* `is_sampled()` — Kurzform für `flags.is_sampled()`.
* `clone()` kopiert die IDs und Flags und erstellt eine tiefe Kopie der
  `trace_state`-Einträge (im üblichen leeren Fall günstig).

`TraceFlags` kapselt das einzelne W3C-Flags-Byte: Bit 0 ist *sampled*, die
Bits 1–7 sind reserviert. `with_sampled(Bool)` gibt eine aktualisierte Kopie
zurück; `to_byte()` speist den Header-Encoder.

`TraceState` ist die W3C-§3.3-Vendor-Liste — geordnete `key=value`-Einträge,
deren Spezifikationsgrenzen bei Änderungen durchgesetzt werden:

| Grenze | Wert |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` folgt einem unveränderlichen Stil: `with(key, value)` liefert
einen neuen Zustand zurück, dem der Eintrag **vorangestellt** wird (der
zuletzt ändernde Akteur steht gemäß W3C vorn) und der jeden vorherigen Eintrag
mit demselben Schlüssel ersetzt. Übergroße Schlüssel/Werte oder eine volle Liste
lassen den Zustand unverändert. `get(&key)` liefert den ersten Treffer.

## Attribute {#attributes}

`AttributeValue` deckt die OpenTelemetry-Wertformen ab — vier Skalare plus vier
homogene Arrays:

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

`kind()` liefert das passende `AttributeKind`-Tag (`KText`, `KBool`, …) für
Exporter, die nach Form dispatchen, ohne zu destrukturieren. `AttributeValue`
und `AttributeSet` implementieren `Eq` (bei `AttributeSet` reihenfolgeabhängig
— die Einfügereihenfolge ist Teil des Vertrags).

`AttributeSet` ist eine nach Einfügereihenfolge geordnete
Schlüssel-Wert-Sammlung:

* `set(key, value) -> Bool` ersetzt an Ort und Stelle, falls der Schlüssel
  existiert, und hängt andernfalls an. Es gibt `false` zurück — und **verwirft
  die Einfügung stillschweigend** — sobald `ATTRIBUTE_COUNT_LIMIT` (128)
  Einträge erreicht sind: Tracing lässt niemals eine Anfrage fehlschlagen, weil
  die Instrumentierung ein Attribut-Set falsch dimensioniert hat. Der
  Rückgabewert dient Aufrufern, die verworfene Einträge zählen.
* `get(&key)` ist eine lineare Suche nach dem ersten Treffer — die
  vorgesehene Größenordnung ist das OTel-Attributbudget pro Span, keine
  allgemeine Map.
* `entries()` legt die geordneten `(Text, AttributeValue)`-Paare für Exporter
  offen.

## `Resource` {#resource}

Eine `Resource` identifiziert die Entität, die Telemetrie erzeugt, und wird
(gemeinsam genutzt, nicht kopiert) an jeden Span angehängt, den die Tracer
des Providers starten.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — das gängige Paar `service.name` +
  `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — explizite Formen.
* `merge(&other)` — liefert eine zusammengeführte Resource, bei der bei
  Schlüsselkonflikten die Attribute von `other` gewinnen und `other`s `schema_url`
  Vorrang hat, sofern vorhanden (gemäß der OTel-SDK-Merge-Regel).
* `Eq` vergleicht Attribut-Sets nach Wert (Schlüssel UND Werte, in
  Einfügereihenfolge) plus die `schema_url`.

## Spans {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // Standard — keine spezifische Rolle
    | KindClient     // ausgehende Anfrage
    | KindServer     // eingehende Anfrage
    | KindProducer   // Nachricht für asynchrone Zustellung absetzen
    | KindConsumer;  // Nachricht aus asynchroner Zustellung empfangen
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Konstruktoren: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Belassen Sie `Unset`, sofern das Ergebnis
nicht definitiv bekannt ist — Backends leiten den Status andernfalls aus der
Protokollsemantik ab. `set_status` erzwingt den OTel-Übergangsverband:

| Aktuell | `Ok` angefordert | `Error` angefordert |
|---------|----------------|-------------------|
| `Unset` | übernommen | übernommen |
| `Ok`    | ignoriert | übernommen |
| `Error` | ignoriert | ignoriert (endgültig) |

### Einen Span starten {#starting-a-span}

`start_span` nimmt die vollständige Argumentliste entgegen — Name, Art,
initiale Attribute, Links und einen expliziten Elternkontext. Es gibt keine
Standardparameter; übergeben Sie leere Werte explizit:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // oder aus eingehenden Headern extrahiert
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

Für einen aufzeichnenden Span erledigt der SDK-Tracer Folgendes:

1. Er übernimmt die `TraceId` des Elternkontexts, wenn dieser gültig ist, und
   erzeugt andernfalls eine neue;
2. er erzeugt eine neue `SpanId`;
3. er befragt den Sampler;
4. er setzt das *sampled*-Flag genau dann, wenn die Entscheidung
   `RecordAndSample` war, und übernimmt den vom Sampler zurückgegebenen
   `TraceState`;
5. bei `Drop` gibt er einen **nicht aufzeichnenden Span zurück, der dennoch
   den gültigen Kontext trägt** — die `traceparent`-Kontinuität überdauert
   herausgesampelte Hops;
6. er erfasst `parent_span_id`, wenn der Elternkontext gültig ist;
7. er erfasst sowohl den monotonen Startzeitpunkt als auch die Echtzeit-Startzeit
   (den Export-Anker);
8. er prägt die gemeinsame `Resource` sowie Instrumentierungs-Scope/-Version des
   Tracers auf;
9. er ruft `on_start(&context, parent)` auf den Prozessoren des Providers auf.


### Einen aktiven Span verändern {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // mit Attributen
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Nebenläufigkeits- und Lebenszyklussemantik:

* `Span.clone()` liefert ein weiteres Handle auf dieselbe Aufzeichnung. Jedes
  Handle trägt den unveränderlichen Kontext für die Propagierung. Das
  Formatieren eines aufzeichnenden Spans sperrt kurz seinen Zustand, um den
  aktuellen Namen auszulesen.
* Jedes Handle beobachtet Umbenennungen und den Abschluss. Das Beenden eines
  Spans versiegelt die Daten unter seinem Lock. Spätere Versuche, Attribute,
  Namen und Events aufzuzeichnen, bleiben wirkungslos.
* `is_recording()` ist lockfrei.
* Obergrenzen pro Span: `SPAN_EVENT_LIMIT` = 128 Events,
  `SPAN_LINK_LIMIT` = 128 Links, Attribut-Obergrenze gemäß
  `ATTRIBUTE_COUNT_LIMIT`. Darüber hinausgehende Hinzufügungen werden
  stillschweigend verworfen.
* `record_exception(type, message)` erzeugt ein `"exception"`-Event mit den
  Attributen `exception.type` und `exception.message`.
* `span.context()` liefert zu jedem Zeitpunkt im Lebenszyklus des Spans ohne
  Lock eine Kopie des `SpanContext`.

### Einen Span beenden {#ending-a-span}

```verum
span.end();                    // jetzt einfrieren + an den Prozessor liefern
span.end_at(explicit_instant); // Replay / Tests
```

`end()` erfasst den aktuellen Zeitpunkt. `end_at(instant)` verwendet den
übergebenen Zeitpunkt. Der erste Aufruf über ein beliebiges Handle versiegelt
den Span und gibt dessen Lock frei, bevor die unveränderlichen `SpanData` an
den Prozessor übergeben werden. Weitere Aufrufe kehren sofort zurück,
einschließlich Aufrufen über einen Klon. Der endgültige Name bleibt für die
Formatierung verfügbar.

`SpanData` ist die exportierte Form: Name, Kontext, `parent_span_id`, Art,
monotone Start-/Endzeitpunkte (`duration()` ist abgeleitet), die
Echtzeit-Anker `start_system_time()` / `end_system_time()`, Attribute, Events,
Links, endgültiger Status, die gemeinsame `Resource` sowie
Instrumentierungs-Scope/-Version. Prozessoren und Exporter verarbeiten
ausschließlich `SpanData`.

## Sampler {#samplers}

Head-basiertes Sampling entscheidet zur `start_span`-Zeit, ob der Span
aufgezeichnet und ob er exportiert wird.

```verum
public type SamplingDecision is
    | Drop             // nicht aufgezeichnet, nicht exportiert (Kontext propagiert weiter)
    | RecordOnly       // für lokale Inspektion aufgezeichnet, niemals exportiert
    | RecordAndSample; // aufgezeichnet UND exportiert (setzt das sampled-Flag)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // wird vom Kontext des neuen Spans übernommen
};
```

`SamplerHandle` wählt den Sampler aus; Fabrikfunktionen erstellen die
Standard-Sampler:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Handle | Entscheidungsregel |
|--------|---------------|
| `always_on()` | immer `RecordAndSample` |
| `always_off()` | immer `Drop` |
| `trace_id_ratio(r)` | Deterministisch nach Trace-ID: gesampelt genau dann, wenn die unteren 63 Bits der ID unter `r · 2^63` liegen; identische Trace-IDs stimmen stets überein, und `r = 1.0` ist exakt (kein Überlauf-Randfall) |
| `parent_based(root)` | Root-Spans befragen `root`; Kind-Spans folgen dem `sampled`-Flag des Eltern-Spans (OTel-Standardverdrahtung: gesampelte Eltern → an, ungesampelte → aus) |
| `custom_sampler(shared_dyn)` | Benutzerimplementierung von `Sampler` — siehe den Hinweis zu benutzerdefinierten Stufen |

Der Standardwert des Builders, wenn `with_sampler` nicht aufgerufen wird, ist
`parent_based(always_on())` — dem Eltern-Span folgen, alle lokalen Roots
sampeln.

Der Protokollvertrag von `Sampler` ist **rein**: `should_sample` muss
nebeneffektfrei sein, da es inline auf dem Thread läuft, der den Span startet.
`TraceIdRatio` stützt sich gemäß der OTel-Empfehlung für konsistente
Wahrscheinlichkeiten auf die UNTEREN 8 Bytes der Trace-ID (maskiert auf 63 Bits)
— dieselben Bytes, die W3C Trace Context Level 2 als zufällig ausweist und die
der Standard-ID-Generator randomisiert.

## Prozessoren {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` wählt die Stufe:

| Handle | Modus | Wann verwenden |
|--------|------|-------------|
| `ProcessorHandle.simple(exporter)` | Synchron — `on_end` exportiert jeden gesampelten Span als Ein-Element-Batch | Entwicklung, Tests, Werkzeuge mit geringem Aufkommen |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Begrenzter Kanal + losgelöster Worker-Task | Produktiv-Workloads |
| `ProcessorHandle.composite(children)` | Fan-out; jedes Kind erhält seine eigene `SpanData`-Kopie; Ergebnisse aggregieren nach First-Failure-Wins | Mehrere Senken |
| `ProcessorHandle.noop()` | Verwirft alles | Struktureller Standardwert |
| `ProcessorHandle.custom(shared_dyn)` | Benutzerimplementierung von `SpanProcessor` — siehe den Hinweis zu benutzerdefinierten Stufen | — |

Exporter erhalten ausschließlich **gesampelte** Spans: Sowohl `simple` als
auch `batch` überspringen ungesampelte (`RecordOnly`) Spans in `on_end`, gemäß
dem OTel-SDK-Vertrag.

Konfiguration von `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // Kapazität des begrenzten Kanals; Standard 2048
    scheduled_delay: Duration,     // Flush-Takt; Standard 5 s
    max_export_batch_size: Int,    // Exportschwelle; Standard 512
    export_timeout: Duration,      // Deadline für Exporter-Flush/-Shutdown; Standard 30 s
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` reiht einen gesampelten Span in die Warteschlange ein, ohne den
Aufrufer zu blockieren. Eine volle Warteschlange erhöht
`BatchProcessor.dropped_spans()`. Der Hintergrund-Task exportiert bei
`max_export_batch_size` oder wenn `scheduled_delay` abläuft. Er hält über die
gesamte Lebensdauer des Prozessors genau einen Empfänger.

`force_flush(timeout)` und `shutdown(timeout)` reihen eine Anfrage ein und
warten darauf, dass der Exporter sie bestätigt. Der aufrufende Thread kann
diesen Prozessor während des Wartens weiter antreiben. Beide Operationen nutzen
eine gemeinsame Deadline über Einreihen und Bestätigung hinweg. Eine zu diesem
Zeitpunkt volle Warteschlange liefert `QueueFull`, eine unbeantwortete Anfrage
liefert `Timeout` und ein geschlossener Prozessor liefert `ShutDown`.

## Exporter {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` wählt die Senke:

| Handle | Verhalten |
|--------|-----------|
| `ExporterHandle.noop()` | Verwirft alles |
| `ExporterHandle.stdout()` | Eine menschenlesbare Zeile pro Span; ein Mutex serialisiert gleichzeitige Batches |
| `ExporterHandle.in_memory(exp)` | Klone teilen sich einen Ausgabepuffer. `lines_len()` zählt dessen Einträge und `take_text()` leert sie. |
| `ExporterHandle.custom(shared_dyn)` | Benutzerimplementierung von `SpanExporter` — siehe den Hinweis zu benutzerdefinierten Stufen |

Zeilenformat von `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Exporte nach `shutdown` schlagen mit `ExportErrorKind.ShutDown` fehl.
Übertragungsprotokoll-Exporter (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin,
Anbieterformate) liegen bewusst außerhalb des Kernbaums: Sie leben in eigenen
Cogs und implementieren das Drei-Methoden-Protokoll. Derzeit wird keiner davon
innerhalb von `core.tracing` ausgeliefert.

### Strukturierte Pipeline-Fehler {#structured-pipeline-errors}

Jede Stufe meldet über `TraceExportResult`:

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

Konstruktoren legen den Wiederholbarkeitsvertrag fest (`timeout` /
`transport` / `queue_full` sind wiederholbar; `serialization` / `shut_down` /
`internal` sind endgültig). `TraceExportResult.combine(other)` aggregiert
Ergebnisse mehrerer Stufen nach First-Failure-Wins — `force_flush` / `shutdown`
des Providers sowie der Composite-Prozessor verwenden diese Methode.

## W3C-Trace-Context-Propagierung {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` ist die kanonische Implementierung über das Header-Paar
`traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Serverseite — eingehende Header → Eltern-SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// Clientseite — ausgehende Header
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Header-Format:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Codec-Semantik:

* **Inject** schreibt bei einem ungültigen Kontext nichts; `tracestate` wird
  nur ausgegeben, wenn es nicht leer ist.
* **Extract** vergleicht Header-Namen ASCII-unabhängig von
  Groß-/Kleinschreibung, parst strikt (exakt 55 Bytes, Version buchstäblich
  `"00"`, Bindestriche an den festen Offsets, Hex-Ziffern unabhängig von
  Groß-/Kleinschreibung), lehnt gemäß W3C-Vorgabe Trace- oder Span-IDs aus
  lauter Nullen ab und liefert bei jeder Fehlformung `SpanContext.invalid()` —
  Aufrufer verzweigen ausschließlich über `is_valid()`. Extrahierte Kontexte
  werden mit `is_remote = true` markiert.
* **`tracestate`-Parsing** entfernt optionalen Whitespace um jeden Eintrag,
  überspringt fehlerhafte Einträge statt den gesamten Header abzulehnen,
  begrenzt akzeptierte Einträge hart auf 32 und ignoriert Header über 4096 Bytes
  vollständig, sodass ein feindseliger Upstream keinen unbegrenzten Zustand
  einschleusen kann.

Komfortfunktionen für einzelne Header, nützlich an Rändern, an denen keine
vollständige Header-Liste im Spiel ist:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" falls ctx ungültig ist
let ctx2 = extract_traceparent(&value);       // ungültiger Kontext bei Parse-Fehler
```

## Integration des Kontextsystems {#context-system-integration}

`core.context.standard` deklariert einen `Tracer`-**Kontext** — die
Dependency-Injection-Nahtstelle für Code, der Tracing nutzen möchte, ohne einen
konkreten Tracer zu benennen:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Der `Span`-Typ des Kontexts **ist** `core.tracing.span.Span` — es gibt keine
parallele Definition. Tests stellen einen Mock bereit; die Produktion
installiert einen Provider, der an `core.tracing.get_tracer(...)` delegiert.
Ein fertiger Produktions-Provider, der den Kontext mit dem globalen
`TracerProvider` verbindet, ist noch nicht gelandet, daher verdrahten
Anwendungen diese Delegation vorerst selbst. Siehe
[`stdlib/context`](/de/docs/stdlib/context) für das Kontextsystem selbst.

## Grenzwerte {#limits-reference}

| Konstante | Modul | Wert |
|----------|--------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 pro `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Batch-Warteschlange / Batch-Größe / Verzögerung / Export-Timeout | `processor` | 2048 / 512 / 5 s / 30 s (Standardwerte) |

Die gesamte Durchsetzung von Grenzwerten erfolgt als *stilles Verwerfen* —
Instrumentierung wirft niemals Ausnahmen, blockiert niemals und lässt die
getracte Anfrage niemals fehlschlagen. Die einzigen beobachtbaren Indikatoren
sind der `Bool`-Rückgabewert von `AttributeSet.set` und
`BatchProcessor.dropped_spans()`.

## Hinweise zur Performance {#performance-notes}

Entwurfsbudgets für den heißen Pfad:

| Operation | Kostenmodell |
|-----------|-----------|
| `generate_trace_id` / `generate_span_id` | zwei / ein CSPRNG-Wortbezug über das Plattform-Intrinsic |
| Mutator auf einem nicht aufzeichnenden / beendeten Span | eine `Bool`-Prüfung + ein relaxed atomares Laden, sofortige Rückkehr — kein Lock |
| Mutator auf einem aufzeichnenden Span | Mutex-Anforderung + Copy-on-Write-Zustandsaktualisierung (begrenzt durch die Pro-Span-Limits) |
| `tracer.start_span` | eine `SpanInner`- + eine `Shared<Mutex<…>>`-Allokation + Inline-Sampler-Match + ein Echtzeit-Auslesen |
| Batch `on_end` | einzelnes `try_send` auf einem begrenzten Kanal |
| Handle-Dispatch (Sampler / Prozessor / Exporter) | ein Varianten-Match — kein dynamisches Lookup |
| `W3CTraceContext.inject` | Hex-Kodierung fester Breite in zwei Header-Zeichenketten |
| `SpanContext.clone()` | kopiert IDs + Flags; tiefe Kopie der `trace_state`-Einträge (meist null) |

## Aktuelle Einschränkungen {#current-limitations}

1. **Benutzerdefinierte (`…Custom`) Pipeline-Stufen können noch nicht aufgerufen werden.**
   Protokollobjekt-Dispatch (`Shared<dyn Sampler>` und Verwandte) ist im
   VBC-Interpreter noch nicht betriebsbereit: Das Konstruieren und
   Konfigurieren einer benutzerdefinierten Stufe funktioniert, aber der erste
   Aufruf hinein löst eine Panic aus. Die Closed-World-Handle-Varianten decken
   jede Stufe im Quellbaum ab; die `…Custom`-Varianten werden ohne
   API-Änderung aktiv, sobald die Sprachlücke geschlossen ist. Bis dahin können
   Sampler / Prozessoren / Exporter von Drittanbietern nicht ausgeführt werden.
2. **`SpanProcessor.on_start` erhält den Kontext des Spans, nicht den
   aktiven `Span`** — benutzerdefinierte Prozessoren können (sobald sie
   dispatchfähig sind) Span-Starts beobachten, den Span aber nicht an Ort und
   Stelle anreichern.
3. **Im Quellbaum enthaltene Exporter sind `noop`, `stdout` und `in_memory`.**
   OTLP- und Anbieter-Exporter sind separate Cogs hinter dem
   `SpanExporter`-Protokoll und erben vorerst Einschränkung 1.
4. **Keine prozessinterne Propagierung des „aktuellen Spans“.** Eltern-Kind-Beziehungen
   sind explizit — übergeben Sie den Eltern-`SpanContext` an `start_span`;
   prozessübergreifende Propagierung über W3C-Header wird vollständig
   unterstützt.
5. **Der `Tracer`-DI-Kontext besitzt keinen fertigen Produktions-Provider** —
   Anwendungen überbrücken ihn selbst zu `get_tracer`.
6. **Das Laufzeitverhalten des Batch-Workers und ein Teil der AOT-Stufe werden
   noch konformitätsseitig abgesichert.** Die Suiten für Identifikatoren,
   Kontext, Spans und Sampler sind unter AOT grün; die übrigen Suiten folgen
   laufenden Compiler-Arbeiten.

## Siehe auch {#see-also}

- [`stdlib/metrics`](/de/docs/stdlib/metrics) — aggregierte Instrumentierung;
  komplementär zu Pro-Event-Traces.
- [`stdlib/context`](/de/docs/stdlib/context) — das Kontextsystem, das die
  `Tracer`-DI-Nahtstelle beherbergt.
- [`stdlib/net/weft`](/de/docs/stdlib/net/weft/overview) — die serverseitige
  Middleware-Schicht, für deren Instrumentierung dieses Modul entworfen wurde.