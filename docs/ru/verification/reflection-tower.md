---
sidebar_position: 9
title: "Башня рефлексии — структурная диагностика"
description: "Инспектирование объявленных отпечатков универсумов и конечных выборок рефлексии с помощью verum audit --reflection-tower без смешивания их с проверенными математическими доказательствами."
slug: "/ru/docs/verification/reflection-tower"
locale: "ru"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Башня рефлексии {#reflection-tower}

`verum audit --reflection-tower` инспектирует объявленные отпечатки правил ядра,
четыре именованных дескриптора стадий рефлексии и конечные скалярные выборки по
индексам универсумов. Команда **не** воспроизводит доказательство непротиворечивости,
стабилизации мета-классификации, кардинальной границы или пустоты абсолютного
страта. Её поле `proof_status` всегда равно `structural_only`, а `load_bearing`
всегда равно `false`, даже когда выполняется каждая наблюдаемая структурная
диагностика.

:::caution{title="Всегда завершается с ненулевым кодом как гейт доказательства"}
Поскольку этот аудит не воспроизводит ни одной математической теоремы,
`verum audit --reflection-tower` завершается с кодом возврата `1` после записи
`target/audit-reports/reflection-tower.json`. Положительные структурные
диагностики не могут превратить отчёт `structural_only` в пройденный гейт
доказательства.
:::

Это различие определяет, как использовать отчёт. Он выявляет дрейф метаданных,
нарушения потолка отпечатка и регрессии в выборочных скалярных вычислениях.
Он не может установить универсальную теорему по конечному набору индексов,
превратить библиографическую ссылку в доказательство или обойти теоремы
Гёделя о неполноте.

## Быстрый старт {#quick-start}

Смоделируйте ограниченный обход стабилизации до неподвижной точки, отслеживаемый на разных стадиях башни рефлексии:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Вызов команды {#command-invocation}

```bash
# Человекочитаемая диагностическая таблица (также записывает JSON-отчёт)
verum audit --reflection-tower

# Машиночитаемый JSON схемы v4 в stdout (также записывает JSON-отчёт)
verum audit --reflection-tower --format json
```

Оба режима записывают полную полезную нагрузку JSON со значением
`schema_version: 4` в `target/audit-reports/reflection-tower.json` относительно
каталога манифеста проекта, выводят отформатированный отчёт в stdout и затем
завершаются с ненулевым кодом и диагностикой, указывающей на путь к отчёту.

## Что описывают четыре стадии {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` хранит четыре именованных
дескриптора стадий в каноническом порядке, каждый из которых сопоставлен с
историческим тегом `MsfsCitation` и путём в корпусе:

| Конструктор | Имя стадии | Тег стадии | Тег цитаты | Инспектируемые структурные данные | Что НЕ устанавливается |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Объявленные поправильные аксиомы ZFC и отпечаток недостижимых кардиналов (`kernel_meta_soundness_holds()`). | Что правила ядра выводимы или семантически корректны из этих допущений. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Повторно использует флаг базового отпечатка наряду с дескрипторами выборочных индексов (`k ∈ {0, 1, 2, 3, 7, 42}`) и конечным обходом стабильности (`k ∈ 0..=10`). | Стабилизация на каждом индексе универсума или категориальная эквивалентность лежащих в основе теорий. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Сравнивает `max_inaccessible_required()` по реестру из 7 правил с настроенным потолком (`<= 3`). | Теорема об относительной непротиворечивости для всей башни рефлексии. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Записывает константный граничный флаг модели (`true`) и исторический путь ссылки. | Несуществование математического объекта, удовлетворяющего исходному утверждению. |

Исторические имена API, такие как `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` и поля, содержащие `discharge`, сохранены для
совместимости с потребителями. Их булевы значения — это скалярные наблюдения,
а не обитатели высказываний, названных моделью. Авторитетные поля
`proof_status: "structural_only"` и `discharges: false` явно сопровождают их
в каждой записи стадии и выборки.

## Выборочные индексы и конечный обход стабильности {#sampled-indices-and-finite-stability-walk}

Когда `build_tower_report()` строит `ReflectionTowerReport`, он вычисляет
`discharge_at_universe_index(k)` на шести воспроизводимых индексах универсумов:
`k ∈ {0, 1, 2, 3, 7, 42}`.

Для каждого выборочного индекса `k`:

1. `synthesize_witness(k)` строит `ConstructiveMetaStabilisationWitness` с полями
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` и
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` вычисляет две скалярные диагностики:
   `kernel_truncate_to_level(k, 0)` и
   `kernel_straightening_equivalence(k)`.
3. Для `k = 0` значение `diagnostic_holds` равно `base_discharges()`. Для `k >= 1`
   значение `diagnostic_holds` требует истинности флагов свидетеля и обоих
   решений интринсиков.

Параллельно `walk_stability_up_to(10)` сравнивает индексы `k = 1..=10` с
дескриптором `k = 1`, чтобы проверить, остаются ли скалярные флаги инвариантными
на этом конечном интервале.

## Вложенный подблок `base_footprint` {#embedded-basefootprint-sub-block}

Отчёт JSON вкладывает объявленный отпечаток 7 правил `KernelRuleId` из
`verum_kernel::zfc_self_recognition` под ключом `base_footprint`:

| Правило (`KernelRuleId`) | Объявленные аксиомы ZFC | Объявленные недостижимые кардиналы |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

По всем семи правилам объединение охватывает шесть из девяти аксиом ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`)
и два недостижимых уровня (`κ_1`, `κ_2`), что даёт
`max_inaccessible_required: 2` (в пределах потолка `3`).

## Пример текстового вывода {#sample-plain-text-output}

Запуск `verum audit --reflection-tower` печатает таблицу стадий, выборочные
числовые наблюдения, сводные счётчики и путь к отчёту:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Обратите внимание на намеренное разделение в итоговой строке: все четыре стадии
и шесть выборок сообщают `✓ yes` для своих структурных диагностик, тогда как
`Stages discharged: 0/4` и `Constructive discharges held: 0/6` подтверждают
нулевое количество воспроизведённых доказательств.

## Схема JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` записывает следующую схему как в
stdout, так и в `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Справочник полей схемы {#schema-field-reference}

| Поле | Значение / Тип | Смысл |
|---|---|---|
| `schema_version` | `4` | Текущая версия схемы отчёта. |
| `discipline` | `"reflection_structure_inspection"` | Идентифицирует дисциплину аудита. |
| `proof_status` | `"structural_only"` | Данным аудитом не воспроизведено ни одного математического доказательства. |
| `load_bearing` | `false` | Структурные диагностики не закрывают заявленные обязательства доказательства. |
| `structurally_consistent` | `bool` | `true` тогда и только тогда, когда выполняются диагностики всех четырёх стадий, всех шести выборочных индексов и `walk_stability_up_to(10)` не сообщает о расхождениях. |
| `structurally_positive_stage_count` | `0..=4` | Число стадий со значением `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Число выборочных индексов со значением `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Число стадий с закрытым доказательством; никогда не является синонимом `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Число выборок с закрытым доказательством; никогда не является синонимом `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Наибольший объявленный индекс недостижимого кардинала по всему `KernelRuleId::full_list()`. |
| `stages[]` | массив из 4 объектов | Каждый содержит `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` и `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | массив из 6 объектов | Для каждого индекса (`0, 1, 2, 3, 7, 42`) содержит флаги свидетеля, булевы значения интринсиков, `diagnostic_holds`, `proof_status: "structural_only"` и `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Укладывается ли объединение всех 7 объявленных отпечатков правил в `ZFC + 2` недостижимых кардинала. |
| `base_footprint.rules[]` | массив из 7 объектов | Поправильный список аксиом ZFC, список недостижимых кардиналов, ссылка и проверка потолка. |

## Практические примеры интерпретации {#worked-interpretation-examples}

### 1. Разграничение структурной согласованности и закрытия доказательства в CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Конвейер CI, проверяющий `target/audit-reports/reflection-tower.json`, должен
считывать структурное состояние и авторитетность доказательства из разных полей:

- `structurally_consistent == true` и
  `base_footprint.declared_footprint_within_ceiling == true` подтверждают, что
  объявленный отпечаток 7 правил остаётся в пределах `ZFC + 2·κ`, выполняется
  сравнение с потолком `max_inaccessible_required <= 3`, а шесть выборочных
  индексов и обход стабильности `0..=10` внутренне согласованы.
- `proof_status == "structural_only"`, `load_bearing == false` и
  `discharged_stage_count == 0` подтверждают, что код завершения `1` ожидаем
  для гейта допуска доказательств: запуск этой команды не доказал ни одной
  теоремы рефлексии.

### 2. Диагностика нарушения потолка отпечатка или регрессии интринсика {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Если `structurally_consistent` стал равен `false`, инспектируйте отчёт сверху вниз:

1. Проверьте `base_footprint.declared_footprint_within_ceiling` и каждую запись
   правила в `base_footprint.rules[]`. Новое правило, превысившее потолок
   `ZFC + 2·κ`, переводит `REF^0` (`base_discharges()`) и `REF^≥1` в
   `diagnostic_holds: false`.
2. Проверьте `max_inaccessible_required`. Превышение значения `3` переводит
   `REF^ω` (`omega_bounded_discharges()`) в `diagnostic_holds: false`.
3. Проверьте `constructive_discharges_at_sampled_indices[]` на наличие
   `kernel_truncate_to_level_holds: false` или
   `kernel_straightening_equivalence_holds: false`, что указывает на изменение в
   `verum_kernel::intrinsic_dispatch`, а не на нарушение отпечатка.

### 3. Почему при `k = 0` значения `b_* = false`, а `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

При `k = 0` флаги свидетеля `b_pi_inf_inf_plus_1_equivalent` и
`b_universe_ascent_with_theory_idempotence` равны `false` по построению, так как
соглашение дескриптора включает ветвь положительных индексов только при `k >= 1`.
Строка `k = 0` по-прежнему сообщает `diagnostic_holds: true`, когда выполняется
`base_discharges()`.

## Граница доверия {#trust-boundary}

`VerificationVerdict::StructuralOnly` не позволяет агрегатору аудита (например,
`verum audit --bundle`) повышать положительные структурные диагностики до
статуса закрытых доказательств. Принятый нативный сертификат для какого-либо
постороннего утверждения не может закрыть эти оставшиеся обязательства рефлексии.

Чтобы установить любое из названных математических утверждений, предоставьте его
точную формальную формулировку, все допущения и терм доказательства, проверенный
относительно этой формулировки. Маршрут нативных доказательств воспроизводит
замкнутые суждения с помощью верификаторов подстановки и нормализации в
`verum_proof`. Сертификация на уровне исходного кода дополнительно требует
точной элаборации выбранного объявления исходного кода. Ни один из маршрутов не
выводит внешнюю метатеорему из флагов модели рефлексии.

Диагностическая модель расположена в `crates/verum_kernel/src/reflection_tower.rs`
(потребляет `crates/verum_kernel/src/zfc_self_recognition.rs`); сериализация CLI,
вывод отчёта и поведение кода выхода находятся в
`crates/verum_cli/src/commands/audit.rs`.

## Связанная документация {#related-documentation}

- [Аудит честности доказательств](./proof-honesty.md): структура тел доказательств и перечни свидетельств.
- [Экспорт доказательств](./proof-export.md): соответствие исходному коду и границы сертификатов.
- [Доверенное ядро](./trusted-kernel.md): реестр отпечатков 7 правил Слоя C и предикат мета-непротиворечивости.
- [Карта модулей ядра](./kernel-module-map.md): разграниченные поверхности верификации и аудита.
- [Протокол аудита](../architecture-types/audit-protocol.md): интерпретация отчётов по каждому гейту.
