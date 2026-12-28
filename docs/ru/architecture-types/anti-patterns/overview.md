---
sidebar_position: 1
title: "Каталог антипаттернов — обзор"
description: "Сорок шесть канонических архитектурных дефектов, обнаруживаемых ATS-V в пяти группах: ядро, онтология, MTAC, артикуляционная гигиена CVE и честность доказательств."
slug: "/ru/docs/architecture-types/anti-patterns"
locale: "ru"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Каталог антипаттернов — обзор {#anti-pattern-catalog-overview}

Система архитектурных типов Verum (ATS-V) поддерживает **канонический
каталог из 46 архитектурных дефектов**, каждый из которых зарегистрирован как
предикат, проверяемый в `crates/verum_kernel/src/arch_anti_pattern.rs` и
отражённый в `core/architecture/anti_patterns.vr`. Эта страница индексирует
каталог, документирует группу честности доказательств (`AP-041` .. `AP-046`) и
ссылается на справочные страницы остальных групп.

Замкнутое перечисление `AntiPatternCode` является единым источником истины;
документация следует непосредственно за каталогом. Каталог *перечислим* через
`verum audit --arch-discharges` и *дополняется только в конец (append-only)*:
будущие версии могут добавлять новые коды, но существующие коды никогда не
перенумеровываются и не переиспользуются.

## Диагностика и исправление нарушения `AP-001` {#diagnose-and-fix-ap-001}

Допустим, файл `src/fetcher.vr` открывает исходящее TCP-соединение, не объявляя `Capability.Network` в списке `requires` своего атрибута `@arch_module`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Проверьте модуль:** выполните `verum arch query --at src/fetcher.vr --json`, чтобы сравнить выведенную по телу поверхность возможностей с заданной в коде аннотацией `@arch_module(...)`, либо выполните `verum check` / `verum build` (`phase_ats_v`), чтобы получить диагностики времени компиляции `ATS-V-AP-NNN` (`verum arch check src/fetcher.vr` проверяет только согласованность атрибута `@arch_module(...)`, без вывода возможностей по телу).
2. **Прочитайте диагностику:** ATS-V сообщает об **`AP-001` (`CapabilityEscalation`)**, так как выведенное тело использует `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`, которая отсутствует в `requires`.
3. **Исправьте одним из двух способов:**
   - **Разрешите возможность**, добавив `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` в `requires: [...]` (а также `BoundaryInvariant.AuthenticatedFirst` в `preserves: [...]` при пересечении сетевой границы, чтобы избежать `AP-014`).
   - **Удалите непреднамеренный вызов** (например, внедрите в тестах контекст-заглушку только для чтения), чтобы тело соответствовало `requires: []`.
4. **Повторно выполните** `verum arch query --at src/fetcher.vr --json` и `verum check` (а также `verum audit --arch-discharges` для самопроверки каталога и интринсиков), чтобы убедиться в отсутствии нарушений.

## 1. Пять групп {#1-the-four-bands}

Сорок шесть паттернов делятся на пять групп в соответствии с
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Группа | Диапазон | Область | Страница |
|---|---|---|---|
| **Ядро возможностей и композиции** (`Core`) | AP-001 .. AP-010 | Дисциплина возможностей, алгебра композиции, упорядочение жизненного цикла, дрейф фундамента, смешение регистров, пересечение транзакций / ресурсов, полнота замыкания CVE | [classical](./classical.md) |
| **Онтология границ / жизненного цикла / возможностей** (`Base`) | AP-011 .. AP-026 | Допустимость страты, инварианты границ, объявления сообщений, аутентификация, дисциплина `@deterministic`, линейные / аффинные / релевантные разновидности возможностей, контракты персистентности и времени жизни, транзитивный жизненный цикл, расхождение объявления и тела, согласованность фундамента и содержимого | [ontology](./articulation.md) |
| **Модально-темпоральное архитектурное исчисление** (`Mtac`) | AP-027 .. AP-032 | Темпоральная стабильность, контрфактическая хрупкость, сопряжения рефакторинга, единственность универсального свойства, выполнимость триггеров эволюции, инвариантность функтора наблюдателя Йонеды | [mtac](./mtac.md) |
| **Артикуляционная гигиена CVE** (`CveAh`) | AP-033 .. AP-040 | Операционализирует примитивы [CVE-архитектуры](../cve/overview.md): использование отозванных ссылок, гипотеза без плана созревания, интерпретация в зрелом корпусе, подмена наблюдателя, безграничный аудит, неявный субстрат, чрезмерное расширение якорения, самореференция без оператора и неподвижной точки | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Честность доказательств и защита от манипуляции метриками** (`ProofHonesty`) | AP-041 .. AP-046 | Операционализирует инварианты честности доказательств: пустые контракты, скрытые утечки `admit`/`sorry`, голые `bool`-поля свидетельств, отсутствие свидетельств непустоты, несертифицированные встроенные функции/аксиомы, отсутствие семантических отрицательных контролей | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Группы `Core` и `Base` охватывают дефекты статической архитектуры, разрешимые по
формам отдельных когов и межмодульным графам смежных когов. Группа `Mtac`
отвечает за модально-темпоральную поверхность (нелинейная решётка времени,
контрфактические пары, сопряжения рефакторинга, наблюдатели Йонеды). Группа
`CveAh` принудительно обеспечивает правила раскрытия и артикуляции CVE
(объявленные `Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`SelfReferenceWitness`, а также гигиена жизненного цикла `[I]` / `[H]` / `[✗]`).
Группа `ProofHonesty` защищает от пустых спецификаций, неотслеживаемых допущений
и нефальсифицируемых заявлений верификации.

## 2. Каталог в кратком обзоре {#2-the-catalog-at-a-glance}

| Код | Имя | Группа | Чем вызывается |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | тело использует возможность, не объявленную в заданном `requires` |
| AP-002 | CapabilityLeak | core | линейная / аффинная возможность передана за пределы объявленной области видимости |
| AP-003 | DependencyCycle | core | граф `composes_with` содержит цикл |
| AP-004 | TierMixing | core | ког уровня N вызывает несовместимый ког уровня M без моста |
| AP-005 | FoundationDrift | core | композиция когов с несовместимыми фундаментами без моста |
| AP-006 | RegisterMixing | core | доказательство / разрядка цитирует запрещённый регистр |
| AP-007 | TxStraddling | core | аффинная транзакция пересекает границу `await` без области видимости |
| AP-008 | ResourceStraddling | core | линейный ресурс (дескриптор файла, соединение с БД) переживает свою область видимости |
| AP-009 | LifecycleRegression | core | прямое цитирование деградирует к строго более низкому рангу жизненного цикла |
| AP-010 | CveIncomplete | core | ког в строгом режиме или со статусом `Lifecycle.Theorem` без одной из осей замыкания CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | ког объявляет `MsfsStratum.LAbs` (нарушение AFN-T α) |
| AP-012 | InvariantViolation | ontology | объявленный в `preserves` инвариант `BoundaryInvariant` не соблюдается |
| AP-013 | DanglingMessageType | ontology | межмодульный тип сообщения не объявлен в `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | сетевая граница без `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | функция `@deterministic` вызывает недетерминированные примитивы |
| AP-016 | CapabilityDuplication | ontology | линейная (`@quantity(1)`) возможность потреблена более одного раза |
| AP-017 | OrphanCapability | ontology | релевантная возможность объявлена в `requires`, но нигде не задействована |
| AP-018 | MissingHandoff | ontology | смежный ког из `composes_with` требует возможность, отсутствующую в `exposes` |
| AP-019 | FoundationDowngrade | ontology | сильный фундамент понижен до более слабого без моста |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` использована после истечения объявленного TTL |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` объявлена для недолговечной операции |
| AP-022 | CapabilityLaundering | ontology | многошаговая цепочка эскалации привилегий (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | объявленный фундамент противоречит цитируемому корпусу `@framework` |
| AP-024 | TransitiveLifecycleRegression | ontology | многошаговое транзитивное цитирование достигает более низкого ранга жизненного цикла |
| AP-025 | DeclarationDrift | ontology | объявленная форма `@arch_module` расходится с выведенной (или некорректный формат `consumes`) |
| AP-026 | FoundationContentMismatch | ontology | тело кода использует конструкции из чужого фундамента без моста |
| AP-027 | TemporalInconsistency | mtac | фундамент дрейфует между выбранными точками времени |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` опускает `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | рефакторинг объявлен без обратного сопряжённого аналога |
| AP-030 | UniversalPropertyViolation | mtac | утверждение о единственности универсального свойства без `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | объявленный `ArchEvolution` имеет пустой триггер или триггер `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | рефакторинг изменяет проекцию канонического наблюдателя или пропускает канонических наблюдателей |
| AP-033 | RetractedCitationUse | cve-ah | активный ког цитирует отозванный артефакт `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | ког `[H]` `Lifecycle.Hypothesis` без `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | интерпретация `[I]` `Lifecycle.Interpretation` в строгом режиме или зрелом корпусе |
| AP-036 | ObserverImpersonation | cve-ah | роль наблюдателя не совпадает с регистром утверждения в тексте хроники |
| AP-037 | BoundlessAudit | cve-ah | ког в строгом режиме без объявленного критерия завершения `Purpose` |
| AP-038 | ImplicitSubstrate | cve-ah | строгий ког `[T]` `Lifecycle.Theorem` без объявленного `CognitiveSubstrate` |
| AP-039 | AnchoringOverextension | cve-ah | ког `[T]` под не-CHL фундаментом без объявленного `FormalAnchoring` |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | самореферентная `Shape` без объявленного `SelfReferenceWitness` |
| AP-041 | VacuousContract | proof-honesty | контракт, теорема или аксиома пусты (`ensures true`), повторяют посылку (`requires == ensures`) или имеют невыполнимые предпосылки |
| AP-042 | SilentAdmitLeak | proof-honesty | цель доказательства закрыта через `admit` / `sorry` без фиксации неполноты доказательства |
| AP-043 | BareBoolWitnessField | proof-honesty | голое поле свидетельства типа `Bool` используется вместо проверенного ядром терма доказательства |
| AP-044 | MissingNonVacuityWitness | proof-honesty | спецификация или шлюз верификации не содержат свидетельства выполнимости (непустоты) |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | несертифицированная встроенная функция, интринсик или аксиома заявлены как авторитет доказательства без воспроизведения в ядре |
| AP-046 | MissingNegativeControl | proof-honesty | заявление верификации или набор тестов не содержат семантического отрицательного контроля, доказывающего фальсифицируемость |

## Группа честности доказательств и защиты от манипуляции метриками (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Паттерны `AP-041` .. `AP-046` принудительно обеспечивают честность машинной
верификации для спецификаций, термов доказательств и шлюзов верификации. Все
шесть срабатывают с серьёзностью `Error` во время анализа `arch-check` /
`ats_v_phase` (см. также
[Аудит честности доказательств](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Группа:** proof-honesty

**Предикат.** `DiagnosticContext.vacuous_contracts.is_empty()`. Отмечает
контракты, теоремы или аксиомы, чьё постусловие тривиально истинно
(`ensures true`, `x == x`, `x - x == 0`), повторяет собственное предусловие
(`requires == ensures`) или принимает невыполнимое предусловие
(`requires false`, `P && !P`).

**Исправление.** Замените пустые условия содержательной спецификацией,
связывающей входные данные, предсостояние и выходные данные, и проверьте
выполнимость предусловия.

### AP-042 — SilentAdmitLeak {#ap-042}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Группа:** proof-honesty

**Предикат.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Отмечает
обязательства доказательства, закрытые через `admit` или `sorry` без фиксации
неполноты доказательства в результате верификации или на поверхности аудита.

**Исправление.** Завершите тело доказательства без `admit`/`sorry` или убедитесь,
что вычислитель запускается с `allow_admits = false` и явно фиксирует
незавершённые цели.

### AP-043 — BareBoolWitnessField {#ap-043}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Группа:** proof-honesty

**Предикат.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`. Отмечает
структуры свидетельств доказательств или категориальных свидетельств, несущие
непроверенные флаги `Bool` (например, `has_universal_property: Bool`) вместо
верифицированных ядром термов доказательств.

**Исправление.** Замените голые булевы поля свидетельств типизированным термом
доказательства, проверяемым ядром, или явно классифицируйте модуль как
`verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Группа:** proof-honesty

**Предикат.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Отмечает спецификации, предусловия или шлюзы верификации, у которых отсутствует
свидетельство непустоты, демонстрирующее совместную выполнимость их предпосылок.

**Исправление.** Предоставьте конкретную модель или свидетельство выполнимости,
показывающее, что указанные предусловия допускают хотя бы один допустимый
экземпляр.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Группа:** proof-honesty

**Предикат.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Отмечает встроенные функции, интринсики ядра или аксиомы фреймворка, на которые
опираются как на авторитет доказательства без привязанной к утверждению
верификации или воспроизведения в ядре.

**Исправление.** Воспроизведите терм доказательства через
`verum_kernel::verify_full` или явно зафиксируйте зависимость как
неверифицированное цитирование вместо
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Группа:** proof-honesty

**Предикат.** `DiagnosticContext.missing_negative_controls.is_empty()`. Отмечает
заявления верификации, проверяющие функции антипаттернов или наборы тестов, у
которых отсутствует семантический отрицательный контроль, доказывающий
отклонение некорректных или пустых входных данных.

**Исправление.** Сопроводите положительные контроли фальсифицирующим тестом-
контрпримером, проверяющим, что проверяющая функция отклоняет некорректный или
пустой вход.

## 3. Анатомия антипаттерна {#3-the-anatomy-of-an-anti-pattern}

Каждая запись в каталоге имеет идентичную структуру. Каждый паттерн представляет
собой предикат уровня типов-уточнений, а каждая диагностика — структурированный
контрпример.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [канонический рецепт исправления]                   │
│                                                                   │
│  Probe:       минимальный синтетический контрпример Shape + ctx   │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Три свойства являются опорными:

1. **Код RFC стабилен.** `ATS-V-AP-001` всегда идентифицирует
   `CapabilityEscalation`. Инструменты, потребляющие отчёты аудита, могут
   полагаться на этот код как на постоянный идентификатор.
2. **Предикат опубликован.** Каждая проверка, вызываемая из
   `check_all_anti_patterns`, отображается на зарегистрированную запись в
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **У каждого паттерна есть исполняемая проба.** Модуль
   `verum_kernel::arch_probe` связывает каждый код как с нарушающим контрпримером
   (положительный контроль), так и с чистой базовой формой по умолчанию
   (отрицательный контроль), предотвращая тихое удаление проверки или её
   неизбирательное срабатывание.

## 4. Уровни серьёзности {#4-severity-levels}

`Severity` определяет три уровня диагностики:

- **Error (ошибка)** — жёсткое нарушение, сообщаемое как ошибка компилятора или
  аудита.
- **Warning (предупреждение)** — неблокирующая диагностика, выводимая
  компилятором и `verum audit`. Используется для повышений в мягком режиме
  (`AP-001`, `AP-034`, `AP-039`, `AP-040` при `strict: false`) и
  рекомендательных проверок (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`,
  `AP-031`).
- **Hint (подсказка)** — определена в `Severity` для предложений низкого
  приоритета (`Error | Warning | Hint`).

Выбор серьёзности закодирован в каждой функции `check_*` в
`verum_kernel::arch_anti_pattern`. Четыре проверки (`AP-001`, `AP-034`, `AP-039`,
`AP-040`) повышаются с `Warning` до `Error`, когда задано
`@arch_module(strict: true)`. Паттерн `AP-010` (`CveIncomplete`) дополнительно
классифицируется как незакрытое обязательство через
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
обычная компиляция отображает его как предупреждение с тем же стабильным кодом,
чтобы накопившийся долг доказательств не вызывал каскадных сбоев в зависимых
модулях, тогда как `verum arch check --strict` и `verum audit` трактуют его как
критическую ошибку.

## 5. Фазы {#5-phases}

Паттерны срабатывают в трёх фазах архитектурной проверки:

- **arch-check** — во время `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, вызываемой после разбора каждого
  модуля через `on_module_parsed` и до генерации/исполнения кода), поочерёдно
  для каждого кога. Здесь срабатывают базовые проверки возможностей и CVE,
  проверки онтологии, локальные проверки CVE-AH и проверки честности доказательств.
- **post-arch** — при обходе межмодульного реестра смежных когов и транзитивного
  графа зависимостей (`AP-003`, `AP-005`, `AP-009`, `AP-012`, `AP-018`, `AP-019`,
  `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — во время аудита, когда `verum audit --bundle` проверяет
  общепроектные модально-темпоральные входные данные (`AP-027` .. `AP-032` через
  поля `verum_kernel::arch_anti_pattern::DiagnosticContext`:
  `temporal_samples`, `counterfactual_pairs`, `refactorings_without_adjoint`,
  `claimed_universal_property`, `declared_evolutions` и `yoneda_observer_diff`).

## 6. Явные мосты и свидетельства (без скрытых подавлений) {#6-suppressions-and-exceptions}

В ATS-V нет глобального флага подавления и нет обходного пути вроде
`@allow(...)`; архитектурные дефекты остаются наблюдаемыми в выводе
компилятора и аудита. Там, где пересечение или структурный паттерн является
намеренным, автор объявляет соответствующий типизированный мост или
свидетельство вместо заглушения диагностики:

- **Межфундаментная композиция** (`AP-005`, `AP-019`, `AP-023`, `AP-026`) —
  объявите мост через `@framework(bridge_corpus, ...)` или
  `@arch_corpus(foundation_bridges: [...])`.
- **Межуровневые вызовы** (`AP-004`) — объявите
  `@bridge_tier(from: Tier.X, to: Tier.Y)` или перечислите допустимые уровни в
  `at_tier: Tier.MultiTier([...])`.
- **Намеренная самореференция** (`AP-040`) — предоставьте
  `SelfReferenceWitness` внутри
  `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Постепенное внедрение** — опустите `strict: true`, пока приводите ког в
  соответствие требованиям, чтобы проверки с повышением в строгом режиме
  (`AP-001`, `AP-034`, `AP-039`, `AP-040`) выдавали предупреждения, а не ошибки.

## 7. Рост каталога {#7-catalog-growth}

Каталог дополняется только в конец (append-only):

- Новые паттерны добавляются со следующим неиспользованным кодом RFC
  (`ATS-V-AP-NNN`).
- Существующие коды никогда не переиспользуются; удаление или признание паттерна
  устаревшим требует цикла устаревания длительностью не менее двух минорных
  выпусков.
- Добавление кода требует обновления
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, его функции `check_*`, его
  пробы в `verum_kernel::arch_probe`, файла `core/architecture/anti_patterns.vr`
  и межстороннего теста согласованности
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` в одном наборе изменений.

## 8. Шлюз аудита {#8-the-audit-gate}

Команда `verum audit --arch-discharges` запускает интринсики разрядки ядра
ATS-V, перечисляет
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` и записывает
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Передайте `--format json`, чтобы вывести JSON-отчёт непосредственно в stdout.
Команда завершается с ненулевым кодом выхода, если любой из перечисленных
интринсиков ядра не удаётся выполнить.

## 9. Серьёзность по умолчанию в кратком обзоре {#9-default-severity-at-a-glance}

В режиме `strict: true` 46 функций `check_*` в
`crates/verum_kernel/src/arch_anti_pattern.rs` распределяются следующим образом:

| Серьёзность | Количество | Паттерны |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, за исключением некорректных `consumes` по AT-5, которые выдают `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` определена в перечислении; ни одна из 46 проверок по умолчанию не выдаёт `Hint` |

При `strict: false` четыре ошибки строгого режима (`AP-001`, `AP-034`, `AP-039`,
`AP-040`) смягчаются до `Warning`, а `AP-010` (`CveIncomplete`) срабатывает
только тогда, когда `lifecycle` равен `Lifecycle.Theorem(...)` (через проверку
закрытия AT-2).

## 10. Поверхность на стороне Verum {#10-verum-side-surface}

Каталог из 46 паттернов представлен на стороне Verum в виде полноправного
типа-суммы в `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... ещё 43 варианта
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // все 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // фиксация: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Коги на Verum могут перебирать `anti_pattern_full_roster()` для построения
обходов времени выполнения. Размер списка зафиксирован в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) и исполняемыми пробами в
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` отвергает любую
запись списка, которую невозможно фальсифицировать).

Сопутствующие типы:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` несёт полезную нагрузку для двойной аудитории — как
человекочитаемое объяснение, так и машиночитаемый код RFC, — выдаваемую фазой
ATS-V в виде структурированной диагностики компилятора.

## 11. Статус реализации {#11-implementation-status}

Каждый код в каноническом списке из 46 паттернов имеет соответствующую
реализацию `pub fn check_*` в `crates/verum_kernel/src/arch_anti_pattern.rs`:

| Код AP | Функция проверки | Группа |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Каждая проверка возвращает `Option<AntiPatternViolation>` — `None` означает, что
предикат выполняется (нарушений нет), а `Some(v)` содержит структурированную
диагностику. Функция `check_all_anti_patterns` запускает все 46 проверок плюс
четыре проверки закрытия состязательных угроз и агрегирует нарушения. Тест
согласованности
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
проверяет, что каждый вариант в `AntiPatternCode` имеет соответствующую
реализацию `pub fn check_*`.

## 12. Как паттерн подтверждается (discharged) {#12-how-a-pattern-is-discharged}

Ссылка `@kernel_discharge("kernel_arch_…")` вызывает пробу ядра для этого
паттерна в `verum_kernel::arch_probe`. Ядро выполняет канонический контрпример
паттерна против живого драйвера `check_all_anti_patterns` с обоими контролями:

- нарушающий контрпример должен быть зарегистрирован с кодом этого паттерна,
  поэтому удалённая, неподключённая или пустая проверка завершается отказом
  (`CheckerSilent`);
- чистая базовая форма
  (`verum_kernel::arch::Shape::default_for_unannotated()` с пустым
  `verum_kernel::arch_anti_pattern::DiagnosticContext`) должна оставаться
  безмолвной, поэтому проверка, срабатывающая без разбора, завершается отказом
  (`CheckerIndiscriminate`).

Таким образом, все 46 паттернов являются раздельно фальсифицируемыми
диагностическими пробами. Вердикт различает *вычисленные* диагностические
проверки и формальное воспроизведение доказательств — см.
[честность доказательств](/ru/docs/verification/proof-honesty#evidence-not-just-a-count)
о том, как фиксируются и аудируются виды свидетельств.

### Аксиомы закрытия состязательных угроз {#adversarial-closure-axioms}

Помимо 46 декларативных паттернов, `core.architecture.anti_patterns` объявляет
аксиомы разрядки ядра, закрывающие известные векторы атак на декларативную
поверхность:

- `kernel_arch_capability_ontology_check` (AT-1) — валидация реестра для
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)` требует
  полного замыкания CVE независимо от `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — вердикты
  эквивалентности по Йонеде должны охватывать всех пять канонических
  наблюдателей.
- `kernel_arch_consumes_format_check` (AT-5) — записи `consumes` должны
  соответствовать формату `<resource>/<positive_int> <unit>`.

Группа артикуляционной гигиены CVE (`AP-033` .. `AP-040`) предоставляет
отдельные конечные точки разрядки: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` и
`kernel_arch_self_reference_check`.

Анализ векторов атак см. в разделе
[состязательное моделирование угроз](../red-team.md).

## 13. Перекрёстные ссылки {#13-cross-references}

- [Ядро возможностей и композиции (AP-001 .. AP-010)](./classical.md)
- [Онтология границ / жизненного цикла / возможностей + гигиена артикуляции CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Модально-темпоральные антипаттерны (AP-027 .. AP-032)](./mtac.md)
- [Полный индекс паттернов (AP-001 .. AP-046)](./coherence.md)
- [Аудит честности доказательств](../../verification/proof-honesty.md) —
  синтаксический аудит тел доказательств и классификация свидетельств.
- [Протокол аудита](../audit-protocol.md) — запуск шлюзов.
- [Состязательное моделирование угроз](../red-team.md) — векторы атак и аксиомы
  их закрытия.
- [Поверхность операционализации](../operationalisation.md) — каталог
  вспомогательных функций над чистыми данными, включая перечислимую поверхность
  антипаттернов.
- [Межсторонние тесты фиксации](../cross-side-pin.md) — дисциплина согласования
  ядра и Verum, фиксирующая список из 46 паттернов.
- [Три ортогональные оси](../orthogonality.md) — почему `AP-001` отлавливает
  иной класс дефектов, чем система вычислительных свойств.
