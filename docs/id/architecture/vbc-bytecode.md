---
sidebar_position: 3
title: Bytecode VBC
description: "Dokumentasi Verum: Bytecode VBC."
locale: "id"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/id/docs/architecture/vbc-bytecode"
---

# VBC — Bytecode Verum {#vbc-verum-bytecode}

VBC adalah representasi antara (IR) terpadu milik Verum. Setiap program
diturunkan ke VBC; dari sana, interpreter menjalankannya secara langsung (Tingkat 0)
atau backend AOT menurunkannya ke LLVM IR (Tingkat 1). Format modul yang sama
juga membawa kernel GPU yang diturunkan melalui MLIR ke PTX / HSACO /
SPIR-V / Metal.

## Mulai cepat {#quick-start}

Jalankan kernel perulangan dan percabangan ringkas melalui Tingkat 0 (`verum run --interp`) atau inspeksi bytecode register hasil penurunannya dengan `verum build --emit-vbc`:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Tujuan desain {#design-goals}

1. **IR tunggal** — VBC sekaligus merupakan bytecode dan target penurunan;
   tidak ada MIR terpisah dalam pipeline utama.
2. **Bertipe** — setiap nilai dan register memiliki tipe yang dapat
   diperiksa oleh pemverifikasi.
3. **Sadar CBGR** — pemeriksaan generasi / epoch / kapabilitas adalah
   opcode eksplisit (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), sehingga keputusan tingkat tetap bertahan hingga
   ke backend.
4. **Sadar kubikal** — tipe lintasan (path type) dan transpor memiliki opcode yang
   dihapus oleh codegen menjadi identitas pada build rilis.
5. **Portabel** — dapat diserialisasi untuk distribusi (arsip `.vbca` yang dikompilasi
   membawa VBC + metadata + sertifikat bukti opsional).

## Menginspeksi VBC dalam praktik {#inspecting-vbc}

| Tujuan | Perintah | Catatan |
|---|---|---|
| Menjalankan langsung pada interpreter VBC Tingkat 0 | `verum run --interp src/main.vr` | Melewati codegen LLVM untuk siklus sunting-jalankan di bawah satu detik |
| Memeriksa versi format VBC kompilator dan kompatibilitas arsip | `verum vbc-version <ARCHIVE>` | Mencetak versi skema/format VBC dari sebuah arsip `.vbca` |
| Mengukur waktu kompilasi per fase (termasuk penurunan VBC) | `verum build --timings` | Merinci penguraian, pemeriksaan tipe, penurunan VBC, dan codegen LLVM |
| Menginspeksi keputusan promosi tingkat referensi CBGR | `verum analyze --escape` | Menampilkan referensi `&T` mana yang naik tingkat dari `Ref` ke `RefChecked` |

## Peta opcode {#opcode-map}

Tabel VBC mendeklarasikan **249 opcode utama** dan **973 sub-opcode** dalam **20 tabel ekstensi** (`crates/verum_vbc/src/instruction.rs`).
Jumlah ini mencakup entri yang dicadangkan.

Byte `0x82` dicadangkan dalam tabel opcode utama. Entri cache tidak dapat menentukan fungsi yang dipanggil.

| Rentang        | Keluarga                    | Opcode perwakilan |
|----------------|-----------------------------|-------------------|
| 0x00 – 0x0F    | Muat / pindah / konversi    | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Aritmetika integer & ekst   | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Aritmetika float & ekstensi | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bitwise + aritmetika generik | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Perbandingan                | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Alur kendali                | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objek / koleksi             | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Referensi CBGR**          | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / teks / ref bertipe   | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Pengiriman generik          | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Pencocokan pola & logika    | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Asinkron / konkurensi terstruktur | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Konteks / kapabilitas / meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iterasi / teks / himpunan   | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Eksepsi / kontrak / kubikal / kanal | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Syscall / atomik / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | Sistem / waktu / Mach / sinkronisasi | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensor / ML           | `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Slot opcode `0xF4–0xF7` dan `0xFE–0xFF` belum ditetapkan. Opcode tensor
tingkat atas yang lama telah dikonsolidasikan ke dalam `TensorExtended`
(`0xFC`), sehingga membebaskan `0xF0–0xF3` untuk ekstensi waktu platform,
OS/runtime, Mach VM, dan sinkronisasi.

### Tabel opcode ekstensi {#extended-opcode-tables}

Opcode awalan utama melakukan pengiriman ke tabel sub-opcode byte kedua:

- **`TimeExtended` (0xF0)** — monotonik, realtime, monotonik mentah,
  jam CPU thread/proses, tidur nanodetik/milidetik, dan
  `Rdtscp` (`TimeSubOpcode`, 8 operasi).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropi dan RNG, pemantau sinyal Linux, kueri tingkat eksekusi, frame
  backtrace, environment/argv, operasi slot konteks, dan tunggu kesiapan I/O
  (`SysSubOpcode`, 32 operasi).
- **`MachExtended` (0xF2)** — Darwin Mach VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), semafor Mach, string galat, dan
  `SleepUntil` (`MachSubOpcode`, 9 operasi).
- **`SyncExtended` (0xF3)** — tunggu/bangun futex, spinlock, park/unpark,
  waitgroup, atomic RMW, pagar thread/kompilator, dan akses slot TLS
  (`SyncSubOpcode`, 23 operasi).
- **`TensorExtended` (0xFC)** — ruang nama instruksi tensor terpadu
  yang didukung oleh `TensorSubOpcode` (152 operasi: matmul, batch matmul,
  konvolusi, einsum, softmax, layer norm, batch norm, reduksi,
  pengindeksan, pembantu regex/geometri) serta tabel luapan
  `TensorExtSubOpcode` (17 operasi: `RmsNorm`, `FlashAttention`, `Fft`,
  `Scatter`, tampilan kontigu, kait izin).
- **`GpuExtended` (0xF8)** — peluncuran kernel, sinkronisasi, memcpy, pengelolaan
  stream dan event, alokasi perangkat (`GpuSubOpcode`, 97 operasi).
- **`CubicalExtended` (0xDE)** — lintasan / interval / univalensi
  (`CubicalSubOpcode`, 19 operasi): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 operasi SIMD termasuk `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. Jumlah varian dikunci oleh pengujian regresi
  `simd_meta_count_pinned_at_sixty_seven` pada
  `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — ekstensi per keluarga.
- **`Extended` (0x1F)** — byte ekstensi serbaguna untuk
  instruksi kelas satu yang tidak masuk ke dalam satu ruang nama
  keluarga tunggal (`ExtendedSubOpcode`, 109 operasi). Format wire
  `[0x1F] [sub_op:u8] [operands...]`. Sub-op `0x00` dicadangkan sebagai
  jangkar kompatibilitas maju; encoder tidak memancarkannya, dan decoder
  menerimanya sebagai no-op.

#### Awalan panjang operan ekstensi {#extended-operand-length-prefix}

Keluarga berawalan panjang mencakup operasi aritmetika, FFI, memori, CBGR,
tensor, dan GPU. Tata letak wire-nya adalah:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Jumlah byte memungkinkan decoder struktural menemukan instruksi
berikutnya meskipun hanya perlu menyalin payload-nya. Opcode serbaguna
`Extended` menggunakan format berbeda yang sub-opcode-nya menentukan
operan secara langsung.

Pada waktu eksekusi, setiap operan register, integer, dan floating-point
harus muat di dalam fungsi saat ini. Operan yang terpotong memicu
`InvalidBytecode` pada program counter awalnya, meskipun fungsi lain
langsung mengikutinya dalam modul tersebut.

### Opcode slice (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Slice dalam VBC adalah nilai `FatRef` yang membawa metadata `(ptr, len, elem_size)`
pada bidang `reserved` (`0 = NaN-boxed Value`,
`1/2/4/8 = stride integer mentah`, `0x84/0x88 = float terkemas`). Sub-op
yang bersesuaian:

| Sub-op             | Kode  | Format                                   | Catatan |
|--------------------|-------|------------------------------------------|---------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Sub-ref dari array/daftar; menyimpulkan stride dari ObjectHeader sumber. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Ref interior struct. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Ref elemen array. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Fat pointer trait-object. |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Mengekstrak pointer mentah. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Membaca `metadata` dari FatRef. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Sadar-stride (mematuhi `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Sama, tanpa pemeriksaan batas. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Subslicing sadar-stride. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Dua FatRef `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Membangun FatRef mulai dari pointer mentah dengan stride elemen yang ditentukan (1, 2, 4, atau 8 byte). |

`TextSubOpcode::AsBytes` (`0x34`, di bawah `TextExtended` 0x79) adalah
target pengiriman untuk `text.as_bytes()` terlepas dari apakah nilainya
berupa string kecil NaN-boxed atau `Text` yang dialokasikan di heap. Operasi ini
mewujudkan `FatRef` slice-byte dengan `elem_size = 1`, menyalin keenam
byte inline dari string kecil ke buffer heap baru sehingga referensi
yang dikembalikan memiliki alamat yang stabil.

Tabel terbesarnya adalah `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64), dan
`CbgrSubOpcode` (60).

## Format modul {#module-format}

Modul VBC memiliki tata letak yang mendeskripsikan dirinya sendiri:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

Bytecode modul mendukung kompresi LZ4 dan Zstd. Pemuatan menyusun
tabel dan bytecode yang telah didekodekan; format ini tidak menjanjikan
deserialisasi zero-copy.

### Kompatibilitas arsip dan visibilitas bidang {#archive-compatibility-and-field-visibility}

Format modul biner VBC saat ini adalah **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` di `crates/verum_vbc/src/format.rs`). Kontainer
arsip `.vbca` bagian luar membawa versinya sendiri, **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` di
`crates/verum_vbc/src/archive.rs`), yang menambahkan halaman rentang byte
konstanta/tipe bersama terkompresi (`ArchiveFlags::SHARED_BASE`, didekodekan
melalui `crates/verum_vbc/src/archive/compact.rs`) dengan delta run
prediktor-byte yang dapat dibalik sehingga modul di dalam suatu arsip
menggunakan kembali awalan tabel umum tanpa menyimpan ulang byte yang identik.

Sidecar metadata kompilator menggunakan format **`VRMETA2`** yang dipecah
(sharded) dan dimuat sesuai permintaan (`b"VRMETA2\0"`, skema **v51**,
`CORE_METADATA_VERSION = 51` di `crates/verum_types/src/core_metadata.rs`
dan `core_metadata_index.rs`). Header 64-byte mengekspos hash konten BLAKE3
O(1) diikuti oleh direktori metadata terkompresi zstd dan shard zstd per modul
yang diverifikasi terhadap digest BLAKE3 per shard serta didekodekan secara
malas pada akses pertama. Singgahan (cache) metadata yang versi skemanya tidak
cocok dengan kompilator pengguna akan ditolak dan harus dibuat ulang dari sumber.

Offset string nol selalu mengidentifikasi string kosong. Nama yang tidak kosong
memiliki offset yang berbeda; header modul mengidentifikasi namanya melalui
`module_name_offset`. Entri string memiliki offset byte yang unik dan berdampingan.
Pemuatan menolak tabel yang kehilangan entri string kosong, memiliki string duplikat,
atau memiliki offset yang tidak konsisten, alih-alih menebak deklarasi mana yang
dimaksudkan untuk dinamai oleh sebuah offset. Bangun ulang arsip yang terdampak
dari sumber dengan toolchain saat ini; mengubah header versi tidak dapat
memperbaiki identitas yang ambigu.

Sejak VBC 2.25, deskriptor bidang membawa visibilitas deklarasi secara penuh,
termasuk pembatasan pada cakupan cog atau modul. Modul dari sebelum
VBC 2.25 didekodekan tanpa kebijakan deklarasi ini; kebijakan yang tidak ada
tetap tidak diketahui karena penanda visibilitas kasar yang lebih lama tidak dapat
merekonstruksinya. Oleh karena itu, lolos pemeriksaan kompatibilitas format
tidak menetapkan kebijakan akses bidang yang dibutuhkan oleh kompilator.

Jika kompilator melaporkan visibilitas deklarasi atau arsip yang tidak diketahui
dan meminta untuk membangun ulang cog yang mendeklarasikannya, bangun ulang cog
tersebut dari sumber dengan toolchain saat ini menggunakan
[`verum cog precompile`](/id/docs/reference/cli-commands#verum-cog-precompile).
Pembangunan ulang mempertahankan kebijakan deklarasi sumber dalam arsip baru;
mengubah header versi arsip tidak menyediakan metadata yang hilang.

### Deklarasi callable dan lingkungan {#callable-declarations-and-environments}

Metadata sumber membedakan persyaratan callable `F: fn(A) -> B`
dari persamaan tipe eksak `where F = fn(A) -> B`. Persyaratan callable
memeriksa apakah sebuah argumen memenuhi kontrak pemanggilan yang dideklarasikan;
ia tidak menggantikan identitas argumen tersebut dengan tanda tangannya (signature).
VBC mempertahankan pembedaan ini dalam deklarasi fungsi, tipe, dan implementasi
yang dipertahankan (diperkenalkan pada VBC 2.64 dan diteruskan pada 2.155).
Pembawa yang lebih lama yang tidak dapat menetapkan pembedaan ini akan ditolak;
deklarasi yang tidak terkait dan tidak ambigu tidak memerlukan representasi sumber
yang lebih baru tersebut.

Pembuatan closure membawa tipe tangkapan (capture) yang dideklarasikan, argumen
tipe leksikal, dan kontrak kepemilikan lingkungan yang eksplisit (ditambahkan pada
VBC 2.63). Tanda tangan fungsi saja tidak menetapkan siapa yang memiliki
tangkapannya. Interpreter menyalin tangkapan tak-mutabel melalui transaksi
salin-bertipe bersama dan mempertahankan lingkungan yang dihasilkan di seluruh
salinan callable; pemilik terakhir menghancurkan tangkapannya. Bukti yang hilang,
tidak konsisten, atau tidak didukung merupakan penolakan. Lihat
[closure](/id/docs/language/functions#closures) untuk batas tangkapan native
dan tangkapan mutabel.

### Tipe fungsi polimorfik bercakupan {#scoped-polymorphic-function-types}

Parameter tipe rank-2 memiliki cakupan leksikal eksplisit. Di bawah binder
yang memperkenalkan `N` parameter, ID di bawah `N` merujuk pada parameter lokal;
ID `N + k` merujuk pada parameter `k` dari cakupan melingkupinya. Binder
bersarang menerapkan aturan yang sama. Substitusi mempertahankan parameter
berkuantifikasi lokal dan menggeser parameter bebas saat melintasi binder,
sehingga tipe luar tidak dapat menangkap tipe lokal.

Sejak VBC 2.35, tag tipe `0x0C` mengodekan representasi ini baik pada
tanda tangan modul maupun operan instruksi. Tag rank-2 yang lebih lama,
`0x09` di tabel modul dan `0x08` di instruksi, ditolak karena tidak
membedakan cakupan-cakupan tersebut. Mengubah header tidak dapat memperbaiki
pembedaan yang hilang: bangun ulang artefak cog dan pustaka standar dari sumber
dengan kompilator yang sesuai. Pengodean tipe lama lain yang didukung tetap
mempertahankan maknanya.

Pembawa tipe JSON menggunakan `ScopedRank2Function`; nama `Rank2Function` yang
lama ditolak. Pengodean serde biner tak-berversi tidak dapat membedakan kedua
makna tersebut dan ditolak untuk tipe rank-2. Perkakas biner harus menggunakan
codec VBC berversi. Segel tanda tangan penggunaan sumber juga menggunakan
pengodean tipe kanonis tersebut dan domain hash khusus; segel yang lebih lama
tidak dapat mengotorisasi semantik cakupan yang berubah.

### Keberadaan isi sumber {#source-body-presence}

Sejak VBC 2.24, deskriptor fungsi menggunakan bit penanda 3 untuk mencatat apakah
deklarasi sumber memiliki isi (body). Blok kosong dihitung sebagai isi; deklarasi
maju (forward declaration) tidak. Deskriptor sintetis dan modul dari versi format
yang lebih lama tidak menetapkan fakta ini. Pembaca tidak menyimpulkannya dari
bytecode yang tidak kosong: deklarasi maju dapat berisi instruksi return yang
dihasilkan.

Pemuatan arsip mempertahankan informasi ini untuk pemilihan metode numerik.
Informasi ini mengidentifikasi isi sumber yang dideklarasikan, tanpa menetapkan
penyimpanan pengembaliannya, perilaku kepemilikannya, atau kebenarannya. Lihat
[pengiriman metode numerik](/id/docs/stdlib/base#method-dispatch-surface).

## Batas kepercayaan pemuatan modul {#module-load-trust-boundary}

Memuat modul `.vbc` melintasi batas kepercayaan: byte-nya mungkin
berasal dari kompilator proses ini sendiri (tepercaya) atau dari disk,
jaringan, atau arsip cog bersama (tidak tepercaya). Runtime mengekspos
**dua tingkat pemuatan** sehingga setiap titik pemanggilan menyatakan asumsi
kepercayaannya secara eksplisit.

### Pemuatan longgar (sumber tepercaya) {#lenient-load-trusted-source}

Tingkat longgar melakukan dekode struktural + pemeriksaan penanda V-LLSI
"interpretable?", tidak ada yang lain. Gunakan tingkat ini ketika
bytecode berasal dari kompilator yang sedang berjalan saat ini — misalnya,
setelah `verum run` membangun program dalam proses yang sama dan menyerahkan
bytecode yang baru dipancarkan langsung ke interpreter. Menjalankan
validator pada bytecode yang asal-usulnya sudah tepercaya hanya akan
membuang pekerjaan.

### Pemuatan tervalidasi (sumber tidak tepercaya) {#validated-load-untrusted-source}

Tingkat tervalidasi menjalankan empat tahap sebelum modul diizinkan untuk
dieksekusi:

1. **Dekode struktural** — sama seperti tingkat longgar.
2. **Verifikasi hash konten.** Header membawa sidik jari BLAKE3
   atas byte-byte setelah header. Pada waktu pemuatan, runtime
   menghitung ulang sidik jari tersebut dan menolak ketidakcocokan apa pun.
   Hal ini menangkap perusakan satu-bit pada artefak disk. Pemeriksaan
   berjalan **sebelum dekompresi**, karena hash mencakup byte mentah
   on-wire — perusakan tertangkap tanpa membayar biaya dekompresi
   terlebih dahulu.
3. **Verifikasi hash dependensi.** Sidik jari independen dari
   graf dependensi distribusi cog (BLAKE3 atas hash dependensi yang
   digabungkan). Memungkinkan singgahan build, pemeriksa reproduktibilitas,
   atau resolver cog membandingkan pohon dependensi dua modul dalam
   `O(1)` tanpa menelusuri seluruh tabel dependensi.
4. **Validasi bytecode per-instruksi.** Menelusuri bytecode setiap
   fungsi dan menolak:
   - Referensi fungsi di luar jangkauan pada `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Ketidakcocokan aritas pemanggilan** — jumlah argumen setiap titik
     pemanggilan harus cocok dengan jumlah parameter yang dideklarasikan target.
   - Referensi register yang melampaui ukuran berkas register yang
     dideklarasikan fungsi.
   - Offset percabangan (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) yang jatuh di luar wilayah bytecode fungsi,
     atau yang mendarat di tengah-tengah aliran operan instruksi lain.
   - Referensi kolam konstanta (constant-pool), tabel string, atau tabel
     tipe yang berada di luar jangkauan.
   - Kegagalan decoder di tengah aliran (jumlah byte bytecode suatu fungsi
     terlalu kecil untuk urutan instruksi yang dikodekan).

Ketika validator menemukan beberapa kecacatan, diagnostik dirender
sebagai daftar bernomor — detail forensik penuh alih-alih ringkasan
berupa jumlah saja.

Gunakan tingkat tervalidasi kapan pun bytecode berasal dari mana saja selain
kompilator dalam proses ini: arsip yang dimuat dari disk, modul yang ditarik
dari registri cog, berkas yang diberikan di baris perintah, bytecode yang
dimuat lewat jaringan, atau modul yang dibagikan lewat IPC. Biayanya adalah
`O(N)` pada total byte (hash) + `O(M)` pada jumlah instruksi, dibayar
sekali saat pemuatan. Eksekusi memeriksa setiap operan terhadap fungsi yang
aktif.

### Pertahanan lapisan pengodean {#encoding-layer-defenses}

Pemuatan tervalidasi empat tahap di atas beroperasi pada byte yang sudah
didekodekan. Pertahanan lebih lanjut berada satu lapisan di bawahnya — pada
decoder byte dan pembaca arsip itu sendiri:

#### Bilangan bulat panjang variabel lebar penuh {#full-width-variable-length-integers}

Bilangan bulat VBC tak-bertanda menggunakan hingga sepuluh byte. Masing-masing
dari sembilan byte pertama menyumbangkan tujuh bit payload. Jika byte kesepuluh
hadir, nilai sahnya hanyalah `0x00` dan `0x01`. Payload yang lebih besar akan
melampaui 64 bit, dan bit kelanjutan akan membutuhkan byte kesebelas. Sembilan
byte `0xff` diikuti oleh `0x01` mengodekan `u64::MAX`. Byte yang sama
mengodekan `i64::MIN` ketika instruksi meminta bilangan bulat bertanda ZigZag.

Arsip dan interpreter menegakkan aturan lebar ini. Nilai pendek tetap dapat
memiliki pengodean yang lebih panjang (misalnya, baik `00` maupun `80 00`
didekodekan menjadi nol). Sistem yang memerlukan representasi byte yang unik
harus menggunakan bentuk terpendek dari encoder.

#### Penjaga alokasi ukuran berbahaya {#hostile-size-allocation-guards}

Penangan pengiriman (dispatch handler) interpreter yang menyusun `Layout`
alokasi dari operan bytecode (`CbgrAlloc` di `ffi_extended.rs`; `GpuAlloc`,
`MallocManaged`, `GpuMemAlloc`, `Free` di `gpu.rs`) menangani ukuran berbahaya
di dekat `isize::MAX` tanpa panik atau menurunkan ukuran ke layout yang lebih
kecil secara diam-diam:

- **Jalur alokasi** mengembalikan pointer null saat kegagalan layout (kontrak
  kegagalan alokasi standar).
- **Jalur dealokasi** menolak memanggil `dealloc` dengan layout yang tidak cocok,
  dan mundur dengan aman jika rekonstruksi layout gagal.

#### Batas amplifikasi memori arsip {#archive-memory-amplification-bounds}

Arsip `.vbca` yang dikompilasi di disk adalah direktori entri modul;
header membawa `module_count`, dan setiap entri indeks mendeklarasikan
`name_len`, `dep_count`, dan `data_size`. Tanpa batas, ukuran yang
dikendalikan penyerang ini dapat mengubah header berbahaya 32-byte menjadi
permintaan alokasi multi-terabyte sebelum payload dibaca.

[`verum cog precompile`](/id/docs/reference/cli-commands#verum-cog-precompile)
menghasilkan arsip `.vbca` yang dikompilasi.
[`verum package publish`](/id/docs/tooling/cog-packages#source-archive)
mengirimkan tarball sumber terkompresi menggunakan format publikasi terpisah.

Deserializer menegakkan batas atas arsitektural **sebelum alokasi
apa pun** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — arsip yang melebihi jumlah
  modul ini, termasuk header yang mengklaim `u32::MAX`, ditolak pada
  gerbang header.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — nama modul berupa jalur
  bertitik; 16 KB menampung kira-kira 1.000 segmen.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — menolak jumlah dependensi
  per-modul yang tidak masuk akal.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — bytecode modul tunggal di atas
  1 GB ditolak.

Setiap galat penolakan menyebutkan bidang yang melanggar untuk triase segera.

#### Batas amplifikasi memori tabel modul {#module-table-memory-amplification-bounds}

Deserializer per-modul menegakkan kelas pertahanan yang sama satu lapisan
di bawahnya (`crates/verum_vbc/src/deserialize.rs`): header modul
mendeklarasikan empat bidang `*_count` — `type_table_count`,
`function_table_count`, `constant_pool_count`, dan
`specialization_table_count` — masing-masing dibatasi hingga **`1 048 576`**
(`MAX_*_ENTRIES = 1 << 20`) sebelum buffer tabel apa pun dialokasikan.
Pelanggaran mengembalikan galat bertipe `TableTooLarge { field, count, max }`.

#### Batas amplifikasi memori tingkat deskriptor {#descriptor-level-memory-amplification-bounds}

Setiap deskriptor tipe, fungsi, dan spesialisasi membawa hitungan berkode
varint yang dibatasi sebelum koleksi per-deskriptor apa pun dialokasikan:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — cocok dengan batas
  rekursi front-end.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Hitungan bersarang per-parameter, per-varian, dan per-type-ref membawa
batas yang lebih ketat:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — batasan protokol pada
  parameter tipe (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — bidang struct per-varian
  (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — aritas instansiasi generik
  (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — jumlah parameter tanda
  tangan tipe fungsi.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — daftar konteks tipe fungsi
  (`using [Logger, Database, …]`).

#### Batas bagian bytecode {#bytecode-section-bounds}

Bagian bytecode terkompresi membatasi `uncompressed_size` sebelum alokasi
dekompresi:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — menolak header panjang yang
  digelembungkan sebelum mencadangkan buffer dekompresi.

Bagian bytecode berukuran nol ditolak saat masuk dan aritmetika offset
bagian menggunakan penjumlahan terperiksa di seluruh bagian.

### Permukaan implementasi (Rust) {#implementation-surface-rust}

Batas kepercayaan diekspos pada crate `verum_vbc` sebagai pasangan
longgar/tervalidasi (`deserialize_module` / `deserialize_module_validated`
dan `Interpreter::try_new` / `try_new_validated`), sedangkan
`VbcArchive::load_module` memanggil `deserialize_archive_member_validated`
tanpa syarat. Kegagalan validasi muncul sebagai
`InterpreterError::ValidationFailed { module_name, reason }`, di mana
`reason` membawa daftar kecacatan yang dirender.

### Validasi saat codegen {#codegen-time-validation}

Di luar validasi saat pemuatan, pipeline codegen menjalankan validator
struktural yang sama terhadap setiap modul yang baru dibangun sebelum
mengembalikannya ke pemanggil. Gerbangnya adalah `CodegenConfig.validate`,
yang secara bawaan bernilai `true` sehingga build produksi selalu
mendapatkan jaring pengaman:

| Bidang | Bawaan | Fungsinya |
|--------|--------|-----------|
| `validate` | `true` | Setelah `build_module()` menyusun `VbcModule` akhir dari status codegen yang terkumpul, `finalize_module` memanggil `validate::validate_module(&module)` (mode ketat). Kegagalan validator muncul sebagai `CodegenError::internal` dengan nama modul dan diagnostik yang mendasarinya disematkan dalam pesan. |

Matikan melalui `config.validate = false` hanya ketika pemanggil sudah
memvalidasi di hulu (misalnya, pembangunan ulang inkremental yang menggunakan
kembali modul yang telah divalidasi sebelumnya). Validator berjalan dalam
`O(module-size)`.

## Interpreter {#interpreter}

Interpreter bytecode (`verum_vbc::interpreter`) melakukan pengiriman melalui
tabel yang dibagi ke **89 berkas penangan** di bawah
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75 berkas
tingkat atas termasuk `mod.rs`, ditambah 14 berkas bersarang di dalam
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/`,
dan `scalar_run/`), yang dikelompokkan berdasarkan keluarga:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / pemeriksaan tingkat dan
  `CbgrExtended` (`0x78`).
- `cubical.rs` — sub-op `0xDE` (dihapus saat codegen AOT; dieksekusi
  langsung di interpreter / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — sub-opcode pewaktuan, OS/runtime, Mach VM, dan
  sinkronisasi `0xF0–0xF3`.
- `tensor_extended.rs` — sub-opcode tensor terpadu `0xFC`
  (`TensorSubOpcode` dan `TensorExtSubOpcode`).
- `ml_extended.rs` — sub-opcode ML `0xFD`.
- `gpu.rs` — pengiriman GPU `0xF8–0xFB` (dieksekusi melalui simulator CPU
  di interpreter).
- `method_dispatch.rs` + `object_dispatch.rs` — resolusi metode protokol
  dan objek.
- `async_nursery.rs` + `async_runtime.rs` — konkurensi terstruktur `0xA0–0xAF`.
- `context.rs` + `ctx_runtime.rs` — tumpukan kapabilitas dan konteks `0xB0–0xB7`.
- `meta.rs` — refleksi waktu kompilasi dan kuotasi `0xB8–0xBB`.
- Penangan per-keluarga lainnya mencakup aritmetika integer/float/generik,
  operasi bitwise, perbandingan, alur kendali, pemanggilan, salin/pertahankan
  bertipe, koleksi (`list_storage.rs`, `deque_storage.rs`,
  `text_storage.rs`), iterator, generator, eksepsi, jembatan runtime
  berkas/jaringan/proses/stdio/env/jalur, dan SIMD.

Status eksekusi berada di `interpreter::state` — sebuah berkas register,
tumpukan pemanggilan, heap CBGR, dan tumpukan konteks.

## Penurunan AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` menelusuri VBC dan memancarkan
LLVM IR yang setara. Penurunan CBGR sadar-tingkat memetakan
`verum_vbc::types::CbgrTier` (`Tier0` / `Tier1` / `Tier2`) ke `RefTier`
(`Tier0` / `Tier1` / `Tier2`) berdasarkan opcode referensi (`Ref` vs
`RefChecked` vs `RefUnsafe`). Opcode kubikal diturunkan menjadi identitas /
passthrough (penghapusan bukti).

Ikatan pemanggilan array mempertahankan akses elemen generik hingga
penyimpanan fisik ditetapkan. Penurunan LLVM menurunkan penyimpanan tersebut
dari produsen eksekusi yang terpilih, bukan dari bentuk array yang
dideklarasikan atau penanda isi-sumber. Analisis terikatnya membedakan hasil
daftar dan hasil terkemas serta menolak kasus parameter atau alur kendali
yang tidak didukung; lihat
[penyimpanan hasil pemanggilan array](/id/docs/architecture/codegen#storage-of-array-call-results).

## Penurunan GPU {#gpu-lowering}

Fungsi `@device(gpu)` diarahkan melalui `verum_codegen::mlir` alih-alih
LLVM — operasi `TensorExtended` (`0xFC`) seperti
`BatchMatmul`, `Conv`, dan `FlashAttention` diturunkan melalui
`verum.tensor` → `linalg` → dialek `gpu` → PTX / HSACO / SPIR-V /
Metal. Lihat **[codegen → backend MLIR](/id/docs/architecture/codegen#mlir-backend)**.

## Kode pembawa bukti {#proof-carrying-code}

Ketika `@verify(certified)` ditetapkan, VBC menyertakan sertifikat bukti:

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

Pengguna hilir dapat memercayai sertifikat dan melewati verifikasi,
memeriksa ulang bukti secara luring melalui `verum_proof`, atau
memverifikasi ulang dengan eksekusi solver baru.

## Inspeksi {#inspection}

Hasilkan dump VBC yang dapat dibaca manusia sebagai bagian dari build:

```bash
verum build --emit-vbc
```

Dump tersebut ditulis di samping berkas masukan sebagai `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`). Untuk perincian per-fase, tambahkan
`--timings`.

## Lihat juga {#see-also}

- **[Pipeline kompilasi](/id/docs/architecture/compilation-pipeline)**
  — VBC dipancarkan pada Fase 5.
- **[Codegen](/id/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Tingkat runtime](/id/docs/architecture/runtime-tiers)** — interpretasi
  Tingkat 0 vs AOT Tingkat 1.
- **[Internal CBGR](/id/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — opcode 0x70–0x77 (dan typed-ref 0x7A–0x7D) secara terperinci.
