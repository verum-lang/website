---
sidebar_position: 9
title: "CVE — примитивы Constructive / Verifiable / Executable"
description: "Уровень CVE в ATS-V: объявления Purpose с порогами K/V/E, носитель ShapeDeclarations, классификаторы CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness с FixpointClass. Каждое значение, которое cog может поместить в declarations: ShapeDeclarations { ... }."
slug: "/ru/docs/architecture-types/primitives/cve"
locale: "ru"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — примитивы Constructive / Verifiable / Executable {#cve-constructive-verifiable-executable-primitives}

Восемь примитивов уровня отдельного cog в ATS-V
([Capability](./capability.md) … [Shape](./shape.md)) описывают, **что
cog делает**. **Примитивы CVE**, описанные на этой странице, описывают,
**как cog удостоверяет свою разрядку** — что, по его утверждению,
конструктивно *присутствует* (Constructive), что верифицируемо
*проверено* (Verifiable) и что исполнимо *готово* (Executable).

Механизм CVE — это то, что превращает архитектурное намерение в
проверяемое аудитом обязательство. Cog, объявляющий
`lifecycle: Lifecycle.Theorem("v1.0")`, делает утверждение; его
`CveClosure` вместе с `ShapeDeclarations` фиксируют цитирования
разрядки и пороги K / V / E, ограничивающие аудит этого утверждения.

Эта страница является **входной точкой по примитивам** для CVE — здесь
собраны каждый вариант, каждый умный конструктор и каждая лестница
порогов в `core.architecture.types` (зеркально отражённые в
`verum_kernel::arch`). Концептуальную основу (семисимвольную таксономию
Lifecycle, семиуровневый протокол аудита и трёхосевое замыкание CVE) см.
в подкаталоге [`cve/`](../cve/overview.md).

## 1. Носитель — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Каждое объявление `@arch_module(...)` может включать поле верхнего
уровня `declarations: ShapeDeclarations { ... }`. Запись носителя:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Все пять полей имеют тип `Maybe<...>` — каждое объявление CVE
**опционально** в мягком режиме (`shape_declarations_empty()` заполняет
каждый слот значением `Maybe.None`). Cog на ранних стадиях жизненного
цикла (`Hypothesis`, `Postulate`) могут опускать `declarations`; в
режиме `strict: true` пропуск `purpose` вызывает
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), а
для строгого cog `[T]` `Theorem` пропуск `substrate` вызывает
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Пять полей — пять различных аспектов:

| Поле | На какой вопрос отвечает |
|---|---|
| `purpose`        | Какова роль этого cog и какие минимальные пороги K/V/E завершают его аудит? |
| `substrate`      | Какой когнитивный режим артикуляции принимает cog — аналитико-декомпозиционный, целостно-реляционный, деятельностный или передающий традицию? |
| `anchoring`      | Какая формальная традиция подкрепляет трёхосевое замыкание — Карри — Ховарда — Ловера, теория автоматов, теория управления, распределённые протоколы, функциональные системы или институциональный дизайн? |
| `e_sense`        | Какой смысл слова «исполнимый» применим — структурная готовность (канонический для CVE-E), текущее исполнение или хроника постфактум? |
| `self_reference` | Если cog демонстрирует самореферентную форму, какой оператор `T_X`, неподвижная точка `Fix(T_X)` и теорема о неподвижной точке (`Banach` / `Tarski` / `Adamek` / `Custom`) её разряжают? |

## 2. `Purpose` — роль и пороги K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` — это **контракт завершения аудита** данного cog. Поле `role`
представляет собой краткую человекочитаемую метку роли cog, а три поля
порогов задают минимальные уровни K / V / E, достаточные для закрытия
аудита для этой роли. При пропуске в мягком режиме `purpose_default()`
подставляет `role: "unspecified"` с порогами
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 Ось K — Constructive (конструктивность) {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // явное вычислимое свидетельство первого класса
    | TypedSchema            // достаточно типизированной схемы с параметрами
    | ReferenceImplBounded;  // достаточно ограниченной эталонной реализации
```

Прочтение: насколько *конструктивно представлен* должен быть артефакт
для своей роли?

| Порог K | Прочтение | Типичное применение |
|---|---|---|
| `FullWitness`            | Явное, вычислимое конструктивное свидетельство первого класса без пробелов. | Cog класса `Theorem` с формальными свидетельствами |
| `TypedSchema`            | Достаточно схемы с типизированными параметрами (например, обобщённого интерфейса под ограничениями типов). | Большинство промышленных cog стандартной библиотеки |
| `ReferenceImplBounded`   | Достаточно эталонной реализации, ограниченной заявленной областью. | Cog ранних стадий или с ограниченной областью применимости |

### 2.2 Ось V — Verifiable (верифицируемость) {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Прочтение: по какому порогу верификации закрывается аудит по оси V?

| Порог V | Прочтение | Типичное применение |
|---|---|---|
| `FullFormalProof`     | Проверяемое ядром машинное доказательство в выбранной метатеории разряжает утверждения cog. | Криптографические примитивы, корректность ядра |
| `TypecheckPlusTests`  | Проверщик типов Verum плюс именованный набор тестов с заявленным покрытием. | Большинство cog стандартной библиотеки |
| `NamedCertification`  | Прохождение именованного внешнего аудита или набора тестов соответствия (например, FIPS или Common Criteria). | Примитивы уровня нормативного соответствия |

### 2.3 Ось E — Executable (исполнимость) {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Прочтение: в каком смысле исполнимости (в рамках канонической рамки
`StructuralReadiness`) cog должен закрываться по оси E?

| Порог E | Прочтение | Типичное применение |
|---|---|---|
| `StructurallyReady`  | Развёртываем в любой среде объявленного класса. | Переносимые библиотечные и промышленные cog |
| `DeployedInOneEnv`   | Достаточно развёртываемости в одной конкретной целевой среде. | Привязанные к среде сервисы и интеграции |
| `FunctorialOnly`     | Достаточно функтора в категории; автономное развёртывание во время исполнения не требуется. | Чисто математические или метатеоретические cog |

### 2.4 Композиция трёх порогов {#2-4-composing-the-three-thresholds}

Три порога вместе образуют **тройку (K, V, E)**, ограничивающую аудит.
Cog, объявляющий
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`,
берёт на себя обязательство самой сильной переносимой разрядки.

Общепринятые комбинации:

| Разновидность cog | Типичная тройка (K, V, E) |
|---|---|
| Промышленный cog стандартной библиотеки | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Привязанный к среде сервис | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Криптографический примитив | `(FullWitness, FullFormalProof, StructurallyReady)` |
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

Четыре канонических субстрата. Сам CVE работает в режиме
`AnalyticDecompositional`; альтернативные субстраты равноправны в своих
областях применимости, а явное раскрытие субстрата является частью
операционной гигиены CVE:

| Субстрат | Прочтение | Фокус аудита |
|---|---|---|
| `AnalyticDecompositional` | Артефакт декомпозируется на отдельные проекции K / V / E, вердикты которых собираются воедино. | Структура типов, дисциплина декомпозиции (значение по умолчанию CVE) |
| `HolisticRelational`      | Артефакт оценивается как неразложимый узел в сети отношений. | Межмодульная композиция, согласие наблюдателей |
| `ActionCentric`           | Первичным объектом выступает само действие (мастерство исполнения, перформанс). | Дисциплина возможностей, наблюдаемое поведение во время исполнения |
| `TraditionTransmitting`   | Идентичность сохраняется через воспроизводство в ряду поколений вдоль линии преемственности. | Дисциплина цитирования, согласованность линии преемственности |

Вспомогательная функция значения по умолчанию:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

В строгом режиме cog `[T]` `Lifecycle.Theorem` без объявленного
`substrate` вызывает
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — теоретико-доказательная основа {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Семь вариантов (шесть именованных традиций плюс открытая точка
расширения). Каждый называет формальную трёхуровневую привязку,
закрепляющую замыкание K / V / E для cog:

| Привязка | Трёхрегистровый аппарат |
|---|---|
| `CurryHowardLawvere`   | Логика ↔ типы ↔ категории — каноническая привязка для математических и программно-инженерных артефактов |
| `AutomataTheory`       | Грамматики ↔ автоматы ↔ языки — формальные языки и парсеры |
| `ControlTheory`        | Уравнения состояния ↔ передаточные функции ↔ реализации — динамические системы |
| `DistributedProtocols` | Спецификации ↔ модели исполнения ↔ наблюдаемые трассы — распределённые системы |
| `FunctionalSystems`    | Афферентный синтез ↔ программа действия ↔ акцептор результатов — поведенческие и когнитивно-физиологические системы |
| `InstitutionalDesign`  | Нормативная структура ↔ процедура принятия решений ↔ стабилизированные практики — социальные и управленческие институты |
| `CustomAnchoring(name)`| Зарегистрированная пользователем привязка вне шести именованных традиций |

Значение по умолчанию:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Когда cog `[T]` `Lifecycle.Theorem` использует `Foundation` вне шести
профилей области CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) без объявления `anchoring`, срабатывает
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` в строгом режиме, `Warning` в мягком). Обратите внимание, что
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
разбирает шесть единичных вариантов напрямую через разрешение имён serde.

## 5. `ExecutabilitySense` — что означает «исполнимый» {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Три смысла, устраняющие неоднозначность оси CVE-E (см.
[три оси CVE §3.0](../cve/three-axes.md#three-senses)):

| Смысл | Прочтение |
|---|---|
| `StructuralReadiness`  | Артефакт допускает рабочее представление, развёртываемое в подходящей среде. **Единственный канонический смысл** CVE-E. |
| `CurrentExecution`     | Артефакт фактически исполняется в промышленной среде на момент объявления. Сильнее, чем E, но не эквивалентно структурной переносимости развёртывания. |
| `PostFactumChronicle`  | Накопленная история прошлых исполнений (материал для хроники антихрупкости, а не свидетельство CVE-E). |

Вспомогательная функция
`executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(зафиксированная тестом `executability_sense_canonical_unique()`)
возвращает `true` исключительно для `StructuralReadiness`.

## 6. `SelfReferenceWitness` — разрядка неподвижной точки {#6-selfreferencewitness-fixed-point-discharge}

Когда `ModuleShape` для cog демонстрирует самореферентный шаблон — его
собственный путь модуля фигурирует в `composes_with` или в цели
возможности в `exposes` или `requires` — cog обязан объявить
`SelfReferenceWitness`, указывающий оператор `T_X`, неподвижную точку
`Fix(T_X)` и класс теоремы о неподвижной точке, разряжающие рекурсию:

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

Три подклассификатора кодируют тройку универсального свойства
`(category, endomorphism_class, theorem)`:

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

Модуль `core.architecture.types` предоставляет четыре умных конструктора,
зеркально отражающих `verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Внутри `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`
функция `verum_kernel::arch_parse::parse_fixpoint_class` принимает эти
четыре вызова умных конструкторов (например,
`fixpoint_class: fixpoint_class_banach()`).

### 6.1 Три канонические теоремы {#6-1-the-three-canonical-theorems}

| Категория | Эндоморфизм | Теорема | Умный конструктор | Когда использовать |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Сжимающий эндоморфизм в метрическом пространстве (единственная сходящаяся неподвижная точка) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Монотонный оператор на полной решётке (наименьшая / наибольшая неподвижная точка) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Непрерывный эндофунктор на кополной категории (неподвижная точка начальной алгебры) |

Для пользовательских теорем о неподвижной точке
(`fixpoint_class_custom_fixpoint("...")`) объединяйте цитирование с
`@framework(...)`, чтобы `verum audit --framework-axioms` перечислял
цитируемый базис. (Обратите внимание, что сама функция
`check_self_reference_without_operator` проверяет только
`d.self_reference.is_some()`, когда `ctx.self_module_path` не пуст — она
не инспектирует жизненный цикл cog оператора и не выполняет перекрёстную
проверку `@framework(...)` автоматически.)

### 6.2 Несамореферентные cog {#6-2-non-self-referential-cogs}

Несамореферентные cog оставляют `self_reference: Maybe.None`. В
`verum_kernel::arch_anti_pattern` антипаттерн
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
срабатывает (`Error` в строгом режиме, `Warning` в мягком), всякий раз
когда `ctx.self_module_path` не пуст и встречается в `composes_with` или
в цели возможности в `exposes` / `requires`, пока `self_reference` имеет
значение `Maybe.None`. (`ctx.self_module_path` проверяется тестами ядра
и `arch_probe`; он пока не заполняется в `phase_ats_v`,
`verum arch check` или `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — поосевой флаг присутствия {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` моделирует три поосевые оценки в пространстве конфигураций
из 3³ = 27 ячеек `CveAxisMode³`. Тотальная 27-ветвевая вспомогательная
функция `seven_configurations_closure_witness(c, v, e) -> Text`
(зафиксированная `seven_configurations_closure_exhaustive()`) отображает
каждую ячейку в её канонический продуктивный глиф CVE (`"[T]"`, `"[D]"`,
`"[C]"`, `"[P]"`, `"[H]"` или `"[I]"`; отозванное состояние `"[✗]"`
`Retracted` является мета-состоянием отзыва вне `CveAxisMode³`).

## 8. `CveClosure` — запись в двойной форме {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Тройка разрядки для трёх осей CVE:

| Поле | Что переносит |
|---|---|
| `constructive`          | Путь к функции или конструктору, порождающему конструктивное свидетельство |
| `verifiable_strategy`   | Стратегия из строго упорядоченной девятиступенчатой лестницы `VerifyStrategy`: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Исполняемая точка входа или команда сборки/аудита, демонстрирующая свидетельство |

Внутри `@arch_module(...)` функция
`verum_kernel::arch_parse::parse_arch_module` принимает как запись
`cve_closure: CveClosure { ... }`, так и три плоских поля
`cve_closure_C`, `cve_closure_V_strategy` и `cve_closure_E`.
Вспомогательные функции `cve_closure_degree(cve) -> Int` (0..=3) и
`cve_closure_is_fully_closed(cve) -> Bool` напрямую проверяют полноту
замыкания. Семантику лестницы верификации см. в разделе
[постепенная верификация](../../verification/gradual-verification.md).

## 9. Чтение и запись CVE — полный пример {#9-reading-and-writing-cve-full-example}

Cog-обработчик реестра, объявляющий одновременно `cve_closure` и полные
`ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Прочтение объявления:

- Cog несёт полное `cve_closure` (`constructive`, `verifiable_strategy`,
  `executable`), удовлетворяя `AP-010` и требованиям разбора в строгом
  режиме.
- Его `purpose` фиксирует пороги
  `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)`, удовлетворяя
  `AP-037`.
- Его `substrate` — `ActionCentric`, что удовлетворяет `AP-038`.
- Его `anchoring` — `DistributedProtocols`, называющий дисциплину
  верификации по трассам протокола.
- Его `e_sense` — каноническое `StructuralReadiness`.
- Его свидетельство `self_reference` называет cog оператора, cog
  неподвижной точки и `fixpoint_class_banach()`, удовлетворяя `AP-040`
  (`d.self_reference.is_some()`).

## 10. Стабильные диагностические теги и вспомогательные функции {#10-stable-diagnostic-tags-and-helpers}

Каждый примитив CVE поставляется со вспомогательными функциями чистых
данных для тегов и конструкторов в `core.architecture.types` (зеркально
отражёнными на стороне ядра в `verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Каждая строка тега закреплена тестами перекрёстного согласования сторон
через [`cross-side-pin`](../cross-side-pin.md).

## 11. Значения по умолчанию — что происходит при пропуске CVE {#11-defaults-what-happens-when-cve-is-omitted}

Cog, объявляющий `@arch_module(...)` без поля `declarations:`, получает
`declarations: Maybe.None`. На этапе аудита действуют следующие значения
по умолчанию и правила строгого режима:

| Поле | Значение по умолчанию при пропуске | Поведение в строгом режиме / при проверках |
|---|---|---|
| `purpose`        | `Maybe.None` (резерв `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` без `purpose` вызывает `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (по умолчанию `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` без `substrate` вызывает `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (по умолчанию `CurryHowardLawvere`) | `Lifecycle.Theorem` под не-CHL основанием без `anchoring` вызывает `AP-039 AnchoringOverextension` (`Error` в строгом режиме, `Warning` в мягком); обратите внимание, что `parse_foundation` сегодня принимает только 6 оснований CHL, поэтому `AP-039` проверяется программно |
| `e_sense`        | `Maybe.None` (каноническое значение по умолчанию `StructuralReadiness`) | Неканонические смыслы отличает от CVE-E функция `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (несамореферентный) | Самореферентная форма без свидетельства вызывает `AP-040 SelfReferenceWithoutOperator` (`Error` в строгом режиме, `Warning` в мягком) при переданном `ctx.self_module_path` (пока не подключено в компиляторе и CLI) |

## 12. Самоприменение — механизм CVE типизирует сам себя {#12-self-application-the-cve-machinery-types-itself}

Как и каждый примитив ATS-V, механизм CVE типизирует сам себя:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
объявляет `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — cog, определяющий
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`, `ExecutabilitySense`,
`SelfReferenceWitness` и `ShapeDeclarations`, сам проверяется тем же
архитектурным проверщиком типов.

Подробнее о том, как ATS-V аннотирует собственную реализацию, см. в
разделе [Самоприменение](../self-application.md).

## 13. Перекрёстные ссылки {#13-cross-reference}

- [Семисимвольная таксономия жизненного цикла CVE](../cve/seven-symbols.md)
- [Семиуровневый протокол аудита CVE](../cve/seven-layers.md)
- [Семь конфигураций CVE](../cve/seven-configurations.md)
- [Трёхосевое замыкание CVE](../cve/three-axes.md)
- [Гигиена артикуляции — подробный разбор `FixpointClass`](../cve/articulation-hygiene.md)
- [Хроника архитектурных ревизий](../cve/architectural-revisions.md)
- [Протокол аудита — завершение и рубежи](../audit-protocol.md)
- [Самоприменение](../self-application.md)
- [Тесты перекрёстной фиксации сторон](../cross-side-pin.md)
