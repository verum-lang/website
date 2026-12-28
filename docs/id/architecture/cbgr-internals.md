---
sidebar_position: 5
title: Internal CBGR
description: "Dokumentasi Verum: Internal CBGR."
locale: "id"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "57fbb3b370d8b80d"
slug: "/id/docs/architecture/cbgr-internals"
---

# Internal CBGR {#cbgr-internals}

Halaman ini membahas tata letak runtime, urutan validasi, dan
analisis promosi waktu kompilasi di balik CBGR (referensi
generasional berbasis kapabilitas). Untuk model yang dihadapi pengguna,
lihat [Bahasa → CBGR](/id/docs/language/cbgr).

## Mulai cepat {#quick-start}

Teruskan peminjaman bersama terkelola (`&SlotCounter`) dan peminjaman dapat-diubah (`&mut SlotCounter`) melintasi batas fungsi untuk mengamati semantik referensi CBGR secara langsung:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Struktur data {#data-structures}

### AllocationHeader {#allocationheader}

32 byte, disisipkan tepat sebelum setiap muatan heap yang dilacak
CBGR, disejajarkan ke 32 byte (**setengah dari baris cache 64 byte**
pada x86_64 dan aarch64). Baik interpreter Tingkat 0 maupun runtime AOT
Tingkat 1 berbagi tata letak kanonis tunggal ini, yang dideklarasikan
di `core/mem/header.vr` dan dikunci oleh konstanta offset
`ALLOCATION_HEADER_*` di `crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Offset  0 (4 B) — ukuran muatan dalam byte (tidak termasuk header)
    alignment: UInt16,       // Offset  4 (2 B) — perataan pengguna yang diminta (divalidasi ≤ 4096)
    base_offset: UInt16,     // Offset  6 (2 B) — alamat header − dasar malloc (kelonggaran depan)
    generation: UInt32,      // Offset  8 (4 B) — penghitung generasi CBGR (atomik)
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — terkemas: epoch (16 bit rendah) + kapabilitas (16 bit tinggi)
    type_id: UInt32,         // Offset 16 (4 B) — pengenal tipe runtime
    flags: UInt32,           // Offset 20 (4 B) — penanda status alokasi
    ref_count: UInt32,       // Offset 24 (4 B) — penghitung referensi atomik (dimulai dari 1)
    total: UInt32,           // Offset 28 (4 B) — rentang malloc penuh (kelonggaran depan + 32 + ukuran pengguna)
};
```

`generation` (offset 8) dan `epoch_and_caps` (offset 12) terletak
bersebelahan pada batas 8 byte sehingga `load_generation_epoch_combined()`
dapat membaca keduanya dalam satu pemuatan atomik `Acquire` 64-bit
pada jalur cepat. Dealokasi dan pencabutan memperbarui header dengan
pengurutan `Release`/`AcqRel` sehingga visibilitas pembaca dijamin
tanpa *fence* penuh tambahan.

### ThinRef\<T\> {#thinref}

16 byte (muat dalam dua register 64-bit). Digunakan untuk `T`
berukuran tetap (*sized*) pada Tingkat 0 (`&T`) dan Tingkat 1
(`&checked T`); Tingkat 2 (`&unsafe T`) diturunkan menjadi pointer
mentah 8 byte.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Offset  0 (8 B) — pointer ke muatan pengguna (header di ptr - 32)
    generation: UInt32,      // Offset  8 (4 B) — penghitung generasi yang diharapkan
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — kapabilitas (bit 0–15) + epoch (bit 16–31)
};
```

### FatRef\<T\> {#fatref}

32 byte (setengah dari baris cache 64 byte). Digunakan saat `T` tidak
berukuran tetap (*unsized*) (irisan/*slice*, objek protokol `dyn`) atau
untuk tampilan sub-irisan yang membawa offset byte dari alokasi dasar.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Offset  0 (8 B) — pointer ke muatan pengguna
    generation: UInt32,        // Offset  8 (4 B) — penghitung generasi yang diharapkan
    epoch_and_caps: UInt32,    // Offset 12 (4 B) — kapabilitas (bit 0–15) + epoch (bit 16–31)
    metadata: Int,             // Offset 16 (8 B) — panjang irisan atau pointer vtable dyn
    offset_from_base: UInt32,  // Offset 24 (4 B) — offset byte dari alokasi dasar (untuk sub-irisan)
    reserved: UInt32,          // Offset 28 (4 B) — format penyimpanan irisan (0 = slot nilai, 1/2/4/8 = int terkemas, 0x84/0x88 = float terkemas)
};
```

## Urutan pemeriksaan {#check-sequence}

Karena muatan pengguna dimulai 32 byte setelah `AllocationHeader`
(`HEADER_SIZE = 32`) dan `generation` berada pada offset `+8` di dalam
header, `header.generation` berada di **`user_ptr - 24`** (`-32 + 8`).

```verum
// Pemeriksaan jalur cepat konseptual yang cocok dengan core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

Pada x86_64, jalur cepat pemeriksaan generasi diturunkan menjadi:

```asm
    mov    rax, [rdi]                 ; muat r.ptr (muatan pengguna, 32 byte setelah AllocationHeader)
    mov    ecx, [rax - 24]            ; muat header.generation (offset +8 di dalam header 32-byte)
    cmp    ecx, [rdi + 8]             ; bandingkan dengan r.generation
    jne    .uaf_handler
    ret
```

Jalur cepat validasi CBGR menargetkan **anggaran desain `< 15 ns`**
per dereferensi Tingkat 0 (dan overhead pemeriksaan `0 ns` untuk Tingkat 1
`&checked T` serta Tingkat 2 `&unsafe T` di bawah AOT).

## Alokator {#allocator}

Lapisan memori pustaka standar (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) mengikuti desain
heap tersegmentasi bergaya Mimalloc:

- **Segmen** (`MemSegment`): wilayah memori virtual 32 MiB yang dibagi
  menjadi irisan 64 KiB, di-*commit* secara malas (*lazily committed*).
- **Halaman** (*Page*): halaman *slab* 64 KiB di dalam segmen; setiap
  halaman melayani satu kelas ukuran.
- **Kelas ukuran** (`core/mem/size_class.vr`): 73 *bin* (`BIN_COUNT = 73`)
  berjarak ~12,5% dari 8 byte hingga 5 MiB, dengan *bin* 73 menangani
  alokasi langsung berukuran sangat besar.
- **Heap lokal per utas** (`AllocatorLocalHeap`): cache lokal-utas untuk
  alokasi jalur cepat bebas-kunci dan pengurasan pembebasan jarak jauh.

Membebaskan objek:
1. Secara atomik mencabut `header.generation` (menaikkannya dan
   menangani *wraparound* melalui pemajuan *epoch*).
2. Mengoordinasikan penarikan (*retirement*) melalui `core/mem/hazard.vr`:
   - `Heap<T>.drop` memeriksa predikat jalur cepat `hazard_domain_active()`
     (`TABLE != 0`). Ketika tidak ada utas yang menerbitkan *hazard pointer*,
     ia menjalankan `@intrinsic("heap_slot_drop", self.ptr)` dan `cbgr_dealloc`
     secara langsung; ketika domain aktif, ia mendelegasikan ke
     `retire_cbgr_with_drop(ptr, drop_fn)`, yang mencabut generasi
     (`cbgr_invalidate`, `SeqCst`) serta menunda penghancuran muatan dan
     dealokasi fisik selama masih ada `HazardGuard` / `ThinRefGuard<T>`
     aktif yang melindungi `ptr`.
   - `cbgr_dealloc` merutekan melalui `retire_cbgr_raw(ptr)`, yang
     langsung menuju jalur cepat ke `cbgr_deallocate` saat tidak ada
     domain *hazard* yang aktif, dan jika tidak, mencabut generasi
     (`cbgr_invalidate`) serta menunda dealokasi fisik selama `ptr`
     dilindungi *hazard*.
   - Jika pengalokasian `RetiredNode` gagal karena kehabisan memori (OOM)
     saat `ptr` dilindungi, baik `retire_cbgr_raw` maupun
     `retire_cbgr_with_drop` menjaga alokasi tetap dicabut dan dibiarkan
     bocor alih-alih melakukan *unwind* keluar dari `Drop` atau
     membebaskan blok yang dilindungi.

Domain *hazard* tingkat proses (`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`)
memelihara hingga `MAX_THREADS = 256` baris utas yang disejajarkan ke
baris cache dengan masing-masing `HAZARD_POINTERS_PER_THREAD = 8` slot
pointer atomik, ditambah daftar penarikan bebas-kunci yang dipindai
secara berkelompok pada `RETIRED_THRESHOLD = 64` (atau sesuai permintaan
melalui `force_reclaim_all()` dan `cleanup_thread_hazards()`). Pembaca
dapat secara eksplisit menerbitkan alokasi CBGR melalui `acquire_hazard`,
memeriksa ulang sumbernya, dan mempertahankan `affine` `HazardGuard`
(`ptr`, `is_protecting`, `release`, `release_in_place`, `Drop`) hingga
akses terakhir; pemilik yang menghapus alokasi dari publikasi bersama
meneruskannya ke `retire_hazard(ptr, size)`. Pembaca yang dilindungi dan
pemilik yang menarik alokasi harus berpartisipasi dalam protokol ini.

Dereferensi terperiksa melalui `ThinRef<T>.try_deref` dan `deref_thin`
menerbitkan *hazard pointer* `SeqCst` sebelum menjalankan validasi
generasi dan *epoch* penuh pada semua tingkat eksekusi (termasuk AOT)
serta mengembalikan `affine` `ThinRefGuard<T>` berlingkup
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release`, dan `Drop`).
Menjatuhkan (*dropping*) `ThinRefGuard<T>` memanggil
`HazardGuard.release_in_place()`, yang mengosongkan slot *hazard*
(`SeqCst`) dan menjalankan `force_reclaim_all()` setiap kali
`RETIRED_COUNT != 0` sehingga penghancuran muatan yang tertunda dan
pelepasan fisik direklamasi secara deterministik saat penjaga pelindung
terakhir dilepaskan, sementara peminjaman turunan tetap terikat secara
statis ke cakupan penjaga tersebut.

## Wraparound generasi {#generation-wraparound}

Generasi berukuran 32-bit (`GEN_INITIAL = 1` hingga
`GEN_MAX = 0xFFFF_FFFE`, mencadangkan `0` untuk `GEN_UNALLOCATED`), yang
dapat mengalami *wraparound* setelah ~4,29 miliar alokasi pada slot yang
sama.

**Solusi**: *epoch* 16-bit (`UInt16`), disimpan di 16 bit rendah dari
`AllocationHeader.epoch_and_caps` (offset 12) dan dicerminkan di 16 bit
atas dari `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`. Ketika
`AllocationHeader.increment_generation` mencapai `GEN_MAX`, ia:

1. Menaikkan *epoch* 16-bit secara atomik melalui loop CAS pada
   `epoch_and_caps` (mempertahankan masker kapabilitas 16-bit atas dan
   melakukan *panic* pada *overflow* `UInt16` di `0xFFFF` alih-alih
   melakukan *wrap* secara diam-diam dan menciptakan *aliasing* ABA).
2. Mengatur ulang `generation` kembali ke `GEN_INITIAL` melalui CAS.
3. Memberi tahu pengelola *epoch* global (`core.mem.epoch.notify_generation_wraparound` di `core/mem/epoch.vr`).

Setiap referensi kedaluwarsa yang membawa *epoch* sebelumnya akan gagal
validasi pada dereferensi berikutnya meskipun penghitung generasi 32-bit
mencapai nilai yang sama lagi.

## Bit kapabilitas {#capability-bits}

8 bit rendah dari bidang `capabilities` 16-bit (16 bit atas dari
`AllocationHeader.epoch_and_caps`, 16 bit bawah dari
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) menyandikan
himpunan kapabilitas memori yang dilemahkan secara monoton
(`MemCapability` di `core/mem/capability.vr`):

| Bit | Nama | Arti |
|-----|------|------|
| 0 | `CAP_READ` | pembacaan diizinkan (selalu disetel untuk referensi aktif) |
| 1 | `CAP_WRITE` | penulisan diizinkan |
| 2 | `CAP_EXECUTE` | target dapat dipanggil (pointer fungsi) |
| 3 | `CAP_DELEGATE` | referensi dapat membuat sub-referensi |
| 4 | `CAP_REVOKE` | pemegang dapat mencabut salinan yang beredar |
| 5 | `CAP_BORROWED` | ini adalah peminjaman, bukan pemilik |
| 6 | `CAP_MUTABLE` | semantik `&mut` (akses eksklusif) |
| 7 | `CAP_NO_ESCAPE` | petunjuk optimasi: tidak dapat lolos dari fungsi |

**Atenuasi monoton**: kapabilitas hanya dapat *dihapus* saat referensi
diteruskan — transformasi `Database.readonly()` menghapus `CAP_WRITE`
sekali dan hasilnya tidak akan pernah bisa mendapatkannya kembali.
Kompilator menegakkan hal ini di setiap titik konversi, dan atenuasi
header runtime (`AllocationHeader.attenuate_capabilities`) menerapkan
masker `fetch_and` atomik sehingga utas konkuren tidak dapat memulihkan
bit yang telah dihapus.

Pengiriman yang dijaga penulisan memeriksa bit yang diperlukan:

```verum
assert(has_capability(caps, CAP_WRITE));
```

Pemeriksaan ini diturunkan menjadi satu operasi bitwise AND dan
percabangan kondisional.

## Rangkaian analisis waktu kompilasi {#compile-time-analysis-suite}

Keputusan tingkat yang memungkinkan kompilator memancarkan `&checked T`
alih-alih Tingkat 0 `&T` bawaan berasal dari serangkaian analisis di
`verum_cbgr`:

| Modul | Peran |
|-------|-------|
| `tier_analysis.rs`          | API terpadu — menggabungkan hasil di bawah ini menjadi keputusan tingkat per referensi |
| `escape_analysis.rs`        | aliran data maju (*forward dataflow*); empat status: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | menyempurnakan `Escapes` dengan data asal (*provenance*) untuk keputusan SBGL |
| `ownership_analysis.rs`     | melacak pemindahan/peminjaman/konsumsi per referensi |
| `concurrency_analysis.rs`   | deteksi *data-race* yang digerakkan oleh `Send`/`Sync` |
| `lifetime_analysis.rs`      | pemeriksaan peminjaman klasik |
| `nll_analysis.rs`           | masa pakai non-leksikal (inferensi wilayah berbutir halus) |
| `polonius_analysis.rs`      | pelacakan asal bergaya Polonius untuk kasus sulit |
| `dominance_analysis.rs`     | promosi berbasis dominator |
| `points_to_analysis.rs`     | graf *points-to* bergaya Andersen |
| `smt_alias_verification.rs` | pembuktian alias didukung SMT ketika analisis lain tidak konklusif |

Pipeline mengarahkan referensi melalui setiap analisis, menghasilkan
`TierAnalysisResult` yang mencatat keputusan per `RefId` beserta
statistik yang digunakan untuk laporan distribusi tingkat pengoptimal.

### Aturan promosi {#promotion-rule}

Hanya referensi yang diklasifikasikan sebagai `NoEscape` yang memenuhi
syarat untuk promosi SBGL (*stack-backed generation-less* / tanpa
generasi berbasis tumpukan). `MayEscape` dan `Escapes` tetap berada di
Tingkat 0. Ketika analisis sintaktik murni tidak konklusif,
`smt_alias_verification.rs` menanyakan pemecah SMT apakah dua
referensi dapat saling mengalias — apa pun yang kurang dari bukti
non-aliasing akan kembali ke Tingkat 0.

## Anggaran latensi {#latency-budgets}

CBGR direkayasa berdasarkan anggaran latensi dan memori yang ketat bagi
pengguna:

| Operasi | Anggaran desain | Catatan |
|---------|-----------------|---------|
| Pemeriksaan deref Tingkat 0 `&T` | `< 15 ns` | Muat-bandingkan-cabang tunggal terhadap `header.generation` di `[ptr - 24]` (atau pemuatan 64-bit gabungan dari `generation` + `epoch_and_caps`). |
| Deref Tingkat 1 `&checked T` | overhead pemeriksaan `0 ns` | Pemuatan langsung setelah promosi analisis pelolosan (*escape analysis*)/dominansi waktu kompilasi. |
| Deref Tingkat 2 `&unsafe T` | overhead pemeriksaan `0 ns` | Pemuatan pointer mentah 8 byte di dalam `unsafe`. |
| Overhead memori | target `< 5%` | `AllocationHeader` 32-byte (setengah baris cache) + `ThinRef<T>` 16-byte. |
| Jalur cepat alokasi / pembebasan | Bebas-kunci per utas | Dilayani dari halaman 64 KiB `AllocatorLocalHeap` dengan peningkatan atomik `generation` saat pembebasan. |

## Opcode tingkat VBC {#vbc-tier-opcodes}

Setiap tingkat adalah instruksi VBC yang berbeda, sehingga keputusan
tingkat terlihat hingga ke bytecode — baik interpreter Tingkat 0
maupun pipeline penurunan AOT Tingkat 1 membaca opcode yang sama:

| Opcode | Mnemonik | Arti |
|--------|----------|------|
| 0x70 | `Ref`           | Peminjaman tak dapat diubah Tingkat 0 |
| 0x71 | `RefMut`        | Peminjaman dapat diubah Tingkat 0 |
| 0x72 | `Deref`         | deref dengan validasi CBGR |
| 0x73 | `DerefMut`      | deref dapat diubah dengan validasi |
| 0x74 | `ChkRef`        | pemeriksaan validasi eksplisit (penjaga) |
| 0x75 | `RefChecked`    | Tingkat 1 — terbukti aman oleh kompilator, overhead pemeriksaan 0 ns di AOT |
| 0x76 | `RefUnsafe`     | Tingkat 2 — tidak aman, overhead pemeriksaan 0 ns di AOT |
| 0x77 | `DropRef`       | jatuhkan referensi (hanya pembukuan) |
| 0x7A | `RefLocal`      | referensi skalar lokal-tumpukan bertipe (alamat alloca di AOT) |
| 0x7B | `RefObj`        | referensi objek-heap bertipe (terusan pointer di AOT) |
| 0x7C | `RefCheckedMut` | referensi dapat diubah Tingkat 1 |
| 0x7D | `RefUnsafeMut`  | referensi dapat diubah Tingkat 2 |

### Perilaku tingkat di berbagai mode eksekusi {#tier-behaviour-across-execution-modes}

| Mode | Deref Tingkat 0 | Deref Tingkat 1 | Deref Tingkat 2 |
|------|-----------------|-----------------|-----------------|
| Interpreter Tingkat 0 | pemeriksaan penuh | pemeriksaan penuh (keselamatan utama) | pemeriksaan penuh (keselamatan utama) |
| AOT Tingkat 1 (LLVM, debug) | pemeriksaan penuh | pemuatan langsung | pemuatan langsung |
| AOT Tingkat 1 (LLVM, release) | pemeriksaan penuh, dihilangkan bila analisis pelolosan (*escape analysis*) membuktikan aman | pemuatan langsung | pemuatan langsung |

Interpreter secara sengaja memvalidasi *setiap* dereferensi terlepas
dari tingkatnya — ia adalah eksekutor yang aman secara bawaan.
Tingkat 1 dan Tingkat 2 memberikan manfaat penghapusan pemeriksaan
0 ns di bawah LLVM AOT Tingkat 1, tempat pemeriksaan terbukti tidak
diperlukan secara statis. Eksekusi produksi menggunakan dua tingkat
ini (interpreter VBC Tingkat 0 dan LLVM AOT Tingkat 1, dengan MLIR AOT
untuk kernel GPU); titik masuk JIT eksperimental tersedia di
`verum_compiler` dan `verum_codegen::mlir::jit` untuk pengembangan
interaktif, bukan sebagai tingkat produksi.

### Penurunan MLIR {#mlir-lowering}

Dialek MLIR `verum` mencerminkan operasi CBGR VBC (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

Pada penurunan LLVM (`crates/verum_codegen/src/llvm/vbc_lowering.rs`), setiap
`verum_vbc::types::CbgrTier` memetakan ke `RefTier` yang sesuai:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — referensi terkelola; memancarkan validasi
  penuh terhadap kontrak header `core/mem`.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — `&checked T` yang terbukti oleh kompilator;
  menurunkan ke pemuatan langsung tanpa pemeriksaan generasi.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — `&unsafe T` yang dibuktikan oleh pemrogram;
  menurunkan ke pemuatan mentah tanpa pemeriksaan.

## Utas dan konkurensi {#threads-and-concurrency}

CBGR dirancang agar bebas-kunci pada jalur cepat:

- Heap lokal per utas menghindari kontensi.
- Generasi adalah pemuatan atomik (tidak diperlukan *fence* pada
  x86_64 TSO).
- *Hazard pointer* (`core/mem/hazard.vr`) melindungi pembaca konkuren
  dari reklamasi prematur.

Pada arsitektur dengan pengurutan lemah (*weakly-ordered*) (aarch64),
pengurutan `Acquire` saat dereferensi dan pengurutan `Release`/`AcqRel`
saat pembebasan serta pencabutan menyediakan visibilitas lintas-utas
yang diperlukan.

## Tombol konfigurasi analisis {#analysis-configuration-knobs}

CBGR menyediakan permukaan konfigurasi yang seragam di setiap lintasan
(*pass*) analisis statis. **Setiap gerbang yang tercantum di bawah ini
dipatuhi oleh kode konsumen** dan dikunci oleh pengujian unit di dalam
modul penganalisis yang sesuai — kontrak yang dihadapi pengguna adalah
"atur bidangnya, amati perbedaannya".

Konfigurasi-konfigurasi ini berbagi bentuk yang seragam:

* Setiap `*Config` membawa nilai bawaan yang cocok untuk produksi.
* Bila konfigurasi yang sama memiliki beberapa pendirian (agresif vs
  konservatif vs dinonaktifkan), konstruktor pabrik (*factory
  constructor*) mengeksposnya.
* Bila struct hasil ada, ia mencerminkan boolean konfigurasi melalui
  aksesor `*()` sehingga pembangun diagnostik tidak pernah perlu
  membaca ulang status internal penganalisis.
* Bidang ambang batas bergaya `min_confidence` menyaring setiap kelas
  peringatan secara identik (satu lintasan penyaringan per detektor,
  diterapkan secara terpusat).
* Bidang batas atas `max_*` dengan nilai bawaan `0` berarti "tidak
  terbatas"; nilai positif apa pun membatasi biaya analisis dengan
  harga potensi terlewatnya entri pada bagian ekor yang terpotong
  (didokumentasikan secara inline di sumber penganalisis).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `infer_lifetimes` | `true` | Fase 1 (pembuatan masa pakai per referensi). Bila `false`, penganalisis melewati Fase 1 sepenuhnya; fase hilir melihat peta `ref_lifetimes` yang kosong. Digunakan oleh penanam (*embedder*) yang mengimpor ID masa pakai dari IR hulu. |
| `check_outlives` | `true` | Fase 4 (pemecahan batasan). Bila `false`, vektor batasan tetap dimunculkan (pemanggil yang menjalankan pemecahnya sendiri mengonsumsinya), tetapi `violations` tetap kosong dan `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true` | Dimunculkan melalui `LifetimeAnalysisResult.detailed_diagnostics()`. Pembangun diagnostik berkonsultasi dengannya untuk memilih antara perenderan terperinci (detail rentang / wilayah / rantai) dan ringkas (ringkasan satu baris). |
| `max_iterations` | `1000` | Batas atas untuk loop titik-tetap keaktifan (*liveness*). Mencegah CFG patologis menghabiskan waktu analisis tanpa batas. |

### `NllConfig` {#nllconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `two_phase_borrows` | `true` | Dimunculkan melalui `NllAnalysisResult.two_phase_borrows_enabled()`. Pembangun diagnostik berkonsultasi dengan ini saat menjelaskan penolakan peminjaman satu-fase — bila `false`, pesan dapat menyarankan pengaktifan dua-fase sebagai perbaikan; bila `true`, penolakannya bersifat struktural. |
| `polonius_mode` | `false` | Dimunculkan melalui `NllAnalysisResult.polonius_mode()`. Menandai hasil untuk konsumsi pelacakan asal Polonius di hilir. |
| `max_iterations` | `1000` | Batas atas untuk loop titik-tetap keaktifan maupun pemecah batasan. |
| `detailed_diagnostics` | `true` | Dimunculkan melalui `NllAnalysisResult.detailed_diagnostics()` untuk perenderan terperinci vs ringkas. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `track_stack` | `false` | Bila `false`, alokasi `AllocationKind::Stack` dikeluarkan dari analisis (masa pakai tumpukan bersifat struktural, bukan bergaya heap). |
| `track_temporaries` | `false` | Bentuk yang sama seperti `track_stack` untuk `AllocationKind::Temporary` (alokasi hasil ekspresi). Penanam yang perlu melacaknya harus memilih ikut serta (*opt in*). |
| `detect_leaks` | `true` | Lintasan deteksi kebocoran. Bila `false`, daftar peringatan kebocoran kosong terlepas dari status analisis. |
| `min_confidence` | `0.5` | Menyaring setiap kelas peringatan (*double-free*, *use-after-free*, kebocoran) yang nilai `confidence`-nya di bawah ambang batas. |
| `max_blocks` | `0` (tidak terbatas) | Membatasi penelusuran blok CFG di `extract_allocation_sites`. Kompromi: biaya analisis terbatas dengan harga potensi terlewatnya alokasi pada bagian ekor yang terpotong. |

### `PoloniusConfig` {#poloniusconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `max_iterations` | `1000` | Batas atas untuk loop titik-tetap bergaya Datalog di `compute_output_facts`. |
| `location_sensitive` | `true` | Dimunculkan melalui `PoloniusAnalysisResult.is_location_sensitive()`. Pembangun diagnostik berkonsultasi dengan ini saat menjelaskan penolakan pinjaman — bila `false`, pesan dapat menyarankan pengaktifan analisis peka-lokasi sebagai perbaikan; bila `true`, penolakannya bersifat struktural. |
| `check_moves` | `true` | Dimunculkan melalui `PoloniusAnalysisResult.check_moves_enabled()`. Konsumen hilir yang membungkus penganalisis dengan integrasi `MoveTracker` memeriksa penanda ini sebelum berkonsultasi dengan pelacak — `false` menekan kelas kesalahan pemindahan dari permukaan diagnostik. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `enable_interprocedural` | `true` | Analisis pelolosan (*escape analysis*) lintas fungsi. Menonaktifkannya kembali ke hasil konservatif per fungsi. |
| `max_iterations` | `100` | Batas atas untuk loop titik-tetap interprosedural. |

### `AbstractionConfig` (abstraksi predikat peka-jalur) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `max_abstraction_level` | `4` | Membatasi tingkat abstraksi yang diminta oleh `abstract_predicate`. Lebih tinggi → lebih agresif (kurang presisi). |
| `path_threshold` | `50` | `merge_similar_paths` melewati pekerjaan saat jumlah jalur berada di bawah nilai ini. |
| Gerbang ekuivalensi SMT | `true` | Mengaktifkan pemeriksaan ekuivalensi predikat berbasis SMT. Bila `false`, penggabung mengembalikan jawaban konservatif "tidak dapat dibuktikan ekuivalen" tanpa memanggil lapisan SMT (penghitung statistik tetap bertambah). |
| `use_subsumption` | `true` | Menggerbangi pemeriksaan subsumsi predikat berbasis SMT secara simetris. Dimunculkan melalui `subsumption_enabled()`. |
| `use_widening` | `true` | Sakelar utama atas `abstract_level3`. Bila `false`, tingkat-3 kembali ke tingkat-2 (tanpa pelebaran/*widening*) — mempertahankan presisi dengan harga konvergensi lebih lambat pada perulangan bersarang dalam. Dimunculkan melalui `widening_enabled()`. |
| `widening_threshold` | `3` | Saat pelebaran diaktifkan: lebarkan setelah sekian iterasi pada hash predikat yang sama. |
| `max_cache_size` | `10000` | Membatasi cache abstraksi / ekuivalensi / subsumsi untuk membatasi pertumbuhan memori pada eksekusi panjang. |
| `incremental_merging` | `true` | Dimunculkan melalui `incremental_merging_enabled()`. Enumerator eksternal yang menghasilkan daftar jalur berkonsultasi dengan ini untuk memutuskan apakah akan melipat jalur ke penggabung saat dihasilkan (inkremental) atau mengakumulasi daftar penuh dan menggabungkan sekali di akhir. |

### `PromotionConfig` {#promotionconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `enable_promotion` | `true` | Sakelar utama. Bila `false`, setiap referensi jatuh ke `KeepManagedConservative` terlepas dari analisis. |
| `extra_conservative` | `false` | Menambahkan pemeriksaan keselamatan pelintasan `async`/`await` + jalur eksepsi ke putusan promosi. `aggressive()` menghapusnya; `conservative()` menyetelnya. |
| `allow_heap_promotion` | `false` | Bila `false` (bawaan), referensi dengan `is_stack_allocated == false` kembali ke `KeepManagedConservative` meskipun analisis dominansi + pelolosan (*escape analysis*) menyetujuinya. Bawaan yang aman — promosi berakar heap memerlukan analisis keaktifan tambahan yang belum dihasilkan penganalisis untuk referensi tersebut. `PromotionConfig::aggressive()` membaliknya menjadi `true`. |
| `confidence_threshold` | `0.95` | Ambang batas keyakinan informasional yang dicatat pada konfigurasi promosi. |

Konstruktor praktis:

| Konstruktor | Efek |
|-------------|------|
| `default()` | Diaktifkan dengan bawaan heap yang aman (tanpa promosi heap). |
| `aggressive()` | Diaktifkan, mengizinkan promosi heap, ambang batas keyakinan lebih rendah (0.80). |
| `conservative()` | Diaktifkan dengan `extra_conservative` disetel dan ambang batas keyakinan ketat (0.99). |
| `disabled()` | Sakelar utama mati — setiap referensi tetap terkelola. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `detect_data_races` | `true` | Lintasan deteksi *race*. `false` mengembalikan daftar peringatan *data-race* kosong. |
| `detect_deadlocks` | `true` | Deteksi siklus kunci. `false` mengembalikan daftar peringatan *deadlock* kosong. |
| `check_thread_safety` | `true` | Pemindaian permukaan `Send`/`Sync`. |
| `min_confidence` | `0.5` | Menyaring setiap peringatan yang nilai `confidence`-nya di bawah ambang batas. |
| `max_accesses` | `0` (tidak terbatas) | Membatasi daftar akses memori penganalisis. Setelah batas tercapai, `extract_accesses` kembali lebih awal. |

### `EnhancedContextConfig` (analisis peka-konteks) {#enhancedcontextconfig-context-sensitive-analysis}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `flow_sensitive` | `false` | Dimunculkan melalui `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Analisis hilir yang memelihara status per aliran berkonsultasi dengan ini untuk memutuskan apakah akan memasang atau melewati peta status aliran. |
| `adaptive_depth` | `false` | Bila `true`, `with_config` memasang `AdaptiveDepthPolicy::new(default_depth, max_depth)` sehingga slot dependen berperan. Dimunculkan melalui `adaptive_depth_enabled()`. |
| `compression` | `false` | Bila `true`, `with_config` memasang `ContextCompressor` baru jika belum ada yang disetel; kompresor kustom yang sudah ada dipertahankan. Dimunculkan melalui `compression_enabled()`. |
| `default_depth` | `3` | Kedalaman analisis bawaan yang digunakan saat `adaptive_depth == false`. Dimunculkan melalui `default_depth()`. |
| `max_depth` | `10` | Batas atas keras pada kedalaman konteks (pemeriksaan keselamatan). Dimunculkan melalui `max_depth()`. |

Konstruktor praktis `EnhancedContextConfig::all_enabled()` membalik
ketiga boolean menjadi `true` dan mempertahankan nilai bawaan kedalaman
(`3` / `10`). Memanggil `with_config(EnhancedContextConfig::all_enabled())`
pada `ContextSensitiveAnalyzer::new()` yang baru menghasilkan bentuk
efektif yang sama dengan konstruktor `with_all_enhancements()` —
`depth_policy` + kompresor dipasang secara otomatis.

### `ParallelConfig` (analisis paralel peka-konteks) {#parallelconfig-context-sensitive-parallel-analysis}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `threshold` | `10` | `should_parallelize` mengembalikan `true` hanya jika ukuran masukan memenuhi nilai ini. Di bawah ambang batas, `analyze_parallel` berjalan secara berurutan. |
| `max_threads` | `0` (bawaan rayon) | Bila `> 0`, `analyze_parallel` memasang `rayon::ThreadPool` khusus yang dibatasi hingga sebanyak itu pekerja selama durasi pemanggilan. Kegagalan pembuatan pool kembali ke pool global. |
| `work_stealing` | `true` | Pendirian terdokumentasi. Penjadwal dasar Rayon selalu bersifat *work-stealing*; aksesor `work_stealing_enabled()` ada untuk diagnostik yang memunculkan pendirian yang dideklarasikan. |

### `ValueTrackingConfig` (pelacakan nilai konkret untuk penyempurnaan pelolosan) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `enable_constant_propagation` | `true` | Penulisan nilai konkret di `propagate_constant`, jalur cepat konstanta di dalam `propagate_binop`, dan jalur penggabungan-ke-konkret di `propagate_phi`. Bila `false`, tidak ada status konkret yang dicatat; pelipatan konstanta hilir tidak melihat apa pun. |
| `enable_range_analysis` | `true` | Cabang penyempurnaan rentang di dalam `propagate_binop`. Bila `false`, komputasi rentang dilewati sepenuhnya. |
| `enable_symbolic_execution` | `true` | Penulisan cermin simbolik di `propagate_constant`, `propagate_binop`, dan `propagate_phi`. Bila `false`, tidak ada `SymbolicValue` yang dibangun. |
| `max_iterations` | `100` | Batas iterasi daftar kerja di `track_concrete_values_with_config`. Membatasi biaya analisis pada CFG patologis; setelah terlampaui, perambatan berhenti dengan status blok apa pun yang telah dicatat sejauh itu (hasil parsial upaya terbaik). |

Ketiga gerbang domain bersifat independen — memilih keluar dari
pelacakan konstanta tetap menjaga pelacakan simbolik dan rentang aktif
(dan sebaliknya) sehingga pemanggil dapat membangun profil biaya /
presisi per analisis yang tepat. Konfigurasi diteruskan saat membangun
`ValuePropagator` atau menjalankan penganalisis pelolosan yang
disempurnakan; keduanya mematuhi bentuk `ValueTrackingConfig` yang sama
dan merambatkan gerbang secara seragam melalui daftar kerjanya.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Bidang | Bawaan | Apa yang digerbanginya |
|--------|--------|------------------------|
| `file_name` | `<source>` | Nama file sumber rentang yang digunakan dalam diagnostik yang dirender. |
| `include_tier_reasons` | `true` | Melampirkan alasan Tingkat 0 (jenis pelolosan, status dominansi, dll.) sebagai catatan. |
| `confidence_threshold` | `0.7` | Menekan peringatan yang keyakinannya di bawah ambang batas. |
| `include_help` | `true` | Melampirkan saran perbaikan kanonis. |
| `include_doc_urls` | `true` | Melampirkan URL `verum-lang.org/errors/<code>`. |

### Pengujian keterhubungan (bukti efek) {#wire-up-tests-proof-of-effect}

Setiap gerbang yang tercantum di atas memiliki pengujian unit yang
sesuai di dalam modul penganalisisnya yang menegaskan efek terdokumentasi
dari bidang tersebut:

| Modul | Pengujian keterhubungan |
|-------|-------------------------|
| `lifetime_analysis` | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis` | `nll_config_flows_to_result` (tabel kebenaran 8 sel atas ketiga boolean) |
| `ownership_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis` | `polonius_config_flows_to_result` (tabel kebenaran 4 sel atas kedua boolean) |
| `predicate_abstraction` | `config_accessors_mirror_construction_values` (tabel kebenaran 16 sel atas keempat boolean, di `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision` | `allow_heap_promotion_default_vs_aggressive` |

Jalankan inventaris secara lokal dengan:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Lihat juga {#see-also}

- **[Stdlib → mem](/id/docs/stdlib/mem)** — API yang dihadapi pengguna.
- **[Bahasa → CBGR](/id/docs/language/cbgr)** — model pemrogram.
- **[Tingkat runtime](/id/docs/architecture/runtime-tiers)** — CBGR di
  lintas interpreter / AOT.
