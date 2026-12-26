---
sidebar_position: 90
title: "Операціоналізація — допоміжні функції над чистими даними та фіксатори коректності"
description: "Як методологічні концепції ATS-V надаються як `public fn` на боці Verum: ранги життєвого циклу, допустимість стратумів, субсумція фундаментів, модальні класифікації та реєстри спостерігачів, а також дисципліна фіксаторів коректності."
slug: "/uk/docs/architecture-types/operationalisation"
locale: "uk"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Операціоналізація — допоміжні функції над чистими даними та фіксатори коректності {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V існує на трьох рівнях:

1. **Декларативна поверхня** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … синтаксис, яким коги анотують самі себе.
2. **Операціоналізація** — допоміжні функції `public fn` у файлах `.vr`,
   що обчислюють методологічно значущі властивості з поверхневих типів:
   `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Розрядка в ядрі (kernel-discharge)** — аксіоми
   `@kernel_discharge(...)` для інваріантів, які декларативна поверхня
   не може розв'язати локально (виведення потоків повноважень, аналіз на
   рівні тіла функцій, автоматизована формальна верифікація).

На цій сторінці перелічено поверхню другого рівня та **фіксатори
коректності (soundness pins)** — функції на боці Verum, які виявляють
розходження між самими допоміжними функціями.

## 1. Навіщо потрібен третій рівень {#1-why-a-third-layer}

Властивість, розв'язна лише на основі поверхневих типів — наприклад
`lifecycle_rank`, вираз `match` із дев'ятьма гілками — не має ховатися
за аксіомою ядра. Приховування обчислень над чистими даними за FFI ламає
три речі:

1. **Виявність (discoverability).** LSP не може автодоповнювати поля,
   які редактор не здатен обчислити. `@arch_module(lifecycle: …)` має
   дозволяти редактору обчислювати ранг безпосередньо в коді.
2. **Доведення на боці Verum.** Теореми про впорядкування життєвого
   циклу, субсумцію фундаментів тощо потребують предикатів Verum, а не
   функцій Rust.
3. **Міжсторонній дрейф.** Без відповідника на боці Verum немає з чим
   порівнювати — функція Rust непомітно стає єдиним джерелом істини.

Рівень операціоналізації виправляє це: допоміжні функції живуть у `.vr`
поруч зі своїми типами; коги доводять властивості над ними; міжсторонній
тест-фіксатор звіряє обидва боки.

## 2. Допоміжні функції, надані `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `expiration_after_duration(d)` | `&Duration → ExpirationPolicy` | Ергономічний конструктор `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)` | `Int → ExpirationPolicy` | Ергономічний конструктор `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)` | `&Duration → Capability` | Ергономічний конструктор `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Ергономічні конструктори `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Ергономічні конструктори `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Ергономічні конструктори `Capability.Network(...)` (6 функцій). |
| `tier_tag(t)` | `Tier → Text` | Стабільний однотокеновий тег для JSON-аудиту. |
| `tier_compatible_with(a, b)` | `Tier → Tier → Bool` | Сумісність між стороною виклику та викликаним — тотожність, належність до множини `MultiTier` або явний міст (`Check` несумісний із виконуваними рівнями). |
| `stratum_tag(s)` | `MsfsStratum → Text` | Стабільний тег аудиту. |
| `stratum_is_admissible(s)` | `MsfsStratum → Bool` | Істина тоді й лише тоді, коли `s ≠ LAbs` (замикання межі AFN-T α). |
| `foundation_tag(f)` | `Foundation → Text` | Стабільний тег аудиту. |
| `foundation_directly_subsumed_by(a, b)` | `Foundation → Foundation → Bool` | Рефлексивне + канонічні включення: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)` | `Lifecycle → Text` | Стабільний тег аудиту. |
| `lifecycle_cve_glyph(lc)` | `Lifecycle → Text` | Односимвольний гліф CVE (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, плюс застарілий `Plan`). |
| `lifecycle_rank(lc)` | `Lifecycle → Int` | Рангова частково впорядкована множина для `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool` | Істина тоді й лише тоді, коли життєвий цикл — `[I]` Інтерпретація (заборонено у зрілому корпусі). |
| `executability_sense_tag(s)` | `ExecutabilitySense → Text` | Стабільний тег для трьох сенсів §2.3.0 (`structural_readiness` є канонічним для E). |
| `executability_sense_is_canonical_e(s)` | `ExecutabilitySense → Bool` | Істина тоді й лише тоді, коли сенс є канонічним змістом CVE-E (лише `StructuralReadiness`). |
| `cognitive_substrate_tag(s)` | `CognitiveSubstrate → Text` | Стабільний тег для варіантів субстрату §1.5. |
| `cognitive_substrate_default()` | `() → CognitiveSubstrate` | Значення за замовчуванням для анотацій ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)` | `FormalAnchoring → Text` | Стабільний тег для варіантів заякорення §4.5. |
| `formal_anchoring_default()` | `() → FormalAnchoring` | Значення за замовчуванням для нативних артефактів Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)` | `CveThresholdK → Text` | Стабільний тег для порога K в оголошеному `Purpose`. |
| `cve_threshold_v_tag(t)` | `CveThresholdV → Text` | Стабільний тег для порога V. |
| `cve_threshold_e_tag(t)` | `CveThresholdE → Text` | Стабільний тег для порога E (у сенсі `StructuralReadiness`). |
| `purpose_default()` | `() → Purpose` | Неспецифіковане `Purpose` за замовчуванням; коги строгого режиму `[T]` МАЮТЬ перевизначати його. |
| `defect_kind_tag(k)` | `DefectKind → Text` | Стабільний тег для виду архітектурного дефекту §20.4. |
| `resolution_tag(r)` | `Resolution → Text` | Стабільний тег для шляху вирішення §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Розумні конструктори для класів нерухомих точок з універсальною властивістю. |
| `fixpoint_class_tag(f)` | `FixpointClass → Text` | Стабільний тег для класу нерухомої точки §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)` | `FixpointClass → Bool` | Істина тоді й лише тоді, коли це `Banach`, `Tarski` або `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness` | Конструктор за замовчуванням (лише для тестів); продакшен-коги МАЮТЬ надавати конкретні шляхи `operator`/`fixed_point`. |
| `shape_declarations_empty()` | `() → ShapeDeclarations` | Порожній запис оголошень; значення за замовчуванням заповнюються під час аудиту. |
| `cve_closure_degree(cve)` | `CveClosure → Int` | 0..=3 — кількість наявних осей CVE. |
| `cve_closure_is_fully_closed(cve)` | `CveClosure → Bool` | Істина тоді й лише тоді, коли присутні всі три осі. |
| `cve_axis_mode_tag(m)` | `CveAxisMode → Text` | Стабільний тег (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text` | Тотальне 27-гілкове відображення міграції з `CveAxisMode³` у продуктивні гліфи CVE. |
| `verify_strategy_tag(s)` | `VerifyStrategy → Text` | Стабільний тег аудиту. |
| `verify_strategy_rank(s)` | `VerifyStrategy → Int` | Строгий порядок на ν-драбині Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)` | `Capability → Text` | Стабільний тег аудиту. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema` | Консервативна схема для нерозв'язаних повноважень `Custom`. |
| `shape_default_for_unannotated()` | `() → ModuleShape` | Тривіальна (vacuous) `ModuleShape` для когів без `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `time_point_tag(tp)` | `TimePoint → Text` | Стабільний тег аудиту. |
| `time_point_precedes(a, b)` | `TimePoint → TimePoint → Bool` | Хронологічний частковий порядок; `false` для непорівнянних пар. |
| `decision_is_resolved(d)` | `Decision → Bool` | Істина тоді й лише тоді, коли `d.chosen` є `Maybe.Some(_)`. |
| `observer_tag(o)` | `Observer → Text` | Стабільний тег аудиту. |
| `observer_full_canonical_roster()` | `() → List<Observer>` | Канонічний список із 5 спостерігачів (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)` | `ModalAssertion → Text` | Стабільний тег аудиту. |
| `modal_is_temporal(m)` | `ModalAssertion → Bool` | Істина тоді й лише тоді, коли це `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)` | `ModalAssertion → Bool` | Істина тоді й лише тоді, коли це `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)` | `ArchProposition → Text` | Стабільний тег аудиту. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Дзеркальна рівність пар `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `anti_pattern_code_str(c)` | `AntiPatternCode → Text` | Стабільний RFC-код `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)` | `AntiPatternCode → Text` | Канонічна коротка назва. |
| `anti_pattern_full_roster()` | `() → List<AntiPatternCode>` | Усі 46 кодів (`AP-001`..`AP-046`) для обходів під час виконання. |
| `anti_pattern_is_proof_honesty(c)` | `AntiPatternCode → Bool` | Істина тоді й лише тоді, коли `c` належить до смуги чесності доведень (`AP-041`..`AP-046`). |
| `severity_tag(s)` | `Severity → Text` | Стабільний тег аудиту. |
| `diagnostic_context_default()` | `() → DiagnosticContext` | Ініціалізація за замовчуванням для контексту, наданого стороною виклику. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `composition_result_is_composed(r)` | `CompositionResult → Bool` | Істина тоді й лише тоді, коли композиція успішна. |
| `composition_result_tag(r)` | `CompositionResult → Text` | Стабільний тег аудиту (`composed` або `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int` | Кількість порушень у результаті `Rejected`. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `corpus_invariant_tag(c)` | `CorpusInvariant → Text` | Стабільний тег аудиту. |
| `corpus_invariant_name(c)` | `CorpusInvariant → Text` | Канонічна коротка назва. |
| `corpus_invariant_full_list()` | `() → List<CorpusInvariant>` | Чотири базові інваріанти. |
| `corpus_report_empty()` | `() → CorpusReport` | Порожній початковий акумулятор. |
| `corpus_report_is_load_bearing(r)` | `CorpusReport → Bool` | Істина тоді й лише тоді, коли `r.violations` порожній. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `module_arch_result_is_load_bearing(r)` | `ModuleArchResult → Bool` | Істина тоді й лише тоді, коли немає помилок розбору ТА немає порушень. |
| `arch_phase_report_empty()` | `() → ArchPhaseReport` | Порожній початковий акумулятор. |
| `arch_phase_report_is_load_bearing(r)` | `ArchPhaseReport → Bool` | Істина тоді й лише тоді, коли кожен модуль є опорним. |
| `arch_phase_report_total_violations(r)` | `ArchPhaseReport → Int` | Сума порушень в усіх модулях. |
| `arch_phase_report_total_parse_errors(r)` | `ArchPhaseReport → Int` | Сума помилок розбору в усіх модулях. |
| `arch_phase_report_annotated_count(r)` | `ArchPhaseReport → Int` | Кількість модулів із явною анотацією `@arch_module(...)`. |
| `composition_verification_is_load_bearing(r)` | `CompositionVerificationReport → Bool` | Істина тоді й лише тоді, коли кожен крок композиції успішний. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `arch_parse_error_tag(e)` | `ArchParseError → Text` | Стабільний тег аудиту. |
| `arch_module_canonical_fields()` | `() → List<Text>` | 13 закріплених базових імен полів `@arch_module(...)`. |
| `arch_module_field_count_invariant()` | `() → Bool` | Фіксатор: розмір базового списку дорівнює рівно 13. |

`core.architecture.parse.ArchParseError` надає 5 канонічних варіантів помилок
Verum (`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`,
`NotAnArchModuleAttribute`) і реалізує `Display`, `Debug`, `PartialEq` та `Eq`
(тоді як `verum_kernel::arch_parse::ArchParseError` додає 6-й варіант лише для
ядра — `DuplicateDeclaration` — для повторних оголошень або полів).

Окрім 13 закріплених базових імен полів (`exposes`, `requires`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`lifecycle`, `cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), функція
`verum_kernel::arch_parse::parse_arch_module` приймає записні поля
`declarations` (`ShapeDeclarations`) і `cve_closure` (`CveClosure`,
еквівалент трьох плоских полів `cve_closure_*`).

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `arch_metric_tag(m)` | `ArchMetric → Text` | Стабільний тег аудиту (12 гілок). |
| `metric_value_tag(v)` | `MetricValue → Text` | Стабільний тег гілки для серіалізації без витоку внутрішнього вмісту. |
| `invariant_status_tag(s)` | `InvariantStatus → Text` | Стабільний тег аудиту (4 гілки). |
| `invariant_status_is_stable(s)` | `InvariantStatus → Bool` | Істина тоді й лише тоді, коли це гілка `HoldsBoth` — єдина стабільна гілка. |
| `report_overall_stable_predicate(r)` | `&CounterfactualReport → Bool` | Агрегована стабільність — порожній список дає `false` (відмова визнавати стабільність за відсутності доказів). |
| `report_diverging_metric_count_predicate(r)` | `&CounterfactualReport → Int` | Підраховує записи, де `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `canonical_adjunction_tag(a)` | `CanonicalAdjunction → Text` | Стабільний тег аудиту (5 гілок). |
| `refactoring_direction_tag(d)` | `RefactoringDirection → Text` | Стабільний тег аудиту. |
| `adjunction_verdict_tag(v)` | `AdjunctionVerdict → Text` | Стабільний тег аудиту (4 гілки). |
| `adjunction_verdict_is_accepted(v)` | `AdjunctionVerdict → Bool` | Істина тоді й лише тоді, коли це гілка `Accepted`. |
| `all_preservation_holds(coverages)` | `List<PreservedCoverage> → Bool` | Істина тоді й лише тоді, коли кожен запис збереженого покриття має `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)` | `List<GainedCoverage> → Bool` | Істина тоді й лише тоді, коли кожен запис набутого покриття має `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)` | `&ChainAnalysis → Bool` | Істина тоді й лише тоді, коли кожен крок прийнято ТА ланцюг непорожній. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Допоміжна функція | Тип | Призначення |
|---|---|---|
| `observation_observer_tag(o)` | `ShapeObservation → Text` | Стабільний тег виду спостерігача для проєкції `Shape`. |
| `agreement_status_tag(s)` | `AgreementStatus → Text` | Стабільний тег аудиту. |
| `all_agreements_agree(agreements)` | `List<ObserverAgreement> → Bool` | Істина тоді й лише тоді, коли кожен запис є `Agree`. |
| `count_disagreements(agreements)` | `List<ObserverAgreement> → Int` | Дзеркало для `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)` | `&YonedaVerdict → Bool` | `verdict.equivalent` коректне тоді й лише тоді, коли список непорожній ТА всі погодження збігаються (`Agree`). Закриття AT-3 додатково вимагає повного канонічного списку з 5 спостерігачів. |

## 3. Фіксатори коректності {#3-soundness-pins}

**Фіксатор коректності (soundness pin)** — це функція на боці Verum,
що стверджує нетривіальну властивість допоміжних функцій, вивідну
виключно з них самих. Фіксатори слугують виконуваною специфікацією —
вони голосно падають, якщо реалізації допоміжних функцій відхиляються
від свого контракту, і утворюють природну основу для сильніших
доведень на рівні Verum.

### 3.1 Фіксатори в `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Примітиви специфікації CVE-architecture (закриття AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — лише StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — усі три пороги встановлено
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom розрізняються
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — канонічні розумні конструктори
public fn seven_configurations_closure_exhaustive() -> Bool; // 27-клітинкове замикання CveAxisMode³
```

Кожен фіксатор повертає `true` на коректній реалізації; міжсторонній
тест-фіксатор перевіряє їх усі.

### 3.2 Фіксатори в `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Фіксатори в `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 базових + 8 CVE-AH + 6 чесність доведень)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Фіксатори в `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth — єдиний стабільний варіант
public fn empty_invariants_unstable_pin() -> Bool;        // порожній список => нестабільний

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted — єдиний успішний варіант
public fn empty_chain_rejected_pin() -> Bool;             // порожній ланцюг відхилено

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // порожній => не еквівалентний
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree розрізняються
```

## 4. Гарантія міжсторонньої узгодженості {#4-cross-side-alignment-guarantee}

Допоміжні функції на боці Verum дзеркально відтворюють обчислення на
боці Rust у `verum_kernel::arch::*`. Розходження порушує роботу
архітектурного перевіряльника типів, тому
[`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
закріплює обидва боки — кількість варіантів, рядки тегів, наявність
допоміжних функцій — і провалює CI за будь-якої розбіжності.

## 5. Чому допоміжні функції є чистими даними {#5-why-the-helpers-are-pure-data}

Властивість є *розв'язною на чистих даних*, якщо для її обчислення
потрібні лише значення вхідних аргументів — без стану ядра, без FFI, без
розв'язувача верифікації, без обходу AST поза межами самого входу. Усі
наведені вище допоміжні функції задовольняють цю умову:

- `lifecycle_rank` зіставляє варіант — 9 гілок, константний час.
- `stratum_is_admissible` зіставляє варіант — 4 гілки.
- `foundation_directly_subsumed_by` зіставляє пару — скінченний розбір
  випадків.
- `tier_compatible_with` має по суті ту саму форму з обмеженим
  внутрішнім обходом `tier_list_contains`.
- `cve_closure_degree` підраховує дискримінанти `Maybe.Some` у трипольному
  записі.
- `time_point_precedes` зіставляє пару — розгалужені майбутні стани
  явно непорівнянні.

Що *не* є чистими даними:

- **Виведення потоків повноважень.** Визначення множини повноважень,
  які фактично використовує тіло функції, вимагає обходу типізованого
  AST. Це залишається в ядрі та фазі ATS-V компілятора
  (`AP-001 CapabilityEscalation`).
- **Верифікація інваріантів межі.** Чи справді код передавання
  повідомлень у когу зберігає оголошені інваріанти — це властивість
  рівня тіла функції, а не рівня `Shape`.
- **Виявлення циклів у графі композиції.** Потребує повного графа
  модулів, а не окремого `Shape`.

Такі властивості залишаються аксіомами `@kernel_discharge(...)`.
Дисципліна проста: *якщо* властивість розв'язна лише з поверхневих
типів, вона стає `public fn`; інакше вона залишається аксіомою
розрядки в ядрі.

## 6. Допоміжні типізовані атрибути {#6-auxiliary-typed-attributes}

Окрім `@arch_module(...)`, модуль `verum_kernel::arch_parse` містить
парсери для чотирьох допоміжних типізованих атрибутів, що доповнюють
основний носій сфокусованими, ортогональними анотаціями. Усі чотири
використовують стандартну граматику атрибутів Verum (`@name` або
`@name(...)` із `named_arg_list`) — жодного нового граматичного правила
не запроваджувалося.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Знімає заборону `AP-004 TierMixing` для анотованої функції. Міст не
усуває вартість міжрівневого переходу; він оголошує його навмисним, щоб
хроніка аудиту могла зафіксувати кожен міжрівневий перехід для
рецензування.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Тип на боці ядра — `verum_kernel::arch::BridgeTier`; парсер —
`verum_kernel::arch_parse::parse_bridge_tier`. Порожній міст
(`from == to`) розбирається парсером, але позначається архітектурним
перевіряльником.

### 6.2 `@deterministic` {#6-2-deterministic}

Атрибут-маркер (без аргументів), що оголошує: функція повинна видавати
ідентичний результат на ідентичних входах між запусками, хостами та
доменами годинників. Споживається перевіркою
`AP-015 DeterministicViolation`: виклики недетермінованих примітивів
(`Random`, системного годинника, метаданих файлової системи, мережі)
усередині позначеної функції спричиняють порушення.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Розбирається функцією `verum_kernel::arch_parse::parse_deterministic`
(аргументи відхиляються з `ArchParseError.InvalidValue`). Детермінізм
є основою верифікації відтворення (replay verification) та
детермінованого симуляційного тестування.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Прикріплює до функції або кога типізоване твердження модально-часового
архітектурного числення через
`verum_kernel::arch_parse::parse_mtac_decision`. Кожен
`MtacDecisionAttr` є індексованим у часі, засвідченим спостерігачем і
модально типізованим архітектурним зобов'язанням.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Усі чотири поля є обов'язковими; відсутність будь-якого з них спричиняє
`ArchParseError.MissingRequired`. Парсер атрибутів приймає
безпараметрові написання варіантів (`TimePoint.Now`, усі п'ять
канонічних варіантів `Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` та всі шість модальностей MAL: `Necessity`,
`Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` /
`CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Атрибут області дії для міжкогових інваріантів, що розбирається
функцією `verum_kernel::arch_parse::parse_arch_corpus`. Там, де
`@arch_module(...)` описує `Shape` окремого кога, `@arch_corpus(...)`
описує властивості, що виконуються для всього корпусу загалом.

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

Обидва поля є необов'язковими; пропущені поля за замовчуванням означають
канонічний список із 4 інваріантів і відсутність оголошених мостів.
Оголошення `foundation_bridges` дозволяють міжфундаментну композицію
для вказаних пар (запобігаючи `AP-005 FoundationDrift`).

## 7. Тег фундаменту — угода про використання {#7-foundation-tag-usage-convention}

Перелік `Foundation` має сім мешканців, причому `ZfcTwoInacc` є активним
значенням за замовчуванням у корпусі стандартної бібліотеки. Решта
варіантів мають чіткі ролі, визначені метатеорією:

| Тег | Коли використовувати |
|---|---|
| `Foundation.ZfcTwoInacc` | **ЗА ЗАМОВЧУВАННЯМ.** Вихідний код `.vr` цього кога реалізовано у стандартній метатеорії Verum (ZFC + 2 сильно недосяжні кардинали). Коги стандартної бібліотеки використовують цей тег, зокрема `core/math/hott.vr` та `core/math/cubical.vr`, які надають примітиви HoTT/кубічної теорії, але самі реалізовані в ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **ЗАРЕЗЕРВОВАНО.** Для когів, семантика `.vr`-джерела яких вимагає зазначеного фундаменту для коректності — тобто когів, що (а) використовують конструкції, унікальні для цього фундаменту (напр., унівалентність як дефініційну рівність, а не аксіому), і (б) мають предикати уточнення, істинність яких залежить від власних аксіом цього фундаменту. Збережено для графа субсумції (`foundation_directly_subsumed_by`) та багатофундаментної розширюваності. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Для визначених користувачем фундаментів, допущених через механізм реєстрації `@framework(corpus, ...)`. |

**Архітектурний фіксатор (`AP-023 FoundationForgery`)**: позначення кога
тегом `Foundation.Hott` (або будь-яким варіантом, відмінним від
`ZfcTwoInacc`), коли `.vr`-код фактично реалізовано в ZFC, саме по собі
є дефектом. Архітектурний перевіряльник видає `AP-023`, коли оголошений
фундамент не відповідає цитованим аксіомам.

Отже, тег `Foundation.ZfcTwoInacc` коректно застосовується до
`core/math/hott.vr` (і споріднених файлів), оскільки реалізація є
ZFC-коректною; залежні коги, що цитують аксіоми HoTT через анотації
`@framework(hott, "...")`, не змінюють цього — вони додають метадані
цитування для аудиту довіреної межі.

## 8. Примітка про іменування варіанта — `Tier.Check` {#8-variant-naming-note-tier-check}

Як `core.architecture.types.Tier`, так і `verum_kernel::arch::Tier`
називають рівень виконання, що виконує лише перевірку типів, як `Check`
(а не `TierCheck`). Парсер ядра `verum_kernel::arch_parse::parse_tier`
приймає `Tier.Check` у `@arch_module(at_tier: Tier.Check)` і відхиляє
`Tier.TierCheck` із помилкою
`ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`. Міжсторонній тест
узгодженості `pin_tier_variants_aligned` забезпечує збереження
ідентифікатора `Check` на обох сторонах.
