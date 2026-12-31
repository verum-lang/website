---
sidebar_position: 3
title: runtime
description: "core.runtime — runtime Verum (ExecutionEnv, eksekutor, supervisi, pool thread, pemulihan, pengatur waktu, TLS) yang didokumentasikan berdasarkan implementasi di core/runtime."
status: partial
status_detail: "Akses supervisor di interpreter berfungsi; penggunaan hasil pinjaman secara native melalui pengakses inisialisasi lambat (lazy-initialization) dapat gagal. Masa hidup penjaga mutex dan pembersihan sumber daya native secara umum masih belum lengkap. Lihat keterbatasan API dan submodul di bawah ini."
status_defects:
  - area: "thread native di interpreter"
    summary: "Pembuatan, join, dan detach pthread ditolak secara eksplisit. Interpreter tidak menyediakan eksekusi konkuren terisolasi untuk callback thread native."
  - area: "pool thread"
    summary: "Pengiriman pekerjaan dan penggabungan hasil bilangan bulat melalui PoolTaskHandle.join berjalan di bawah interpreter; nilai kembalian bertipe generik masih mengirim hasil melalui kanal."
  - area: "jembatan konteks"
    summary: "Slot konteks dibaca dan ditulis dengan benar dari satu tugas. Dua tugas yang menulis ke slot yang sama secara paralel tidak koheren; batasi konteks hanya pada tugas yang menyediakannya."
  - area: "alokasi tumpukan"
    summary: "Alokator bersifat mandiri dan tersedia, tetapi metode pada blok implement yang diparameterisasi oleh const generic tidak terselesaikan, yang mencakup sebagian besar antarmuka ergonomis. Panggil fungsi bebas secara langsung."
  - area: "teks"
    summary: "Satu pasangan kategori huruf besar/kecil Unicode diklasifikasikan secara keliru. Semua bagian lain pada permukaan teks runtime sudah benar."
  - area: "operasi asinkron"
    summary: "Pengukuran waktu berlalu melintasi jeda sleep tidak andal di bawah interpreter. Baca jam secara langsung di kedua sisi sebagai gantinya."
locale: "id"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/id/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Legenda status.** Lihat [sistem lencana status stdlib](/id/docs/stdlib/overview#stdlib-status-badge-system).

Modul runtime adalah satu-satunya tempat di mana bahasa bertemu dengan
sistem operasi. Segala sesuatu yang di bawahnya memanggil `sys.*` —
penjadwalan, future, thread, pengatur waktu, arena memori, TLS, perulangan
coba ulang — berada di sini. `core/runtime/` mendefinisikan lima profil runtime
(`full`, `single_thread`, `no_async`, `no_heap`, `embedded`), bersama
profil kosong `none` (`core/sys/no_runtime.vr`) dalam taksonomi enam
profil; setiap profil menukar implementasi yang kompatibel untuk antarmuka
di bawah ini. Lihat [tingkat runtime → profil](/id/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
untuk mengetahui kapan harus memilih profil tertentu.

Semua yang didokumentasikan di sini sesuai dengan sumber `.vr` di
`core/runtime/`. Item yang ditandai *(protokol)* adalah antarmuka bertipe yang
diimplementasikan oleh banyak profil; item yang ditandai *(rekaman)* adalah tipe
konkret.

## Memilih permukaan runtime {#choosing-a-runtime-surface}

| Tujuan | Submodul | Tipe & titik masuk utama |
|---|---|---|
| Membawa pilar memori, kapabilitas, pemulihan, dan konkurensi per tugas | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Memilih profil runtime target (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Mengawasi tugas anak & pohon yang dapat dimulai ulang | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Mencoba ulang kegagalan sementara atau memutus galat berantai | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Memindahkan pekerjaan pemblokiran ke thread pekerja terbatas | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Memunculkan atau menginspeksi thread OS secara langsung | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Arena alokasi penyangga-tetap / tanpa-heap | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Mulai cepat {#quick-start}

Inspeksi kontrak tingkat eksekusi CBGR dan identitas tugas akar melalui `core.runtime.env`:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Ringkasan status submodul {#submodule-status-overview}

Tabel di bawah ini merangkum status kesesuaian per submodul di seluruh
`core-tests/runtime/` (Cincin 3, dengan `runtime.thread` dan `runtime.pool`
menyediakan primitif thread OS dan pool pekerja yang mendasari `core.async`):

| Modul | Status | Rangkaian kesesuaian & catatan |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — ekspor ulang kanonik dari permukaan runtime CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — ekspor ulang tipis dari `spin_loop_hint` (dari `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — ekspor ulang kanonik tipis dari intrinsik syscall mentah |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — ekspor ulang tipis dari `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — ekspor ulang slot lokal thread |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — intrinsik penguraian teks, pemformatan, pengodean UTF-8, dan klasifikasi karakter |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — waktu berlalu yang diukur melintasi sleep tidak andal di bawah interpreter |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — pengujian interpreter dan natif yang aktif lulus; penulisan paralel ke satu slot konteks tetap dilacak |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit dan join berjalan; `ThreadPool` menerima callback `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — dibatasi pada `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; thread native macOS mendukung spawn/join/detach sedangkan interpreter menolak pembuatan thread native |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — konfigurasi profil (`RuntimeConfig`, `IoOp`); dua jalur tampilan belum lengkap |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — alokator tumpukan, arena, dan pool berjalan dalam VBC yang dikompilasi dari sumber maupun yang disimpan; pencarian arsip untuk metode const-generic memiliki keterbatasan terpisah |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — kebijakan coba ulang dan pemutus sirkuit; `Drop` asing pada penjaga cakupan tidak dijalankan |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — tugas terlepas yang dikonfigurasi memerlukan dukungan penjadwal untuk opsinya |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — antrean generik menggunakan satu mutex per ring; konkurensi native memerlukan validasi terpisah |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — akses root-supervisor di interpreter lulus; akses root-supervisor pinjaman secara native dapat gagal |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — cakupan sinkron memulihkan status lokal thread di interpreter; entri callback native memiliki keterbatasan kepemilikan |

Cakupan backend harus divalidasi secara terpisah. Pemeriksaan interpreter
yang berhasil tidak membuktikan kebenaran referensi yang dikembalikan atau
masa hidup sumber daya secara native.

**Keterbatasan yang diketahui:** akses root-supervisor berulang
berfungsi di bawah interpreter. Dalam eksekusi native, inisialisasi lambat
menghasilkan nilai yang diharapkan satu kali, tetapi penggunaan hasil pinjaman
melalui rantai pengakses yang digunakan oleh `root_supervisor()` dapat gagal. Inisialisasi yang berhasil saja tidak menjamin
akses yang aman terhadap referensi yang dikembalikan.

Masa hidup penjaga mutex juga masih belum lengkap: pemeriksaan interpreter dapat
melaporkan mutex terbuka sementara penjaganya masih berada dalam cakupan. Penghancuran
sumber daya yang dimiliki secara native secara umum dan pembersihan penjaga kunci masih
belum lengkap. Lihat [keterbatasan mutex](./sync.md#mutex) dan
[masa hidup sumber daya](/id/docs/language/references#resource-lifetime).

## Peta modul {#module-map}

| Submodul          | Isi                                                               |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — memori / kapabilitas / pemulihan / konkurensi. |
| `runtime.config`  | Protokol `RuntimeConfig` dan implementasi spesifik profil.        |
| `runtime.executor` | Protokol `RuntimeExecutor` dan `NoopExecutor`.                   |
| `runtime.supervisor` | Pohon supervisi — `Supervisor`, `SupervisorHandle`, `ChildSpec`, strategi mulai ulang. |
| `runtime.recovery` | Kebijakan coba ulang, pemutus sirkuit, backoff, dan jitter.      |
| `runtime.pool`    | Pekerjaan pemblokiran, antrean pekerja terbatas, dan handle hasil (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Thread OS (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Mengekspor ulang `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Primitif penyimpanan lokal thread.                                |
| `runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, dan `PoolAllocator` berbuffer tetap. |
| `runtime.task_queue` | Antrean pencurian kerja dan terbatas (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Impor intrinsik `sys.*` platform.                                 |
| `runtime.sync`    | Ekspor ulang tipis hanya dari `spin_loop_hint` (dari `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Perekat CBGR-runtime: pelacak generasi / epoch.                   |
| `runtime.ctx_bridge` | Menjembatani antara akses konteks berbasis slot dan klausa `using [...]` bahasa. |
| `runtime.text`    | Mengekspor ulang intrinsik teks runtime.                          |
| `runtime.async_ops` | Implementasi `await` / `select` pada tingkat op-code.            |
| `runtime.spawn`   | Opsi lingkungan bercakupan dan pengiriman bertipe ke eksekutor asinkron aktif. |

## Lingkungan eksekusi — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` membuat root mandiri tanpa alokator, eksekutor,
atau driver I/O terpasang; `root.fork()` membuat anak dengan ID baru,
pelacak generasi, tabel pemutus sirkuit, dan tumpukan defer sambil mewarisi
ikatan kapabilitas, kebijakan coba ulang, dan layanan runtime yang dikonfigurasi.
Keempat pilarnya adalah `MemoryContext` (membawa `ExecutionTier`),
`CapabilityContext`, `RecoveryContext`, dan `ConcurrencyContext`
(membawa `EnvIsolationLevel` dan `RuntimeRestartPolicy`).
`ExecutionEnv` mengekspos `id()`, `parent_id()`, `age_nanos()`,
`memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()`, dan `cleanup()` (dipanggil secara otomatis oleh `Drop`).

Untuk membatasi cakupan lingkungan pada operasi sinkron, panggil
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`,
atau implementasikan protokol `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
dan teruskan nilainya ke `run_operation`. Masuknya cakupan mendorong bingkai
konteks lokal thread dan mencatat token bingkainya di `RUNTIME_SCOPE_SLOT` (slot
`12_u8`), sehingga `core.runtime.is_initialized()` melaporkan apakah thread
pemanggil berada di dalam cakupan runtime aktif; lingkungannya sendiri diteruskan
secara eksplisit sebagai `&mut ExecutionEnv` ke callback alih-alih diambil melalui
pengakses global ambien. Pemanggilan bersarang mendorong bingkai independen
dan menerima lingkungan yang berbeda; melepaskan penjaga afinitas internal `RuntimeFrame`
mengeluarkan bingkai baik saat kembali normal maupun saat unwind di interpreter.
Kegagalan inisialisasi dan bingkai konteks mengembalikan `RuntimeScopeError`
(`Initialization(RuntimeInitError) | Context(SysContextError)`). Entri
callback native dapat gagal selama penyalinan nilai yang dimiliki.

Sebuah `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) menyimpan pinjaman bertipe yang
disimpan oleh `CapabilityBinding.from(&loan)` dalam tabel `slots` bernomor milik
`CapabilityContext` atau tabel `dynamic_ctx` dinamis. Pertahankan agar nilai maupun
pemegang pinjaman tetap hidup untuk setiap lingkungan yang meminjamnya. Contoh ini
menimpa kuota pada anak dan membaca kembali kedua kuota tersebut. Pencarian terperiksa
berjalan di interpreter; kompilasi native berhenti pada pengujian tipe dinamis.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` menyematkan status toleransi kesalahan lokal tugas secara inline untuk menghindari
alokasi heap pada jalur panas (hot path):

- **Pemutus sirkuit (`EnvCircuitBreakers`):** delapan slot `EnvInlineCircuitBreaker`
  64-byte inline menyimpan layanan yang namanya muat dalam 24 byte UTF-8
  dan batas kebijakannya memenuhi `failures_to_open <= 65535`,
  `trial_limit <= 65535`, dan `cooldown_ms <= 4294967295`. Kebijakan yang lebih luas,
  nama yang lebih panjang, dan entri di luar delapan slot melimpah ke dalam peta heap yang dimiliki
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); mendaftarkan ulang layanan inline
  dengan parameter di luar batas ringkas akan menghapus slot inline-nya
  dan memindahkannya ke `overflow`. Daftarkan dan kueri layanan melalui
  `register_circuit_breaker(name, config)` dan `get_circuit_breaker(&name)`.
- **Kebijakan coba ulang dan defer:** empat slot `EnvInlineRetryPolicy` 32-byte
  inline dengan `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>` opsional,
  ditambah `defer_stack` LIFO yang digerakkan oleh `push_defer` / `run_defers` (dieksekusi
  secara otomatis oleh `ExecutionEnv.cleanup` saat `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (juga dapat dibangun melalui
`SpawnConfigBuilder` dengan `PriorityLevel` tugas) menyediakan jenis pengikatan yang sama
ke `apply_to_env(parent.fork())`. `spawn_with` terlepas menerima future
`Send` dengan keluaran `Send` dan mengembalikan `Result`. Nilai suksesnya
adalah handle join bertipe milik eksekutor aktif. Setiap galat memiliki future masukan.
`NoActiveExecutor` melaporkan tidak adanya eksekutor, `ScopedEnvironment` melaporkan
lingkungan pinjaman yang aktif secara eksplisit, dan `UnsupportedConfiguration` melaporkan penimpaan
yang tidak dapat dipertahankan eksekutor di antara poll. Lihat [bidang lingkungan dan semantik fork](/id/docs/architecture/execution-environment).

## Konfigurasi runtime {#runtime-configuration}

`with_runtime<R, F>(operation)` menginisialisasi profil `R: RuntimeConfig`, memasuki
bingkai `RUNTIME_SCOPE_SLOT`, membangun `ExecutionEnv` yang dikonfigurasi dengan handle
pinjaman ke alokator profil (ditambah eksekutor dan driver I/O saat fitur
`async` / `io` aktif), serta meminjamkan `(&R, &mut ExecutionEnv)` ke
callback sinkron. Penjaga afinitas internal `RuntimeOwner<R>` menjamin
`profile.shutdown()` berjalan satu kali setelah callback dan lingkungannya selesai,
baik saat kembali normal maupun saat unwind di interpreter. `run` dan `run_operation`
membuat cakupan tanpa menginisialisasi profil kustom.

Profil host (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) mendukung
`RuntimeAllocator` mereka dengan `TieredAllocator` atau `SimpleAllocator` (berpasangan dengan
pelacakan lease lokal thread `ProfileTls` di macOS); `EmbeddedRuntime` menggunakan
`StackAllocator<4096>` inline dengan `NoopExecutor` dan `NoopDriver`.

`core.runtime.config.RuntimeConfig` mengasosiasikan setiap profil dengan sebuah alokator,
sebuah eksekutor, dan sebuah driver I/O. Setiap eksekutor memiliki siklus hidup. Kode yang generik terhadap
`RuntimeExecutor` dapat memeriksa jumlah tugasnya dan mematikannya. Misalnya,
profil sinkron tidak memiliki pekerjaan asinkron yang terjadwal.

Sebuah profil meminjamkan layanannya sendiri melalui `allocator_ref()`, `executor_handle()`,
dan `io_driver_ref()`. Mount `RuntimeConfig` untuk memanggilnya. Metode-metode ini adalah
bagian dari protokol di setiap profil, bahkan ketika aplikasi tidak mengaktifkan
fitur paket apa pun. Profil kustom mengimplementasikan ketiga pengakses tersebut.
Profil sinkron dapat mengembalikan `NoopExecutor` dan profil terbenam dapat
mengembalikan `NoopDriver`. Layanan konkret menentukan operasi mana yang berfungsi.

Untuk menyiapkan permintaan, mount `IoOp` dari `core.runtime.config` (driver
mengimplementasikan `RuntimeIoDriver`, menghasilkan `IoCompletion`, dan melaporkan
kegagalan melalui `RuntimeIoError`).
Setiap varian mengekspos bidang yang diperlukan untuk membangunnya. `Read` dan `Write`
menerima deskriptor, buffer pinjaman, dan offset. `Connect` menerima
deskriptor dan alamat soket pinjaman. `Accept` dan `Close` menerima
deskriptor. Membangun permintaan tidak melakukan I/O.

Driver profil penuh menjalankan operasi selama `submit` dan dapat
memblokir pemanggil. Pengiriman yang berhasil mengembalikan `IoHandle` buram.
Teruskan ke `wait` pada driver yang sama untuk mengonsumsi hasilnya satu kali. Sebuah
operasi dapat gagal bahkan ketika pengiriman berhasil.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Memilih profil runtime {#choosing-a-runtime-profile}

Konfigurasi baku untuk macOS dan Linux pada x86-64 atau ARM64, serta
Windows pada x86-64, mengaktifkan `runtime = "full"`. Pengaturan runtime eksplisit
menggantikan baku tersebut. Profil yang digunakan untuk menyiapkan pustaka menentukan
deklarasi apa yang dikandung arsipnya. Arsip yang dikurangi tidak dapat menyediakan
`FullRuntime` ke aplikasi yang memintanya.

Profil `full` dan `single_thread` mengekspos `core.runtime.task_queue`.
Pemilik `WorkDeque` mengambil tugas terbaru. Pencuri mengambil yang terlama.
Ring yang sibuk memberikan `StealResult.Retry` ke `steal()`. Operasi yang menunggu
mutex ring mencakup `push`, `pop`, `try_pop`, dan `steal_retry`.
Eksekutor menggunakan antrean terpisah untuk tugas terjadwal.

Driver I/O platform pada `full`, `single_thread`, dan `no_async` menjalankan
operasi selama `submit`. Pengiriman dapat memblokir. Driver mengantrekan
hasilnya dan melepaskan buffer pinjaman pemanggil sebelum kembali.
Pembacaan dan penulisan dapat selesai sebagian, dengan maksimal 4096 byte per
pengiriman. Konsumsi setiap hasil satu kali dengan `wait(handle)` atau `poll`.
Handle yang hilang memberikan `WouldBlock` selama driver terbuka.

`FullRuntime` dan `SingleThreadRuntime` menggunakan `ProfileExecutor`. Kontrak
`AsyncExecutor`-nya menambahkan dua operasi. `block_on(future)` mengembalikan
`Output` terkait milik future konkret. `spawn(future)` mengembalikan
`JoinHandle<F.Output>` dan mensyaratkan future maupun keluarannya memenuhi
`Send`. Kode yang memerlukan salah satu operasi tersebut dapat mendeklarasikan batasan `AsyncExecutor`.

## Mengonfigurasi pekerja asinkron {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` menimpa jumlah pekerja profil.
Nol menjaga polling tetap pada thread pemanggil. Nilai positif meminta
sebanyak itu pekerja. Nilai negatif mengembalikan galat.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Teruskan konfigurasi yang tervalidasi ke `AsyncRuntime.with_config`. Profil penuh
meminta jumlah CPU logis host. Profil single-thread
mengatur jumlah ke nol dan menonaktifkan pencurian kerja.

## Metrik runtime dan tolok ukur — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` juga mendefinisikan fasad metrik `Runtime` yang ringan dan
perangkat tolok ukur bawaan yang digunakan oleh fungsi `@bench`:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

Metode fasad `Runtime` adalah pengakses placeholder yang melaporkan `0`
(`current_epoch`, `memory_usage`, `allocation_count`) atau melakukan pemanggilan no-op
(`advance_epoch`, `validate_all`).

Untuk pewaktuan berbasis iterasi, `core.runtime` menyediakan `Bencher` (`new`, `iter`,
`ns_per_iter`, `elapsed`, `with_iterations`), pembantu `benchmark(name, f) -> BenchmarkResult`,
`BenchmarkResult` (`name`, `ns_per_iter`, `iterations`, `total_ns`),
dan konteks `Benchmark` (`new`, `run`, `report`).

`core.runtime` juga mengekspor ulang intrinsik runtime tingkat rendah dari
`core.intrinsics` untuk pengkabelan eksekutor dan supervisor: `global_allocator`,
`default_executor`, `default_io_driver`, `middleware_chain_empty`,
`single_thread_block_on`, `exec_with_recovery`, `spawn_supervised`,
`supervisor_log_escalation`, dan `supervisor_set_parent`.

## Supervisi — `runtime.supervisor` {#supervision-runtime-supervisor}

Supervisi bergaya Erlang/OTP atas tugas asinkron. Seorang supervisor memiliki
sekumpulan anak; setiap anak memiliki `ChildSpec` yang mendeklarasikan cara
supervisor bereaksi ketika anak tersebut gagal.

### Tipe utama {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // restart only the failing child
    | OneForAll          // restart every child on any failure
    | RestForOne;        // restart the failing child and its successors

// NOT `RestartStrategy` — that name belongs to a different type in
// `runtime.env`. The supervisor's is prefixed.
public type SupervisorRestartStrategy is
    | Permanent          // always restart
    | Transient          // restart on abnormal exit only
    | Temporary;         // never restart

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // operator-initiated restart
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// A tracker, not a pair of settings: the counters are atomic and live
// in the type, so a supervisor reads the window without a lock.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// No `start` factory, no `modules` list, no `ty`, no `significant` —
// a child is named and scheduled, and the work is handed to
// `SupervisorHandle.supervise` rather than stored in the spec.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // higher starts earlier, stops later
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // cancel, wait, then force
    | Brutal   { public timeout_ms: UInt32 }   // force after a minimal timeout
    | Infinite;                                // wait forever
```

`ChildSpec.new(name)` menghasilkan Transient / 5000 ms / 10 kali mulai ulang per 60 dtk /
prioritas 100; `ChildSpec.permanent(name)` hanya berbeda pada strategi
mulai ulangnya. `ShutdownStrategy.graceful()` adalah 5000 ms dan
`ShutdownStrategy.brutal()` adalah 100 ms.

`ChildSpec` dan `SupervisorRestartStrategy` mengimplementasikan `Clone`. Mengkloning spesifikasi anak mempertahankan nama, kebijakan mulai ulang, batas, batas waktu, dan prioritasnya. Sebuah konfigurasi juga dapat menyimpan dan mengkloning spesifikasi anak opsional.

### Membuat supervisor {#creating-a-supervisor}

```verum
// The window lives here as two plain numbers; `RestartIntensity` is the
// runtime tracker the supervisor builds from them. There is no
// `AutoShutdownStrategy`, and the name is a `Text`, not a `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // and the other two
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Teruskan pabrik ke `supervise` agar setiap mulai ulang membuat future baru. Gunakan
`status()` untuk memeriksa jumlah anak yang terdaftar dan yang sedang berjalan. Selama
`shutdown()`, supervisor menutup pendaftaran dan menghentikan anak-anaknya sesuai
urutan prioritas.

`set_parent(&parent)` menyimpan tautan lemah. Pertahankan handle ke induk selama
induk tersebut harus menerima eskalasi. Mencoba menautkan supervisor
ke dirinya sendiri atau ke salah satu turunannya mengembalikan `SupervisorError.InvalidSpec`
dan mempertahankan induknya yang ada.

### Pintasan bawaan {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Eskalasi {#escalation}

Ketika supervisor melampaui `RestartIntensity`, ia melakukan eskalasi ke
supervisor induknya sesuai `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // restart every child of this supervisor
    | EscalateToParent       // the @default arm
    | Terminate              // stop the whole tree
    | LogAndIgnore;          // for non-critical children

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` mengikuti tautan induk yang masih hidup hingga mencapai supervisor
dengan kebijakan lain. Jika supervisor terakhir dalam rantai juga menggunakan
`EscalateToParent`, ia mencatat kegagalan dan mematikan anak-anaknya.
Pesan eskalasi menyertakan kegagalan awal dan ID dari
supervisor yang meneruskannya.

## Pemulihan — `runtime.recovery` {#recovery-runtime-recovery}

Perulangan coba ulang, pemutus sirkuit, backoff, dan jitter. Tersedia pada
setiap profil (termasuk `no_async` — bentuk sinkronnya menggunakan
tipe yang sama).

### Coba ulang {#retry}

Setiap nama dalam modul ini membawa awalan `Recovery` — `BackoffStrategy`
dan `RetryPolicy` tanpa awalan tidak dideklarasikan. Jeda menggunakan milidetik,
bukan `Duration`, dan tidak ada lengan Fibonacci.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // immediate retry

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // multiplier 2
}

// A sum type, not a function type.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // timeouts, connection reset
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // percentage 0-100 of the delay
    | Fixed(UInt64)                    // plus or minus this many ms
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// The config and the policy are two types: the policy carries the
// running state.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // retries recorded; starts at zero
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

Kebijakan coba ulang mengambil kepemilikan pesan yang diteruskan ke `record_retry(message)`.
Pesan terbaru tersedia di `last_error`. Memanggil `reset()` menghapusnya dan
mengatur ulang `current_attempt`. Penghitung seumur hidup `total_retries` dipertahankan.

### Pemutus sirkuit {#circuit-breaker}

```verum
// Three bare variants — the deadline and the trial count are state on
// the breaker, not payload on the state.
public type RecoveryCircuitState is
    | Closed                 // normal
    | Open                   // rejecting
    | HalfOpen;              // testing recovery

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen after this
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* atomic state */ };
public type CircuitBreakerStats is { /* counters */ };
public type CircuitBreakerError<E> is
    | Open                     // the breaker rejected the call; no inner error
    | Failed(E);               // the call ran and failed, carrying E
```

`execute_with_retry` menerima kebijakan mutable dan fungsi tanpa argumen. Setiap
percobaan memanggil fungsi tersebut untuk membuat future baru dengan `Output = Result<T, E>`.
`execute_with_circuit_breaker` menerima pemutus sirkuit bersama dan jenis fungsi
yang sama. Pemutus sirkuit yang terbuka mengembalikan `CircuitBreakerError.Open` sebelum memanggil
fungsi tersebut. Pemanggilan yang gagal mengembalikan `CircuitBreakerError.Failed(error)`, bahkan
ketika predikat yang dikonfigurasi mengecualikan galat tersebut dari penghitung kegagalan.

Kedua fungsi pembantu tersebut dapat mengembalikan referensi yang sudah dipegang oleh pabriknya.
Referen harus bertahan lebih lama daripada hasil yang dikembalikan. Sebuah future dapat menangguhkan eksekusi lalu
mengembalikan referensi tersebut. Mengembalikan referensi ke bidang yang dimiliki oleh
future sementara akan meninggalkan pemanggil dengan referensi menggantung, sehingga
kompilator menolak implementasi tersebut.

### Varian inline {#the-inline-variants}

`InlineCircuitBreaker` dan `InlineRetryPolicy` disimpan berdasarkan nilai untuk
menghindari alokasi heap pada jalur panas; `RecoveryCircuitBreaker` dan
`RecoveryRetryPolicy` di atas ditujukan untuk status berumur panjang yang dibagikan antar
tugas. `RuntimeRecoveryStrategy` memilih di antara keduanya.

## Thread — `runtime.thread` {#threads-runtime-thread}

Thread tingkat OS. Hanya tersedia pada profil yang mendukung threading
(`full`, `no_async`). Ditangguhkan pada `single_thread`, `no_heap`,
`embedded`. Modul ini mendeklarasikan
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
sebagai batas platform yang didukung; FreeBSD dikecualikan pada batas modul
alih-alih jatuh kembali ke implementasi host.

Di macOS, `ThreadId.current()` dan `Thread.current_id()` mengembalikan pengenal
kernel Darwin untuk thread pemanggil. Melakukan yield mempertahankan identitas tersebut.
`Thread.available_parallelism()` melaporkan jumlah prosesor yang tersedia
untuk proses tersebut. `Thread.sleep_ms(n)` dan `Thread.sleep(duration)` menangguhkan
thread pemanggil. Durasi nol atau negatif segera kembali. Penjadwalan
dapat menyebabkan sleep positif berlangsung lebih lama dari yang diminta.

Di macOS native, `Thread.builder().name("sum").spawn(calculate)` memulai
thread yang dapat di-join. Jika `calculate` mengembalikan `19 * 4 - 3`, men-join handle
tersebut mengembalikan `Result.Ok(73)`. Callback harus sinkron dan tidak menangkap
nilai apa pun. Closure dengan lokal yang ditangkap atau ukuran tumpukan yang ditolak menghasilkan
`ThreadError.SpawnFailed` sebelum callback berjalan. Gunakan `ThreadBuilder.spawn`
untuk menangani kegagalan saat memulai. Fungsi praktis `Thread.spawn` melakukan panic saat gagal.
Builder tingkat tinggi mengembalikan `SpawnFailed` di Linux dan Windows native.

Sebuah handle dapat di-join satu kali. Pengenalnya tersedia ketika pekerja
mulai berjalan. Men-join menunggu pekerja selesai dan memindahkan hasilnya ke pemanggil.
Panic di dalam callback menghasilkan `ThreadError.Panicked`. Join native yang gagal
menghasilkan `ThreadError.JoinFailed`. Melepaskan handle yang belum di-join melepaskan (detach)
pekerja tersebut. Hasilnya dibebaskan setelah pekerja selesai.

Interpreter melaporkan operasi tidak didukung untuk `pthread_create`,
`pthread_join`, dan `pthread_detach`, termasuk deklarasi dengan nama tautan
asing eksplisit. Interpreter juga menolak syscall `clone` dan `clone3` Linux mentah.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* private fields */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` merekam hingga 64 bingkai aktif pada thread pemanggil,
dimulai dari pemanggilan terdalam. Interpreter menyediakan nama fungsi dan
lokasi sumber yang tersedia. Bingkainya memiliki pointer instruksi nol.
Bingkai macOS native berisi alamat kembali. Bidang simbol dan sumbernya
kosong. Target native lain dapat mengembalikan jejak kosong.

Gunakan `trace.len()` atau `trace.is_empty()` sebelum mengindeks `trace.frames()`.
Sebagai contoh, `trace.frames()[0].ip` membaca alamat kembali terdalam pada
macOS native. `StackTrace.empty()` membangun jejak kosong pada setiap tingkat.

## Pool pekerja pemblokiran {#blocking-worker-pools}

Gunakan `ThreadPool` untuk pekerjaan pemblokiran dengan argumen bilangan bulat.
Gunakan fungsi bebas atau closure tanpa nilai yang ditangkap. Pengiriman memeriksa
callable tersebut bahkan ketika ia datang melalui fungsi lain. Callback yang
menangkap nilai atau referensi ditolak sebelum pekerjaan masuk ke antrean.

Pool lokal menggunakan kembali pekerjanya. Pool seluruh proses dimulai pada pengiriman
pertamanya. `pool.submit(func, arg)` adalah metode instans sedangkan
`ThreadPool.global_submit(func, arg)` adalah metode **statis** pada `ThreadPool`;
keduanya menerima `fn(Int) -> Int` dan mengembalikan `PoolTaskHandle`, sehingga pekerjaan
dapat dikumpulkan dalam urutan apa pun.

| Metode | Jenis | Tanda tangan |
|---|---|---|
| `ThreadPool.new` | Statis | `fn new(num_workers: Int) -> ThreadPool` (bawaan `4` bila `<= 0`) |
| `ThreadPool.submit` | Instans | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Statis | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Instans | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Statis | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Instans | `fn join(&mut self) -> Int` (idempoten; pemanggilan berikutnya mengembalikan `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

Interpreter mengeksekusi pekerjaan yang dikirim dengan `submit` dan `global_submit` pada thread pemanggil. Di Darwin, pekerja native
mengeksekusi callback pada thread sistem operasi. Target native lain tidak
menyediakan pool ini. Jumlah pekerja positif memilih ukuran pool
lokal. Meneruskan jumlah nol atau negatif memilih empat pekerja.

Untuk pekerjaan yang mempublikasikan penyelesaiannya sendiri, gunakan `pool.dispatch(callback, arg)`
atau `ThreadPool.global_dispatch(callback, arg)`. Keduanya menerima `fn(Int)` dan
mengembalikan `Unit`. Callback pool publik harus selesai tanpa menangguhkan eksekusi.
Di Darwin, dispatch kembali ketika antrean menerima pekerjaan tersebut. Antrean yang penuh
menunggu kapasitas. Interpreter menjalankan callback lokal selama pengiriman
dan mengantrekan callback global bersarang untuk giliran penjadwal berikutnya. Menutup
pool lokal menguras pekerjaan yang telah diterimanya.

Pekerja basis data asinkron dan pemantau sistem berkas masuk melalui
operasi penjadwal terpisah. Interpreter mengantrekan pekerja sebelum
menjalankan instruksi pertamanya dan mempertahankan nilai lokalnya melintasi yield.

Melepaskan pool lokal men-join pekerjanya. Handle penyelesaian dapat bertahan lebih lama daripada
pool tersebut. Pemanggilan `join()` pertamanya mengembalikan hasil callback, dan pemanggilan berikutnya
mengembalikan nol. Melepaskan handle yang belum dikumpulkan menunggu penyelesaian dan membuang
hasilnya.

## Waktu — `runtime.time` {#time-runtime-time}

`runtime.time` adalah ekspor ulang tipis dari deklarasi kanonik yang terhubung
dalam `core.intrinsics.runtime.time` — satu sumber kebenaran
untuk kedua tingkat, mempertahankan satu definisi kanonik alih-alih menggandakan pohon runtime. `Instant`,
`Duration`, dan tipe kalender berada di [`core.time`](/id/docs/stdlib/time), bukan di sini.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — nanodetik monotonik
    realtime_secs,     // fn() -> Int64  — detik Unix
    realtime_nanos,    // fn() -> UInt64 — nanodetik Unix
    num_cpus,          // fn() -> Int    — jumlah CPU logis
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Mount konsumen mempertahankan target terkualifikasi dari setiap ekspor ulang.
`core-tests/runtime/time/` memeriksa `monotonic_nanos` dan `num_cpus` melalui
shim ini agar keduanya mencapai implementasi runtime yang dituju.

## Penyimpanan lokal thread — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` adalah ekspor ulang tipis dari `core.intrinsics.runtime.tls` —
API slot mentah di atas penyimpanan `user_tls_slots` khusus (opcode VBC
`TlsGet` `0xE9` / `TlsSet` `0xEA`, sub-opcode `SyncExtended` `0xF3` `TlsSlot*`
`0x50–0x54`, serta `PushContext` / `PopContext` `0xB3` / `0xB4`;
sistem konteks mengisi slot tinggi terpisah dan tidak dapat bertabrakan).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — balanced pair:
    tls_frame_pop,     // fn()                  — pops the TOP frame
    tls_read_ptr, tls_write_ptr,      // <T> raw offset access
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Perhatikan disiplin bingkainya: `tls_frame_pop()` TIDAK menerima argumen — ia adalah
pop tumpukan seimbang, bukan pemulihan beralamat token.

## Alokator tumpukan / arena / pool — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Alokator dengan latensi deterministik di atas buffer `[Byte; SIZE]` tetap.
Penggunaan UTAMA adalah profil `no_heap` / `embedded` (alokator
EmbeddedRuntime). Modul ini tidak dibatasi cfg; implementasinya yang mandiri
juga tersedia pada runtime penuh
(arena permintaan, pool koneksi). Permukaan API yang sebenarnya:

```verum
public type StackAllocator<const SIZE: Int> is { /* buffer + bump top + watermark */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* chunked */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* freelist */ };
// Presets: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // LIFO only
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // keeps the lifetime watermark
    public fn reset_all(&mut self);   // clears the watermark too
}
```

Ketiga alokator mengimplementasikan `core.mem.allocator.Alloc`. Alokasi tumpukan menyelaraskan alamat yang dikembalikan di dalam buffer pendukung. Sebuah arena berpindah ke potongan (chunk) berikutnya ketika ukuran dan penyelarasan yang diminta tidak muat di potongan saat ini. Sebuah pool melacak blok bebasnya secara terpisah dari isinya, termasuk blok yang lebih kecil daripada satu word mesin. Permintaan yang terlalu besar atau kehabisan ruang mempertahankan alokasi yang masih aktif. Realokasi mempertahankan awalan terinisialisasi yang muat dalam ukuran baru.

Pool ini memiliki ruang untuk satu blok. Alokasi kedua melaporkan kehabisan ruang, dan byte di blok pertama tetap dapat dibaca hingga dibebaskan.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Tipe konkret dan pemanggilan melalui `Alloc` berfungsi dalam VBC yang dikompilasi dari sumber maupun yang disimpan. Memuat metode const-generic melalui arsip pustaka standar memiliki keterbatasan pencarian metode yang terpisah.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` dan `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` membungkus pinjaman
mutable dari `StackAllocator` atau `ArenaAllocator` dan secara otomatis memulihkan
savepoint-nya saat `Drop`. Alias praktisnya mencakup `SmallArena` (4 KiB × 16),
`MediumArena` (16 KiB × 32), dan `ConnectionPool` (`PoolAllocator<1024, 128>`).

Penegakan profil pada waktu kompilasi — seperti menolak `Heap.new(v)` di bawah
`no_heap` — belum diimplementasikan; lihat
[tingkat runtime → profil](/id/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Jembatan konteks — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` menjembatani `CtxGet`, `CtxProvide`,
`CtxEnd`, dan trampolin spawn yang dipancarkan AOT ke penyimpanan slot kanonik di
`core.sys.common` (slot TLS platform di bawah AOT; `ContextStack`
milik interpreter di bawah Tingkat 0).

| Fungsi | Tanda tangan | Perilaku |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Membaca kata slot mentah untuk `slot_id`, atau `0` jika belum disetel atau di luar jangkauan. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Memasang `value` ke slot `slot_id`; panic jika `slot_id` berada di luar `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Mengosongkan slot `slot_id` saat keluar dari cakupan; panic jika `slot_id` berada di luar `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Menghitung slot konteks yang saat ini terisi dalam `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Menyalin `count` entri terkemas 16-byte `(slot_id: Int64, value: Int64)` dari buffer spawn induk ke slot TLS thread anak dengan penjaga null, hitungan negatif, dan luapan. |

## Antrean pencurian kerja dan antrean terbatas — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` menyediakan deque pencurian kerja generik yang dijaga mutex
dan antrean FIFO MPMC terbatas (berbeda dari `ChaseLevDeque` berukuran tetap internal
milik eksekutor). Pemilik mengambil tugas terbarunya (`pop_back`) sementara pencuri
mengambil tugas terlama (`pop_front`).

| Tipe | Metode utama | Semantik |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Hasil dari percobaan pencurian non-pemblokir (`Retry` ketika kunci antrean korban sedang diperebutkan). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Deque sisi pemilik (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Mengimplementasikan `Send` + `Sync` bila `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Handle pencuri yang dapat dikloning. `steal()` melewati ring yang sibuk dengan `Retry`; `steal_retry()` dan `steal_batch()` menunggu kunci. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Kumpulan deque per-pekerja dengan pencurian rekan round-robin yang memajukan `start_index` saat berhasil. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | FIFO MPMC terbatas (kapasitas dibulatkan ke atas ke pangkat dua, minimum 2). Antrean penuh mengembalikan `Result.Err(value)` tanpa menjatuhkan item. |

## Konkurensi bertipe — `core.concurrency` {#typed-concurrency-core-concurrency}

Untuk model konkurensi bertipe tingkat lebih tinggi di luar `core.async` dan
`core.sync`, lihat **[`core.concurrency`](/id/docs/stdlib/concurrency)**:

- `core.concurrency.process` — aljabar proses Hoare-CSP dan π-kalkulus
  di mana proses konkuren tersusun melalui kanal bertipe.
- `core.concurrency.session` — protokol kanal bertipe-sesi Honda-Vasconcelos-Kubo
  (`Send`, `Recv`, `End`) yang diperiksa pada waktu kompilasi untuk
  mencegah ketidakcocokan protokol dan kebuntuan (deadlock).

Untuk eksekusi proses anak OS (`Command`, `Child`, `ExitStatus`,
`Stdio`), lihat **[`core.io`](/id/docs/stdlib/io)** (`core.io.process`).
Untuk kendali terminal dan TTY, lihat **[`core.term`](/id/docs/stdlib/term)**.

## Lihat juga {#see-also}

- **[arsitektur → lingkungan eksekusi](/id/docs/architecture/execution-environment)**
  — tata letak θ+ lengkap dan siklus hidupnya.
- **[arsitektur → tingkat runtime](/id/docs/architecture/runtime-tiers)**
  — mode eksekusi, tingkat keamanan CBGR, dan enam profil runtime.
- **[stdlib → asinkron](/id/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, kanal, aliran.
- **[stdlib → konkurensi](/id/docs/stdlib/concurrency)** — aljabar proses
  π-kalkulus dan protokol bertipe-sesi.
- **[stdlib → io](/id/docs/stdlib/io)** — berkas, aliran, dan proses anak (`core.io.process`).
- **[stdlib → sinkronisasi](/id/docs/stdlib/sync)** — mutex, rwlock,
  atomik, penghalang.
- **[stdlib → term](/id/docs/stdlib/term)** — gaya terminal, tata letak, dan primitif TTY.
- **[bahasa → asinkron & konkurensi](/id/docs/language/async-concurrency)**
  — konstruksi bahasa yang berhadapan dengan pengguna.
- **[bahasa → penanganan galat](/id/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
