---
sidebar_position: 4
title: architecture
description: "Бібліотека архітектурної системи типів ATS-V — канонічні типи + 32 антипатерни + MTAC + контрафактуальний аналіз / спряження / Йонеда / композиція / корпус / оркестрація фаз."
status: regression-only
locale: "uk"
canonicalId: "stdlib/architecture"
canonicalSha256: "0b9f4b909a06ac43"
slug: "/uk/docs/stdlib/architecture"
---

# `core.architecture` — архітектурна система типів ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` є Verum-нативною стороною **архітектурної
системи типів v6.5 (ATS-V)**. Вона дзеркалить примітиви боку ядра
в `crates/verum_kernel::arch*` через міжсторонній тест прив'язки в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, який провалює CI за
будь-якого розходження.

## Дисципліна повторного використання замість винайдення {#reuse-over-invention-discipline}

Розширення ATS-V навмисно НЕ є окремою системою типів. Воно
повторно використовує наявну поверхню мови:

1. **ОДИН типізований атрибут** — `@arch_module(...)` — який розпізнається
   внутрішньою диспетчеризацією компілятора. Дотримується архітектурного
   принципу V8.1 META1 та загальної форми `identifier(args)` у
   `grammar/verum.ebnf`.
2. **ЦЯ бібліотека** — Verum-нативні оголошення `type X is variant_list`,
   що дзеркалять примітиви боку ядра.
3. **Помодульні мости розвантаження в ядро** (`@kernel_discharge(<intrinsic>)`),
   оголошені як аксіоми — по одному на кожну архітектурну підсистему.
   Той самий патерн, що й `core.verify.separation_soundness`
   і `core.verify.codegen_soundness`.

Жодних нових ключових слів; жодних нових фаз компілятора; усе повторно
використовує наявні механізми атрибутів, аксіом і міжсторонньої прив'язки.

## Оголошення модулів і покриття {#module-declarations-and-coverage}

Кожен модуль у `core/` повинен мати розібране оголошення `@arch_module(...)`.
Ворота `pin_universal_arch_module_coverage_in_core` перевіряють атрибути
модулів і валідують їхні аргументи через парсер архітектурних атрибутів.
Коментар, що містить назву атрибута, не є оголошенням.
Ворота повідомляють про відсутні або некоректно сформовані оголошення;
вони не встановлюють функціональну коректність чи повноту архітектурного
аналізу модуля.

`Lifecycle.Definition` ідентифікує визначення, а не доведену теорему.
Не додавайте мітки теорем, збережені інваріанти чи свідки доведень лише
для того, щоб задовольнити покриття. Додавайте тільки ті обмеження та
докази, які модуль фактично надає. Зокрема, пропущене поле `requires`
або `exposes` не накладає авторського обмеження, тоді як явно порожній
список обмежує цю поверхню бути порожньою. Виведене або усталене значення
не є свідченням авторського наміру.

Типізований словник поділяється з `core.architecture.types`. Оголошення
все одно слід інтерпретувати разом із розв'язаними операціями компілятора,
наявними вхідними даними аналізу та будь-якими незалежно перевіреними
доказами. Див. [виведену та зафіксовану архітектуру](../architecture-types/ats-v2-direction.md),
щоб ознайомитися з окремими ролями оголошень, виведених залежностей і
зобов'язань доведення.

## Перелік модулів (12 файлів, 4 703 рядки) {#module-roster-12-files-4-703-lines}

| Файл | Рядки | Що в ньому |
|---|---:|---|
| `types.vr`              | 1767 | Канонічні примітиви — `Capability` / `Boundary` / `Composition` / `Lifecycle` / `Foundation` / `Tier` / `MsfsStratum` / `CveClosure` / `Shape` / `CapabilitySchema` |
| `anti_patterns.vr`      |  691 | Перелік із 32 патернів — `AntiPatternCode` / `AntiPatternViolation` / `Severity` / `DiagnosticContext` + 12 мостів розвантаження в ядро |
| `mtac.vr`               |  458 | Модально-часове архітектурне числення — модальні/часові свідки та свідки спряження + канонічний перелік спостерігачів |
| `adjunction.vr`         |  294 | Аналізатор спряжень для рефакторингу — `CanonicalAdjunction` / `Refactoring` / `AdjunctionAnalysis` / `RefactoringChain` |
| `counterfactual.vr`     |  283 | Недеструктивне контрафактуальне міркування — `ArchMetric` / `MetricValue` / `InvariantStatus` / `CounterfactualReport` |
| `yoneda.vr`             |  244 | Перевіряч еквівалентності Йонеди — `ShapeObservation` / `AgreementStatus` / `YonedaVerdict` |
| `phase.vr`              |  183 | Оркестратор фази 6.5 ATS-V — `ModuleArchResult` / `ArchPhaseReport` / `CompositionStep` / `CompositionVerificationReport` |
| `corpus.vr`             |  143 | Міжпакетні (cross-cog) інваріанти — `CorpusInvariant` / `CorpusViolation` / `CorpusReport` + 4 базові перевірки |
| `composition.vr`        |  128 | Типізована операція A ⊗ B — `CompositionResult` + фіксація асоціативності |
| `parse.vr`              |  117 | Тип помилки парсера `@arch_module(...)` — `ArchParseError` (5 варіантів) + фіксація канонічного переліку полів |
| `capability_ontology.vr`|  112 | Зареєстровані назви користувацьких повноважень (`Custom`) |
| `mod.vr`                |  283 | Реекспорти + заголовок модуля |

## Канонічні примітиви (`types.vr`) {#canonical-primitives-types-vr}

Кожен варіант нижче зчитано з `core/architecture/types.vr`. Повноваження
(`Capability`) визначає операції, які cog може виконувати над позначеним ресурсом.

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
    | CustomCapability(Text);   // зареєстровано в capability_ontology.vr

public type Foundation is
    | ZfcTwoInacc               // усталене значення в @arch_module
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // фундаментальний — тут живе більшість модулів
    | LCls
    | LClsTop
    | LAbs;

// Дев'ять етапів життєвого циклу, і більшість несуть Text обґрунтування.
// Варіантів `Sketch`, `Lemma` або `Deprecated` немає.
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

## Перелік антипатернів (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

32 канонічні антипатерни, кожен зі стабільним кодом `AntiPatternCode`
(напр. `AP001_GodModule`, `AP017_FoundationDowngrade`,
`AP032_CorpusObservationGap`). Кожне порушення проявляється з
`DiagnosticContext` (модуль / діапазон / серйозність / свідок
розвантаження в ядро), який проходить стандартним конвеєром діагностики —
без побічних каналів звітування.

Рівні серйозності: `Hint | Info | Warning | Error | KernelBlock`.
Найвищий рівень (`KernelBlock`) жорстко провалює фазу верифікації;
інші виводяться як діагностики без зупинки.

## Модально-часове архітектурне числення (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC формалізує часову еволюцію архітектурних форм:

```verum
public type ModalKind is Necessity | Possibility | Strict | Weak;
public type TemporalKind is Always | Eventually | Until | Since;

public fn modal_is_temporal(m: &ModalKind) -> Bool;
public fn modal_is_modal(m: &ModalKind) -> Bool;
public fn time_point_precedes(a: &TimePoint, b: &TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    w: &AdjunctionWitness, f: &Functor, g: &Functor
) -> Bool;
```

## Контрафактуальне міркування (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Недеструктивний аналіз «що якщо» для архітектурних метрик:
«чи зберіг би цей рефакторинг інваріант X, якби я його застосував?».
Рушій ніколи не мутує реєстри джерела істини — кожен
контрафактуал обчислюється на тимчасовому накладенні й
відкидається.

```verum
// Десять метрик, кожна — це КІЛЬКІСТЬ або порядковий показник в одному
// вимірі, а не п'ять агрегованих назв, які раніше перелічувала ця сторінка.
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
    | CveCompleteness;

// Звіт називає два РІШЕННЯ, які він порівнює, і містить результати
// для кожної метрики й кожного інваріанта; пари словників baseline/counterfactual
// та поля `is_safe` тут немає.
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

## Аналізатор спряжень (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Виявляє канонічні спряження у кодовій базі та пропонує
ланцюжки рефакторингу, що їх зберігають. Патерн «F ⊣ G»
визначається структурно (ізоморфізм множин Hom, засвідчений на межі
виклику); рефакторинги, що порушують спряження, виводяться як
діагностики.

## Перевіряч еквівалентності Йонеди (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` — це ЗАПИС (record), а не сума:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Дві архітектурні форми є Йонеда-еквівалентними тоді й лише тоді, коли
вони узгоджуються за всіма спостерігачами, про що повідомляє `equivalent`;
перевіряч перелічує канонічний перелік спостерігачів і записує згоду КОЖНОГО
спостерігача в `agreements`, із `disagreement_count` як підсумком.
Читати незгодних спостерігачів потрібно з `agreements` — вердикт
не містить єдиного контрприкладу.

Типи вердикту та спостережень оголошені в `core/architecture/yoneda.vr`.

## Композиція (`composition.vr`) {#composition-composition-vr}

Операція A ⊗ B із фіксацією асоціативності: `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`
повинна виконуватися для кожної компонованої трійки. Тест фіксації провалює CI за
будь-якого відхилення в семантиці `CompositionResult`.

## Корпусні інваріанти (`corpus.vr`) {#corpus-invariants-corpus-vr}

Міжпакетні (cross-cog) інваріанти, які виконуються в усьому графі
залежностей — не помодульно, а на рівні корпусу. Чотири базові
перевірки: монотонність фундаменту (foundation-monotonicity), монотонність
життєвого циклу (lifecycle-monotonicity), дотримання страти (stratum-respect),
збереження CVE-замикання (cve-closure-conservation). Кожне порушення несе
обидва залучені cog-пакети + свідка.

## Оркестратор фази (`phase.vr`) {#phase-orchestrator-phase-vr}

Точка входу для фази 6.5 ATS-V. Помодульна компіляція проходить
через `phase::run_module(...)`; міжмодульна композиція проходить
через `phase::compose(...)`. Обидві повертають структуровані звіти
з повним діагностичним вмістом.

## Стан {#status}

| Файл | Стан |
|---|---|
| `mod.vr` / `types.vr` | **undocumented** — канонічні примітиви + реекспорти — набору тестів відповідності ще немає |
| `anti_patterns.vr` | **unverified** — повний перелік із 32 патернів — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **unverified** — повні примітиви MTAC + допоміжні засоби — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **unverified** — повний інтерфейс звітів — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **unverified** — аналізатор + ланцюжок рефакторингу — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **unverified** — перевіряч + перелік спостерігачів — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **regression-only** — ⊗ + фіксація асоціативності — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **regression-only** — 4 базові інваріанти — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **regression-only** — інтерфейс оркестратора — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **regression-only** — помилка парсера + фіксація переліку — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **unverified** — реєстр користувацьких повноважень (`Custom`) — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Міжстороннє узгодження {#cross-side-alignment}

Примітиви боку ядра містяться в `crates/verum_kernel::arch*`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` є міжсторонньою
прив'язкою: будь-яке розходження (новий варіант з одного боку, перейменоване
поле з іншого, перестановка рівнів серйозності) провалює CI до злиття.

Це та сама дисципліна узгодження, що й у
`crates/verum_common/src/well_known_types.rs`
↔ `core/base/primitives.vr` — єдине канонічне джерело істини на
боці ядра, Verum-нативна проєкція на боці бібліотеки, тест прив'язки,
що падає при розходженні.
