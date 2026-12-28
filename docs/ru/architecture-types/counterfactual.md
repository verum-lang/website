---
sidebar_position: 11
title: "Механизм контрфактического рассуждения"
description: "Неразрушающее рассуждение «что если?» над архитектурными Shape — сравнение базового и альтернативного решений по 11 базовым метрикам и четырём реляционным вердиктам InvariantStatus."
slug: "/ru/docs/architecture-types/counterfactual"
locale: "ru"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Механизм контрфактического рассуждения {#counterfactual-reasoning-engine}

ATS-V поставляет **неразрушающий контрфактический вычислитель** —
механизм рассуждения, который оценивает архитектурную форму `cog`-модуля
при базовом и альтернативном решениях без модификации исходного кода,
без переключения реализаций и без нарушения выполняющейся сборки.

Оба решения остаются чистыми данными (`Shape` на стороне ядра,
`ModuleShape` на стороне Verum). Механизм реализован в
`crates/verum_kernel/src/arch_counterfactual.rs`, отражён в
`core/architecture/counterfactual.vr` и задействуется шлюзом аудита
`verum audit --counterfactual`, который записывает отчёт в
`target/audit-reports/counterfactual.json`.

На этой странице документируются четырёхветвевой вердикт механизма,
его канонические каталоги утверждений и метрик, схема
`CounterfactualReport`, контракт корректности для пустого множества
инвариантов и стандартная батарея аудита.

## 1. Мотивирующие сценарии использования {#1-the-motivating-use-cases}

Три конкретных архитектурных вопроса, на которые отвечает механизм.

### 1.1 *«Хрупок ли этот инвариант?»* {#1-1-is-this-invariant-fragile}

`cog` объявляет инварианты стабильности в `CounterfactualPair` — например,
что его основание остаётся неизменным (`FoundationStable`), а
предоставляемые возможности остаются нетронутыми (`PublicApiUnchanged`)
при переключении с одного решения по бэкенду (`use_pgsql`) на
альтернативное (`use_sqlite`).

Механизм вычисляет каждое объявленное `ArchProposition` на паре
`(base_shape, alt_shape)`, классифицирует каждый результат в одну из
четырёх ветвей `InvariantStatus` и сообщает, выполняется ли
`overall_stable`.

### 1.2 *«Какие метрики меняются при альтернативном решении?»* {#1-2-what-metrics-shift-under-an-alternative-decision}

Перед тем как зафиксировать изменение хранилища, сетевого слоя или
фреймворка, инженер конструирует альтернативную форму и сравнивает её
с базовой по базовому каталогу `ArchMetric` из 11 метрик. Механизм
проецирует каждую метрику на обе формы, помечает каждую запись с
`diverges: true` и подсчитывает `diverging_metric_count` без
инстанцирования какой-либо из реализаций.

### 1.3 *«Остаётся ли живым сам контрфактический вычислитель?»* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Скептически настроенный рецензент задаётся вопросом, не может ли
контрфактический шлюз незаметно схлопнуть разные вердикты в одну
проходящую ветвь. Шлюз `verum audit --counterfactual` запускает
батарею корректности из пяти записей, задействующую все четыре ветви
`InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`). Если маршрутизация ветвей в механизме ядра даст сбой,
как минимум одна запись провалит свой pin-тест, и шлюз завершится с
ненулевым кодом.

## 2. Четырёхветвевой вердикт {#2-the-four-arm-verdict}

Для каждого инварианта стабильности, вычисляемого на паре
`(base_shape, alt_shape)`, механизм выдаёт один из четырёх вариантов
`InvariantStatus`:

| Вердикт | Диагностический тег | Значение |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | Утверждение выполняется как при базовой, так и при альтернативной форме. Это **единственная** ветвь, удовлетворяющая контрфактической стабильности (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | Утверждение выполняется только при базовой форме и нарушается при альтернативной — архитектура хрупка при такой замене. |
| **`HoldsAltOnly`** | `holds_alt_only` | Утверждение выполняется только при альтернативной форме, но не при базовой — переключение ввело бы это свойство, поэтому оно зависит от решения, а не стабильно. |
| **`HoldsNeither`** | `holds_neither` | Утверждение не выполняется ни при одной из форм, либо реляционный инвариант (`FoundationStable` / `PublicApiUnchanged`) расходится между базовой и альтернативной формами. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Стабильность строго реляционна: `overall_stable` имеет значение `true`
тогда и только тогда, когда `invariant_evaluations` не пуст и **каждая**
запись вычисляется в `HoldsBoth`. Pin-тест корректности
`invariant_status_uniqueness_pin()` в
`core/architecture/counterfactual.vr` (отражённый тестом
`architectural_pin_only_holds_both_is_stable` в
`crates/verum_kernel/src/arch_counterfactual.rs`) гарантирует, что
`HoldsBoth` является единственной стабильной ветвью.

## 3. Примитивные типы — `ArchProposition` и `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Механизм оперирует двумя каноническими перечислениями и входной
записью `CounterfactualPair` из `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — символические инварианты {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (объявлен в `core/architecture/mtac.vr` и
`crates/verum_kernel/src/arch_mtac.rs`) имеет четыре канонических
варианта:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (тег `"has_capability"`, в ядре
  `HasCapability { capability_tag }`): проверяет, совпадает ли какая-либо
  возможность в `shape.exposes` или `shape.requires` с `capability_tag`
  через `capability_tag(c)` / `c.tag()`. Вычисляется независимо для
  обеих форм, поэтому может породить все четыре ветви `InvariantStatus`.
- **`FoundationStable`** (тег `"foundation_stable"`): реляционная
  проверка на паре — `HoldsBoth`, если
  `base_shape.foundation == alt_shape.foundation`, иначе `HoldsNeither`.
- **`PublicApiUnchanged`** (тег `"public_api_unchanged"`): реляционная
  проверка на паре — `HoldsBoth`, если
  `base_shape.exposes == alt_shape.exposes`, иначе `HoldsNeither`.
- **`CustomProposition(description)`** (тег `"custom"`, в ядре
  `Custom { name }`): ветвь расширяемости без встроенного
  вычислителя в ядре; `proposition_holds` консервативно возвращает
  `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — количественная базовая линия {#3-2-archmetric-quantitative-baseline}

`ArchMetric` проецирует числовые или категориальные измерения из
`Shape` / `ModuleShape` в `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`
на стороне Verum; `Integer(i64)` / `Float(f64)` /
`Categorical(String)` / `Unknown` на стороне ядра).

Когда вызывающий код передаёт в `evaluate_counterfactual` пустой срез
метрик, механизм выполняет каноническую **базовую линию из 11 метрик**
(`ArchMetric::baseline_set()`):

| Вариант | Диагностический тег | Проекция из `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | Записи `Capability.Read` в `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | Записи `Capability.Write` в `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | Записи `Capability.Network` в `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1`, если `shape.strict` равно `true`, иначе `0` |

Двенадцатый расширяемый вариант, `CustomMetric(Text)` (в ядре
`Custom { name }`, тег `"custom"`), проецируется в `UnknownMetric` /
`MetricValue::Unknown` как точка расширения для саморазмещаемого
анализа.

Каждый `MetricComparison` сравнивает `base` и `alt` через
`MetricValue::equivalent` и выставляет `diverges: !base.equivalent(&alt)`.

## 4. Схема `CounterfactualReport` {#4-the-counterfactualreport-schema}

Каждый вызов `evaluate_counterfactual` возвращает
`CounterfactualReport` (`core/architecture/counterfactual.vr` и
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

При сериализации с `schema_version: 1` структура `CounterfactualReport`
имеет следующую JSON-разметку (здесь неаннотированная форма
сравнивается с формой, раскрывающей `Capability.Read(ResourceTag.Logger)`):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

Команда CLI `verum audit --counterfactual` записывает внешний конверт
отчёта в `target/audit-reports/counterfactual.json`, содержащий поля
`schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` и `entries`
(по одному объекту на каждый тест батареи с полями `entry`, `pair_name`,
`base_decision`, `alt_decision`, `expected_status`,
`observed_statuses`, `diverging_metric_count`, `overall_stable`,
`metric_comparisons`, `invariant_evaluations`, `pin_ok` и
`schema_version`).

## 5. Обработка пустого множества инвариантов {#5-empty-invariant-handling}

Когда список `pair.stability_invariants` пуст, механизм устанавливает
**`overall_stable: false`** при `invariant_evaluations: []` —
отказываясь синтезировать положительный вердикт стабильности из
отсутствия свидетельств.

Этот контракт обеспечивается на обеих сторонах:

- Сторона ядра (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  закреплено тестом `report_no_invariants_is_unstable_by_default`.
- Сторона Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` возвращает `false`, когда
  `r.invariant_evaluations.len() == 0`, закреплено тестом
  `empty_invariants_unstable_pin()`.
- Каталог антипаттернов: передача `CounterfactualPair` с пустым списком
  `stability_invariants` вызывает срабатывание
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. Стандартная батарея из пяти записей {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
запускает синтетическую батарею из пяти записей по базовой линии из
11 метрик (`ArchMetric::baseline_set()`), чтобы закрепить каждую ветвь
`InvariantStatus`:

| # | Запись батареи | `pair_name` | Инвариант(ы) | Ожидаемый статус |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` против `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (пустой `exposes` против `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (пусто против `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` против пусто) | `holds_base_only` (`HoldsBaseOnly`) |

Задействованы все четыре ветви `InvariantStatus`. Каждая запись
проверяет, что наблюдаемый механизмом статус совпадает с
`expected_status` (`pin_ok: true`); `load_bearing` имеет значение `true`
только тогда, когда проходит каждая запись батареи.

## 7. Чтение отчёта `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (и его симметричный двойник `HoldsAltOnly`) сигнализирует
о том, что архитектурное свойство зависит от того, какое решение выбрано:

1. Просмотрите `invariant_evaluations` в `CounterfactualReport`, чтобы
   увидеть, какое именно `ArchProposition` вернуло `HoldsBaseOnly` или
   `HoldsAltOnly` (из-за чего `overall_stable` стало `false`).
2. Просмотрите записи `metric_comparisons` со значением `diverges: true`
   и счётчик `diverging_metric_count`, чтобы увидеть, какие именно
   счётчики возможностей, граничные инварианты, степень композиции,
   страта, степень CVE или флаг строгого режима изменились между
   `base_decision` и `alt_decision`.
3. Решите, является ли зависимость намеренной:
   - **Намеренная** — возможность или поверхность API действительно
     принадлежат одной ветви; сохраните это решение явным в
     архитектурной записи.
   - **Случайная** — выровняйте альтернативную форму (или сузьте
     раскрываемую/требуемую поверхность возможностей) и повторно
     выполните оценку, пока каждый объявленный инвариант стабильности
     не вернёт `HoldsBoth`.

## 8. Пользовательские контрфактические сценарии {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` выполняет встроенную батарею корректности
из пяти записей; эта команда не загружает таблицы пользовательских
сценариев из `verum.toml`. Пользовательские контрфактические сравнения
конструируются программно через механизм ядра или представляются с
помощью зеркала данных на стороне Verum:

- **Одиночная пара (ядро):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — передача `&[]` в качестве `metrics` автоматически вычисляет все 11
  базовых метрик.
- **Пакет с несколькими альтернативами (ядро):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — оценивает одну базовую форму относительно среза пар
  `(alt_name, alt_shape)`, возвращая по одному `CounterfactualReport`
  на каждую альтернативу с полем `pair_name` в формате
  `"{pair_name}::{alt_name}"`.
- **Поверхность анализа на стороне Verum:** `core.architecture.counterfactual`
  предоставляет `ArchMetric`, `MetricValue`, `InvariantStatus`,
  `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`,
  предикаты чистых данных (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) и аксиому-мост
  `@kernel_discharge("kernel_arch_counterfactual_engine")` —
  `kernel_arch_counterfactual_engine`.

## 9. Таблица диспетчеризации — предикаты инвариантов {#9-the-dispatch-table-invariant-predicates}

Вычисление инвариантов в `crates/verum_kernel/src/arch_counterfactual.rs`
выполняет статическую диспетчеризацию по четырём вариантам
`ArchProposition` в функции `evaluate_invariant` (опирающейся на
`proposition_holds` для предикатов по отдельным формам):

| Вариант `ArchProposition` | Правило вычисления в `evaluate_invariant` | Возможные исходы `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` при равенстве, `HoldsNeither` при различии |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` при равенстве, `HoldsNeither` при различии |
| `HasCapability(tag)` | `proposition_holds` проверяет `exposes ∪ requires` на `c.tag() == tag` для каждой формы | Все четыре ветви (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Нет встроенного вычислителя (`proposition_holds` возвращает `false` на обеих формах) | `HoldsNeither` |

На стороне Verum модуль `core/architecture/counterfactual.vr`
предоставляет соответствующие вспомогательные функции тегов и
корректности для чистых данных; семь из них напрямую закреплены тестом
`pin_counterfactual_helpers_present` в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` также определена в
`core/architecture/counterfactual.vr` наряду с этими семью
закреплёнными вспомогательными функциями.)

## 10. Перекрёстные ссылки {#10-cross-references}

- [Обзор антипаттернов](./anti-patterns/overview.md) — полный каталог из
  46 паттернов, включая `AP-028 CounterfactualBrittleness`.
- [Сопряжения (Adjunctions)](./adjunctions.md) — сопутствующий анализатор,
  классифицирующий обратимые архитектурные рефакторинги (`F ⊣ G`).
- [MTAC](./mtac.md) — модально-темпоральный словарь, определяющий
  `CounterfactualPair`, `Decision` и `ArchProposition`.
- [Протокол аудита](./audit-protocol.md) — исполнитель шлюзов и
  интеграция `verum audit --counterfactual`.
- [Верификация → шлюзы корректности](../verification/soundness-gates.md)
  — формализация на уровне предикатов во всех шлюзах аудита.
