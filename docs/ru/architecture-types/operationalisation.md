---
sidebar_position: 90
title: "Операционализация — чистые вспомогательные функции над данными и фиксаторы корректности"
description: "Как методологические концепции ATS-V экспортируются на стороне Verum в виде `public fn`: ранги жизненного цикла, допустимость страт, включение оснований, модальные классификации, реестры наблюдателей. А также дисциплина фиксаторов корректности (soundness pins), выявляющая расхождения до запуска CI."
slug: "/ru/docs/architecture-types/operationalisation"
locale: "ru"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "9d5b223b7084f092"
---

# Операционализация — чистые вспомогательные функции над данными и фиксаторы корректности {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V существует на трёх уровнях:

1. **Декларативная поверхность** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … синтаксис, который `cog` используют для аннотирования самих себя.
2. **Операционализация** — вспомогательные функции `public fn` в файлах `.vr`,
   вычисляющие методологически значимые свойства на основе
   поверхностных типов: `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Разрядка в ядре** — аксиомы `@kernel_discharge(...)` для
   инвариантов, которые декларативная поверхность не может разрешить локально
   (вывод потоков возможностей, анализ уровня тела функции, SMT).

На этой странице перечислены интерфейс уровня 2 и **фиксаторы
корректности (soundness pins)** — функции на стороне Verum, которые выявляют
расхождения между самими вспомогательными функциями.

## 1. Зачем нужен третий слой {#1-why-a-third-layer}

Свойство, разрешимое исключительно по поверхностным типам — например,
`lifecycle_rank`, выражение `match` с девятью ветвями — не должно
скрываться за аксиомой ядра. Сокрытие чистых вычислений над данными
за FFI ломает три вещи:

1. **Обнаруживаемость (discoverability).** LSP не может предлагать автодополнение для полей, которые редактор
   не способен вычислить. `@arch_module(lifecycle = …)` должен позволять
   редактору вычислять ранг прямо на месте.
2. **Доказательства на стороне Verum.** Теоремы об упорядочении жизненного цикла,
   включении оснований и т. п. требуют предикатов Verum, а не
   функций на Rust.
3. **Межстороннее расхождение (cross-side drift).** Без двойника на стороне Verum
   не с чем сравнивать — функция на Rust незаметно
   становится единственным источником истины.

Слой операционализации решает эту проблему: вспомогательные функции живут в `.vr`
рядом со своими типами; `cog` доказывают свойства над ними;
межсторонний тест фиксации сравнивает обе стороны.

## 2. Вспомогательные функции, предоставляемые `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `tier_tag(t)`                          | `Tier → Text`                        | Стабильный однотокенный тег для JSON-аудита. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Совместимость вызывающего и вызываемого — тождество, принадлежность множеству MultiTier или явный мост. |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Стабильный тег аудита. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Истинно т. и т. т., когда `s ≠ LAbs` (замыкание α-границы AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Стабильный тег аудита. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Рефлексивное + канонические включения: `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Стабильный тег аудита. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Односимвольный глиф CVE (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, плюс устаревший `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Частичный порядок рангов для AP-009 LifecycleRegression. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Истинно т. и т. т., когда жизненный цикл — `[I]` Interpretation (запрещено в зрелом корпусе). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Стабильный тег для трёх смыслов §2.3.0 (`structural_readiness` каноничен для E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Истинно т. и т. т., когда смысл является каноническим содержанием CVE-E (только `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Стабильный тег для вариантов субстрата §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Значение по умолчанию для аннотаций ATS-V: `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Стабильный тег для вариантов формальной привязки §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Значение по умолчанию для нативных артефактов Verum: `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Стабильный тег для порога K в объявленном `Purpose`. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Стабильный тег для порога V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Стабильный тег для порога E (в смысле `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Неуказанная цель по умолчанию; `cog` в строгом режиме `[T]` ДОЛЖНЫ переопределять её. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Стабильный тег для вида архитектурного дефекта §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Стабильный тег для пути разрешения §20.4. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Стабильный тег для класса неподвижной точки §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Конструктор по умолчанию (только для тестов); рабочие `cog` ДОЛЖНЫ предоставлять конкретные пути `operator`/`fixed_point`. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Пустая запись объявлений; значения по умолчанию заполняются во время аудита. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — число присутствующих осей CVE. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Истинно т. и т. т., когда присутствуют все три оси. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Стабильный тег аудита. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Строгий порядок на ν-лестнице Diakrisis (Runtime=0 .. Synthesize=8). |
| `capability_tag(c)`                    | `Capability → Text`                  | Стабильный тег аудита. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Консервативная схема для неразрешённых возможностей Custom. |
| `shape_default_for_unannotated()`      | `() → Shape`                         | Пустой Shape для `cog` без `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Стабильный тег аудита. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Хронологический частичный порядок; `false` для несравнимых пар. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Истинно т. и т. т., когда `d.chosen` имеет значение `Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Стабильный тег аудита. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | Канонический реестр из 5 наблюдателей (EndUser / PeerCog / Stakeholder / Auditor / Adversary). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Стабильный тег аудита. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Истинно т. и т. т., когда Eventually / Always / Until. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Истинно т. и т. т., когда Necessity / Possibility. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Стабильный тег аудита. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Зеркальное равенство пар имён (прямое, обратное). |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Стабильный код RFC `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Каноническое краткое имя. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | Все 32 кода для обходов во время выполнения. |
| `severity_tag(s)`                 | `Severity → Text`                | Стабильный тег аудита. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Инициализация по умолчанию для контекста, передаваемого вызывающей стороной. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Истинно т. и т. т., когда композиция прошла успешно. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Стабильный тег аудита (`composed` или `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Число нарушений в результате Rejected. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Стабильный тег аудита. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Каноническое краткое имя. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Четыре базовых инварианта. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Пустой начальный аккумулятор. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Истинно т. и т. т., когда список `r.violations` пуст. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Истинно т. и т. т., когда нет ошибок разбора И нет нарушений. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Пустой начальный аккумулятор. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Истинно т. и т. т., когда каждый модуль является несущим (load-bearing). |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Сумма нарушений по всем модулям. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Сумма ошибок разбора по всем модулям. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Число модулей с явной аннотацией `@arch_module(...)`. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Истинно т. и т. т., когда каждый шаг композиции успешен. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Стабильный тег аудита. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | 13 имён полей, которые распознаёт парсер. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Фиксатор: размер реестра равен ровно 13. |

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Стабильный тег аудита (12 ветвей). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Стабильный тег ветви для сериализации без утечки внутреннего содержимого. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Стабильный тег аудита (4 ветви). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Истинно т. и т. т., когда ветвь — `HoldsBoth` (единственная стабильная ветвь). |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Агрегированная стабильность — пустой список даёт `false` (отказ признавать стабильность при отсутствии свидетельств). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Подсчитывает записи, где `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Стабильный тег аудита (5 ветвей). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Стабильный тег аудита. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Стабильный тег аудита (4 ветви). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Истинно т. и т. т., когда ветвь — `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Истинно т. и т. т., когда каждая запись сохранённого покрытия имеет `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Истинно т. и т. т., когда каждая запись приобретённого покрытия имеет `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Истинно т. и т. т., когда каждый шаг принят И цепочка непуста. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Вспомогательная функция | Тип | Назначение |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Стабильный тег вида наблюдателя для проекции Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Стабильный тег аудита. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Истинно т. и т. т., когда каждая запись — `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Зеркало поля `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `Verdict.equivalent` корректен т. и т. т., когда список непуст И все соглашения равны `Agree`. Замыкание AT-3 дополнительно требует полного канонического реестра из 5 наблюдателей. |

## 3. Фиксаторы корректности {#3-soundness-pins}

**Фиксатор корректности (soundness pin)** — это функция на стороне Verum,
утверждающая нетривиальное свойство вспомогательных функций, выводимое
из одних только этих функций. Фиксаторы служат исполняемой спецификацией —
они громко падают, если реализации вспомогательных функций отклоняются от контракта,
и образуют естественный фундамент для более строгих доказательств на уровне Verum.

### 3.1 Фиксаторы в `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool
public fn stratum_l_abs_unique_inadmissible() -> Bool
public fn foundation_canonical_inclusions_hold() -> Bool
public fn tier_check_runs_nothing() -> Bool
// Примитивы спецификации CVE-архитектуры (замыкание AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool   // §2.3.0 — только StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool             // §14.6 — заданы все три порога
public fn fixpoint_class_tags_distinct() -> Bool            // §16   — Banach/Tarski/Adamek/Custom различны
```

Каждая функция возвращает `true` при корректной реализации;
межсторонний тест фиксации проверяет их выполнение.

### 3.2 Фиксаторы в `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool
public fn modal_temporal_disjoint() -> Bool
public fn time_counterfactual_branches_isolated() -> Bool
public fn adjunction_mirror_symmetry() -> Bool
```

### 3.3 Фиксаторы в `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool   // 40 (32 базовых + 8 полосы CVE-AH)
public fn corpus_invariant_roster_size_invariant() -> Bool  // 4
public fn arch_module_field_count_invariant() -> Bool    // 13
```

### 3.4 Фиксаторы в `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool      // HoldsBoth уникально стабилен
public fn empty_invariants_unstable_pin() -> Bool        // пустой список ⇒ нестабильно

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool    // Accepted — единственный успех
public fn empty_chain_rejected_pin() -> Bool             // пустая цепочка отклоняется

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool  // пусто ⇒ ¬equivalent
public fn agreement_status_disjoint_pin() -> Bool        // Agree / Disagree различны
```

## 4. Гарантия межстороннего выравнивания {#4-cross-side-alignment-guarantee}

Вспомогательные функции на стороне Verum зеркально отражают вычисления на стороне Rust в
`verum_kernel::arch::*`. Расхождение ломает архитектурную систему проверки
типов, поэтому [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
фиксирует обе стороны — число вариантов, строки тегов, наличие вспомогательных функций —
и проваливает CI при любом расхождении.

## 5. Почему вспомогательные функции работают только с чистыми данными {#5-why-the-helpers-are-pure-data}

Свойство *разрешимо на чистых данных*, если его вычисление требует
только значений входных данных — без состояния ядра, без FFI, без SMT-решателя,
без обхода AST за пределами самого входа. Все перечисленные выше
вспомогательные функции удовлетворяют этому условию:

- `lifecycle_rank` выполняет сопоставление по варианту — 9 ветвей, константное время.
- `stratum_is_admissible` выполняет сопоставление по варианту — 4 ветви.
- `foundation_directly_subsumed_by` выполняет сопоставление по паре —
  конечный разбор случаев.
- `tier_compatible_with` имеет ту же форму с
  ограниченным внутренним обходом `tier_list_contains`.
- `cve_closure_degree` подсчитывает дискриминанты `Some` в
  записи с тремя полями.
- `time_point_precedes` выполняет сопоставление по паре — ветвящиеся будущие
  состояния явно несравнимы.

Что *не* является чистыми данными:

- **Вывод потоков возможностей.** Определение множества возможностей,
  которое фактически задействует тело функции, требует обхода типизированного
  AST. Это остаётся в ядре (`AP-001 CapabilityEscalation`).
- **Верификация граничных инвариантов.** Сохраняет ли реальный
  код передачи сообщений `cog` объявленные инварианты — это
  свойство уровня тела функции, а не уровня `Shape`.
- **Обнаружение циклов в графе композиции.** Требует полного
  представления графа модулей, а не одного `Shape`.

Эти задачи остаются аксиомами `@kernel_discharge(...)`. Дисциплина:
*если* свойство разрешимо исключительно из поверхностных типов, оно
становится `public fn`; в противном случае оно остаётся аксиомой
разрядки в ядре.

## 6. Вспомогательные типизированные атрибуты {#6-auxiliary-typed-attributes}

Помимо `@arch_module(...)`, поверхность ATS-V поставляет четыре вспомогательных
типизированных атрибута, которые дополняют основной носитель сфокусированными,
ортогональными аннотациями. Все четыре используют ту же общую форму грамматики
`attribute_args = named_arg_list` — ни одного нового правила грамматики
введено не было. Парсер ядра диспетчеризует по
имени атрибута через выделенные функции в `arch_parse.rs`.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Снимает запрет `AP-004 TierMixing` для аннотированной функции.
Мост не устраняет стоимость межуровневого перехода;
он лишь объявляет его намеренным. Среда выполнения вставляет
соответствующий переход (вызов `Interp` из `Aot`, запуск `GPU` из `Aot`
и т. д.) в точке вызова, а хроника аудита регистрирует каждый
мост для проверки.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ()
```

Тип на стороне ядра — `verum_kernel::arch::BridgeTier`;
парсер — `verum_kernel::arch_parse::parse_bridge_tier`.
Фиктивный мост (`from == to`) синтаксически разбирается, но помечается
архитектурной системой проверки типов.

### 6.2 `@deterministic` {#6-2-deterministic}

Атрибут-маркер (без аргументов), объявляющий, что функция должна
выдавать идентичный результат на идентичных входах при любых запусках, на любых хостах и в любых
часовых доменах. Потребляется антипаттерном `AP-015 DeterministicViolation`:
вызовы недетерминированных примитивов (`Random`, `SystemTime`,
`FilesystemMtime`, сети) внутри помеченной функции вызывают
нарушение.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32
```

Детерминизм — основа верификации воспроизведением (replay verification) и DST-тестирования.

### 6.3 `@mtac_decision { point, by_observer, proposition, modality }` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Прикрепляет типизированное утверждение модально-темпорального архитектурного исчисления (MTAC) к
функции или `cog`. Каждое `MtacDecision` — это датированное, засвидетельствованное наблюдателем,
модально-типизированное архитектурное обязательство — единица исторической
записи в корпусе MTAC.

```verum
@mtac_decision {
    point: TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality: ModalAssertion.Necessity,
}
public fn checkout_payment(amount: Money) -> Result<...>
```

Все четыре поля обязательны; отсутствие любого вызывает
`ArchParseError::MissingRequired`. Фаза ATS-V записывает
утверждение для проверок антипаттернов MTAC (`AP-027 TemporalInconsistency`,
`AP-028 CounterfactualBrittleness`, `AP-031 PhantomEvolution`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Атрибут области действия для межмодульных (cross-cog) инвариантов. Там, где `@arch_module(...)`
описывает `Shape` одного `cog`, `@arch_corpus(...)` описывает
свойства, выполняющиеся для всего корпуса.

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

Оба поля необязательны; пропущенные поля принимают значения по умолчанию: «использовать
канонический реестр из 4 инвариантов» / «мосты не объявлены». Объявления
`foundation_bridges` подавляют `AP-005 FoundationDrift`
для указанных пар.

## 7. Тег `Foundation` — соглашение об использовании {#7-foundation-tag-usage-convention}

Перечисление `Foundation` имеет семь обитателей, но во всём корпусе активно используется только один
(`ZfcTwoInacc`). Это **не упущение** — остальные варианты имеют точную роль, определяемую
метатеорией.

| Тег | Когда использовать |
|---|---|
| `Foundation.ZfcTwoInacc` | **ПО УМОЛЧАНИЮ.** Исходный код `.vr` для `cog` реализован в стандартной метатеории Verum (ZFC + 2 сильно недостижимых кардинала). Каждый текущий `cog` в `core/` использует этот тег, включая `core/math/hott.vr` и `core/math/cubical.vr`, которые ЭКСПОНИРУЮТ примитивы HoTT/кубической теории, но сами реализованы в ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **ЗАРЕЗЕРВИРОВАНО.** Для будущих `cog`, СЕМАНТИКА исходного кода `.vr` которых требует корректности названного основания — то есть `cog`, которые (a) используют конструкции, уникальные для этого основания (например, унивалентность как дефинициональное равенство, а не аксиому), и (b) имеют предикаты уточнения, значения истинности которых зависят от собственных аксиом этого основания. В текущем корпусе таких `cog` нет; варианты сохраняются для графа включения (`foundation_directly_subsumed_by`) и для будущего расширения. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Для пользовательских оснований, допускаемых через механизм регистрации `@framework(corpus, ...)`. |

**Архитектурный фиксатор (`AP-023 FoundationForgery`):** пометка `cog`
тегом `Foundation.Hott` (или любым вариантом, отличным от `ZfcTwoInacc`), когда
исходный код `.vr` фактически реализован в ZFC, сама по себе является дефектом.
Архитектурная система проверки типов в этом случае выдаёт `AP-023` —
объявленное основание не соответствует цитируемым аксиомам.

Таким образом, тег `Foundation.ZfcTwoInacc` корректно применяется к
`core/math/hott.vr` (и родственным модулям), поскольку реализация
корректна в ZFC; нижестоящие `cog`, ЦИТИРУЮЩИЕ аксиомы HoTT через
аннотации `@framework(hott, "...")`, этого не меняют — они
просто добавляют метаданные цитирования для аудита доверенной границы.

## 8. Примечание по миграции — `Tier::TierCheck` → `Tier::Check` {#8-migration-note-tier-tiercheck-tier-check}

Более ранние черновики `core.architecture.types.Tier` экспонировали
вариант с именем `TierCheck`. Парсер на стороне ядра в
`verum_kernel::arch_parse` принимает только короткое имя `Check`
(соответствующее варианту `Tier::Check` перечисления в Rust). Код, написанный
как `@arch_module(at_tier = Tier.TierCheck)`, поэтому никогда не
компилировался — парсер выдавал `UnknownVariant{kind: "Tier", value:
"TierCheck"}`.

Вариант был переименован в `Tier.Check` для соответствия парсеру.
Межсторонний тест фиксации теперь проверяет, что обе стороны используют один и тот же
идентификатор. Если в существующем коде есть ссылки на `Tier.TierCheck`,
переименуйте их в `Tier.Check`.
