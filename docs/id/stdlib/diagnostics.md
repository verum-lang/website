---
sidebar_position: 3
title: core.diagnostics
description: "Payung introspeksi runtime baca-saja — PanicReport, tampilan alokasi CBGR, ring audit kapabilitas, frame panggilan, dan cuplikan tugas asinkron."
status: partial
status_detail: "core-tests/diagnostics memiliki cakupan interpreter parsial atas PanicReport, komposisi Location, dan pemformatan konteks panik; pembangun runtime async TaskInfo dan MemHeaderView masih dalam pelacakan."
locale: "id"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/id/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` adalah payung observabilitas yang menghadap pengguna di Verum (Ring 4, `language-services`, didefinisikan di `core/diagnostics.vr`). Modul ini menyusun permukaan introspeksi baca-saja dari tiga lapisan yang lebih rendah ke dalam satu target impor yang stabil dan menambahkan `PanicReport` untuk merakit dump panik multi-lapisan:

| Modul sumber | Ring | Permukaan yang diekspor ulang oleh `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, pembantu `record_*`, fungsi commit/kueri/toggle ring |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Lakukan `mount` dari `core.diagnostics` alih-alih menjangkau langsung ke modul lokal-lapisan agar kode aplikasi dan hook panik tetap terisolasi dari perubahan tata letak internal.

## Jaminan desain {#design-guarantees}

- **Cuplikan baca-saja.** Setiap tipe diagnostik adalah cuplikan metadata berdasarkan nilai. Tidak satu pun yang mengekspos status runtime yang dapat dimutasi, kelanjutan tugas mentah, future, atau pointer payload `&unsafe T` yang dapat melewati CBGR atau pembatalan asinkron.
- **Aman lintas thread.** Nilai cuplikan tidak memuat referensi pinjaman ke dalam tumpukan yang panik atau frame eksekutor yang hidup, sehingga laporan dapat melintasi batas thread dan diserialisasi ke dalam log dengan aman.
- **Biaya runtime opsional.** Ekspor ulang tidak memakan biaya apa pun ketika tidak direferensikan, dan ring audit kapabilitas dimulai dalam keadaan nonaktif di balik gerbang atomik (`enable_cap_audit` / `disable_cap_audit`) sehingga jalur panas CBGR mempertahankan anggaran validasinya di bawah 15 ns.

## Memilih primitif diagnostik {#choosing-a-diagnostic-primitive}

| Kebutuhan | Primitif | Catatan |
| --- | --- | --- |
| Merakit dump di lokasi panik yang menggabungkan konteks thread, tugas, dan CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | `Display` satu baris yang ringkas untuk jalur OOM; dump multi-bagian untuk log crash |
| Memeriksa header alokasi CBGR atau jumlah alokasi yang hidup | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Cuplikan baca-saja berdasarkan nilai tanpa mengekspos pointer payload `&unsafe` |
| Mengaudit pemeriksaan kapabilitas CBGR sesuai permintaan | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Nonaktif secara bawaan di balik gerbang atomik agar jalur panas di bawah 15 ns tidak terpengaruh |
| Menangkap frame panggilan dalam urutan terdalam-lebih-dulu | `CallFrame`, `current_call_stack(skip)` | Berikan `1` untuk melewati frame hook panik atau `0` untuk memulai di lokasi penangkapan |
| Mengambil cuplikan metadata tugas eksekutor asinkron | `TaskInfo`, `TaskLifecycleState` | Cuplikan metadata aman lintas thread tanpa meminjam kelanjutan yang hidup |
| Penghitung produksi berkelanjutan, histogram, atau span terdistribusi | [`core.metrics`](/id/docs/stdlib/metrics) / [`core.tracing`](/id/docs/stdlib/tracing) | Gunakan modul telemetri operasional alih-alih cuplikan diagnostik saat crash |

## Mulai cepat {#quick-start}

Bangun `PanicReport` dari `PanicInfo`, lapisi konteks thread, tugas, CBGR, atau tumpukan panggilan apa pun yang tersedia, lalu format baik sebagai entri log satu baris yang ringkas (`Display`) maupun dump multi-bagian (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Ringkasan satu baris melalui Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Dump berindentasi multi-bagian:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` adalah rekaman penyusun payung ini untuk dump di lokasi panik. Hanya `info` yang wajib; setiap bidang lainnya mencerminkan konteks yang mungkin ada atau mungkin tidak ada di lokasi panik (kode sinkron vs. tugas eksekutor vs. pelanggaran pointer CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Bidang | Arti |
| --- | --- |
| `info` | Selalu ada. Pesan panik dan `Location` sumber opsional. |
| `task` | Cuplikan tugas asinkron ketika panik terjadi di dalam tugas yang digerakkan eksekutor dengan diagnostik tugas tersedia. |
| `header` | Cuplikan alokasi CBGR ketika operasi pointer (use-after-free, pelanggaran kapabilitas) memicu panik dan memiliki akses ke `AllocationHeader`. |
| `call_stack` | Frame panggilan dalam urutan terdalam-lebih-dulu (sesuai `current_call_stack`). Kosong jika penelusuran frame tidak tersedia atau dilewati. |
| `thread_name` | Label thread OS jika disetel. `Text` kosong diperlakukan sebagai tanpa nama. |

### Konstruktor, pembangun, dan predikat {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` membuat laporan minimal dengan `task` dan `header` bernilai `Maybe.None`, `call_stack` kosong, dan `thread_name` kosong (semua `has_*()` mengembalikan `false`).
- `with_thread_name("")` membuat `has_thread_name()` tetap mengembalikan `false`.
- `with_call_stack(current_call_stack(1))` melewati frame hook panik itu sendiri; berikan `0` untuk memulai dari panggilan penangkapan.

### Protokol pemformatan {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** merender dump multi-bagian yang diawali dengan `PanicReport at panic site:`, dengan bagian berindentasi dua spasi secara berurutan: `panic`, `at` (ketika `info.location()` adalah `Some`), `thread`, `task` (melalui `TaskInfo.format_panic_context`), `header` (melalui `MemHeaderView.format_panic_context`), dan `call stack` (`#0`, `#1`, …). Karena membangun `Text` yang dimiliki, penangan panik pada jalur OOM sebaiknya memilih `Display` atau pemformat komponen individual.
- **`Display`** memancarkan satu baris yang ramah log: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, dengan mengabaikan segmen opsional mana pun yang tidak ada.
- **`Debug`** memancarkan dump terstruktur multi-baris yang mendelegasikan ke implementasi `Debug` masing-masing komponen yang ada.

## Identitas panik (`PanicInfo` dan `Location`) {#panic-identity-panicinfo-and-location}

Diekspor ulang dari `core.base.panic`:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Tipe / Metode | Tanda Tangan / Perilaku |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Diformat sebagai `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Diformat sebagai `PanicInfo { message: ..., at file:line:column }` (mengabaikan `at` ketika `location` adalah `Maybe.None`). |

## Introspeksi alokasi CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Diekspor ulang dari `core.mem.diagnostics`, `MemHeaderView` menangkap cuplikan berurutan Acquire yang konsisten dari `AllocationHeader` CBGR 32-byte tanpa mengekspos pointer mentah apa pun ke data pengguna.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Item | Tanda Tangan / Perilaku |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — memuat `generation`/`epoch` melalui jalur cepat Acquire dan mengambil cuplikan kapabilitas, bidang tata letak, flag, serta jumlah referensi. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — berjalan mundur `HEADER_SIZE` (32 byte) dari pointer pengguna yang dikelola CBGR. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — mengembalikan `Maybe.None` untuk pointer null; jika tidak, mengambil cuplikan header yang mendukung `ptr`. Titik masuk yang direkomendasikan untuk hook panik. |
| `generation(&self)` / `flags(&self)` | Aksesor yang mengembalikan `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Predikat bit kapabilitas (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (header ditambah byte payload). |
| `format_panic_context(&self)` | Blok header CBGR berindentasi dua spasi untuk dump panik. |
| `Display` / `Debug` | Satu baris `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) dan rincian bidang multi-baris (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — batas enumerasi dengan format stabil. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — batas penghitung alokasi aktif dengan format stabil. |

## Tumpukan panggilan (`CallFrame` dan `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Diekspor ulang dari `core.mem.diagnostics`, `CallFrame` merepresentasikan satu frame berdasarkan nilai dalam tumpukan panggilan dengan urutan terdalam-lebih-dulu:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Item | Tanda Tangan / Perilaku |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — membangun frame tanpa simbolisasi dari alamat kembali mentah atau offset instruksi VBC (`0` dicadangkan sebagai sentinel tanpa frame). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — membangun frame bersimbol. |
| `is_symbolicated(&self)` | Mengembalikan `true` ketika `function` tidak kosong. |
| `Display` / `Debug` | `Display` memformat `function (file:line:column)` ketika bersimbol, atau `<unsymbolicated 0xIP>` jika tidak. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — menangkap frame dalam urutan terdalam-lebih-dulu, melewati `skip` frame teratas. |

:::note{title="Fungsi batas yang masih menunggu produsen runtime"}
`live_allocations()`, `live_allocation_count()`, dan `current_call_stack(skip)` adalah batas API dengan format stabil yang hook runtime sisi produsennya belum disambungkan. Hingga sidecar indeks alokasi global serta penelusur frame VBC Tingkat 0 / DWARF Tingkat 1 tersedia, `live_allocations()` dan `current_call_stack(_)` mengembalikan `List` kosong, dan `live_allocation_count()` mengembalikan `0`. Oleh karena itu, hasil kosong berarti produsen sedang tidak aktif, bukan berarti tidak ada alokasi atau frame sama sekali.
:::

## Ring audit kapabilitas CBGR (`CapEvent` dan `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Jika `MemHeaderView` mengambil cuplikan status alokasi saat ini, ring audit kapabilitas mencatat riwayat terbatas dari transisi status CBGR yang telah dikomit untuk penelusuran forensik atas bug use-after-free, double-revoke, penyempitan kapabilitas, dan penghitungan referensi.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Mengimplementasikan `Display` (nama snake-case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq`, dan `Eq`.

| Varian | Transisi yang dicatat |
| --- | --- |
| `Revoke` | CAS `try_revoke` yang berhasil (generasi dinaikkan; race yang gagal tidak memancarkan apa pun). |
| `Attenuate` | Penyempitan kapabilitas monotonik melalui `attenuate_capabilities`. |
| `RefIncr` | Penambahan jumlah referensi jalur lambat (pinjaman `&checked` tidak memodifikasi `ref_count`). |
| `RefDecr` | Pengurangan jumlah referensi. |
| `GenBump` | `increment_generation` eksplisit saat penggunaan ulang segmen. |
| `EpochAdvance` | Kemajuan epoch global saat generation wraparound (`ptr_id == 0`; delta epoch dibawa dalam bidang `capabilities_before` / `capabilities_after`). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Metode | Tanda Tangan / Perilaku |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — membangun peristiwa yang belum dikomit (`seq == 0`). |
| `sequence(&self)` | Mengembalikan nomor urut monotonik yang ditetapkan ring (`0` sebelum komit). |
| `is_committed(&self)` | Mengembalikan `self.seq != 0`. |
| `bumped_generation(&self)` | Mengembalikan `true` untuk `CapEventKind.Revoke` dan `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Mengembalikan `true` untuk `CapEventKind.Revoke` dan `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Mengembalikan `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Blok peristiwa audit berindentasi dua spasi untuk dump panik. |
| `Display` / `Debug` | Satu baris `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) dan dump multi-baris (`Debug`). |

### Kontrol, perekam, dan pembaca ring buffer {#ring-buffer-controls-recorders-and-readers}

Diekspor ulang dengan nama stabil dari `core.mem.cap_audit_ring`:

| Item | Tanda Tangan | Peran |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Kapasitas slot tetap pangkat-dua dari ring audit global. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Menyimpan-release flag perekaman runtime ke aktif (idempoten). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Menonaktifkan komit baru; peristiwa yang sudah dikomit tetap dapat dibaca. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Pemeriksaan jalur panas relaxed apakah perekaman sedang aktif. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Mengembalikan `0` saat nonaktif; jika aktif, memesan nomor urut monotonik, menerbitkan ke ring slot bebas-kunci, dan mengembalikan urutan yang ditetapkan. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Mengambil cuplikan hingga `n` (dibatasi hingga `CAP_AUDIT_RING_CAPACITY`) peristiwa terbaru yang dikomit dalam urutan `seq` menaik, melewati slot yang sedang sibuk atau tertimpa. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Mengembalikan nomor urut tertinggi yang dipesan sejak proses dimulai. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Mencatat transisi `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Mencatat transisi `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Mencatat transisi `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Mencatat transisi `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Mencatat transisi `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Mencatat transisi `CapEventKind.EpochAdvance` global. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Introspeksi tugas asinkron (`TaskInfo` dan `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Diekspor ulang dari `core.async.diagnostics`, tipe-tipe ini menyediakan proyeksi terhapus-tipe dari status tugas eksekutor yang cocok untuk tabel tugas heterogen dan laporan panik.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Mengimplementasikan `Display` (huruf kecil: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq`, dan `Eq`. `Completed`, `Cancelled`, dan `Failed` adalah status terminal.

### `TaskInfo` {#taskinfo}

Kelima bidang `TaskInfo` bersifat privat; bangun nilai melalui `TaskInfo.new` dan baca bidang melalui getter publik di bawah:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Metode | Tanda Tangan / Perilaku |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Mengembalikan `&TaskId` (panggil `.as_int()` untuk pengidentifikasi tugas numerik). |
| `state(&self)` | Mengembalikan `&TaskLifecycleState` — status siklus hidup tugas saat ini. |
| `name(&self)` | Mengembalikan `&Text` — nama diagnostik tugas (kosong jika tidak bernama). |
| `poll_count(&self)` | Mengembalikan `Int` — jumlah total polling yang telah diselesaikan tugas sejauh ini. |
| `last_error(&self)` | Mengembalikan `&Text` — deskripsi kegagalan terakhir yang tercatat (kosong jika tidak ada). |
| `is_terminal(&self)` | Mengembalikan `true` untuk `Completed`, `Cancelled`, atau `Failed`; `false` untuk `Pending`, `Running`, atau `Parked`. |
| `format_panic_context(&self)` | Blok tugas asinkron berindentasi dua spasi (menyertakan `last_error` bila tidak kosong). |
| `Display` / `Debug` | Satu baris `task[id=...,state=...,polls=...,name=...]` (`Display`) dan dump terstruktur multi-baris (`Debug`). |

## Status kesesuaian {#conformance-status}

| Modul | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — mencakup `PanicReport.from_info`, `with_thread_name`, predikat `has_*`, `format_panic_context`, `Display`/`Debug`, serta komposisi `Location` pada interpreter. Jalur integrasi `with_task`, `with_header`, dan `with_call_stack` langsung, pengujian payung audit kapabilitas, serta paritas AOT native masih terbuka. |

Lihat [konvensi status](/id/docs/stdlib/status-convention) untuk definisi label.

## Dokumentasi terkait {#related-documentation}

- [`core.mem`](/id/docs/stdlib/mem) — alokator CBGR, `AllocationHeader`, dan mask kapabilitas.
- [`core.async`](/id/docs/stdlib/async) — tugas, eksekutor, nursery, dan pembatalan.
- [`core.tracing`](/id/docs/stdlib/tracing) — penelusuran terdistribusi yang kompatibel dengan OpenTelemetry.
- [`core.metrics`](/id/docs/stdlib/metrics) — penghitung, gauge, dan histogram yang kompatibel dengan Prometheus.
- [Diagnostik crash](/id/docs/tooling/diagnostics) — laporan crash tingkat toolchain dan `verum diagnose`.
