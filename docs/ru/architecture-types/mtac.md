---
sidebar_position: 12
title: "Модально-временное архитектурное исчисление (MTAC)"
description: "Рассуждения о том, КОГДА принимаются архитектурные решения, КТО их наблюдает и при КАКОЙ модальности они выполняются. Шесть операторов MAL, пять канонических наблюдателей, шесть антипаттернов."
slug: "/ru/docs/architecture-types/mtac"
locale: "ru"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Модально-временное архитектурное исчисление (MTAC) {#modal-temporal-architectural-calculus-mtac}

Статическая архитектурная типизация отвечает на вопрос, *что разрешено
прямо сейчас*. Реальным системам также нужны ответы на вопросы: *когда
это было решено?*, *кто это наблюдает?* и *при какой модальности это
выполняется?*. **Модально-временное архитектурное исчисление (MTAC)** —
это расширение ATS-V на ветвящееся время, архитектурные решения,
наблюдателей Йонеды и модально-временную квалификацию.

Классические статические нотации трактуют архитектуру как единственную
точку в пространстве форм. MTAC трактует архитектуру как функтор:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC добавляет примитивы в `core.architecture.mtac` (зеркально отражая
`crates/verum_kernel/src/arch_mtac.rs`), обеспечивающие контроль
выделенного класса антипаттернов — дефектов, связанных с *когда*, *в
какой ветви решений* и *для какого наблюдателя*, а не с *что*. Шесть
антипаттернов MTAC (`AP-027` .. `AP-032`) живут именно в этом слое.

На этой странице рассматриваются примитивы, пять канонических
наблюдателей, шесть операторов Модальной архитектурной логики (MAL) и
то, как с ними работают шлюзы аудита.

## 1. Зачем нужен временно-модальный слой? {#1-why-a-temporal-modal-layer}

Три конкретных класса ошибок, которые чисто статическая типизация
поймать не может:

### 1.1 Временная несогласованность {#1-1-temporal-inconsistency}

Архитектурные свойства `cog` не сохраняют стабильность между
зафиксированными моментами времени. То, что выполнялось в `t₀`,
испытывает дрейф к `t₁`.

Пример: выборки `temporal_samples` для `cog` фиксируют `Foundation.Hott`
в `TimePoint.Now` и `Foundation.Cubical` в `TimePoint.Future(...)` без
явного моста оснований — инвариант `Always(FoundationStable)` нарушается
вдоль траектории.

Это [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Контрфактуальная хрупкость {#1-2-counterfactual-brittleness}

Пара контрфактуальных решений объявлена без явных инвариантов
стабильности (`stability_invariants: []`), либо инвариант стабильности
выполняется только в одной ветви замены (`HoldsBaseOnly` /
`HoldsAltOnly`).

Пример: оценка замены одного выбора транспорта или основания на другой
без объявления того, какие пропозиции `ArchProposition` (например,
`PublicApiUnchanged` или `FoundationStable`) должны пережить замену,
заявляет о стабильности на основании отсутствия свидетельств.

Это [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Нарушение универсального свойства {#1-3-universal-property-violation}

Утверждение о единственности в универсальном свойстве делается без
свидетеля единственности (`claimed_universal_property` задано при
`uniqueness_witness: None`). Без предъявления свидетеля `cog` не может
служить канонической моделью по Йонеде.

Пример: `cog` заявляет гарантию единственности универсального свойства
для факторизации, не предоставляя идентификатора `uniqueness_witness`,
который разряжает единственность.

Это [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. Набор примитивов MTAC {#2-the-mtac-primitive-set}

Модуль `core.architecture.mtac` в Verum (зеркально отражающий
`verum_kernel::arch_mtac`) определяет канонические типы MTAC:

```verum
public type TimePoint is
    | Past(Int)              // секунды Unix-эпохи (конкретное прошлое)
    | Now                    // текущий момент
    | Future(Int)            // прогнозируемая временная метка
    | Counterfactual(Text);  // тег ветви альтернативной истории

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // вид
    | PeerCog(Text)          // путь модуля
    | Stakeholder(Text)      // роль
    | Auditor(Text)          // вид аудита
    | Adversary(Text);       // модель угроз

public type ArchProposition is
    | HasCapability(Text)    // тег возможности
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // окно в секундах

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` образует нелинейный частичный порядок (а не строгий линейный
порядок): `time_point_precedes` упорядочивает `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, тогда как различные метки `Counterfactual(branch)`
несравнимы (`time_counterfactual_branches_isolated()`).

На стороне ядра (`verum_kernel::arch_mtac`) варианты
`ModalAssertion::Counterfactual` и `ArchProposition::Custom` используют
именованные поля структур с теми же тегами (`"counterfactual"` и
`"custom"`), что закреплено на обеих сторонах тестом
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. Пять канонических наблюдателей {#3-the-five-roster-observer-set}

Пять канонических видов наблюдателей в MTAC исчерпывающи и возвращаются
функцией `observer_full_canonical_roster()` (размер зафиксирован равным 5
функцией `observer_roster_size_invariant()`). По алгоритмической лемме
Йонеды, применённой к архитектуре, `ModuleShape` каждого `cog` однозначно
характеризуется своими проекциями на всех пяти наблюдателей (см.
`core.architecture.yoneda.ShapeObservation`):

| Наблюдатель | Тег | Поверхность проекции |
|-------------|-----|----------------------|
| **`EndUser(kind)`** | `end_user` | Публичный интерфейс: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Участие в композиции + граничные возможности (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Профиль уровня развёртывания: `at_tier`, `foundation`, `lifecycle`, возможности персистентности. |
| **`Auditor(audit_kind)`** | `auditor` | Полная проекция `ModuleShape` (наиболее строгий наблюдатель). |
| **`Adversary(threat_model)`** | `adversary` | Поверхность атаки: `exposes` + исходящие сетевые и исполнительные возможности. |

Наблюдатели — это *не* система прав доступа времени выполнения, а
проекции представимых функторов, используемые для эквивалентности по
Йонеде и атрибуции аудита. Рефакторинг эквивалентен по Йонеде лишь
тогда, когда согласны все наблюдатели из полного реестра из 5 элементов
(замыкание `AT-3` `kernel_arch_yoneda_canonical_roster_complete`
отклоняет подобранные подмножества).

Несоответствия регистров наблюдателей в текстах хроники аудита
отлавливаются антипаттерном полосы CVE-AH
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036),
который срабатывает, когда роль наблюдателя делает утверждение в
конфликтующем регистре (например, наблюдение `EndUser` формулирует
утверждение в регистре аудитора или архитектурного закона). Это отлично
от [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), который
срабатывает на архитектурных рефакторингах, заявленных без их обратного
сопряжённого.

## 4. Шесть модальных операторов {#4-the-six-modal-operators}

Шесть операторов `ModalAssertion` образуют **Модальную архитектурную
логику (MAL)**, объединяя два модальных оператора S4/S5, три временных
оператора LTL и одну контрфактуальную импликацию:

| Оператор | Нотация | Классификация | Операциональный смысл |
|----------|---------|---------------|-----------------------|
| `Necessity(A)` | `□ A` | Модальный (`modal_is_modal`) | `A` должно выполняться в каждом возможном будущем / ветви решений. |
| `Possibility(A)` | `◇ A` | Модальный (`modal_is_modal`) | `A` выполняется хотя бы в одном возможном будущем / ветви решений. |
| `Eventually(A)` | `◇F A` | Временной (`modal_is_temporal`) | `A` выполняется в некоторой будущей точке `TimePoint`. |
| `Always(A)` | `□G A` | Временной (`modal_is_temporal`) | `A` выполняется в каждой будущей точке `TimePoint`. |
| `Until(A, B)` | `A U B` | Временной (`modal_is_temporal`) | `A` выполняется до тех пор, пока не выполнится `B`. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Контрфактуальный (ни модальный, ни временной) | Если бы `A` выполнялось при альтернативном решении, то выполнялось бы `B`; связывает с [контрфактуальным движком](./counterfactual.md). |

Фиксатор корректности `modal_temporal_disjoint()` гарантирует, что
`modal_is_modal` и `modal_is_temporal` строго не пересекаются по всем
шести вариантам, а `CounterfactualImpl` занимает собственную ветвь.

## 5. Контекст диагностики {#5-the-diagnostic-context}

Тип `verum_kernel::arch_anti_pattern::DiagnosticContext` на стороне ядра
несёт входные слоты MTAC, потребляемые проверками фазы сборки пакета:

| Поле в `DiagnosticContext` | Тип (ядро) | Что отслеживает |
|----------------------------|------------|-----------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Зафиксированные формы в разные моменты времени для проверки временной стабильности. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Замены решений и объявленные для них `stability_invariants`. |
| `refactorings_without_adjoint` | `Vec<String>` | Рефакторинги, заявленные без свидетеля обратного сопряжённого. |
| `claimed_universal_property` | `Option<String>` | Утверждение о единственности универсального свойства, привязанное к `cog`. |
| `uniqueness_witness` | `Option<String>` | Терм-свидетель, разряжающий `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Объявленные будущие эволюции и строки их триггеров. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Флаги согласия по каждому наблюдателю для заявленного эквивалентным по Йонеде рефакторинга. |

Каждый антипаттерн MTAC потребляет свои выделенные слоты, тогда как
`AP-036` в полосе CVE-AH потребляет `observer_role_register_mismatches`:

| Антипаттерн | Потребляемые поля |
|-------------|-------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Сопряжения — рефакторинг как типизированное преобразование {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` служит точкой входа в
[анализатор сопряжений](./adjunctions.md), который распознаёт
**четыре канонических архитектурных сопряжения** (плюс
`CustomAdjunction(Text)`) и формирует их манифесты сохранения и
приобретения:

- **Inline ⊣ Extract** (`InlineExtract`) — встраивание модуля/помощника
  на место вызова (левое сопряжённое) против вынесения в отдельный `cog`
  (правое сопряжённое).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — конкретизация
  обобщённого интерфейса (левое) против поднятия конкретного интерфейса
  до обобщённого (правое).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — разделение `cog` на
  под-`cog` (левое) против слияния под-`cog` в один (правое).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — усиление граничных
  инвариантов в `preserves` (левое) против их ослабления (правое).

Для каждой распознанной пары анализатор проверяет зеркальную симметрию
(`adjunction_witness_is_adjoint_of(f, g)`) и выдаёт **манифест
сохранения и приобретения** (`PreservedCoverage` и `GainedCoverage`).
Хроники аудита архивируют эти манифесты, чтобы сама история
архитектурной эволюции проекта поддавалась аудиту.

## 7. Полоса антипаттернов MTAC {#7-the-mtac-anti-pattern-band}

Все шесть антипаттернов MTAC (`AP-027` .. `AP-032`) срабатывают на
**фазе сборки пакета (bundle)** — им требуются многоточечные временные
выборки, пары решений, свидетели рефакторингов или проекции наблюдателей,
предоставляемые поверх графа проекта, а не отдельного статического AST
модуля.

Краткий обзор:

- **AP-027 TemporalInconsistency** — основание дрейфует между двумя или
  более зафиксированными моментами времени в `temporal_samples` (ошибка).
- **AP-028 CounterfactualBrittleness** — `CounterfactualPair` объявляет
  пустой список `stability_invariants` (предупреждение).
- **AP-029 MissedAdjoint** — рефакторинг объявлен без обратной
  сопряжённой пары (предупреждение).
- **AP-030 UniversalPropertyViolation** — утверждение о единственности
  универсального свойства сделано при `uniqueness_witness: None` (ошибка).
- **AP-031 PhantomEvolution** — объявленная `ArchEvolution` имеет пустой
  триггер или триггер `"never"` (предупреждение).
- **AP-032 YonedaInequivalentRefactor** — рефакторинг, заявленный как
  эквивалентный по Йонеде, изменяет проекцию хотя бы одного наблюдателя
  в `yoneda_observer_diff` (ошибка).

Несоответствия ролевых регистров наблюдателей в текстах хроники аудита
отлавливаются антипаттерном полосы CVE-AH
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036),
а не антипаттерном MTAC.

Каждый из них полностью специфицирован в разделе
[Модально-временные антипаттерны](./anti-patterns/mtac.md).

## 8. Подробный пример — эволюция и модальные обязательства {#8-worked-example-evolution-and-modal-commitments}

Использование типов данных `core.architecture.mtac` непосредственно в
коде Verum для объявления принятого решения о ротации ключей, обратимого
пути эволюции и контрфактуальной пары стабильности:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

Что проверяют проверки MTAC на этих данных:

- `trigger` непуст и не равен `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` не срабатывает.
- `stability_invariants` непуст (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` не
  срабатывает.
- Оба значения `Decision` разрешаются в объявленные варианты
  (`decision_is_resolved` возвращает `true`).

На уровне атрибутов функция `verum_kernel::arch_parse::parse_mtac_decision`
также разбирает вспомогательную форму `@mtac_decision(...)` с
беспараметрическими именами вариантов (`TimePoint.Now`, любое из пяти
имён `Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` и любую из шести модальностей MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Почему MTAC — часть ATS-V, а не системы свойств {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Естественный вопрос: *почему MTAC является архитектурным слоем, а не
по-функциональным?* Две причины:

1. **Гранулярность.** MTAC отслеживает решения и пути эволюции на
   протяжении *всего времени жизни проекта* — решение об основании или
   композиции, принятое в v1.0, может оставаться несущим в v3.5.
   По-функциональные модальные аннотации многократно увеличили бы
   нагрузку аннотирования, не добавляя точности.
2. **Проекции наблюдателей.** Канонический реестр из пяти наблюдателей
   (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`)
   проецирует `ModuleShape` данного `cog` (`exposes`, `requires`,
   `foundation`, `at_tier`, `lifecycle`, `composes_with`). Эти проекции
   по своей природе относятся к уровням `cog` и корпуса.

Поэтому MTAC живёт в архитектурной поверхности, где решения, эволюции и
эквивалентности наблюдателей проверяются над формами и фиксируются в
хронике аудита.

## 10. Перекрёстные ссылки {#10-cross-references}

- [Антипаттерны MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Контрфактуальные рассуждения](./counterfactual.md) — движок,
  вычисляющий `CounterfactualPair` и `InvariantStatus`.
- [Сопряжения](./adjunctions.md) — четыре канонических архитектурных
  сопряжения.
- [Протокол аудита](./audit-protocol.md) — шлюзы (`--counterfactual`,
  `--adjunctions`, `--yoneda`, `--bundle`), потребляющие примитивы MTAC.
- [Операционализация](./operationalisation.md) — чистые вспомогательные
  функции MTAC над данными и фиксаторы корректности в
  `core.architecture.mtac`.
- [Три ортогональные оси](./orthogonality.md) — почему MTAC относится к
  архитектуре, а не к отдельным функциям.
