---
sidebar_position: 91
title: "Состязательное моделирование угроз — закрытые векторы атак"
description: "Десять явных векторов атак на архитектурную систему типов ATS-V (5 на поверхность + 5 на полосу CVE-AH), аксиомы замыкания, которые их нейтрализуют, и дисциплина состязательного моделирования угроз, лежащая в основе каталога."
slug: "/ru/docs/architecture-types/red-team"
locale: "ru"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Состязательное моделирование угроз — закрытые векторы атак {#adversarial-threat-modelling-closed-attack-vectors}

Система типов, которая ловит честные ошибки, необходима, но
недостаточна. Злоумышленник, пишущий объявления `@arch_module(...)`,
будет прощупывать границы: какие проверки разрешимы по одной лишь
поверхности, какие зависят от состояния ядра, а какие молча
отсутствуют. На этой странице задокументированы десять канонических
векторов атак на ATS-V — пять против канонической поверхности
(AT-1..AT-5) и пять против несущих концепций
[CVE-архитектуры](./cve/overview.md) (AT-6..AT-10), — а также аксиомы
замыкания, которые их нейтрализуют, и дисциплина моделирования угроз,
применяемая для выявления новых векторов.

## Вектор атаки AT-1 — Подделка онтологии возможностей {#attack-vector-at-1-capability-ontology-forgery}

**Постановка.** Вредоносный cog объявляет незарегистрированную
пользовательскую возможность:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

В `core.architecture.types` пользовательские возможности используют
`Capability.CustomCapability(Text)`, чему на стороне ядра соответствует
`verum_kernel::arch::Capability::Custom { tag, schema }` с записью `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). На этапе разбора
`@arch_module(...)` преобразует `Capability.Custom("admin")` (и любое
нераспознанное выражение возможности) в `verum_kernel::arch::Capability::Custom` с
консервативными значениями схемы по умолчанию
(`transfers_privilege: false`).

**Почему сработало бы без замыкания.** Парсер ядра заполняет схему
консервативными значениями по умолчанию, когда исходный код передаёт
пользовательский тег, но не проверяет `tag` по какому-либо реестру.
Поскольку проверки композиции `B.requires ⊆ A.exposes` сопоставляют
пользовательские возможности по имени тега, нижестоящий cog, требующий
того же незарегистрированного тега `"admin"`, скомпоновался бы без
возражений, позволяя произвольным именам пользовательских возможностей
обходить ревью онтологии.

**Замыкание.** Аксиома `kernel_arch_capability_ontology_check` в
`core.architecture.anti_patterns` (реализованная функцией
`check_capability_ontology_v` в `verum_kernel::arch_anti_pattern`)
требует, чтобы каждый тег пользовательской возможности присутствовал в
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(или в переданном расширенном реестре корпуса). Незарегистрированные
теги проявляются как `AP-001 CapabilityEscalation` (`ATS-V-AP-001`,
`Severity.Error`) на фазе ATS-V, независимо от значения `strict`.

## Вектор атаки AT-2 — Теорема без CVE {#attack-vector-at-2-theorem-without-cve}

**Постановка.** Cog объявляет:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // мягкий режим
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E опущены
)
module honest_looking.cog;
```

Статус теоремы `[T]` сообщает каждому ревьюеру и каждому cog,
ссылающемуся на данный, что это «полностью доказанный, несущий нагрузку»
артефакт (`AP-009` трактует `Theorem` как наивысший ранг, а значит cog
более низкого ранга могут безопасно от него зависеть).

**Почему сработало бы без замыкания.** Базовая проверка
`AP-010 CveIncomplete` выдаёт жёсткую ошибку только при `strict: true`.
В мягком режиме отсутствующие оси CVE иначе остались бы предупреждениями
и позволили сборке пройти. Ревьюер, упустивший предупреждения мягкого
режима, видит зелёную сборку с заявкой `[T]`, у которой отсутствуют все
три оси CVE — конструктивное свидетельство (Constructive witness),
верифицируемая стратегия (Verifiable strategy) и исполняемый артефакт
(Executable artefact).

**Замыкание.** Аксиома `kernel_arch_theorem_cve_required` (реализованная
функцией `check_theorem_cve_required_v`) повышает `AP-010 CveIncomplete`
до `Severity.Error` для любого объявления `Lifecycle.Theorem(...)`,
которому не хватает полной тройки CVE-замыкания (`closure_degree < 3`),
независимо от флага `strict`. Семантическое ограничение — `Theorem`
подразумевает полное замыкание CVE+ — перекрывает переключатель
строгости.

## Вектор атаки AT-3 — Подделка эквивалентности Йонеды {#attack-vector-at-3-yoneda-equivalence-forgery}

**Постановка.** Cog подаёт вердикт Йонеды (`YonedaVerdict`),
утверждающий эквивалентность двух форм на основании единственного
подобранного согласия:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

Наблюдатель `Auditor` проецирует полную форму, поэтому его согласие
структурно сильно — однако специально подобранный список с одним
наблюдателем всё равно опускает независимые проверки со стороны
остальных наблюдателей (`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`).

**Почему сработало бы без замыкания.** Запись `YonedaVerdict` допускает
произвольный список элементов `ObserverAgreement`. Пустой список даёт
`equivalent: false` (обеспечивается предикатом
`yoneda_verdict_equivalent_predicate`), но список из одного элемента с
`equivalent: true` структурно хорошо типизирован.

**Замыкание.** Аксиома `kernel_arch_yoneda_canonical_roster_complete`
(реализованная функцией `check_yoneda_canonical_roster_complete_v`)
требует, чтобы каждый заявленный вердикт эквивалентности охватывал весь
канонический состав из 5 наблюдателей (`end_user`, `peer_cog`,
`stakeholder`, `auditor`, `adversary`). Неполные составы проявляются как
`AP-032 YonedaInequivalentRefactor` (`ATS-V-AP-032`, `Severity.Error`).
Это работает в паре с `observer_full_canonical_roster()` в
`core.architecture.mtac`.

## Вектор атаки AT-4 — Обход путей в композиции {#attack-vector-at-4-composition-path-traversal}

**Постановка.** Cog объявляет:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Поле `composes_with` имеет тип `List<Text>` без ограничений на синтаксис
пути внутри записи формы. Злоумышленник подставляет строки в стиле
обхода каталогов (path traversal), проверяя, не выйдет ли разрешение за
пределы предусмотренной иерархии модулей.

**Почему могло бы сработать без замыкания.** Сама ATS-V трактует
`composes_with` как непрозрачные имена модулей и проверяет композицию
по разрешённым формам. Разрешение путей происходит в загрузчике модулей
— за пределами границы архитектурной типизации.

**Статус замыкания.** Вне области ответственности самой ATS-V.
Разрешение модулей и защита от обхода путей живут в загрузчике модулей
(`verum_modules`). Фаза ATS-V рассматривает каждый элемент в
`composes_with` как имя для поиска; ограничение поиска графом модулей —
обязанность загрузчика. Задокументировано здесь ради полноты модели угроз.

## Вектор атаки AT-5 — Инъекция в поле `consumes` {#attack-vector-at-5-consumes-field-injection}

**Постановка.** Cog объявляет:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Поле `consumes: List<Text>` хранит записи о потреблении ресурсов.
Нижестоящие потребители учёта газа и аудита ожидают структурированные
записи вида `<resource>/<N> <unit>`, а не произвольные строки.

**Почему сработало бы без замыкания.** Без контроля формата элементов
`List<Text>` парсер `arch_parse` принимает любой строковый литерал и
передаёт его дальше по конвейеру.

**Замыкание.** Аксиома `kernel_arch_consumes_format_check`
(реализованная функцией `check_consumes_format_v`) требует, чтобы каждый
элемент соответствовал шаблону `<resource_kind>/<positive_integer> <unit>`,
где `<positive_integer>` — строго положительное целое десятичное число
без ведущих нулей, а `<unit>` принадлежит замкнутому множеству
`{bytes, ops, ms, ns}`. Нарушения формата проявляются как
`AP-025 DeclarationDrift` (`ATS-V-AP-025`, `Severity.Error`) на фазе
ATS-V, ещё до того, как значение обработает любой нижестоящий
потребитель.

## Вектор атаки AT-6 — Отмывание отозванных ссылок {#attack-vector-at-6-retracted-citation-laundering}

**Постановка.** Вредоносный cog ссылается на отозванный `[✗] Retracted`
библиотечный код:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // объявлен Retracted
)
module evil.payment;
```

По CVE ссылающийся cog является теоремой `[T]`, тогда как упоминаемый
cog — отозванным `[✗]` с зафиксированной причиной отзыва.

**Почему сработало бы без замыкания.** `AP-009 LifecycleRegression`
срабатывает при регрессии ранга в целом (`[✗]` имеет ранг 0), что может
подтолкнуть автора заглушить разрыв рангов понижением ссылающегося cog
до более низкого ранга жизненного цикла, например `[H]`, вместо удаления
зависимости от отозванного модуля.

**Замыкание.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(разрядка ядра `kernel_arch_retracted_citation_check`, реализованная
функцией `check_retracted_citation_use`) инспектирует `cited_lifecycles`
и отклоняет с уровнем `Severity.Error` любой случай, когда не отозванный
cog ссылается на cog со статусом `Lifecycle.Retracted(...)` — независимо
от собственного ранга ссылающегося cog. Диагностика называет
цитируемый отозванный cog и предписывает удалить зависимость или перейти
на объявленную замену (ссылаться на отозванную запись хроники может
только другой cog со статусом `Lifecycle.Retracted(...)`).

## Вектор атаки AT-7 — Гипотеза как тихий нарушитель CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Постановка.** Исследовательский cog объявляет `[H]` без плана
созревания:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // нет атрибута @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Нижестоящий cog ссылается на `my_app.experimental.zk_proof`. Проверка
`AP-009 LifecycleRegression` отклоняет ссылку `[T]` на `[H]`, однако
автор может распространять `[H]` по нижестоящим модулям, так и не
предоставив пути созревания к верифицируемому артефакту.

**Почему сработало бы без замыкания.** Согласно
[семисимвольной таксономии CVE](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
гипотеза `[H]` несёт **структурное обязательство** иметь чётко
артикулированный путь созревания. Без `@plan(...)` cog операционально
является интерпретацией `[I]` (нарушителем CVE), хотя синтаксически
представляется как `[H]`.

**Замыкание.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(разрядка ядра `kernel_arch_hypothesis_plan_check`, реализованная
функцией `check_hypothesis_without_maturation_plan`) проверяет каждый
cog со статусом `Lifecycle.Hypothesis(...)` по
`DiagnosticContext.has_plan_attribute`, выдавая `Severity.Error` при
`strict: true` и `Severity.Warning` при `strict: false`, и требует либо
явного атрибута `@plan(...)`, либо явного понижения до
`Lifecycle.Interpretation("...")`.

## Вектор атаки AT-8 — Бесконечная полировка аудита {#attack-vector-at-8-audit-infinite-polish}

**Постановка.** Cog объявляет `strict: true`, чтобы запустить строгий
рубеж аудита, не объявляя `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations опущено (Maybe.None)
)
module my_app.scratch;
```

Без объявленного критерия завершения последующие проходы аудита не имеют
ограниченной цели, определяющей, когда cog готов к закрытию.

**Почему сработало бы без замыкания.** Согласно
[дисциплине завершения аудита CVE](./cve/overview.md#purpose-disclosure),
операционализированной в [протоколе аудита §0](./audit-protocol.md#purpose-termination),
аудит без объявленного `Purpose` не имеет критерия остановки и
вырождается в бесконечную критику.

**Замыкание.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(разрядка ядра `kernel_arch_boundless_audit_check`, реализованная
функцией `check_boundless_audit`) срабатывает с уровнем `Severity.Error`
в строгом режиме против любой `ModuleShape` (в ядре `Shape`), у которой
`declarations` или `declarations.purpose` равно `Maybe.None`. Для
устранения требуется объявить `Purpose { role, k_min, v_min, e_min }`,
чтобы аудит завершался по достижении заданных порогов K/V/E.

## Вектор атаки AT-9 — Маскировка под универсальный субстрат {#attack-vector-at-9-universal-substrate-disguise}

**Постановка.** Cog претендует на статус архитектурного закона в строгом
режиме, не раскрывая, в каком когнитивном субстрате он действует:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate опущено
)
module my_app.universal_law;
```

Без явного раскрытия субстрата строгая заявка `[T]` выглядит
универсально применимой к областям, в которых аналитико-декомпозиционный
режим CVE изначально не действует.

**Почему сработало бы без замыкания.** Согласно
[раскрытию когнитивного субстрата CVE](./cve/overview.md#substrate-disclosure),
отсутствие `substrate` скрывает операциональный режим, в котором
оценивается утверждение, допуская межрегистровые ошибки применения.

**Замыкание.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(разрядка ядра `kernel_arch_implicit_substrate_check`, реализованная
функцией `check_implicit_substrate`) срабатывает с уровнем
`Severity.Error` на каждом cog в строгом режиме со статусом
`Lifecycle.Theorem(...)`, у которого `declarations.substrate` равно
`Maybe.None`. Явное объявление `CognitiveSubstrate` ограничивает
утверждение заявленным операциональным режимом.

## Вектор атаки AT-10 — Чрезмерное расширение якорения {#attack-vector-at-10-anchoring-overextension}

**Постановка.** Cog формализует не-CHL-область (например, процедуру
институционального управления) как теорему `[T]` при пользовательском
не-CHL-основании без объявления параллельного `FormalAnchoring`:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // FormalAnchoring не объявлено
    s
}
```

Шесть встроенных CHL-оснований (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) населяют якорение Карри — Ховарда — Ловера
(логика ↔ типы ↔ категории). Области, заякоренные вне CHL — такие как
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` или
`DistributedProtocols`, — имеют собственные границы формального
якорения.

**Почему сработало бы без замыкания.** Согласно
[границе формального якорения CVE](./cve/overview.md#anchoring-disclosure),
методологическое CVE применяется до установления формального якорения в
области, а заякоренное формальное CVE — после. Без явного
`FormalAnchoring` пользовательский не-CHL-артефакт со статусом `[T]`
молча претендовал бы на семантику заякоренного формального CVE, не
указывая свою традицию якорения.

**Замыкание.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(разрядка ядра `kernel_arch_anchoring_overextension_check`,
реализованная функцией `check_anchoring_overextension`) срабатывает на
любой форме со статусом `Lifecycle.Theorem(...)`, чьё основание лежит
вне шести встроенных CHL-вариантов (`ZfcTwoInacc`, `Cic`, `Mltt`,
`Hott`, `Cubical`, `Eff`) — то есть `Foundation.CustomFoundation(...)`, —
когда `declarations.anchoring` равно `Maybe.None` (`Severity.Error` при
`strict: true`, `Severity.Warning` при `strict: false`). Обратите
внимание, что `verum_kernel::arch_parse::parse_foundation` в настоящее время разбирает
только шесть встроенных CHL-вариантов в `@arch_module(...)`; `AP-039`
обеспечивает соблюдение границы всякий раз, когда форма с
`verum_kernel::arch::Foundation::Custom` поступает на проверку антипаттернов в ядро.

## Как добавляются новые векторы {#how-new-vectors-get-added}

Канонический каталог в `core.architecture.anti_patterns` охватывает 46
антипаттернов (`AP-001..AP-046`), включая замыкание самоссылки
(`AP-040 SelfReferenceWithoutOperator`) и полосу честности доказательств
(`AP-041..AP-046`). Новый вектор угроз пополняет каталог, когда:

1. Ревьюер или исследователь демонстрирует способ подделки, обхода или
   эскалации, не покрытый текущими проверками.
2. Регрессионный тест демонстрирует сбой на неисправленной сборке.
3. В `core.architecture.anti_patterns` добавляется аксиома замыкания со
   стабильным именем (`kernel_arch_*_check`) и перекрёстной ссылкой под
   кодом вектора (`AT-N`).
4. Ядро реализует проверку в `verum_kernel::arch_anti_pattern` и
   регистрирует мост диспетчеризации интринсика.
5. Тест перекрёстной фиксации сторон
   (`crates/verum_kernel/tests/k_arch_v_alignment.rs`) расширяется для
   покрытия новой аксиомы и кода антипаттерна.

## Перекрёстная ссылка {#cross-reference}

- [Обзор каталога антипаттернов](./anti-patterns/overview.md)
- [Поверхность операционализации](./operationalisation.md)
- [Онтология возможностей](./primitives/capability.md)
