---
sidebar_position: 4
title: "Архітектурна система типів (architecture)"
description: "Бібліотека архітектурної системи типів ATS-V — канонічні типи, каталог із 46 антипатернів, MTAC, а також модулі контрфактуального аналізу, спряжень, Йонеди, композиції, корпусу та оркестрації фази."
status: regression-only
locale: "uk"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/uk/docs/stdlib/architecture"
---

# `core.architecture` — архітектурна система типів ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` — це нативний бік на Verum для **архітектурної
системи типів (ATS-V)**. Вона дзеркально відображає примітиви ядра в
`crates/verum_kernel/src/arch*.rs` через двосторонній тест узгодження в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, який зупиняє CI за
будь-якого розходження.

## Дисципліна повторного використання замість винайдення {#reuse-over-invention-discipline}

Розширення ATS-V навмисно НЕ є окремою системою типів. Воно повторно
використовує наявну поверхню мови:

1. **Один типізований атрибут** — `@arch_module(...)` — розпізнаваний
   внутрішньою диспетчеризацією компілятора в загальній формі
   `identifier(args)` із `grammar/verum.ebnf`.
2. **Ця бібліотека** — нативні оголошення `type X is variant_list` і
   записи на Verum, що відображають примітиви з боку ядра.
3. **Помодульні мости розвантаження в ядро**, оголошені як аксіоми
   `@kernel_discharge(<intrinsic>)` — по одному на архітектурну
   підсистему, за тим самим зразком, що й
   `core.verify.separation_soundness` і
   `core.verify.codegen_soundness`.

Жодного нового ключового слова й жодної нової продукції граматики: усе
спирається на наявні атрибути, аксіоми та двосторонні тести узгодження.

## Оголошення модулів і покриття {#module-declarations-and-coverage}

Кожен модуль у `core/` повинен мати розібране оголошення
`@arch_module(...)`. Перевірка `pin_universal_arch_module_coverage_in_core`
у `crates/verum_kernel/tests/k_arch_v_alignment.rs` інспектує атрибути
модулів і валідує їхні аргументи парсером архітектурних атрибутів.
Коментар із назвою атрибута не є оголошенням. Перевірка виявляє відсутні
або некоректні оголошення; вона не встановлює функціональну коректність
чи повноту архітектурного аналізу модуля.

`Lifecycle.Definition` позначає визначення, а не доведену теорему. Не
додавайте позначок теорем, збережуваних інваріантів або свідків доведень
лише заради покриття. Додавайте лише ті обмеження та свідчення, які
модуль справді надає. Зокрема, пропущене поле `requires` або `exposes`
не накладає авторського обмеження, тоді як явно порожній список обмежує
цю поверхню порожньою множиною. Виведене значення чи значення за
замовчуванням не є свідченням авторського наміру.

Типізований словник спільний із `core.architecture.types`. Оголошення
слід тлумачити разом із розв'язаними операціями компілятора, доступними
вхідними даними аналізу та незалежно перевіреними свідченнями. Див.
[виведену та закріплену архітектуру](../architecture-types/ats-v2-direction.md)
про окремі ролі оголошень, виведених залежностей і зобов'язань доведення.

## Реєстр модулів {#module-roster}

| Файл | Призначення |
|---|---|
| `types.vr` | Канонічні примітиви — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema`, а також типи специфікації CVE-architecture (`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | Каталог із 46 шаблонів — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, чисті допоміжні функції та 20 мостів розвантаження в ядро |
| `mtac.vr` | Модально-часове архітектурне числення — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` та канонічний список із 5 спостерігачів |
| `adjunction.vr` | Аналізатор спряжень для рефакторингу — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | Неруйнівний контрфактуальний аналіз — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | Перевірник еквівалентності Йонеди — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | Поверхня оркестратора фази ATS-V — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | Міжкоґові інваріанти корпусу — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` і 4 базові перевірки |
| `composition.vr` | Типізована композиція `A ⊗ B` — `CompositionResult` і пін асоціативності |
| `parse.vr` | Тип помилки парсера `@arch_module(...)` — `ArchParseError` (5 варіантів) і пін канонічного списку з 13 полів (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Зареєстровані користувацькі імена можливостей (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | Корінь модуля та реекспорти |

## Канонічні примітиви (`types.vr`) {#canonical-primitives-types-vr}

Кожен варіант нижче оголошено в `core/architecture/types.vr`. Можливість
визначає операції, які ког може виконувати над позначеним ресурсом.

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
    | CustomCapability(Text);   // реєструється в capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // значення за замовчуванням у @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // базовий рівень — тут живе більшість модулів
    | LCls
    | LClsTop
    | LAbs;

// Дев'ять стадій життєвого циклу; більшість несе текстове обґрунтування або список умов.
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

Заголовок модуля може описувати визначення без ствердження доведення.
Наприклад, модуль кодів помилок Windows оголошує:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Каталог антипатернів (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

46 канонічних антипатернів, згрупованих у п'ять смуг, кожен зі сталим
рядком коду `ATS-V-AP-NNN`, який повертає функція
`anti_pattern_code_str`:

- **AP-001..010** — ядро можливостей і композиції (наприклад, `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — розширення меж, життєвого циклу й онтології можливостей (наприклад, `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — модально-часові гілки MTAC (наприклад, `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — смуга гігієни артикуляції CVE (наприклад, `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — смуга чесності доведень і захисту від імітації верифікації (`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

Кожне `AntiPatternViolation` містить поля `code`, `severity`, `summary`,
`human_message` і `auto_fix_suggestion: Maybe<Text>`, тоді як
`DiagnosticContext` передає `cog_name` і `parent_module`.

```verum
public type Severity is
    | Error     // жорстка помилка — зупиняє суворі аудити
    | Warning   // не блокує збирання — режим за замовчуванням поза strict
    | Hint;     // порада щодо покращення
```

## Модально-часове архітектурне числення (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC формалізує еволюцію архітектурних форм у часі та за гілками рішень
за допомогою `TimePoint`, `Decision`, `Observer`, `ArchProposition`,
`ModalAssertion`, `ArchEvolution`, `CounterfactualPair` і
`AdjunctionWitness`:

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

## Контрфактуальний аналіз (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Неруйнівний аналіз «що якби» за архітектурними метриками: «чи зберіг би
цей рефакторинг інваріант X за альтернативного рішення?». Обидва рішення
лишаються типізованими формами; рушій обчислює порівняльні метрики без
зміни початкових реєстрів.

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

`overall_stable` істинне тоді й лише тоді, коли `invariant_evaluations`
не порожній і кожна оцінка має статус `InvariantStatus.HoldsBoth`.

## Аналізатор спряжень (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Моделює архітектурні рефакторинги як пари спряжених функторів
`F: Old → New ⊣ G: New → Old`, розпізнаючи чотири канонічні спряження
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) плюс `CustomAdjunction(Text)`. Аналіз повертає
`AdjunctionAnalysis` із вердиктом `Accepted`, `BrokenAdjointPair`,
`PreservationFailure` або `GainClaimFailure`, а ланцюжки компонуються
через `RefactoringChain` / `ChainAnalysis`.

## Перевірник еквівалентності Йонеди (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` — запис, що підсумовує згоду за канонічним списком із
п'яти спостерігачів (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
`Adversary`):

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Дві архітектурні форми еквівалентні за Йонедою тоді й лише тоді, коли
`agreements` не порожній і кожен канонічний спостерігач видає
`AgreementStatus.Agree`. Переглядайте `agreements` напряму, щоб бачити
базову й альтернативну проєкції `ShapeObservation` кожного спостерігача
та виявити розбіжності; `disagreement_count` підсумовує кількість
записів `Disagree`.

## Композиція (`composition.vr`) {#composition-composition-vr}

Типізована композиція `A ⊗ B` повертає `CompositionResult`
(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`) і
підпорядкована піну асоціативності `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` для
кожної попарно сумісної трійки.

## Інваріанти корпусу (`corpus.vr`) {#corpus-invariants-corpus-vr}

Міжкоґові інваріанти діють на всьому графі залежностей, а не в окремому
модулі. Чотири канонічні перевірки `CorpusInvariant`:

- `NoCircularDependencies` — граф композиції ациклічний по всіх коґах.
- `FoundationConsistency` — усі коґи поділяють одну основу або пари з різними основами оголошують явний `@framework(bridge_corpus, ...)`.
- `NoLAbsClaim` — жоден коґ не оголошує `MsfsStratum.LAbs`.
- `CapabilityClosure` — кожна необхідна можливість надається певним коґом-виробником або зареєстрована з `transfers_privilege: true` в `capability_ontology`.

Кожне `CorpusViolation` містить `kind`, `summary`, `human_message` і
`affected_cogs`.

## Оркестратор фази (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` відображає `verum_kernel::arch_phase`, що
виконується між виведенням типів і генерацією байткоду VBC (підключено в
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Сторона Verum
надає типи `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, чисті предикати й агрегатори
(`module_arch_result_is_load_bearing`, `arch_phase_report_is_load_bearing`,
`arch_phase_report_total_violations`,
`composition_verification_is_load_bearing`), а також міст
`@kernel_discharge("kernel_arch_phase_orchestrator")`, що спирається на
`verum_kernel::arch_phase::run_arch_phase`.

## Статус {#status}

| Файл | Статус |
|---|---|
| `mod.vr` | **undocumented** — корінь модуля та реекспорти |
| `types.vr` | **unverified** — канонічні примітиви — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **unverified** — каталог із 46 шаблонів і мости — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — примітиви MTAC і допоміжні функції — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — контрфактуальні метрики та звіт — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — аналізатор і ланцюжок рефакторингів — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — перевірник і список спостерігачів — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — композиція `⊗` і пін асоціативності — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 базові інваріанти — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — поверхня оркестратора — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — помилки парсера та пін списку з 13 полів — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — реєстр користувацьких можливостей — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Двостороннє узгодження {#cross-side-alignment}

Примітиви боку ядра розташовані в `crates/verum_kernel/src/arch*.rs`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` є двостороннім піном:
будь-яке розходження (новий варіант з одного боку, перейменоване поле з
іншого або невідповідність рівнів серйозності) зупиняє CI до злиття.

Це та сама дисципліна узгодження, що й у
`crates/verum_common/src/well_known_types.rs` ↔
`core/base/primitives.vr` — єдине канонічне джерело істини з боку ядра,
нативна проєкція на боці бібліотеки Verum і тест, який фіксує будь-який
дрейф.
