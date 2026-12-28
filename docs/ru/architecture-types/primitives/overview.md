---
sidebar_position: 1
title: "Восемь архитектурных примитивов"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — восемь нативных примитивов Verum, на которых строится ATS-V."
slug: "/ru/docs/architecture-types/primitives"
locale: "ru"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Архитектурные примитивы {#the-architectural-primitives}

Архитектурная система типов Verum (ATS-V) не заимствует чужих
концепций. Каждое архитектурное утверждение — возможность, граница,
жизненный цикл, дисциплина композиции — выражается в *существующем
синтаксисе Verum*: вариантах, записях, атрибутах, протоколах.
Перечисленные ниже примитивы образуют канонический словарь.

Первые восемь (примитивы уровня cog) описывают архитектурное
намерение отдельного cog. Девятый (CVE) определяет способ, которым
cog удостоверяет свою конструктивную / верифицируемую / исполняемую
разрядку (Constructive / Verifiable / Executable). Десятый (Corpus)
охватывает межкомпонентные свойства, которые ни один cog не может
удостоверить в одиночку.

Эта страница представляет собой обзорную экскурсию. У каждого примитива
есть отдельный подробный документ, ссылка на который дана в таблице;
читателям, впервые знакомящимся с ATS-V, рекомендуется прочитать эту
страницу по порядку, а затем переходить к подробным разборам по мере
их появления в собственной работе.

## 1. Краткий обзор примитивов {#1-the-primitives-at-a-glance}

### Примитивы уровня cog {#per-cog-primitives}

| № | Примитив | Поверхность Verum | На какой вопрос отвечает | Подробнее |
|---|----------|-------------------|--------------------------|-----------|
| 1 | **Capability** | `type Capability is …` (вариант) | Что этому cog разрешено *делать*? | [подробнее](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (запись) | Что пересекает границу cog и каким образом? | [подробнее](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | С какими смежными cog компонуется данный cog? | [подробнее](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (вариант) | На какой стадии CVE находится этот артефакт? | [подробнее](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (вариант) | Какой метатеоретический профиль несёт корпус доказательств? | [подробнее](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (вариант) | Где исполняется этот код? | [подробнее](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (вариант) | Какую страту логической допустимости он занимает? | [подробнее](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (в ядре `Shape`) | Агрегатный носитель — `ModuleShape` *и есть* архитектурный отпечаток. | [подробнее](./shape.md) |

### Примитив аттестации разрядки {#discharge-attestation-primitive}

| № | Примитив | Поверхность Verum | На какой вопрос отвечает | Подробнее |
|---|----------|-------------------|--------------------------|-----------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Как cog удостоверяет свою конструктивную / верифицируемую / исполняемую разрядку? | [подробнее](./cve.md) |

### Межкомпонентный примитив {#cross-cog-primitive}

| № | Примитив | Поверхность Verum | На какой вопрос отвечает | Подробнее |
|---|----------|-------------------|--------------------------|-----------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Как выглядит *весь граф cog-компонентов* целиком? | [подробнее](./corpus.md) |

## 2. Агрегат — `Shape` {#2-the-aggregate-shape}

Каждый cog объявляет своё архитектурное намерение с помощью атрибута
`@arch_module(...)`. Компилятор считывает этот атрибут в носитель
ядра `verum_kernel::arch::Shape`, зеркально отражённый в стандартной
библиотеке как `core.architecture.types.ModuleShape` — запись из 13
полей, объединяющую примитивы уровня cog, флаги явного задания полей
возможностей, тройку замыкания CVE, опциональные объявления CVE и
флаг строгости:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` — это архитектурный тип cog. Два cog с совместимыми
формами компонуются напрямую по `A ⊗ B`; cog с несовпадающими
основаниями или уровнями исполнения требуют явного моста (см.
[Composition](./composition.md)).

## 3. Как `@arch_module` отображается на `Shape` {#3-how-archmodule-reads-onto-shape}

Аннотация принимает именованные аргументы в любом порядке — каждое поле
опционально в мягком режиме и получает значение по умолчанию из
`shape_default_for_unannotated()`. Минимальная аннотация выглядит так:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…она порождает форму с опущенными ограничениями `exposes` / `requires`
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc`
(значение по умолчанию), `MsfsStratum.LFnd`, `strict: false` и
`declarations: Maybe.None`.

Полное объявление `Theorem` в строгом режиме задаёт замыкание CVE и
`ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

Компилятор валидирует каждое поле по отдельности на этапе разбора, а
затем сверяет форму с телом cog и реестром смежных модулей. Объявление
в `requires` возможности, которую тело не использует, является
консервативным (выводится как `dead_rights` в `verum arch query`, когда
граф вызовов замкнут, или вызывает предупреждение `AP-017 OrphanCapability`
для релевантных возможностей); обратная ситуация — когда тело использует
распознанную возможность за пределами явно заданного списка `requires` —
является [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Дисциплина «никакой новой грамматики» {#4-the-discipline-of-no-new-grammar}

Каждый примитив использует одну из трёх уже существующих грамматических
форм Verum:

- **Типы-варианты** (`type X is A | B(T) | …`) несут перечисления:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding` и др.
- **Типы-записи** (`type X is { … }`) несут агрегаты: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Атрибуты** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) несут аннотации, прикрепляемые к
  объявлениям.

Нет ключевого слова `architecture`. Нет ключевого слова `capability`.
Нет особой формы объявления `module …` для архитектурных cog. Эта
дисциплина *строга*: расширение, требующее нового правила грамматики,
стало бы свидетельством того, что примитив не относится к каноническому
набору.

Такой подход даёт три преимущества:

1. **Повторное использование инструментария.** LSP, форматтер, парсер,
   проверщик типов и раскрыватель макросов работают с кодом ATS-V без
   единого специального правила грамматики.
2. **Эргономика миграции.** Кодовая база может внедрять ATS-V
   инкрементально — аннотируя по одному cog за раз — без «дней флага»,
   без разветвления версий парсера и без обновления языкового сервера.
3. **Самоприменение.** Собственный cog ATS-V `core.architecture.types`
   аннотирован с помощью `@arch_module(...)`. Тот же проверщик типов,
   который проверяет прикладной код, проверяет и собственные примитивы
   ATS-V. Привилегированного обходного пути не существует.

## 5. Чтение примитивов без предварительного контекста {#5-reading-primitives-without-context}

Подробная страница каждого примитива самодостаточна. Вы можете прочитать
[Capability](./capability.md), не читая предварительно
[Boundary](./boundary.md). Все перекрёстные ссылки внутри подробных
разборов указывают на другие документы этого раздела и на связанные типы
стандартной библиотеки `core/` — никогда на внутренние спецификации.

Читатель, впервые знакомящийся с системой без предварительного опыта
архитектурной типизации, получит наибольшую пользу, читая в таком порядке:

1. **[Lifecycle](./lifecycle.md)** — семисимвольная таксономия CVE.
   `Lifecycle` — самый простой примитив, который чаще всего встречается
   при ревью кода.
2. **[Capability](./capability.md)** — «разрешение» первого класса.
   Возможности являются единицей архитектурных полномочий и сохраняются
   при композиции.
3. **[Shape](./shape.md)** — агрегатный носитель. Как только `Lifecycle`
   и `Capability` станут привычными, остальные поля `ModuleShape`
   читаются легко.
4. **[Foundation](./foundation.md)** — метатеоретический профиль.
   Особенно важен для команд, комбинирующих разные корпуса доказательств.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — размещение
   исполнения и позиционирование по логической допустимости. Большинство
   cog используют значения по умолчанию (`MultiTier([Interp, Aot])` или
   `Aot`, `LFnd`); эти примитивы наиболее значимы для межуровневых
   мостов и стратификации корпусов доказательств.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   дисциплина межмодульного трафика. Большинство cog обходятся разумными
   значениями по умолчанию; эти примитивы становятся несущими в
   многомодульных проектах.

## 6. Дисциплина на примере {#6-the-discipline-by-example}

Небольшой разобранный пример показывает, как примитивы сцепляются друг с
другом. Рассмотрим cog расчётов по платежам, чьё архитектурное намерение
таково:

- Артефакт класса *Theorem* (несущий, с полным замыканием CVE и
  объявленными `Purpose` / `CognitiveSubstrate`).
- Требует чтения базы данных реестра (`ledger`), записи расчётов
  (`settlement`), исходящего gRPC к детектору мошенничества и чтения
  логгера/конфигурации, предоставляя вызывающим компонентам выше по
  потоку запись расчётов.
- Компонуется с `payment.fraud` и `payment.audit`.
- Исполняется на уровне AOT Tier 1 в основании ZFC + 2-inacc, страта `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

Фаза ATS-V читает это объявление как восемь взаимосвязанных обязательств:

1. **Lifecycle** — объявляет `[T]` Theorem; полное замыкание CVE
   обязательно (`AP-010`), а в строгом режиме требуются `Purpose`
   (`AP-037`) и `CognitiveSubstrate` (`AP-038`).
2. **Foundation** — корпус доказательств использует `ZfcTwoInacc`;
   внешние ссылки на HoTT или Cubical требуют функтора-моста (`AP-005`,
   `AP-026`).
3. **Stratum** — располагается в `LFnd`; объявление `LAbs` безусловно
   отклоняется (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — тело нацелено на AOT Tier 1; несовместимые уровни смежных
   модулей вызывают `AP-004 TierMixing` (парсер `@bridge_tier(...)`
   существует в `verum_kernel::arch_parse`, хотя `check_tier_mixing` ещё
   не обращается к `@bridge_tier` для подавления несоответствий).
5. **Capability `requires`** — фиксирует, что именно может использовать
   тело (чтение реестра, запись расчётов, исходящий gRPC, логгер,
   конфигурация). Любая распознанная возможность в теле за пределами
   `requires` вызывает `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — объявляет поверхность, предлагаемую
   компонуемым смежным модулям (`B.requires ⊆ A.exposes`, обеспечивается
   через `AP-018 MissingHandoff` в `verum_kernel::arch_composition` и
   зондах ядра; ещё не подключено в `phase_ats_v`); она не расширяет
   собственные права тела.
7. **Boundary invariants** — объявляет семантику «всё или ничего»,
   обработку с предварительной аутентификацией и соблюдение обратного
   давления (`AP-012 InvariantViolation` и `AP-014 UnauthenticatedCrossing`
   находятся в `verum_kernel::arch_anti_pattern` и проверяются через
   `arch_probe` / модульные тесты, а не заполняются сегодня при обходе
   тел в `phase_ats_v`).
8. **Composition** — объявляет исходящие рёбра к смежным модулям
   `payment.fraud` и `payment.audit` для упорядочения жизненных циклов
   смежных модулей (`AP-009` / `AP-024`) и совместимости оснований
   смежных модулей (`AP-005` / `AP-019`); обнаружение циклов (`AP-003`)
   выполняется в `verum audit --arch-corpus` по разрешённым рёбрам
   `mount` (ещё не подключено из `composes_with` в `phase_ats_v`).

Эти обязательства живут в системе типов. Фаза ATS-V выдаёт стабильные
диагностики `ATS-V-AP-NNN` для каждого нарушения наравне с обычными
ошибками типов.

## 7. Как каждый примитив связывается с остальной системой {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Примитив | Связывается с … |
|----------|-----------------|
| **Capability** | системой свойств (`PropertySet`), системой контекстов (`using [...]`), выводом возможностей на основе строк (`verum arch query`) и разделом [Три ортогональные оси](../orthogonality.md). |
| **Boundary** | сетевым кодированием (`core.encoding`), обратным давлением (`core.runtime`) и аутентификацией (`core.security`). |
| **Composition** | модульной системой (`mount`), `core.architecture.composition` и пакетными зависимостями cog (`verum package`). |
| **Lifecycle** | CVE ([семь символов](../cve/seven-symbols.md)), отчётами аудита и взрослением корпуса доказательств. |
| **Foundation** | реестром аксиом фреймворков (`verum audit --framework-axioms`), классификацией оснований (`verum audit --foundation-profiles`) и экспортом доказательств. |
| **Tier** | конвейером байткода VBC + LLVM AOT + GPU; `verum run --interp` против `--aot`. |
| **Stratum** | логической допустимостью (`AP-011`) и дисциплиной [Координаты MSFS](../../verification/msfs-coord.md). |
| **Shape** | агрегатным носителем — потребляется `verum arch check`, `verum arch query`, `verum inspect` и каждым рубежом аудита ATS-V. |

Каждая связь задокументирована внутри соответствующего подробного разбора.

## 8. Чем аннотация ATS-V *не* является {#8-what-ats-v-annotation-is-not}

Несколько уточнений, предотвращающих распространённые неверные трактовки.

- **`@arch_module(...)` — это не система прав времени исполнения.** Это
  *тип* — статическая архитектурная спецификация, проверяемая по телу и
  графу смежных модулей. Связывание зависимостей во время исполнения —
  задача [системы контекстов](../../language/context-system.md).
- **`ModuleShape` не имеет представления времени исполнения на каждый
  вызов.** Компилятор проверяет `Shape` статически во время компиляции
  с нулевыми накладными расходами на диспетчеризацию во время
  исполнения. Для аудита цепочки поставок без исходного кода бинарные
  файлы AOT встраивают доступный только для чтения JSON-манифест
  `VERUM_SHAPE_MANIFEST_v1`, читаемый через `verum inspect <binary> [--json]`.
- **Избыточное объявление `requires` консервативно и не является ошибкой
  эскалации.** *Недостаточное объявление* (тело использует `X` за
  пределами явно заданного списка `requires`) вызывает `AP-001`.
  Избыточно объявленные неиспользуемые записи отображаются как
  `dead_rights` в `verum arch query` при замкнутом графе вызовов (а
  релевантные неиспользуемые возможности выдают предупреждение через
  `AP-017`).
- **`requires: []` — не то же самое, что пропуск `requires`.** Явный
  пустой список ограничивает тело нулевым набором требуемых возможностей
  (`capability_fields.requires == true`); пропуск `requires` оставляет
  тело неограниченным (`capability_fields.requires == false`). Напротив,
  `composes_with: []` просто объявляет отсутствие исходящих смежных
  модулей композиции.

## 9. Перекрёстные ссылки {#9-cross-references}

- [Capability — возможность первого класса](./capability.md)
- [Boundary — типизированный межмодульный трафик](./boundary.md)
- [Composition — алгебра композиции cog](./composition.md)
- [Lifecycle — 7-символьная таксономия CVE](./lifecycle.md)
- [Foundation — метатеоретический профиль](./foundation.md)
- [Tier — размещение исполнения](./tier.md)
- [Stratum — страта логической допустимости](./stratum.md)
- [Shape — агрегатный носитель](./shape.md)
- [CVE — примитивы Constructive / Verifiable / Executable](./cve.md)
- [Corpus — межмодульные примитивы](./corpus.md)
- [Три ортогональные оси](../orthogonality.md) — возможность против
  свойства и контекста.
- [Обзор антипаттернов](../anti-patterns/overview.md) — сорок шесть
  канонических дефектов, обнаруживаемых ATS-V в пяти полосах
  (`AP-001`..`AP-046`).
- [Протокол аудита](../audit-protocol.md) — как запускать рубежи аудита,
  потребляющие формы `Shape`.
