---
sidebar_position: 4
title: architecture
description: "ATS-V Mimari Tür Sistemi kütüphanesi — kanonik türler, 46 örüntülü anti-kalıp kataloğu, MTAC, karşıolgusal analiz, eklenik (adjunction), Yoneda, bileşim, külliyat ve aşama orkestrasyonu."
status: regression-only
locale: "tr"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/tr/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V Mimari Tür Sistemi {#core-architecture-ats-v-architectural-type-system}

`core.architecture`, **Mimari Tür Sistemi'nin (ATS-V)** Verum'a özgü
tarafıdır. Çekirdek tarafındaki ilkeleri `crates/verum_kernel/src/arch*.rs`
içinde, herhangi bir kayma durumunda CI'ı başarısız kılan
`crates/verum_kernel/tests/k_arch_v_alignment.rs` dosyasındaki taraflar arası
sabitleme testi aracılığıyla yansıtır.

## İcat yerine yeniden kullanım disiplini {#reuse-over-invention-discipline}

ATS-V uzantısı bilinçli olarak ayrı bir tür sistemi DEĞİLDİR. Mevcut dil
yüzeyini yeniden kullanır:

1. **Tek bir tipli öznitelik** — `@arch_module(...)` — `grammar/verum.ebnf`
   içindeki genel `identifier(args)` biçimi kullanılarak derleyici içi
   dağıtım tarafından tanınır.
2. **Bu kütüphane** — çekirdek tarafındaki ilkeleri yansıtan Verum'a özgü
   `type X is variant_list` ve kayıt bildirimleri.
3. **Modül başına çekirdek boşaltma (discharge) köprüleri**,
   `@kernel_discharge(<intrinsic>)` aksiyomları olarak bildirilir —
   `core.verify.separation_soundness` ve `core.verify.codegen_soundness` ile
   aynı örüntüyü izleyerek her mimari alt sistem için bir adet.

Sıfır yeni anahtar sözcük; sıfır yeni dilbilgisi üretimi; her şey mevcut
öznitelik, aksiyom ve taraflar arası sabitleme mekanizmasını yeniden kullanır.

## Modül bildirimleri ve kapsama {#module-declarations-and-coverage}

`core/` altındaki her modül ayrıştırılmış bir `@arch_module(...)` bildirimi
taşımalıdır. `crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki
`pin_universal_arch_module_coverage_in_core` geçidi modül özniteliklerini
denetler ve argümanlarını mimari öznitelik ayrıştırıcısı aracılığıyla
doğrular. Öznitelik adını içeren bir yorum bildirim değildir. Geçit eksik
veya hatalı biçimlendirilmiş bildirimleri raporlar; bir modülün mimari
çözümlemesinin işlevsel doğruluğunu veya eksiksizliğini kanıtlamaz.

`Lifecycle.Definition`, kanıtlanmış bir teoremi değil bir tanımı belirtir.
Yalnızca kapsamayı sağlamak için teorem etiketleri, korunan değişmezler
veya kanıt tanıkları eklemeyin. Yalnızca modülün gerçekten sağladığı
kısıtları ve kanıtları ekleyin. Özellikle, atlanmış bir `requires` veya
`exposes` alanı yazılmış bir kısıt dayatmaz; oysa açıkça boş bir liste o
yüzeyi boş olmaya zorlar. Çıkarımsanan veya varsayılan bir değer, yazılmış
niyetin kanıtı değildir.

Tipli sözvarlığı `core.architecture.types` ile paylaşılır. Bir bildirim yine
de derleyicinin çözümlenmiş işlemleri, mevcut çözümleme girdileri ve
bağımsız olarak denetlenen her türlü kanıtla birlikte yorumlanmalıdır.
Bildirimlerin, çıkarımsanan bağımlılıkların ve kanıt yükümlülüklerinin ayrı
rolleri için [çıkarımsanan ve sabitlenen mimari](../architecture-types/ats-v2-direction.md)
sayfasına bakın.

## Modül listesi {#module-roster}

| Dosya | Ne sağlar |
|---|---|
| `types.vr` | Kanonik ilkeller — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, ayrıca CVE-mimari belirtim türleri (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | 46 örüntülü katalog — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, saf yardımcılar ve 20 çekirdek boşaltma köprüsü |
| `mtac.vr` | Kipsel-Zamansal Mimari Kalkülüs — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` ve kanonik 5 gözlemcili liste |
| `adjunction.vr` | Yeniden düzenleme (refactoring) için eklenik çözümleyicisi — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Yıkıcı olmayan karşıolgusal akıl yürütme — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Yoneda denkliği denetleyicisi — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | ATS-V derleme aşaması orkestratör yüzeyi — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Cog'lar arası değişmezler — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` ve 4 temel denetim |
| `composition.vr` | `A ⊗ B` tipli bileşim — `CompositionResult` ve birleşme özelliği sabitlemesi |
| `parse.vr` | `@arch_module(...)` ayrıştırıcı hata türü — `ArchParseError` (5 varyant) ve 13 alanlı kanonik liste sabitlemesi (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Kayıtlı özel yetkinlik adları (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Modül kökü ve yeniden dışa aktarmalar |

## Kanonik ilkeller (`types.vr`) {#canonical-primitives-types-vr}

Aşağıdaki her varyant `core/architecture/types.vr` içinde bildirilmiştir. Bir
yetkinlik (capability), bir cog'un etiketli bir kaynak üzerinde
gerçekleştirebileceği işlemleri belirtir.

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
    | CustomCapability(Text);   // capability_ontology.vr içinde kayıtlıdır

public type Foundation is
    | ZfcTwoInacc               // @arch_module içinde varsayılan
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // temel katman — çoğu modül burada yer alır
    | LCls
    | LClsTop
    | LAbs;

// Dokuz yaşam döngüsü aşaması; çoğu bir gerekçe Text'i veya koşul listesi taşır.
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

Bir modül başlığı, bir kanıt öne sürmeden tanımları açıklayabilir. Örneğin,
Windows hata kodu modülü şunu bildirir:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Anti-kalıp kataloğu (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

Beş bantta düzenlenmiş 46 kanonik anti-kalıp; her biri
`anti_pattern_code_str` tarafından döndürülen kararlı bir `ATS-V-AP-NNN` kod
dizesi taşır:

- **AP-001..010** — yetkinlik ve bileşim çekirdeği (ör. `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — sınır, yaşam döngüsü ve yetkinlik ontolojisi uzantıları (ör. `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — MTAC kipsel-zamansal kolları (ör. `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — CVE eklemleme hijyeni bandı (ör. `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — kanıt dürüstlüğü ve ödül istismarını önleme bandı (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Her `AntiPatternViolation` `code`, `severity`, `summary`, `human_message` ve
`auto_fix_suggestion: Maybe<Text>` taşırken `DiagnosticContext`, `cog_name`
ve `parent_module` alanlarını sağlar.

```verum
public type Severity is
    | Error     // kesin hata — katı denetimleri başarısız kılar
    | Warning   // engelleyici değil — esnek kip varsayılanı
    | Hint;     // danışma niteliğinde iyileştirme
```

## Kipsel-Zamansal Mimari Kalkülüs (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC, `TimePoint`, `Decision`, `Observer`, `ArchProposition`,
`ModalAssertion`, `ArchEvolution`, `CounterfactualPair` ve
`AdjunctionWitness` kullanarak mimari şekillerin zamansal ve karar dallanmalı
evrimini biçimselleştirir:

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

## Karşıolgusal akıl yürütme (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Mimari metrikler üzerinde yıkıcı olmayan "ne olurdu" çözümlemesi:
"Alternatif bir karar seçseydik bu yeniden düzenleme X değişmezini korur
muydu?". Her iki karar da tipli şekiller olarak kalır; motor kaynak
kayıt defterlerini değiştirmeden karşılaştırmalı metrikleri hesaplar.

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

`overall_stable`, ancak ve ancak `invariant_evaluations` boş olmadığında ve
her değerlendirmenin durumu `InvariantStatus.HoldsBoth` olduğunda geçerlidir.

## Eklenik çözümleyicisi (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Mimari yeniden düzenlemeleri `F: Old → New ⊣ G: New → Old` eklenik funktor
çiftleri olarak modeller; dört kanonik ekleniği (`InlineExtract`,
`SpecialiseGeneralise`, `DecomposeCompose`, `StrengthenWeaken`) ve
`CustomAdjunction(Text)`'i tanır. Çözümleme `Accepted`,
`BrokenAdjointPair`, `PreservationFailure` veya `GainClaimFailure` kararlı
bir `AdjunctionAnalysis` üretir ve dizileri `RefactoringChain` /
`ChainAnalysis` üzerinden birleştirir.

## Yoneda denkliği denetleyicisi (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict`, kanonik beş gözlemcili listedeki (`EndUser`, `PeerCog`,
`Stakeholder`, `Auditor`, `Adversary`) gözlemci mutabakatını özetleyen bir
kayıttır:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

İki mimari şekil, ancak ve ancak `agreements` boş değilse ve her kanonik
gözlemci `AgreementStatus.Agree` yansıtıyorsa Yoneda-denktir. Her gözlemcinin
temel ve alternatif `ShapeObservation` değerlerini görmek ve uyuşmayan
gözlemcileri belirlemek için doğrudan `agreements` alanını inceleyin;
`disagreement_count`, `Disagree` girdilerinin sayısını özetler.

## Bileşim (`composition.vr`) {#composition-composition-vr}

Tipli `A ⊗ B` bileşimi `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) üretir ve
ikili olarak uyumlu her üçlü için `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` birleşme
özelliği sabitlemesine tabidir.

## Külliyat değişmezleri (`corpus.vr`) {#corpus-invariants-corpus-vr}

Cog'lar arası değişmezler tek bir modül yerine tüm bağımlılık çizgesi
boyunca geçerlidir. Dört kanonik `CorpusInvariant` denetimi şunlardır:

- `NoCircularDependencies` — bileşim çizgesi tüm cog'lar genelinde çevrimsizdir.
- `FoundationConsistency` — tüm cog'lar aynı temeli paylaşır veya farklı temelli çiftler açık bir `@framework(bridge_corpus, ...)` bildirir.
- `NoLAbsClaim` — hiçbir cog `MsfsStratum.LAbs` bildirmez.
- `CapabilityClosure` — gereken her yetkinlik bir üretici cog tarafından dışa aktarılır veya `capability_ontology` içinde `transfers_privilege: true` ile kayıtlıdır.

Her `CorpusViolation` `kind`, `summary`, `human_message` ve `affected_cogs`
alanlarını taşır.

## Aşama orkestratörü (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase`, tür çıkarımı ile VBC kod üretimi arasında çalışan
`verum_kernel::arch_phase` modülünü yansıtır (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`
içinde bağlanmıştır). Verum tarafı yüzeyi `ModuleArchResult`,
`ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` türlerini,
saf yük taşıyıcı ve toplama yardımcılarını
(`module_arch_result_is_load_bearing`, `arch_phase_report_is_load_bearing`,
`arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`) ve
`verum_kernel::arch_phase::run_arch_phase` tarafından desteklenen
`@kernel_discharge("kernel_arch_phase_orchestrator")` köprüsünü sunar.

## Durum {#status}

| Dosya | Durum |
|---|---|
| `mod.vr` | **undocumented** — modül kökü ve yeniden dışa aktarmalar |
| `types.vr` | **unverified** — kanonik ilkeller — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — 46 örüntülü katalog ve köprüler — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — MTAC ilkelleri ve yardımcılar — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — karşıolgusal metrikler ve rapor — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — çözümleyici ve yeniden düzenleme zinciri — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — denetleyici ve gözlemci listesi — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — `⊗` bileşimi ve birleşme özelliği sabitlemesi — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 temel değişmez — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — orkestratör yüzeyi — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — ayrıştırıcı hatası ve 13 alanlı liste sabitlemesi — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — özel yetkinlik kayıt defteri — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Taraflar arası hizalama {#cross-side-alignment}

Çekirdek tarafı ilkeleri `crates/verum_kernel/src/arch*.rs` içinde yer alır.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` taraflar arası sabitlemedir:
herhangi bir kayma (bir tarafta yeni bir varyant, diğerinde yeniden
adlandırılmış bir alan veya önem derecesi bandı uyuşmazlığı) birleştirmeden
önce CI'ı başarısız kılar.

Bu, `crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr`
ile aynı hizalama disiplinini izler — çekirdek tarafında tek bir kanonik
doğruluk kaynağı, kütüphane tarafında Verum'a özgü bir izdüşüm ve kaymada
hata veren bir sabitleme testi.
