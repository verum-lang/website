---
sidebar_position: 4
title: architecture
description: "Pustaka Sistem Tipe Arsitektural ATS-V — tipe kanonis, katalog anti-pola 46-pola, MTAC, kontrafaktual, adjungsi, Yoneda, komposisi, korpus, dan orkestrasi fase."
status: regression-only
locale: "id"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/id/docs/stdlib/architecture"
---

# `core.architecture` — Sistem Tipe Arsitektural ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` adalah sisi asli-Verum dari **Sistem Tipe
Arsitektural (ATS-V)**. Modul ini mencerminkan primitif sisi-kernel dalam
`crates/verum_kernel/src/arch*.rs` melalui uji penyemat lintas-sisi di
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, yang menggagalkan CI jika
terjadi penyimpangan.

## Disiplin penggunaan kembali dibanding penemuan ulang {#reuse-over-invention-discipline}

Ekstensi ATS-V secara sengaja BUKAN merupakan sistem tipe yang terpisah. Ekstensi ini
menggunakan kembali permukaan bahasa yang ada:

1. **Satu atribut bertipe** — `@arch_module(...)` — dikenali oleh
   pengiriman internal-kompilator menggunakan bentuk generik `identifier(args)`
   di `grammar/verum.ebnf`.
2. **Pustaka ini** — deklarasi `type X is variant_list` dan
   rekaman asli-Verum yang mencerminkan primitif sisi-kernel.
3. **Jembatan pelepasan-kernel per-modul** yang dideklarasikan sebagai
   aksioma `@kernel_discharge(<intrinsic>)` — satu untuk setiap subsistem
   arsitektural, mengikuti pola yang sama seperti
   `core.verify.separation_soundness` dan
   `core.verify.codegen_soundness`.

Nol kata kunci baru; nol produksi tata bahasa baru; semuanya menggunakan kembali
mekanisme atribut, aksioma, dan penyemat lintas-sisi yang sudah ada.

## Deklarasi dan cakupan modul {#module-declarations-and-coverage}

Setiap modul di bawah `core/` harus memiliki deklarasi `@arch_module(...)`
yang terurai. Gerbang `pin_universal_arch_module_coverage_in_core` di
`crates/verum_kernel/tests/k_arch_v_alignment.rs` memeriksa atribut modul
dan memvalidasi argumennya melalui pengurai atribut arsitektur. Sebuah
komentar yang berisi nama atribut bukanlah sebuah deklarasi. Gerbang ini melaporkan
deklarasi yang hilang atau cacat; ia tidak membuktikan kebenaran fungsional
atau kelengkapan analisis arsitektural suatu modul.

`Lifecycle.Definition` mengidentifikasi sebuah definisi alih-alih teorema yang telah terbukti.
Jangan menambahkan label teorema, invarian yang dipertahankan, atau saksi pembuktian semata-mata
untuk memenuhi cakupan. Tambahkan hanya kendala dan bukti yang benar-benar disediakan
oleh modul tersebut. Secara khusus, bidang `requires` atau `exposes` yang dihilangkan tidak memaksakan
kendala buatan apa pun, sedangkan daftar kosong yang eksplisit membatasi permukaan tersebut
menjadi kosong. Nilai yang disimpulkan atau bawaan bukanlah bukti dari maksud yang ditulis.

Kosakata bertipe digunakan bersama dengan `core.architecture.types`. Sebuah deklarasi
tetap harus ditafsirkan bersama operasi terurai milik kompilator,
masukan analisis yang tersedia, serta bukti apa pun yang diperiksa secara independen. Lihat
[arsitektur tersimpul dan tersemat](../architecture-types/ats-v2-direction.md)
untuk peran terpisah dari deklarasi, dependensi tersimpul, dan kewajiban
pembuktian.

## Daftar modul {#module-roster}

| Berkas | Apa yang disediakannya |
|---|---|
| `types.vr` | Primitif kanonis — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, ditambah tipe spesifikasi arsitektur-CVE (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Katalog 46-pola — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, pembantu murni, dan 20 jembatan pelepasan-kernel |
| `mtac.vr` | Kalkulus Arsitektural Modal-Temporal — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness`, dan daftar kanonis 5-pengamat |
| `adjunction.vr` | Penganalisis adjungsi untuk pemfaktoran ulang — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Penalaran kontrafaktual non-destruktif — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Pemeriksa kesetaraan-Yoneda — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Permukaan orkestrator fase-kompilasi ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Invarian lintas-cog — `CorpusInvariant`, `CorpusViolation`, `CorpusReport`, dan 4 pemeriksaan dasar |
| `composition.vr` | Komposisi bertipe `A ⊗ B` — `CompositionResult` dan penyemat asosiatifitas |
| `parse.vr` | Tipe galat pengurai `@arch_module(...)` — `ArchParseError` (5 varian) dan penyemat daftar kanonis 13-bidang (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Nama kapabilitas kustom terdaftar (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Akar modul dan ekspor ulang |

## Primitif kanonis (`types.vr`) {#canonical-primitives-types-vr}

Setiap varian di bawah ini dideklarasikan di `core/architecture/types.vr`. Suatu
kapabilitas menentukan operasi yang dapat dilakukan cog pada sumber daya bertanda.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // terdaftar di capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // bawaan dalam @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // fondasional — sebagian besar modul berada di sini
    | LCls
    | LClsTop
    | LAbs;

// Sembilan tahap siklus hidup; sebagian besar membawa Text justifikasi atau daftar kondisi.
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Header modul dapat mendeskripsikan definisi tanpa menegaskan pembuktian. Sebagai
contoh, modul kode galat Windows mendeklarasikan:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Daftar anti-pola (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 anti-pola kanonis yang disusun ke dalam lima pita, masing-masing membawa
string kode `ATS-V-AP-NNN` yang stabil yang dikembalikan oleh `anti_pattern_code_str`:

- **AP-001..010** — inti kapabilitas dan komposisi (mis. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — ekstensi batas, siklus hidup, dan ontologi kapabilitas (mis. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — cabang modal-temporal MTAC (mis. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — pita kebersihan-artikulasi CVE (mis. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — pita kejujuran-pembuktian dan anti-peretasan-imbalan (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Setiap `AntiPatternViolation` membawa `code`, `severity`, `summary`,
`human_message`, dan `auto_fix_suggestion: Maybe<Text>`, sementara
`DiagnosticContext` menyediakan `cog_name` dan `parent_module`.

```verum
public type Severity is
    | Error     // galat keras — menggagalkan audit ketat
    | Warning   // tidak memblokir — bawaan mode lunak
    | Hint;     // saran perbaikan
```

## Kalkulus Arsitektural Modal-Temporal (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC memformalkan evolusi temporal dan percabangan keputusan dari
bentuk arsitektural menggunakan `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair`, dan `AdjunctionWitness`:

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## Penalaran kontrafaktual (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Analisis "bagaimana jika" non-destruktif pada metrik arsitektural:
"apakah pemfaktoran ulang ini akan mempertahankan invarian X jika kita memilih keputusan
alternatif?". Kedua keputusan tetap menjadi bentuk bertipe; mesin menghitung
metrik komparatif tanpa memutasikan registri sumber.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable` berlaku jika dan hanya jika `invariant_evaluations` tidak kosong dan
setiap evaluasi berstatus `InvariantStatus.HoldsBoth`.

## Penganalisis adjungsi (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Memodelkan pemfaktoran ulang arsitektural sebagai pasangan fungtor adjoin
`F: Old → New ⊣ G: New → Old`, mengenali empat adjungsi kanonis
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) ditambah `CustomAdjunction(Text)`. Analisis menghasilkan
`AdjunctionAnalysis` dengan putusan `Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, atau `GainClaimFailure`, dan menyusun urutan melalui
`RefactoringChain` / `ChainAnalysis`.

## Pemeriksa kesetaraan-Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` adalah tipe rekaman yang merangkum kesepakatan pengamat di seluruh
daftar kanonis lima-pengamat (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Dua bentuk arsitektural setara-Yoneda jika dan hanya jika `agreements`
tidak kosong dan setiap pengamat kanonis memproyeksikan `AgreementStatus.Agree`.
Periksa `agreements` secara langsung untuk melihat `ShapeObservation` dasar dan
alternatif milik setiap pengamat serta mengidentifikasi pengamat yang tidak sepakat;
`disagreement_count` merangkum jumlah entri `Disagree`.

## Komposisi (`composition.vr`) {#composition-composition-vr}

Komposisi bertipe `A ⊗ B` menghasilkan `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) dan tunduk
pada penyemat asosiatifitas `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` untuk setiap
tiga serangkai yang kompatibel berpasangan.

## Invarian korpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Invarian lintas-cog berlaku di seluruh graf dependensi alih-alih pada
satu modul tunggal. Empat pemeriksaan `CorpusInvariant` kanonis tersebut adalah:

- `NoCircularDependencies` — graf komposisi bersifat asiklik di semua cog.
- `FoundationConsistency` — semua cog berbagi satu fondasi, atau pasangan lintas-fondasi mendeklarasikan `@framework(bridge_corpus, ...)` secara eksplisit.
- `NoLAbsClaim` — tidak ada cog yang mendeklarasikan `MsfsStratum.LAbs`.
- `CapabilityClosure` — setiap kapabilitas yang disyaratkan diekspos oleh cog produsen atau terdaftar dengan `transfers_privilege: true` di `capability_ontology`.

Setiap `CorpusViolation` membawa `kind`, `summary`, `human_message`, dan
`affected_cogs`.

## Orkestrator fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` mencerminkan `verum_kernel::arch_phase`, yang berjalan
di antara inferensi tipe dan pembuatan kode VBC (terhubung di
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Permukaan sisi-Verum
mengekspos `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, pembantu penopang-beban murni dan agregasi
(`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`), serta jembatan
`@kernel_discharge("kernel_arch_phase_orchestrator")` yang didukung oleh
`verum_kernel::arch_phase::run_arch_phase`.

## Status {#status}

| Berkas | Status |
|---|---|
| `mod.vr` | **belum didokumentasikan** — akar modul dan ekspor ulang |
| `types.vr` | **belum terverifikasi** — primitif kanonis — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **belum terverifikasi** — katalog 46-pola dan jembatan — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **belum terverifikasi** — primitif dan pembantu MTAC — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **belum terverifikasi** — metrik dan laporan kontrafaktual — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **belum terverifikasi** — penganalisis dan rantai pemfaktoran ulang — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **belum terverifikasi** — pemeriksa dan daftar pengamat — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **hanya regresi** — komposisi `⊗` dan penyemat asosiatifitas — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **hanya regresi** — 4 invarian dasar — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **hanya regresi** — permukaan orkestrator — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **hanya regresi** — galat pengurai dan penyemat daftar 13-bidang — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **belum terverifikasi** — registri kapabilitas kustom — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Penyelarasan lintas-sisi {#cross-side-alignment}

Primitif sisi-kernel berada di `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` adalah penyemat
lintas-sisi: penyimpangan apa pun (varian baru di satu sisi, bidang yang diganti nama di sisi lain,
atau ketidakcocokan pita-tingkat-keparahan) menggagalkan CI sebelum penggabungan.

Hal ini mengikuti disiplin penyelarasan yang sama seperti
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — satu sumber kebenaran kanonis di
sisi kernel, satu proyeksi asli-Verum di sisi pustaka, dan satu uji
penyemat yang gagal saat terjadi penyimpangan.
