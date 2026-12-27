---
sidebar_position: 9
title: "Вежа рефлексії — структурна діагностика"
description: "Перевіряйте задекларовані сліди універсумів і скінченні вибірки рефлексії за допомогою verum audit --reflection-tower, не плутаючи їх із перевіреними математичними доведеннями."
slug: "/uk/docs/verification/reflection-tower"
locale: "uk"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Вежа рефлексії {#reflection-tower}

`verum audit --reflection-tower` перевіряє задекларовані сліди правил ядра,
чотири іменовані дескриптори етапів рефлексії та скінченні скалярні вибірки
за індексами універсумів. Він **не** відтворює доведення несуперечності,
стабілізації метакласифікації, кардинальної межі чи порожнього абсолютного
шару. Його поле `proof_status` завжди має значення `structural_only`, а
`load_bearing` — завжди `false`, навіть коли виконується кожна
спостережувана структурна діагностика.

:::caution{title="Завжди завершується ненульовим кодом як шлюз доведень"}
Оскільки жодна математична теорема цим аудитом не відтворюється, команда
`verum audit --reflection-tower` завершується зі статусом `1` після запису
`target/audit-reports/reflection-tower.json`. Позитивна структурна діагностика
не може перетворити звіт `structural_only` на пройдений шлюз доведень.
:::

Це розрізнення визначає, як використовувати звіт. Він виявляє розбіжності в
метаданих, порушення стелі сліду та регресії у вибіркових скалярних
обчисленнях. Він не може встановити універсальну теорему зі скінченної
множини індексів, перетворити бібліографічне посилання на доведення або обійти
теореми Геделя про неповноту.

## Швидкий старт {#quick-start}

Змоделюйте обмежений обхід стабільності нерухомої точки, що відстежується на етапах вежі рефлексії:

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

## Виклик команди {#command-invocation}

```bash
# Людиночитабельна таблиця діагностики (також записує JSON-звіт)
verum audit --reflection-tower

# Машиночитабельний JSON схеми v4 у stdout (також записує JSON-звіт)
verum audit --reflection-tower --format json
```

Обидва режими записують повний JSON-вміст зі значенням `schema_version: 4` у
файл `target/audit-reports/reflection-tower.json` відносно каталогу маніфесту
проєкту, виводять відформатований звіт у stdout, а потім завершуються з
ненульовим кодом і діагностикою, що вказує на шлях до цього звіту.

## Що описують чотири етапи {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` зберігає чотири іменовані
дескриптори етапів у канонічному порядку, кожен у парі з історичним тегом
`MsfsCitation` і шляхом у корпусі:

| Конструктор | Назва етапу | Тег етапу | Тег посилання | Перевірені структурні дані | Що не встановлено |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Задекларовані поправильні аксіоми ZFC і слід недосяжних кардиналів (`kernel_meta_soundness_holds()`). | Що правила ядра виводяться з цих припущень або є семантично коректними. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Повторно використовує прапорець базового сліду разом із дескрипторами вибіркових індексів (`k ∈ {0, 1, 2, 3, 7, 42}`) і скінченним обходом стабільності (`k ∈ 0..=10`). | Стабілізація на кожному індексі універсуму або категорійна еквівалентність базових теорій. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Порівнює `max_inaccessible_required()` у реєстрі із 7 правил із налаштованою стелею (`<= 3`). | Теорема відносної несуперечності для всієї вежі рефлексії. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Фіксує константний граничний прапорець моделі (`true`) та історичний шлях посилання. | Неіснування математичного об'єкта, що задовольняє вихідне твердження. |

Історичні імена API на кшталт `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` та поля, що містять `discharge`, збережені для
сумісності зі споживачами. Їхні булеві значення є скалярними спостереженнями,
а не населювачами висловлювань, названих моделлю. Авторитетні поля
`proof_status: "structural_only"` і `discharges: false` супроводжують їх явно
в кожному записі етапу та вибірки.

## Вибіркові індекси та скінченний обхід стабільності {#sampled-indices-and-finite-stability-walk}

Коли `build_tower_report()` конструює `ReflectionTowerReport`, вона обчислює
`discharge_at_universe_index(k)` на шести відтворюваних індексах універсумів:
`k ∈ {0, 1, 2, 3, 7, 42}`.

Для кожного вибіркового індексу `k`:

1. `synthesize_witness(k)` будує `ConstructiveMetaStabilisationWitness` із
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` і
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` обчислює дві скалярні діагностики:
   `kernel_truncate_to_level(k, 0)` та
   `kernel_straightening_equivalence(k)`.
3. Для `k = 0` значення `diagnostic_holds` дорівнює `base_discharges()`. Для
   `k >= 1` значення `diagnostic_holds` вимагає істинності прапорців свідка
   та обох рішень інтринсиків.

Паралельно `walk_stability_up_to(10)` порівнює індекси `k = 1..=10` із
дескриптором `k = 1`, щоб перевірити, чи залишаються скалярні прапорці
інваріантними на цьому скінченному інтервалі.

## Вбудований підблок `base_footprint` {#embedded-basefootprint-sub-block}

JSON-звіт вбудовує задекларований 7-правильний слід `KernelRuleId` із
`verum_kernel::zfc_self_recognition` під ключем `base_footprint`:

| Правило (`KernelRuleId`) | Задекларовані аксіоми ZFC | Задекларовані недосяжні |
|---|---|---|
| `K-Refine` | Виокремлення (Separation), Підстановка (Replacement), Фундація (Foundation) | — |
| `K-Univ` | Підстановка (Replacement), Пара (Pairing), Об'єднання (Union), Булеан (PowerSet) | `κ_1`, `κ_2` |
| `K-Pos` | Фундація (Foundation), Виокремлення (Separation) | — |
| `K-Norm` | Фундація (Foundation), Підстановка (Replacement), Виокремлення (Separation) | `κ_1` |
| `K-FwAx` | Пара (Pairing), Об'єднання (Union), Виокремлення (Separation) | — |
| `K-Adj-Unit` | Підстановка (Replacement), Пара (Pairing), Об'єднання (Union) | `κ_1` |
| `K-Adj-Counit` | Підстановка (Replacement), Пара (Pairing), Об'єднання (Union) | `κ_1` |

У межах усіх семи правил об'єднання покриває шість із дев'яти аксіом ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`) і
два рівні недосяжності (`κ_1`, `κ_2`), що дає `max_inaccessible_required: 2`
(у межах стелі `3`).

## Приклад текстового виведення {#sample-plain-text-output}

Запуск `verum audit --reflection-tower` виводить таблицю етапів, вибіркові
числові спостереження, підсумкові лічильники та шлях до звіту:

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

Зверніть увагу на свідоме розмежування в підсумковому рядку: усі чотири етапи
та шість вибірок звітують `✓ yes` для своїх структурних діагностик, тоді як
`Stages discharged: 0/4` і `Constructive discharges held: 0/6` підтверджують
нуль відтворених доведень.

## Схема JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` записує таку схему як у
stdout, так і в `target/audit-reports/reflection-tower.json`:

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

### Довідник полів схеми {#schema-field-reference}

| Поле | Значення / Тип | Зміст |
|---|---|---|
| `schema_version` | `4` | Поточна версія схеми звіту. |
| `discipline` | `"reflection_structure_inspection"` | Ідентифікує дисципліну аудиту. |
| `proof_status` | `"structural_only"` | Жодного математичного доведення цим аудитом не відтворено. |
| `load_bearing` | `false` | Структурна діагностика не розвантажує заявлені зобов'язання доведення. |
| `structurally_consistent` | `bool` | `true` тоді й лише тоді, коли всі чотири діагностики етапів виконуються, усі шість вибіркових індексів виконуються, а `walk_stability_up_to(10)` не виявляє розбіжностей. |
| `structurally_positive_stage_count` | `0..=4` | Кількість етапів із `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Кількість вибіркових індексів із `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Кількість етапів із розвантаженим доведенням; ніколи не є псевдонімом для `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Кількість вибірок із розвантаженим доведенням; ніколи не є псевдонімом для `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Найбільший задекларований індекс недосяжного кардинала в `KernelRuleId::full_list()`. |
| `stages[]` | масив із 4 об'єктів | Кожен містить `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` та `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | масив із 6 об'єктів | Для кожного індексу (`0, 1, 2, 3, 7, 42`) містить прапорці свідка, булеві значення інтринсиків, `diagnostic_holds`, `proof_status: "structural_only"` та `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Чи залишається об'єднання всіх 7 задекларованих слідів правил у межах ZFC + 2 недосяжні кардинали. |
| `base_footprint.rules[]` | масив із 7 об'єктів | Поправильний перелік аксіом ZFC, перелік недосяжних, посилання та перевірка стелі. |

## Приклади інтерпретації {#worked-interpretation-examples}

### 1. Розрізнення структурної узгодженості та розвантаження доведень у CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Конвеєр CI, що інспектує `target/audit-reports/reflection-tower.json`, має
зчитувати структурну справність та авторитет доведень із різних полів:

- `structurally_consistent == true` та
  `base_footprint.declared_footprint_within_ceiling == true` підтверджують, що
  задекларований 7-правильний слід залишається в межах `ZFC + 2·κ`, порівняння
  зі стелею `max_inaccessible_required <= 3` виконується, а шість вибіркових
  індексів разом з обходом стабільності `0..=10` залишаються внутрішньо
  узгодженими.
- `proof_status == "structural_only"`, `load_bearing == false` та
  `discharged_stage_count == 0` підтверджують, що код виходу `1` є очікуваним
  для шлюзу допуску доведень: виконання цієї команди не довело жодної теореми
  рефлексії.

### 2. Діагностика перевищення стелі сліду або регресії інтринсиків {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Якщо `structurally_consistent` стає `false`, проінспектуйте звіт згори вниз:

1. Перевірте `base_footprint.declared_footprint_within_ceiling` та кожен запис
   правила в `base_footprint.rules[]`. Щойно додане правило, що перевищує
   стелю `ZFC + 2·κ`, перемикає `REF^0` (`base_discharges()`) і `REF^≥1` у
   `diagnostic_holds: false`.
2. Перевірте `max_inaccessible_required`. Перевищення `3` перемикає `REF^ω`
   (`omega_bounded_discharges()`) у `diagnostic_holds: false`.
3. Перевірте `constructive_discharges_at_sampled_indices[]` на наявність
   `kernel_truncate_to_level_holds: false` або
   `kernel_straightening_equivalence_holds: false`, що вказує на зміну у
   `verum_kernel::intrinsic_dispatch`, а не на порушення сліду.

### 3. Чому при `k = 0` маємо `b_* = false`, тоді як `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

При `k = 0` прапорці свідка `b_pi_inf_inf_plus_1_equivalent` і
`b_universe_ascent_with_theory_idempotence` мають значення `false` за
побудовою, оскільки конвенція дескриптора вмикає гілку додатних індексів
лише для `k >= 1`. Рядок `k = 0` усе одно звітує `diagnostic_holds: true`,
коли виконується `base_discharges()`.

## Межа довіри {#trust-boundary}

`VerificationVerdict::StructuralOnly` запобігає тому, щоб агрегація аудиту
(як-от `verum audit --bundle`) підвищувала позитивні структурні діагностики
до розвантажених доведень. Прийнятий нативний сертифікат для якогось іншого
непов'язаного твердження не може розвантажити ці залишкові зобов'язання рефлексії.

Щоб встановити будь-яке з названих математичних тверджень, надайте його точне
формальне формулювання, усі припущення та терм доведення, перевірений щодо
цього твердження. Маршрут нативних доведень відтворює закриті судження за
допомогою перевіряльників підстановки та нормалізації у `verum_proof`.
Сертифікація на рівні джерельного коду також вимагає точного розгортання
(elaboration) вибраного оголошення джерельного коду. Жоден із маршрутів не
виводить зовнішню метатеорему з прапорців моделі рефлексії.

Діагностична модель міститься в `crates/verum_kernel/src/reflection_tower.rs`
(використовує `crates/verum_kernel/src/zfc_self_recognition.rs`); серіалізація
CLI, формування звіту та поведінка виходу — в
`crates/verum_cli/src/commands/audit.rs`.

## Пов'язана документація {#related-documentation}

- [Аудит чесності доведень](./proof-honesty.md): форма тіла доведення та інвентарі свідчень.
- [Експорт доведень](./proof-export.md): відповідність джерельному коду та межі сертифікатів.
- [Довірене ядро](./trusted-kernel.md): реєстр 7-правильного сліду Шару C та предикат метакоректності.
- [Карта модулів ядра](./kernel-module-map.md): окремі поверхні верифікації та аудиту.
- [Протокол аудиту](../architecture-types/audit-protocol.md): інтерпретація звітів для кожного шлюзу.
