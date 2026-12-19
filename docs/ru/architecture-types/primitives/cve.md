---
sidebar_position: 9
title: "CVE — примитивы Constructive / Verifiable / Executable"
description: "Уровень CVE в ATS-V: объявления Purpose с порогами K/V/E, носитель ShapeDeclarations, классификаторы CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness с FixpointClass. Каждое значение, которое cog может поместить в `declarations: ShapeDeclarations { ... }`."
slug: "/ru/docs/architecture-types/primitives/cve"
locale: "ru"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "df0aba5500f1e070"
---

# CVE — примитивы Constructive / Verifiable / Executable {#cve-constructive-verifiable-executable-primitives}

Восемь примитивов уровня отдельного cog в ATS-V ([Capability](./capability.md) … [Shape](./shape.md)) описывают, **что cog делает**. **Примитивы CVE**, описанные на этой странице, описывают, **как cog подтверждает свою разгрузку** — что, по его утверждению, конструктивно *присутствует* (Constructive), что верифицируемо *проверено* (Verifiable) и что исполнимо *демонстрируемо* (Executable).

Механизм CVE — это то, что превращает архитектурное намерение в проверяемое аудитом обязательство. Cog, объявляющий `lifecycle: Theorem("v1.0")`, делает заявление; его `Purpose` вместе с `ShapeDeclarations` фиксируют, какой именно порог разгрузки K / V / E подкрепляет это заявление.

Эта страница является **входной точкой по примитивам** для CVE — здесь собраны все варианты, умные конструкторы и лестницы порогов. Более глубокое концептуальное описание (семисимвольную таксономию `Lifecycle`, семиуровневый протокол аудита, трёхосевое замыкание CVE) см. в подкаталоге [`cve/`](../cve/overview.md).

## 1. Носитель — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Каждое объявление `@arch_module(...)` может включать поле верхнего уровня `declarations: ShapeDeclarations { ... }`. Запись носителя:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Все пять полей имеют тип `Maybe<...>` — каждое объявление CVE является **опциональным**. Cog на ранних стадиях жизненного цикла (`Hypothesis`, `Postulate`) могут не объявлять ни одного из них; cog на уровне `Theorem` обычно объявляют как минимум `purpose` и `substrate`. Аудиторский шлюз (audit gate) трактует отсутствие объявлений как сигнал понижения по оси K (отсутствие `purpose` → ось K по умолчанию устанавливается в `ReferenceImplBounded`).

Пять полей — пять различных аспектов:

| Поле | На какой вопрос отвечает |
|---|---|
| `purpose`        | Какова роль этого cog и каким минимальным порогам K/V/E он обязуется соответствовать? |
| `substrate`      | Какой когнитивный стиль объяснения принимает cog — аналитический / реляционный / деятельностный / передающий традицию? |
| `anchoring`      | Какой формальный математический аппарат подкрепляет доказательства — Карри — Ховард? Автоматы? Теория управления? Распределённые протоколы? |
| `e_sense`        | Какой смысл слова «исполнимый» применим — структурно готов, исполняется в данный момент или задокументирован постфактум? |
| `self_reference` | Если cog самореферентен, какой оператор неподвижной точки именует замыкание и какая каноническая теорема о неподвижной точке (Банаха / Тарского / Адамека) его разгружает? |

## 2. `Purpose` — роль и пороги K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` — это **декларативный контракт** cog с аудиторским шлюзом. Поле `role` представляет собой человекочитаемое описание («OCSP client end-to-end: request encode + HTTP fetch + signature verify + freshness check»), а три поля порогов утверждают: «аудиторский шлюз может считать, что этот cog соблюдает как минимум указанные уровни K/V/E».

### 2.1 Ось K — Constructive (конструктивность) {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // явный конструктивный артефакт доказательства
    | TypedSchema            // типизированная поверхность, но доказательство вынесено вовне
    | ReferenceImplBounded;  // эталонная реализация служит свидетельством
```

Прочтение: насколько *конструктивно представлен* артефакт?

| Порог K | Прочтение | Типичное применение |
|---|---|---|
| `FullWitness`            | Полное конструктивное доказательство или исполнимое свидетельство поставляется вместе с cog. | Cog уровня `Theorem` с формальными доказательствами |
| `TypedSchema`            | Интерфейс полностью типизирован, но конструктивное доказательство находится вне cog (например, в соседнем артефакте `verification/`). | Большинство промышленных cog стандартной библиотеки |
| `ReferenceImplBounded`   | В роли свидетельства выступает эталонная реализация (возможно, частичная); могут существовать отклоняющиеся реализации. | Cog на ранних стадиях, исследовательская работа |

### 2.2 Ось V — Verifiable (верифицируемость) {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Прочтение: какими средствами *верифицируется* cog?

| Порог V | Прочтение | Типичное применение |
|---|---|---|
| `FullFormalProof`     | Утверждения cog разгружает машинно-проверенный артефакт доказательства (Lean / Coq / Isabelle). | Криптографические примитивы, корректность ядра |
| `TypecheckPlusTests`  | Авторитетом верификации выступают проверщик типов Verum плюс набор тестов. | Большинство cog стандартной библиотеки |
| `NamedCertification`  | Аудит cog проведён внешним сертифицирующим органом (FIPS, Common Criteria). | Примитивы уровня соответствия нормативным требованиям |

### 2.3 Ось E — Executable (исполнимость) {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Прочтение: в каком смысле cog *исполним*?

| Порог E | Прочтение | Типичное применение |
|---|---|---|
| `StructurallyReady`  | Cog компилируется чисто и его типы разрешаются, но он ещё не развёрнут в промышленной среде. | Новые cog, библиотечный код |
| `DeployedInOneEnv`   | Cog был развёрнут как минимум в одной промышленной среде. | Проверенный в эксплуатации промышленный код |
| `FunctorialOnly`     | Cog существует только как категорный функтор; семантика исполнения не заявляется. | Чисто теоретические cog в `verification/` |

### 2.4 Композиция трёх порогов {#2-4-composing-the-three-thresholds}

Вместе три порога образуют **тройку (K, V, E)**, которую аудиторский шлюз сопоставляет с фактическим состоянием разгрузки cog. Cog, объявляющий `Purpose { k_min: FullWitness, v_min: FullFormalProof, e_min: DeployedInOneEnv }`, берёт на себя самое строгое обязательство — аудиторский шлюз отметит его нарушением, если фактическая разгрузка окажется ниже хотя бы одного порога.

Типовые комбинации:

| Разновидность cog | Типичная тройка (K, V, E) |
|---|---|
| Промышленный cog стандартной библиотеки | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Проверенный в бою cog стандартной библиотеки | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Криптографический примитив | `(FullWitness, FullFormalProof, DeployedInOneEnv)` |
| Чисто теоретический cog | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Исследовательский cog | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — стиль объяснения {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Четыре канонических субстрата. Это не субъективная философия — это *подсказка по восприятию* для пакета аудита (audit-bundle) и IDE: cog, объявляющий `substrate: ActionCentric`, просит аудитора сосредоточиться на его наблюдаемом поведении, а не на внутренней онтологии; cog, объявляющий `substrate: AnalyticDecompositional`, запрашивает структурный разбор своих частей.

| Субстрат | Прочтение | Фокус аудита |
|---|---|---|
| `AnalyticDecompositional` | «Понять это через разложение на части.» | Структура типов, дисциплина декомпозиции |
| `HolisticRelational`      | «Понять это через чтение отношений между элементами.» | Межмодульная композиция, согласованность наблюдателей |
| `ActionCentric`           | «Понять это через то, что оно делает.» | Дисциплина возможностей, поведение во время выполнения |
| `TraditionTransmitting`   | «Понять это через чтение того, на что оно ссылается.» | Дисциплина цитирования, соответствие фреймворку |

Вспомогательная функция по умолчанию:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

…отражает склонность Verum к чтению типизированной поверхности в первую очередь через декомпозицию.

## 4. `FormalAnchoring` — теоретико-доказательная основа {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | ProcessAlgebra
    | CustomAnchoring(Text);
```

Семь канонических привязок (`anchoring`). Каждая именует формальный аппарат, на который опираются утверждения верификации cog. Аудитор использует её для выбора подходящей дисциплины проверки доказательств.

| Привязка | Аппарат |
|---|---|
| `CurryHowardLawvere`  | Соответствие Карри — Ховарда + универсальные конструкции Ловера — канонический субстрат Verum |
| `AutomataTheory`      | Конечные автоматы / автоматы с магазинной памятью / машины Тьюринга |
| `ControlTheory`       | Устойчивость, управляемость, наблюдаемость |
| `DistributedProtocols` | Кворум, консенсус, полный порядок, византийская отказоустойчивость |
| `FunctionalSystems`   | Лямбда-исчисление, теория типов, теория монад |
| `ProcessAlgebra`      | π-исчисление, CSP, CCS — приоритет параллелизма |
| `CustomAnchoring(...)`| Аварийный выход с указанием ссылки на источник |

Значение по умолчанию:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

## 5. `ExecutabilitySense` — что значит «исполнимый» {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Три смысла. Это более детализированный компаньон порога E из `Purpose`: порог утверждает «как минимум `DeployedInOneEnv`», а `ExecutabilitySense` уточняет: «и именно в том смысле *исполнимости*, в котором этот cog подразумевает …».

| Смысл | Прочтение |
|---|---|
| `StructuralReadiness`  | Cog *структурно* готов к исполнению — типы разрешаются, зависимости удовлетворены. Каноническое значение по умолчанию. |
| `CurrentExecution`     | Cog *исполняется в данный момент* в промышленной среде на момент объявления. |
| `PostFactumChronicle`  | Cog *исполнялся* в прошлом; текущее объявление представляет собой хронику того предшествующего запуска. |

Вспомогательная функция `executability_sense_is_canonical_e(s) -> Bool` возвращает `true` только для `StructuralReadiness` — ядро трактует каноническую ось E именно как *структурную готовность*, а не как физическое присутствие во время выполнения. Утверждение `CurrentExecution` проверяемо лишь слабо (снимок `verum run` в конкретный момент времени), а `PostFactumChronicle` носит чисто описательный характер.

## 6. `SelfReferenceWitness` — разгрузка неподвижной точки {#6-selfreferencewitness-fixed-point-discharge}

Когда cog *ссылается на самого себя* в своём функциональном обязательстве (реестр, публикующий сам реестр; пакет аудита, проверяющий сам пакет аудита), cog обязан объявить оператор неподвижной точки и каноническую теорему, разгружающую рекурсию. Свидетельство:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Три подклассификатора — тройка универсального свойства любой теоремы о неподвижной точке:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

### 6.1 Три канонические теоремы {#6-1-the-three-canonical-theorems}

| Категория | Эндоморфизм | Теорема | Когда использовать |
|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | Рекурсия является сжимающим отображением в некоторой метрике (большинство инженерных рекурсий: каждая итерация сходится) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | Рекурсия монотонна в решёточном порядке (логические рекурсии: наименьшая / наибольшая неподвижная точка) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | Рекурсия является непрерывным функтором на кополной категории (алгебраические типы данных как начальные алгебры) |

Когда cog поставляет `self_reference: Some(witness)`, аудиторский шлюз верифицирует, что указанная теорема действительно применима к указанному оператору. Например, самопубликующееся замыкание реестра («`registry.publish(registry-cog)` пересобирает `registry-cog`») должно объявлять `FixpointClass { CompleteMetricSpace, Contracting, Banach }`, поскольку монотонность semver делает каждую перепубликацию сжатием — версии растут только вперёд.

### 6.2 Несамореферентные cog {#6-2-non-self-referential-cogs}

Несамореферентные cog оставляют `self_reference: None`. Это обычный случай. Антипаттерн `AP-040 SelfReferenceWithoutOperator` срабатывает тогда, когда cog *неявно* ссылается на себя (`composes_with` транзитивно достигает его самого или захватывает его собственную поверхность публикации), не предоставив свидетельства.

## 7. `CveAxisMode` — флаг присутствия по оси {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

Используется в выводе пакета аудита для сводки статуса разгрузки каждого cog: по каждой из осей K / V / E сообщается, разгружена ли она положительно (`Positive`), частично (`Partial`) или отсутствует (`Absent`). Аудиторский шлюз считывает три значения `CveAxisMode` для каждого cog и применяет лестницу порогов из объявленного этим cog `Purpose`.

## 8. `CveClosure` — запись двойной формы {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Форма разгрузки для трёх осей CVE. Каждое поле несёт цитирование (ссылку на подтверждение), подкрепляющее соответствующую ось:

| Поле | Что содержит |
|---|---|
| `constructive`          | Ссылка на конструктивное свидетельство (например, путь к артефакту доказательства) |
| `verifiable_strategy`   | Указатель на вариант `VerifyStrategy`, разгружающий V (один из девяти: `BasicTypecheck`, `RefinementTypecheck`, `SmtBacked`, `KernelDischarge`, `MetaProgrammatic`, `RuntimeContract`, `ExternalProver`, `ManualReview`, `NoProof`) |
| `executable`            | Ссылка на артефакт времени выполнения (URL развёртывания, хеш бинарного файла, журнал реплея) |

Поле `verifiable_strategy: Maybe<VerifyStrategy>` служит мостом к существующей девятиуровневой лестнице верификации Verum — см. [Протокол аудита](../audit-protocol.md) §3.

## 9. Чтение и запись CVE — полный пример {#9-reading-and-writing-cve-full-example}

Cog-обработчик реестра, публикующий пакеты:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    declarations:  ShapeDeclarations {
        purpose: Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway".to_text(),
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Some(ExecutabilitySense.CurrentExecution),
        self_reference: Some(SelfReferenceWitness {
            operator:    "registry.publish(registry-cog)".to_text(),
            fixed_point: "the registry republishing itself".to_text(),
            fixpoint_class: FixpointClass {
                category:           FixpointCategory.CompleteMetricSpace,
                endomorphism_class: EndomorphismClass.Contracting,
                theorem:            FixpointTheorem.Banach,
            },
        }),
    },
    exposes:       [...],
    requires:      [...],
)
module verum_registry.http.handlers.publish;
```

Прочтение этого объявления:

- Роль cog — «обработчик потока публикации»; он обязуется соблюдать пороги `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)`.
- Его субстрат — `ActionCentric`: ревью фокусируется на том, что он делает, а не на его внутренних типах.
- Его привязка — `DistributedProtocols`: доказательства опираются на гарантии протоколов Sigstore / OIDC, а не на Карри — Ховарда.
- Его E-смысл — `CurrentExecution`: cog работает в промышленной среде на момент объявления.
- Его свидетельство самореференции — замыкание «реестр публикует реестр», разгруженное по теореме Банаха, так как монотонность semver делает оператор сжимающим.

## 10. Стабильные диагностические теги {#10-stable-diagnostic-tags}

Каждый примитив CVE поставляется со вспомогательной функцией `*_tag` для генерации пакета аудита:

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn cognitive_substrate_tag(s: CognitiveSubstrate)   -> Text;
public fn formal_anchoring_tag(a: FormalAnchoring)         -> Text;
public fn cve_threshold_k_tag(t: CveThresholdK)            -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV)            -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE)            -> Text;
public fn cve_axis_mode_tag(m: CveAxisMode)                -> Text;
public fn fixpoint_category_tag(f: FixpointCategory)       -> Text;
public fn endomorphism_class_tag(e: EndomorphismClass)     -> Text;
public fn fixpoint_theorem_tag(t: FixpointTheorem)         -> Text;
public fn fixpoint_class_tag(f: FixpointClass)             -> Text;
```

Каждый тег стабилен между версиями Verum и закреплён тестами через [`cross-side-pin`](../cross-side-pin.md). JSON пакета аудита использует эти теги напрямую — добавление нового варианта требует синхронного обновления соответствующей теговой функции.

## 11. Значения по умолчанию — что происходит, когда CVE опущен {#11-defaults-what-happens-when-cve-is-omitted}

Cog, объявляющий `@arch_module(...)` вообще без поля `declarations:`, получает:

| Поле | Значение по умолчанию |
|---|---|
| `purpose`        | `None` (аудиторский шлюз: нижняя граница оси K = `ReferenceImplBounded`) |
| `substrate`      | `None` (при аудите отображается как значение по умолчанию `AnalyticDecompositional`) |
| `anchoring`      | `None` (при аудите отображается как значение по умолчанию `CurryHowardLawvere`) |
| `e_sense`        | `None` (при аудите отображается как значение по умолчанию `StructuralReadiness`) |
| `self_reference` | `None` (аудиторский шлюз: `AP-040` срабатывает только при обнаружении неявной самореференции) |

Это означает, что минимальное объявление `@arch_module(lifecycle: Theorem("v0.1"))` поддаётся аудиту, но трактуется консервативно — каждая ось CVE опускается до самого слабого значения по умолчанию. Cog, претендующие на более сильную разгрузку, должны явно опт-иниться, объявив соответствующие поля.

## 12. Самоприменение — механизм CVE типизирует сам себя {#12-self-application-the-cve-machinery-types-itself}

Как и любой примитив ATS-V, механизм CVE типизирует сам себя: [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) объявляет `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle: Theorem("v0.1"))` — cog, определяющий `Purpose`, сам *имеет* `Purpose`, а cog, определяющий `CognitiveSubstrate`, объявляет свой собственный субстрат. Дисциплина свидетельства представляет собой тот же самый механизм, который используется для её верификации.

См. [самоприменение](../self-application.md) для знакомства с каркасом рекурсивных операторов, позволяющим верификатору верифицировать самого себя.

## 13. Перекрёстные ссылки {#13-cross-reference}

- [Семисимвольная таксономия жизненного цикла CVE](../cve/seven-symbols.md)
- [Семиуровневый протокол аудита CVE](../cve/seven-layers.md)
- [Семь конфигураций CVE](../cve/seven-configurations.md)
- [Трёхосевое замыкание CVE](../cve/three-axes.md)
- [Гигиена артикуляции — углублённый разбор `FixpointClass`](../cve/articulation-hygiene.md)
- [Хроника архитектурных ревизий](../cve/architectural-revisions.md)
- [Протокол аудита — лестница верификации по оси V](../audit-protocol.md)
- [Самоприменение](../self-application.md)
- [Межсторонние тесты-фиксаторы (pin tests)](../cross-side-pin.md)
