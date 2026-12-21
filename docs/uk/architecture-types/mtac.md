---
sidebar_position: 12
title: "Модально-часове архітектурне числення (MTAC)"
description: "Міркування про те, КОЛИ ухвалюються архітектурні рішення, ХТО їх спостерігає та за ЯКОЇ модальності вони справджуються. Шість операторів MAL, п'ять канонічних спостерігачів, шість антипатернів."
slug: "/uk/docs/architecture-types/mtac"
locale: "uk"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Модально-часове архітектурне числення (MTAC) {#modal-temporal-architectural-calculus-mtac}

Статична архітектурна типізація відповідає на запитання, *що дозволено
просто зараз*. Реальні системи також потребують відповідей на запитання
*коли це було вирішено?*, *хто це спостерігає?* і *за якої модальності
це справджується?*. **Модально-часове архітектурне числення
(Modal-Temporal Architectural Calculus, MTAC)** — це розширення ATS-V у
виміри розгалуженого часу, архітектурних рішень, спостерігачів Йонеди
та модально-часової кваліфікації.

Класичні статичні нотації трактують архітектуру як окрему точку у
просторі форм. MTAC трактує архітектуру як функтор:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC додає примітиви у `core.architecture.mtac` (що дзеркально
відтворює `crates/verum_kernel/src/arch_mtac.rs`), які примусово
контролюють окремий клас антипатернів — дефектів, що стосуються *коли*,
*на якій гілці рішення* та *для якого спостерігача*, а не лише *що*.
Шість антипатернів MTAC (`AP-027` .. `AP-032`) живуть саме на цьому
рівні.

Ця сторінка охоплює примітиви, п'ять канонічних спостерігачів, шість
операторів модальної архітектурної логіки (MAL) і те, як із ними
працюють гейти аудиту.

## 1. Навіщо потрібен часово-модальний шар? {#1-why-a-temporal-modal-layer}

Три конкретні класи помилок, які суто статична типізація виявити не
може:

### 1.1 Часова неузгодженість {#1-1-temporal-inconsistency}

Архітектурні властивості кога не зберігають стабільності між
зафіксованими моментами часу. Те, що справджувалося в `t₀`, зазнає
дрейфу до `t₁`.

Приклад: `temporal_samples` кога фіксують `Foundation.Hott` у момент
`TimePoint.Now` і `Foundation.Cubical` у момент `TimePoint.Future(...)`
без явного моста фундаментів — інваріант `Always(FoundationStable)`
порушується вздовж траєкторії.

Це [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Контрфактична крихкість {#1-2-counterfactual-brittleness}

Контрфактична пара рішень оголошується без явних інваріантів
стабільності (`stability_invariants: []`), або інваріант стабільності
справджується лише на одній гілці підміни (`HoldsBaseOnly` /
`HoldsAltOnly`).

Приклад: оцінювання заміни між двома виборами транспорту чи фундаменту
без оголошення того, які саме `ArchProposition` (наприклад,
`PublicApiUnchanged` або `FoundationStable`) повинні витримати заміну,
заявляє про стабільність за відсутності доказів.

Це [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Порушення універсальної властивості {#1-3-universal-property-violation}

Висувається твердження про єдиність універсальної властивості без
свідка єдиності (`claimed_universal_property` задано за
`uniqueness_witness: None`). Без пред'явлення свідка ког не може
слугувати канонічною моделлю за Йонедою.

Приклад: ког заявляє гарантію єдиності універсальної властивості для
факторизації, не надавши ідентифікатора `uniqueness_witness`, який
розряджає єдиність.

Це [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. Набір примітивів MTAC {#2-the-mtac-primitive-set}

Модуль `core.architecture.mtac` у Verum (що дзеркально відтворює
`verum_kernel::arch_mtac`) визначає канонічні типи MTAC:

```verum
public type TimePoint is
    | Past(Int)              // секунди епохи Unix (конкретне минуле)
    | Now                    // поточний момент
    | Future(Int)            // прогнозована часова мітка
    | Counterfactual(Text);  // тег гілки альтернативної історії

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
    | EndUser(Text)          // вид (kind)
    | PeerCog(Text)          // шлях модуля (module_path)
    | Stakeholder(Text)      // роль (role)
    | Auditor(Text)          // вид аудиту (audit_kind)
    | Adversary(Text);       // модель загроз (threat_model)

public type ArchProposition is
    | HasCapability(Text)    // тег повноваження (capability_tag)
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
    | BoundedReversible(Int);  // вікно в секундах (window_seconds)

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

`TimePoint` утворює нелінійний частковий порядок (не строгий лінійний
порядок): `time_point_precedes` впорядковує `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, тоді як різні мітки `Counterfactual(branch)` є
непорівнянними (`time_counterfactual_branches_isolated()`).

На боці ядра (`verum_kernel::arch_mtac`) варіанти
`ModalAssertion::Counterfactual` та `ArchProposition::Custom`
використовують іменовані поля структур, що відповідають тим самим тегам
(`"counterfactual"` і `"custom"`), і закріплені між обома сторонами в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. П'ятирольовий набір спостерігачів {#3-the-five-roster-observer-set}

П'ять канонічних видів спостерігачів MTAC є вичерпними й повертаються
функцією `observer_full_canonical_roster()` (розмір закріплено рівним 5
через `observer_roster_size_invariant()`). За алгоритмічною лемою
Йонеди, застосованою до архітектури, `ModuleShape` кога однозначно
характеризується своїми проєкціями на всіх п'ятьох спостерігачів (див.
`core.architecture.yoneda.ShapeObservation`):

| Спостерігач | Тег | Поверхня проєкції |
|-------------|-----|-------------------|
| **`EndUser(kind)`** | `end_user` | Публічний інтерфейс: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Належність до композиції + межові повноваження (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Профіль рівня розгортання: `at_tier`, `foundation`, `lifecycle`, повноваження персистентності. |
| **`Auditor(audit_kind)`** | `auditor` | Повна проєкція `ModuleShape` (найсуворіший спостерігач). |
| **`Adversary(threat_model)`** | `adversary` | Поверхня атаки: `exposes` + вихідні мережеві повноваження й повноваження виконання. |

Спостерігачі *не* є системою прав доступу часу виконання — це проєкції
зображуваних функторів, які використовуються для еквівалентності за
Йонедою й атрибуції аудиту. Рефакторинг є еквівалентним за Йонедою лише
тоді, коли всі спостерігачі з повного п'ятирольового набору погоджуються
(закриття `AT-3` `kernel_arch_yoneda_canonical_roster_complete` відхиляє
підібрані підмножини).

Невідповідності реєстру спостерігача в текстах хроніки аудиту
відловлюються антипатерном смуги CVE-AH
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036),
який спрацьовує, коли роль спостерігача висуває твердження у
конфліктному реєстрі (наприклад, спостереження `EndUser` робить заяву в
реєстрі аудитора чи архітектурного закону). Це відрізняється від
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), який
спрацьовує на архітектурних рефакторингах, оголошених без їхнього
оберненого спряженого.

## 4. Шість модальних операторів {#4-the-six-modal-operators}

Шість операторів `ModalAssertion` утворюють **модальну архітектурну
логіку (Modal Architectural Logic, MAL)** — поєднуючи два модальні
оператори S4/S5, три часові оператори LTL та один контрфактичний
умовний оператор:

| Оператор | Позначення | Класифікація | Операційне значення |
|----------|------------|--------------|---------------------|
| `Necessity(A)` | `□ A` | Модальний (`modal_is_modal`) | `A` мусить справджуватися в кожному можливому майбутньому / на кожній гілці рішень. |
| `Possibility(A)` | `◇ A` | Модальний (`modal_is_modal`) | `A` справджується принаймні в одному можливому майбутньому / на одній гілці рішень. |
| `Eventually(A)` | `◇F A` | Часовий (`modal_is_temporal`) | `A` справджується в деякому майбутньому `TimePoint`. |
| `Always(A)` | `□G A` | Часовий (`modal_is_temporal`) | `A` справджується в кожному майбутньому `TimePoint`. |
| `Until(A, B)` | `A U B` | Часовий (`modal_is_temporal`) | `A` справджується доки не справдиться `B`. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Контрфактичний (ані модальний, ані часовий) | Якби `A` справджувалося за альтернативного рішення, справджувалося б `B`; міст до [контрфактичного рушія](./counterfactual.md). |

Фіксатор коректності `modal_temporal_disjoint()` примусово забезпечує,
що `modal_is_modal` та `modal_is_temporal` строго не перетинаються на
всіх шести варіантах, а `CounterfactualImpl` займає власну гілку.

## 5. Діагностичний контекст {#5-the-diagnostic-context}

Тип `verum_kernel::arch_anti_pattern::DiagnosticContext` у ядрі несе
вхідні слоти MTAC, які споживають перевіряльники фази пакета:

| Поле в `DiagnosticContext` | Тип (ядро) | Що відстежує |
|----------------------------|------------|--------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Зафіксовані форми в різних моментах часу для перевірки часової стабільності. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Підміни рішень і їхні оголошені `stability_invariants`. |
| `refactorings_without_adjoint` | `Vec<String>` | Рефакторинги, заявлені без свідка оберненого спряженого. |
| `claimed_universal_property` | `Option<String>` | Твердження про єдиність універсальної властивості, прикріплене до кога. |
| `uniqueness_witness` | `Option<String>` | Терм-свідок, що розряджає `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Оголошені майбутні еволюції та їхні рядки тригерів. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Прапорці погодження за кожним спостерігачем для рефакторингу, заявленого як еквівалентний за Йонедою. |

Кожен антипатерн MTAC споживає свої виділені слоти, тоді як `AP-036` у
смузі CVE-AH споживає `observer_role_register_mismatches`:

| Антипатерн | Споживані поля |
|------------|----------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Спряження — рефакторинг як типізоване перетворення {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` є точкою входу до
[аналізатора спряжень](./adjunctions.md), який розпізнає **чотири
канонічні архітектурні спряження** (плюс `CustomAdjunction(Text)`) і
формує їхні маніфести збереження/надбання:

- **Inline ⊣ Extract** (`InlineExtract`) — вбудовування модуля/помічника
  за місцем (ліве спряжене) проти винесення його в окремий ког (праве
  спряжене).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — конкретизація
  узагальненого інтерфейсу (ліве) проти піднесення конкретного
  інтерфейсу до узагальненого (праве).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — розбиття кога на
  підкоги (ліве) проти злиття підкогів в один (праве).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — посилення межових
  інваріантів у `preserves` (ліве) проти їх послаблення (праве).

Для кожної розпізнаної пари аналізатор верифікує дзеркальну симетрію
(`adjunction_witness_is_adjoint_of(f, g)`) та формує **маніфест
збереження/надбання** (`PreservedCoverage` і `GainedCoverage`). Хроніки
аудиту архівують ці маніфести, завдяки чому сама історія архітектурної
еволюції проєкту стає піддатною аудиту.

## 7. Смуга антипатернів MTAC {#7-the-mtac-anti-pattern-band}

Усі шість антипатернів MTAC (`AP-027` .. `AP-032`) спрацьовують на
**фазі пакета (`bundle`)** — їм потрібні багатоточкові часові зрізи,
пари рішень, свідки рефакторингу або проєкції спостерігачів по всьому
графу проєкту, а не окремий статичний AST модуля.

Коротке зведення:

- **AP-027 TemporalInconsistency** — фундамент дрейфує між двома або
  більше зафіксованими моментами часу в `temporal_samples` (помилка).
- **AP-028 CounterfactualBrittleness** — `CounterfactualPair` оголошує
  порожній список `stability_invariants` (попередження).
- **AP-029 MissedAdjoint** — рефакторинг оголошено без його оберненої
  спряженої пари (попередження).
- **AP-030 UniversalPropertyViolation** — висунуто твердження про
  єдиність універсальної властивості за `uniqueness_witness: None`
  (помилка).
- **AP-031 PhantomEvolution** — оголошена `ArchEvolution` має порожній
  тригер або тригер `"never"` (попередження).
- **AP-032 YonedaInequivalentRefactor** — рефакторинг, заявлений як
  еквівалентний за Йонедою, змінює принаймні одну проєкцію спостерігача
  в `yoneda_observer_diff` (помилка).

Невідповідності рольового реєстру спостерігача в текстах хроніки аудиту
відловлюються антипатерном зі смуги CVE-AH
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036),
а не антипатерном MTAC.

Кожен із них повністю специфікований у розділі
[Модально-часові антипатерни](./anti-patterns/mtac.md).

## 8. Практичний приклад — еволюція та модальні зобов'язання {#8-worked-example-evolution-and-modal-commitments}

Безпосереднє використання типів даних `core.architecture.mtac` у коді
Verum для оголошення розв'язаного рішення щодо ротації ключів,
оборотного шляху еволюції та контрфактичної пари стабільності:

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

Що перевіряють перевірки MTAC на цих даних:

- `trigger` непорожній і не дорівнює `"never"`
  (`"key_age_exceeds_90_days"`) — `AP-031 PhantomEvolution` не
  спрацьовує.
- `stability_invariants` непорожній (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` не
  спрацьовує.
- Обидва значення `Decision` розв'язуються в оголошені варіанти
  (`decision_is_resolved` повертає `true`).

На рівні атрибутів `verum_kernel::arch_parse::parse_mtac_decision` також
розбирає допоміжну форму `@mtac_decision(...)` із безпараметровими
іменами варіантів (`TimePoint.Now`, будь-яке з п'яти імен `Observer`,
`ArchProposition.FoundationStable` / `PublicApiUnchanged` та будь-яку із
шести модальностей MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Чому MTAC є частиною ATS-V, а не системи властивостей {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Природне запитання: *чому MTAC є архітектурним, а не по-функційним?*
Дві причини:

1. **Гранулярність.** MTAC відстежує рішення та шляхи еволюції протягом
   *усього життєвого циклу проєкту* — рішення щодо фундаменту чи
   композиції, ухвалене у v1.0, може залишатися опорним у v3.5.
   Модальні анотації на кожній функції багаторазово збільшили б тягар
   анотування, не додаючи точності.
2. **Проєкції спостерігачів.** Канонічний п'ятирольовий набір
   спостерігачів (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
   `Adversary`) проєктує `ModuleShape` кога (`exposes`, `requires`,
   `foundation`, `at_tier`, `lifecycle`, `composes_with`). Ці проєкції
   за своєю природою належать до рівня кога й корпусу.

Тому MTAC живе в архітектурній поверхні, де рішення, еволюції та
еквівалентності спостерігачів перевіряються над формами та фіксуються в
хроніці аудиту.

## 10. Перехресні посилання {#10-cross-references}

- [Антипатерни MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Контрфактичні міркування](./counterfactual.md) — рушій, який оцінює
  `CounterfactualPair` та `InvariantStatus`.
- [Спряження](./adjunctions.md) — чотири канонічні архітектурні
  спряження.
- [Протокол аудиту](./audit-protocol.md) — гейти (`--counterfactual`,
  `--adjunctions`, `--yoneda`, `--bundle`), які споживають примітиви
  MTAC.
- [Операціоналізація](./operationalisation.md) — допоміжні функції
  MTAC над чистими даними та фіксатори коректності в
  `core.architecture.mtac`.
- [Три ортогональні осі](./orthogonality.md) — чому MTAC є
  архітектурним, а не по-функційним.
