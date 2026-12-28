---
sidebar_position: 11
title: "Рушій контрфактичних міркувань"
description: "Недеструктивні міркування формату «а що, якби?» над архітектурними Shape — порівняння базового й альтернативного рішень за 11 базовими метриками та чотирма реляційними вердиктами InvariantStatus."
locale: "uk"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
slug: "/uk/docs/architecture-types/counterfactual"
---

# Рушій контрфактичних міркувань {#counterfactual-reasoning-engine}

ATS-V постачає **недеструктивний контрфактичний обчислювач** —
рушій міркувань, який оцінює архітектурну форму кога за
базовим рішенням і за альтернативним рішенням без зміни жодного
вихідного коду, без перемикання реалізацій та без порушення
поточної збірки.

Обидва рішення залишаються чистими даними (`Shape` на боці ядра,
`ModuleShape` на боці Verum). Рушій реалізовано в
`crates/verum_kernel/src/arch_counterfactual.rs`, віддзеркалено в
`core/architecture/counterfactual.vr` і задіяно через аудитний
бар'єр `verum audit --counterfactual`, який записує
`target/audit-reports/counterfactual.json`.

На цій сторінці задокументовано чотириваріантний вердикт рушія,
його канонічні каталоги тверджень і метрик, схему
`CounterfactualReport`, контракт коректності для порожнього набору
інваріантів і стандартну аудитну батарею.

## 1. Мотиваційні сценарії використання {#1-the-motivating-use-cases}

Три конкретні архітектурні запитання, на які відповідає рушій.

### 1.1 *«Чи є цей інваріант крихким?»* {#1-1-is-this-invariant-fragile}

Ког оголошує інваріанти стабільності в `CounterfactualPair` —
наприклад, що його фундамент залишається незмінним
(`FoundationStable`), а експоновані повноваження лишаються
непорушними (`PublicApiUnchanged`) під час перемикання з одного
рішення щодо бекенду (`use_pgsql`) на альтернативне (`use_sqlite`).

Рушій оцінює кожне оголошене `ArchProposition` на парі
`(base_shape, alt_shape)`, класифікує кожен результат в один із
чотирьох варіантів `InvariantStatus` і повідомляє, чи виконується
`overall_stable`.

### 1.2 *«Які метрики змінюються за альтернативного рішення?»* {#1-2-what-metrics-shift-under-an-alternative-decision}

Перед тим як зафіксувати зміну сховища, мережевого шару чи
фреймворку, інженер конструює альтернативну форму й порівнює її з
базовою за 11-метричним базовим каталогом `ArchMetric`. Рушій
проєктує кожну метрику на обидві форми, позначає кожен запис із
`diverges: true` і підраховує `diverging_metric_count`, не
інстанціюючи жодної з реалізацій.

### 1.3 *«Чи залишається сам контрфактичний обчислювач живим?»* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Скептичний рецензент запитує, чи не може контрфактичний бар'єр
мовчки злити різні вердикти в один прохідний варіант. Бар'єр
`verum audit --counterfactual` запускає п'ятиелементну батарею
коректності, що задіює всі чотири варіанти `InvariantStatus`
(`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`).
Якщо маршрутизація варіантів у рушії ядра зміститься, принаймні
один запис не пройде своє закріплення, і бар'єр завершиться з
ненульовим кодом виходу.

## 2. Чотириваріантний вердикт {#2-the-four-arm-verdict}

Для кожного інваріанта стабільності, оціненого на парі
`(base_shape, alt_shape)`, рушій видає один із чотирьох варіантів
`InvariantStatus`:

| Вердикт | Тег діагностики | Значення |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | Твердження виконується як за базової, так і за альтернативної форми. Це **єдиний** варіант, що задовольняє контрфактичну стабільність (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | Твердження виконується лише за базової форми й порушується за альтернативної — архітектура крихка щодо такої заміни. |
| **`HoldsAltOnly`** | `holds_alt_only` | Твердження виконується лише за альтернативної форми й не виконується за базової — перемикання запровадило б цю властивість, тому вона залежить від рішення, а не є стабільною. |
| **`HoldsNeither`** | `holds_neither` | Твердження не виконується за жодної з форм, або реляційний інваріант (`FoundationStable` / `PublicApiUnchanged`) розходиться між базовою та альтернативною формами. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Стабільність є суворо реляційною: `overall_stable` дорівнює
`true` тоді й лише тоді, коли `invariant_evaluations` не порожній
і **кожен** його запис оцінюється як `HoldsBoth`. Закріплення
коректності `invariant_status_uniqueness_pin()` у
`core/architecture/counterfactual.vr` (віддзеркалене тестом
`architectural_pin_only_holds_both_is_stable` у
`crates/verum_kernel/src/arch_counterfactual.rs`) гарантує, що
`HoldsBoth` є єдиним стабільним варіантом.

## 3. Базові типи — `ArchProposition` і `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Рушій працює з двома канонічними переліками та вхідним записом
`CounterfactualPair` із `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — символьні інваріанти {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (оголошений у `core/architecture/mtac.vr` і
`crates/verum_kernel/src/arch_mtac.rs`) має чотири канонічні
варіанти:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (тег `"has_capability"`, у
  ядрі `HasCapability { capability_tag }`): перевіряє, чи
  відповідає будь-яке повноваження в `shape.exposes` або
  `shape.requires` значенню `capability_tag` через
  `capability_tag(c)` / `c.tag()`. Оцінюється незалежно на обох
  формах, тому може дати всі чотири варіанти `InvariantStatus`.
- **`FoundationStable`** (тег `"foundation_stable"`): реляційна
  перевірка над парою — `HoldsBoth`, коли
  `base_shape.foundation == alt_shape.foundation`, інакше
  `HoldsNeither`.
- **`PublicApiUnchanged`** (тег `"public_api_unchanged"`):
  реляційна перевірка над парою — `HoldsBoth`, коли
  `base_shape.exposes == alt_shape.exposes`, інакше
  `HoldsNeither`.
- **`CustomProposition(description)`** (тег `"custom"`, у ядрі
  `Custom { name }`): варіант розширюваності без
  вбудованого обчислювача в ядрі; `proposition_holds`
  консервативно повертає `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — кількісна базова лінія {#3-2-archmetric-quantitative-baseline}

`ArchMetric` проєктує числові або категоріальні вимірювання із
`Shape` / `ModuleShape` у `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`
на боці Verum; `Integer(i64)` / `Float(f64)` /
`Categorical(String)` / `Unknown` на боці ядра).

Коли сторона, що викликає `evaluate_counterfactual`, передає
порожній зріз метрик, рушій запускає канонічну **11-метричну
базову лінію** (`ArchMetric::baseline_set()`):

| Варіант | Тег діагностики | Проєкція із `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | записи `Capability.Read` в `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | записи `Capability.Write` в `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | записи `Capability.Network` в `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1`, коли `shape.strict` дорівнює `true`, інакше `0` |

Дванадцятий розширюваний варіант, `CustomMetric(Text)` (у ядрі
`Custom { name }`, тег `"custom"`), проєктується в `UnknownMetric` /
`MetricValue::Unknown` як точка розширення для самохостингового
аналізу.

Кожен запис `MetricComparison` порівнює `base` і `alt` за
допомогою `MetricValue::equivalent` та встановлює
`diverges: !base.equivalent(&alt)`.

## 4. Схема `CounterfactualReport` {#4-the-counterfactualreport-schema}

Кожен виклик `evaluate_counterfactual` повертає
`CounterfactualReport` (`core/architecture/counterfactual.vr` та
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

Під час серіалізації з `schema_version: 1` звіт
`CounterfactualReport` має таку JSON-структуру (тут порівнюється
неанотована форма з формою, що експонує
`Capability.Read(ResourceTag.Logger)`):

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

Команда CLI `verum audit --counterfactual` записує зовнішню
оболонку звіту до `target/audit-reports/counterfactual.json`, що
містить поля `schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` та `entries` (по
одному об'єкту на кожен тест батареї з полями `entry`, `pair_name`,
`base_decision`, `alt_decision`, `expected_status`,
`observed_statuses`, `diverging_metric_count`, `overall_stable`,
`metric_comparisons`, `invariant_evaluations`, `pin_ok` та
`schema_version`).

## 5. Оброблення порожнього набору інваріантів {#5-empty-invariant-handling}

Коли `pair.stability_invariants` порожній, рушій встановлює
**`overall_stable: false`** з `invariant_evaluations: []` —
відмовляючись синтезувати позитивний вердикт стабільності з
відсутності доказів.

Обидві сторони забезпечують виконання цього контракту:

- Бік ядра (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  закріплено тестом `report_no_invariants_is_unstable_by_default`.
- Бік Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` повертає `false`,
  коли `r.invariant_evaluations.len() == 0`, закріплено через
  `empty_invariants_unstable_pin()`.
- Каталог антипатернів: подання `CounterfactualPair` із порожнім
  списком `stability_invariants` спричиняє
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. Стандартна батарея з п'яти тестів {#6-the-five-entry-default-battery}

`verum audit --counterfactual`
(`crates/verum_cli/src/commands/audit.rs`) запускає синтетичну
батарею з п'яти записів проти 11-метричної базової лінії
(`ArchMetric::baseline_set()`), щоб закріпити кожен варіант
`InvariantStatus`:

| № | Запис батареї | `pair_name` | Інваріант(и) | Очікуваний статус |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` проти `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (порожній `exposes` проти `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (порожній проти `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` проти порожнього) | `holds_base_only` (`HoldsBaseOnly`) |

Задіяно всі чотири варіанти `InvariantStatus`. Кожен запис
перевіряє, що спостережений рушієм статус збігається з
`expected_status` (`pin_ok: true`); `load_bearing` дорівнює
`true` лише тоді, коли закріплення проходить кожен запис батареї.

## 7. Читання звіту `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (та його симетричний двійник `HoldsAltOnly`)
сигналізує про те, що архітектурна властивість залежить від того,
яке саме рішення було обрано:

1. Перевірте `invariant_evaluations` у `CounterfactualReport`, щоб
   з'ясувати, яке саме `ArchProposition` повернуло `HoldsBaseOnly`
   або `HoldsAltOnly` (що встановило `overall_stable` у `false`).
2. Перевірте записи `metric_comparisons` із `diverges: true` та
   `diverging_metric_count`, щоб точно побачити, які саме лічильники
   повноважень, межові інваріанти, ступінь композиції, стратум,
   ступінь CVE або прапорець строгості змінилися між
   `base_decision` та `alt_decision`.
3. Визначте, чи є ця залежність навмисною:
   - **Навмисна** — повноваження чи поверхня API справді належить
     лише одній гілці; залиште рішення явним в архітектурному
     записі.
   - **Випадкова** — узгодьте альтернативну форму (або звузьте
     експоновану / вимагану поверхню повноважень) та повторно
     оцініть, доки кожен оголошений інваріант стабільності не
     повертатиме `HoldsBoth`.

## 8. Користувацькі контрфактичні сценарії {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` виконує вбудовану п'ятиелементну
батарею коректності; ця команда не завантажує таблиці користувацьких
сценаріїв із `verum.toml`. Користувацькі контрфактичні порівняння
конструюються програмно проти рушія ядра або подаються за
допомогою дзеркала даних на боці Verum:

- **Одинарна пара (ядро):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — передавання `&[]` для `metrics` автоматично оцінює всі 11
  базових метрик.
- **Пакет із багатьма альтернативами (ядро):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — оцінює одну базову форму проти зрізу пар
  `(alt_name, alt_shape)`, повертаючи по одному
  `CounterfactualReport` на кожну альтернативу з `pair_name`,
  відформатованим як `"{pair_name}::{alt_name}"`.
- **Поверхня аналізу на боці Verum:**
  `core.architecture.counterfactual` експонує `ArchMetric`,
  `MetricValue`, `InvariantStatus`, `MetricComparison`,
  `InvariantEvaluation`, `CounterfactualReport`, предикати над
  чистими даними (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) та аксіому-міст
  `@kernel_discharge("kernel_arch_counterfactual_engine")` під
  іменем `kernel_arch_counterfactual_engine`.

## 9. Таблиця диспетчеризації — предикати інваріантів {#9-the-dispatch-table-invariant-predicates}

Оцінювання інваріантів у
`crates/verum_kernel/src/arch_counterfactual.rs` статично
диспетчеризує чотири варіанти `ArchProposition` у функції
`evaluate_invariant` (з опорою на `proposition_holds` для
предикатів окремої форми):

| Варіант `ArchProposition` | Правило оцінювання в `evaluate_invariant` | Можливі результати `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth`, якщо рівні; `HoldsNeither`, якщо різні |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth`, якщо рівні; `HoldsNeither`, якщо різні |
| `HasCapability(tag)` | `proposition_holds` перевіряє `exposes ∪ requires` на наявність `c.tag() == tag` для кожної форми | Усі чотири варіанти (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Немає вбудованого обчислювача (`proposition_holds` повертає `false` на обох формах) | `HoldsNeither` |

На боці Verum модуль `core/architecture/counterfactual.vr` надає
відповідні допоміжні функції тегів і коректності над чистими
даними; сім із них безпосередньо закріплені тестом
`pin_counterfactual_helpers_present` у
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` також визначено в
`core/architecture/counterfactual.vr` поруч із цими сімома закріпленими
допоміжними функціями.)

## 10. Перехресні посилання {#10-cross-references}

- [Огляд антипатернів](./anti-patterns/overview.md) — повний
  каталог із 46 патернів, зокрема `AP-028 CounterfactualBrittleness`.
- [Спряження (Adjunctions)](./adjunctions.md) — споріднений
  аналізатор, що класифікує оборотні архітектурні рефакторинги
  (`F ⊣ G`).
- [MTAC](./mtac.md) — модально-темпоральний словник, який визначає
  `CounterfactualPair`, `Decision` та `ArchProposition`.
- [Протокол аудиту](./audit-protocol.md) — виконавець бар'єрів та
  інтеграція `verum audit --counterfactual`.
- [Верифікація → перевірки надійності](../verification/soundness-gates.md)
  — формалізація аудитних бар'єрів на рівні предикатів.
