---
sidebar_position: 44
title: "core.tracing — pelacakan terdistribusi (kompatibel OpenTelemetry)"
description: "Pengenal kompatibel OpenTelemetry, konteks span, span aktif, sampler, pemroses, pengekspor (noop, stdout, dalam-memori, berkas), propagasi W3C Trace Context, dan penyedia konteks TracingTracer."
status: partial
status_detail: "Rangkaian kesesuaian interpreter lulus di seluruh 12 submodul dalam core-tests/tracing (stable pada id, attribute, context, resource, span, sampler, exporter, processor, dan pipeline; partial pada propagation, provider, dan tracer). Tahap objek-protokol kustom, jalur runtime pekerja-batch, dan paritas AOT natif penuh masih bersifat parsial."
locale: "id"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/id/docs/stdlib/tracing"
---

# `core.tracing` — pelacakan terdistribusi {#core-tracing-distributed-tracing}

**Lapisan:** Cincin 3 (`runtime`) · **Mount:** `mount core.tracing.*;` atau per-submodul `mount core.tracing.<submodule>.*;`

`core.tracing` menyediakan substrat pelacakan kompatibel OpenTelemetry milik Verum: pengenal 128-bit/64-bit, propagasi W3C Trace Context, handle `Span` aktif, sampler berbasis-head, pemroses sinkron dan terkelompok (batched), pengekspor bawaan (`NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`), serta penyedia produksi `TracingTracer` untuk `core.context.standard.Tracer`.

Modul ini memisahkan **API** (tipe yang disentuh instrumentasi: `Span`, `SpanContext`, `AttributeSet`, `AttributeValue`, `SpanKind`, `SpanStatus`) dari **SDK** (jalur pipa `sampler → processor → exporter` yang dapat dikonfigurasi melalui `TracerProvider`). Tahap jalur pipa melakukan dispatch secara statis melalui enum handle tertutup (`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`, `IdGeneratorHandle`, dan `TracerHandle`); keempat yang pertama membawa varian pelolosan `*Custom` untuk implementasi protokol pengguna (lihat [Keterbatasan](#current-limitations)), sementara `TracerHandle` melakukan dispatch antara `ThSdk(Shared<SdkTracer>)` dan `ThNoop(NoopTracer)`.

## Memilih komponen pelacakan {#choosing-a-tracing-component}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Membuat span, melampirkan atribut/kejadian/tautan, dan merekam status pada kode terinstrumentasi | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| Mengendalikan laju sampling berbasis-head atau pewarisan berbasis-induk | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| Meneruskan span yang selesai secara sinkron, dalam batch, atau ke beberapa tujuan | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| Memancarkan span ke stdout, penangkap pengujian dalam-memori, berkas, atau membuangnya | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| Mempropagasi header W3C `traceparent`/`tracestate` atau menjembatani `core.context.standard.Tracer` | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| Mengumpulkan penghitung teragregasi, gauge, dan histogram latensi alih-alih pelacakan per-permintaan | [`core.metrics`](./metrics) | Modul telemetri saudara |

## Keselarasan spesifikasi {#spec-alignment}

| Spesifikasi | Cakupan |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, kisi status, atribut, kejadian (events), tautan (links) |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Jalur pipa sampler, pemroses, pengekspor, dan `TracerProvider` |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Kodek header HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atribut cakupan-proses (`service.name`, `service.version`, `schema_url`) |

## Tata letak modul {#module-layout}

| Submodul | Permukaan publik |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protokol `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — atribut telemetri cakupan-proses |
| `core.tracing.data` | Lapisan data beku & implementasi inti: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | Protokol `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | Protokol `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | Protokol `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (handle aktif), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | Protokol `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — penyedia produksi yang menjembatani `core.context.standard.Tracer` ke `TracerProvider` global |
| `core.tracing.propagation` | Protokol `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Namespace payung `core.tracing.*` mengekspor ulang permukaan utama ini, termasuk `FileExporter` dan `TracingTracer`.

## Mulai cepat {#quick-start}

Bangun `TracerProvider` lokal, mulai `Span` yang disampel beserta atribut, lakukan round-trip header `traceparent` W3C-nya, tandai statusnya, lalu matikan jalur pipa secara bersih:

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

## Jalur pipa {#pipeline}

```mermaid
flowchart LR
    I[Instrumentasi] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

Sebuah `TracerProvider` memiliki satu sampler, satu pemroses opsional (disebarkan melalui `CompositeProcessor` bila beberapa pemroses didaftarkan), satu generator ID, dan satu `Resource` bersama. Mengakhiri span melalui `Span.end()` membekukannya menjadi `SpanData` dan mengirimkannya ke pemroses terpasang; menjatuhkan (drop) span tanpa memanggil `end()` membuangnya secara sengaja.

## Penyiapan {#setup}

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

Pasang penyedia satu kali saat permulaan dan selesaikan tracer satu kali per komponen:

- Memasang pengganti membiarkan penyedia sebelumnya dan tracer yang sudah dibagikan tetap dapat digunakan; panggil `shutdown(timeout)` pada penyedia sebelumnya terlebih dahulu jika masih menahan span ter-buffer.

### Memilih pengekspor {#choosing-an-exporter}

| Pengekspor | Konstruktor handle | Paling cocok untuk |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | Tolok ukur produksi atau telemetri nonaktif dengan overhead minimal |
| `StdoutExporter` | `ExporterHandle.stdout()` | Pengembangan CLI lokal dan pengumpul log kontainer |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | Pengujian unit dan integrasi yang memverifikasi `SpanData` terekspor secara persis |
| `FileExporter` | `ExporterHandle.file(path)` | Perekaman trace luring ke berkas JSONL/log lokal |

- Sebelum penyedia apa pun dipasang, `global_tracer_provider()` mengembalikan penyedia no-op baru. Penyedia dengan nol pemroses membuat handle `NoopTracer` yang tetap mempropagasi konteks induk yang valid.
- `ProcessorHandle.batch(...)` dan `ProcessorHandle.batch_with(...)` memicu pekerja latar belakang dengan `spawn_detached` dan oleh karena itu memerlukan runtime asinkron yang aktif. `ProcessorHandle.simple(...)` bersifat sinkron.

## Pengenal (`core.tracing.id`) {#identifiers-core-tracing-id}

| Tipe | Bita | Digit hex | Sentinel tidak valid |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | nol-semua |
| `SpanId` | 8 | 16 | nol-semua |

Kedua tipe membungkus array bita berukuran tetap (`[UInt8; 16]` dan `[UInt8; 8]`), dikonstruksi melalui `from_bytes` atau `invalid()`, diperiksa melalui `as_bytes()` dan `is_invalid()`, dikonversi melalui `to_hex()` (huruf kecil) dan `from_hex(&[Byte]) -> Maybe<Self>` (hex tak peka huruf besar/kecil, mengembalikan `Maybe.None` pada panjang salah atau bita non-hex), serta mengimplementasikan `PartialEq`, `Eq`, `Hash`, `Display` (hex huruf kecil kanonik), dan `Debug`.

### Pembuatan ID {#id-generation}

`generate_trace_id()` dan `generate_span_id()` mengambil kata 64-bit dari intrinsik CSPRNG platform (`@intrinsic("random_u64")`) — sumber entropi yang sama yang digunakan oleh UUID RFC 9562 — menjamin keluaran bukan nol dan distribusi seragam di seluruh 63 bit rendah yang dipakai oleh `TraceIdRatio`. Meskipun demikian, jangan perlakukan ID trace atau span sebagai token keamanan.

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` memilih `default_id_generator()` (`DefaultIdGenerator`, yang mendelegasikan ke CSPRNG platform `generate_trace_id()` / `generate_span_id()`) atau `custom_id_generator(Shared<dyn IdGenerator>)` (tunduk pada keterbatasan tahap kustom di bawah).

## `SpanContext`, `TraceFlags`, dan `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` adalah sentinel nol-semua "tanpa induk"; `is_valid()` bernilai `true` jhj baik `trace_id` maupun `span_id` bukan nol.
- Pengakses (`trace_id()`, `span_id()`, `flags()`, `trace_state()`, `is_remote()`, `is_sampled()`) mengembalikan salinan yang dimiliki.
- `TraceFlags` membungkus bita bendera W3C (`new`, `default`, `sampled`, `is_sampled`, `with_sampled(Bool)`, `to_byte()`).
- `TraceState` adalah daftar vendor W3C §3.3 bergaya tak-berubah (`empty`, `len`, `is_empty`, `get(&key) -> Maybe<Text>`, `with(key, value) -> TraceState`, `entries()`, `clone()`). `with` menambahkan kunci baru/terbarui di depan sesuai aturan W3C dan menolak kunci kosong atau entri yang melampaui `TRACESTATE_MAX_KEY_LEN` (256), `TRACESTATE_MAX_VALUE_LEN` (256), atau `TRACESTATE_MAX_MEMBERS` (32).

## Atribut dan `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` mencakup delapan varian nilai OpenTelemetry: `Text(Text)`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `TextArray(List<Text>)`, `BoolArray(List<Bool>)`, `IntArray(List<Int>)`, dan `FloatArray(List<Float>)`, dengan `.kind() -> AttributeKind` (`KText` .. `KFloatArray`) dan `Eq` berbasis nilai.

`AttributeSet` (`new`, `with_capacity`, `len`, `is_empty`, `get(&key) -> Maybe<AttributeValue>`, `set(key, value) -> Bool`, `entries()`, `clone()`) mempertahankan urutan penyisipan serta mengimplementasikan `PartialEq` dan `Eq` (peka terhadap urutan). `set` mengganti kunci yang sudah ada di tempat dan diam-diam membatalkan penyisipan setelah batas `ATTRIBUTE_COUNT_LIMIT` (`128`) entri tercapai, mengembalikan `false` agar instrumentasi tidak pernah menggagalkan permintaan yang dilacak.

`Resource` melampirkan atribut bersama cakupan-proses pada setiap span:

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

Konstruktor dan metode: `Resource.empty()`, `Resource.service(&name, &version)`, `Resource.from_attributes(set)`, `.with_attribute(key, value)`, `.with_schema_url(url)`, `.merge(&other)` (`other` menang saat terjadi konflik kunci dan `schema_url` tak-kosong), `.attributes()`, `.schema_url()`, `.attributes_count()`, `.clone()`, dan `Eq`.

## Span (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` dan `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`: `KindInternal`, `KindClient`, `KindServer`, `KindProducer`, `KindConsumer`.
- `SpanStatusCode`: `Unset`, `Ok`, `Error`.
- `SpanStatus`: `SpanStatus.unset()`, `SpanStatus.ok()`, `SpanStatus.error(description)`, `.code()`, `.description()`.

`Span.set_status` menegakkan kisi transisi OpenTelemetry:

| Status saat ini | `Ok` diminta | `Error` diminta |
| --- | --- | --- |
| `Unset` | diterapkan | diterapkan |
| `Ok` | diabaikan | diterapkan |
| `Error` | diabaikan | diabaikan (final) |

### Memulai, memutasi, dan mengakhiri span {#starting-mutating-and-ending-a-span}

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

Jaminan siklus hidup utama:

- Span yang tersisih oleh sampling (`SamplingDecision.Drop`) mengembalikan `Span` non-perekam yang membawa `SpanContext` valid sehingga header `traceparent` keluar tetap menjaga kesinambungan trace.
- `Span.clone()` berbagi status perekaman dan penyelesaian yang sama, dan `Span` mengimplementasikan `Display` serta `Debug`. `context()` dan `is_recording()` bersifat bebas-kunci (lock-free).
- Batas ditegakkan secara diam-diam: `ATTRIBUTE_COUNT_LIMIT` (128), `SPAN_EVENT_LIMIT` (128), `SPAN_LINK_LIMIT` (128).
- `end()` dan `end_at(instant)` bersifat idempoten: pemanggilan pertama menyegel span di bawah kunci dan melepaskan kunci sebelum mengirimkan `SpanData` tak-berubah ke pemroses. Mutasi dan pemanggilan `end()` berikutnya menjadi no-op.
- `SpanData` mengekspos pengakses dimiliki untuk `name()`, `context()`, `parent_span_id()`, `kind()`, `start_time()`, `start_system_time()`, `end_time()`, `duration()`, `end_system_time()`, `attributes()`, `events()`, `links()`, `status()`, `resource()`, `instrumentation_scope()`, dan `instrumentation_version()`.

## Sampler (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` memiliki tiga varian: `Drop` (tidak direkam, tidak diekspor, konteks tetap berpropagasi), `RecordOnly` (direkam secara lokal, tidak pernah diekspor), dan `RecordAndSample` (direkam dan diekspor, menyetel bendera sampled).

| Pabrik (`SamplerHandle`) | Aturan keputusan |
| --- | --- |
| `always_on()` | `RecordAndSample` tanpa syarat |
| `always_off()` | `Drop` tanpa syarat |
| `trace_id_ratio(r: Float)` | Deterministik pada 63 bit rendah `TraceId`: disampel jhj `key < r * 2^63` (`r >= 1.0` menyampel semua tanpa luapan) |
| `parent_based(root)` | Span akar berkonsultasi pada `root`; span anak mengikuti bendera sampled milik induk (sampler bawaan `TracerProvider` adalah `parent_based(always_on())`) |
| `custom_sampler(Shared<dyn Sampler>)` | Implementasi `Sampler` pengguna (lihat [Keterbatasan](#current-limitations)) |

## Pemroses (`core.tracing.processor`) {#processors-core-tracing-processor}

| Handle (`ProcessorHandle`) | Mode | Catatan |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | Sinkron (`SimpleProcessor`) | Mengekspor setiap span tersampel sebagai batch 1-elemen saat `on_end` |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Pekerja asinkron (`BatchProcessor`) | Saluran terbatas + tugas pekerja terlepas; menjatuhkan saat antrean penuh dan menaikkan `dropped_spans()` |
| `ProcessorHandle.composite(children)` | Fan-out (`CompositeProcessor`) | Mengkloning `SpanData` ke setiap anak (yang terakhir mengambil kepemilikan); `force_flush` / `shutdown` menggabungkan kegagalan-pertama-menang |
| `ProcessorHandle.noop()` | No-op | Membuang semua span |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | Kustom | Implementasi `SpanProcessor` pengguna (lihat [Keterbatasan](#current-limitations)) |

`BatchConfig.default()` menyetel `max_queue_size = 2048`, `scheduled_delay = 5 s`, `max_export_batch_size = 512`, dan `export_timeout = 30 s` (pembangun: `with_queue_size`, `with_scheduled_delay`, `with_max_export_batch_size`, `with_export_timeout`). Baik `SimpleProcessor` maupun `BatchProcessor` melewati span tak tersampel (`RecordOnly`). `force_flush(timeout)` dan `shutdown(timeout)` bertindak sebagai penghalang pengurasan dengan satu tenggat bersama di seluruh pengantrean dan pengakuan pekerja, mengembalikan `QueueFull`, `Timeout`, atau `ShutDown` saat gagal.

## Pengekspor (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` memperluas `Send + Sync` dengan `export(&self, spans: &List<SpanData>) -> TraceExportResult`, `force_flush(&self, timeout: Duration) -> TraceExportResult`, dan `shutdown(&self, timeout: Duration) -> TraceExportResult`.

| Handle (`ExporterHandle`) | Tipe konkret | Perilaku |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | Membuang semua span |
| `ExporterHandle.stdout()` | `StdoutExporter` | Baris ramah-manusia yang diserialisasi mutex per span ke stdout |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | Penyangga dalam-memori bersama untuk pengujian (`lines_len()`, `take_text()`, `clone()`) |
| `ExporterHandle.file(path: Text)` | `FileExporter` | Menambahkan baris span berbatas baris baru ke `path` (baca-tambah-tulis per batch; cocok untuk volume pengembang/uji; galat I/O mengembalikan `ExportErrorKind.Transport`) |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | Kustom | Implementasi `SpanExporter` pengguna (lihat [Keterbatasan](#current-limitations)) |

Format baris terender yang dihasilkan oleh `StdoutExporter`, `InMemoryExporter`, dan `FileExporter`:

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### Galat jalur pipa terstruktur {#structured-pipeline-errors}

`TraceExportResult` adalah `Success | Failure(ExportError)` dengan `is_success()`, `is_failure()`, `clone()`, dan `combine(other)` kegagalan-pertama.

`ExportErrorKind` mengklasifikasikan kegagalan ekspor dan mengimplementasikan `Display`, `Debug`, `PartialEq`, serta `Eq`:

| Varian | `Display` | `Debug` | Konstruktor `retryable` bawaan |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` membawa `kind: ExportErrorKind`, `message: Text`, dan `retryable: Bool` (dapat diakses melalui `kind()`, `message()`, `is_retryable()`, `clone()`, ditambah `ExportError.new(kind, message, retryable)`). `ExportError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`: baik `Display` maupun `Debug` memformat sebagai `export error [<kind>, <retryable|permanent>]: <message>`, dan kesetaraan membandingkan `(kind, message, retryable)` secara struktural.

## Propagasi W3C Trace Context (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` mengimplementasikan `TextMapPropagator` (`inject`, `extract`, `fields`) atas daftar header HTTP `List<(Text, Text)>`, dilengkapi pembantu header-tunggal `inject_traceparent(&ctx) -> Text` dan `extract_traceparent(&raw) -> SpanContext`.

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // is_remote == true bila valid

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- Format `traceparent`: `00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>` (tepat 55 bita, versi `"00"`, hex tak peka huruf besar/kecil saat ekstraksi, ID trace/span nol-semua ditolak).
- Penguraian `tracestate` memangkas spasi putih opsional, melewati entri cacat, membatasi hingga 32 anggota, dan mengabaikan header yang melampaui 4096 bita.

## Integrasi sistem konteks (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` mendeklarasikan `context Tracer`, dan `core.tracing.provider.TracingTracer` (diekspor ulang sebagai `core.tracing.TracingTracer`) adalah penyedia produksi yang dikirimkan untuk menjembatani sambungan DI tersebut ke `TracerProvider` global:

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

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | Menyelesaikan `TracerHandle` bernama dari penyedia global dengan tumpukan span terbuka yang kosong |
| `start_span` | `fn(&self, name: Text) -> Span` | Memulai span yang otomatis berinduk pada span terbuka terdalam (atau akar baru saat tumpukan kosong) dan mendorongnya ke tumpukan LIFO bermutabilitas interior |
| `end_span` | `fn(&self, span: Span)` | Memanggil `span.end()` dan menghapus entri tumpukan terdalam yang cocok dengan `span.context().span_id()` (pengakhiran di luar urutan membiarkan span dalam tetap terbuka) |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | Menyetel atribut `Text` pada span terbuka terdalam |
| `add_event` | `fn(&self, name: Text)` | Menambahkan kejadian ber-cap-waktu pada span terbuka terdalam |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | Mengembalikan ID trace W3C 32-hex dari span terbuka terdalam, atau `Maybe.None` |

## Batas dan anggaran kinerja {#limits-and-performance-budgets}

| Konstanta / Batas | Modul | Nilai |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 per `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 per `Span` |
| `SPAN_LINK_LIMIT` | `span` | 128 per `Span` |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Antrean / batch / tunda / batas waktu `BatchConfig.default()` | `processor` | 2048 / 512 / 5 s / 30 s |

Semua penegakan batas menjatuhkan secara diam-diam tanpa melempar galat atau memblokir permintaan yang dilacak. Pada jalur panas, span non-perekam atau yang sudah berakhir melakukan hubung-singkat dengan satu pemeriksaan `Bool` dan satu pemuatan atomik; mutasi perekaman memperoleh mutex per-span dan melakukan copy-on-write yang dibatasi oleh batas-batas di atas; penyaluran handle dikompilasi menjadi pencocokan varian langsung.

## Keterbatasan {#current-limitations}

1. **Tahap jalur pipa kustom (`*Custom`) belum dapat dipanggil.** Penyaluran objek protokol (`Shared<dyn Sampler>`, `Shared<dyn SpanProcessor>`, `Shared<dyn SpanExporter>`, `Shared<dyn IdGenerator>`) belum beroperasi di interpreter VBC: mengonstruksi dan mengonfigurasi tahap kustom berhasil, tetapi memanggilnya akan panik. Gunakan handle bawaan dunia-tertutup hingga penyaluran objek protokol tersedia.
2. **`SpanProcessor.on_start` menerima `&SpanContext`, bukan `Span` aktif.** Pemroses dapat mengamati dimulainya span tetapi tidak dapat memutasi atribut span di tempat selama `on_start`.
3. **Pengekspor bawaan adalah `noop`, `stdout`, `in_memory`, dan `file`.** Pengekspor protokol kawat (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin) berada di luar pohon di balik `SpanExporter` dan mewarisi keterbatasan 1. `FileExporter` menggunakan baca-tambah-tulis per batch dan ditujukan untuk volume pengembang/uji alih-alih aliran produksi berthroughput tinggi.
4. **Penentuan induk eksplisit pada `TracerHandle.start_span`.** Pemanggilan langsung `TracerHandle.start_span` mensyaratkan induk `&SpanContext` eksplisit; untuk penentuan induk span saat ini LIFO otomatis di dalam suatu tugas, gunakan `TracingTracer` melalui konteks DI `Tracer`.
5. **Paritas AOT natif dan cakupan pekerja-batch parsial.** Rangkaian pengenal, konteks, span, dan sampler lulus di bawah AOT; paritas natif penuh dan cakupan pekerja-batch asinkron masih bersifat parsial.

## Status {#status}

| Submodul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| Jalur pipa pengiriman ujung-ke-ujung | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## Lihat juga {#see-also}

- [`core.metrics`](./metrics.md) — instrumentasi agregat yang melengkapi pelacakan per-kejadian.
- [`core.context`](./context.md) — sistem injeksi ketergantungan yang menampung sambungan konteks `Tracer`.
- [`core.net`](./net.md) — tumpukan jaringan tempat header W3C Trace Context berpropagasi antarlayanan.
