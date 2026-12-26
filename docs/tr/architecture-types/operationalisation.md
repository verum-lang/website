---
sidebar_position: 90
title: "İşlemselleştirme — saf veri yardımcıları ve sağlamlık sabitleyicileri"
description: "ATS-V metodolojik kavramlarının Verum tarafında `public fn` olarak nasıl sunulduğu: yaşam döngüsü dereceleri, katman kabul edilebilirliği, temel kapsama, modal sınıflandırmalar, gözlemci listeleri. Ayrıca CI öncesinde sapmayı yakalayan sağlamlık sabitleyicisi disiplini."
slug: "/tr/docs/architecture-types/operationalisation"
locale: "tr"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# İşlemselleştirme — saf veri yardımcıları ve sağlamlık sabitleyicileri {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V üç katmanda yaşar:

1. **Bildirimsel yüzey** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … `cog`'ların kendilerini açıklamak için kullandığı sözdizimi.
2. **İşlemselleştirme** — yüzey türlerinden metodolojik olarak
   anlamlı özellikleri hesaplayan `.vr` dosyalarındaki `public fn`
   yardımcıları: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Çekirdek boşaltımı (kernel-discharge)** — bildirimsel yüzeyin
   yerel olarak karara bağlayamadığı değişmezler için `@kernel_discharge(...)`
   aksiyomları (yetkinlik akışı çıkarımı, gövde düzeyinde analiz, otomatik
   biçimsel doğrulama).

Bu sayfa, 2. katman yüzeyini ve **sağlamlık sabitleyicilerini**
(yardımcıların kendi aralarındaki sapmayı yakalayan Verum tarafı
işlevlerini) sıralar.

## 1. Neden üçüncü bir katman var {#1-why-a-third-layer}

Yalnızca yüzey türlerinden karara bağlanabilen bir özellik — örneğin
dokuz kollu bir eşleme ifadesi olan `lifecycle_rank` — bir çekirdek
aksiyomunun arkasına ait değildir. Saf veri hesaplamalarını FFI arkasına
gizlemek üç şeyi bozar:

1. **Keşfedilebilirlik.** LSP, düzenleyicinin değerlendiremediği
   alanları tamamlayamaz. `@arch_module(lifecycle: …)` ifadesi,
   düzenleyicinin dereceyi satır içinde hesaplamasına olanak tanımalıdır.
2. **Verum tarafı kanıtları.** Yaşam döngüsü sıralaması / temel kapsama /
   vb. üzerindeki teoremler, Rust işlevlerine değil Verum yüklemlerine
   ihtiyaç duyar.
3. **Taraflar arası sapma.** Verum tarafında bir karşılık olmadığında
   karşılaştırma yapılacak bir şey kalmaz — Rust işlevi sessizce tek
   doğruluk kaynağına dönüşür.

İşlemselleştirme katmanı bunu düzeltir: yardımcılar türlerinin yanında
`.vr` dosyalarında yaşar; `cog`'lar bunlar üzerinde özellikleri kanıtlar;
taraflar arası sabitleyici testi her iki tarafı da karşılaştırır.

## 2. `core.architecture` tarafından sunulan yardımcılar {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Ergonomik `AfterDuration(d.as_millis())` kurucusu. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Ergonomik `AtUnixTime(unix_seconds)` kurucusu. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Ergonomik `Capability.TimeBound(...)` oluşturucusu. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Ergonomik `Capability.Spawn(...)` oluşturucuları. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Ergonomik `Capability.Persist(...)` oluşturucuları. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Ergonomik `Capability.Network(...)` oluşturucuları (6 işlev). |
| `tier_tag(t)`                          | `Tier → Text`                        | Denetim JSON'ı için kararlı tek belirteçli etiket. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Çağıran-çağrılan uyumluluğu — özdeşlik, `MultiTier` küme üyeliği veya açık köprü (`Check`, yürütülebilir katmanlarla uyumsuzdur). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Kararlı denetim etiketi. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Yalnızca `s ≠ LAbs` olduğunda doğru (AFN-T α sınır kapanışı). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Kararlı denetim etiketi. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Yansımalı + kanonik kapsama ilişkileri: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Kararlı denetim etiketi. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Tek karakterli CVE glifi (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O` ve ayrıca eski `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | `AP-009 LifecycleRegression` için derece kısmi sıralı kümesi (poset). |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Yalnızca yaşam döngüsü `[I]` Interpretation olduğunda doğru (olgun külliyatta yasaktır). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | §2.3.0 üç anlam için kararlı etiket (E için `structural_readiness` kanoniktir). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Yalnızca anlam CVE-E'nin kanonik içeriği olduğunda doğru (yalnızca `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | §1.5 alt tabaka varyantları için kararlı etiket. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | ATS-V ek açıklamaları için varsayılan: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | §4.5 sabitleme varyantları için kararlı etiket. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Verum-yerel yapıtlar için varsayılan: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Bildirilen `Purpose` içindeki K eşiği için kararlı etiket. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | V eşiği için kararlı etiket. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | E eşiği için kararlı etiket (`StructuralReadiness` anlamında). |
| `purpose_default()`                    | `() → Purpose`                       | Varsayılan belirtilmemiş amaç; `[T]` katı kipli `cog`'lar bunu geçersiz KILMALIDIR (SHOULD). |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | §20.4 mimari kusur türü için kararlı etiket. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | §20.4 çözüm yolu için kararlı etiket. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Evrensel özellik sabit nokta sınıfları için akıllı kurucular. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | §16 sabit nokta sınıfı için kararlı etiket (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Yalnızca `Banach`, `Tarski` veya `Adamek` olduğunda doğru. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Varsayılan kurucu (yalnızca test için); üretim `cog`'ları somut `operator`/`fixed_point` yolları SAĞLAMALIDIR (SHOULD). |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Boş bildirimler kaydı; varsayılanlar denetim zamanında doldurulur. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — mevcut CVE ekseni sayısı. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Yalnızca üç eksenin tümü mevcut olduğunda doğru. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Kararlı etiket (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | `CveAxisMode³`'ten üretken CVE gliflerine 27 kollu tam geçiş haritası. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Kararlı denetim etiketi. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Diakrisis ν-merdiveninde kesin sıra (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Kararlı denetim etiketi. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Çözümlenmemiş `Custom` yetkinlikler için tutucu şema. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `@arch_module` içermeyen `cog`'lar için boş `ModuleShape`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Kararlı denetim etiketi. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Kronolojik kısmi sıra; karşılaştırılamaz çiftler için `false`. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Yalnızca `d.chosen` değeri `Maybe.Some(_)` olduğunda doğru. |
| `observer_tag(o)`                  | `Observer → Text`                | Kararlı denetim etiketi. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | Kanonik 5'li liste (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Kararlı denetim etiketi. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Yalnızca `Eventually` / `Always` / `Until` olduğunda doğru. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Yalnızca `Necessity` / `Possibility` olduğunda doğru. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Kararlı denetim etiketi. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | `(forward_name, backward_name)` çiftlerinin ayna eşitliği. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Kararlı RFC kodu `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Kanonik kısa ad. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Çalışma zamanı taramaları için tüm 46 kod (`AP-001`..`AP-046`). |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Yalnızca `c` kanıt dürüstlüğü bandına (`AP-041`..`AP-046`) ait olduğunda doğru. |
| `severity_tag(s)`                 | `Severity → Text`                | Kararlı denetim etiketi. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Çağıran tarafından sağlanan bağlam için varsayılan başlatma. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Yalnızca birleşim başarılı olduğunda doğru. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Kararlı denetim etiketi (`composed` veya `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | `Rejected` sonucundaki ihlal sayısı. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Kararlı denetim etiketi. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Kanonik kısa ad. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Dört temel değişmez. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Boş başlangıç biriktiricisi. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Yalnızca `r.violations` boş olduğunda doğru. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Yalnızca ayrıştırma hatası VE ihlal olmadığında doğru. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Boş başlangıç biriktiricisi. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Yalnızca her modül yük taşıyıcı olduğunda doğru. |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Tüm modüllerdeki ihlallerin toplamı. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Tüm modüllerdeki ayrıştırma hatalarının toplamı. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Açık `@arch_module(...)` içeren modüllerin sayısı. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Yalnızca her birleşim adımı başarılı olduğunda doğru. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Kararlı denetim etiketi. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | `@arch_module(...)` yapısının 13 sabitlenmiş temel alan adı. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Sabitleyici: temel liste boyutu tam olarak 13'tür. |

`core.architecture.parse.ArchParseError`, 5 kanonik Verum hata varyantını
(`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`,
`NotAnArchModuleAttribute`) sunar ve `Display`, `Debug`, `PartialEq` ile
`Eq` protokollerini gerçekler (oysa `verum_kernel::arch_parse::ArchParseError`
yinelenen bildirimler veya alanlar için çekirdeğe özgü 6. bir
`DuplicateDeclaration` varyantı ekler).

13 sabitlenmiş temel alan adına (`exposes`, `requires`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`) ek olarak, `verum_kernel::arch_parse::parse_arch_module`
kayıt alanları olan `declarations` (`ShapeDeclarations`) ve `cve_closure`
(`CveClosure`, üç düz `cve_closure_*` alanına eşdeğer) alanlarını da kabul eder.

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Kararlı denetim etiketi (12 kol). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | İç yükü sızdırmadan serileştirme için kararlı kol etiketi. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Kararlı denetim etiketi (4 kol). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Yalnızca kol `HoldsBoth` olduğunda doğru — tek kararlı kol. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Toplam kararlılık — boş liste `false` döndürür (kanıt yokluğundan kararlılık türetilmesinin reddi). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | `diverges == true` olan girdileri sayar. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Kararlı denetim etiketi (5 kol). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Kararlı denetim etiketi. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Kararlı denetim etiketi (4 kol). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Yalnızca `Accepted` kolunda doğru. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Yalnızca korunan her kapsam girdisinde `held_before ∧ held_after ∧ preserved_actual` sağlandığında doğru. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Yalnızca kazanılan her kapsam girdisinde `¬held_before ∧ held_after ∧ gained_actual` sağlandığında doğru. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Yalnızca her adım kabul edildiğinde VE zincir boş olmadığında doğru. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Yardımcı | Tür | Amaç |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Shape projeksiyonu için kararlı gözlemci türü etiketi. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Kararlı denetim etiketi. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Yalnızca her girdi `Agree` olduğunda doğru. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | `YonedaVerdict.disagreement_count` yansıması. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent`, yalnızca boş olmadığında VE tüm uzlaşmalar hemfikir olduğunda sağlamdır. AT-3 kapanışı ek olarak tam kanonik 5'li listeyi gerektirir. |

## 3. Sağlamlık sabitleyicileri {#3-soundness-pins}

**Sağlamlık sabitleyicisi**, yardımcıların kendi başına türetilebilen,
önemsiz olmayan bir özelliğini ileri süren Verum tarafı bir işlevdir.
Sabitleyiciler yürütülebilir belirtim görevi görür — yardımcı
gerçekleştirimleri sözleşmelerinden saptığında yüksek sesle başarısız
olurlar ve daha güçlü Verum düzeyi kanıtlar için doğal temeli oluştururlar.

### 3.1 `core.architecture.types` içindeki sabitleyiciler {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// CVE-mimari belirtim ilkelleri (AP-033..AP-040 kapanışı)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — yalnızca StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — üç eşiğin tümü ayarlı
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom ayrı
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — kanonik akıllı kurucular
public fn seven_configurations_closure_exhaustive() -> Bool; // 27 hücreli CveAxisMode³ kapanışı
```

Her biri doğru bir gerçekleştirimde `true` olarak değerlendirilir;
taraflar arası sabitleyici testi bunları çalıştırır.

### 3.2 `core.architecture.mtac` içindeki sabitleyiciler {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 `core.architecture.anti_patterns` / `corpus` / `parse` içindeki sabitleyiciler {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 temel + 8 CVE-AH + 6 kanıt dürüstlüğü)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 `core.architecture.counterfactual` / `adjunction` / `yoneda` içindeki sabitleyiciler {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth tek kararlı durum
public fn empty_invariants_unstable_pin() -> Bool;        // boş liste => kararsız

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted tek başarı durumu
public fn empty_chain_rejected_pin() -> Bool;             // boş zincir reddedilir

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // boş => eşdeğer değil
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree ayrı
```

## 4. Çift taraflı hizalama garantisi {#4-cross-side-alignment-guarantee}

Verum tarafı yardımcılar, `verum_kernel::arch::*` içindeki Rust tarafı
hesaplamaları yansıtır. Sapma, mimari tür denetleyicisini bozar; bu nedenle
[`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
her iki tarafı da — varyant sayılarını, etiket dizelerini, yardımcı
varlığını — sabitler ve herhangi bir ayrışmada CI'yı başarısız kılar.

## 5. Yardımcılar neden saf veridir {#5-why-the-helpers-are-pure-data}

Bir özelliğin değerlendirilmesi yalnızca girdinin değerlerini gerektiriyorsa
— çekirdek durumu, FFI, doğrulama çözücüsü veya girdinin kendisinin
ötesinde bir AST taraması gerektirmiyorsa — bu özellik *saf veri üzerinde
karara bağlanabilir* niteliktedir. Yukarıdaki yardımcıların tümü bunu sağlar:

- `lifecycle_rank` varyant üzerinde eşler — 9 kol, sabit zaman.
- `stratum_is_admissible` varyant üzerinde eşler — 4 kol.
- `foundation_directly_subsumed_by` çift üzerinde eşler —
  sonlu durum analizi.
- `tier_compatible_with`, sınırlı bir iç `tier_list_contains` taramasıyla
  esas olarak aynı biçime sahiptir.
- `cve_closure_degree`, üç alanlı bir kayıttaki `Maybe.Some` ayırıcılarını sayar.
- `time_point_precedes` çift üzerinde eşler — dallanan gelecekler
  açıkça karşılaştırılamazdır.

Saf veri *olmayanlar*:

- **Yetkinlik akışı çıkarımı.** Bir işlev gövdesinin fiilen kullandığı
  yetkinlik kümesini belirlemek, tipli AST üzerinde gezinmeyi gerektirir.
  Bu işlem çekirdekte ve ATS-V derleyici aşamasında kalır
  (`AP-001 CapabilityEscalation`).
- **Sınır değişmezi doğrulaması.** `cog`'un fiili mesaj iletim kodunun
  bildirilen değişmezleri koruyup korumadığı, `Shape` düzeyinde değil
  gövde düzeyinde bir özelliktir.
- **Birleşim çizgesi döngü algılama.** Tek bir `Shape` yerine tam
  modül çizgesi görünümünü gerektirir.

Bunlar `@kernel_discharge(...)` aksiyomları olarak kalır. Disiplin şudur:
bir özellik yalnızca yüzey türlerinden karara bağlanabiliyorsa `public fn`
olur; aksi halde çekirdek boşaltımı aksiyomu olarak kalır.

## 6. Yardımcı tipli öznitelikler {#6-auxiliary-typed-attributes}

`@arch_module(...)` ötesinde, `verum_kernel::arch_parse` ana taşıyıcıyı
odaklanmış, ortogonal ek açıklamalarla tamamlayan dört yardımcı tipli
öznitelik için ayrıştırıcılar sunar. Dördü de standart Verum öznitelik
dilbilgisini (`named_arg_list` ile `@name` veya `@name(...)`) kullanır —
yeni bir dilbilgisi üretimi eklenmemiştir.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Ek açıklanan işlev için `AP-004 TierMixing` yasağını kaldırır. Bir köprü,
katmanlar arası geçiş maliyetini ortadan kaldırmaz; denetim günlüğünün
her katmanlar arası geçişi inceleme için kaydedebilmesi amacıyla bunu
kasıtlı olarak bildirir.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Çekirdek tarafı türü `verum_kernel::arch::BridgeTier`; ayrıştırıcısı ise
`verum_kernel::arch_parse::parse_bridge_tier` işlevidir. Etkisiz bir köprü
(`from == to`) ayrıştırılabilir ancak mimari denetleyici tarafından işaretlenir.

### 6.2 `@deterministic` {#6-2-deterministic}

Bir işlevin çalıştırmalar, konaklar ve saat alanları boyunca özdeş
girdilerde özdeş çıktı üretmesi gerektiğini bildiren bir işaretçi
özniteliğidir (argümansız). `AP-015 DeterministicViolation` tarafından
tüketilir: işaretli işlev içinde belirlenimci olmayan ilkellerin (`Random`,
sistem saati, dosya sistemi meta verileri, ağ) çağrılması ihlal oluşturur.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

`verum_kernel::arch_parse::parse_deterministic` tarafından ayrıştırılır
(argümanlar `ArchParseError.InvalidValue` ile reddedilir).
Belirlenimcilik, yeniden oynatma doğrulamasının ve belirlenimci
simülasyon testinin temelidir.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

`verum_kernel::arch_parse::parse_mtac_decision` aracılığıyla bir işleve
veya `cog`'a tipli bir Modal-Zamansal Mimari Hesap (MTAC) iddiası ekler.
Her `MtacDecisionAttr`, zaman indisli, gözlemci tanıklı, modal tipli bir
mimari taahhüttür.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Dört alanın tümü zorunludur; herhangi birinin eksikliği
`ArchParseError.MissingRequired` hatasına yol açar. Öznitelik
ayrıştırıcısı parametresiz varyant yazılımlarını (`TimePoint.Now`, beş
kanonik `Observer` varyantının tümünü, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` ve altı MAL modalitesinin tümünü: `Necessity`,
`Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` /
`CounterfactualImpl`) kabul eder.

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

`cog`'lar arası değişmezler için kapsam özniteliğidir;
`verum_kernel::arch_parse::parse_arch_corpus` tarafından ayrıştırılır.
`@arch_module(...)` tek bir `cog`'un `Shape` yapısını tanımlarken,
`@arch_corpus(...)` tüm külliyat üzerinde geçerli olan özellikleri tanımlar.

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

Her iki alan da isteğe bağlıdır; eksik alanlar varsayılan olarak kanonik
4'lü listeye ve bildirilen köprü olmamasına düşer. `foundation_bridges`
bildirimleri, adlandırılan çiftler için temeller arası birleşime yetki
verir (`AP-005 FoundationDrift` hatasını önler).

## 7. Temel etiketi — kullanım kuralı {#7-foundation-tag-usage-convention}

`Foundation` numaralandırması yedi üyeye sahiptir ve standart kütüphane
külliyatı genelinde etkin varsayılan olarak `ZfcTwoInacc` kullanılır.
Diğer varyantların meta-teori tarafından tanımlanan kesin rolleri vardır:

| Etiket | Ne zaman kullanılır |
|---|---|
| `Foundation.ZfcTwoInacc` | **VARSAYILAN.** `cog`'un `.vr` kaynağı Verum'un standart meta-teorisinde (ZFC + 2 güçlü erişilemez kardinal) gerçekleştirilmiştir. HoTT/küpsel ilkelleri sunan ancak kendileri ZFC içinde gerçekleştirilen `core/math/hott.vr` ve `core/math/cubical.vr` dahil olmak üzere standart kütüphane `cog`'ları bu etiketi kullanır. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **AYRILMIŞ.** `.vr` kaynak anlambiliminin sağlam olabilmesi için adlandırılan temeli gerektiren `cog`'lar içindir — yani (a) o temele özgü yapıları (ör. aksiyom olarak değil, tanımsal eşitlik olarak tekdeğerlilik/univalence) kullanan ve (b) doğruluk değerleri o temelin kendi aksiyomlarına bağlı iyileştirme yüklemlerine sahip `cog`'lar. Kapsama çizgesi (`foundation_directly_subsumed_by`) ve çok temelli genişletilebilirlik için tutulur. |
| `Foundation.CustomFoundation(name, framework_corpus)` | `@framework(corpus, ...)` kayıt mekanizması aracılığıyla kabul edilen kullanıcı tanımlı temeller için. |

**Mimari sabitleyici (`AP-023 FoundationForgery`)**: `.vr` kaynağı
aslında ZFC içinde gerçekleştirilmişken bir `cog`'u `Foundation.Hott`
(veya `ZfcTwoInacc` dışındaki herhangi bir varyant) ile etiketlemek kendi
başına bir kusurdur. Bildirilen temel, alıntılanan aksiyomlarla
eşleşmediğinde mimari denetleyici `AP-023` hatasını yükseltir.

Bu nedenle `Foundation.ZfcTwoInacc` etiketi `core/math/hott.vr` (ve
benzerleri) için doğru şekilde uygulanır, çünkü gerçekleştirim ZFC-sağlamdır;
`@framework(hott, "...")` ek açıklamaları aracılığıyla HoTT aksiyomlarına
atıfta bulunan alt akış `cog`'ları bunu değiştirmez — bunlar güvenilir
sınır denetimi için atıf meta verisi ekler.

## 8. Varyant adlandırma notu — `Tier.Check` {#8-variant-naming-note-tier-check}

Hem `core.architecture.types.Tier` hem de `verum_kernel::arch::Tier`,
yalnızca tür denetimi yapan yürütme katmanını `Check` olarak adlandırır
(`TierCheck` değil). Çekirdek ayrıştırıcısı `verum_kernel::arch_parse::parse_tier`,
`@arch_module(at_tier: Tier.Check)` içinde `Tier.Check` değerini kabul eder
ve `Tier.TierCheck` değerini `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`
hatasıyla reddeder. Taraflar arası hizalama testi `pin_tier_variants_aligned`,
her iki tarafın da `Check` tanımlayıcısını korumasını zorunlu kılar.
