---
sidebar_position: 90
title: "Operasionalisasi — pembantu data-murni dan pin keabsahan"
description: "Bagaimana konsep metodologis ATS-V diekspos sebagai `public fn` di sisi Verum: peringkat siklus hidup, keterterimaan stratum, subsumsi fondasi, klasifikasi modal, daftar pengamat. Ditambah disiplin pin keabsahan yang mendeteksi pergeseran sebelum CI."
slug: "/id/docs/architecture-types/operationalisation"
locale: "id"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Operasionalisasi — pembantu data-murni dan pin keabsahan {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V hidup pada tiga lapisan:

1. **Permukaan deklaratif** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … sintaksis yang digunakan cog untuk menganotasi dirinya sendiri.
2. **Operasionalisasi** — pembantu `public fn` di dalam berkas `.vr`
   yang menghitung properti yang bermakna secara metodologis dari
   tipe permukaan: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Pelepasan-kernel (kernel-discharge)** — aksioma `@kernel_discharge(...)` untuk
   invarian yang tidak dapat diputuskan secara lokal oleh permukaan deklaratif
   (inferensi aliran-kapabilitas, analisis tingkat-bodi, verifikasi
   formal otomatis).

Halaman ini memerinci permukaan lapisan-2 dan **pin
keabsahan (soundness pins)** — fungsi di sisi Verum yang mendeteksi pergeseran antar-pembantu
itu sendiri.

## 1. Mengapa ada lapisan ketiga {#1-why-a-third-layer}

Properti yang dapat diputuskan dari tipe permukaan saja — seperti
`lifecycle_rank`, sebuah ekspresi `match` dengan sembilan lengan — tidak
selayaknya berada di balik aksioma kernel. Menyembunyikan komputasi data-murni
di balik FFI merusak tiga hal:

1. **Keteremuan (discoverability).** LSP tidak dapat melengkapi bidang yang tidak
   dapat dievaluasi oleh editor. `@arch_module(lifecycle: …)` seharusnya memungkinkan
   editor menghitung peringkatnya secara sebaris.
2. **Pembuktian di sisi Verum.** Teorema atas pengurutan siklus hidup /
   subsumsi fondasi / dan sebagainya memerlukan predikat Verum, bukan
   fungsi Rust.
3. **Pergeseran lintas-sisi.** Tanpa padanan di sisi Verum, tidak
   ada pembanding — fungsi Rust diam-diam
   menjadi satu-satunya sumber kebenaran.

Lapisan operasionalisasi memperbaiki hal ini: pembantu tinggal di `.vr`
berdampingan dengan tipenya; cog membuktikan properti atasnya; uji
pin lintas-sisi membandingkan kedua sisi.

## 2. Pembantu yang diekspos oleh `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Konstruktor ergonomis `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Konstruktor ergonomis `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Pembangun ergonomis `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Pembangun ergonomis `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Pembangun ergonomis `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Pembangun ergonomis `Capability.Network(...)` (6 fungsi). |
| `tier_tag(t)`                          | `Tier → Text`                        | Tag token-tunggal yang stabil untuk JSON audit. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Kompatibilitas pemanggil-yang-dipanggil — identitas, keanggotaan himpunan `MultiTier`, atau jembatan eksplisit (`Check` tidak kompatibel dengan tingkat yang dapat dieksekusi). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Tag audit yang stabil. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Benar jhj `s ≠ LAbs` (penutupan batas α AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Tag audit yang stabil. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Refleksif + inklusi kanonik: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Tag audit yang stabil. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Glif CVE satu karakter (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, plus `Plan` warisan). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Poset peringkat untuk `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Benar jhj siklus hidup adalah `[I]` Interpretation (dilarang dalam korpus matang). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Tag stabil untuk tiga makna §2.3.0 (`structural_readiness` bersifat kanonik untuk E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Benar jhj makna adalah konten kanonik CVE-E (hanya `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Tag stabil untuk varian substrat §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Bawaan untuk anotasi ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Tag stabil untuk varian penambatan §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Bawaan untuk artefak asli Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Tag stabil untuk ambang batas K pada `Purpose` yang dideklarasikan. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Tag stabil untuk ambang batas V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Tag stabil untuk ambang batas E (dalam makna `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Tujuan tidak ditentukan bawaan; cog mode ketat `[T]` SEBAIKNYA menimpanya. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Tag stabil untuk jenis cacat arsitektural §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Tag stabil untuk jalur resolusi §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Konstruktor cerdas untuk kelas titik-tetap sifat-universal. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Tag stabil untuk kelas titik-tetap §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Benar jhj `Banach`, `Tarski`, atau `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Konstruktor bawaan (khusus pengujian); cog produksi SEBAIKNYA memasok jalur `operator`/`fixed_point` konkret. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Rekaman deklarasi kosong; nilai bawaan diisi saat waktu audit. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — jumlah sumbu CVE yang ada. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Benar jhj ketiga sumbu ada. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Tag stabil (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Pemetaan migrasi total 27-lengan dari `CveAxisMode³` ke glif CVE produktif. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Tag audit yang stabil. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Urutan ketat pada tangga-ν Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Tag audit yang stabil. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Skema konservatif untuk kapabilitas `Custom` yang belum terselesaikan. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `ModuleShape` hampa untuk cog tanpa `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Tag audit yang stabil. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Urutan parsial kronologis; `false` untuk pasangan yang tidak dapat dibandingkan. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Benar jhj `d.chosen` adalah `Maybe.Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Tag audit yang stabil. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | Daftar 5 kanonik (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Tag audit yang stabil. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Benar jhj `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Benar jhj `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Tag audit yang stabil. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Kesetaraan cermin dari pasangan `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Kode RFC stabil `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Nama singkat kanonik. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Seluruh 46 kode (`AP-001`..`AP-046`) untuk penelusuran waktu eksekusi. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Benar jhj `c` termasuk dalam pita kejujuran-bukti (`AP-041`..`AP-046`). |
| `severity_tag(s)`                 | `Severity → Text`                | Tag audit yang stabil. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Inisialisasi bawaan untuk konteks yang dipasok pemanggil. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Benar jhj komposisi berhasil. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Tag audit yang stabil (`composed` atau `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Jumlah pelanggaran dalam hasil `Rejected`. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Tag audit yang stabil. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Nama singkat kanonik. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Empat invarian dasar. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Akumulator awal kosong. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Benar jhj `r.violations` kosong. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Benar jhj tidak ada galat penguraian DAN tidak ada pelanggaran. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Akumulator awal kosong. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Benar jhj setiap modul bersifat penopang beban. |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Jumlah total pelanggaran di seluruh modul. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Jumlah total galat penguraian di seluruh modul. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Jumlah modul dengan `@arch_module(...)` eksplisit. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Benar jhj setiap langkah komposisi berhasil. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Tag audit yang stabil. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | 13 nama bidang dasar yang dipin dari `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Pin: ukuran daftar bidang dasar tepat 13. |

`core.architecture.parse.ArchParseError` mengekspos 5 varian galat Verum
kanonik (`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`,
`NotAnArchModuleAttribute`) dan mengimplementasikan `Display`, `Debug`,
`PartialEq`, serta `Eq` (sementara `verum_kernel::arch_parse::ArchParseError`
menambahkan varian ke-6 khusus-kernel `DuplicateDeclaration` untuk deklarasi
atau bidang berulang).

Selain 13 nama bidang dasar yang dipin (`exposes`,
`requires`, `preserves`, `consumes`, `at_tier`, `foundation`,
`stratum`, `lifecycle`, `cve_closure_C`, `cve_closure_V_strategy`,
`cve_closure_E`, `composes_with`, `strict`),
`verum_kernel::arch_parse::parse_arch_module` menerima bidang rekaman
`declarations` (`ShapeDeclarations`) dan `cve_closure`
(`CveClosure`, setara dengan tiga bidang datar `cve_closure_*`).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Tag audit yang stabil (12 lengan). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Tag lengan stabil untuk serialisasi tanpa membocorkan muatan dalam. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Tag audit yang stabil (4 lengan). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Benar jhj lengan adalah `HoldsBoth` — satu-satunya lengan yang stabil. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Stabilitas agregat — daftar kosong menghasilkan `false` (penolakan stabilitas akibat ketiadaan bukti). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Menghitung entri dengan `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Tag audit yang stabil (5 lengan). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Tag audit yang stabil. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Tag audit yang stabil (4 lengan). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Benar jhj lengan `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Benar jhj setiap entri cakupan-terpelihara memiliki `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Benar jhj setiap entri cakupan-diperoleh memiliki `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Benar jhj setiap langkah diterima DAN rantai tidak kosong. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Pembantu | Tipe | Tujuan |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Tag jenis-pengamat yang stabil untuk proyeksi Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Tag audit yang stabil. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Benar jhj setiap entri adalah `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Cerminan dari `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` sah jhj tidak kosong DAN semua kesepakatan berstatus `Agree`. Penutupan AT-3 secara tambahan mensyaratkan daftar 5-kanonik lengkap. |

## 3. Pin keabsahan {#3-soundness-pins}

**Pin keabsahan (soundness pin)** adalah fungsi di sisi Verum yang menegaskan
properti non-trivial dari para pembantu, yang dapat diturunkan dari para pembantu
saja. Pin berfungsi sebagai spesifikasi yang dapat dieksekusi — pin akan gagal dengan keras
jika implementasi pembantu bergeser dari kontraknya, dan pin
membentuk fondasi alami bagi pembuktian tingkat Verum yang lebih kuat.

### 3.1 Pin di `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Primitif spesifikasi arsitektur CVE (penutupan AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — hanya StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — ketiga ambang batas ditetapkan
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom berbeda
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — konstruktor cerdas kanonik
public fn seven_configurations_closure_exhaustive() -> Bool; // Penutupan 27-sel CveAxisMode³
```

Masing-masing bernilai `true` pada implementasi yang benar; uji
pin lintas-sisi mengujinya.

### 3.2 Pin di `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Pin di `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 dasar + 8 CVE-AH + 6 kejujuran-bukti)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Pin di `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth stabil secara unik
public fn empty_invariants_unstable_pin() -> Bool;        // daftar kosong => tidak stabil

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted keberhasilan unik
public fn empty_chain_rejected_pin() -> Bool;             // rantai kosong ditolak

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // kosong => tidak ekuivalen
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree berbeda
```

## 4. Jaminan keselarasan lintas-sisi {#4-cross-side-alignment-guarantee}

Pembantu di sisi Verum mencerminkan komputasi di sisi Rust dalam
`verum_kernel::arch::*`. Pergeseran akan merusak pemeriksa tipe
arsitektural, sehingga [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
memin kedua sisi — jumlah varian, string tag, keberadaan pembantu —
dan menggagalkan CI pada penyimpangan apa pun.

## 5. Mengapa pembantu berupa data murni {#5-why-the-helpers-are-pure-data}

Suatu properti *dapat diputuskan pada data murni* jika evaluasinya hanya memerlukan
nilai masukan — tanpa keadaan kernel, tanpa FFI, tanpa
solver verifikasi, tanpa penelusuran AST di luar masukan itu sendiri. Semua
pembantu di atas memenuhi syarat ini:

- `lifecycle_rank` mencocokkan varian — 9 lengan, waktu konstan.
- `stratum_is_admissible` mencocokkan varian — 4 lengan.
- `foundation_directly_subsumed_by` mencocokkan pasangan —
  analisis kasus berhingga.
- `tier_compatible_with` pada dasarnya memiliki bentuk yang sama dengan
  penelusuran dalam `tier_list_contains` yang terbatas.
- `cve_closure_degree` menghitung diskriminan `Maybe.Some` pada
  rekaman tiga-bidang.
- `time_point_precedes` mencocokkan pasangan — masa depan bercabang
  secara eksplisit tidak dapat dibandingkan.

Yang *bukan* data murni:

- **Inferensi aliran-kapabilitas.** Menentukan himpunan kapabilitas
  yang benar-benar dijalankan oleh bodi fungsi memerlukan penelusuran AST
  bertipe. Hal ini tetap berada di kernel dan fase kompilator ATS-V
  (`AP-001 CapabilityEscalation`).
- **Verifikasi invarian batas.** Apakah kode pengiriman-pesan aktual
  milik cog memelihara invarian yang dideklarasikan merupakan properti
  tingkat-bodi, bukan tingkat-Shape.
- **Deteksi siklus graf komposisi.** Memerlukan tampilan graf-modul
  secara menyeluruh, bukan satu Shape tunggal.

Hal-hal tersebut tetap menjadi aksioma `@kernel_discharge(...)`. Disiplinnya:
*jika* suatu properti dapat diputuskan dari tipe permukaan saja, ia
menjadi `public fn`; jika tidak, ia tetap menjadi aksioma
pelepasan-kernel.

## 6. Atribut bertipe tambahan {#6-auxiliary-typed-attributes}

Di luar `@arch_module(...)`, `verum_kernel::arch_parse` menyertakan
pengurai untuk empat atribut bertipe tambahan yang melengkapi
pembawa utama dengan anotasi yang terfokus dan ortogonal. Keempatnya menggunakan
tata bahasa atribut standar Verum (`@name` atau `@name(...)` dengan
`named_arg_list`) — tidak ada produksi tata bahasa baru yang diperkenalkan.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Mencabut larangan `AP-004 TierMixing` untuk fungsi yang dianotasi. Sebuah
jembatan tidak menghilangkan biaya transisi lintas-tingkat;
atribut ini mendeklarasikan bahwa transisi tersebut disengaja agar kronik audit dapat mencatat setiap
transisi lintas-tingkat untuk ditinjau.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Tipe di sisi kernel adalah `verum_kernel::arch::BridgeTier`;
pengurainya adalah `verum_kernel::arch_parse::parse_bridge_tier`.
Jembatan tanpa-operasi (`from == to`) dapat diuraikan tetapi ditandai oleh
pemeriksa arsitektural.

### 6.2 `@deterministic` {#6-2-deterministic}

Atribut penanda (tanpa argumen) yang mendeklarasikan bahwa suatu fungsi harus
menghasilkan keluaran yang identik pada masukan yang identik di berbagai eksekusi, host,
dan domain jam. Dikonsumsi oleh `AP-015 DeterministicViolation`:
pemanggilan primitif non-deterministik (`Random`, jam
sistem, metadata sistem berkas, jaringan) di dalam fungsi yang ditandai
akan memunculkan pelanggaran tersebut.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Diuraikan oleh `verum_kernel::arch_parse::parse_deterministic`
(argumen ditolak dengan `ArchParseError.InvalidValue`).
Determinisme merupakan fondasi bagi verifikasi pemutaran ulang (replay verification) dan
pengujian simulasi deterministik.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Melampirkan klaim Modal-Temporal Architectural Calculus bertipe ke sebuah
fungsi atau cog melalui `verum_kernel::arch_parse::parse_mtac_decision`.
Setiap `MtacDecisionAttr` adalah komitmen arsitektural yang terindeks waktu,
disaksikan pengamat, dan bertipe modal.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Keempat bidang bersifat wajib; kekurangan salah satunya memunculkan
`ArchParseError.MissingRequired`. Pengurai atribut menerima
penulisan varian tanpa-parameter (`TimePoint.Now`, kelima varian
kanonik `Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged`, dan keenam modalitas MAL `Necessity`,
`Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` /
`CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Atribut cakupan untuk invarian lintas-cog, diuraikan oleh
`verum_kernel::arch_parse::parse_arch_corpus`. Jika
`@arch_module(...)` mendeskripsikan Shape dari satu cog,
`@arch_corpus(...)` mendeskripsikan properti yang berlaku di seluruh
korpus.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

Kedua bidang bersifat opsional; bidang yang tidak diisi secara bawaan menggunakan
daftar-4 kanonik dan tanpa jembatan yang dideklarasikan. Deklarasi `foundation_bridges`
mengotorisasi komposisi lintas-fondasi untuk pasangan yang disebutkan
(mencegah `AP-005 FoundationDrift`).

## 7. Tag fondasi — konvensi penggunaan {#7-foundation-tag-usage-convention}

Enum `Foundation` memiliki tujuh penghuni, dengan `ZfcTwoInacc`
sebagai nilai bawaan aktif di seluruh korpus pustaka standar. Varian
lainnya memiliki peran yang presisi yang didefinisikan oleh meta-teori:

| Tag | Kapan digunakan |
|---|---|
| `Foundation.ZfcTwoInacc` | **BAWAAN.** Sumber `.vr` milik cog diimplementasikan dalam meta-teori standar Verum (ZFC + 2 tak-terjangkau-kuat). Cog pustaka standar menggunakan tag ini, termasuk `core/math/hott.vr` dan `core/math/cubical.vr`, yang mengekspos primitif HoTT/kubikal namun dirinya sendiri diimplementasikan dalam ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **DICADANGKAN.** Untuk cog yang semantik sumber `.vr`-nya mengharuskan fondasi yang disebutkan agar sah — yaitu cog yang (a) menggunakan konstruksi unik dari fondasi tersebut (misalnya univalensi sebagai kesetaraan definisional, bukan aksioma), dan (b) memiliki predikat penyempurnaan yang nilai kebenarannya bergantung pada aksioma fondasi itu sendiri. Dipertahankan untuk graf subsumsi (`foundation_directly_subsumed_by`) dan ekstensibilitas multi-fondasi. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Untuk fondasi yang didefinisikan pengguna yang diterima melalui mekanisme registrasi `@framework(corpus, ...)`. |

**Pin arsitektural (`AP-023 FoundationForgery`)**: menandai sebuah cog
dengan `Foundation.Hott` (atau varian non-`ZfcTwoInacc` mana pun) padahal
sumber `.vr`-nya sebenarnya diimplementasikan dalam ZFC merupakan suatu
cacat tersendiri. Pemeriksa arsitektural memunculkan `AP-023` ketika
fondasi yang dideklarasikan tidak sesuai dengan aksioma yang dirujuk.

Oleh karena itu, tag `Foundation.ZfcTwoInacc` secara tepat berlaku untuk
`core/math/hott.vr` (dan rekan-rekannya) karena implementasinya
sah secara ZFC; cog hilir yang merujuk aksioma HoTT melalui
anotasi `@framework(hott, "...")` tidak mengubah hal tersebut — anotasi itu hanya
menambahkan metadata kutipan untuk audit batas-tepercaya.

## 8. Catatan penamaan varian — `Tier.Check` {#8-variant-naming-note-tier-check}

Baik `core.architecture.types.Tier` maupun `verum_kernel::arch::Tier`
menamai tingkat eksekusi khusus-pemeriksaan-tipe dengan `Check` (bukan `TierCheck`).
Pengurai kernel `verum_kernel::arch_parse::parse_tier` menerima
`Tier.Check` di dalam `@arch_module(at_tier: Tier.Check)` dan menolak
`Tier.TierCheck` dengan `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`.
Uji keselarasan lintas-sisi `pin_tier_variants_aligned` menegakkan
agar kedua sisi mempertahankan pengidentifikasi `Check`.
