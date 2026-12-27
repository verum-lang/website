---
sidebar_position: 1
title: Ikhtisar Arsitektur
description: "Arsitektur berlapis kompiler Verum — mengutamakan VBC (bytecode Verum), SMT dengan perutean kapabilitas, dan pembedaan dua makna \"tingkat\" (tier)."
locale: "id"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/id/docs/architecture/overview"
---

# Ikhtisar Arsitektur {#architecture-overview}

Verum adalah kompiler yang **mengutamakan VBC** (*VBC-first*): setiap program diturunkan ke VBC (bytecode Verum), dan VBC dieksekusi melalui **dua tingkat eksekusi produksi** — **juru bahasa VBC Tingkat 0** atau **kode asli LLVM AOT Tingkat 1**. Jalur pendamping **MLIR AOT** mengompilasi kernel `@device(gpu)` secara *ahead-of-time* menjadi biner GPU yang disematkan ke dalam berkas eksekusi akhir. Titik masuk JIT eksperimental (`execute_llvm_jit` dan `run_mlir_jit` di `verum_compiler::pipeline`, di balik gerbang `CompilationMode::Jit` dan `CompilationMode::MlirJit`) tersedia untuk pengembangan interaktif dan muat-ulang panas (*hot-reload*), tetapi JIT bukan tingkat eksekusi produksi.

**"Tingkat" (*tier*) bermakna dua hal yang berbeda dalam basis kode ini, dan mencampuradukkannya adalah kesalahan pembacaan paling umum pada halaman ini.** Tingkat eksekusi adalah Tingkat 0 (juru bahasa VBC) dan Tingkat 1 (kompiler asli LLVM AOT). Tingkat CBGR (referensi generasional berbasis kapabilitas) adalah ketiga jenis referensi — `&T` (diperiksa saat waktu jalan), `&checked T` dan `&unsafe T` (nol beban pemeriksaan dereferensi di bawah AOT) — dan itulah yang dinamai `CbgrTier::Tier0/1/2` di `verum_vbc`.
Kompiler ini merupakan ruang kerja Rust beranggotakan 43 *crate* yang disusun ke dalam lima lapisan, ditambah Lapisan 1.5 tipis berisi definisi tipe protokol bersama untuk memutus ketergantungan melingkar antara sistem tipe dan backend SMT.

## Mulai cepat {#quick-start}

Jalankan program mandiri singkat yang melintasi seluruh tumpukan kompiler — leksing, pengurai, pemeriksa tipe penyempurnaan, pemeriksaan peminjaman CBGR, dan eksekusi VBC:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Jalur bacaan {#reading-paths}

Bergantung pada tujuan Anda di sini:

- **Sekadar ingin menggunakan Verum?** Lewati bagian ini. Buka
  [ikhtisar bahasa](/id/docs/language/overview).
- **Penasaran dengan bagian dalamnya?** Baca halaman ini, lalu
  [pipeline kompilasi](/id/docs/architecture/compilation-pipeline),
  lalu [bytecode VBC](/id/docs/architecture/vbc-bytecode).
- **Ingin berkontribusi pada kompiler?** Baca halaman ini, lalu
  [peta crate](/id/docs/architecture/crate-map),
  lalu *crate* pada area yang Anda sentuh.
- **Menawakutu masalah kompiler?** Temukan *crate* yang relevan di
  [peta crate](/id/docs/architecture/crate-map) dan ikuti kolom `Key files`-nya.
- **Menulis perkakas (fuzzer, linter, penerjemah)?** Baca
  [bytecode VBC](/id/docs/architecture/vbc-bytecode) — VBC adalah
  representasi perantara yang stabil.

## Gambaran besar {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Kode sumber (.vr)"]]

    subgraph L0["Lapisan 0 — Fondasi"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Lapisan 1 — Penguraian"]
        L1A["Jalur kompilasi: verum_lexer (pemindai asli) → verum_fast_parser → verum_ast"]
        L1B["Jalur IDE: verum_parser · verum_syntax (pohon red-green tanpa kehilangan informasi)"]
    end

    subgraph L15["Lapisan 1.5 — Tipe protokol bersama"]
        L15A["verum_protocol_types<br/>definisi tipe bersama (tanpa logika)"]
    end

    subgraph L2["Lapisan 2 — Sistem tipe + verifikasi"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>rangkaian analisis referensi (pelolosan · NLL · Polonius · …)"]
        L2C["verum_smt<br/>lapisan SMT dengan perutean kapabilitas"]
        L2D["verum_verification<br/>VCGen · Hoare · taktik"]
        L2E["verum_modules<br/>resolver · koherensi · pemuat paralel"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>pemeriksa portabel verum-native/1 · inti tepercaya LCF"]
        L2G["verum_core<br/>IR pipeline bertipe"]
    end

    subgraph L3["Lapisan 3 — Eksekusi (mengutamakan VBC)"]
        L3A["verum_vbc<br/>bytecode · juru bahasa Tingkat 0 · pembangkitan kode"]
        L3B["verum_codegen<br/>Tingkat 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Lapisan 4 — Orkestrasi & perkakas"]
        L4A["verum_compiler<br/>pipeline · derives · higienitas"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>ruang kerja Studio · perkakas agen"]
        L4D["verum_stdlib_precompiler<br/>arsip stdlib waktu-kompilasi"]
    end

    OUT[["Berkas eksekusi / hasil interpretasi"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "IR bertipe" --> L3
    L3 --> L4 --> OUT
```

## Sekilas crate utama {#key-crates-at-a-glance}

| Crate | Peran |
|-------|-------|
| `verum_common`         | Primitif tipe semantik (`List`, `Text`, `Map`, …) dan konstanta tata letak bersama. |
| `verum_fast_parser`    | Pengurai turun-rekursif utama — langsung ke AST pada jalur kompilasi. |
| `verum_ast`            | Definisi simpul AST dan registri fungsi-meta. |
| `verum_syntax`         | Pohon *red-green* tanpa kehilangan informasi untuk pemformat dan IDE (tidak berada di jalur kompilasi). |
| `verum_protocol_types` | Definisi tipe protokol / GAT / predikat-CBGR bersama (tanpa logika). |
| `verum_types`          | Inferensi, unifikasi, penyempurnaan, kubikal, dependen, keutuhan (*exhaustiveness*), properti komputasional. |
| `verum_cbgr`           | Rangkaian analisis tingkat referensi (pelolosan, NLL, Polonius, *points-to*, SMT-alias, …). |
| `verum_smt`            | Lapisan SMT dengan perutean kapabilitas — eksekutor portofolio dengan validasi silang antar-adaptor pemecah. |
| `verum_verification`   | Logika Hoare, VCGen, evaluator taktik, pemverifikasi dependen, pemutaran ulang sertifikat. |
| `verum_proof`          | Pemeriksa sertifikat substitusi ganda + NbE `verum-native/1` portabel mandiri dengan `#![forbid(unsafe_code)]`. |
| `verum_kernel`         | Inti kernel pembuktian tepercaya bergaya LCF yang membungkus `verum_proof` beserta pemeriksa-meta, aksioma, dan pengekspor pembukti (*prover*). |
| `verum_source_proof`   | Elaborasi bukti-sumber di luar proses dan pekerja pemutaran ulang terbatas (`verum-source-replay`). |
| `verum_core`           | IR pipeline bertipe — kontrak stabil antara AST dan kernel. |
| `verum_modules`        | Resolusi modul, koherensi, pemuat paralel, resolver cog. |
| `verum_vbc`            | Bytecode, juru bahasa (Tingkat 0), pembangkitan kode VBC, monomorfisasi, format arsip. |
| `verum_codegen`        | Backend LLVM AOT (CPU, Tingkat 1) + MLIR AOT (GPU). |
| `verum_compiler`       | Orkestrasi fase, *derives*, higienitas, stdlib tersemat, kompiler inkremental. |
| `verum_lsp`            | Server LSP 3.17. |
| `verum_dap`            | Server Debug Adapter Protocol. |
| `verum_workbench`      | Host Studio, analisis proyek bersama, dan operasi agen yang ditinjau. |
| `verum_cli`            | Antarmuka baris perintah (biner `verum`). |

Tabel di atas menyoroti komponen utama. Crate pendukung meliputi:

- `verum_lexer`, `verum_ast_derive`, dan `verum_stdlib_precompiler`;
- `verum_error` dan `verum_diagnostics` — tipe galat dan diagnostik;
- `verum_parser` — pengurai IDE inkremental tanpa kehilangan informasi yang digunakan oleh
  `verum_lsp`, `vtest`, dan pengujian integrasi (tidak berada di jalur kompilasi,
  yang langsung melalui `verum_fast_parser`);
- `verum_test_support`, `verum_integration_tests`;
- tujuh crate pengikatan LLVM / MLIR di dalam pohon kode pada `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — proyek ini tidak menggunakan `inkwell` maupun `melior`;
- dua crate pengikatan pemecah SMT internal (`cvc5-sys`, `z3-src`) di balik
  `verum_smt`;
- lima crate pelari di bawah `vcs/`: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Lihat **[peta crate](/id/docs/architecture/crate-map)** untuk peta lengkap *crate*
ruang kerja beserta berkas utama dan titik masuknya.

## Ringkasan pipeline {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · penguraian (verum_fast_parser)"]
    P2["2 · registri meta"]
    P3["3 · ekspansi"]
    P3A["3a · kontrak (SMT)"]
    P4["4 · semantik + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · konteks"]
    P5["5 · pembangkitan kode VBC"]
    P6["6 · monomorfisasi"]
    P7["7 · eksekusi<br/>interp Tingkat 0 · AOT Tingkat 1"]
    P75["7.5 · penautan (khusus AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR **tidak** berada dalam pipeline utama — ia hanya ada untuk melayani
pemverifikasi SMT dan lintasan optimasi lanjutan. Detail fase lengkap:
**[pipeline kompilasi](/id/docs/architecture/compilation-pipeline)**.

## Kematangan kapabilitas {#capability-maturity}

### Produksi {#production}

- Inferensi tipe dua arah dengan penyempitan sensitif-aliran-data (*dataflow-sensitive narrowing*).
- Tipe penyempurnaan dengan pelepasan SMT (*SMT discharge*). `@verify(...)` menerima 27
  ejaan yang memetakan ke tiga tingkat — `runtime`, `static`, dan
  `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed`, dan ketiga varian `coherent_*` semuanya mengerucut ke
  `proof`; strategi yang lebih halus yang dinamainya didistribusikan di hilir oleh
  `VerifyStrategy`, bukan oleh tingkatnya (`verum_verification::level`,
  `VerificationLevel::from_annotation`).
- Tipe dependen — Π, Σ, tipe jalur (*path types*), univalensi komputasional.
- Normalisator kubikal dengan primitif HoTT dan HIT.
- Lapisan SMT dengan perutean kapabilitas yang mengklasifikasikan kewajiban menurut
  tanda tangan teori dan memilih adaptor pemecah terbaik; kewajiban yang ditandai
  jaminan-tinggi dapat divalidasi silang dengan menjalankan beberapa adaptor
  secara paralel.
- Bytecode VBC dengan juru bahasa Tingkat 0 berbasis tabel-dispat.
- Pembangkitan kode LLVM AOT Tingkat 1 dengan penurunan CBGR sadar-tingkat
  (`Ref` / `RefChecked` / `RefUnsafe`) serta modul intrinsik LLVM IR / `.ll`
  langsung tanpa *shim* C/C++ buatan proyek.
- Keamanan memori CBGR — rangkaian analisis multi-modul (analisis pelolosan (*escape analysis*), NLL,
  Polonius, *points-to*, SMT-alias, kepemilikan, masa hidup, konkurensi, …)
  yang memasok keputusan tingkat per referensi.
- Sistem modul: tujuh visibilitas — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected`, dan
  privat secara bawaan (`verum_ast::decl::Visibility`) — ditambah koherensi
  (yatim + tumpang-tindih + spesialisasi), pemeringkatan strategi pemutus-siklus, dan
  pemuatan paralel.
- Konkurensi terstruktur: `async`, `await`, `spawn`, `nursery`,
  eksekutor *work-stealing*.
- Tipe sumber daya yang dihitung oleh kompiler: `type affine T` (paling banyak sekali)
  dan `type linear T` (tepat sekali). Kewajiban tepat-sekali diperiksa
  pada setiap `return` maupun di akhir badan fungsi; parameter fungsi itu sendiri
  dikecualikan, karena parameter masuk dengan cara dipindahkan (*moved in*)
  dan akhir cakupannya adalah tempat ia dihancurkan.
- Atenuasi kapabilitas sebagai tipe: `T with [Read, Write]` dapat dilewatkan
  ke tempat yang mensyaratkan `T with [Read]`, dan tidak sebaliknya
  (`error<E411>`). `T` tanpa pembatasan memenuhi pembatasan apa pun — ia
  tidak menyatakan pembatasan, sehingga melewatkannya sendiri merupakan atenuasi. Perhatikan
  bahwa kata "kapabilitas" ini berbeda dari "SMT dengan perutean kapabilitas",
  yang merujuk pada perutean teori pemecah SMT.
- Server LSP 3.17, server awakutu DAP, ruang kerja Verum Studio, REPL.
- CLI yang mencakup seluruh siklus hidup proyek (`build`, `run`, `test`,
  `check`, `lint`, `fmt`, `audit`, `bench`, `doc`, `doctor`, `publish`, …).

### Tervalidasi {#validated}

- Jalur MLIR GPU AOT (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal) yang dipicu oleh `@device(gpu)`.
- Arsip VBC pembawa-bukti dengan pemutaran ulang substitusi ganda `verum-native/1` +
  NbE (`verum_proof`). `verum export` mendukung `typed-ir` dan `owl2-fs` serta
  menolak ekspor teorema pembantu-bukti eksternal secara fail-closed (kode
  keluar `106`), sementara `verum audit --kernel-soundness` dan
  `--external-prover-replay` mengekspor katalog skema kesahihan-kernel
  38-aturan abstrak untuk Lean, Coq, Isabelle (fragmen struktural), dan Agda
  (inventaris).
- Pembangkitan autodiff (VJP) untuk fungsi `@differentiable`.
- Tipe koinduktif dengan analisis produktivitas.

### Eksperimental {#experimental}

- Mode eksekusi JIT eksperimental (`CompilationMode::Jit` melalui LLVM
  `ExecutionEngine` dan `CompilationMode::MlirJit` melalui MLIR
  `ExecutionEngine`) untuk alur kerja muat-ulang panas interaktif — bukan
  tingkat eksekusi produksi.
- Jalur CPU melalui MLIR (LLVM tetap menjadi backend CPU produksi).
- Refleksi penyempurnaan lanjutan dengan petunjuk instansiasi kuantor.
- Ekstensi logika pemisahan di `verum_verification`.

## Invarian sistem {#invariants-of-the-system}

Invarian berikut berlaku di setiap jalur kode dan setiap fase. Jika Anda
menemukan pengecualian, hampir pasti itu adalah bug:

### 1. VBC adalah satu-satunya representasi perantara {#1-vbc-is-the-single-intermediate}

Setiap program sumber dikompilasi ke VBC. Baik juru bahasa Tingkat 0 maupun
backend LLVM AOT Tingkat 1 tidak mengonsumsi AST mentah secara langsung untuk mengeksekusi
program. Melewati VBC akan memecah semantik antar-tingkat dan merupakan
arah desain yang dilarang.

### 2. Verifikasi bersifat monoton naik di tangga tingkat {#2-verification-is-monotone-up-the-ladder}

Jika sebuah fungsi lolos `@verify(proof)`, fungsi itu lolos setiap tingkat yang lebih longgar
(`static`, `runtime`). Menaikkan tingkat tidak pernah membuat fungsi yang tidak sah
tiba-tiba menjadi sah — hanya membuatnya tidak sah — sehingga pemanggil dapat bergantung pada
jaminan yang lebih ketat dari fungsi yang dipanggilnya.

Ini merupakan sifat desain, bukan pemeriksaan ulang waktu jalan. `VerificationLevel`
(`Runtime`, `Static`, `Proof`) tidak menurunkan `Ord`, dan tidak ada bagian dalam
pipeline yang menjalankan ulang fungsi pada tingkat yang lebih longgar untuk memastikan
implikasinya. Hal ini berlaku karena tingkat-tingkat tersebut tersarang menurut konstruksi —
analisis yang lebih longgar merupakan kewajiban yang secara ketat lebih lemah atas
kondisi verifikasi (VC) yang sama — dan setiap lintasan verifikasi mempertahankan
kemonotonan tersebut.

### 3. Penurunan tingkat CBGR bersifat eksplisit {#3-cbgr-demotions-are-explicit}

Kompiler boleh **mempromosikan** `&T` ke `&checked T` secara diam-diam ketika
analisis pelolosan (*escape analysis*) berhasil. Ia tidak pernah boleh **menurunkan tingkat** secara diam-diam —
`&unsafe T` Tingkat 2 selalu mensyaratkan blok `unsafe` di tingkat kode sumber.

Mengompilasi `fn read(r: &unsafe Cell) -> Int { r.n }` dan memanggilnya sebagai
`read(&unsafe c)` di luar blok `unsafe` akan ditolak:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Konteks merambat; konteks tidak pernah bersifat ambien {#4-contexts-propagate-they-are-never-ambient}

Klausa `using [...]` suatu fungsi bersifat otoritatif. Fungsi yang dipanggil tidak dapat
memperoleh konteks yang tidak disediakan oleh pemanggilnya. Tugas yang dilahirkan (*spawned*)
mewarisi tumpukan konteks induknya secara bawaan, sedangkan penerusan eksplisit
(`spawn using [...]`) membuang semua konteks lainnya.

### 5. Tidak ada alokasi tersembunyi {#5-no-hidden-allocation}

Gunakan `Heap.new(value)` untuk pemilik tunggal dan `Shared.new(value)` untuk
pemilik dengan penghitung referensi. Koleksi dapat memesan penyimpanan dengan
`with_capacity(n)`. Kolam arena mengekspos API alokasinya sendiri.

### 6. Keutuhan diperiksa di tempat yang dapat diputuskan {#6-exhaustiveness-is-checked-where-it-can-be-decided}

`match` atas tipe varian atau `Bool`, tanpa penjaga (*guard*) pada lengan mana pun,
harus mencakup setiap kasus; kasus yang hilang menghasilkan `error<E0601>`, bukan
panik waktu jalan. Pola aktif (*active pattern*) bersifat buram — cabang sapu-jagat `_ => …`
diperlukan bila hanya pola aktif yang menjadi alternatifnya.

Apa yang secara sengaja tidak diperiksa keutuhannya:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // diterima — salah satu lengan memiliki penjaga,
}                            // dan Shade.Blue tidak tercakup sama sekali

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // diterima — Int tidak memiliki himpunan konstruktor
}                            // berhingga untuk diperiksa keutuhannya
```

Penjaga membuat cakupan statis tidak presisi (pemeriksa tidak dapat memutuskan secara
umum apakah `Red if n > 0` mencakup `Red`), dan `Int`, `Float`, serta
`Text` tidak memiliki himpunan konstruktor berhingga untuk dicacah. Pemeriksaan keutuhan
berlaku khusus untuk `match` tanpa penjaga atas tipe jumlah berhingga
dan `Bool`.

### 7. Properti komputasional dan konteks tampak di dalam tipe {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum memisahkan dua mekanisme yang ortogonal dan menampakkan keduanya di setiap
tanda tangan fungsi:

- **Sistem Konteks (injeksi ketergantungan waktu jalan)** — dideklarasikan dengan
  `context`, dipasang dengan `provide`, dan diminta melalui
  `using [Logger, Database, ...]`. Konteks pustaka standar di
  `core/context/standard.vr` (`Logger`, `Database`, `Auth`, `Config`,
  `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, ditambah `Random` yang
  diekspor ulang dari `core/context/random.vr`) maupun konteks buatan pengguna tidak pernah bersifat ambien; titik pemanggilan
  melihat setiap ketergantungan waktu jalan yang dibutuhkan pada tanda tangannya.
- **Properti Komputasional (pelacakan efek samping waktu kompilasi)** —
  `Pure`, `IO`, `Async`, `Fallible`, dan `Mutates` dilacak pada
  waktu kompilasi tanpa beban waktu jalan (`verum_types/src/computational_properties.rs`)
  dan dimunculkan dalam tanda tangan seperti `async fn` dan `throws(E)`.

Primitif bawaan seperti `print`, `assert`, dan `panic` tidak
memerlukan klausa `using [...]`, sedangkan konteks buatan pengguna dan konteks
pustaka standar selalu memerlukannya.

### 8. Kewajiban sumber daya dihitung, bukan sekadar disarankan {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` berarti paling banyak sekali dan `type linear T` berarti tepat sekali,
dan keduanya ditegakkan oleh kompiler, bukan oleh *lint*. Menjatuhkan nilai
`linear` — mencapai akhir fungsi atau `return` sambil masih
memegangnya — menghasilkan `error<E303>: linear value '...' must be
consumed exactly once`. Parameter fungsi itu sendiri dikecualikan: sebuah
parameter datang dengan cara dipindahkan masuk dan akhir cakupannya adalah tempat ia
dihancurkan, yang memungkinkan konsumen kanonik seperti `fn close(h: Handle) { }`.

Mengkonsumsi suatu nilai di setiap lengan `match` diterima karena tepat
satu lengan yang berjalan; mengonsumsinya di satu lengan lalu memakainya lagi setelah
`match` ditolak.

### 9. Kapabilitas boleh dilepaskan, tidak pernah diperoleh secara sepihak {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` boleh dilewatkan ke tempat yang mensyaratkan `T with [Read]`.
Sebaliknya menghasilkan `error<E411>`, yang menyebutkan apa yang dibawa nilai tersebut dan apa yang
disyaratkan. `T` tanpa pembatasan memenuhi pembatasan apa pun — ia tidak menyatakan
pembatasan, yakni hak penuh, sehingga melewatkannya sendiri merupakan atenuasi.

Kapabilitas membatasi apa yang boleh dilakukan terhadap suatu nilai; ia tidak mengubah
hakikat nilai tersebut, sehingga rekaman yang dibatasi tetap merupakan rekaman dan bidang-bidangnya
tetap dapat dijangkau — `fn narrow(s: Store with [Read]) -> Int { s.n }`
berhasil dikompilasi, dan pemanggil yang melewatkan `Store with [Read, Write]` ataupun
`Store` tanpa pembatasan sama-sama memenuhinya dengan bersih.

## Aliran data antar lapisan {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC["Kode sumber .vr"]
    RG["Pohon red-green<br/>sintaks tanpa kehilangan informasi (verum_parser · verum_syntax)"]
    AST["Pohon sintaks abstrak<br/>(verum_lexer · verum_fast_parser)"]
    NR["AST beresolusi-nama"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["Expanded AST"]
    VBC["Modul VBC"]
    OUT["Berkas eksekusi / arsip .cog"]
    LSP[["verum_lsp · ganti nama · format ·<br/>suntingan terstruktur"]]
    CBGR[["Analisis CBGR<br/>(paralel)"]]
    MONO[["monomorfisasi<br/>(paralel)"]]
    T0[["Tingkat 0: juru bahasa VBC"]]
    T1[["Tingkat 1 AOT: LLVM IR → native · MLIR → GPU"]]

    SRC -- "penguraian langsung-ke-AST (jalur kompilasi)" --> AST
    SRC -. "penguraian inkremental tanpa kehilangan informasi (jalur IDE)" .-> RG
    RG -.-> LSP
    AST -- "resolusi + modul" --> NR
    NR -- "inferensi tipe" --> TA
    TA -.-> CBGR
    TA -- "penyempurnaan + SMT" --> VA
    VA -- "ekspansi makro<br/>+ higienitas" --> EA
    EA -.-> MONO
    EA -- "penurunan ke VBC" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Jalur kompilasi mengurai kode sumber `.vr` langsung menjadi AST melalui
`verum_lexer` dan `verum_fast_parser` tanpa alokasi pohon *red-green*.
Pohon *red-green* tanpa kehilangan informasi (`verum_parser` / `verum_syntax`) berjalan pada
cabang IDE terpisah yang dikhususkan untuk `verum_lsp`, pemformatan, dan
operasi editor inkremental. Panah putus-putus di dalam pipeline kompilasi
menandai lintasan paralel yang memasok tahap penurunan.

## Keputusan desain utama (dan alasannya) {#key-design-decisions-and-why}

### Mengapa VBC sebagai IR yang stabil? {#why-vbc-as-the-stable-ir}

Bytecode yang stabil memberikan:
- **Satu penurunan tunggal** dari sumber ke eksekusi; tidak ada percabangan antara
  jalur terinterpretasi dan jalur terkompilasi.
- **Permukaan perkakas** untuk inspektor, disassembler, fuzzer, dan
  singgahan lintas-cog.
- **Distribusi pembawa-bukti** — cog dikirimkan sebagai arsip `.cog`
  yang memuat VBC ditambah sertifikat bukti opsional; validator dapat
  memeriksa ulang tanpa mengurai ulang sumber Verum.

### Mengapa SMT dengan perutean kapabilitas? {#why-capability-routed-smt}

Implementasi pemecah yang berbeda memiliki kekuatan yang berbeda — sebagian
lebih kuat pada aritmetika linear dan fragmen bebas-kuantor,
sebagian lagi pada string, vektor bit dengan interpretasi, pencarian
model berhingga, atau kombinasi teori tertentu. Perute kapabilitas
mengklasifikasikan setiap kewajiban menurut tanda tangan teorinya dan mengirimkannya
ke adaptor yang paling cocok untuknya. Eksekutor portofolio juga dapat
memvalidasi silang dengan menjalankan beberapa adaptor secara paralel untuk
kewajiban berjaminan-tinggi. Antarmukanya agnostik terhadap pemecah sehingga
adaptor dapat ditukar tanpa menyentuh pipeline
verifikasi.

### Mengapa tiga tingkat CBGR? {#why-three-cbgr-tiers}

Satu tingkat tunggal memaksa kompromi: membayar pemeriksaan per-dereferensi
di mana-mana atau membebankan keamanan masa hidup manual ke pointer mentah. Tiga
tingkat memungkinkan kompiler mempromosikan secara otomatis saat analisis pelolosan
membuktikan keamanan, mempertahankan pemeriksaan generasional waktu jalan secara bawaan saat
referensi lolos, dan hanya membebankan biaya keamanan di tempat yang membutuhkannya.

### Mengapa orkestrator fase `verum_compiler` terpadu? {#why-unified-verumcompiler-phase-orchestrator}

Fase-fase memiliki ketergantungan yang tidak sepele — CBGR membutuhkan tipe tetapi juga
tipe yang disempitkan dari penjaga; ekspansi makro dapat menghasilkan tipe baru
yang memulai ulang inferensi. Orkestrator tunggal dengan DAG fase deklaratif
lebih mudah dinalar dibandingkan implementasi fase
per crate.

## Dokumen dalam bagian ini {#documents-in-this-section}

- **[Pipeline kompilasi](/id/docs/architecture/compilation-pipeline)**
  — fase 0 hingga 7.5 secara rinci.
- **[Bytecode VBC](/id/docs/architecture/vbc-bytecode)** — peta opcode,
  format modul, juru bahasa.
- **[Tingkat dan profil runtime](/id/docs/architecture/runtime-tiers)** — juru bahasa Tingkat 0
  vs AOT Tingkat 1, jalur-ganda GPU, penjadwal async.
- **[Internal CBGR](/id/docs/architecture/cbgr-internals)** — tata letak
  header, bit kapabilitas, opcode tingkat VBC, dialek MLIR.
- **[Pembangkitan kode](/id/docs/architecture/codegen)** — backend LLVM AOT (CPU) dan MLIR
  AOT (GPU).
- **[Kontrak intrinsik dan ABI](/id/docs/architecture/intrinsic-and-abi-contracts)**
  — otoritas dispat intrinsik VBC, penurunan tanpa *shim* C, kontrak referensi-kembalian
  dan penyangga-byte FFI.
- **[Arsitektur cincin stdlib](/id/docs/architecture/stdlib-ring-architecture)**
  — cincin pustaka standar `core/` berlapis dan batas ketergantungan.
- **[Arsitektur tanpa libc](/id/docs/architecture/no-libc-architecture)**
  — batas OS AOT Tingkat 1 dan aturan audit penautan.
- **[Kernel tepercaya](/id/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel`, dan batas TCB.
- **[Integrasi SMT](/id/docs/architecture/smt-integration)** — bagaimana adaptor pemecah dirangkai.
- **[Pipeline verifikasi](/id/docs/architecture/verification-pipeline)**
  — bagian dalam pemecah Fase 3a + Fase 4.
- **[Kompilasi inkremental](/id/docs/architecture/incremental-compilation)**
  — strategi sidik jari dan singgahan.
- **[Lingkungan eksekusi (θ+)](/id/docs/architecture/execution-environment)**
  — memori terpadu per-tugas / kapabilitas / pemulihan / konkurensi.
- **[Peta crate](/id/docs/architecture/crate-map)** — seluruh 43 *crate* ruang kerja
  beserta berkas utama dan urutan bangun.
