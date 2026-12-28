---
sidebar_position: 6
title: Pembuatan Kode
description: "Dokumentasi Verum: Pembuatan Kode."
locale: "id"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/id/docs/architecture/codegen"
---

# Pembuatan Kode {#code-generation}

`verum_codegen` menerjemahkan VBC (bytecode Verum) menjadi kode mesin
asli melalui dua backend AOT: **LLVM** untuk kompilasi CPU
*ahead-of-time* (Tingkat 1), dan **MLIR** untuk jalur GPU (fungsi
`@device(gpu)` dan kernel tensor). Dua **tingkat eksekusi produksi**
Verum adalah interpreter VBC Tingkat 0 dan biner asli terkompilasi AOT
Tingkat 1. Mode JIT eksperimental (`CompilationMode::Jit` melalui LLVM
`ExecutionEngine` dan `CompilationMode::MlirJit` melalui MLIR
`ExecutionEngine`) ada untuk pengembangan interaktif dan *hot-reload*,
bukan untuk merilis executable produksi.

## Mulai cepat {#quick-start}

Jalankan perulangan numerik murni yang diturunkan secara identik dari VBC melalui interpreter Tingkat 0 dan backend LLVM Tingkat 1:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## Backend LLVM {#llvm-backend}

Terletak di `verum_codegen::llvm`. Diorganisasikan berdasarkan
tanggung jawab: penurunan instruksi (`instruction.rs` dan
`instruction/`), penerjemahan VBC (`vbc_lowering.rs`), pengikatan
intrinsik milik emisi (`native_intrinsic.rs`), pembantu IR runtime
(`runtime.rs`), trampolin FFI (`ffi.rs`), pemetaan intrinsik tensor /
SIMD (`tensor_ir.rs`, `simd.rs`), IR spesifik platform
(`platform_ir.rs`), registri syscall (`syscall_registry.rs`), dan
penentuan gerbang *target-triple* (`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` menelusuri fungsi VBC dan memancarkan LLVM IR:

- **Nilai** menjadi register SSA.
- **Aliran kontrol** dipetakan ke blok dasar LLVM + `br` / `br-cond`.
- **Pemanggilan fungsi** dipetakan ke `call` / `invoke` (yang terakhir
  untuk konteks yang merambatkan eksepsi).
- **Pemeriksaan CBGR** diturunkan menjadi urutan muat-bandingkan-cabang
  terhadap `header.generation` di `[ptr - 24]`, lalu dioptimalkan oleh
  lintasan (*pass*) LLVM.
- **Opcode kubikal** diturunkan menjadi identitas / noop (penghapusan
  bukti).

### Penurunan intrinsik VBC dan modul `.ll` LLVM {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum memberlakukan batasan sumber yang ketat di semua tingkat
eksekusi: **nol shim C/C++ buatan proyek atau lapisan antara C
terkompilasi** yang mengimplementasikan primitif bahasa atau pustaka
standar Verum.

- Registri intrinsik VBC (`crates/verum_vbc/src/intrinsics/`)
  memiliki identitas kanonis dari setiap primitif.
- Interpreter Tingkat 0 mengeksekusi setiap primitif secara langsung
  melalui penangan pengiriman VBC-nya.
- Backend LLVM Tingkat 1 menurunkan setiap operasi VBC secara langsung
  ke instruksi target, LLVM IR yang dibangun secara terprogram, atau
  modul intrinsik LLVM IR (`.ll`) tersemat.
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) mengikat setiap identitas intrinsik
  kanonis ke badan asli yang dipancarkannya sambil menegakkan
  kecocokan ABI fungsi LLVM yang tepat dan keunikan pemilik tunggal.

Rutinitas runtime tingkat rendah yang kompleks yang mendapat manfaat
dari IR tulisan tangan berada sebagai modul LLVM IR tersemat di bawah
`crates/verum_codegen/src/llvm/` dan ditautkan langsung ke modul
penurunan:

| Modul `.ll` LLVM | Tujuan | Modul pemuat |
|------------------|--------|--------------|
| `context_slots.ll` | Pencarian slot konteks runtime VBC dan pengikatan frame | `platform_ir.rs` |
| `float_math.ll` | Intrinsik matematika titik mengambang | `instruction/float_math.rs` |
| `x25519.ll` | Aritmetika skalar kurva eliptik X25519 | `instruction/x25519.rs` |
| `linux_signal.ll` | Perekat penangan pengawasan sinyal kernel Linux (syscall langsung, penghitung atomik) | `linux_signal.rs` |
| `static_initialization.ll` | Koordinasi inisialisasi sekali pakai untuk statik modul | `static_initialization.rs` |
| `recording_guards.ll` | Penjaga perekaman gradien autodiff | `recording_guards.rs` |
| `dense_hessian.ll` | Pembantu autodiff Hessian padat | `dense_hessian.rs` |
| `reverse_tape.ll` | Perekaman pita autodiff mode-terbalik skalar dan pemutaran ulang VJP | `dense_hessian.rs` |

Lihat **[Kontrak intrinsik dan ABI](/id/docs/architecture/intrinsic-and-abi-contracts)**
untuk otoritas pengiriman intrinsik lengkap, aturan pembawa referensi
yang dikembalikan, dan kontrak buffer byte FFI.

### Penentuan gerbang target-triple (kontrak kompilasi silang) {#target-triple-gating-cross-compilation-contract}

Setiap keputusan per platform dalam emisi LLVM IR — nomor syscall,
tata letak `sockaddr`, nama fungsi errno, konstanta opsi soket,
penurunan futex asli, dan batas bawah plausibilitas pointer heap —
membaca `module.get_triple()` (**triple** target), **jangan pernah**
direktif `#[cfg(target_os = "...")]` milik host kompilasi. Gerbang
`cfg` host terikat saat `verum_codegen` sendiri dikompilasi dan secara
diam-diam salah mengompilasi build silang (misalnya, memancarkan
pemanggilan `libSystem` Darwin ke dalam biner Linux atau instruksi
`syscall` Linux ke dalam biner macOS).

API inspeksi kanonis berada di
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **Predikat modul LLVM** (membaca `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex`, dan `heap_floor`.
- **Predikat string triple mentah** (untuk konfigurasi penaut dan
  penggerak pra-modul): `triple_str_is_linux`, `triple_str_is_darwin`,
  `triple_str_is_windows`, `triple_str_is_freebsd`, `triple_str_is_bsd`,
  dan `triple_str_os_family`.

### Penyimpanan hasil pemanggilan array {#storage-of-array-call-results}

Tipe hasil berukuran tetap `[T; N]` menentukan tipe elemen dan
panjangnya. Nilai yang dikembalikan dapat menggunakan penyimpanan daftar
(*list*) atau penyimpanan numerik terkemas (*packed*), bergantung pada
produsen yang dipilih. Baik pengikatan pemanggilan yang disimpulkan
maupun yang diberi tipe secara eksplisit mempertahankan perbedaan ini:
tanda tangan saja tidak memilih pemuatan terkemas atau menyalin hasilnya
ke buffer yang berdekatan.

Penurunan asli memeriksa badan eksekusi akhir yang dipilih untuk
pemanggilan tersebut. Ia dapat mengikuti alokasi garis lurus yang
didukung dan pemindahan nilai ke register yang dikembalikan, membedakan
hasil daftar dan terkemas bahkan ketika dua fungsi memiliki tanda tangan
array yang identik. Pengindeksan, penetapan terindeks, dan panjang
menggunakan bukti penyimpanan yang sama. Penanda badan sumber pada
deklarasi menetapkan keberadaan badan, bukan tata letak hasil fisiknya.

Analisis ini bersifat konservatif. Produsen yang tidak dikenal, hasil
yang diteruskan dari pemanggilan lain, jalur pengembalian campuran, dan
kepemilikan yang ambigu dari badan yang dipilih tidak memberikan bukti
penyimpanan. Hasil array terkemas atau tidak dikenal dalam fungsi dengan
akses elemen atau panjang generik dan aliran kontrol yang tidak
didukung, termasuk percabangan dan perulangan, menyebabkan kompilasi asli
gagal. Fungsi yang menggabungkan parameter array tetap, termasuk
referensi ke array tetap, dengan akses elemen atau panjang generik juga
ditolak sampai penyimpanan argumennya ditetapkan. Penolakan ini
melaporkan `Unproven native array storage`; penolakan tersebut tidak
dapat diganti dengan stub hasil nol yang berhasil.

Implementasinya berada di
`crates/verum_vbc/src/codegen/statements.rs` dan
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Kontrol sumber dan bytecode terdekode mencakup pengikatan hasil `Byte`,
`UInt32`, dan `Float` yang disimpulkan maupun eksplisit untuk produsen
daftar dan terkemas, termasuk pengindeksan, mutasi, dan panjang.
Pemeriksaan interpreter biasa juga mencakup
[konversi endian](/id/docs/stdlib/intrinsics#byte-conversion-limitations)
dan [masukan jawaban-diketahui SHA-256](/id/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Hasil ini tidak menetapkan konversi batas-pemanggilan umum atau
executable AOT yang terpasang. Mengembalikan array terkemas sebagai
daftar yang dapat bertumbuh tetap menjadi
[konversi terpisah dengan batasannya sendiri](/id/docs/language/types#returning-an-array-as-a-list).

### Dukungan runtime {#runtime-support}

`runtime.rs` menghasilkan:
- Fungsi pembantu CBGR (jalur cepat di-*open-code* secara inline; jalur
  lambat dipancarkan sebagai pembantu IR di modul yang sama).
- `Heap.new(value)` menggunakan alokator heap. Pembantu alokasi OS-nya
  adalah `verum_os_alloc` dan `verum_os_free`. Keduanya dipancarkan oleh
  `platform_ir.rs` terhadap `mmap` / `munmap` di Unix dan
  `VirtualAlloc` / `VirtualFree` di Windows. Pembantu ini
  mengimplementasikan batas OS alokator; mereka tidak menetapkan
  himpunan dependensi dari executable lengkap — lihat
  **[arsitektur tanpa libc](/id/docs/architecture/no-libc-architecture)**.
- Primitif tumpukan konteks (*push*, *pop*, *lookup*).
- Mesin *panic* dan *unwind*.

### Trampolin FFI {#ffi-trampolines}

`ffi.rs` memancarkan trampolin untuk fungsi `extern "C"`:
- Penyusunan argumen (*marshalling*) (tipe Verum ↔ tipe C).
- Penanganan nilai kembalian.
- Konversi eksepsi (errno C / kode pengembalian → `Result` Verum).
- Penjagaan CBGR atas pointer keluar (dibungkus sebagai `&unsafe T`).

### Tensor dan SIMD {#tensor-and-simd}

`tensor_ir.rs` dan `simd.rs` memetakan opcode tensor dan SIMD ke LLVM IR
serta intrinsik platform — SSE / AVX / AVX-512 pada x86_64, NEON pada
aarch64, dan cadangan skalar pada target lain. Operasi tensor dengan
bentuk target terfusi (*flash attention*, *layer norm*, *RMS norm*, …)
tetap sebagai satu op VBC tunggal hingga ke bawah sehingga intrinsik
target dapat dipancarkan secara langsung alih-alih direkonstruksi dari
loop primitif.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` memancarkan IR bahasa *shading* Metal untuk fungsi
`@kernel`.

### Perakitan inline {#inline-assembly}

`asm.rs` menurunkan atribut `@asm(...)` dan pemanggilan perakitan inline
Verum secara langsung ke perakitan inline LLVM untuk kernel dan driver,
dengan templat instruksi spesifik-target yang dipasangkan dengan
`@cfg(target_arch = ...)` dan `@llvm_only(...)`:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

Tata letak *bitfield* ditangani oleh `bitfield.rs` untuk I/O terpetakan
memori, dipasangkan dengan `mmio.rs` dan `interrupt.rs`.

## Backend MLIR {#mlir-backend}

Terletak di `verum_codegen::mlir`. Backend ini menangani jalur GPU
(fungsi `@device(gpu)` dan kernel tensor). Backend LLVM menangani AOT
CPU; MLIR memiliki keluarga target GPU.

Dalam build AOT produksi (`verum build`), MLIR berjalan secara ketat
*ahead of time* — kernel GPU dikompilasi menjadi IR targetnya (PTX,
HSACO, SPIR-V, atau Metal AIR) dan disematkan ke dalam executable akhir.
Runtime mencari kernel berdasarkan ID dan meluncurkannya tanpa memanggil
MLIR.

### Tumpukan dialek {#dialect-stack}

VBC diturunkan secara progresif melalui tangga dialek yang tetap:

```mermaid
flowchart TD
    VBC[["Opcode TensorExtended / GPU VBC"]]
    VT["verum.tensor<br/><i>kustom · mempertahankan semantik Verum</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Lintasan (*pass*) di `passes/` menggerakkan setiap langkah penurunan.
Dialek standar (`arith`, `cf`, `math`, `memref`) menangani pipa
pengaturan; `verum.tensor` menjaga informasi bentuk tingkat tinggi tetap
hidup cukup lama agar lintasan fusi dapat berjalan sebelum turun ke
`linalg`.

### Pemetaan VBC → dialek (pilihan) {#vbc-dialect-mapping-selected}

Semua operasi tensor mengalir melalui opcode utama `TensorExtended`
(`0xFC`), dikirimkan pada byte kedua `TensorSubOpcode` yang didefinisikan di
`crates/verum_vbc/src/instruction.rs`. Operasi luapan pada
`TensorExtSubOpcode` menggunakan byte pelarian tercadang
`TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` dalam amplop berprefiks-panjang
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, ditunjukkan
di bawah ini dengan prefiks opcode `0xFC 0xFF <ext_sub_op>`):

| Sub-opcode VBC (`TensorExtended`, `0xFC`) | Penyandian | Op `verum.tensor` / MLIR | Penurunan target |
|-------------------------------------------|------------|--------------------------|------------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | GEMM implisit |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | MMA / WMMA berkelompok |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | kontraksi spesifik target |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | softmax daring |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | kustom | kernel terfusi |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | kustom | kernel terfusi |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | kustom | kernel terfusi |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | intrinsik vendor |

*Flash attention* (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
tetap menjadi satu op `verum.tensor.flash_attention` tunggal hingga ke
target — penurunannya memancarkan intrinsik vendor secara langsung
alih-alih merekonstruksi pola tersebut dari `linalg`.

### Target GPU {#gpu-targets}

Empat backend berbagi pipeline MLIR. Pemetaan kanonisnya adalah enum
`GpuTarget` di `crates/verum_codegen/src/mlir/vbc_lowering.rs` — setiap
baris di bawah ini merupakan proyeksi langsung dari aksesor
`target_triple()` / `dialect()` / `memory_space()` pada enum tersebut:

| Target | Triple target MLIR | Dialek utama | Ruang memori memref |
|--------|--------------------|--------------|--------------------:|
| CUDA (NVIDIA) | `nvptx64-nvidia-cuda` | `nvvm` | 1 (global perangkat) |
| ROCm (AMD) | `amdgpu-amd-amdhsa` | `rocdl` | 1 (global perangkat) |
| Vulkan | `spirv64-unknown-vulkan` | `spirv` | 0 (berbagi host) |
| Metal (Apple) | `air64-apple-macos` | `metal` | 0 (berbagi host) |

Dua partisi alami pada permukaan `GpuTarget`:

* **Memori global perangkat** (`memory_space == 1`): CUDA + ROCm.
  Target ini membawa ruang alamat perangkat terpisah; atribut memref
  mengunci alokasi ke dalam memori global perangkat.
* **Memori berbagi host** (`memory_space == 0`): Vulkan + Metal.
  Ruang alamat 0 adalah bawaan; model berbagi host memungkinkan CPU dan
  GPU mengakses alokasi yang sama tanpa penyalinan eksplisit. Klasifikasi
  yang salah pada sumbu ini secara diam-diam salah mengompilasi atribut
  memref — dikunci oleh pengujian
  `meta_pin_gpu_target_round_trip_unique_and_classification` di
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Ukuran ubin (*tile*) matmul dipilih selama penurunan GPU MLIR berdasarkan
kapabilitas perangkat yang terdeteksi alih-alih dideklarasikan secara
statis per target — angkanya bervariasi menurut versi CUDA SM, varian
ROCm CDNA, driver Vulkan, dan keluarga GPU Metal, serta tidak dapat
disebutkan sebagai tabel satu-baris-per-target.

### Kompilasi AOT {#aot-compilation}

`aot/` menjalankan pipeline lintasan penuh dan memancarkan file objek
yang ditautkan bersama kode host hasil produksi LLVM. Setiap kernel GPU
dalam biner produksi Verum diproduksi dengan cara ini — selama
`verum build`, tidak pernah saat runtime. Keluarannya berupa biner
spesifik target (PTX, HSACO, SPIR-V, atau Metal AIR) yang disematkan ke
dalam executable dan dimuat oleh runtime pada peluncuran kernel
pertama.

### Caching {#caching}

Biner kernel terkompilasi di-cache dengan kunci
`(vbc_fingerprint, target, opt_level)` sehingga pembangunan ulang
inkremental hanya menyentuh kernel yang VBC-nya benar-benar berubah.
Biaya kompilasi kernel pembangunan pertama dibayarkan sekali per
suntingan, bukan per eksekusi program.

### Mengapa JIT bukan tingkat eksekusi produksi {#why-jit-is-not-a-production-execution-tier}

Dua tingkat eksekusi **produksi** Verum adalah interpreter VBC
Tingkat 0 dan biner asli terkompilasi AOT Tingkat 1. Mode JIT
eksperimental tersedia di kompilator — `CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) yang
menggunakan `ExecutionEngine` LLVM, dan `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) yang menggunakan
`ExecutionEngine` MLIR — ditujukan untuk *hot-reload* interaktif dan
pengembangan inkremental, *bukan* untuk merilis kode produksi.

Alasan untuk menjaga JIT tetap berada di luar daftar tingkat produksi:

* Interpreter Tingkat 0 sudah dimulai dalam milidetik dan menangani
  set instruksi VBC lengkap (termasuk opcode kubikal, HoTT, dan
  autodiff).
* Jalur AOT Tingkat 1 menghasilkan kode asli dengan optimasi LLVM penuh
  dan latensi pemanasan nol.
* Mempromosikan JIT menjadi tingkat produksi ketiga akan memperluas
  matriks verifikasi backend (interpreter × JIT × AOT, masing-masing
  dengan penurunan tingkat CBGR-nya sendiri) tanpa melayani beban kerja
  produksi yang belum tercakup oleh dua tingkat yang sudah ada.

Titik masuk JIT eksperimental hanya dapat dijangkau bila memilih
`CompilationMode::Jit` atau `CompilationMode::MlirJit` secara eksplisit;
alur kanonis `verum run` dan `verum build` masing-masing diarahkan
melalui interpreter Tingkat 0 dan backend AOT Tingkat 1.

### Biner GPU {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` menyediakan utilitas inspeksi
dan verifikasi MLIR (`GpuBinary`, `gpu_binaries`, `outlined_modules`,
`verify_emission`) atas atribut `gpu.binary` dan `#gpu.object` yang
dipancarkan oleh pipeline penurunan GPU, memeriksa modul perangkat yang
telah dipisahkan (*outlined*) sebelum penautan asli.

## Penurunan autodiff {#autodiff-lowering}

Diferensiasi otomatis memiliki jalur kompilator dan interpreter yang
terpisah. Fase [`@differentiable`](/id/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
kompilator membangun deklarasi turunan dari AST sumber. Perekaman
interpreter skalar diimplementasikan di
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
tempat aritmetika yang dieksekusi menyumbangkan operasi ke pita
gradien.

Metode sumber numerik terpilih menggunakan pemanggilan interpreter biasa,
mempertahankan koneksi gradien untuk
[jalur penerima dan argumen skalar yang didukung](/id/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Hal ini terpisah dari penurunan GPU MLIR. AOT CPU, gradien tensor, dan
diferensiasi kernel GPU memerlukan validasinya sendiri; kontrol
interpreter skalar tidak menetapkan dukungan fusi atau gradien asli.

## Penautan {#linking}

`link.rs` menggerakkan pembungkus LLD bawaan (`verum_llvm_sys::lld`)
dan mendefinisikan konfigurasi penautan **tanpa libc** untuk setiap
platform. Batas runtime AOT yang dihasilkan yang diwajibkan adalah:

- **Linux**: `lld` (varian ELF). Tanpa libc, tanpa libm, tanpa
  libpthread — operasi runtime harus menggunakan syscall langsung.
- **macOS**: `lld` (varian Mach-O) yang hanya menautkan
  `libSystem.B.dylib`, batas sistem Apple yang didukung.
- **Windows**: `lld-link` yang hanya menautkan `ntdll.dll` +
  `kernel32.dll` — tanpa MSVC CRT, tanpa UCRT.
- **FreeBSD**: `lld` (varian ELF) dengan syscall langsung.
- **Kompilasi silang**: setiap keputusan codegen per platform membaca
  **triple** target melalui `target_triple.rs`, jangan pernah
  `#[cfg(target_os)]` milik host — lihat
  [arsitektur tanpa libc](/id/docs/architecture/no-libc-architecture)
  untuk apa yang dijaminnya dan apa yang masih terbuka. `verum`
  **tidak** membundel sysroot atau cross-linker; tautan akhir
  memerlukan toolchain targetnya sendiri, yang dipasang secara
  terpisah.

Cadangan penggerak kompilator belum mengaktifkan konfigurasi tanpa libc
penuh secara bawaan. Beberapa operasi runtime yang dihasilkan juga masih
mempertahankan pemanggilan libc. Audit executable AOT akhir; keberadaan
`NoLibcConfig` bukanlah bukti bahwa setiap tautan telah sesuai.
CLI/interpreter host dapat menggunakan libc di bawah persyaratan
kompatibilitas target bersihnya yang terpisah.

Opsi LTO:
- `thin` (bawaan): cepat, *inlining* yang baik.
- `full`: lebih lambat, optimasi lintas-modul maksimum.

Lihat **[arsitektur tanpa libc](/id/docs/architecture/no-libc-architecture)**
untuk seperangkat aturan lengkap dan prosedur audit tautan per platform
(`readelf` / `otool` / `dumpbin`).

## Informasi debug {#debug-information}

- **DWARF** di Linux / macOS.
- **PDB** di Windows.
- Debugging tingkat sumber: variabel, tipe, ekspresi.
- **Kesadaran header CBGR**: debugger dapat mencetak generasi dan
  *epoch* dengan rapi (*pretty-print*).

## Tata letak artefak {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (executable asli terkompilasi)
├── release/
│   └── <name>         (executable asli teroptimasi)
└── cog-vbca/
    └── <name>.vbca    (arsip cog prakompilasi dari `verum cog precompile`)
```

Pembongkaran VBC tekstual (`<input>.vbc.txt`) bersifat opsional melalui
`verum build --emit-vbc` alih-alih dipancarkan tanpa syarat pada setiap
build. Arsip cog prakompilasi (`.vbca`) membundel bytecode VBC dan
metadata untuk digunakan kembali lintas modul.

## Lihat juga {#see-also}

- **[Kontrak intrinsik dan ABI](/id/docs/architecture/intrinsic-and-abi-contracts)**
  — otoritas pengiriman intrinsik VBC, penurunan tanpa shim C, dan
  kontrak ABI.
- **[Bytecode VBC](/id/docs/architecture/vbc-bytecode)** — masukan bagi
  codegen.
- **[Tingkat runtime](/id/docs/architecture/runtime-tiers)** — kapan
  masing-masing backend berjalan.
- **[Arsitektur tanpa libc](/id/docs/architecture/no-libc-architecture)** —
  batas OS AOT dan pengauditan tautan.
- **[Bahasa → FFI](/id/docs/language/ffi)** — batas FFI yang dihadapi
  pengguna.
