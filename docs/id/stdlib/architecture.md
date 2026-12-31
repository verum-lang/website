---
sidebar_position: 4
title: architecture
description: "Pustaka Sistem Tipe Arsitektural ATS-V — primitif kanonis, konstruktor pintar, tipe spesifikasi CVE, katalog anti-pola 46 pola, MTAC, kontrafaktual, adjungsi, Yoneda, komposisi, korpus, ontologi kapabilitas, dan orkestrasi fase."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus di seluruh 11 rangkaian submodul dalam core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus, dan phase). Jembatan pelepasan-kernel dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/id/docs/stdlib/architecture"
---

# `core.architecture` — Sistem Tipe Arsitektural ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` adalah sisi asli-Verum dari **Sistem Tipe
Arsitektural (ATS-V)**. Modul ini mencerminkan primitif kernel bukti di
`crates/verum_kernel/src/arch*.rs`, yang disematkan terhadap penyimpangan
oleh rangkaian pengujian penyelarasan lintas-sisi di
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Lapisan ring:** Ring 5 (`domain`) di `core/rings.toml`.
- **Jalur mount:** `core.architecture` (mengekspor ulang tipe, pembantu murni,
  dan jembatan pelepasan-kernel dari `types`, `capability_ontology`,
  `anti_patterns`, `mtac`, `counterfactual`, `adjunction`, `yoneda`,
  `composition`, `corpus`, `phase`, dan `parse`).
- **Kapan memilih `core.architecture` vs alternatifnya:** gunakan
  `@arch_module(...)` dan `core.architecture` untuk mendeklarasikan serta memeriksa
  batas arsitektural tingkat-cog, kapabilitas, fondasi, siklus hidup, dan
  invarian pemfaktoran ulang. Untuk injeksi dependensi runtime gunakan
  [`core.context`](./context.md); untuk sertifikat bukti dan pelepasan taktik
  gunakan [`core.proof`](./proof.md).

## Disiplin penggunaan kembali dibanding penemuan ulang {#reuse-over-invention-discipline}

ATS-V tidak memperkenalkan sistem tipe terpisah atau produksi tata bahasa
baru. Sistem ini dibangun di atas tiga mekanisme Verum yang sudah ada:

1. **Satu atribut bertipe** — `@arch_module(...)` — diurai melalui sintaksis
   argumen atribut standar di `grammar/verum.ebnf`.
2. **Pustaka ini** — tipe jumlah, rekaman, dan fungsi murni Verum biasa
   yang mencerminkan primitif sisi-kernel.
3. **Jembatan pelepasan-kernel** — aksioma `@kernel_discharge("<intrinsic>")`
   yang mengikat analisis statis tak-terputuskan ke kernel bukti, mengikuti pola
   yang sama seperti `core.verify.separation_soundness` dan
   `core.verify.codegen_soundness`.

Disiplin penggunaan substruktural (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) menempel secara ortogonal pada titik pengikatan melalui
`@quantity(...)` alih-alih menduplikasi varian `Capability`.

## Memilih submodul ATS-V {#choosing-an-atsv-submodule}

| Kebutuhan | Gunakan | Permukaan utama |
| --- | --- | --- |
| Mendeklarasikan kapabilitas, batas, tingkat, strata, dan siklus hidup modul | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Mendaftarkan kapabilitas kustom atau memeriksa katalog anti-pola 46 pola | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Memodelkan evolusi arsitektural, kompromi kontrafaktual, dan pemfaktoran ulang adjoin | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Memverifikasi kesetaraan-Yoneda lima pengamat, komposisi `A ⊗ B` bertipe, dan invarian korpus | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Injeksi dependensi runtime atau pelepasan sertifikat bukti formal | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Mulai cepat {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Deklarasi modul, sintaksis atribut, dan cakupan {#module-declarations-attribute-syntax-and-coverage}

### Ruang lingkup penegakan {#enforcement-scope}

- **Gerbang cakupan pustaka standar:** cakupan atestasi `@arch_module(...)`
  di seluruh `core/` sudah lengkap — setiap berkas `.vr` yang membawa tajuk
  berkas `module core;` atau `module core.<path>;` mendeklarasikan satu batas
  modul `@arch_module(...)` yang valid dan terurai, yang ditegakkan secara
  berkelanjutan oleh pengujian penyelarasan lintas-sisi
  `pin_universal_arch_module_coverage_in_core` di
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Yang dikecualikan atau ditolak:** berkas tanpa tajuk `module core...;`
  tidak diperiksa oleh gerbang cakupan stdlib tersebut. Komentar yang menyebut
  `@arch_module`, atribut yang ditempatkan pada fungsi, dan atribut yang
  ditempatkan pada modul anak sebaris tidak dihitung sebagai deklarasi
  tingkat-berkas. Atribut `@arch_module(...)` berulang pada batas modul yang
  sama atau nama bidang berulang dalam satu atribut ditolak sebagai deklarasi
  ganda.
- **Modul pengguna tanpa anotasi:** selama kompilasi, modul tanpa deklarasi
  `@arch_module(...)` menerima `shape_default_for_unannotated()` dan lulus
  pemeriksaan secara kosong dalam mode lunak (`strict: false`).
- **Ruang lingkup pemeriksaan:** gerbang cakupan memvalidasi keberadaan atribut
  dan sintaksis argumen; gerbang ini tidak menetapkan kebenaran fungsional
  maupun kelengkapan analisis arsitektural suatu modul.

### Sintaksis argumen atribut (`:` vs `=`) {#attribute-argument-syntax-vs}

Sintaksis `@arch_module(...)` kanonis menggunakan argumen bernama yang
dipisahkan titik dua (`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Parser atribut kernel (`crates/verum_kernel/src/arch_parse.rs`) juga
menerima argumen bernama yang dipisahkan tanda sama dengan (`field = value`),
seperti:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Kedua bentuk memetakan ke pengiriman parser 13-bidang yang sama. Argumen
posisional tanpa nama bidang selalu ditolak dengan `ArchParseError.InvalidValue`.

### Maksud penulis dan `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` mengidentifikasi sebuah definisi, bukan teorema yang
telah dibuktikan. Jangan menambahkan label teorema, invarian yang dijaga, atau
saksi bukti semata-mata untuk memenuhi cakupan. Tambahkan hanya batasan dan
bukti yang benar-benar disediakan oleh modul. Secara khusus, bidang `requires`
atau `exposes` yang dihilangkan mencatat `false` pada
`ModuleShape.capability_fields` (`CapabilityFieldPresence`) dan tidak
memberlakukan batasan buatan penulis, sedangkan daftar kosong eksplisit
(`requires: []`) mencatat `true` dan membatasi permukaan tersebut agar kosong.

Deklarasi tetap harus ditafsirkan bersama operasi terpecahkan milik
kompilator, masukan analisis yang tersedia, serta bukti apa pun yang diperiksa
secara independen. Lihat
[arsitektur tersimpulkan dan tersemat](../architecture-types/ats-v2-direction.md)
untuk peran terpisah dari deklarasi, dependensi tersimpulkan, dan kewajiban bukti.

## Daftar modul {#module-roster}

| Berkas | Peran |
| --- | --- |
| `types.vr` | Primitif kanonis (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), konstruktor pintar `capability_*`, tipe spesifikasi CVE, dan pembantu murni |
| `parse.vr` | Tipe galat penguraian `@arch_module(...)` (`ArchParseError`) dan daftar kanonis 13 bidang (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registri kapabilitas kustom (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Katalog 46 pola (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), pembantu daftar murni, dan jembatan pelepasan-kernel |
| `mtac.vr` | Kalkulus Arsitektural Modal-Temporal (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Penalaran kontrafaktual non-destruktif (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Penganalisis adjungsi pemfaktoran ulang (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Pemeriksa kesetaraan-Yoneda (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Komposisi `A ⊗ B` bertipe (`CompositionResult`) dan jembatan asosiatif |
| `corpus.vr` | Invarian lintas-cog (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Permukaan orkestrator fase kompilasi (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Akar modul payung dan ekspor ulang |

## Bidang `@arch_module` kanonis dan galat parser (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` mengembalikan tepat 13 nama bidang yang
diterima di dalam `@arch_module(...)`, disematkan oleh
`arch_module_field_count_invariant()`.

| Bidang | Bentuk nilai yang diterima | Arti |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Kapabilitas yang diekspos secara eksternal oleh modul |
| `requires` | `List<Capability>` | Kapabilitas yang diperlukan dari modul rekan |
| `preserves` | `List<BoundaryInvariant>` | Invarian batas yang dihormati di seluruh pemanggilan internal |
| `consumes` | `List<Text>` | Anggaran sumber daya linear/afin dalam format `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms`, atau `ns`) |
| `at_tier` | `Tier` | Tingkat eksekusi yang diizinkan (`Interp`, `Aot`, `Gpu`, `Check`, atau `MultiTier([...])`) |
| `foundation` | `Foundation` | Profil fondasi meta-teoretis (bawaannya `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Posisi dalam ruang moduli MSFS (bawaannya `MsfsStratum.LFnd`; `LAbs` dilarang) |
| `lifecycle` | `Lifecycle` | Tahap pematangan epistemik |
| `cve_closure_C` | `Text` | Jalur saksi konstruktif (sumbu K/C dari `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Langkah tangga verifikasi (sumbu V dari `CveClosure`) |
| `cve_closure_E` | `Text` | Titik masuk yang dapat dieksekusi atau perintah audit (sumbu E dari `CveClosure`) |
| `composes_with` | `List<Text>` | Jalur modul rekan yang dikomposisikan dengan cog ini |
| `strict` | `Bool` | Sakelar mode ketat (`true` mengubah penutupan CVE yang hilang dan peringatan lunak menjadi galat keras) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` memaparkan enum lima varian `ArchParseError` —
yang mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq` — bersama
`arch_parse_error_tag(e: ArchParseError) -> Text`:

| Varian | `arch_parse_error_tag` | Kapan dimunculkan |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Nama bidang berada di luar daftar 13 bidang (menyertakan saran ejaan terdekat bila tersedia) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Nilai argumen memiliki bentuk AST yang salah atau diteruskan secara posisional |
| `MissingRequired { field: Text }` | `"missing_required"` | Bidang wajib dihilangkan dalam mode ketat |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Nama varian tidak dikenali untuk `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier`, dll. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Ekspresi yang diteruskan ke parser bukan pemanggilan `@arch_module(...)` |

Di sisi kernel (`crates/verum_kernel/src/arch_parse.rs`), atribut `@arch_module`
ganda atau nama bidang ganda dalam satu atribut juga ditolak dengan galat
deklarasi ganda.

## Primitif kanonis dan konstruktor pintar (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Kapabilitas dan keluarga tag {#capabilities-and-tag-families}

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
    | CustomCapability(Text);
```

Tipe tag pendukung:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (milidetik), `OnEvent(Text)`, dengan pembantu `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` dan `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` dengan cadangan konservatif `capability_schema_inferred_default()`.

#### Konstruktor pintar `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Konstruktor | Tanda tangan | Nilai `Capability` yang setara |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Batas, fondasi, tingkat, strata, dan siklus hidup {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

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

- **Tipe pembantu batas:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`), dan `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Subsumsi fondasi (`foundation_directly_subsumed_by`):** refleksif pada semua varian non-kustom ditambah dua inklusi kanonis tanpa jembatan — `Mltt` ke dalam `Cic` dan `Hott` ke dalam `Cubical`. Pasangan lintas-paradigma (seperti `ZfcTwoInacc` dan `Hott`) memerlukan `@framework(bridge_corpus, ...)` eksplisit. Menandai `Foundation.Hott` atau `Foundation.Cubical` pada kode yang diimplementasikan di Verum standar (`ZfcTwoInacc`) memicu `FoundationForgery` (`ATS-V-AP-023`).
- **Kompatibilitas tingkat (`tier_compatible_with`):** refleksif pada `Interp`, `Aot`, dan `Gpu`, serta keanggotaan himpunan terhadap `MultiTier`. `Tier.Check` (hanya pemeriksaan tipe) tidak kompatibel dengan setiap tingkat yang dapat dieksekusi.
- **Penerimaan stratum (`stratum_is_admissible`):** `true` untuk `LFnd`, `LCls`, dan `LClsTop`; `false` secara eksklusif untuk `LAbs` (mengklaim `LAbs` memicu `ATS-V-AP-011`).
- **Poset peringkat siklus hidup (`lifecycle_rank` dan `lifecycle_cve_glyph`):**
  `Theorem` (peringkat 6, `"T"`) `>` `Definition` / `Conditional` (peringkat 5, `"D"` / `"C"`) `>` `Postulate` (peringkat 4, `"P"`) `>` `Plan` (peringkat 3, `"Plan"`) `>` `Hypothesis` (peringkat 2, `"H"`) `>` `Interpretation` (peringkat 1, `"I"`, ditolak dalam korpus matang oleh `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (peringkat 0, `"✗"` / `"O"`).
- **Penutupan CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` mengurutkan sembilan strategi dari `Runtime` (0) melalui `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, hingga `Synthesize` (8) via `verify_strategy_rank`. `cve_closure_degree(cve)` menghitung sumbu yang terisi (`0..=3`), dan `cve_closure_is_fully_closed(cve)` berlaku jika dan hanya jika ketiga sumbu disetel. `CveAxisMode` (`Positive`, `Partial`, `Absent`) dan `seven_configurations_closure_witness(c, v, e)` memetakan setiap tripel dalam ruang konfigurasi 27-sel ke glif siklus hidup produktif kanonisnya (`"[T]"`, `"[C]"`, `"[H]"`, atau `"[I]"`).

### `ModuleShape` dan pin keabsahan murni {#moduleshape-and-pure-soundness-pins}

`ModuleShape` adalah sidik jari agregat yang dibangun dari `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict`, dan
`declarations: Maybe<ShapeDeclarations>`). Pembantu tag murni
(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) serta pin
invarian yang dapat diputuskan (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`) berjalan
langsung di Verum tanpa menyeberang ke dalam kernel.

## Tipe spesifikasi CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` mengoperasionalkan primitif hukum-arsitektural CVE
yang dikemas secara opsional di dalam `ShapeDeclarations` (dibangun kosong
melalui `shape_declarations_empty()`).

| Tipe | Varian / Bidang | Pembantu murni & semantik |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Hanya `StructuralReadiness` yang merupakan konten kanonis dari sumbu CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Cog `[T]` mode ketat tanpa pengungkapan eksplisit memicu `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Klaim non-CHL tanpa penjangkaran memicu `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — ambang sumbu konstruktif yang memadai |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — ambang sumbu verifikasi yang memadai |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — ambang kesiapan-struktural yang memadai |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Mengakhiri audit ketat setelah ambang terpenuhi; menghilangkannya dalam mode ketat memicu `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` memodifikasi hukum arsitektural; `L2Refinement` menyempurnakan metodologi) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Rekaman asal-usul terstruktur untuk cacat yang diajukan terhadap arsitektur itu sendiri |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Pengklasifikasi titik-tetap sifat universal dengan konstruktor pintar `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Mengartikulasikan ulang bentuk modul swa-referensial sebagai `(T_X, Fix(T_X))`; ketiadaannya pada bentuk swa-referensial memicu `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Placeholder uji: `self_reference_witness_unspecified()`. |

`FixpointCategory` memiliki varian `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory`, dan `CustomCategory(Text)`; `EndomorphismClass`
memiliki `Contracting`, `Monotone`, `ContinuousFunctor`, dan
`CustomEndomorphismClass(Text)`; `FixpointTheorem` memiliki `Banach`,
`Tarski`, `Adamek`, dan `Custom(Text)`.

## Ontologi kapabilitas kustom (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Setiap `Capability.CustomCapability(name)` yang digunakan dalam deklarasi
`@arch_module(...)` harus tercantum di `ATS_V_CANONICAL_CAPABILITIES` (atau
registri yang diperluas korpus). Nama kustom yang tidak terdaftar gagal pada
pemeriksaan ontologi kapabilitas sehingga sebuah cog tidak dapat memalsukan tag
berhak istimewa secara sebaris.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Deskripsi |
| --- | --- | --- |
| `"logger"` | `false` | Penampung pencatatan terstruktur untuk memancarkan rekaman log |
| `"metrics"` | `false` | Pemancar metrik untuk counter, gauge, dan histogram |
| `"tracing"` | `false` | Pemancar span pelacakan terdistribusi |
| `"config_read"` | `false` | Akses hanya-baca ke penyimpanan konfigurasi |
| `"config_admin"` | `true` | Mutasi konfigurasi tingkat-admin |
| `"supervisor_spawn"` | `false` | Memicu tugas anak dalam pohon pengawasan terstruktur |
| `"kernel_intrinsic"` | `true` | Memanggil intrinsik kernel melalui `@kernel_discharge` |

Semua entri kanonis saat ini membawa `deprecation: Maybe.None`.

## Daftar anti-pola (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` mengenumerasi 46 anti-pola kanonis di lima pita, masing-masing
dipetakan ke kode `ATS-V-AP-NNN` stabil oleh `anti_pattern_code_str` dan
pengidentifikasi singkat oleh `anti_pattern_name`. `anti_pattern_full_roster()`
mengembalikan seluruh 46 entri (disematkan oleh
`anti_pattern_roster_size_invariant()`), dan `anti_pattern_is_proof_honesty`
mengidentifikasi pita kejujuran-bukti.

| Pita | Kode | Pola representatif |
| --- | --- | --- |
| Inti kapabilitas & komposisi | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Ekstensi batas, siklus hidup & ontologi | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Lengan modal-temporal MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Pita kebersihan-artikulasi CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Pita kejujuran-bukti & anti-reward-hacking | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Setiap `AntiPatternViolation` membawa `code`, `severity: Severity`
(`Error`, `Warning`, atau `Hint`, diberi tag oleh `severity_tag`), `summary`,
`human_message`, dan `auto_fix_suggestion: Maybe<Text>`. `DiagnosticContext`
menyediakan `cog_name` dan `parent_module: Maybe<Text>` (bawaan melalui
`diagnostic_context_default()`).

## Kalkulus Arsitektural Modal-Temporal (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC memodelkan arsitektur sebagai funktor dari waktu, keputusan, dan pengamat
ke bentuk modul menggunakan `TimePoint` (`Past(Int)`, `Now`, `Future(Int)`,
`Counterfactual(Text)`), `Decision` / `DecisionOption`, `Observer` (`EndUser`,
`PeerCog`, `Stakeholder`, `Auditor`, `Adversary`), `ArchProposition`
(`HasCapability(Text)`, `FoundationStable`, `PublicApiUnchanged`,
`CustomProposition(Text)`), `ModalAssertion`, `ArchEvolution`
(`ComplexityClass`, `Reversibility`), `CounterfactualPair`, dan
`AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Pembantu murni dan pin keabsahan: `time_point_tag`, `time_point_precedes`
(kisi non-linear; cabang kontrafaktual yang berbeda tidak dapat dibandingkan),
`decision_is_resolved`, `observer_tag`, `observer_full_canonical_roster` (daftar
lima pengamat persis, disematkan oleh `observer_roster_size_invariant`),
`modal_assertion_tag`, `modal_is_temporal`, `modal_is_modal`
(`modal_temporal_disjoint`), `arch_proposition_tag`,
`adjunction_witness_is_adjoint_of` (`adjunction_mirror_symmetry`), dan
`time_counterfactual_branches_isolated`.

## Penalaran kontrafaktual (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Evaluasi "bagaimana jika" non-destruktif membandingkan keputusan `ModuleShape`
dasar dan alternatif di seluruh 11 proyeksi `ArchMetric` garis dasar ditambah
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) serta mengevaluasi setiap proposisi
stabilitas ke `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`).

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Pembantu murni dan pin: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (mengembalikan `true` jika dan hanya jika
`invariant_evaluations` tidak kosong dan setiap entri bernilai
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin`, dan `empty_invariants_unstable_pin`.

## Penganalisis adjungsi (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Memodelkan pemfaktoran ulang sebagai pasangan funktor adjoin `F: Old → New ⊣ G: New → Old`
di seluruh empat pengenal kanonis (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) ditambah `CustomAdjunction(Text)`
dengan `RefactoringDirection` (`Forward` atau `Backward`). Analisis
mengembalikan `AdjunctionAnalysis` yang membawa `PreservedCoverage`,
`GainedCoverage`, dan `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`). Rantai sekuensial dikomposisikan
melalui `RefactoringChain` dan `ChainAnalysis`; rantai kosong ditolak oleh
`chain_acceptance_predicate` (disematkan oleh `empty_chain_rejected_pin` dan
`verdict_acceptance_uniqueness_pin`). Pembantu murni:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds`, dan `all_gain_holds`.

## Pemeriksa kesetaraan-Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` mengagregasi rekaman `ObserverAgreement` (`AgreementStatus`:
`Agree` atau `Disagree`) yang membandingkan proyeksi `ShapeObservation`
(`EndUserView`, `PeerCogView`, `StakeholderView`, `AuditorView`,
`AdversaryView`) di seluruh daftar lima pengamat kanonis:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` mengembalikan `true` jika dan hanya jika
`agreements` tidak kosong dan `all_agreements_agree` berlaku;
`count_disagreements` menghitung entri `Disagree`, dan jembatan kernel
`kernel_arch_yoneda_canonical_roster_complete` mensyaratkan kehadiran daftar
lima pengamat secara lengkap. Pembantu dan pin pendukung:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin`, dan
`agreement_status_disjoint_pin`.

## Komposisi (`composition.vr`) {#composition-composition-vr}

Komposisi `A ⊗ B` bertipe mengembalikan `CompositionResult`
(`Composed(ModuleShape)` atau `Rejected(List<AntiPatternViolation>)`) dengan
pembantu `composition_result_is_composed`, `composition_result_tag`, dan
`composition_result_violation_count`. Komposisi yang terbentuk baik memeriksa
aliran kapabilitas (`B.requires ⊆ A.exposes`), kompatibilitas fondasi,
kompatibilitas tingkat, penerimaan stratum (tanpa `LAbs`), dan asiklisitas;
asosiatifitas `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` didukung oleh
`kernel_arch_composition_associative`.

## Invarian korpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

Verifikasi lintas-cog memeriksa empat aturan `CorpusInvariant` kanonis di
seluruh graf dependensi yang ter-mount (dikembalikan oleh
`corpus_invariant_full_list`, disematkan oleh
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — graf komposisi bersifat asiklik di seluruh semua cog.
- `FoundationConsistency` (`"foundation_consistency"`) — para cog berbagi fondasi atau mendeklarasikan `@framework(bridge_corpus, ...)` secara eksplisit.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — tidak ada cog yang mendeklarasikan `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — setiap kapabilitas yang diperlukan diekspos oleh cog produsen atau terdaftar dengan `transfers_privilege: true` di `capability_ontology`.

`CorpusReport` mengagregasi `total_cogs` dan `violations: List<CorpusViolation>`
dengan pembantu `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()`, dan `corpus_report_is_load_bearing`.

## Orkestrator fase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` mencerminkan penggerak fase kernel di
`crates/verum_kernel/src/arch_phase.rs` (terhubung ke pipeline kompilator
antara inferensi tipe dan codegen VBC di
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Fase ini menelusuri
setiap modul tanpa keluar lebih awal sehingga seluruh galat penguraian dan
pelanggaran anti-pola muncul dalam satu lintasan.

Memaparkan `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, serta pembantu murni
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`,
dan `composition_verification_is_load_bearing`.

## Jembatan pelepasan-kernel (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Setiap pemeriksaan arsitektural tak-terputuskan di `core.architecture`
dideklarasikan sebagai aksioma `@framework(ats_v, ...)` yang membawa anotasi
`@kernel_discharge("<intrinsic>")` yang merutekan langsung ke kernel bukti:

| Submodul | Aksioma `@kernel_discharge` | Urusan yang dilepaskan |
| --- | --- | --- |
| `anti_patterns.vr` (inti dasar) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Kapabilitas inti, batas, komposisi, siklus hidup, fondasi, penutupan CVE, pengiriman 46-pola penuh, dan saksi keabsahan ujung-ke-ujung |
| `anti_patterns.vr` (penutupan pengerasan) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Validasi kapabilitas kustom terdaftar, kelengkapan Yoneda lima pengamat penuh, penutupan CVE tak bersyarat untuk `Lifecycle.Theorem`, dan validasi tata bahasa sumber daya `consumes` |
| `anti_patterns.vr` (kebersihan artikulasi CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Pelepasan per-pola untuk `ATS-V-AP-033` hingga `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Invarian struktural modal-temporal dan `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Mesin metrik dan invarian kontrafaktual non-destruktif |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Klasifikasi pemfaktoran ulang adjoin dan analisis rantai |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Pemeriksa kesetaraan-Yoneda lima pengamat |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Pembentukan baik `A ⊗ B` dan pin asosiatifitas |
| `corpus.vr` | `kernel_arch_corpus_verify` | Penelusur invarian korpus lintas-cog (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Penggerak fase ATS-V kompilator (`run_arch_phase`) |

## Penyelarasan lintas-sisi {#cross-side-alignment}

Primitif sisi-kernel berada di `crates/verum_kernel/src/arch*.rs`, dan
`crates/verum_kernel/tests/k_arch_v_alignment.rs` menyematkan kedua sisi
bersama-sama sehingga setiap penyimpangan varian, bidang, tag, atau pembantu
menggagalkan CI sebelum penggabungan. Hal ini mengikuti disiplin sumber
kebenaran tunggal yang sama seperti `crates/verum_common/src/well_known_types.rs`
dan `core/base/primitives.vr`.

## Status {#status}

| Berkas | Status | Rangkaian kesesuaian |
| --- | --- | --- |
| `mod.vr` | **partial** | — (ekspor ulang payung dari submodul terverifikasi) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## Lihat juga {#see-also}

- [Arsitektur tersimpulkan dan tersemat](../architecture-types/ats-v2-direction.md) — peran terpisah dari deklarasi penulis, dependensi tersimpulkan, dan kewajiban bukti.
- [Stdlib → proof](./proof.md) — pelepasan dan sertifikat kernel bukti.
- [Stdlib → math](./math.md) — strata MSFS dan registri kerangka kerja yang dirujuk oleh `@arch_module`.
- [Stdlib → action](./action.md) — enaktmen sisi-DC dan verifikasi koherensi.
