---
sidebar_position: 15
title: "Lingkungan Eksekusi (θ+)"
description: "Bagaimana memori, kapabilitas, pemulihan kesalahan, dan konkurensi menyatu dalam satu struktur runtime — bagian dalam runtime Verum, didokumentasikan berdasarkan implementasi."
locale: "id"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/id/docs/architecture/execution-environment"
---

# Lingkungan Eksekusi Terpadu (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` menyimpan pengaturan memori, pengikatan kapabilitas,
status pemulihan, dan identitas tugas dari lingkungan eksekusi yang dibuat
secara eksplisit. `ExecutionEnv.new()` membuat akar mandiri. `core.runtime.run`
memasok akar baru ke callback sinkron sebagai `&mut ExecutionEnv`. Pertahankan
peminjaman di dalam callback. `fork()` membuat anak dengan identitasnya sendiri
dan tautan ke ID induk.

## Mulai cepat {#quick-start}

Sediakan nilai konteks eksplisit dan baca melintasi batas pemanggilan untuk melihat model dependensi lingkungan eksekusi Verum beraksi:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Bidang lingkungan {#environment-fields}

| Bagian | Isi |
| --- | --- |
| Header | ID lingkungan, waktu pembuatan, ID induk, flag |
| `MemoryContext` | Tingkat CBGR, alokator, pelacak generasi, status batas kirim |
| `CapabilityContext` | Slot konteks dan pengikatan dinamis |
| `RecoveryContext` | Supervisor, pemutus sirkuit, kebijakan percobaan ulang, penangan tertunda |
| `ConcurrencyContext` | Penjadwal, penggerak I/O, isolasi, paralelisme, dan identitas tugas |

## Pilar 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Akar mandiri tidak memiliki alokator yang terpasang. Lingkungan yang dikonfigurasi
meminjam alokator dari profil pemiliknya.

### Tingkat keamanan runtime (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` di `core/runtime/env.vr` memilih pengaturan lingkungan
untuk build saat ini: `Tier0_Full` di bawah `@cfg(debug_assertions)`,
`Tier3_Unchecked` di bawah `@cfg(runtime = "embedded")`, dan `Tier1_Epoch`
untuk selainnya.

Tingkat per-referensi yang sebenarnya ditetapkan oleh kompilator adalah
`CbgrTier` tiga varian di `crates/verum_cbgr`; lihat
[tingkat runtime](/id/docs/architecture/runtime-tiers) untuk alasan mengapa
keduanya tidak sejajar. Empat varian di bawah ini adalah enum milik bidang ini sendiri:

| Varian            | Anggaran desain per deref | Jaminan                                      |
|-------------------|---------------------------|----------------------------------------------|
| `Tier0_Full`      | Target < 15 ns            | CBGR penuh: generasi + epoch + batas         |
| `Tier1_Epoch`     | Anggaran ~8 ns            | Hanya generasi + epoch                       |
| `Tier2_Gen`       | Anggaran ~3 ns            | Hanya generasi                               |
| `Tier3_Unchecked` | 0 ns                      | Tanpa pemeriksaan runtime (butuh `unsafe`)   |

Untuk masing-masing referensi, kompilator memilih `CbgrTier` minimum yang dapat
dibuktikannya sahih. Lihat [internal CBGR](/id/docs/architecture/cbgr-internals) untuk
analisis pelolosan (escape analysis) yang menggerakkan pemilihan tersebut.

### Semantik fork (tugas anak) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // fresh generation
        send_boundary:       true,                // marks cross-task
        send_boundary_count: 0,
    }
}
```

Anak mewarisi alokator dan memulai dengan pelacak generasinya sendiri.
Fork menyetel flag `send_boundary`-nya.

Setiap alokasi `Shared<T>` membawa hitungan kuat (strong) dan lemah (weak)
sendiri. Pemilik baru dimulai dengan hitungan kuat satu. Mengklon pemilik
menaikkan hitungan tersebut menjadi dua. Ketika pemilik hasil klon meninggalkan
bloknya, hitungan kembali ke satu.

## Pilar 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Menyediakan dan mengambil nilai {#providing-and-retrieving-a-value}

Buat `CapabilityLoan<T>` dari nilai yang ada dan teruskan referensi ke
pemegang tersebut ke `provide`. Pengikatan mempertahankan pemegang dalam kondisi
dipinjam. Baik pemegang maupun nilainya harus hidup melewati penggunaan terakhir
lingkungan. `get<T>()` mengembalikan `Maybe<&T>` dan memeriksa tipe yang diminta
terhadap tipe yang didaftarkan oleh pemegang. Rekaman berbeda dengan bidang
identik merupakan tipe yang berbeda. Kompilasi native untuk pencarian terperiksa
ini berhenti pada uji tipe runtime. Interpreter mendukungnya dalam bytecode
yang dikompilasi dari sumber maupun yang disimpan.

### Slot bernomor {#numbered-slots}

`set_slot` memasang pemegang bertipe pada indeks eksplisit. `get_slot<T>` memeriksa
batas slot dan tipe yang tercatat. Entri bernomor dan entri dinamis memiliki
peta terpisah. Pencarian dapat mengembalikan `Maybe.None` tanpa mengakses nilai.

### Melakukan fork pada pengikatan {#forking-bindings}

`fork()` menyalin kedua tabel pengikatan. Induk dan anak dapat membaca nilai
yang disediakan yang sama. Mengganti pengikatan anak membiarkan tabel induk
tetap utuh. Pemegang asli harus tetap hidup selama salah satu tabel merujuknya.

## Pilar 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Toleransi kesalahan, terintegrasi dengan pohon supervisi. Detail utamanya
adalah kasus-kasus umum disimpan secara **inline**, bukan di heap:
jalur panas membayar nol alokasi.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 byte {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24 UTF-8 bytes inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // for half-open trial
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Setiap lingkungan memiliki delapan slot `EnvInlineCircuitBreaker` yang ringkas
dan tabel luapan (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Slot ringkas menampung nama layanan hingga 24 byte UTF-8, hitungan kegagalan
16-bit (`<= 65535`) dan percobaan (`<= 65535`), serta cooldown 32-bit dalam
milidetik (`<= 4294967295`). Kebijakan yang lebih lebar, nama yang lebih panjang,
dan entri tambahan meluap ke peta overflow; mendaftarkan ulang layanan inline dengan
parameter di luar batas ringkas menghapus slot inline-nya dan memigrasikannya
ke `overflow`. Layanan didaftarkan dengan `register_circuit_breaker` dan
ditanyakan dengan `get_circuit_breaker`, yang mengembalikan `Maybe.None` untuk
nama yang tidak terdaftar.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 byte {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // used for per-error-type lookup
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Empat slot menampung kebijakan percobaan ulang inline (`EnvInlineRetryPolicy` di dalam
`RecoveryContext` di `core/runtime/env.vr`, menggunakan tata letak di atas dengan
`backoff_strategy`, `jitter_factor`, dan `_padding: [Byte; 12]`;
`core/runtime/recovery.vr` mendefinisikan `InlineRetryPolicy` 32-byte terpisah dengan
`backoff_type`, `jitter_type`, `jitter_value`, dan `_padding: [Byte; 11]`).
Peta `retry_policies_overflow` opsional dimiliki oleh lingkungan tersebut.

### Aturan pewarisan {#inheritance-rules}

Anak mewarisi supervisor dan pengaturan percobaan ulang. Anak memulai dengan
tabel pemutus sirkuit dan tumpukan defer yang kosong. Induk mempertahankan
tabelnya sendiri.

### Penangan tertunda {#deferred-handlers}

`push_defer` mendaftarkan `fn()` pada lingkungan ini. `run_defers()` menghapus
penangan dalam urutan terbalik dari pendaftaran dan memanggil masing-masing
sekali. Tumpukan eksplisit ini dapat digunakan secara independen dari `defer`
leksikal bahasa.

## Pilar 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Lingkungan yang baru dibuat memiliki ID tugasnya sendiri. Fork mencatat
identitas induk, mewarisi layanan yang dikonfigurasi, dan memulai dengan
penyimpanan lokal tugasnya sendiri. Akar mandiri membiarkan eksekutor dan
penggerak I/O kosong.

## Model isolasi {#isolation-models}

`Shared`, `SendOnly`, dan `Full` adalah pengaturan lingkungan. Menyetel
penimpaan isolasi atau prioritas dalam `SupervisorSpawnConfig` mendeskripsikan
anak bercakupan. API pengiriman terpisah mengembalikan future kepada pemanggil
untuk pengaturan yang tidak dapat diterapkan oleh penjadwalnya.

## Profil runtime {#runtime-profiles}

Pustaka standar diorganisasikan di sekitar **enam profil runtime** yang ditandai
dengan `@cfg(runtime = "...")` di seluruh `core/runtime/` dan `core/sys/`. Taksonominya
cocok dengan **[Tingkat dan profil runtime](/id/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Pemilihan profil runtime"}
Keenam profil ini mendefinisikan taksonomi yang dimaksudkan bagi pustaka standar,
dan modul membawa atribut `@cfg(runtime = "...")` yang sesuai. Belum ada flag CLI
atau kunci manifes `[build] runtime` untuk memilih profil, dan penolakan waktu
build terhadap fitur yang tidak didukung (seperti menolak menautkan `Heap<T>` di
bawah `no_heap`) belum diimplementasikan. Prakompilator stdlib mengecualikan profil
`embedded` dan `none` melalui `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` di
`verum_compiler::module_utils`, sementara keempat profil lainnya tetap dikompilasi masuk.
:::

| Profil | Eksekutor | Heap | Thread | Penggerak I/O | Kasus penggunaan |
|---|---|---|---|---|---|
| `full` | Work-stealing | Alokator sistem | Thread OS | `io_uring` / `kqueue` / IOCP | Server, CLI, aplikasi desktop |
| `single_thread` | Kooperatif | Alokator sistem | Hanya saat ini | Reaktor thread tunggal | WASM, peramban, tertanam inti tunggal |
| `no_async` | — | Alokator sistem | Thread OS | POSIX / Windows pemblokir | Perkakas batch, CLI tanpa future |
| `no_heap` | Kooperatif | Hanya stack | Hanya saat ini | Hanya polling | Waktu nyata, kritis-keselamatan |
| `embedded` | — | Hanya stack | Hanya saat ini | Hanya MMIO / register | Mikrokontroler, freestanding |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Hanya stack | Hanya saat ini | Tidak ada | Tanpa runtime sama sekali — `core/sys/no_runtime.vr` |

Di `core/runtime/config.vr`, `FullRuntime`, `SingleThreadRuntime`, dan
`SyncRuntime` mengimplementasikan `RuntimeIoDriver` melalui `PlatformIOEngine` (transfer
pemblokir terbatas selama `submit` dengan penyelesaian antrean pengiriman tunggal
yang dimiliki), sementara `@cfg(any(runtime = "no_heap", runtime = "embedded"))`
memetakan `no_heap` dan `embedded` ke `EmbeddedRuntime` (`StackAllocator<4096>`,
`NoopExecutor`, `NoopDriver`).

## Cakupan dan siklus hidup tugas {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` menguji `ctx_has(RUNTIME_SCOPE_SLOT)` (slot
`12_u8`) untuk melaporkan apakah thread pemanggil berada di dalam cakupan runtime
yang aktif. `run`, `run_operation` (di atas `RuntimeOperation`), dan
`with_runtime<R, F>` memasuki `RuntimeFrame` afine yang mendorong bingkai konteks
lokal-thread dan memasang tokennya di `RUNTIME_SCOPE_SLOT`, mengembalikan
`Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` juga membungkus profil yang diinisialisasi dalam `RuntimeOwner<R>`
afine yang `Drop`-nya menjalankan `profile.shutdown()` setelah callback dan
lingkungan keluar. Cakupan bersarang mendorong bingkai independen dan menerima
lingkungan yang berbeda; saat kembali atau unwind, interpreter memulihkan
slot konteks lokal-thread sebelumnya. Unwind native dapat gagal sebelum mencapai
callback.

Lingkungan diteruskan langsung ke callback bercakupan sebagai `&mut ExecutionEnv`
alih-alih diekspos melalui pencarian global ambien atau fungsi masuk/keluar
terpisah. `ExecutionEnv` mengekspos `id()`, `parent_id()`, `age_nanos()`,
`memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()`, dan `cleanup()` (yang juga dipanggil secara otomatis oleh `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` menerapkan pengikatan bertipe
dan pengaturan lingkungan yang didukung ke anak bercakupan. Lingkungan yang
dikembalikan mempertahankan peminjaman penyedianya dan tetap berada dalam cakupannya.
Pengiriman terpisah menggunakan `AsyncRuntime` aktif dan `JoinHandle` bertipe.
Pengiriman yang ditolak mengembalikan future aslinya melalui `ConfiguredSpawnError`.
Lihat [referensi runtime pustaka standar](/id/docs/stdlib/runtime#execution-environment-runtime-env).

Injeksi dependensi tingkat bahasa dan polling asinkron memiliki API-nya
sendiri. Aplikasi dapat menggunakan pengikatan kapabilitas eksplisit secara
independen dari `provide` dan `using`.

## Bytecode dan batas OS {#zero-ffi-execution-path}

Runtime memodelkan operasi OS melalui **intrinsik VBC dan opcode sistem**
yang didefinisikan di `crates/verum_vbc/src/instruction.rs`. Tabel di bawah
mendeskripsikan batas bytecode; tabel ini tidak dengan sendirinya menetapkan
bagaimana penangan interpreter atau penurunan native mencapai OS.

### Opcode sistem langsung (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Opcode | Nama | Peran |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Syscall Linux mentah: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Petakan wilayah memori (`sys.mmap`) |
| `0xE2` | `Munmap` | Batalkan pemetaan wilayah memori (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Muat atomik (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Simpan atomik (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Compare-and-swap atomik (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Pembatas memori (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Kirimkan operasi I/O ke mesin I/O aktif (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Polling mesin I/O aktif untuk penyelesaian |
| `0xE9` | `TlsGet` | Baca slot penyimpanan lokal-thread |
| `0xEA` | `TlsSet` | Tulis slot penyimpanan lokal-thread |

### Gerbang keluarga sistem diperluas (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Keluarga sistem diperluas menggunakan pengkodean beramplop
`[opcode][sub_op:u8][len:varint][operands...]`:

| Opcode | Gerbang | Enum sub-opcode | Operasi yang dicakup |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Jam monotonik/waktu-nyata/CPU (`clock_gettime`), `nanosleep`, tidur milidetik, `rdtscp` x86_64 |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, environment/argv, operasi slot konteks, penantian kesiapan I/O, introspeksi tingkat, backtrace |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Operasi Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, semafor Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | `futex` / `__ulock_wait` lintas platform, spinlock, park/unpark thread, waitgroup, RMW atomik, pembatas thread/kompilator, operasi slot TLS |

Bytecode cog dan kapabilitas yang dideklarasikan dapat divalidasi secara offline.
Validasi tersebut tidak membuktikan dependensi dari interpreter atau
eksekutable yang dihasilkan. Penangan interpreter host dapat menggunakan pustaka
OS dasar; kode AOT yang dihasilkan harus memenuhi batas target tanpa libc
yang ketat, dan tidak ada tingkat yang boleh menggunakan interlayer C/C++ buatan
proyek untuk operasi Verum. Kedua tingkat harus mengimplementasikan semantik
operasi yang dideklarasikan yang sama. Lihat
[pemeriksaan artefak host dan AOT terpisah](/id/docs/architecture/no-libc-architecture).

## Lihat juga {#see-also}

- **[Tingkat runtime](/id/docs/architecture/runtime-tiers)** — pilihan
  interpreter/AOT dan bagaimana θ+ berinteraksi dengan masing-masingnya.
- **[Asinkron & konkurensi](/id/docs/language/async-concurrency)** —
  penjadwalan dan penggabungan (joining) tingkat bahasa.
- **[Internal CBGR](/id/docs/architecture/cbgr-internals)** —
  semantik MemoryContext.
- **[Sistem konteks](/id/docs/language/context-system)** —
  semantik CapabilityContext.
- **[Penanganan kesalahan](/id/docs/language/error-handling)** —
  semantik RecoveryContext dan pohon supervisi.
- **[stdlib → runtime](/id/docs/stdlib/runtime)** — API yang menghadap
  pengguna (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
