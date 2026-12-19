---
sidebar_position: 4
title: "Архитектурная система типов (architecture)"
description: "Библиотека архитектурной системы типов ATS-V — канонические типы, 32 шаблона антипаттернов, MTAC, а также модули контрфактуального анализа, сопряжений, Йонеды, композиции, корпуса и оркестрации фазы."
status: regression-only
locale: "ru"
canonicalId: "stdlib/architecture"
canonicalSha256: "0b9f4b909a06ac43"
slug: "/ru/docs/stdlib/architecture"
---

# `core.architecture` — архитектурная система типов ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` — это сторона **архитектурной системы типов v6.5 (ATS-V)**,
написанная на самом Verum. Она зеркально отражает примитивы стороны ядра из
`crates/verum_kernel::arch*` через межсторонний тест соответствия в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, который валит CI при любом
расхождении.

## Дисциплина переиспользования вместо изобретения {#reuse-over-invention-discipline}

Расширение ATS-V намеренно НЕ является отдельной системой типов. Оно
переиспользует существующую поверхность языка:

1. **ОДИН типизированный атрибут** — `@arch_module(...)` — распознаваемый
   внутренней диспетчеризацией компилятора. Следует архитектурному принципу
   V8.1 META1 и общей форме `identifier(args)` в `grammar/verum.ebnf`.
2. **ЭТА библиотека** — объявления `type X is variant_list` на языке Verum,
   отражающие примитивы со стороны ядра.
3. **Помодульные мосты разгрузки в ядро**, объявленные как аксиомы
   `@kernel_discharge(<intrinsic>)` — по одному на архитектурную подсистему.
   Тот же шаблон, что в `core.verify.separation_soundness` и
   `core.verify.codegen_soundness`.

Никаких новых ключевых слов; никаких новых фаз компилятора; всё переиспользует
существующий механизм атрибутов, аксиом и межсторонних проверок соответствия.

## Объявления модулей и покрытие {#module-declarations-and-coverage}

Каждый модуль в `core/` обязан иметь синтаксически разобранное объявление
`@arch_module(...)`. Вентиль `pin_universal_arch_module_coverage_in_core`
проверяет атрибуты модулей и валидирует их аргументы через парсер
архитектурных атрибутов. Комментарий, содержащий имя атрибута, объявлением не
является. Вентиль сообщает об отсутствующих или некорректных объявлениях; он
не устанавливает функциональную корректность или полноту архитектурного анализа
модуля.

`Lifecycle.Definition` обозначает определение, а не доказанную теорему. Не
добавляйте метки теорем, сохраняемые инварианты или свидетельства доказательств
лишь для выполнения покрытия. Добавляйте только те ограничения и свидетельства,
которые модуль действительно предоставляет. В частности, опущенное поле
`requires` или `exposes` не накладывает авторского ограничения, тогда как явно
пустой список ограничивает эту поверхность пустотой. Выведенное значение или
значение по умолчанию не является свидетельством авторского замысла.

Типизированный словарь разделяется с `core.architecture.types`. Объявление
всё равно должно интерпретироваться совместно с разрешёнными операциями
компилятора, доступными входными данными анализа и любыми независимо
проверенными свидетельствами. О различных ролях объявлений, выведенных
зависимостей и обязательств доказательства см.
[выведенная и закреплённая архитектура](../architecture-types/ats-v2-direction.md).

## Состав модуля (12 файлов, 4 703 строки) {#module-roster-12-files-4-703-lines}

| Файл | Строк | Содержимое |
|---|---:|---|
| `types.vr`              | 1767 | Канонические примитивы — Capability / Boundary / Composition / Lifecycle / Foundation / Tier / MsfsStratum / CveClosure / Shape / CapabilitySchema |
| `anti_patterns.vr`      |  691 | Реестр 32 шаблонов — AntiPatternCode / AntiPatternViolation / Severity / DiagnosticContext + 12 мостов разгрузки в ядро |
| `mtac.vr`               |  458 | Модально-темпоральное архитектурное исчисление — модальные/темпоральные свидетельства и свидетельства сопряжения + канонический реестр наблюдателей |
| `adjunction.vr`         |  294 | Анализатор сопряжений для рефакторинга — CanonicalAdjunction / Refactoring / AdjunctionAnalysis / RefactoringChain |
| `counterfactual.vr`     |  283 | Неразрушающий контрфактуальный анализ — ArchMetric / MetricValue / InvariantStatus / CounterfactualReport |
| `yoneda.vr`             |  244 | Средство проверки эквивалентности Йонеды — ShapeObservation / AgreementStatus / YonedaVerdict |
| `phase.vr`              |  183 | Оркестратор фазы 6.5 ATS-V — ModuleArchResult / ArchPhaseReport / CompositionStep / CompositionVerificationReport |
| `corpus.vr`             |  143 | Межпакетные (cross-cog) инварианты — CorpusInvariant / CorpusViolation / CorpusReport + 4 базовые проверки |
| `composition.vr`        |  128 | Типизированная операция A ⊗ B — CompositionResult + фиксация ассоциативности |
| `parse.vr`              |  117 | Тип ошибки парсера `@arch_module(...)` — ArchParseError (5 вариантов) + фиксация канонического реестра полей |
| `capability_ontology.vr`|  112 | Зарегистрированные имена пользовательских возможностей (`Custom`) |
| `mod.vr`                |  283 | Реэкспорты + заголовок модуля |

## Канонические примитивы (`types.vr`) {#canonical-primitives-types-vr}

Каждый вариант ниже взят непосредственно из `core/architecture/types.vr`.
Возможность (`Capability`) задаёт операции, которые пакет `cog` вправе
выполнять над помеченным ресурсом.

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
    | LFnd                      // базовый уровень — здесь живёт большинство модулей
    | LCls
    | LClsTop
    | LAbs;

// Девять стадий жизненного цикла; большинство несёт текстовое обоснование.
// Вариантов `Sketch`, `Lemma` и `Deprecated` нет.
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

Заголовок модуля может описывать определения, не утверждая доказательства.
Например, модуль кодов ошибок Windows объявляет:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## Реестр антипаттернов (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

32 канонических антипаттерна, каждый со стабильным `AntiPatternCode` (например,
`AP001_GodModule`, `AP017_FoundationDowngrade`,
`AP032_CorpusObservationGap`). Каждое нарушение выдаётся вместе с
`DiagnosticContext` (модуль / диапазон / серьёзность / свидетель разгрузки в
ядро), который проходит через стандартный конвейер диагностики — без
побочных каналов отчётности.

Уровни серьёзности: `Hint | Info | Warning | Error | KernelBlock`. Верхний
уровень (`KernelBlock`) жёстко завершает фазу верификации ошибкой; остальные
выдаются как диагностики без остановки.

## Модально-темпоральное архитектурное исчисление (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC формализует темпоральную эволюцию архитектурных форм:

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

## Контрфактуальный анализ (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Неразрушающий анализ «что если» над архитектурными метриками:
«сохранит ли этот рефакторинг инвариант X, если я его применю?». Движок
никогда не изменяет реестры-источники истины — каждый контрфактуал вычисляется
поверх временного наложения и отбрасывается.

```verum
// Десять метрик, каждая — СЧЁТЧИК или порядковое значение по одному измерению,
// а не пять агрегированных имён, которые перечислялись на этой странице ранее.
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

// Отчёт называет два РЕШЕНИЯ, которые сравнивает, и несёт результаты по метрикам
// и по инвариантам; пары карт baseline/counterfactual и поля `is_safe` нет.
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

## Анализатор сопряжений (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Выявляет канонические сопряжения в кодовой базе и предлагает цепочки
рефакторинга, которые их сохраняют. Шаблон «F ⊣ G» обнаруживается структурно
(изоморфизм Hom-множеств, засвидетельствованный на границе вызова);
рефакторинги, нарушающие сопряжение, выводятся как диагностики.

## Проверка эквивалентности Йонеды (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` — это ЗАПИСЬ, а не сумма типов:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

Две архитектурные формы эквивалентны по Йонеде тогда и только тогда, когда
они согласуются по всем наблюдателям, о чём сообщает `equivalent`; средство
проверки перебирает канонический реестр наблюдателей и записывает согласие
КАЖДОГО наблюдателя в `agreements` с итогом в `disagreement_count`.
Расходящиеся наблюдатели читаются из `agreements` — сам вердикт не хранит
отдельного контрпримера.

Типы вердикта и наблюдения объявлены в `core/architecture/yoneda.vr`.

## Композиция (`composition.vr`) {#composition-composition-vr}

Операция A ⊗ B с фиксацией ассоциативности: для каждой композируемой тройки
должно выполняться `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`. Фиксирующий тест валит CI при
любом сдвиге в семантике `CompositionResult`.

## Инварианты корпуса (`corpus.vr`) {#corpus-invariants-corpus-vr}

Межпакетные (cross-cog) инварианты, действующие на всём графе зависимостей —
не на уровне отдельного модуля, а на уровне корпуса. Четыре базовые проверки:
монотонность основания (foundation-monotonicity), монотонность жизненного
цикла (lifecycle-monotonicity), соблюдение стратума (stratum-respect),
сохранение замыкания CVE (cve-closure-conservation). Каждое нарушение
содержит оба вовлечённых `cog` и свидетель.

## Оркестратор фазы (`phase.vr`) {#phase-orchestrator-phase-vr}

Точка входа для фазы 6.5 ATS-V. Помодульная компиляция проходит через
`phase::run_module(...)`; межмодульная композиция проходит через
`phase::compose(...)`. Обе функции возвращают структурированные отчёты с
полным набором диагностических данных.

## Статус {#status}

| Файл | Статус |
|---|---|
| `mod.vr` / `types.vr` | **без документации** — канонические примитивы + реэкспорты — набора тестов соответствия пока нет |
| `anti_patterns.vr` | **не верифицировано** — полный реестр из 32 шаблонов — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **не верифицировано** — полный набор примитивов и вспомогательных функций MTAC — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **не верифицировано** — полная поверхность отчётов — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **не верифицировано** — анализатор + цепочка рефакторинга — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **не верифицировано** — средство проверки + реестр наблюдателей — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **только регрессионные тесты** — ⊗ + фиксация ассоциативности — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **только регрессионные тесты** — 4 базовых инварианта — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **только регрессионные тесты** — поверхность оркестратора — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **только регрессионные тесты** — ошибка парсера + фиксация реестра — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **не верифицировано** — реестр возможностей `Custom` — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## Межстороннее выравнивание {#cross-side-alignment}

Примитивы со стороны ядра находятся в `crates/verum_kernel::arch*`.
`crates/verum_kernel/tests/k_arch_v_alignment.rs` является межсторонним тестом
соответствия: любое расхождение (новый вариант с одной стороны, переименованное
поле с другой, перестановка уровней серьёзности) останавливает CI до слияния.

Это та же дисциплина выравнивания, что и в
`crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr` —
единый канонический источник истины на стороне ядра, проекция на Verum на
стороне библиотеки и фиксирующий тест, который падает при расхождении.
