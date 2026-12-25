---
title: "core.tracing — pelacakan terdistribusi (kompatibel OpenTelemetry)"
description: "Pengenal, konteks span, span, sampler, pemroses, pengekspor, dan propagasi W3C Trace Context — substrat tempat kerangka kerja dan driver Verum melakukan instrumentasi."
status: partial
locale: "id"
canonicalId: "stdlib/tracing"
canonicalSha256: "8216ada8e674812d"
slug: "/id/docs/stdlib/tracing"
---

# `core.tracing` — pelacakan terdistribusi {#core-tracing-distributed-tracing}

Primitif pelacakan yang kompatibel dengan OpenTelemetry. `core.tracing`
menyediakan pengenal, konteks span, span, sampler, pemroses, pengekspor,
dan format kawat W3C Trace Context. Modul ini dirancang sebagai substrat
pelacakan tunggal bagi platform: middleware server (Weft), driver basis
data, dan lapisan RPC diharapkan melakukan instrumentasi terhadap antarmuka
ini agar span dari setiap lapisan terangkai menjadi satu trace.

Modul ini mengikuti pemisahan OpenTelemetry antara **API** (tipe yang
disentuh kode instrumentasi: `Span`, `SpanContext`, atribut) dan **SDK**
(jalur pipa yang dapat dikonfigurasi: sampler → pemroses → pengekspor,
yang dihubungkan melalui `TracerProvider`).

Tahap jalur pipa dipilih melalui **enum pegangan (handle)** —
`SamplerHandle`, `ProcessorHandle`, `ExporterHandle`,
`IdGeneratorHandle`, `TracerHandle` — tipe varian tertutup yang
mencakup setiap implementasi bawaan, masing-masing memiliki varian
`…Custom` yang membawa implementasi pengguna atas protokol publik terkait
(`Sampler`, `SpanProcessor`, `SpanExporter`, `IdGenerator`). Pegangan
melakukan pengiriman (dispatch) secara statis; varian `…Custom` menjadi
titik sambung kompatibilitas ke depan untuk pengiriman objek-protokol
(lihat [Keterbatasan](#current-limitations)).

## Kesesuaian spesifikasi {#spec-alignment}

| Spesifikasi | Cakupan |
|-------------|---------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | API `Span`, `SpanKind`, status, atribut, peristiwa (event), tautan (link) |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | Jalur pipa sampler / pemroses / pengekspor |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | Pengkodean header HTTP `traceparent` / `tracestate` |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | Atribut lingkup proses (`service.name`, `service.version`) |

## Tata letak modul {#module-layout}

| Submodul | Antarmuka publik |
|----------|------------------|
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, protokol `IdGenerator`, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — atribut lingkup proses |
| `core.tracing.data` | Lapisan data beku: `SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind` |
| `core.tracing.sampler` | protokol `Sampler`, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, fungsi pabrik |
| `core.tracing.exporter` | protokol `SpanExporter`, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter` |
| `core.tracing.processor` | protokol `SpanProcessor`, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span` (pegangan aktif), `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | protokol `Tracer`, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.propagation` | protokol `TextMapPropagator`, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

Namespace datar `core.tracing.*` mengekspor ulang seluruh antarmuka ini;
jalur submodul di atas merupakan bentuk kanonis yang digunakan pada halaman ini.

## Jalur pipa {#pipeline}

```mermaid
flowchart LR
    I["Instrumentasi"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|ekspor batch| E[ExporterHandle]
    E --> Back[(Backend)]
```

SDK memisahkan *keputusan* (sampler), *siklus hidup* (pemroses), dan
*pengiriman* (pengekspor) sehingga masing-masing dapat ditukar secara
independen. Satu `TracerProvider` memiliki satu sampler, daftar pemroses
(disebar melalui komposit jika jumlahnya lebih dari satu), satu generator
id, dan satu `Resource`; setiap tracer yang dibagikannya menggunakan
komponen yang sama. `Span.end()` membekukan span menjadi `SpanData` dan
mengirimkannya ke pemroses yang terpasang — mengakhiri span adalah hal
yang membuatnya dapat diekspor; menjatuhkan span tanpa `end()` akan
menghilangkannya, sesuai desain.

## Penyiapan {#setup}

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

Pasang provider satu kali saat startup dan dapatkan tracer untuk setiap
komponen. Saat keluar secara teratur, teruskan batas waktu ke
`global_tracer_provider().shutdown(timeout)`. Registri global memegang
pegangan bersama ke provider yang terpasang. Pemanggilan berulang ke
`global_tracer_provider()` mengembalikan pegangan ke provider yang sama.
Setiap pemanggilan `get_tracer(name, version)` membuat tracer untuk cakupan
dan versi tersebut, menggunakan provider yang dipilih di bawah mutex.

* Memasang provider pengganti membuat provider sebelumnya beserta
  tracer-nya tetap dapat digunakan oleh pemanggil yang masih memegangnya.
  Untuk menguras span yang masih di buffer, panggil `shutdown` pada
  provider sebelumnya.
* Sebelum pemasangan, `global_tracer_provider()` mengembalikan provider
  no-op baru. Provider dengan daftar pemroses kosong membuat tracer no-op
  yang meneruskan konteks induk. Pemroses yang dikonfigurasi memilih
  tracer SDK.
* `ProcessorHandle.batch(...)` meluncurkan worker-nya dengan
  `spawn_detached`, sehingga ekspor batch memerlukan runtime asinkron.
  `ProcessorHandle.simple(...)` sepenuhnya sinkron.

## Pengenal {#identifiers}

| Tipe | Byte | Digit heksa | Sentinel tidak valid |
|------|------|-------------|----------------------|
| `TraceId` | 16 | 32 | seluruhnya nol |
| `SpanId`  |  8 | 16 | seluruhnya nol |

Kedua pengenal berupa larik byte berukuran tetap biasa
(`bytes: [UInt8; 16]` / `[UInt8; 8]`), dibangun dengan `from_bytes`,
diperiksa dengan `as_bytes()`, dicek dengan `is_invalid()`, dan
dibandingkan dengan implementasi protokol `Eq` / `Hash` / `Display`
(`Display` merender format heksa huruf kecil kanonis).

Kodek heksa:

* `to_hex()` menghasilkan bentuk huruf kecil kanonis (32 / 16 karakter)
  yang digunakan oleh header `traceparent`.
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` menerima digit huruf
  besar maupun huruf kecil dan mengembalikan `Maybe.None` jika panjangnya
  salah atau ada byte non-heksa.

Pembuatan — `generate_trace_id()` / `generate_span_id()`:

* Pengenal mengambil word 64-bit dari intrinsik CSPRNG platform —
  sumber yang sama dengan yang digunakan UUID RFC 9562 — sehingga
  benar-benar acak, memenuhi ekspektasi keacakan W3C Trace Context Level 2,
  dan tersebar seragam pada bit rendah yang menjadi acuan `TraceIdRatio`.
* Meskipun demikian, jangan pernah memperlakukan trace id atau span id
  sebagai token keamanan. Deployment yang memerlukan skema berbeda
  (format X-Ray, aliran uji berbenih/seeded) dapat memasang generator
  kustom:

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` memilih sumbernya:
`default_id_generator()` (aliran SplitMix64) atau
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
(lihat catatan tahap kustom di bagian
[Keterbatasan](#current-limitations)).

## `SpanContext`, `TraceFlags`, `TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` adalah identitas span yang aman untuk propagasi:

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — sentinel "tanpa induk" (id seluruhnya nol).
* `is_valid()` — bernilai benar jika dan hanya jika kedua id tidak nol.
* `is_remote()` — bernilai benar saat konteks diekstrak dari header masuk,
  bukan dibuat di dalam proses.
* `is_sampled()` — singkatan dari `flags.is_sampled()`.
* `clone()` menyalin id dan flag serta menyalin mendalam entri
  `trace_state` (murah pada kasus kosong yang umum).

`TraceFlags` membungkus satu byte flag W3C: bit 0 adalah *sampled*,
bit 1–7 dicadangkan. `with_sampled(Bool)` mengembalikan salinan yang
diperbarui; `to_byte()` memasok pengkode header.

`TraceState` adalah daftar vendor W3C §3.3 — anggota `key=value` berurutan
dengan batas spesifikasi yang ditegakkan saat mutasi:

| Batas | Nilai |
|-------|-------|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` bergaya imutabel: `with(key, value)` mengembalikan state baru
dengan anggota tersebut **disisipkan di depan** (pemutasi terbaru berada
di posisi pertama, sesuai W3C), menggantikan anggota sebelumnya yang
memiliki kunci sama. Kunci/nilai yang melebihi ukuran atau daftar yang penuh
membiarkan state tidak berubah. `get(&key)` mengembalikan kecocokan pertama.

## Atribut {#attributes}

`AttributeValue` mencakup bentuk nilai OpenTelemetry — empat skalar
ditambah empat larik homogen:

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

`kind()` mengembalikan tag `AttributeKind` yang cocok (`KText`, `KBool`,
…) bagi pengekspor yang melakukan pengiriman berdasarkan bentuk tanpa
mendestrukturisasi. `AttributeValue` dan `AttributeSet` mengimplementasikan
`Eq` (peka urutan untuk himpunan — urutan penyisipan merupakan bagian dari
kontraknya).

`AttributeSet` adalah koleksi kunci/nilai yang terurut berdasarkan penyisipan:

* `set(key, value) -> Bool` mengganti di tempat jika kunci sudah ada,
  atau menambah di akhir jika belum. Fungsi ini mengembalikan `false` — dan
  **mengabaikan secara diam-diam** penyisipan tersebut — setelah batas
  `ATTRIBUTE_COUNT_LIMIT` (128) entri tercapai: pelacakan tidak pernah
  menggagalkan permintaan hanya karena instrumentasi salah menentukan ukuran
  himpunan atribut. Indikator ini ditujukan bagi pemanggil yang melacak
  jumlah item yang dijatuhkan.
* `get(&key)` adalah pemindaian linear pencocokan pertama — skala yang
  dimaksud adalah anggaran atribut per-span OTel, bukan peta serbaguna.
* `entries()` memaparkan pasangan terurut `(Text, AttributeValue)` untuk
  pengekspor.

## `Resource` {#resource}

`Resource` mengidentifikasi entitas yang menghasilkan telemetri dan
ditempelkan (dibagi, bukan disalin) ke setiap span yang dimulai oleh
tracer milik provider.

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — pasangan umum
  `service.name` + `service.version`.
* `Resource.empty()`, `Resource.from_attributes(set)` — bentuk eksplisit.
* `merge(&other)` — mengembalikan resource gabungan di mana atribut milik
  `other` menang saat terjadi konflik kunci dan `schema_url` milik `other`
  diprioritaskan jika ada (sesuai aturan penggabungan OTel SDK).
* `Eq` membandingkan himpunan atribut berdasarkan nilai (kunci DAN nilai,
  dalam urutan penyisipan) ditambah `schema_url`.

## Span {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // bawaan — tanpa peran khusus
    | KindClient     // permintaan keluar
    | KindServer     // permintaan masuk
    | KindProducer   // memancarkan pesan untuk pengiriman asinkron
    | KindConsumer;  // menerima pesan dari pengiriman asinkron
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

Konstruktor: `SpanStatus.unset()`, `SpanStatus.ok()`,
`SpanStatus.error(description)`. Biarkan `Unset` kecuali hasilnya
diketahui secara pasti — jika tidak, backend menyimpulkan status dari
semantik protokol. `set_status` menegakkan kisi transisi OTel:

| Saat ini | `Ok` diminta | `Error` diminta |
|----------|--------------|-----------------|
| `Unset` | diterapkan | diterapkan |
| `Ok`    | diabaikan | diterapkan |
| `Error` | diabaikan | diabaikan (final) |

### Memulai span {#starting-a-span}

`start_span` menerima himpunan argumen lengkap — nama, jenis, atribut
awal, tautan, dan konteks induk eksplisit. Tidak ada parameter bawaan;
teruskan nilai kosong secara eksplisit:

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // atau diekstrak dari header masuk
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

Untuk span yang merekam, tracer SDK:

1. mewarisi `TraceId` induk ketika induk valid, atau membuat yang baru jika tidak;
2. membuat `SpanId` baru;
3. berkonsultasi dengan sampler;
4. menyetel flag *sampled* jika dan hanya jika keputusannya adalah
   `RecordAndSample` dan mengadopsi `TraceState` yang dikembalikan sampler;
5. pada `Drop`, mengembalikan **span non-rekam yang tetap membawa konteks
   yang valid** — kesinambungan `traceparent` bertahan melewati hop yang
   tidak disampel;
6. mencatat `parent_span_id` ketika induk valid;
7. menangkap instan awal monotonik maupun waktu awal jam dinding
   (jangkar ekspor);
8. membubuhkan `Resource` bersama serta cakupan/versi instrumentasi
   milik tracer;
9. memanggil `on_start(&context, parent)` pada pemroses milik provider.

### Memutasi span aktif {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // dengan atribut
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

Semantik konkurensi dan siklus hidup:

* `Span.clone()` mengembalikan pegangan lain ke rekaman yang sama. Setiap
  pegangan membawa konteks imutabel untuk propagasi. Memformat span yang
  merekam akan mengunci state-nya sesaat untuk membaca nama saat ini.
* Setiap pegangan mengamati perubahan nama dan penyelesaian. Mengakhiri
  span menyegel data di bawah kuncinya. Upaya berikutnya untuk mencatat
  atribut, nama, dan peristiwa tidak berpengaruh.
* `is_recording()` bebas kunci (lock-free).
* Batas per-span: `SPAN_EVENT_LIMIT` = 128 peristiwa,
  `SPAN_LINK_LIMIT` = 128 tautan, batas atribut dari
  `ATTRIBUTE_COUNT_LIMIT`. Penambahan yang melebihi batas dijatuhkan secara diam-diam.
* `record_exception(type, message)` memancarkan peristiwa `"exception"`
  dengan atribut `exception.type` dan `exception.message`.
* `span.context()` mengembalikan salinan `SpanContext` kapan saja
  selama hidup span, tanpa mengunci.

### Mengakhiri span {#ending-a-span}

```verum
span.end();                    // bekukan sekarang + kirim ke pemroses
span.end_at(explicit_instant); // pemutaran ulang / pengujian
```

`end()` mencatat instan saat ini. `end_at(instant)` menggunakan instan
yang diberikan. Pemanggilan pertama dari pegangan mana pun menyegel span
dan melepas kuncinya sebelum meneruskan `SpanData` imutabel ke pemroses.
Pemanggilan selanjutnya langsung kembali, termasuk pemanggilan melalui
klon. Nama akhir tetap tersedia untuk pemformatan.

`SpanData` adalah bentuk yang diekspor: nama, konteks, `parent_span_id`,
jenis, instan awal/akhir monotonik (`duration()` diturunkan darinya),
jangkar jam dinding `start_system_time()` / `end_system_time()`, atribut,
peristiwa, tautan, status akhir, `Resource` bersama, dan cakupan/versi
instrumentasi. Pemroses dan pengekspor hanya mengonsumsi `SpanData`.

## Sampler {#samplers}

Pengambilan sampel berbasis kepala (head-based sampling) memutuskan pada
waktu `start_span` apakah span direkam dan apakah span diekspor.

```verum
public type SamplingDecision is
    | Drop             // tidak direkam, tidak diekspor (konteks tetap berpropagasi)
    | RecordOnly       // direkam untuk inspeksi lokal, tidak pernah diekspor
    | RecordAndSample; // direkam DAN diekspor (menyetel flag sampled)

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // diadopsi oleh konteks span baru
};
```

`SamplerHandle` memilih sampler; fungsi pabrik membangun sampler standar:

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| Pegangan | Aturan keputusan |
|----------|------------------|
| `always_on()` | Selalu `RecordAndSample` |
| `always_off()` | Selalu `Drop` |
| `trace_id_ratio(r)` | Deterministik berdasarkan trace id: disampel jika dan hanya jika 63 bit rendah id berskala di bawah `r · 2^63`; trace id yang identik selalu sepakat, dan `r = 1.0` bersifat eksak (tanpa sudut luapan) |
| `parent_based(root)` | Span akar berkonsultasi ke `root`; span anak mengikuti flag sampled induknya (pengkabelan bawaan OTel: induk disampel → aktif, tidak disampel → nonaktif) |
| `custom_sampler(shared_dyn)` | Implementasi `Sampler` pengguna — lihat catatan tahap kustom |

Bawaan pembangun (builder), saat `with_sampler` tidak dipanggil, adalah
`parent_based(always_on())` — mengikuti induk, menyampel semua akar lokal.

Kontrak protokol `Sampler` bersifat **murni**: `should_sample` harus bebas
efek samping, karena berjalan sebaris (inline) pada thread mana pun yang
memulai span. `TraceIdRatio` mengacu pada 8 byte RENDAH dari trace id
(dimasker ke 63 bit) sesuai panduan probabilitas konsisten OTel — byte yang
sama yang ditetapkan W3C Trace Context Level 2 sebagai acak, dan byte yang
diacak oleh generator id bawaan.

## Pemroses {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` memilih tahapnya:

| Pegangan | Mode | Kapan digunakan |
|----------|------|-----------------|
| `ProcessorHandle.simple(exporter)` | Sinkron — `on_end` mengekspor setiap span tersampel sebagai batch berisi satu | Pengembangan, pengujian, perkakas bervolume rendah |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | Kanal terbatas + tugas worker terpisah | Beban kerja produksi |
| `ProcessorHandle.composite(children)` | Sebar keluar (fan-out); tiap anak mendapat salinan `SpanData` sendiri; hasil digabung dengan kegagalan-pertama-menang | Beberapa tujuan keluaran (sink) |
| `ProcessorHandle.noop()` | Membuang semuanya | Bawaan struktural |
| `ProcessorHandle.custom(shared_dyn)` | Implementasi `SpanProcessor` pengguna — lihat catatan tahap kustom | — |

Pengekspor hanya menerima span **tersampel**: baik `simple` maupun `batch`
melewati span tidak tersampel (`RecordOnly`) di `on_end`, sesuai kontrak
OTel SDK.

Konfigurasi `BatchProcessor`:

```verum
public type BatchConfig is {
    max_queue_size: Int,           // kapasitas kanal terbatas; bawaan 2048
    scheduled_delay: Duration,     // irama pengurasan; bawaan 5 dtk
    max_export_batch_size: Int,    // ambang ekspor; bawaan 512
    export_timeout: Duration,      // tenggat yang diberikan ke flush/shutdown pengekspor; bawaan 30 dtk
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` mengantrekan span tersampel tanpa memblokir pemanggilnya. Antrean
yang penuh menambah hitungan `BatchProcessor.dropped_spans()`. Tugas latar
belakang mengekspor saat mencapai `max_export_batch_size` atau ketika
`scheduled_delay` berakhir. Tugas tersebut memegang satu penerima selama
masa hidup pemroses.

`force_flush(timeout)` dan `shutdown(timeout)` mengantrekan permintaan dan
menunggu pengekspor mengakuinya. Thread pemanggil dapat memajukan pemroses
ini selama menunggu. Kedua operasi menggunakan satu tenggat untuk
pengantrean dan pengakuan. Antrean yang penuh pada tenggat tersebut
mengembalikan `QueueFull`, permintaan yang tak terjawab mengembalikan
`Timeout`, dan pemroses yang sudah ditutup mengembalikan `ShutDown`.

## Pengekspor {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` memilih tujuannya:

| Pegangan | Perilaku |
|----------|----------|
| `ExporterHandle.noop()` | Membuang semuanya |
| `ExporterHandle.stdout()` | Satu baris terbaca manusia per span; sebuah mutex menserialisasikan batch konkuren |
| `ExporterHandle.in_memory(exp)` | Klon berbagi satu buffer keluaran. `lines_len()` menghitung entrinya dan `take_text()` mengurasnya. |
| `ExporterHandle.custom(shared_dyn)` | Implementasi `SpanExporter` pengguna — lihat catatan tahap kustom |

Bentuk baris `ExporterHandle.stdout()`:

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

Ekspor setelah `shutdown` gagal dengan `ExportErrorKind.ShutDown`.
Pengekspor protokol kawat (OTLP/gRPC, OTLP/HTTP, Jaeger, Zipkin, format
vendor) berada di luar pohon (out-of-tree) sesuai desain: mereka hidup di
cog terpisah dan mengimplementasikan protokol tiga metode tersebut alih-alih
disertakan di dalam `core.tracing`.

### Galat jalur pipa terstruktur {#structured-pipeline-errors}

Setiap tahap melapor melalui `TraceExportResult`:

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

Konstruktor mengunci kontrak kebolehulangan (`timeout` / `transport` /
`queue_full` dapat dicoba ulang; `serialization` / `shut_down` /
`internal` bersifat permanen). `TraceExportResult.combine(other)`
mengagregasi hasil multitahap dengan kegagalan-pertama-menang — `force_flush`
/ `shutdown` milik provider dan pemroses komposit menggunakannya.

## Propagasi W3C Trace Context {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` adalah implementasi kanonis di atas pasangan header
`traceparent` / `tracestate`:

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// Sisi server — header masuk → SpanContext induk
let parent = prop.extract(&request_headers);   // is_remote == true

// Sisi klien — header keluar
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

Format header:

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

Semantik kodek:

* **Inject** tidak menulis apa pun untuk konteks yang tidak valid;
  `tracestate` hanya dipancarkan bila tidak kosong.
* **Extract** mencocokkan nama header secara tidak peka huruf besar-kecil
  ASCII, mengurai secara ketat (tepat 55 byte, versi secara harfiah `"00"`,
  tanda hubung pada offset tetap, digit heksa tidak peka huruf besar-kecil),
  menolak trace id atau span id yang seluruhnya nol sesuai mandat W3C, dan
  mengembalikan `SpanContext.invalid()` pada setiap kelainan bentuk —
  pemanggil hanya perlu bercabang pada `is_valid()`. Konteks yang
  diekstrak ditandai `is_remote = true`.
* **Penguraian `tracestate`** memangkas spasi opsional di sekitar setiap
  anggota, melewati anggota yang cacat alih-alih menggagalkan header,
  membatasi keras anggota yang diterima sebanyak 32, dan langsung
  mengabaikan header yang lebih panjang dari 4096 byte, sehingga hulu
  yang bermusuhan tidak dapat menyelundupkan state tak terbatas.

Fungsi praktis header tunggal, berguna di tepian ketika peta header
lengkap tidak digunakan:

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // "" saat ctx tidak valid
let ctx2 = extract_traceparent(&value);       // konteks tidak valid saat gagal urai
```

## Integrasi sistem konteks {#context-system-integration}

`core.context.standard` mendeklarasikan **konteks** `Tracer` — titik
sambung injeksi ketergantungan bagi kode yang menginginkan pelacakan
tanpa menyebut tracer konkret:

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

Tipe `Span` milik konteks tersebut **adalah** `core.tracing.span.Span` —
tidak ada definisi paralel. Pengujian menyediakan mock; produksi memasang
provider yang mendelegasikan ke `core.tracing.get_tracer(...)`. Tidak ada
provider produksi siap pakai yang menjembatani konteks ke `TracerProvider`
global di dalam `core.tracing`, sehingga aplikasi menghubungkan delegasi
tersebut secara langsung. Lihat [`stdlib/context`](/id/docs/stdlib/context)
untuk sistem konteks itu sendiri.

## Referensi batas {#limits-reference}

| Konstanta | Modul | Nilai |
|-----------|-------|-------|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | 128 per `AttributeSet` |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| Antrean batch / ukuran batch / jeda / batas waktu ekspor | `processor` | 2048 / 512 / 5 dtk / 30 dtk (bawaan) |

Semua penegakan batas bersifat *jatuhkan secara diam-diam* (silent drop)
— instrumentasi tidak pernah melempar galat, tidak pernah memblokir, dan
tidak pernah menggagalkan permintaan yang dilacak. Satu-satunya indikator
yang dapat diamati adalah nilai kembalian Bool dari `AttributeSet.set`
dan `BatchProcessor.dropped_spans()`.

## Catatan kinerja {#performance-notes}

Anggaran desain untuk jalur panas (hot path):

| Operasi | Model biaya |
|---------|-------------|
| `generate_trace_id` / `generate_span_id` | dua / satu penarikan word CSPRNG melalui intrinsik platform |
| Pemutasi pada span non-rekam / yang sudah berakhir | satu pemeriksaan Bool + satu muatan atomik relaxed, langsung kembali — tanpa kunci |
| Pemutasi pada span yang merekam | perolehan mutex + pembaruan state copy-on-write (dibatasi oleh batas per-span) |
| `tracer.start_span` | satu alokasi `SpanInner` + satu `Shared<Mutex<…>>` + pencocokan sampler sebaris + satu pembacaan jam dinding |
| `on_end` batch | satu `try_send` pada kanal terbatas |
| Pengiriman pegangan (sampler / pemroses / pengekspor) | satu pencocokan varian — tanpa pencarian dinamis |
| `W3CTraceContext.inject` | pengkodean heksa lebar tetap ke dua string header |
| `SpanContext.clone()` | menyalin id + flag; menyalin mendalam entri trace-state (biasanya nol) |

## Keterbatasan {#current-limitations}

1. **Tahap jalur pipa kustom (`…Custom`) tidak dapat dipanggil.**
   Pengiriman objek-protokol (`Shared<dyn Sampler>` dan sejenisnya) belum
   diimplementasikan di interpreter VBC: membangun dan mengonfigurasi
   tahap kustom berhasil, tetapi pemanggilan pertama ke dalamnya akan
   panic. Varian pegangan dunia-tertutup mencakup setiap tahap bawaan;
   sampler, pemroses, dan pengekspor pihak ketiga memerlukan pengiriman
   objek-protokol sebelum dapat berjalan.
2. **`SpanProcessor.on_start` menerima konteks span, bukan `Span` aktif**
   — pemroses kustom dapat mengamati dimulainya span tetapi tidak dapat
   memperkaya span tersebut secara langsung di tempat.
3. **Pengekspor bawaan hanyalah `noop`, `stdout`, dan `in_memory`.**
   Pengekspor OTLP dan vendor merupakan cog terpisah di balik protokol
   `SpanExporter` dan mewarisi keterbatasan 1.
4. **Tidak ada propagasi "span saat ini" di dalam proses.** Penentuan
   induk bersifat eksplisit — teruskan `SpanContext` induk ke
   `start_span`; propagasi lintas proses melalui header W3C didukung
   sepenuhnya.
5. **Konteks DI `Tracer` tidak memiliki provider produksi bawaan** —
   aplikasi menjembatani ke `get_tracer` secara langsung.
6. **Perilaku runtime batch-worker dan sebagian tingkat AOT memiliki
   cakupan kesesuaian parsial.** Rangkaian pengenal, konteks, span, dan
   sampler lulus di bawah AOT; rangkaian selebihnya masih bersifat parsial.

## Lihat juga {#see-also}

- [`stdlib/metrics`](/id/docs/stdlib/metrics) — instrumentasi agregat;
  pelengkap bagi trace per-peristiwa.
- [`stdlib/context`](/id/docs/stdlib/context) — sistem konteks yang
  menampung titik sambung DI `Tracer`.
- [`stdlib/net/weft`](/id/docs/stdlib/net/weft/overview) — lapisan
  middleware sisi server yang dirancang untuk diinstrumentasi oleh modul
  ini.
