---
sidebar_position: 92
title: "Taraflar arası hizalama — çekirdek ↔ Verum sabitleme testleri"
description: "Verum tarafındaki `core.architecture.*` bildirimlerinin Rust tarafındaki `verum_kernel::arch*` enum, struct ve yardımcı işlevleriyle nasıl uyumlu kaldığı. Sabitleme disiplini, sapma tespiti ve tam çift yönlü envanter."
slug: "/tr/docs/architecture-types/cross-side-pin"
locale: "tr"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Taraflar arası hizalama — çekirdek ↔ Verum sabitleme testleri {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V, gerçeklemesini iki tarafa ayırır:

- **Verum tarafı** (`core/architecture/*.vr`), cog'ların `@arch_module(...)`
  ve saf veri analizi yardımcılarını yazarken gördüğü yüzeydir:
  türler, varyantlar, yardımcı işlevler ve `@kernel_discharge(...)`
  aksiyomları.
- **Çekirdek tarafı** (`crates/verum_kernel/src/arch*.rs`),
  `@arch_module(...)` bildirimini ayrıştıran, `Shape` yapılarını
  oluşturan, 46 örüntülü kataloğu (`AP-001`..`AP-046`) çalıştıran ve
  mimari değişmezleri içsel işlevler (intrinsics) aracılığıyla doğrulayan
  Rust gerçeklemesidir.

Her iki taraf da birbiriyle uyumlu olmalıdır. Ayrıştırıcı,
`verum_kernel::arch::Tier::Check` oluşturmak için `"Check"` varyant
dizesini kabul eder; Verum tarafındaki tür `Tier.TierCheck` olarak
adlandırılsaydı, hiçbir cog ayrıştırılabilir bir bildirim üretemezdi. Taraflar arası sabitleme test paketi bu türden
sessiz sapmaları ortadan kaldırır.

## 1. Senkronize tutulan bileşenler {#1-what-stays-in-sync}

Sabitleme disiplini, mimari tür sistemi için **paylaşılan her varyantı,
her varyant etiketini, her sabitlenmiş yardımcı işlevi, her liste
boyutunu ve her kararlı RFC kodunu** kapsar. Tüm `core/architecture/*.vr`
ve `crates/verum_kernel/src/arch*.rs` modüllerindeki tam çift yönlü
envanter için §10'a bakın.

### 1.1 Yetenek/sınır ilkelleri {#1-1-capability-boundary-primitives}

| Öğe | Verum tarafı | Çekirdek tarafı | Şekil / varyantlar |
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
| `Boundary` (kayıt) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 alan |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 alan |

### 1.2 Yaşam döngüsü / temel / katman / tabaka {#1-2-lifecycle-foundation-tier-stratum}

| Öğe | Verum tarafı | Çekirdek tarafı | Varyantlar |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 kanonik + 2 eski) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 CVE ilkelleri (Yapıcı / Doğrulanabilir / Yürütülebilir) {#1-3-cve-primitives-constructive-verifiable-executable}

| Öğe | Verum tarafı | Çekirdek tarafı | Şekil / varyantlar |
|---|---|---|---|
| `Purpose` (kayıt) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 alan (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 alan |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 alan (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 alan |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (kayıt) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 alan |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 alan |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 alan |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Kusur taksonomisi {#1-4-defect-taxonomy}

| Öğe | Verum tarafı | Çekirdek tarafı | Şekil / varyantlar |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 alan |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 alan |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | kayıt (Verum özet yansıması / tam çekirdek bağlamı) |

### 1.5 Derlem düzeyi {#1-5-corpus-level}

| Öğe | Verum tarafı | Çekirdek tarafı | Şekil / varyantlar |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | kayıt |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | kayıt |

Öznitelik ayrıştırma için `core.architecture.parse.ArchParseError`,
5 kanonik Verum hata varyantını (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`)
yansıtır ve `Display`, `Debug`, `PartialEq` ile `Eq` protokollerini
uygular; buna karşılık `verum_kernel::arch_parse::ArchParseError`,
örtük geçersiz kılma önceliği olmayan yinelenen bildirimler veya alanlar
için çekirdeğe özgü 6. bir `DuplicateDeclaration` varyantı ekler.

### 1.6 Yardımcı işlev hizalaması {#1-6-helper-function-alignment}

Sabitleme paketi, sabitlenmiş çekirdek `tag()` / `code()` / `rank()` /
yüklem yöntemlerinin `core/architecture/*.vr` dosyaları boyunca
eşleşen Verum tarafı `public fn` yardımcı işlevlerine sahip olmasını
zorunlu kılar:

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
- `core/architecture/types.vr` içinde 13 ergonomik yetenek kurucusu
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 ergonomik `ExpirationPolicy` kurucusu
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Sabitleme testi sözleşmesi {#2-the-pin-test-contract}

Taraflar arası sabitleme paketi
`crates/verum_kernel/tests/k_arch_v_alignment.rs` konumundadır
(`cargo test -p verum_kernel --test k_arch_v_alignment` ile çalıştırılır)
ve değişmezlerini dokuz yapısal bantta düzenler:

| Bant | Kapsam |
|---|---|
| Varyant ve biçim hizalaması | Paylaşılan her enum'un varyant kümesi ve etiket dizeleri (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, CVE ilkelleri, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Liste ve kapanım sabitlemeleri | Kesin liste boyutları (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) ve kapsamlı 27 hücreli `seven_configurations_closure_exhaustive` |
| Modül ve yeniden dışa aktarım varlığı | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` ve `core/architecture/mod.vr` içindeki kardeş yeniden dışa aktarımlar |
| Yardımcı, ayrıştırıcı ve denetim varlığı | Tüm 46 anti-örüntü için `check_*` işlevleri, kırmızı takım denetimleri ve aksiyomları, türlendirilmiş öznitelik ayrıştırıcıları, yardımcı öznitelik türleri ve `counterfactual`, `adjunction` ile `yoneda` için işlemselleştirme yardımcıları |
| Standart kütüphane kapsamı ve kayıt defteri | `core/math/`, `core/verify/`, `core/proof/` genelinde `@arch_module(...)` kapsamı, `core/` genelinde evrensel kapsam ve `frameworks/registry.vr` ile `frameworks/mod.vr` karşılaştırması |
| Yetenek ontolojisi ve kırmızı takım verisi | Çekirdek `canonical_capability_registry()` (7 kanonik etiket) ↔ `capability_ontology.vr` ve `PhaseInputs` yayılımı |
| Derleyici hattı ve yetenek çıkarımı | `Session.arch_shape_registry`, cog'lar arası `PhaseInputs` yuvaları, modül genelinde `@framework` atıf toplaması, gövde düzeyinde yetenek çıkarımı ontolojisi ve AST gezginleri |
| Geçişli eş gezgini | `arch_transitive.rs` DFS gezgini, `PhaseInputs` yayılımı, `Session` çözümleyicileri ve `≥ 2` derinliğinde etkinlik denetimi |
| Genel dosya hijyeni | `pin_no_internal_references_in_arch_vr`, `core/architecture/*.vr` dosyalarının hiçbir dahili belirtim yolu başvurusu içermemesini sağlar |

**Üç yapısal değişmez:**

1. **Varyant kümesi eşitliği.** §1 içindeki her sabitlenmiş enum için,
   çekirdek tarafındaki `tag()` / `code()` / `name()` yöntemlerinin
   ürettiği varyant etiketleri kümesi sabitlenmiş kanonik listeye
   eşittir ve karşılık gelen her varyant belirteci Verum tarafında mevcuttur.
2. **Liste boyutu sabitlemesi.** Her tam liste yardımcısı
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) kesin boyutuna veya
   kapsamlı tanım kümesine sabitlenmiştir. Bir kataloğu genişletmek,
   aynı değişiklik kümesinde sabitlemenin de güncellenmesini gerektirir.
3. **Yardımcı işlev varlığı.** Her işlemselleştirme yardımcısı
   `core/architecture/*.vr` içinde `public fn <helper_name>` olarak
   bulunmak zorundadır; çekirdek tarafındaki karşılığını ise Rust
   tür sistemi zorunlu kılar.

CI sabitleme paketini çalıştırdığında, her iki yöndeki bir sapma
eksik veya uyuşmayan öğeyi adlandıran bir tanı ile başarısız olur.

## 3. Neden bir yorum yerine gerçek bir test {#3-why-a-real-test-rather-than-a-comment}

Yürütülebilir bir test olmadan "taraflar arası hizalama sabitlenmiştir"
iddiasında bulunan yorumlar *yalancı bir değişmez* yaratır: Verum
tarafındaki bildirim çekirdek ayrıştırıcısından sessizce sapabilir
(örneğin `verum_kernel::arch_parse::parse_tier` yalnızca `"Check"` kabul ederken
`| TierCheck` bildirilmesi). `pin_tier_variants_aligned`, hem
`| Check` varyantının varlığını hem de `| TierCheck` varyantının
yokluğunu açıkça doğrular; böylece hizalama kuralını düz yazı yerine
derleme tarafından zorunlu kılınan bir denetime dönüştürür.

## 4. Yeni bir varyant ekleme — iş akışı {#4-adding-a-new-variant-the-workflow}

Yeni bir mimari kavram (yeni bir `Capability` varyantı, yeni bir
`Lifecycle` aşaması veya yeni bir anti-örüntü kodu) eklemek sabit
biçimli bir değişiklik kümesini izler:

1. **Önce çekirdek tarafını güncelleyin.** Rust enum varyantını
   `crates/verum_kernel/src/arch*.rs` dosyasına, `tag()` / `code()` /
   `name()` kolunu ve ilgili `impl` yöntemini veya `check_*`
   uzantılarını ekleyin.
2. **Verum tarafını güncelleyin.** Varyantı eşleşen `core/architecture/*.vr`
   dosyasına, `public fn` yardımcı koluna ve uygunsa
   `core/architecture/mod.vr` içindeki yeniden dışa aktarıma ekleyin.
3. **Sabitleme testini güncelleyin.** Beklenen liste boyutunu artırın ve
   yeni varyantı/etiketi/denetimi
   `crates/verum_kernel/tests/k_arch_v_alignment.rs` dosyasına ekleyin.
4. **Belgeleri güncelleyin.** Yeni varyantı açıklamak üzere ilgili katalog
   sayfasını (anti-örüntüler, ilkeller, MTAC, CVE) genişletin.

Kod adımlarından herhangi biri eksik olan bir değişiklik kümesi CI'da
derhal başarısız olur.

## 5. Standart kütüphane disiplini sabitlemeleri {#5-stdlib-discipline-pins}

Çekirdek ↔ Verum yüzey hizalamasına ek olarak
`k_arch_v_alignment.rs`, `core/` üzerinde standart kütüphane disiplini
değişmezlerini zorunlu kılar:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Doğrudan `core/math/` altında bulunan her `.vr` dosyası bir
`@arch_module(...)` öz-onay bildirimi taşımalıdır (en az 60 dosya alt
sınırıyla). Alt dizinler (`frameworks/`, `foundations/`) evrensel
kapsam sabitlemesi ve kayıt defteri sabitlemesi tarafından denetlenir.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

`core/math/frameworks/mod.vr` içindeki her herkese açık
`mount core.math.frameworks.X` hedefi, `core/math/frameworks/registry.vr`
içinde `registry_register(r, framework_record_new(...))` aracılığıyla
kayıtlı olmalıdır:

- Tüm 15 kanonik mount hedefi (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) `mod.vr` içinde yer alır.
- Kayıtlı tüm 29 çerçeve — 15 Standard katmanı (7 atıf paketi + 6
  temelsel gerçekleme `zfc_two_inacc`, `hott`, `cubical`, `mltt`,
  `cic`, `eff` + `diakrisis` + `actic.raw`) ve 14 VerifiedExtension
  girdisi (4 diakrisis uzantısı + 4 MSFS kataloğu + 6 sınırlı aritmetik
  girdisi) — `registry.vr` içinde yer alır.
- `populate_full_canonical` ve `expected_full_canonical_count()`
  dışa açılır ve tam olarak 29 olan sabit kayıt sayısıyla eşleşir.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` altındaki on iki dosyanın tamamı hiçbir dahili
belirtim yolu başvurusu içermemelidir; böylece standart kütüphane
yüzeyi kendi kendine yeterli kalır.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Çekirdek-statik `verum_kernel::arch::canonical_capability_registry()`,
`core/architecture/capability_ontology.vr` içinde bildirilen aynı
7 kanonik yetenek etiketini (`logger`, `metrics`, `tracing`,
`config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`)
döndürür. Yeni bir kanonik yetenek eklemek, her iki tarafın ve bu
sabitlemenin birlikte güncellenmesini gerektirir.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with`, varsayılan olarak
`DiagnosticContext.capability_ontology_registry` alanını
`canonical_capability_registry()` üzerinden doldurur; böylece AT-1
özel yetenek ontolojisi denetimlerini yalnızca yalıtılmış birim
testlerinde değil gerçek derleyici derlemelerinde de etkinleştirir.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs`, (yalın
`run_arch_phase_one` yerine) `run_arch_phase_one_with` çağırır ve
`extract_foreign_foundation_constructs` aracılığıyla çıkarılan
`foreign_foundation_constructs` ile `PhaseInputs` oluşturarak
gerçek derlemelerde `AP-026 FoundationContentMismatch` denetimini
etkinleştirir.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Doğrudan `core/verify/` ve `core/proof/` altında bulunan her `.vr`
dosyası bir `@arch_module(...)` öz-onay bildirimi taşımalıdır.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

`core/` standart kütüphanesi tüm modül taşıyan `.vr` dosyalarında **%100
`@arch_module` kapsamını** korur: `core/` altında özyinelemeli olarak
(`target/` hariç) bir `module core...;` üstbilgisiyle ayrıştırılan her
`.vr` dosyası, `verum_fast_parser::FastParser` ve
`verum_kernel::arch_parse::declared_arch_shape_of_module` tarafından
kabul edilen geçerli modül sınırı `@arch_module(...)` meta verisi
taşımalıdır. Bu, sıfır ek açıklamasız modül taşıyan dosya ile tam
bildirim kapsamını doğrular (kanıt kapsamını veya modül uyumluluğunu
değil) ve kazara dizin silmeye karşı `k_arch_v_alignment.rs` içindeki
gerileme tutarlılık alt sınırıyla (en az 1500 ek açıklamalı cog)
desteklenir. `module core...;` üstbilgisi olmayan dosyalar otomatik
olarak atlanır.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Üç işlemselleştirme sabitlemesi, `core/architecture/counterfactual.vr`,
`adjunction.vr` ve `yoneda.vr` dosyalarının tam `public fn` etiketi,
yüklem ve sağlamlık sabitlemesi yardımcı yüzeylerini sunmasını
doğrular.

## 6. Derleyici hattı ve yetenek çıkarımı sabitlemeleri {#6-compiler-pipeline-and-capability-inference-pins}

Altı sabitleme, cog'lar arası çözümlemenin ve gövde düzeyinde yetenek
çıkarımının gerçek derlemelerde çalışması için `verum_kernel` ile
`verum_compiler` arasındaki sınırı kilitler:

- **`pin_phase_inputs_cross_cog_fields_present`** — `PhaseInputs`
  yapısının `composed_foundations`, `cited_lifecycles` ve
  `callee_tiers` alanlarını dışa açtığını ve `run_arch_phase_one_with`
  işlevinin üçünü de `DiagnosticContext` içine yaydığını doğrular
  (`AP-005`, `AP-009` ve `AP-004` denetimlerini etkinleştirir).
- **`pin_compiler_session_arch_shape_registry_present`** —
  `verum_compiler::session::Session` yapısının `arch_shape_registry`,
  `register_arch_shape`, `resolve_composed_foundations`,
  `resolve_cited_lifecycles` ve `resolve_callee_tiers` öğelerini dışa
  açtığını ve `ats_v_phase.rs` dosyasının bunları
  `run_arch_phase_for_attrs_registry_aware` aracılığıyla çağırdığını
  doğrular.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`**
  — `AP-026` denetiminin tüm modül gövdesi boyunca `@framework(...)`
  atıflarını görebilmesi için `ats_v_phase.rs` dosyasının
  `collect_module_wide_foreign_foundations(module)` aracılığıyla
  `module.items` üzerinde gezindiğini doğrular.
- **`pin_capability_inference_ontology_present`** —
  `verum_kernel::arch_capability_inference::ontology_size()` değerinin
  en az 30 girdi olduğunu, kanonik standart kütüphane yollarının
  (`core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`
  gibi) `lookup_capability` aracılığıyla çözümlendiğini ve bilinmeyen
  yolların `None` döndürdüğünü doğrular.
- **`pin_phase_inputs_inferred_used_capabilities_present`** —
  `PhaseInputs.inferred_used_capabilities` alanının `AP-001` için
  `DiagnosticContext.inferred_used_capabilities` içine yayıldığını
  doğrular.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  `ats_v_phase.rs` dosyasının hem öğe bazlı gezinmeyi
  (`infer_used_capabilities_in_item`) hem de satır tabanlı geçişli
  modül çıkarımını (`infer_module_summaries`, `extract_module_facts`,
  `walk_expr_for_facts`) `lookup_capability` üzerinden bağladığını
  doğrular.

## 7. Geçişli eş gezgini sabitlemeleri {#7-transitive-peer-walker-pins}

Geçişli çok atlamalı kapanım (`AP-019` + `AP-024`), cog'lar arası
DFS gezinmesi için çekirdek ↔ derleyici sınırını kilitleyen kendi
dört sabitlemeli bandına sahiptir.

Gezgin, çekirdek tarafında `crates/verum_kernel/src/arch_transitive.rs`
içinde yer alır. İki ilke bağdaştırıcısı
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`), `for_each_transitive_peer`
ile birleşir ve ziyaretleri `depth ≥ 2` ile filtreler — doğrudan tek
atlamalı denetimler standart eş çözümleme yüzeyi tarafından zaten ele
alınır. Derleyicinin `Session` yapısı
`resolve_transitive_lifecycle_regressions` ve
`resolve_foundation_downgrades` işlevlerini dışa açarak
`DiagnosticContext` içine yayılan eşleşen `PhaseInputs` alanlarını
(`transitive_lifecycle_regressions`, `foundation_downgrades`) doldurur.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

`crates/verum_kernel/src/arch_transitive.rs` dosyasının kanonik
yüzeyi sunduğunu doğrular:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32`, döngü güvenli derinlik sınırıdır.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Hem `PhaseInputs` yapısının `transitive_lifecycle_regressions` ve
`foundation_downgrades` alanlarını dışa açtığını hem de
`run_arch_phase_one_with` işlevinin bunları `DiagnosticContext` içine
yaydığını doğrular.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

`crates/verum_compiler/src/session.rs` dosyasının
`resolve_transitive_lifecycle_regressions` ve
`resolve_foundation_downgrades` öğelerini dışa açtığını ve
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` dosyasının bunları
çağırıp ilgili `PhaseInputs` alanlarını doldurduğunu doğrular.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Üç cog'luk bir kayıt defteri oluşturan (teorem `start` → teorem `A` →
hipotez `B`), `resolve_transitive_lifecycle_regressions` işlevini
çağıran ve `intermediate = "A"` ile `terminal = "B"` değerleriyle tam
olarak bir gerileme zincirinin raporlandığını doğrulayan işlevsel bir
canlılık sabitlemesidir. Doğrudan `start → A` kenarı gerilemez;
yalnızca `A` üzerinden `B`'ye giden derinlik-2 zinciri ihlal oluşturur.

Bu banttaki ek herhangi bir çok atlamalı çözümleyici, DFS gezinmesini
ve döngü önlemeyi çoğaltmak yerine `for_each_transitive_peer` ile
birleşir.

## 8. Tanı paketi tümleştirmesi {#8-diagnostic-bundle-integration}

`verum audit --arch-discharges` kapısı (ayrıca `l4_load_bearing: false`
ile çalıştırmaya bağlı yürütme tanıları üreten `verum audit --bundle`
tarafından da çağrılır), `crates/verum_cli/src/commands/audit.rs`
içindeki statik `arch_intrinsics` listesi üzerinde yinelenir.
`pin_audit_bundle_walks_all_ats_v_intrinsics`, `audit.rs` tarafından
gezilen tüm **20** girdiyi sabitler:

- **Temel (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Yüzey (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **İşlemsel motor (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Kırmızı takım kapanımları (4):**
  `kernel_arch_capability_ontology_check` (AT-1),
  `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Buna ek olarak `crates/verum_kernel/src/intrinsic_dispatch.rs` ve
`core/architecture/anti_patterns.vr`, çekirdek dağıtım tablosunda
toplam 28 `kernel_arch_*` içsel işlevi için **8 CVE-AH içsel işlevi**
(`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`) kaydeder.

## 9. Çapraz başvuru {#9-cross-reference}

- [İşlemselleştirme yüzeyi](./operationalisation.md)
- [Çekişmeli tehdit modellemesi — kapatılan saldırı vektörleri](./red-team.md)
- [Anti-örüntü kataloğu genel bakışı](./anti-patterns/overview.md)

## 10. Tam çift yönlü envanter farkı {#10-full-bidirectional-inventory-diff}

Mimari tür ekosistemi `core/architecture/*.vr` ve
`crates/verum_kernel/src/arch*.rs` arasında üç bölgeye ayrılır.

### 10.1 Paylaşılan yansıtılmış bölge (84 tür) {#10-1-shared-zone-47-types-alignment-pinned}

Hem Rust (`crates/verum_kernel/src/arch*.rs` içinde `pub enum` /
`pub struct`) hem de Verum (`core/architecture/*.vr` içinde
`public type`) bildirimleri on eşleştirilmiş modül boyunca **84 tür**
için mevcuttur:

| Eşleştirilmiş modül (`core/architecture/` ↔ `verum_kernel::`) | Sayı | Türler |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | §1.1–§1.4'te listelenen yetenek/sınır, yaşam döngüsü/temel/katman/tabaka, CVE, sabit nokta, kusur, `CapabilityFieldPresence` ve `ModuleShape`/`Shape` ilkelleri |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (`Display`, `Debug`, `PartialEq`, `Eq` uygulayan 5 Verum varyantı; çekirdek 6. `DuplicateDeclaration` varyantını ekler) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Bu on modül boyunca temel enum'lar, liste boyutları ve yardımcı
yüzeyler `crates/verum_kernel/tests/k_arch_v_alignment.rs` tarafından
sabitlenir ve `core/architecture/mod.vr` üzerinden yeniden dışa
aktarılır.

### 10.2 Yalnızca çekirdek bölgesi (24 tür) — ayrıştırıcı, aşama ve çözücü iç yapıları {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Bu Rust türleri yalnızca çekirdek tarafında bulunur çünkü kullanıcı
`.vr` kodunun asla doğrudan oluşturmadığı **dahili öznitelik
temsilleri, aşama tesisatı, sonda tanımlayıcıları, satır çıkarımı
durumu veya DFS gezgin durumudur**:

| Dosya | Yalnızca çekirdek türleri | Rol |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Varyant başına yaşam döngüsü meta veri tablosu ve ayrıştırılmış `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` ile `@arch_corpus(...)` öznitelik yükleri |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Katalog bant sınıflandırması/meta verisi ve `AP-006`, `AP-009`, `AP-024` ile `AP-025` için dahili kusur girdileri |
| `arch_capability_inference.rs` | `OntologyEntry` | Gövde düzeyinde çıkarım için statik çağrı yolu → `Capability` ontoloji tablosu girdisi |
| `arch_phase.rs` | `PhaseInputs` | `run_arch_phase_one_with` tarafından `DiagnosticContext` içine iletilen derleyici kaynaklı girdiler |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Anti-örüntü öz-testi için sentetik canlılık sondası donanım türleri |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Satır çok biçimli yordamlar arası yetenek çıkarımı çözücü durumu |
| `arch_transitive.rs` | `PeerVisit` | `for_each_transitive_peer` tarafından üretilen adım başına ziyaret kaydı |

Geçici ayrıştırıcı, aşama ve çözücü iç yapılarını çekirdek tarafında
tutmak, kullanıcıya dönük `.vr` modüllerini kararsız derleyici içi
düzenlere bağlamaktan kaçınır.

### 10.3 Yalnızca Verum bölgesi (1 tür) — yetenek ontolojisi kayıt defteri kaydı {#10-3-verum-only-zone-37-types-analysis-libraries}

| Modül | Yalnızca Verum türü | Amaç |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | AT-1 kapanımı için `ATS_V_CANONICAL_CAPABILITIES` yapısını destekleyen yetenek başına kayıt defteri kaydı (`name`, açıklama, ayrıcalık bayrağı, kullanımdan kaldırma meta verisi) |

Çekirdek tarafında `verum_kernel::arch::canonical_capability_registry()`
kanonik etiket adlarını doğrudan `Vec<String>` olarak dışa açar ve
`pin_capability_ontology_aligned` her iki taraf arasında tam etiket
kümesi eşitliğini doğrular.

### 10.4 Envanteri okuma {#10-4-reading-the-inventory}

Belirli bir kavramın (örneğin `ResourceTag` veya `CounterfactualReport`)
hizalama sağlığını denetlemek için:

1. Verum tarafındaki modülünü ve çekirdek tarafındaki karşılığını
   doğrulamak üzere türü §1 veya §10.1 içinde bulun.
2. `crates/verum_kernel/tests/k_arch_v_alignment.rs` dosyasını açın
   ve eşleşen sabitlemeye bakın:
   - Varyant düzeyi sabitlemeleri (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators` vb.).
   - Modül/yardımcı sabitlemeleri (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Yeniden dışa aktarım ve standart kütüphane kapsamı sabitlemeleri
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
