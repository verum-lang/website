---
sidebar_position: 92
title: "Penyelarasan lintas sisi — uji pin kernel ↔ Verum"
description: "Bagaimana deklarasi `core.architecture.*` di sisi Verum tetap selaras dengan enum, struct, dan fungsi pembantu `verum_kernel::arch*` di sisi Rust. Disiplin pin, deteksi penyimpangan, dan inventaris dua arah lengkap."
slug: "/id/docs/architecture-types/cross-side-pin"
locale: "id"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Penyelarasan lintas sisi — uji pin kernel ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V membagi implementasinya menjadi dua sisi:

- **Sisi Verum** (`core/architecture/*.vr`) adalah permukaan yang
  dilihat cog saat menulis `@arch_module(...)` dan fungsi pembantu
  analisis data murni: tipe, varian, fungsi pembantu, dan aksioma
  `@kernel_discharge(...)`.
- **Sisi kernel** (`crates/verum_kernel/src/arch*.rs`) adalah
  implementasi Rust yang mengurai `@arch_module(...)`, membangun
  `Shape`, menjalankan katalog 46 pola (`AP-001`..`AP-046`), dan
  menuntaskan invarian arsitektural melalui intrinsik.

Kedua sisi harus sepakat. Parser menerima string varian `"Check"`
untuk membangun `verum_kernel::arch::Tier::Check`; jika tipe di sisi Verum dinamai
`Tier.TierCheck`, tidak ada cog yang dapat menghasilkan deklarasi yang
dapat diurai. Rangkaian uji pin lintas sisi menghilangkan kategori
penyimpangan diam-diam ini.

## 1. Apa yang tetap sinkron {#1-what-stays-in-sync}

Disiplin pin mencakup **setiap varian bersama, setiap tag varian,
setiap fungsi pembantu yang dipin, setiap ukuran daftar induk, dan
setiap kode RFC yang stabil** untuk sistem tipe arsitektural. Lihat
§10 untuk inventaris dua arah lengkap di semua modul
`core/architecture/*.vr` dan `crates/verum_kernel/src/arch*.rs`.

### 1.1 Primitif kapabilitas/batas {#1-1-capability-boundary-primitives}

| Elemen | Sisi Verum | Sisi kernel | Bentuk / varian |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (rekaman) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 bidang |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 bidang |

### 1.2 Siklus hidup / fondasi / tingkat / stratum {#1-2-lifecycle-foundation-tier-stratum}

| Elemen | Sisi Verum | Sisi kernel | Varian |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 kanonis + 2 lawas) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Primitif CVE (Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi) {#1-3-cve-primitives-constructive-verifiable-executable}

| Elemen | Sisi Verum | Sisi kernel | Bentuk / varian |
|---|---|---|---|
| `Purpose` (rekaman) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 bidang (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 bidang |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 bidang (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 bidang |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (rekaman) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 bidang |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 bidang |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 bidang |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Taksonomi cacat {#1-4-defect-taxonomy}

| Elemen | Sisi Verum | Sisi kernel | Bentuk / varian |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 bidang |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 bidang |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | rekaman (cermin ringkasan Verum / konteks kernel penuh) |

### 1.5 Tingkat korpus {#1-5-corpus-level}

| Elemen | Sisi Verum | Sisi kernel | Bentuk / varian |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | rekaman |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | rekaman |

Untuk penguraian atribut, `core.architecture.parse.ArchParseError` mencerminkan
5 varian Verum kanonis (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) dan
mengimplementasikan `Display`, `Debug`, `PartialEq`, serta `Eq`, sementara
`verum_kernel::arch_parse::ArchParseError` menambahkan varian ke-6 khusus-kernel
`DuplicateDeclaration` untuk deklarasi atau bidang berulang tanpa prioritas
penimpaan implisit.

### 1.6 Penyelarasan fungsi pembantu {#1-6-helper-function-alignment}

Rangkaian pin menegakkan bahwa metode kernel `tag()` / `code()` /
`rank()` / predikat yang dipin memiliki fungsi pembantu `public fn`
yang sepadan di sisi Verum di seluruh `core/architecture/*.vr`:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 konstruktor kapabilitas ergonomis di `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 konstruktor `ExpirationPolicy` ergonomis
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Kontrak uji pin {#2-the-pin-test-contract}

Rangkaian pin lintas sisi berada di
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (dijalankan melalui
`cargo test -p verum_kernel --test k_arch_v_alignment`) dan menata
invariannya ke dalam sembilan kelompok struktural:

| Kelompok | Cakupan |
|---|---|
| Penyelarasan varian & format | Himpunan varian setiap enum bersama dan string tag-nya (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, primitif CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Pin daftar induk & penutupan | Ukuran daftar induk yang persis (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) dan `seven_configurations_closure_exhaustive` 27 sel secara menyeluruh |
| Keberadaan modul & ekspor ulang | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr`, serta ekspor ulang sejenis di `core/architecture/mod.vr` |
| Keberadaan fungsi pembantu, parser & pemeriksaan | Fungsi `check_*` untuk seluruh 46 anti-pola, pemeriksaan & aksioma red-team, parser atribut bertipe, tipe atribut bantu, dan fungsi pembantu operasionalisasi untuk `counterfactual`, `adjunction`, dan `yoneda` |
| Cakupan stdlib & registri | Cakupan `@arch_module(...)` di `core/math/`, `core/verify/`, `core/proof/`, cakupan universal di `core/`, serta `frameworks/registry.vr` vs `frameworks/mod.vr` |
| Ontologi kapabilitas & data red-team | Kernel `canonical_capability_registry()` (7 tag kanonis) ↔ `capability_ontology.vr` dan propagasi `PhaseInputs` |
| Alur kompilator & inferensi kapabilitas | `Session.arch_shape_registry`, slot `PhaseInputs` lintas cog, agregasi kutipan `@framework` tingkat modul, ontologi inferensi kapabilitas tingkat tubuh dan penelusur AST |
| Penelusur rekan transitif | Penelusur DFS `arch_transitive.rs`, propagasi `PhaseInputs`, resolver `Session`, dan pemeriksaan keaktifan kedalaman `≥ 2` |
| Kebersihan berkas publik | `pin_no_internal_references_in_arch_vr` memastikan `core/architecture/*.vr` tidak mengandung referensi jalur spesifikasi internal |

**Tiga invarian struktural:**

1. **Kesamaan himpunan varian.** Untuk setiap enum yang dipin di §1,
   himpunan tag varian yang dihasilkan oleh metode sisi kernel `tag()` /
   `code()` / `name()` sama dengan daftar induk kanonis yang dipin,
   dan setiap token varian yang sesuai ada di sisi Verum.
2. **Pin ukuran daftar induk.** Setiap fungsi pembantu daftar induk
   penuh (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) dipin pada ukuran
   tepatnya atau domain menyeluruhnya. Memperluas suatu katalog
   mengharuskan pembaruan pin dalam set perubahan yang sama.
3. **Keberadaan fungsi pembantu.** Setiap fungsi pembantu operasionalisasi
   harus ada sebagai `public fn <helper_name>` di
   `core/architecture/*.vr`, sementara sistem tipe Rust menegakkan
   padanannya di sisi kernel.

Ketika CI menjalankan rangkaian pin, penyimpangan ke arah mana pun
gagal dengan diagnostik yang menyebutkan elemen yang hilang atau tidak
cocok.

## 3. Mengapa pengujian nyata bukan sekadar komentar {#3-why-a-real-test-rather-than-a-comment}

Komentar yang menyatakan "penyelarasan lintas sisi dipin" tanpa
pengujian yang dapat dieksekusi menciptakan *invarian dusta*:
deklarasi di sisi Verum dapat menyimpang secara diam-diam dari parser
kernel (misalnya, mendeklarasikan `| TierCheck` ketika
`verum_kernel::arch_parse::parse_tier` hanya menerima `"Check"`).
`pin_tier_variants_aligned` secara eksplisit menegaskan bahwa
`| Check` ada dan `| TierCheck` tidak ada, mengubah aturan
penyelarasan menjadi pemeriksaan yang ditegakkan oleh build, bukan
sekadar prosa.

## 4. Menambahkan varian baru — alur kerja {#4-adding-a-new-variant-the-workflow}

Menambahkan konsep arsitektural baru (varian `Capability` baru, tahap
`Lifecycle` baru, atau kode anti-pola baru) mengikuti set perubahan
berbentuk tetap:

1. **Perbarui sisi kernel terlebih dahulu.** Tambahkan varian enum Rust
   di `crates/verum_kernel/src/arch*.rs`, lengan `tag()` / `code()` /
   `name()`-nya, serta metode `impl` atau ekstensi `check_*` apa pun.
2. **Perbarui sisi Verum.** Tambahkan varian tersebut ke berkas
   `core/architecture/*.vr` yang cocok, ditambah lengan fungsi pembantu
   `public fn`-nya dan ekspor ulang di `core/architecture/mod.vr` jika
   berlaku.
3. **Perbarui uji pin.** Naikkan ukuran daftar induk yang diharapkan
   dan tambahkan varian/tag/pemeriksaan baru ke
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Perbarui dokumentasi.** Perluas halaman katalog terkait
   (anti-pola, primitif, MTAC, CVE) untuk mendeskripsikan varian baru
   tersebut.

Set perubahan yang melewatkan salah satu langkah kode akan langsung
gagal di CI.

## 5. Pin disiplin stdlib {#5-stdlib-discipline-pins}

Selain penyelarasan permukaan kernel ↔ Verum,
`k_arch_v_alignment.rs` menegakkan invarian disiplin stdlib pada
`core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Setiap berkas `.vr` tepat di bawah `core/math/` harus memuat
deklarasi swa-atestasi `@arch_module(...)` (dengan batas bawah
minimal 60 berkas). Subdirektori (`frameworks/`, `foundations/`)
diperiksa oleh pin cakupan universal dan pin registri.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Setiap target publik `mount core.math.frameworks.X` di
`core/math/frameworks/mod.vr` harus terdaftar melalui
`registry_register(r, framework_record_new(...))` di
`core/math/frameworks/registry.vr`:

- Seluruh 15 target mount kanonis (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) muncul di `mod.vr`.
- Seluruh 29 kerangka kerja terdaftar — 15 tingkat Standard (7 paket
  kutipan + 6 implementasi fondasional `zfc_two_inacc`, `hott`,
  `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) ditambah
  14 entri VerifiedExtension (4 ekstensi diakrisis + 4 katalog MSFS +
  6 entri aritmetika terbatas) — muncul di `registry.vr`.
- `populate_full_canonical` dan `expected_full_canonical_count()`
  diekspos dan cocok persis dengan hitungan registrasi literal
  sebesar 29.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Seluruh dua belas berkas di bawah `core/architecture/*.vr` tidak boleh
mengandung referensi jalur spesifikasi internal apa pun, sehingga
permukaan stdlib tetap mandiri.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

`verum_kernel::arch::canonical_capability_registry()` yang bersifat
statis di kernel mengembalikan 7 tag kapabilitas kanonis yang sama
(`logger`, `metrics`, `tracing`, `config_read`, `config_admin`,
`supervisor_spawn`, `kernel_intrinsic`) yang dideklarasikan di
`core/architecture/capability_ontology.vr`. Menambahkan kapabilitas
kanonis baru mengharuskan pembaruan kedua sisi dan pin ini secara
bersamaan.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` mengisi
`DiagnosticContext.capability_ontology_registry` dari
`canonical_capability_registry()` secara bawaan, mengaktifkan
pemeriksaan ontologi kapabilitas kustom AT-1 dalam build kompilator
nyata alih-alih hanya dalam uji unit terisolasi.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` memanggil
`run_arch_phase_one_with` (bukan `run_arch_phase_one` polos) dan
membangun `PhaseInputs` dengan `foreign_foundation_constructs` yang
diekstrak melalui `extract_foreign_foundation_constructs`,
mengaktifkan `AP-026 FoundationContentMismatch` dalam build nyata.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Setiap berkas `.vr` tepat di bawah `core/verify/` dan `core/proof/`
harus memuat deklarasi swa-atestasi `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

Pustaka standar `core/` mempertahankan **cakupan `@arch_module` 100%**
di seluruh berkas `.vr` pembawa modul: setiap berkas `.vr` secara rekursif
di bawah `core/` (kecuali `target/`) yang diurai dengan tajuk `module core...;`
harus memuat metadata `@arch_module(...)` batas modul yang valid dan diterima
oleh `verum_fast_parser::FastParser` serta
`verum_kernel::arch_parse::declared_arch_shape_of_module`. Ini
menegaskan cakupan deklarasi yang lengkap tanpa berkas pembawa modul yang
belum beranotasi (bukan cakupan bukti atau kesesuaian modul), yang didukung
oleh batas kewajaran regresi di `k_arch_v_alignment.rs` (minimal 1500 cog
beranotasi) terhadap penghapusan direktori secara tidak sengaja. Berkas tanpa
tajuk `module core...;` dilewati secara otomatis.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Tiga pin operasionalisasi menegaskan bahwa
`core/architecture/counterfactual.vr`, `adjunction.vr`, dan
`yoneda.vr` menyertakan seluruh permukaan fungsi pembantu `public fn`
tag, predikat, dan pin keabsahannya.

## 6. Pin alur kompilator dan inferensi kapabilitas {#6-compiler-pipeline-and-capability-inference-pins}

Enam pin mengunci batas antara `verum_kernel` dan `verum_compiler`
agar resolusi lintas cog dan inferensi kapabilitas tingkat tubuh
berjalan pada kompilasi nyata:

- **`pin_phase_inputs_cross_cog_fields_present`** — memverifikasi
  bahwa `PhaseInputs` mengekspos `composed_foundations`,
  `cited_lifecycles`, dan `callee_tiers`, serta bahwa
  `run_arch_phase_one_with` meneruskan ketiganya ke dalam
  `DiagnosticContext` (mengaktifkan `AP-005`, `AP-009`, dan `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** —
  memverifikasi bahwa `verum_compiler::session::Session` mengekspos
  `arch_shape_registry`, `register_arch_shape`,
  `resolve_composed_foundations`, `resolve_cited_lifecycles`, dan
  `resolve_callee_tiers`, serta bahwa `ats_v_phase.rs` memanggilnya
  melalui `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`**
  — memverifikasi bahwa `ats_v_phase.rs` menelusuri `module.items`
  melalui `collect_module_wide_foreign_foundations(module)` sehingga
  `AP-026` melihat kutipan `@framework(...)` di seluruh tubuh modul.
- **`pin_capability_inference_ontology_present`** — memverifikasi
  bahwa `verum_kernel::arch_capability_inference::ontology_size()`
  memiliki minimal 30 entri, jalur stdlib kanonis (seperti
  `core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`)
  diselesaikan melalui `lookup_capability`, dan jalur yang tidak
  dikenal mengembalikan `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** —
  memverifikasi bahwa `PhaseInputs.inferred_used_capabilities`
  diteruskan ke dalam `DiagnosticContext.inferred_used_capabilities`
  untuk `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  memverifikasi bahwa `ats_v_phase.rs` menghubungkan baik penelusuran
  per item (`infer_used_capabilities_in_item`) maupun inferensi modul
  transitif berbasis baris (`infer_module_summaries`,
  `extract_module_facts`, `walk_expr_for_facts`) melalui
  `lookup_capability`.

## 7. Pin penelusur rekan transitif {#7-transitive-peer-walker-pins}

Penutupan multi-lompatan transitif (`AP-019` + `AP-024`) memiliki
kelompok empat pin sendiri yang mengunci batas kernel ↔ kompilator
untuk penelusuran DFS lintas cog.

Penelusur berada di sisi kernel pada
`crates/verum_kernel/src/arch_transitive.rs`. Dua adaptor kebijakan
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) dikomposisikan terhadap
`for_each_transitive_peer` dan menyaring kunjungan berdasarkan
`depth ≥ 2` — pemeriksaan satu lompatan langsung sudah ditangani oleh
permukaan resolusi rekan standar. `Session` kompilator mengekspos
`resolve_transitive_lifecycle_regressions` dan
`resolve_foundation_downgrades`, mengisi bidang `PhaseInputs` yang
sesuai (`transitive_lifecycle_regressions`, `foundation_downgrades`)
yang diteruskan ke dalam `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Menegaskan bahwa `crates/verum_kernel/src/arch_transitive.rs`
menyertakan permukaan kanonis berikut:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` adalah batas kedalaman yang aman terhadap
siklus.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Menegaskan bahwa `PhaseInputs` mengekspos
`transitive_lifecycle_regressions` dan `foundation_downgrades`, serta
bahwa `run_arch_phase_one_with` meneruskannya ke dalam
`DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Menegaskan bahwa `crates/verum_compiler/src/session.rs` mengekspos
`resolve_transitive_lifecycle_regressions` dan
`resolve_foundation_downgrades`, serta bahwa
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` memanggilnya dan
mengisi bidang `PhaseInputs` yang sesuai.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Pin keaktifan fungsional yang membangun registri tiga cog (teorema
`start` → teorema `A` → hipotesis `B`), memanggil
`resolve_transitive_lifecycle_regressions`, dan menegaskan bahwa tepat
satu rantai regresi dilaporkan dengan `intermediate = "A"` dan
`terminal = "B"`. Sisi langsung `start → A` tidak mengalami regresi;
hanya rantai kedalaman-2 melalui `A` ke `B` yang melanggar.

Setiap resolver multi-lompatan tambahan dalam kelompok ini
dikomposisikan terhadap `for_each_transitive_peer` alih-alih
menduplikasi penelusuran DFS dan pencegahan siklus.

## 8. Integrasi bundel diagnostik {#8-diagnostic-bundle-integration}

Gerbang `verum audit --arch-discharges` (juga dipanggil oleh
`verum audit --bundle`, yang menghasilkan diagnostik eksekusi
terikat-jalan dengan `l4_load_bearing: false`) mengiterasi daftar
statis `arch_intrinsics` di `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` mengunci seluruh **20**
entri yang ditelusuri oleh `audit.rs`:

- **Dasar (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Permukaan (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Mesin operasional (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Penutupan red-team (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Selain itu, `crates/verum_kernel/src/intrinsic_dispatch.rs` dan
`core/architecture/anti_patterns.vr` mendaftarkan **8 intrinsik
CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), sehingga total terdapat 28
intrinsik `kernel_arch_*` di seluruh tabel pengiriman kernel.

## 9. Referensi silang {#9-cross-reference}

- [Permukaan operasionalisasi](./operationalisation.md)
- [Pemodelan ancaman adversari — vektor serangan yang ditutup](./red-team.md)
- [Ikhtisar katalog anti-pola](./anti-patterns/overview.md)

## 10. Selisih inventaris dua arah lengkap {#10-full-bidirectional-inventory-diff}

Ekosistem tipe arsitektural terbagi menjadi tiga zona di seluruh
`core/architecture/*.vr` dan `crates/verum_kernel/src/arch*.rs`.

### 10.1 Zona cermin bersama (84 tipe) {#10-1-shared-zone-47-types-alignment-pinned}

Baik deklarasi Rust (`pub enum` / `pub struct` di
`crates/verum_kernel/src/arch*.rs`) maupun deklarasi Verum
(`public type` di `core/architecture/*.vr`) ada untuk **84 tipe** di
sepuluh modul berpasangan:

| Modul berpasangan (`core/architecture/` ↔ `verum_kernel::`) | Jumlah | Tipe |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Primitif kapabilitas/batas, siklus hidup/fondasi/tingkat/stratum, CVE, titik tetap, cacat, `CapabilityFieldPresence`, dan `ModuleShape`/`Shape` yang tercantum di §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 varian Verum yang mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq`; kernel menambahkan varian ke-6 `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Enum inti, ukuran daftar induk, dan permukaan fungsi pembantu di
kesepuluh modul ini dipin oleh
`crates/verum_kernel/tests/k_arch_v_alignment.rs` dan diekspor ulang
melalui `core/architecture/mod.vr`.

### 10.2 Zona khusus kernel (24 tipe) — internal parser, fase, dan solver {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Tipe-tipe Rust ini hanya ada di sisi kernel karena merupakan
**representasi atribut internal, jalur penghubung fase, deskriptor
probe, status inferensi baris, atau status penelusur DFS** yang tidak
pernah dibangun langsung oleh kode `.vr` pengguna:

| Berkas | Tipe khusus kernel | Peran |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Tabel metadata siklus hidup per varian dan muatan atribut terurai `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`, dan `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Klasifikasi/metadata kelompok katalog serta masukan cacat internal untuk `AP-006`, `AP-009`, `AP-024`, dan `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Entri tabel ontologi jalur pemanggilan → `Capability` statis untuk inferensi tingkat tubuh |
| `arch_phase.rs` | `PhaseInputs` | Masukan dari kompilator yang diteruskan oleh `run_arch_phase_one_with` ke dalam `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Tipe rangkaian uji probe keaktifan sintetis untuk pengujian mandiri anti-pola |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Status solver inferensi kapabilitas interprosedural polimorfik baris |
| `arch_transitive.rs` | `PeerVisit` | Rekaman kunjungan per langkah yang dikeluarkan oleh `for_each_transitive_peer` |

Menjaga internal parser, fase, dan solver yang bersifat sementara di
sisi kernel menghindari mengikat modul `.vr` yang menghadap pengguna
pada tata letak internal kompilator yang tidak stabil.

### 10.3 Zona khusus Verum (1 tipe) — rekaman registri ontologi kapabilitas {#10-3-verum-only-zone-37-types-analysis-libraries}

| Modul | Tipe khusus Verum | Tujuan |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Rekaman registri per kapabilitas (`name`, deskripsi, penanda hak istimewa, metadata pengusangan) yang mendukung `ATS_V_CANONICAL_CAPABILITIES` untuk penutupan AT-1 |

Di sisi kernel, `verum_kernel::arch::canonical_capability_registry()`
mengekspos nama tag kanonis secara langsung sebagai `Vec<String>`, dan
`pin_capability_ontology_aligned` memverifikasi kesamaan himpunan tag
secara persis di antara kedua sisi.

### 10.4 Membaca inventaris {#10-4-reading-the-inventory}

Untuk mengaudit kesehatan penyelarasan suatu konsep tertentu (misalnya,
`ResourceTag` atau `CounterfactualReport`):

1. Temukan tipe tersebut di §1 atau §10.1 untuk memastikan modul sisi
   Verum dan padanan sisi kernelnya.
2. Buka `crates/verum_kernel/tests/k_arch_v_alignment.rs` dan cari
   pin yang sesuai:
   - Pin tingkat varian (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators`, dll.).
   - Pin modul/fungsi pembantu (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Pin ekspor ulang dan cakupan stdlib
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
