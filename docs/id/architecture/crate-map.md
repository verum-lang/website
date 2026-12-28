---
sidebar_position: 8
title: "Peta Crate"
description: "Dokumentasi Verum: Peta Crate."
locale: "id"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/id/docs/architecture/crate-map"
---

# Peta Crate {#crate-map}

Setiap crate di dalam ruang kerja (workspace) kompilator Verum — seluruh 43 anggota
yang dideklarasikan di `Cargo.toml` akar — beserta peran dan titik masuk representatifnya.
Ruang kerja ini adalah satu ruang kerja Cargo tunggal yang berakar di repositori;
partisi `Lapisan 0 → Lapisan 4` di bawah mencerminkan urutan dependensi build,
bukan tata letak direktori.

## Mulai cepat {#quick-start}

Jalankan modul kecil yang menguji seluruh tumpukan crate kompilator — mulai dari `verum_lexer` dan `verum_fast_parser` melalui `verum_types` hingga `verum_vbc`:

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Lapisan 0 — Fondasi {#layer-0-foundation}

| Crate | Tujuan | Berkas utama |
|-------|--------|--------------|
| `verum_common` | Primitif tipe semantik bersama (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), konstanta tata letak CBGR kanonik, dan offset header alokasi — dijadikan dependensi oleh setiap crate kompilator lainnya. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Hierarki kesalahan terpusat: satu `VerumError` tunggal yang dapat dijangkau dari setiap crate, sehingga kesalahan lintas-crate dapat disusun tanpa pembungkusan kesalahan dinamis. | `error.rs`, `unified.rs`, `context.rs` |

## Lapisan 1 — Penguraian (Parsing) {#layer-1-parsing}

| Crate | Tujuan | Berkas utama |
|-------|--------|--------------|
| `verum_lexer`        | Pemindai tulisan tangan native tanpa dependensi dengan frame tumpukan terbatas O(1), ditambah leksing trivia lossless untuk perkakas IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Pengurai recursive-descent utama — langsung ke AST tanpa overhead pohon lossless. Pengurai aktif yang digunakan oleh pipeline kompilasi. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Pengurai IDE: lossless (`syntax_bridge::LosslessParser`) dan inkremental (`IncrementalDocument`). Tidak berada di jalur kompilasi — `verum_fast_parser` memegang kompilasi — tetapi digunakan oleh `verum_lsp` untuk pemformatan, diagnostik, dan token semantik, serta `vtest` dan pengujian integrasi. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Definisi simpul AST, registri fungsi meta (`meta_fn.rs`), dan pengkodean definisi sumber struktural. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Crate makro prosedural (`#[derive(DefinitionNode)]`) yang menghasilkan pengkode bidang yang dangkal dan terbatas secara struktural untuk identitas definisi `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Infrastruktur pohon sintaksis lossless (red–green) yang digunakan oleh pemformat, IDE, dan perkakas pengeditan terstruktur. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Lapisan 1.5 — Tipe protokol bersama {#layer-1-5-shared-protocol-types}

| Crate | Tujuan | Berkas utama |
|-------|--------|--------------|
| `verum_protocol_types` | **Hanya definisi tipe** dasar protokol / GAT / predikat CBGR / kisi spesialisasi, tanpa logika verifikasi. Berada di antara `verum_ast` dan crate tipe/SMT sehingga `verum_types` dan `verum_smt` sama-sama dapat bergantung padanya tanpa sirkularitas. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Lapisan 2 — Sistem tipe & verifikasi {#layer-2-type-system-verification}

| Crate | Tujuan | Berkas utama |
|-------|--------|--------------|
| `verum_types`        | Inferensi tipe, unifikasi, tipe penyempurnaan, tipe dependen, tipe kubikal, koherensi protokol, kelengkapan (exhaustiveness), resolusi konteks, properti komputasional, inferensi kind, variansi, pelacakan penggunaan QTT, dan pengindeksan metadata `VRMETA2` ter-shard. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Rangkaian analisis referensi tiga tingkat (CBGR — referensi generasional berbasis kapabilitas). Semua analisis waktu kompilasi yang memutuskan apakah referensi `&T` dapat dipromosikan dari Tingkat 0 (default, diperiksa saat runtime) ke Tingkat 1 (terbukti aman). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Lapisan SMT dengan perutean kapabilitas: eksekutor portofolio di atas trait adaptor solver yang dapat dipasang-lepas, penyimpanan sertifikat, jembatan pemutaran ulang bukti, backend penyempurnaan / dependen / kelengkapan, taktik kubikal, jembatan kernel pemisahan. Antarmuka backend bersifat agnostik terhadap solver; adaptor konkret berada di balik flag fitur. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Logika Hoare, VCGen, tingkat verifikasi bertahap, evaluasi taktik, verifikator dependen, pemutaran ulang sertifikat, titik masuk pemeriksaan ulang kernel. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Pemeriksa term bukti native portabel `#![forbid(unsafe_code)]` tanpa dependensi kompilator atau solver SMT. Memiliki pemeriksa sertifikat ganda substitusi (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`) untuk `verum-native/1` (dan `verum-native-funext/1`), penerimaan pemutaran ulang terbatas dan isolasi proses worker, ekspor Lean, serta biner mandiri `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Inti kernel pembuktian tepercaya bergaya LCF.** Mengekspor ulang pemeriksa ganda substitusi + NbE dari `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) dan menyediakan pemeriksa pengangkatan semesta meta, pohon bukti, registri aksioma, baterai aturan kanonik, registri kernel diferensial, pengiriman intrinsik, pemeriksaan tipe arsitektural ATS-V, logika pemisahan, dan pengekspor skema kesahihan (soundness-schema) yang memancarkan katalog skema kesahihan-kernel 38-aturan abstrak untuk Lean, Coq, Isabelle (fragmen struktural), dan Agda (inventaris) — berbeda dari `verum export`, yang menolak ekspor teorema pembantu-bukti eksternal secara fail-closed dengan kode keluar `106`. Anggaran audit: satu peninjau dalam satu sesi. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Verifikasi bukti sumber di luar proses dan elaborasi bercakupan (biner `verum-source-replay`). Mengelaborasi sumber Verum persis melalui `verum_fast_parser` menjadi penilaian native `verum_proof` yang portabel dan menjalankan pemutaran ulang tidak tepercaya di dalam proses worker host yang terbatas sumber dayanya. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | IR pipeline bertipe — kontrak stabil antara `verum_ast` dan `verum_kernel`, diekstrak agar tahap-tahap verifikasi berbagi satu IR alih-alih menurunkan ulang fakta dari simpul AST mentah. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Pemformatan kesalahan, rentang (spans), label, bingkai kode, dan perender diagnostik kaya. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Resolusi modul, pemuat paralel, pemeriksa koherensi, penyelesai cog, penanganan file-mount, propagasi info penyempurnaan, tabel visibilitas & ekspor. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Lapisan 3 — Eksekusi (mengutamakan VBC) {#layer-3-execution-vbc-first}

| Crate | Tujuan | Berkas utama |
|-------|--------|--------------|
| `verum_vbc`     | Bytecode Verum: set instruksi, penyerialisasi/pendeserialisasi, format arsip (`.vbca`), interpreter (Tingkat 0), codegen VBC dari sumber/IR bertipe, pemonomorfisasi, registri intrinsik, marshalling/trampoline FFI, linker dalam memori, pemeriksaan runtime CBGR. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backend LLVM (CPU, Tingkat 1 AOT) dan MLIR (GPU, `@device(gpu)`). Menurunkan VBC langsung ke LLVM IR (ditambah modul intrinsik `.ll` tertanam — nol shim C/C++) atau dialek GPU MLIR; sisi LLVM mencakup gating target-triple, registri syscall, IR register/SIMD/MMIO/interupsi, dan pembantu IR runtime; sisi MLIR mencakup emisi biner GPU AOT, perpipaan dialek, dan JIT eksperimental. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Lapisan 4 — Orkestrasi & perkakas {#layer-4-orchestration-tools}

| Crate | Tujuan | Berkas utama |
|-------|--------|--------------|
| `verum_compiler`    | Orkestrasi pipeline kompilasi: fase, derive, higienitas, pemuat konteks arsip, bootstrap stdlib tertanam, pemuatan pendamping metadata `VRMETA2`, penyimpanan beralamat konten, kompilator inkremental, jalur modul tunggal, pipeline bertahap, mesin lint, kueri semantik, spesifikasi target, konfigurasi linker, sistem profil. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Biner mandiri yang menghasilkan `target/precompiled-stdlib/runtime.vbca` dan pendamping metadata `VRMETA2`-nya. Dipanggil oleh `verum_compiler/build.rs` ketika checksum BLAKE3 arsip yang di-cache sudah usang. Tetap terpisah dari `verum_cli` untuk menghindari masalah ayam-dan-telur berupa CLI yang membutuhkan arsip tertanam agar dapat dibangun. | `main.rs` |
| `verum_lsp`         | Implementasi Language Server Protocol (LSP 3.17): pelengkapan otomatis, diagnostik, hover, aksi kode, token semantik, validasi penyempurnaan, petunjuk kelengkapan, petunjuk CBGR, nilai sebaris, hierarki tipe, indeks ruang kerja, penguraian mode skrip. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Server Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Host Studio, analisis proyek, operasi agen yang ditinjau, integrasi bukti sumber di luar proses, dan UI ruang kerja peramban. | `src/`, `ui/` |
| `verum_cli`         | Antarmuka baris perintah (biner `verum`). Menampung setiap subperintah: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Rangkaian pengujian integrasi ujung-ke-ujung di seluruh ruang kerja. | `lib.rs` |
| `verum_test_support` | Pembantu bersama tempat rangkaian pengujian dibangun, sehingga fixture dan harness pewaktuan ditulis sekali alih-alih per crate. | `lib.rs` |

## Pelari kesesuaian (`vcs/`) {#conformance-runners-vcs}

Lima anggota ruang kerja berada di luar `crates/`. Mereka merupakan bagian dari
build ruang kerja Cargo alih-alih repositori terpisah.

| Crate | Tujuan | Berkas utama |
|-------|--------|--------------|
| `vtest`  | Pelari rangkaian kesesuaian. Membaca direktif `@test:` / `@level:` / `@tier:` di bagian atas setiap spesifikasi `.vr` dan mengeksekusi fase yang disebutkan masing-masing — penguraian, pemeriksaan tipe, verifikasi, kompilasi, eksekusi, atau diferensial lintas tingkat. | `vcs/runner/vtest` |
| `vbench` | Pelari tolok ukur (benchmark) untuk tingkat `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (biner `vfuzz`) | Harness fuzzing berbasis properti di atas korpus kesesuaian. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Mengimpor graf teori Isabelle, untuk jalur pemeriksaan silang pembuktian eksternal. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Harness diferensial yang membandingkan mesin eksekusi meta waktu kompilasi pada input yang sama. | `vcs/differential/meta_engines` |

## Ikatan eksternal {#external-bindings}

Sub-ruang kerja `crates/llvm/` berisi ikatan LLVM/MLIR dalam-pohon (in-tree)
— Verum **tidak** menggunakan `inkwell` atau `melior`; permukaan
LLVM/MLIR dimiliki di dalam pohon agar kompilator dapat mengunci
secara persis API LLVM 23.1.8 yang diandalkannya.

| Crate | Tujuan |
|-------|--------|
| `verum_llvm_sys`      | Ikatan FFI tingkat rendah ke LLVM dan LLD, dibangun dari sumber lokal. |
| `verum_llvm`          | Pembungkus Rust yang aman di atas `verum_llvm_sys` dengan kontrol optimasi terperinci. |
| `verum_llvm_derive`   | Makro prosedural untuk `verum_llvm`. |
| `verum_mlir_sys`      | Ikatan FFI tingkat rendah ke C API MLIR. |
| `verum_mlir`          | Ikatan Rust yang aman di atas `verum_mlir_sys`. |
| `verum_mlir_macro`    | Makro prosedural untuk `verum_mlir`. |
| `verum_tblgen`        | Ikatan Rust yang aman ke TableGen. |

Dua anggota ruang kerja tambahan (`crates/cvc5-sys` dan `crates/z3-src`,
menjadikan total ruang kerja menjadi 43 anggota bersama 41 crate yang
tercantum pada tabel-tabel di atas) menyediakan ikatan pemecah SMT internal
yang dikonsumsi secara eksklusif oleh `verum_smt`. Lapisan verifikasi publik
tetap agnostik terhadap pemecah dan tidak mengikat semantik bahasa pada
vendor pemecah eksternal mana pun.

## Urutan pembangunan (build) {#build-order}

`cargo` menyelesaikan DAG dependensi secara otomatis; urutan
konseptualnya adalah:

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (build-time tool, invoked by verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Sub-ruang kerja LLVM/MLIR di bawah `crates/llvm/` dibangun dalam urutan
internalnya sendiri (`*_sys` → `*_derive` / `*_macro` → pembungkus aman)
dan dikonsumsi oleh `verum_codegen` (dan `verum_mlir` oleh `verum_vbc`).

## Lihat juga {#see-also}

- **[Ikhtisar arsitektur](/id/docs/architecture/overview)** — bagaimana
  crate tersusun menjadi pipeline lima lapisan.
- **[Pipeline kompilasi](/id/docs/architecture/compilation-pipeline)**
  — fase-fase dalam urutan eksekusi.
- **[Kernel tepercaya](/id/docs/architecture/trusted-kernel)** —
  apa saja yang berada dan tidak berada di dalam TCB, dan bagaimana `verum_proof` serta `verum_kernel`
  menjaga inti pemeriksaan tetap kecil sambil mengekspor katalog skema
  kesahihan-kernel 38-aturan abstrak untuk Lean, Coq, Isabelle (fragmen
  struktural), dan Agda (inventaris) (berbeda dari `verum export`, yang
  menolak ekspor teorema pembantu-bukti eksternal dengan kode keluar `106`).
- **[Internal CBGR](/id/docs/architecture/cbgr-internals)** —
  rangkaian analisis di dalam `verum_cbgr`.
- **[Bytecode VBC](/id/docs/architecture/vbc-bytecode)** —
  format dan interpreter di jantung `verum_vbc`.
