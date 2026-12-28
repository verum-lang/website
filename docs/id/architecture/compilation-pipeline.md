---
sidebar_position: 2
title: "Pipeline Kompilasi"
description: "Fase menyeluruh dari kompilator Verum yang mengutamakan VBC (VBC-first) — penguraian langsung ke AST, registrasi meta, verifikasi, analisis semantik, penurunan VBC, monomorfisasi, eksekusi, dan penautan."
locale: "id"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/id/docs/architecture/compilation-pipeline"
---

# Pipeline Kompilasi {#compilation-pipeline}

Kompilator memiliki **arsitektur yang mengutamakan VBC (VBC-first)**: setiap program diturunkan
ke bytecode Verum (VBC), dan VBC tersebut diinterpretasikan (Tingkat 0) atau dikompilasi
menjadi kode native melalui LLVM (Tingkat 1). Orkestrasi berada di
`verum_compiler::pipeline::CompilationPipeline`.

## Mulai cepat {#quick-start}

Kompilasi dan eksekusi modul berkas tunggal dengan tipe penyempurnaan sehingga setiap tahap pipeline — penguraian, resolusi, pemeriksaan tipe, verifikasi, penurunan VBC, dan eksekusi — berjalan dari ujung ke ujung:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Debugging berdasarkan fase {#debugging-by-phase}

| Gejala kegagalan | Fase pipeline | Crate pemilik | Perintah / flag diagnostik |
|---|---|---|---|
| Sintaks / token tak terduga / kata cadangan (`E071`) | Fase 1 (Leksing & Penguraian) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| `@macro` tidak dikenal, evaluasi meta, atau literal bertag | Fase 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Kegagalan penyempurnaan / `requires` / `ensures` (`E500`) | Fase 3a (Verifikasi) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Ketidakcocokan tipe (`E400`), protokol (`E405`), atau peminjaman (`E312`) | Fase 4 (Semantik) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| Galat pelolosan `&checked T` (`E310`) atau pemeriksaan CBGR tak terduga | Fase 4 (Pelolosan CBGR) | `verum_cbgr` | `verum analyze --escape` |
| Konteks tak terdefinisi (`E605`) atau penolakan `Send`/`Sync` | Fase 4b–4c | `verum_types` | `verum check` |
| Penurunan VBC / trap interpreter atau pembangkitan kode LLVM AOT | Fase 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## Bentuk tingkat tinggi {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Sumber (.vr)"]]

    subgraph FE["FRONTEND · fase 0–4"]
        direction TB
        F0["0 · persiapan stdlib<br/><i>VBC tertanam, di-cache lintas build</i>"]
        F1["1 · leksing → penguraian<br/><i>verum_fast_parser</i>"]
        F2["2 · registri meta + registrasi AST"]
        F29["2.9 · gerbang keamanan<br/><i>[safety] unsafe/ffi/kapabilitas</i>"]
        F3["3 · ekspansi makro + pemrosesan literal"]
        F3A["3a · verifikasi kontrak (SMT)"]
        F3B["3b · pemeriksaan ulang gerbang keamanan"]
        F4["4 · analisis semantik<br/><i>inferensi tipe · CBGR</i>"]
        F4A["4a · kompilasi autodiff"]
        F4B["4b · validasi sistem konteks"]
        F4C["4c · validasi Send/Sync"]
        F4D["4d · analisis dependensi"]
        F4E["4e · validasi batas FFI"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["BACKEND VBC · fase 5–7"]
        direction TB
        B5["5 · pembuatan kode VBC<br/><i>verum_vbc::codegen</i>"]
        B6["6 · monomorfisasi VBC"]
        B7{{"7 · eksekusi (dua mode)"}}
        B7A["Interpreter<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → native<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · penautan akhir (khusus AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Eksekutable (AOT) / hasil interpretasi"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Peta fase {#phase-map}

| # | Fase | Paralel? | Berkas utama |
|---|---|---|---|
| 0   | Persiapan stdlib                       | sekali per build       | `phases/phase0_stdlib.rs` |
| 1   | Leksikal & penguraian                  | per-berkas             | `verum_lexer`, `verum_fast_parser` |
| 2   | Registri meta & registrasi AST         | sekuensial             | `phases/meta_registry_phase.rs` |
| 2.9 | Gerbang keamanan                       | per-modul              | `phases/safety_gate.rs` — menolak `unsafe` / `@ffi` berdasarkan konfigurasi `[safety]` |
| 3   | Ekspansi makro & pemrosesan literal    | sekuensial             | `phases/macro_expansion.rs` |
| 3a  | Verifikasi kontrak (SMT)               | per-kewajiban          | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Pemeriksaan ulang gerbang keamanan     | per-modul              | Gerbang yang sama seperti 2.9, dijalankan ulang di dalam `phase_type_check` untuk pertahanan berlapis |
| 4   | Analisis semantik (tipe + CBGR)        | per-modul              | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Pemeriksaan tipe arsitektural    | per-modul              | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — memeriksa deklarasi `@arch_module(...)` melalui `verum_kernel::arch_phase` |
| 4a  | Kompilasi autodiff                     | per `@differentiable`  | `phases/autodiff_compilation.rs` |
| 4b  | Validasi sistem konteks                | per-fungsi             | `phases/context_validation.rs` — diatur oleh `[context].enabled` |
| 4c  | Validasi Send/Sync                     | per-modul              | `phases/send_sync_validation.rs` |
| 4d  | Analisis dependensi                    | per-modul              | `phases/dependency_analysis.rs` — penegakan profil target (`no_std` / `no_alloc`) |
| 4e  | Validasi batas FFI                     | per-modul              | `phases/ffi_boundary.rs` — diatur oleh `[safety].ffi` |
| 4f  | Deteksi titik masuk                    | sekali per build       | `phases/entry_detection.rs` — memilih `fn main` atau pembungkus skrip |
| 4g  | Registrasi kontrak terverifikasi       | sekali per build       | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` untuk sisi bukti) |
| 4h  | Pemeriksaan pelepasan jembatan         | per-jembatan           | `phases/bridge_discharge_check.rs` — melepaskan aksioma IOU Diakrisis |
| 5   | Pembuatan kode VBC                     | per-fungsi             | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Konstruksi CFG                         | per-fungsi             | `phases/cfg_constructor.rs` (hanya jalur verifikasi) |
| 5b  | Ekspansi delegasi                      | per-fungsi             | `phases/delegate_expansion.rs` (jalur kompilasi) |
| 6   | Monomorfisasi VBC                      | per-spesialisasi       | `phases/vbc_mono.rs` |
| 6a  | Optimasi (jalur verifikasi)            | per-fungsi             | `phases/optimization.rs` di atas MIR `phases/mir_lowering.rs` — eliminasi batas / eliminasi CBGR / kewajiban SMT-VC berada di sini, BUKAN di jalur utama |
| 6b  | Fase verifikasi                        | per-kewajiban          | `phases/verification_phase.rs` — menggerakkan gradien verifikasi bertahap + pengiriman router kapabilitas |
| 7   | Eksekusi — Tingkat 0 (interpretasi)    | per-target             | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Eksekusi — Tingkat 1 (AOT)             | per-target             | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Penautan akhir                         | sekuensial             | `phases/linking.rs` + LLD tertanam |

:::note{title="MIR *tidak* berada di pipeline utama"}
Kompilator berisi infrastruktur MIR, tetapi hanya digunakan oleh subsistem
**verifikasi** dan **optimasi lanjutan** (pembuatan kewajiban SMT,
eliminasi batas yang sadar penyempurnaan). Jalur kompilasi utama berjalan
**TypedAST → VBC → eksekusi**, tidak pernah melalui MIR.
:::

## Fase 0 — Persiapan stdlib {#phase-0-stdlib-preparation}

Kompilasi normal menggunakan metadata pustaka standar tertanam untuk pemeriksaan
tipe dan arsip VBC prakompilasi untuk pembuatan kode. Registri modul berbasis
arsip yang lengkap dapat digunakan ulang di dalam proses kompilator; registri
yang dibatasi pada satu penutupan impor tidak di-cache sebagai registri lengkap.

Pohon sumber pustaka standar yang dipilih secara eksplisit diuraikan dan
didaftarkan dalam sesi kompilasi saat ini, mempertahankan identitas berkas
sumbernya. `verum check` memuat deklarasi pustaka standar dan memeriksa tipe
tanpa menghasilkan atau mengeksekusi VBC.

## Fase 1 — Leksikal & penguraian {#phase-1-lexical-parsing}

- Tokenisasi melalui `verum_lexer` (pemindai tulisan tangan native tanpa dependensi dengan frame tumpukan terbatas O(1)).
- Penguraian recursive-descent prediktif melalui `verum_fast_parser` langsung ke
  AST kompilator (`verum_ast::Module`).
- Penemuan titik masuk (`main`, `@test`, `@bench`).

Penguraian tingkat berkas berjalan secara paralel di seluruh inti CPU.

:::note{title="AST jalur kompilasi vs pohon sintaksis lossless IDE"}
`verum_fast_parser` mengurai langsung ke AST kompilator dan **tidak** membangun
pohon sintaksis red-green lossless. Pohon red-green yang lossless dan inkremental
(`verum_parser` / `verum_syntax`, melalui `LosslessParser` dan
`IncrementalDocument`) khusus untuk IDE/LSP (`verum_lsp`) dan bukan merupakan
bagian dari pipeline kompilasi.
:::

## Fase 2 — Registri meta & registrasi AST {#phase-2-meta-registry-ast-registration}

Mendaftarkan setiap `@derive`, penangan tagged-literal, atribut `@verify`,
dan `meta fn` yang didefinisikan pengguna ke dalam `MetaRegistry` global.
Hal ini membuat Fase 3 independen terhadap urutan — sebuah makro dapat merujuk
ke tipe yang didefinisikan lebih akhir di dalam berkas yang sama.

Fungsi meta posisi-ekspresi bawaan `@name(...)` divalidasi terhadap
registri `verum_ast::meta_fn` tunggal yang otoritatif, yang mencatat aritas
setiap nama, ekspektasi argumen per posisi, dan status implementasinya.
Pengurai (`verum_fast_parser`), pemeriksa tipe (`verum_types`), dan pembuat
kode VBC (`verum_vbc`) semuanya merujuk pada tabel yang sama ini; atribut
deklarasi divalidasi secara terpisah. Fungsi meta cadangan yang berstatus
`Unimplemented` ditolak di titik pemanggilan alih-alih diberi tipe atau
diturunkan secara diam-diam.

## Fase 3 — Ekspansi makro & pemrosesan literal {#phase-3-macro-expansion-literal-processing}

- Makro prosedural (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal`, dan `@interpolation_handler`).
- Penguraian tagged-literal (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). Pada
  pipeline CLI bawaan, `json#` dan `sh#` menerima pemeriksaan struktural pada
  waktu penguraian dan `sh#` diturunkan dengan *escaping* argumen shell secara
  otomatis; tag lainnya memerlukan penangan waktu-kompilasi eksplisit atau
  pengurai tingkat pustaka alih-alih penolakan pipeline otomatis (lihat
  **[literal bertag](/id/docs/language/tagged-literals)**).
- Penegakan higienitas `quote` / splice / `lift` (lihat
  **[metapemrograman](/id/docs/language/meta/quote-and-hygiene)**).

Literal kontrak (`contract#"..."`) diuraikan di sini dan diverifikasi pada
Fase 3a.

## Fase 3a — Verifikasi kontrak {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB obligation  →  solver  →  verified
```

- Mengumpulkan kewajiban kontrak dari literal `contract#`.
- Menerjemahkan ke SMT-LIB melalui `verum_smt::expr_to_smtlib`.
- Mengirimkan ke solver tunggal atau eksekutor portofolio sesuai mode
  `@verify(...)` fungsi tersebut.
- Menggagalkan build dengan contoh tandingan (counter-example) jika terjadi pelanggaran.

Tahap ini berjalan antara Fase 3 dan Fase 4 karena pembuktian kontrak mungkin
merujuk predikat terefleksi yang didaftarkan di Fase 2, tetapi harus diselesaikan
sebelum pemeriksa tipe melihat fungsi yang dianotasi.

## Fase 4 — Analisis semantik {#phase-4-semantic-analysis}

Penerimaan pustaka standar dan API kompilator umum berbagi pelari worker
pemeriksaan sumber yang terurut. Graf deklarasi lengkap didaftarkan sebelum
pemeriksaan dimulai. Setiap pemilik sumber menerima status inferensi dan
solver-nya sendiri; worker berbagi graf deklarasi, bukan pengikatan yang
diinferensikan. Kegagalan modul independen dikumpulkan dalam urutan sumber,
termasuk ketika pemeriksaan menggunakan beberapa worker.

Pemanggil yang menyematkan kompilator mengonfigurasi `CommonPipelineConfig.source_threads`
dengan batas worker bukan nol. Nilai default-nya adalah satu, memungkinkan
aplikasi host mengoordinasikan permintaan kompilasi konkuren. Produksi pustaka
standar menggunakan `verum stdlib precompile --threads N`. Kontrol ini
memparalelkan pemeriksaan sumber; penurunan VBC dan publikasi arsip tetap
sekuensial. Jejak worker mempertahankan subscriber pelacakan pemanggil dan
menyebutkan modul sumber.

- **Inferensi dua arah (bidirectional inference)** (`verum_types::infer`).
- **Tipe penyempurnaan (refinement types)** — dipersempit oleh analisis aliran jika memungkinkan;
  predikat yang belum terselesaikan menjadi kewajiban SMT pada fase ini.
  `DependentVerifier` berjalan di sini, sebagai sub-langkah analisis semantik,
  bukan sebagai fase terpisah di kemudian hari.
- **Klausa konteks** — `using [...]` diselesaikan; subtyping kapabilitas
  diperiksa.
- **Analisis CBGR** — setiap `&T` menerima anotasi tingkat
  (managed / checked / unsafe) melalui rangkaian analisis referensi
  multi-modul yang didokumentasikan dalam
  **[internal CBGR](/id/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Jembatan kubikal (cubical bridge)** — nilai `Type.Eq` diterjemahkan melalui
  `verum_types::cubical_bridge` ke term kubikal sebelum unifikasi.

Hasil verifikasi yang memasok fase berikutnya diproduksi di sini sebagai
**sub-langkah penyempurnaan / DependentVerifier Fase 4**, yang bersama dengan
sub-langkah kontrak Fase 3a mencakup semua hal yang diminta untuk diselesaikan
lapisan SMT. Lihat
**[pipeline verifikasi](/id/docs/architecture/verification-pipeline)**
untuk detail internal di sisi solver.

## Fase 4a — Kompilasi autodiff {#phase-4a-autodiff-compilation}

[Fase autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
membaca modul AST sumber, membangun graf komputasi untuk fungsi `@differentiable`
yang didukung, dan memancarkan fungsi turunan sebagai deklarasi AST.
Transformasi kompilator ini terpisah dari perekaman runtime aritmetika skalar
milik interpreter maupun dari penurunan GPU MLIR.

Lihat [diferensiasi otomatis](/id/docs/stdlib/math#layer-6-automatic-differentiation)
untuk API-nya dan [gradien interpreter skalar](/id/docs/stdlib/math#scalar-gradients-in-the-interpreter)
untuk perilaku pemanggilan terbatas. Hasil gradien interpreter tidak
memvalidasi pendamping turunan yang dihasilkan atau diferensiasi native.

## Fase 4b — Validasi sistem konteks {#phase-4b-context-system-validation}

Memvalidasi bahwa setiap klausa `using [...]` memiliki `provide` yang cocok
di setiap jalur pemanggilan, menegakkan pelemahan kapabilitas, dan menolak
konteks runtime terlarang yang dideklarasikan melalui batasan negatif `!Context`
(seperti `!Network` atau `!Database`; kemurnian waktu-kompilasi diperiksa
secara terpisah melalui properti komputasional `pure fn`).

Juga menjalankan penegakan Send/Sync untuk nilai yang melintasi `spawn`.

Kontrak `extern "C"` / `ffi { ... }` divalidasi di sini — kontrak batas
(`memory_effects`, `errors_via`, `@ownership`) harus konsisten dengan
tanda tangan yang dideklarasikan.

Fase 4a dan 4b berjalan paralel setelah pemeriksaan tipe inti pada Fase 4.

## Fase 5 — Pembuatan kode VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` menurunkan TypedAST ke bytecode VBC fungsi demi
fungsi. Setiap fungsi dalam program — termasuk stdlib — berakhir
sebagai VBC.

- **Opcode**: set instruksi VBC (lihat [bytecode VBC](/id/docs/architecture/vbc-bytecode)).
- **Opcode CBGR**: Penurunan sadar tingkat memancarkan `Ref` / `RefMut` untuk
  referensi Tingkat 0, `RefChecked` untuk Tingkat 1 (terbukti aman oleh kompilator),
  dan `RefUnsafe` untuk Tingkat 2.
- **Penghapusan kubikal (cubical erasure)**: term path, transport, dan univalence
  diturunkan menjadi identitas / no-op (penghapusan bukti diaktifkan secara default melalui
  `[codegen] proof_erasure = true`).

## Fase 6 — Monomorfisasi VBC {#phase-6-vbc-monomorphization}

Fungsi generik dispesialisasikan per tipe argumen konkret. Instansiasi
duplikat dideduplikasi melalui hashing struktural, dan cache
monomorfisasi (`[codegen] monomorphization_cache = true`) menggunakan ulang
spesialisasi di seluruh build inkremental.

## Fase 7 — Eksekusi (model dua tingkat) {#phase-7-execution-two-tier-model}

### Tingkat 0 — interpretasi {#tier-0-interpretation}

`phase_interpret` menjalankan VBC secara langsung dengan pemeriksaan keamanan penuh.
Digunakan oleh `verum run app.vr` berkas tunggal, `verum run --interp`,
`verum test --interp`, `verum bench --interp`, pengujian `@property` secara
default, eksekusi Studio, dan evaluasi `meta fn` di dalam Fase 2–4.

### Tingkat 1 — AOT {#tier-1-aot}

`run_native_compilation` menurunkan VBC → LLVM IR melalui
`verum_codegen::llvm::VbcToLlvmLowering`, menjalankan pipeline optimasi LLVM,
memancarkan berkas objek, dan meneruskannya ke **Penautan Fase 7.5**
di bawah ini. Dipicu oleh `verum build`, `verum run --aot`, eksekusi
bawaan `verum test` dan `verum bench`, atau `[codegen] tier = "aot"` di
`Verum.toml` (default untuk eksekusi proyek; atur
`[codegen] tier = "interpret"` atau lewati `--interp` untuk menjalankan
proyek melalui interpreter; flag CLI eksplisit menimpa pengaturan manifes).

:::note{title="Pembatas worker sebelum LLVM"}
LLVM menginisialisasi registri pass back-end-nya secara malas melalui
variabel statis lokal fungsi. Agar inisialisasi tersebut bebas dari race condition
di seluruh kumpulan fase paralel, pipeline menginisialisasi target pada thread
utama sebelum worker mana pun dibuat, lalu mengeluarkan pembatas fan-out / fan-in
tepat sebelum codegen sehingga setiap worker telah menyelesaikan fase
sebelumnya saat LLVM disentuh. Hal ini menjaga build AOT berulang tetap
deterministik pada setiap host yang didukung.
:::

### Jalur ganda: GPU melalui MLIR {#dual-path-gpu-via-mlir}

Fungsi yang dianotasi `@device(GPU)` (atau dipilih secara otomatis ketika operasi
tensor melebihi ambang batas biaya) melewati
`verum_codegen::mlir::VbcToMlirGpuLowering`: VBC →
`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR hanya digunakan untuk GPU** — kode CPU selalu melalui LLVM.

## Fase 7.5 — Penautan akhir (khusus AOT) {#phase-7-5-final-linking-aot-only}

Verum menyertakan **LLD tertanam** dan juga memiliki jalur penautan penggerak kompilator.
Dependensi akhir bergantung pada jalur yang dipilih dan input target.

- **Kontrak AOT tanpa libc**: intrinsik runtime yang dipancarkan harus menggunakan syscall langsung
  di Linux/FreeBSD, libSystem di macOS, dan kernel32/ntdll di Windows,
  tanpa glibc, musl, atau CRT Windows. Jalur runtime dan linker saat ini
  tidak semuanya memenuhi persyaratan ini; audit keluaran aktualnya.
  Lihat **[arsitektur tanpa libc](/id/docs/architecture/no-libc-architecture)**.
- **Varian LLD**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF
  (Windows).
- **LTO**: thin secara default (dapat dikonfigurasi di `[linker]` / `[lto]`).
- **Target**: x86_64, aarch64, riscv64, wasm32, plus profil tertanam
  seperti `thumbv7em` dan `riscv32imac`.

## Strategi paralelisasi {#parallelisation-strategy}

| Fase   | Pekerjaan                    | Granularitas                         |
|--------|------------------------------|--------------------------------------|
| 0      | stdlib                       | sekali per build                     |
| 1      | penguraian                   | per-berkas                           |
| 2      | registri meta                | sekuensial                           |
| 3      | ekspansi                     | sekuensial                           |
| 3a     | verifikasi kontrak           | per-kewajiban (pool SMT)             |
| 4      | semantik + CBGR              | per-modul                            |
| 4a     | autodiff                     | per fungsi `@differentiable`         |
| 4b     | konteks / ffi / Send-Sync    | per-fungsi                           |
| 5      | pembuatan kode VBC           | per-fungsi                           |
| 6      | monomorfisasi                | per-spesialisasi                     |
| 7      | eksekusi (interp atau AOT)   | per-target                           |
| 7.5    | penautan                     | sekuensial (LTO butuh seluruh program) |

```mermaid
flowchart TD
    P0["Fase 0 · stdlib<br/><i>sekali</i>"]
    P1["Fase 1 · penguraian<br/><i>per-berkas</i>"]
    P2["Fase 2 · registri meta<br/><i>sekuensial</i>"]
    P3["Fase 3 · ekspansi<br/><i>sekuensial</i>"]
    P3A["Fase 3a · verifikasi kontrak<br/><i>per-kewajiban, pool SMT</i>"]
    P4["Fase 4 · semantik + CBGR<br/><i>per-modul</i>"]
    P4A["4a · autodiff"]
    P4B["4b · konteks / ffi / Send-Sync"]
    P5["Fase 5 · codegen VBC<br/><i>per-fungsi</i>"]
    P6["Fase 6 · monomorfisasi<br/><i>per-spesialisasi</i>"]
    P7["Fase 7 · eksekusi<br/><i>per-target</i>"]
    P75["Fase 7.5 · penautan<br/><i>sekuensial, seluruh program</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Kompilasi inkremental {#incremental-compilation}

Lihat **[kompilasi inkremental](/id/docs/architecture/incremental-compilation)**
untuk batas cache, kunci invalidasi, dan perintah inspeksi. Setiap tahap
menggunakan direktori cache dan pemeriksaan validitasnya sendiri alih-alih satu
cache terpadu:

- **Cache bytecode skrip** (`~/.verum/script-cache/`, dikelola oleh
  `verum cache`): dikunci oleh ringkasan konten biner kompilator, byte sumber,
  penutupan dependensi, flag kompilasi, dan skema bytecode.
- **Cache objek AOT native** (`target/aot-object-cache/`): dikunci oleh
  ringkasan konten biner kompilator, konten sumber, input pustaka standar,
  target, dan konfigurasi penurunan; dilewati untuk proyek multi-modul yang
  digabungkan, LTO, atau emisi IR langsung.
- **Cache verifikasi SMT** (`.verum/verify-cache`, ditambah
  `target/.verum_cache/closure-hashes/` untuk `--closure-cache`): dikunci oleh
  sidik jari kewajiban SMT-LIB kanonik dan tupel versi solver.
- **Cache stdlib lokal proyek** (`target/.verum-cache/core/`): men-cache
  metadata pustaka standar lokal saat membangun terhadap input stdlib pohon
  sumber; build normal menyematkan arsip prakompilasi.
- **Cache ringkasan linter** (`target/lint-cache/`): dikunci oleh `LintConfig`
  dan hash versi kompilator ditambah jalur dan byte sumber per-berkas.

## Diagnostik pipeline {#pipeline-diagnostics}

Format keluaran ilustratif `verum build --timings`:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Cold start — bagian yang bukan program Anda {#cold-start-the-part-that-is-not-your-program}

Angka per-fase di atas adalah biaya *kode Anda*. Secara terpisah dari
angka tersebut, setiap pemanggilan membayar biaya tetap untuk menyediakan pustaka
standar: kompilator menyertakan arsip bytecode prakompilasi bersama metadata
pemeriksaan tipe dan indeks graf pemanggilannya, dan semuanya dimuat sebelum
sumber Anda dilihat.

Batas bawah ini adalah alasan mengapa program empat baris tidak dikompilasi
dalam waktu sepadan empat baris, dan mengapa angka throughput (LOC/detik pada modul
besar) serta waktu wall-clock program kecil adalah dua pengukuran yang berbeda.
Kutip keduanya, dan ukur secara terpisah: throughput pada input besar, cold
start pada `main` kosong.

Hal-hal yang menggeser batas bawah ini, dalam urutan yang berpengaruh:

* **Apa yang dinamai program Anda.** Pemuat menelusuri graf pemanggilan dari
  nama-nama yang dirujuk modul Anda dan hanya mendekode entri arsip yang
  dijangkaunya. Program yang tidak menyentuh apa pun memuat segelintir entri; program
  yang membangun `List` memuat lebih banyak; `mount core.*` memuat sangat banyak
  (lihat [modul](/id/docs/language/modules)).
* **Indeks graf pemanggilan diprakomputasi** pada waktu build dan dibaca sebagai
  byte, sehingga tidak dibangun ulang per pemanggilan.
* **Metadata pemeriksaan tipe didekode pada penggunaan pertama**, bukan per berkas.

Jika Anda mengejar build yang lambat, pisahkan keduanya sebelum mengoptimalkan:
kompilasikan `main` kosong untuk melihat batas bawahnya, lalu modul asli Anda. Jika
yang kosong menyumbang sebagian besar waktu, perbaikannya bukan berada di kode Anda.

### Jejak (breadcrumbs) saat kegagalan {#breadcrumbs-on-failure}

Setiap fase mendorong breadcrumb RAII (`verum_error::breadcrumb`) sehingga
jika pipeline mengalami panik atau crash dengan sinyal fatal, laporan yang
dipancarkan di `~/.verum/crashes/` menyebutkan fase terakhir yang sedang
berjalan beserta konteks per-fasenya (berkas yang sedang dikompilasi, nama modul,
dll.). Lihat **[Perkakas → Diagnostik crash](/id/docs/tooling/diagnostics)**
untuk tata letak laporan dan alur kerja `verum diagnose`.

## Lihat juga {#see-also}

- **[Pipeline verifikasi](/id/docs/architecture/verification-pipeline)**
  — detail internal SMT Fase 3a / Fase 4.
- **[Kompilasi inkremental](/id/docs/architecture/incremental-compilation)**
  — sidik jari (fingerprinting), strategi cache, performa.
- **[Lingkungan eksekusi (θ+)](/id/docs/architecture/execution-environment)**
  — bagaimana memori / kapabilitas / pemulihan / konkurensi menyatu saat runtime.
- **[Bytecode VBC](/id/docs/architecture/vbc-bytecode)** — keluaran Fase 5.
- **[Tingkat runtime](/id/docs/architecture/runtime-tiers)** — model Tingkat 0 /
  Tingkat 1 tempat Fase 7 dieksekusi.
- **[Pembuatan kode (Codegen)](/id/docs/architecture/codegen)** — detail LLVM / MLIR
  di balik Fase 7 AOT.
