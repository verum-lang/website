---
sidebar_position: 44
title: "core.tracing — traçage distribué (compatible OpenTelemetry)"
description: "Identifiants, contextes de span, spans actifs, échantillonneurs, processeurs, exportateurs (noop, stdout, en mémoire, fichier) compatibles OpenTelemetry, propagation W3C Trace Context et fournisseur de contexte TracingTracer."
status: partial
status_detail: "Les suites de conformité sous l'interpréteur réussissent sur les 12 sous-modules de core-tests/tracing (stables pour id, attribute, context, resource, span, sampler, exporter, processor et pipeline ; partiels pour propagation, provider et tracer). Les étapes personnalisées par objets de protocole, les chemins d'exécution des travailleurs par lots et la parité AOT native complète restent partiels."
locale: "fr"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/fr/docs/stdlib/tracing"
---

# `core.tracing` — traçage distribué {#core-tracing-distributed-tracing}

**Couche :** Anneau 3 (`runtime`) · **Importation :** `mount core.tracing.*;` ou par sous-module `mount core.tracing.<submodule>.*;`

`core.tracing` fournit le substrat de traçage compatible OpenTelemetry de
Verum : identifiants sur 128/64 bits, propagation W3C Trace Context, poignées
`Span` actives, échantillonneurs en tête, processeurs synchrones et par lots,
exportateurs intégrés (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`,
`FileExporter`), et le fournisseur de production `TracingTracer` pour
`core.context.standard.Tracer`.

Le module sépare l’**API** (les types que manipule le code d’instrumentation :
`Span`, `SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`,
`SpanStatus`) du **SDK** (le pipeline configurable échantillonneur → processeur
→ exportateur configuré via `TracerProvider`). Les étapes du pipeline répartissent
statiquement via des énumérations fermées de poignées (`SamplerHandle`,
`ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle` et `TracerHandle`) ;
les quatre premières portent une variante d’échappatoire `*Custom` pour les
implémentations de protocoles utilisateur (voir [Limitations](#current-limitations)),
tandis que `TracerHandle` répartit entre `ThSdk(Shared<SdkTracer>)` et `ThNoop(NoopTracer)`.

## Choisir un composant de traçage {#choosing-a-tracing-component}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Créer des spans, attacher des attributs/événements/liens et enregistrer le statut dans le code instrumenté | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Contrôler les taux d’échantillonnage en tête ou l’héritage basé sur le parent | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Transmettre les spans terminés de manière synchrone, par lots ou vers plusieurs puits | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Émettre les spans vers stdout, une capture en mémoire pour les tests, des fichiers ou les ignorer | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Propager les en-têtes W3C `traceparent`/`tracestate` ou relier `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Collecter des compteurs agrégés, des jauges et des histogrammes de latence plutôt que des traces par requête | [`core.metrics`](./metrics) | Module de télémétrie voisin |

## Alignement sur les spécifications {#spec-alignment}

| Spécification | Portée |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, treillis de statuts, attributs, événements, liens |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Pipeline échantillonneur, processeur, exportateur et `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Codec d’en-têtes HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Attributs à l’échelle du processus (`service.name`, `service.version`, `schema_url`) |

## Organisation du module {#module-layout}

| Sous-module | Surface publique |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protocole `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — attributs de télémétrie à l’échelle du processus |
| `core.tracing.data` | Couche de données figée et implémentations fondamentales : `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Protocole `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Protocole `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Protocole `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (poignée active), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protocole `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — fournisseur de production reliant `core.context.standard.Tracer` au `TracerProvider` global |
| `core.tracing.propagation` | Protocole `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

L’espace de noms chapeau `core.tracing.*` réexporte cette surface principale, y
compris `FileExporter` et `TracingTracer`.

## Démarrage rapide {#quick-start}

Construisez un `TracerProvider` local, démarrez un `Span` échantillonné avec des attributs, faites l’aller-retour sur son en-tête W3C `traceparent`, marquez son statut et arrêtez proprement le pipeline :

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

Un `TracerProvider` possède un échantillonneur, un processeur optionnel (ventilé
via `CompositeProcessor` lorsque plusieurs processeurs sont enregistrés), un
générateur d’identifiants et une `Resource` partagée. Terminer un span via
`Span.end()` le fige en `SpanData` et le remet au processeur attaché ; laisser
tomber un span sans appeler `end()` l’abandonne délibérément.

## Configuration {#setup}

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

Installez un fournisseur une fois au démarrage et résolvez un traceur une fois
par composant :

- Installer un remplacement laisse utilisables le fournisseur précédent et tous
  les traceurs déjà distribués ; appelez d’abord `shutdown(timeout)` sur le
  fournisseur précédent s’il retient des spans en tampon.

### Choisir un exportateur {#choosing-an-exporter}

| Exportateur | Constructeur de poignée | Idéal pour |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Benchmarks de production ou télémétrie désactivée avec surcoût minimal |
| `StdoutExporter` | `ExporterHandle.stdout()` | Développement CLI local et collecteurs de journaux en conteneur |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Tests unitaires et d’intégration vérifiant les `SpanData` exacts exportés |
| `FileExporter` | `ExporterHandle.file(path)` | Capture de traces hors ligne vers des fichiers JSONL/journaux locaux |
- Avant qu’un fournisseur ne soit installé, `global_tracer_provider()` retourne un
  nouveau fournisseur sans effet. Un fournisseur sans processeur crée des
  poignées `NoopTracer` qui continuent de propager des contextes parents
  valides.
- `ProcessorHandle.batch(...)` et `ProcessorHandle.batch_with(...)` démarrent un
  travailleur en arrière-plan avec `spawn_detached` et exigent donc un
  environnement d’exécution asynchrone actif. `ProcessorHandle.simple(...)` est
  synchrone.

## Identifiants (`core.tracing.id`) {#identifiers-core-tracing-id}

| Type | Octets | Chiffres hex | Sentinelle invalide |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | tout à zéro |
| `SpanId` | 8 | 16 | tout à zéro |

Les deux types encapsulent des tableaux d’octets de taille fixe (`[UInt8; 16]`
et `[UInt8; 8]`), se construisent via `from_bytes` ou `invalid()`,
s’inspectent via `as_bytes()` et `is_invalid()`, se convertissent via `to_hex()`
(minuscules) et `from_hex(&[Byte]) -> Maybe<Self>` (hexadécimal insensible à la
casse, retourne `Maybe.None` en cas de mauvaise longueur ou d’octets non
hexadécimaux), et implémentent `PartialEq`, `Eq`, `Hash`, `Display`
(hexadécimal canonique en minuscules) et `Debug`.

### Génération d’identifiants {#id-generation}

`generate_trace_id()` et `generate_span_id()` puisent des mots de 64 bits dans
l’intrinsèque CSPRNG de la plateforme (`@intrinsic("random_u64")`) — la même
source d’entropie utilisée par les UUID RFC 9562 — garantissant une sortie non
nulle et une distribution uniforme sur les 63 bits de poids faible utilisés par
`TraceIdRatio`. Malgré cela, ne traitez pas les identifiants de trace ou de span
comme des jetons de sécurité.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` sélectionne soit `default_id_generator()`
(`DefaultIdGenerator`, déléguant au CSPRNG de la plateforme
`generate_trace_id()` / `generate_span_id()`), soit
`custom_id_generator(Shared<dyn IdGenerator>)` (soumis à la limitation des
étapes personnalisées ci-dessous).

## `SpanContext`, `TraceFlags` et `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` est la sentinelle tout-à-zéro « aucun parent » ;
  `is_valid()` vaut `true` ssi `trace_id` et `span_id` sont tous deux non nuls.
- Les accesseurs (`trace_id()`, `span_id()`, `flags()`, `trace_state()`,
  `is_remote()`, `is_sampled()`) retournent des copies possédées.
- `TraceFlags` encapsule l’octet de drapeaux W3C (`new`, `default`, `sampled`,
  `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` est une liste de fournisseurs W3C §3.3 de style immuable (`empty`,
  `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`,
  `entries()`, `clone()`). `with` insère en tête les clés ajoutées ou mises à
  jour selon les règles W3C et rejette les clés vides ou les entrées dépassant
  `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256) ou
  `TRACESTATE_MAX_MEMBERS` (32).

## Attributs et `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` couvre huit variantes de valeurs OpenTelemetry : `Text(Text)`,
`Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`,
`BoolArray(List<Bool>)`, `IntArray(List<Int>)` et `FloatArray(List<Float>)`,
avec `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) et un `Eq` fondé sur
la valeur.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`,
`get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`,
`clone()`) préserve l’ordre d’insertion et implémente `PartialEq` et `Eq` (sensible à l’ordre).
`set` remplace les clés existantes sur place et ignore silencieusement les
ajouts une fois le plafond `ATTRIBUTE_COUNT_LIMIT` (`128`) atteint, en
retournant `false` afin que l’instrumentation ne fasse jamais échouer une requête
tracée.

`Resource` attache des attributs partagés à l’échelle du processus à chaque
span :

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Constructeurs et méthodes : `Resource.empty()`,
`Resource.service(&name, &version)`, `Resource.from_attributes(set)`,
`.with_attribute(key, value)`, `.with_schema_url(url)`, `.merge(&other)` (`other`
l’emporte en cas de conflit de clé et pour `schema_url` non vide),
`.attributes()`, `.schema_url()`, `.attributes_count()`, `.clone()` et `Eq`.

## Spans (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` et `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind` : `KindInternal`, `KindClient`, `KindServer`, `KindProducer`,
  `KindConsumer`.
- `SpanStatusCode` : `Unset`, `Ok`, `Error`.
- `SpanStatus` : `SpanStatus.unset()`, `SpanStatus.ok()`,
  `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` applique le treillis de transition OpenTelemetry :

| Statut courant | `Ok` demandé | `Error` demandé |
| --- | --- | --- |
| `Unset` | appliqué | appliqué |
| `Ok` | ignoré | appliqué |
| `Error` | ignoré | ignoré (final) |

### Démarrer, modifier et terminer un span {#starting-mutating-and-ending-a-span}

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

Garanties clés du cycle de vie :

- Les spans écartés à l’échantillonnage (`SamplingDecision.Drop`) retournent un
  `Span` non enregistreur portant un `SpanContext` valide afin que les en-têtes
  `traceparent` sortants préservent la continuité de la trace.
- `Span.clone()` partage le même état d’enregistrement et de complétion, et
  `Span` implémente `Display` et `Debug`. `context()` et `is_recording()` sont sans verrou.
- Les plafonds sont appliqués silencieusement : `ATTRIBUTE_COUNT_LIMIT` (128),
  `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` et `end_at(instant)` sont idempotents : le premier appel scelle le span
  sous verrou et libère le verrou avant de remettre un `SpanData` immuable au
  processeur. Les mutations et appels à `end()` ultérieurs sont sans effet.
- `SpanData` expose des accesseurs possédés pour `name()`, `context()`,
  `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`,
  `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`,
  `links()`, `status()`, `resource()`, `instrumentation_scope()` et
  `instrumentation_version()`.

## Échantillonneurs (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` comporte trois variantes : `Drop` (non enregistré, non
exporté, le contexte continue à se propager), `RecordOnly` (enregistré
localement, jamais exporté) et `RecordAndSample` (enregistré et exporté,
active le drapeau d’échantillonnage).

| Fabrique (`SamplerHandle`) | Règle de décision |
| --- | --- |
| `always_on()` | `RecordAndSample` inconditionnellement |
| `always_off()` | `Drop` inconditionnellement |
| `trace_id_ratio(r: Float)` | Déterministe sur les 63 bits de poids faible de `TraceId` : échantillonné ssi `key < r * 2^63` (`r >= 1.0` échantillonne tout sans débordement) |
| `parent_based(root)` | Les spans racines consultent `root` ; les spans enfants suivent le drapeau d’échantillonnage du parent (l’échantillonneur par défaut de `TracerProvider` est `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Implémentation utilisateur de `Sampler` (voir [Limitations](#current-limitations)) |

## Processeurs (`core.tracing.processor`) {#processors-core-tracing-processor}

| Poignée (`ProcessorHandle`) | Mode | Notes |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Synchrone (`SimpleProcessor`) | Exporte chaque span échantillonné en lot d’un élément lors de `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Travailleur asynchrone (`BatchProcessor`) | Canal borné + tâche de travail détachée ; abandonne si la file est pleine et incrémente `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Diffusion (`CompositeProcessor`) | Clone `SpanData` vers chaque enfant (le dernier prend possession) ; `force_flush` / `shutdown` combinent selon le premier échec |
| `ProcessorHandle.noop()` | Sans effet | Abandonne tous les spans |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Personnalisé | Implémentation utilisateur de `SpanProcessor` (voir [Limitations](#current-limitations)) |

`BatchConfig.default()` fixe `max_queue_size = 2048`, `scheduled_delay = 5 s`,
`max_export_batch_size = 512` et `export_timeout = 30 s` (constructeurs :
`with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`,
`with_export_timeout`). `SimpleProcessor` comme `BatchProcessor` ignorent les
spans non échantillonnés (`RecordOnly`). `force_flush(timeout)` et
`shutdown(timeout)` agissent comme des barrières de vidange avec une échéance
partagée unique entre la mise en file et l’acquittement du travailleur,
retournant `QueueFull`, `Timeout` ou `ShutDown` en cas d’échec.

## Exportateurs (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` étend `Send + Sync` avec
`export(&self, spans: &List<SpanData>) -> TraceExportResult`,
`force_flush(&self, timeout: Duration) -> TraceExportResult` et
`shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Poignée (`ExporterHandle`) | Type concret | Comportement |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Abandonne tous les spans |
| `ExporterHandle.stdout()` | `StdoutExporter` | Une ligne lisible par l’humain sérialisée par mutex vers stdout par span |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Tampon en mémoire partagé pour les tests (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Ajoute des lignes de spans séparées par des sauts de ligne à `path` (lecture-ajout-écriture par lot ; adapté aux volumes de dev/test ; les erreurs d’E/S retournent `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Personnalisé | Implémentation utilisateur de `SpanExporter` (voir [Limitations](#current-limitations)) |

Format de ligne rendu produit par `StdoutExporter`, `InMemoryExporter` et
`FileExporter` :

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Erreurs de pipeline structurées {#structured-pipeline-errors}

`TraceExportResult` vaut `Success | Failure(ExportError)` avec `is_success()`,
`is_failure()`, `clone()` et `combine(other)` (premier échec gagnant).

`ExportErrorKind` classe les échecs d’exportation et implémente `Display`,
`Debug`, `PartialEq` et `Eq` :

| Variante | `Display` | `Debug` | Constructeur `retryable` par défaut |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` porte `kind: ExportErrorKind`, `message: Text` et
`retryable: Bool` (accessibles via `kind()`, `message()`, `is_retryable()`,
`clone()`, ainsi que `ExportError.new(kind, message, retryable)`). `ExportError`
implémente `Display`, `Debug`, `PartialEq` et `Eq` : `Display` et `Debug` se
formatent tous deux sous la forme
`export error [<kind>, <retryable|permanent>]: <message>`, et l’égalité compare
structurellement `(kind, message, retryable)`.

## Propagation W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` implémente `TextMapPropagator` (`inject`, `extract`,
`fields`) sur les listes d’en-têtes HTTP `List<(Text, Text)>`, complété par les
assistants mono-en-tête `inject_traceparent(&ctx) -> Text` et
`extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true si valide

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Format `traceparent` : `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`
  (strictement 55 octets, version `"00"`, hexadécimal insensible à la casse à
  l’extraction, identifiants de trace/span tout à zéro rejetés).
- L’analyse de `tracestate` supprime les espaces optionnels, ignore les entrées
  mal formées, plafonne à 32 membres et ignore les en-têtes dépassant 4096
  octets.

## Intégration au système de contextes (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` déclare `context Tracer`, et
`core.tracing.provider.TracingTracer` (réexporté en tant que
`core.tracing.TracingTracer`) est le fournisseur de production livré reliant
cette couture DI au `TracerProvider` global :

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

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Résout un `TracerHandle` nommé depuis le fournisseur global avec une pile de spans ouverts vide |
| `start_span` | `fn(&self, name: Text) -> Span` | Démarre un span automatiquement rattaché au span ouvert le plus interne (ou une nouvelle racine si la pile est vide) et l’empile sur la pile LIFO à mutabilité intérieure |
| `end_span` | `fn(&self, span: Span)` | Appelle `span.end()` et retire l’entrée de pile la plus interne correspondant à `span.context().span_id()` (les fins hors ordre laissent les spans internes ouverts) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Définit un attribut `Text` sur le span ouvert le plus interne |
| `add_event` | `fn(&self, name: Text)` | Ajoute un événement horodaté au span ouvert le plus interne |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Retourne l’identifiant de trace W3C à 32 chiffres hex du span ouvert le plus interne, ou `Maybe.None` |

## Limites et budgets de performance {#limits-and-performance-budgets}

| Constante / Limite | Module | Valeur |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 par `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 par `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 par `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` file / lot / délai / échéance | `processor` | 2048 / 512 / 5 s / 30 s |

Toute application de limite abandonne silencieusement sans lever d’exception ni
bloquer la requête tracée. Sur le chemin critique, les spans non enregistreurs
ou terminés court-circuitent avec un test `Bool` et un chargement atomique ; les
mutations enregistrées acquièrent le mutex par span et effectuent une copie sur
écriture bornée par les limites ci-dessus ; la répartition des poignées se
compile en un filtrage direct sur variante.

## Limitations {#current-limitations}

1. **Les étapes de pipeline personnalisées (`*Custom`) ne peuvent pas encore être invoquées.** La répartition par objets de protocole (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) n’est pas encore opérationnelle dans l’interpréteur VBC : construire et configurer une étape personnalisée réussit, mais l’invoquer panique. Utilisez les poignées intégrées à monde fermé jusqu’à l’arrivée de la répartition par objets de protocole.
2. **`SpanProcessor.on_start` reçoit `&SpanContext`, pas le `Span` actif.** Les processeurs peuvent observer les démarrages de spans mais ne peuvent pas modifier les attributs du span sur place durant `on_start`.
3. **Les exportateurs intégrés sont `noop`, `stdout`, `in_memory` et `file`.** Les exportateurs de protocoles filaires (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) résident hors de l’arborescence derrière `SpanExporter` et héritent de la limitation 1. `FileExporter` utilise une lecture-ajout-écriture par lot et est conçu pour les volumes de dev/test plutôt que pour les flux de production à haut débit.
4. **Parenté explicite sur `TracerHandle.start_span`.** Les appels directs à `TracerHandle.start_span` exigent un parent `&SpanContext` explicite ; pour une parenté LIFO automatique du span courant au sein d’une tâche, utilisez `TracingTracer` via le contexte DI `Tracer`.
5. **Parité AOT native partielle et couverture des travailleurs par lots.** Les suites d’identifiants, contexte, span et échantillonneur réussissent en AOT ; la parité native complète et la couverture asynchrone des travailleurs par lots restent partielles.

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Pipeline de livraison de bout en bout | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Voir aussi {#see-also}

- [`core.metrics`](./metrics.md) — instrumentation agrégée complémentaire au traçage par événement.
- [`core.context`](./context.md) — système d’injection de dépendances hébergeant la couture de contexte `Tracer`.
- [`core.net`](./net.md) — pile réseau où les en-têtes W3C Trace Context se propagent entre services.
