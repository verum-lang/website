---
sidebar_position: 4
title: "Архитектурная система типов (architecture)"
description: "Библиотека архитектурной системы типов ATS-V — канонические типы, каталог из 46 антипаттернов, MTAC, а также модули контрфактуального анализа, сопряжений, Йонеды, композиции, корпуса и оркестрации фазы."
status: regression-only
locale: "ru"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/ru/docs/stdlib/architecture"
---

# `core.architecture` — архитектурная система типов ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` — это нативная сторона на Verum для **архитектурной
системы типов (ATS-V)**. Она зеркально отражает примитивы ядра в
`crates/verum_kernel/src/arch*.rs` через межсторонний тест соответствия
в `crates/verum_kernel/tests/k_arch_v_alignment.rs`, который валит CI
при любом расхождении.

## Дисциплина переиспользования вместо изобретения {#reuse-over-invention-discipline}

Расширение ATS-V намеренно НЕ является отдельной системой типов. Оно
переиспользует существующую поверхность языка:

1. **Один типизированный атрибут** — `@arch_module(...)` —
   распознаваемый внутренней диспетчеризацией компилятора в общей форме
   `identifier(args)` из `grammar/verum.ebnf`.
2. **Эта библиотека** — нативные объявления `type X is variant_list` и
   записи на Verum, отражающие примитивы со стороны ядра.
3. **Помодульные мосты разгрузки в ядро**, объявленные как аксиомы
   `@kernel_discharge(<intrinsic>)` — по одному на архитектурную
   подсистему, по тому же образцу, что и
   `core.verify.separation_soundness` и
   `core.verify.codegen_soundness`.

Ни одного нового ключевого слова и ни одной новой продукции грамматики:
всё опирается на существующие атрибуты, аксиомы и межсторонние тесты
соответствия.

## Объявления модулей и покрытие {#module-declarations-and-coverage}

Каждый модуль в `core/` обязан содержать разбираемое объявление
`@arch_module(...)`. Проверка `pin_universal_arch_module_coverage_in_core`
в `crates/verum_kernel/tests/k_arch_v_alignment.rs` инспектирует
атрибуты модулей и проверяет их аргументы через парсер архитектурных
атрибутов. Комментарий с именем атрибута объявлением не является.
Проверка выявляет отсутствующие или некорректные объявления, но не
доказывает функциональную корректность или полноту архитектурного
анализа модуля.

`Lifecycle.Definition` обозначает определение, а не доказанную теорему.
Не добавляйте метки теорем, сохраняемые инварианты или свидетелей
доказательств исключительно ради покрытия. Указывайте лишь те
ограничения и свидетельства, которые модуль действительно обеспечивает.
В частности, опущенное поле `requires` или `exposes` не накладывает
авторского ограничения, тогда как явно пустой список ограничивает эту
поверхность пустым множеством. Выведенное значение или значение по
умолчанию не служит свидетельством авторского замысла.

Типизированный словарь разделяется с `core.architecture.types`.
Объявление должно трактоваться совместно с разрешёнными операциями
компилятора, доступными входными данными анализа и независимо
проверенными свидетельствами. См.
[выведенную и закреплённую архитектуру](../architecture-types/ats-v2-direction.md)
о разграничении ролей объявлений, выведенных зависимостей и обязательств
доказательства.

## Реестр модулей {#module-roster}

| Файл | Назначение |
|---|---|
| `types.vr` | Канонические примитивы — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, а также типы спецификации CVE-architecture (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Каталог из 46 шаблонов — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, чистые вспомогательные функции и 20 мостов разгрузки в ядро |
| `mtac.vr` | Модально-временное архитектурное исчисление — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` и канонический список из 5 наблюдателей |
| `adjunction.vr` | Анализатор сопряжений для рефакторинга — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Неразрушающий контрфактуальный анализ — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Проверщик эквивалентности Йонеды — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Поверхность оркестратора фазы ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Межкожные инварианты корпуса — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` и 4 базовые проверки |
| `composition.vr` | Типизированная композиция `A ⊗ B` — `CompositionResult` и пин ассоциативности |
| `parse.vr` | Тип ошибки парсера `@arch_module(...)` — `ArchParseError` (5 вариантов) и пин канонического списка из 13 полей (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Зарегистрированные пользовательские имена возможностей (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Корень модуля и реэкспорты |

## Канонические примитивы (`types.vr`) {#canonical-primitives-types-vr}

Все варианты ниже объявлены в `core/architecture/types.vr`. Возможность
задаёт операции, которые ког вправе выполнять над помеченным ресурсом.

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
    | CustomCapability(Text);   // регистрируется в capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // значение по умолчанию в @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // базовый уровень — здесь большинство модулей
    | LCls
    | LClsTop
    | LAbs;

// Девять стадий жизненного цикла; большинство несёт текстовое обоснование или список условий.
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

Заголовок модуля может описывать определения без утверждения
доказательства. Например, модуль кодов ошибок Windows объявляет:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Каталог антипаттернов (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 канонических антипаттернов, разделённых на пять групп, каждый со
стабильной строкой кода `ATS-V-AP-NNN`, возвращаемой функцией
`anti_pattern_code_str`:

- **AP-001..010** — ядро возможностей и композиции (например, `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — расширения границ, жизненного цикла и онтологии возможностей (например, `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — модально-временные ветви MTAC (например, `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — полоса гигиены артикуляции CVE (например, `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — полоса честности доказательств и защиты от имитации верификации (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Каждое `AntiPatternViolation` содержит поля `code`, `severity`,
`summary`, `human_message` и `auto_fix_suggestion: Maybe<Text>`, а
`DiagnosticContext` передаёт `cog_name` и `parent_module`.

```verum
public type Severity is
    | Error     // жёсткая ошибка — проваливает строгие аудиты
    | Warning   // не блокирует сборку — режим по умолчанию вне strict
    | Hint;     // рекомендация по улучшению
```

## Модально-временное архитектурное исчисление (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC формализует эволюцию архитектурных форм во времени и по ветвям
решений через типы `TimePoint`, `Decision`, `Observer`,
`ArchProposition`, `ModalAssertion`, `ArchEvolution`,
`CounterfactualPair` и `AdjunctionWitness`:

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

## Контрфактуальный анализ (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Неразрушающий анализ «что если» по архитектурным метрикам: «сохранил бы
этот рефакторинг инвариант X при выборе альтернативного решения?». Оба
решения остаются типизированными формами; движок вычисляет
сравнительные метрики без изменения исходных реестров.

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

`overall_stable` истинно тогда и только тогда, когда
`invariant_evaluations` не пуст и каждая оценка имеет статус
`InvariantStatus.HoldsBoth`.

## Анализатор сопряжений (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Моделирует архитектурные рефакторинги как пары сопряжённых функторов
`F: Old → New ⊣ G: New → Old`, распознавая четыре канонических
сопряжения (`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) и `CustomAdjunction(Text)`. Анализ возвращает
`AdjunctionAnalysis` с вердиктом `Accepted`, `BrokenAdjointPair`,
`PreservationFailure` или `GainClaimFailure`, а цепочки компонуются
через `RefactoringChain` / `ChainAnalysis`.

## Проверщик эквивалентности Йонеды (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` — запись, суммирующая согласие по каноническому списку
из пяти наблюдателей (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
`Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Две архитектурные формы эквивалентны по Йонеде тогда и только тогда,
когда список `agreements` не пуст и каждый канонический наблюдатель даёт
`AgreementStatus.Agree`. Читайте `agreements` напрямую, чтобы увидеть
базовую и альтернативную проекции `ShapeObservation` каждого наблюдателя
и найти расходящиеся точки; `disagreement_count` подсчитывает записи
`Disagree`.

## Композиция (`composition.vr`) {#composition-composition-vr}

Типизированная композиция `A ⊗ B` возвращает `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) и
закреплена пином ассоциативности `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` для любой
попарно совместимой тройки.

## Инварианты корпуса (`corpus.vr`) {#corpus-invariants-corpus-vr}

Межкожные инварианты действуют на всём графе зависимостей, а не в одном
модуле. Четыре канонические проверки `CorpusInvariant`:

- `NoCircularDependencies` — граф композиции ацикличен по всем когам.
- `FoundationConsistency` — все коги разделяют одно основание либо пары с разными основаниями объявляют явный `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` — ни один ког не объявляет `MsfsStratum.LAbs`.
- `CapabilityClosure` — каждая требуемая возможность предоставляется каким-либо когом-производителем или зарегистрирована с `transfers_privilege: true` в `capability_ontology`.

Каждое `CorpusViolation` несёт `kind`, `summary`, `human_message` и
`affected_cogs`.

## Оркестратор фазы (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` отражает `verum_kernel::arch_phase`, который
исполняется между выводом типов и генерацией байткода VBC (подключён в
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Сторона Verum
предоставляет типы `ModuleArchResult`, `ArchPhaseReport`,
`CompositionStep`, `CompositionVerificationReport`, чистые предикаты и
агрегаторы (`module_arch_result_is_load_bearing`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`), а также мост
`@kernel_discharge("kernel_arch_phase_orchestrator")`, опирающийся на
`verum_kernel::arch_phase::run_arch_phase`.

## Статус {#status}

| Файл | Статус |
|---|---|
| `mod.vr` | **undocumented** — корень модуля и реэкспорты |
| `types.vr` | **unverified** — канонические примитивы — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — каталог из 46 шаблонов и мосты — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — примитивы MTAC и вспомогательные функции — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — контрфактуальные метрики и отчёт — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — анализатор и цепочка рефакторингов — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — проверщик и список наблюдателей — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — композиция `⊗` и пин ассоциативности — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 базовых инварианта — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — поверхность оркестратора — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — ошибки парсера и пин списка из 13 полей — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — реестр пользовательских возможностей — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Межстороннее соответствие {#cross-side-alignment}

Примитивы стороны ядра расположены в `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` служит межсторонним
пином: любое расхождение (новый вариант на одной стороне,
переименованное поле на другой или несовпадение уровней серьёзности)
валит CI до слияния.

Это та же дисциплина соответствия, что и у
`crates/verum_common/src/well_known_types.rs` ↔
`core/base/primitives.vr` — единый канонический источник истины на
стороне ядра, нативная проекция на стороне библиотеки Verum и тест,
срабатывающий при любом дрейфе.
