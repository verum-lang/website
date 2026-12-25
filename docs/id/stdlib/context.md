---
sidebar_position: 1
title: konteks
description: "Cakupan, penyedia, lapisan, 10 konteks standar, propagasi asinkron — sisi runtime dari `using` / `provide`."
status: partial
locale: "id"
canonicalId: "stdlib/context"
canonicalSha256: "16b674b070db8cad"
slug: "/id/docs/stdlib/context"
---

# `core.context` — Primitif injeksi dependensi {#core-context-dependency-injection-primitives}

Sisi runtime dari sistem konteks tingkat bahasa. Pengguna berinteraksi
melalui `using [...]` dan `provide ... = ... in { ... }`; tipe-tipe di
sini adalah hasil penurunan konstruksi tersebut oleh kompilator, ditambah
API bertipe untuk membangun penyedia, lapisan, dan cakupan.

Modul payung mengekspor ulang cakupan, penyedia, galat konteks, dan tipe
konteks standar. Komposisi lapisan ditangani oleh kompilator.

Lihat **[Bahasa → sistem konteks](/id/docs/language/context-system)** untuk
panduan yang menghadap pengguna. Untuk konteks meta waktu kompilasi, lihat
**[stdlib → meta](/id/docs/stdlib/meta)**.

## Status modul {#module-status}

Dukungan konteks bersifat parsial. Panggilan balik tercakup berjalan secara
sinkron. Kompilator dapat menolak sebuah panggilan balik jika tidak dapat
memastikan bahwa setiap pemanggilan dan pembersihan di dalam tubuhnya
selesai tanpa penangguhan (*suspending*). Ini mencakup beberapa jalur
pelaporan galat.

Penyedia juga dapat ditolak jika kompilator tidak dapat memastikan masa
hidup referensi yang disimpan setelah penulisan. Pertahankan pembacaan
melalui `get_ref()` di dalam masa hidup nilai yang saat ini di-cache.

## Dua tingkat DI {#two-levels-of-di}

| Tingkat | Resolusi | Overhead | Kasus penggunaan |
|---|---|---|---|
| **Statis** (`@injectable` / `inject`) | waktu kompilasi | 0 ns | singleton, backend yang sudah dikenal |
| **Dinamis** (`context Name` / `provide` / `using`) | slot lokal tugas | ~2–30 ns | tercakup permintaan, pengikatan lambat, dapat di-*mock* saat pengujian |

### Statis — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — diselesaikan pada waktu kompilasi
}
```

### Dinamis — `provide` / `using` {#dynamic-provide-using}

```verum
context Logger { fn info(&self, msg: Text); ... }

fn handle(req: Request) using [Logger, Database] {
    Logger.info(f"handling {req.path}");
    Database.query("SELECT ...")?
}

fn main() {
    provide Logger = ConsoleLogger.new(),
            Database = connect_db() {
        handle(request);
    };
}
```

---

## Cakupan (`scope.vr`) {#scopes-scope-vr}

```verum
type Scope is
    | Singleton     // satu instans per program
    | Request       // satu instans per pohon tugas
    | Transient;    // instans baru per situs injeksi
```

### Aturan hierarki cakupan {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>berumur terpanjang · satu per program</i>"]
    R["<b>Request</b><br/><i>satu per pohon tugas</i>"]
    T["<b>Transient</b><br/><i>baru per situs injeksi</i>"]
    S --> R --> T
```

Suatu cakupan hanya boleh bergantung pada cakupan dengan masa hidup yang sama
atau lebih panjang:

| Cakupan dependen | Dapat bergantung pada |
|------------------|-----------------------|
| `Singleton` | `Singleton` saja |
| `Request` | `Singleton`, `Request` |
| `Transient` | apa saja |

Melanggar aturan ini merupakan galat waktu kompilasi. `ScopeViolation` di
atas adalah varian `ContextError` runtime, yang terpisah dari kode
diagnostik kompilator.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Rekaman pelacakan kedalaman runtime untuk persarangan leksikal
// `provide ... in { ... }`. `root()` berada pada kedalaman 0; `enter()`
// mengembalikan cakupan BARU pada kedalaman+1 (tidak memutasi penerima).
type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // kedalaman 0, induk 0
    fn enter(&self) -> Self;      // kedalaman+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // kedalaman induk (untuk pembersihan LIFO)
}
```

---

## Tipe galat (`error.vr`) {#error-type-error-vr}

Kelima varian memiliki bidang publik. Panggil `message()` untuk mendapatkan
deskripsi suatu galat.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` adalah tipe galat **runtime** (dikembalikan/dirambatkan ketika
suatu konteks tidak dapat diselesaikan atau disediakan):

| Varian | Kapan terjadi |
|---|---|
| `NotFound` | konteks tidak tersedia di lingkungan saat ini |
| `NotProvided` | `using [X]` dideklarasikan tetapi tidak ada `provide X` yang mencapai pemanggilan ini |
| `TypeMismatch` | tipe nilai yang disediakan tidak cocok dengan tipe konteks yang dideklarasikan |
| `CircularDependency` | grafik dependensi antar penyedia memiliki siklus |
| `ScopeViolation` | cakupan berumur lebih panjang bergantung pada cakupan berumur lebih pendek |

Varian-varian ini berbeda dari kode diagnostik **waktu kompilasi** yang
dikeluarkan oleh pemeriksa tipe untuk analisis statis `@injectable` /
`using` (di dalam `crates/verum_types`): **E611** (langsung) dan **E609**
(transitif) untuk pelanggaran *konteks negatif* `!Ctx`, **E608** (konteks
yang dikecualikan digunakan), serta **E808** (`provide` ganda untuk konteks
yang sama dalam satu cakupan). Kode-kode tersebut merujuk pada
`crates/verum_error/src/registry.rs` yang menjadi otoritasnya. Tidak ada
pemetaan 1:1 antara varian `ContextError` runtime dan kode waktu kompilasi
ini — keduanya berada di lapisan yang berbeda.

---

## Penyedia (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — pabrik malas dengan cache {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // buat dari pabrik
    fn of(value: T) -> Self;              // buat dari nilai yang sudah dihitung
    fn get(&mut self) -> T;               // selesaikan (malas; menyimpan hasil di cache)
    fn get_ref(&mut self) -> &T;          // selesaikan + pinjam tanpa kloning
    fn is_resolved(&self) -> Bool;
    fn reset(&mut self);

    // Komposisi funktor / monad (bersemangat: selesaikan self, lalu terapkan f).
    fn map<U: Clone, F: fn(T) -> U>(&mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(&mut self, f: F) -> Provider<U>;
}
```

`reset()` menandai penyedia sebagai belum terselesaikan. Untuk
`Provider.new(factory)`, pemanggilan ini melepaskan nilai yang di-cache dan
pembacaan berikutnya memanggil pabrik kembali. Untuk `Provider.of(value)`,
pemanggilan ini mempertahankan nilai yang diberikan dan pembacaan berikutnya
menandainya terselesaikan lagi. `get()` mengembalikan klon yang dimiliki.
Nilai yang dipinjam melalui `get_ref()` harus selesai digunakan sebelum
penyedia dapat direset.

`map` / `flat_map` bersifat **bersemangat** (*eager*): keduanya menyelesaikan
`self` (menjalankan pabriknya) dan langsung menerapkan `f`, mengembalikan
`Provider<U>` yang sudah terselesaikan. Varian malas yang menunda `f` hingga
penyedia turunan pertama kali diakses memerlukan closure penangkap lingkungan
dan saat ini tidak tersedia.

### `ScopedProvider<T>` — menyediakan dan membersihkan dalam cakupan {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
type ScopedProvider<T> is { slot_id: Int, value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // memasang nilai selama body berlangsung
    // Tubuh yang dapat gagal: slot dikeluarkan SEBELUM Result dikembalikan,
    // sehingga pembersihan terjadi pada Ok maupun Err (aman untuk perambatan `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Gunakan `ScopedProvider.new` untuk membangun ikatan. Eksekusi bersarang
menutupi sementara nilai luar pada slot yang sama. Nilai induk kembali
terlihat saat panggilan balik kembali, menghasilkan galat, atau melakukan
*unwinding*. Jembatan slot membawa satu kata mesin (*machine word*). Gunakan
muatan bilangan bulat dan ambil kembali setiap nilai menggunakan tipe yang
sama saat menyediakannya. Transfer kepemilikan objek secara umum melalui
antarmuka ini tidak didukung.

### Pengakses runtime {#runtime-accessors}

Berikut adalah kode yang dikeluarkan kompilator untuk pemanggilan seperti
`Logger.info(...)` di dalam `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // pembacaan slot O(1), ~2 ns
has_context(slot_id: Int) -> Bool
```

Jembatan konteks bahasa menggunakan slot runtime. Aplikasi yang secara
eksplisit membangun `core.runtime.env.CapabilityContext` memiliki tabel
ikatannya sendiri.

---

## `Layer` — pengkabelan deklaratif (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Lapisan mengelompokkan beberapa ikatan `provide` untuk perakitan aplikasi
secara modular. Kompilator menyelesaikan dependensi antarlapisan dan
menghasilkan urutan inisialisasi yang optimal.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="Nama lapisan milik aplikasi, konteks milik pustaka"}
`core/context/standard.vr` mendeklarasikan sembilan konteks — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — dan
`layer` adalah sintaksis nyata (`grammar/verum.ebnf`, `layer_def`). Apa yang
diikat oleh contoh ke dalamnya adalah milik Anda: `QueryExecutor`, `Migrations`,
`PrometheusMetrics`, dan `ConsoleLogger` tidak ada di `core/`, dan sebuah lapisan
adalah tempat yang tepat untuk menamai komponen Anda sendiri.

```verum
// Dideklarasikan oleh aplikasi, bukan oleh core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Susun dengan `+` (kiri-ke-kanan; kompilator menyelesaikan urutan dependensi
dan mendeteksi siklus pada waktu kompilasi):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // memperluas setiap `provide` dalam urutan dependensi
    run_server();
}
```

:::note{title="Modul khusus dokumentasi"}
`core/context/layer.vr` tidak menyertakan **tipe Verum apa pun** —
`layer { … }` dan `layer A = B + C;` adalah konstruksi *kompilator* (tata
bahasa `layer_def` / `layer_expr`), yang diturunkan di `crates/verum_compiler`.
Tidak ada tipe pembangun runtime `Layer.new().with_singleton(...).run(...)`
di dalam stdlib; pembangun `Layer` tingkat nilai saat ini tidak disediakan
(lihat [`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## 10 konteks standar {#the-10-standard-contexts}

Semuanya adalah `context protocol` — Anda menyediakan implementasi konkret di
bagian atas program Anda. Masing-masing mengikuti pola yang sama:
deklarasikan dengan `using [Name]`, sediakan dengan `provide Name = impl`.

Sembilan konteks dideklarasikan di `core/context/standard.vr`; `Random`
berada di `core/context/random.vr`.

### `Logger` — pencatatan log terstruktur (9 metode) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` adalah tingkat keparahan log sistem konteks (`Trace | Debug |
Info | Warn | Error | Fatal`) — berbeda dari `core.base.log.LogLevel` (yang
tidak memiliki `Fatal`). Duplikasi ini disengaja: audiens berbeda, himpunan
varian berbeda.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // invers dari severity()
}
```

`from_severity` melakukan bolak-balik (*round-trip*) dengan `severity()` pada
`0..=5` (`from_severity(l.severity()) == Some(l)`), dan mengembalikan
`Maybe.None` untuk ordinal apa pun di luar rentang — berguna untuk
menserialisasi tingkat log sebagai ordinalnya (misalnya label Prometheus).

`ContextLogRecord` memaparkan `level`, `message`, `target`, `timestamp`, dan
`fields`. Bidang terakhir menyimpan daftar pasangan kunci–nilai bertipe `(Text, Text)`.

### `Database` — akses relasional (6 metode) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryResult` memaparkan `rows` dan `rows_affected`. Setiap `QueryRow` memiliki
`columns` dan `values`. Nama kolom pertama yang cocok menentukan indeks untuk
`get`. Baik `get` maupun `get_index` mengembalikan nilai pinjaman bila
tersedia. Kolom yang hilang, nilai yang hilang pada indeks tersebut, atau
nilai null basis data menghasilkan `Maybe.None`.

### `Auth` — autentikasi & otorisasi (4 metode) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` memaparkan `id`, `name`, dan `roles`. Panggil `has_role` untuk
menguji keanggotaan dalam daftar peran.

### `Config` — konfigurasi aplikasi (5 metode) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — cache nilai-kunci (5 metode) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — penghitung, pengukur, histogram (5 metode) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — pelacakan terdistribusi (5 metode) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> Span;
    fn end_span(span: Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — waktu yang dapat diuji (3 metode) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Dapat di-*mock*: dalam pengujian, `provide Clock = FakeClock.at(epoch())`.

### `Random` — keacakan yang dapat diuji (5 metode) {#random-testable-randomness-5-methods}

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — operasi berkas yang dapat diuji (8 metode) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Aturan propagasi asinkron {#async-propagation-rules}

Ketika suatu tugas dibuat (*spawn*) atau ditangguhkan (*suspend*), apa yang
terjadi pada tumpukan konteksnya?

| Kejadian | Perilaku |
|---|---|
| `spawn task` | anak mengklon tumpukan konteks induk |
| `.await` | tumpukan konteks dipertahankan melintasi penangguhan |
| generator `yield` / lanjutkan | tumpukan diambil cuplikannya saat `yield`, dipulihkan saat dilanjutkan |
| saluran `send` / `recv` | **tidak ada** propagasi — saluran adalah pipa data |
| `nursery { spawn ... }` | setiap anak mewarisi tumpukan *nursery* |
| `provide X = v in { ... }` | `v` dipasang selama blok berlangsung, dilepas saat keluar |

Diimplementasikan di `runtime.ctx_bridge` melalui `env_ctx_get`,
`env_ctx_set`, `env_ctx_end`.

---

## Konteks negatif dan tertransformasi {#negative-and-transformed-contexts}

Bentuk lanjutan dari `using [...]`:

```verum
// Negatif — secara eksplisit melarang IO di dalam cakupan ini
fn pure_compute() using [!IO] { ... }

// Tertransformasi — melemahkan kapabilitas
fn audit(db: &Database) using [Database.readonly()] { ... }

// Kondisional — hanya diminta jika tanda cfg disetel
fn optionally_log() using [Logger if cfg.debug] { ... }

// Beralias — beberapa konteks dengan tipe yang sama
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Konteks negatif ditegakkan pada waktu kompilasi: fungsi yang mendeklarasikan
`using [!IO]` tidak dapat memanggil secara transitif fungsi apa pun yang
klausa `using`-nya menyertakan `IO`. Pelanggaran menghasilkan **E611**
(langsung) atau **E609** (transitif).

---

## Internal CapabilityContext {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` memiliki satu tabel untuk slot bernomor
dan tabel kedua yang diindeks berdasarkan `TypeId`. Setiap entri meminjam
`CapabilityLoan` bertipe. Pemegang dan nilai aslinya harus tetap hidup
sepanjang semua pembacaan.

```verum
type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Semantik fork {#fork-semantics}

`parent.fork()` menyalin kedua tabel. Memanggil `provide(&loan)` pada anak
mengembalikan anak dengan ikatan baru tersebut. `get<T>()` membaca entri
dinamis bertipe, dan `get_slot<T>(slot)` membaca entri yang dipasang dengan
`set_slot`. Tipe yang diminta tidak cocok menghasilkan `Maybe.None`. Induk
mempertahankan ikatannya sendiri. Sebuah [contoh terapan](/id/docs/stdlib/runtime#execution-environment-runtime-env)
membaca dua kuota berbeda melalui induk dan anak.

---

## Referensi silang {#cross-references}

- **[Bahasa → sistem konteks](/id/docs/language/context-system)** — antarmuka tingkat pengguna.
- **[Bahasa → sistem konteks → konteks meta](/id/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — cerminan waktu kompilasi.
- **[Stdlib → meta](/id/docs/stdlib/meta)** — 14 konteks kapabilitas meta.
- **[Stdlib → runtime](/id/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Arsitektur → lingkungan eksekusi](/id/docs/architecture/execution-environment)** — bagaimana keempat pilar tersusun.
