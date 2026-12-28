---
sidebar_position: 10
title: "Корпус (Corpus) — міжкогові примітиви"
description: "Сторона корпусу в ATS-V: варіанти CorpusInvariant, оголошення @arch_corpus, транзитивний обхідник сусідів (AP-019 / AP-024) та міжфундаментні мости. Архітектурний примітив, розташований на рівень вище за індивідуальний Shape кожного кога."
slug: "/uk/docs/architecture-types/primitives/corpus"
locale: "uk"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Корпус (Corpus) — міжкогові примітиви {#corpus-cross-cog-primitives}

Вісім примітивів рівня окремого кога ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
описують архітектурний намір *одного кога*. Деякі архітектурні дефекти
не є властивостями одного кога: вони проявляються лише тоді, коли два
або більше когів компонуються разом. **Примітиви корпусу** — це
механізм для таких міжкогових перевірок.

Ця сторінка завершує каталог примітивів. Там, де примітиви окремого
кога відповідають на запитання «який вигляд має *цей* ког?», примітиви
корпусу відповідають на запитання «який вигляд має *весь граф когів* у
сукупності?»

## 1. Навіщо потрібен окремий примітив {#1-why-a-separate-primitive}

Перевірки `@arch_module(...)` на рівні окремого кога спрацьовують під
час компіляції самого цього кога — дисципліна повноважень, цілісність
життєвого циклу та каталог із 46 патернів (`AP-001`..`AP-046`)
архітектурних дефектів. Проте ког сам по собі не може знати такого:

- Чи утворює його ланцюг `composes_with` багатоперехідний цикл.
- Чи є заявлений ним фундамент *узгодженим* із кожним когом, до якого
  він транзитивно досягає.
- Чи *відкриті* повноваження з його `requires` якимось іншим когом
  деінде в корпусі (або зареєстровані як зовнішні).
- Чи не знижує якийсь ког за два або більше переходи свій життєвий
  цикл нижче за ранг, заявлений цим когом.

Кожна з цих характеристик є емерджентною властивістю всього графа
композиції. ATS-V моделює їх за допомогою схеми атрибута
`@arch_corpus(...)` і функції
`verum_kernel::arch_corpus::verify_corpus` (яка виконується тестами
ядра та командою `verum audit --arch-discharges` через `arch_probe`),
поруч із CLI-обхідником усього корпусу `verum audit --arch-corpus`.
(Сьогодні `parse_arch_corpus` іще не має викликів у компіляторі чи CLI,
а `verum audit --arch-corpus` запускає рушій перевірки антипатернів
окремого кога над анотованими модулями, а не викликає `verify_corpus`
напряму.) Поверхня на боці Verum
розташована в
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
реалізація на боці ядра — у
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Чотири канонічні інваріанти корпусу {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Розмір реєстру зафіксовано рівно на **4** (примусово перевіряється
функцією `corpus_invariant_roster_size_invariant()` на боці Verum і
`architectural_pin_4_invariants_in_canonical_list` у ядрі; див.
[міжсторонні тести-фіксатори](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

Транзитивне замикання ребер `composes_with` є DAG. Це властивість рівня
корпусу, а не окремого кога, оскільки виявлення циклів потребує повного
графа: локальне оголошення кога `A` про композицію з `B` не містить
жодної інформації про те, чи досягає `B` (або транзитивне замикання
`B`) кога `A`.

Ядро виконує пошук циклів у глибину (`check_no_circular_dependencies`)
по графу `composes_with`, починаючи з кожного кога, і видає
`CorpusViolation` із переліком усіх когів, які беруть участь у циклі, в
`affected_cogs` (охоплюючи як прямі петлі на себе, так і
багатоперехідні кільця).

**Примітка**: дефект окремого кога
[`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
перевіряє участь у циклі для окремого кога відносно переданого
`composes_graph`; `NoCircularDependencies` агрегує всі циклічні коги в
межах усього корпусу в єдиний звіт рівня корпусу.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Кожна пара когів `(A, B)` у корпусі повинна належати до сумісних
фундаментів:

- Якщо `A.foundation == B.foundation`, пара є узгодженою тривіально.
- Якщо `A.foundation` прямо поглинається `B.foundation` (або навпаки)
  за канонічними включеннями `Mltt → Cic` та `Hott → Cubical`, пара є
  узгодженою без мосту.
- Інакше `check_foundation_consistency` повідомляє про `CorpusViolation`
  (вона перевіряє рівність і пряме поглинання серед форм у корпусі,
  не звертаючись до `foundation_bridges` чи маркерів `@framework(...)`;
  явні мости документують межу для ручного аудиту та аудиту аксіом
  фреймворків).

Без мосту уточнення, коректні у фундаменті `A`, можуть обчислюватися
несумісно у фундаменті `B`. Прямі розбіжності між сусідами спричиняють
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005);
багатоперехідні ланцюги спричиняють
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
через транзитивний обхідник сусідів (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Жоден ког у корпусі не може оголошувати `stratum: MsfsStratum.LAbs`.
`LAbs` — це порожня абсолютна межа, виключена теоремою AFN-T α (MSFS
Theorem 5.1), на яку ніколи не може претендувати продуктивний ког.
Дефект окремого кога
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
перехоплює локальне оголошення; `NoLAbsClaim` є його страхувальним
дзеркалом на гейті корпусу для кожного кога в реєстрі.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Для кожного кога `A` у корпусі кожен запис із `A.requires` повинен
задовольняти принаймні одну з умов:

- Певний ког `B` у корпусі відкриває відповідне повноваження
  (`B.exposes` містить його).
- Це користувацьке повноваження, тег якого міститься в базовій
  канонічній онтології повноважень
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 базових записів: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`, з яких `config_admin` і
  `kernel_intrinsic` встановлюють `transfers_privilege: true`).

Без замикання корпус має *незадоволені вимоги* — ког запитує
повноваження, якого ані жоден суміжний ког не відкриває, ані базова
онтологія не реєструє як зовнішнє.

## 3. Структуровані діагностичні типи {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

На боці Rust-ядра (`verum_kernel::arch_corpus::CorpusViolation`) перше
поле називається `invariant: CorpusInvariant`. `CorpusReport` — це
агрегований підсумок. Порожній список `violations` означає, що корпус
пройшов усі чотири інваріанти:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Супутні допоміжні функції над чистими даними в `core.architecture.corpus`
включають `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`
і `corpus_report_empty`. У CLI команда `verum audit --arch-corpus`
запускає міжкоговий аналіз усього корпусу та завершується з ненульовим
кодом виходу, якщо виявлено порушення.

## 4. Анотація — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Тоді як `@arch_module(...)` анотує окремий ког, `@arch_corpus(...)`
є схемою атрибута кореневого рівня для багатокогового бінарного файлу
або бібліотеки. Парсер ядра
(`verum_kernel::arch_parse::parse_arch_corpus` — наразі виконується
лише модульними тестами ядра й іще не підключений до компілятора чи
драйвера CLI) розбирає два необов'язкові іменовані поля у
`verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>`, який вибирає, які
  інваріанти перевіряти (пропуск поля або передача `[]` за
  замовчуванням активує всі чотири базові інваріанти).
- **`foundation_bridges`** — список двоелементних кортежів
  `(peer_cog, framework_corpus_label)`, які дозволяють міжфундаментну
  композицію для названого суміжного кога.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Передача нерозпізнаних імен полів до `@arch_corpus(...)` спричиняє
`ArchParseError.UnknownField`. Якщо `invariants` опущено, за
замовчуванням застосовується повний канонічний реєстр із 4 інваріантів.

## 5. Транзитивний обхідник сусідів (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Два антипатерни з каталогу 46 патернів виконують **багатоперехідний**
аналіз корпусу — вони спрацьовують, коли ланцюг `composes_with`
завдовжки `≥ 2` досягає кога, що порушує предикат, доповнюючи
одноперехідні перевірки `AP-005` і `AP-009`:

| Антипатерн | Предикат (глибина ≥ 2) | Розв'язувач |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` і жоден із них прямо не поглинає інший | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` уздовж ланцюга | `resolve_transitive_lifecycle_regressions` |

Спільний теоретико-графовий примітив живе у
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
як обхідник у глибину (DFS), що експортує `for_each_transitive_peer`:

| Параметр | Роль |
|----------|------|
| `start`    | Ім'я початкового кога (`&str`). |
| `registry` | Реєстр форм когів (`&BTreeMap<String, Shape>`), проіндексований за іменем. |
| `visit`    | Функція зворотного виклику, що викликається один раз для кожного досяжного сусіда й повертає `ControlFlow<()>`. |

Обхідник видає `PeerVisit { path, shape }` для кожного досяжного кога
на глибині `≥ 1` (сам `start` не видається), де `path` фіксує ланцюг
від `start` до відвіданого кога включно. Розв'язувачі окремих
антипатернів фільтрують за `visit.depth() >= 2` (еквівалентно
`path.len() >= 3`, оскільки глибина 1 уже покрита `AP-005` і `AP-009`).

### 5.1 Навіщо потрібен спільний обхідник {#5-1-why-a-shared-walker}

Консолідація обходу DFS, дедуплікації циклів та обмеження глибини в
одному модулі ядра запобігає розходженню між багатоперехідними
перевірками:

- **Узгоджена семантика циклів** — кожен транзитивний перевіряльник
  поділяє ту саму дедуплікацію через множину відвіданих вузлів.
- **Спільна межа глибини** — єдина константа `MAX_TRANSITIVE_DEPTH`
  обмежує всі транзитивні обходи.
- **Єдина точка повторного використання** — додаткові багатоперехідні
  перевірки (такі як багатоперехідний аналіз
  `AP-022 CapabilityLaundering`) будуються на `for_each_transitive_peer`,
  а не дублюють логіку DFS.

### 5.2 Запобігання циклам {#5-2-cycle-prevention}

Графи `composes_with` мають бути ациклічними (`AP-003` і
`NoCircularDependencies` забезпечують ациклічність). Обхідник усе одно
захищається від циклів, коли `AP-003` ще не спрацював або реєстр
заповнений частково: ім'я кожного відвіданого кога записується до
`BTreeSet<String>`, і повторне відвідування вже баченого кога
негайно перериває гілку.

### 5.3 Обмеження глибини {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` обмежує глибину рекурсії на зловмисних або
вироджених графах. Коли `path.len() >= MAX_TRANSITIVE_DEPTH`, обхідник
припиняє занурюватися глибше вздовж цієї гілки та продовжує решту
обходу без видачі глибших відвідувань.

## 6. Міжфундаментні мости — `@framework(...)` {#6-cross-foundation-bridges-framework}

Коли корпус змішує фундаменти, що не перебувають у канонічному
відношенні поглинання (наприклад, `Foundation.ZfcTwoInacc` і
`Foundation.Cic`), цитування мосту фіксується на мостовому оголошенні
через `@framework(bridge_corpus, "...")`, тоді як міжрівневі переходи
використовують окремий атрибут `@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Атрибут / різновид | Розряджає / позначає | Примітки |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Цитування мосту фундаментів | Перелічується `verum audit --framework-axioms`; називає цитований функтор інтерпретації без його повторного доведення в ядрі (не пригнічує `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Список мостів рівня корпусу `(peer_cog, corpus_label)` | Розбирається `verum_kernel::arch_parse::parse_arch_corpus` (покрито модульними тестами ядра; іще не підключено до перевірок компілятора/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Анотація міжрівневого виклику | Розбирається `verum_kernel::arch_parse::parse_bridge_tier` (іще не враховується в `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Цитування розрядки ядра ATS-V | Документує контракт розрядки на боці ядра |

Маркери `@framework(...)` прозоро фіксують довірену межу, щоб аудитори
(або зовнішні артефакти доведень у
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
могли переглянути кожне міжфундаментне зобов'язання через
`verum audit --framework-axioms` і `verum audit --foundation-profiles`.

## 7. Дисципліна окремого кога, що замикає корпус {#7-per-cog-discipline-that-closes-the-corpus}

Кілька анотацій ATS-V рівня окремого кога є опорними для перевірок
корпусу, навіть попри те, що вони оголошують локальні факти про один
ког:

| Оголошення окремого кога | Замикання корпусу, що його споживає |
|---|---|
| `composes_with: [...]` | Ребро графа `NoCircularDependencies` + транзитивний обхідник сусідів |
| `foundation: F` | Попарна перевірка `FoundationConsistency` + `AP-019` |
| `stratum: S` | Фільтр `NoLAbsClaim` (відхиляє `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Сполучення постачальника й споживача в `CapabilityClosure` |
| `lifecycle: L` | Аналіз ланцюгів транзитивної регресії життєвого циклу `AP-024` |

У цьому полягає важіль ATS-V: кожне твердження окремого кога
безпосередньо живить інваріанти рівня корпусу. Окремі коги оголошують
лише власний локальний `ModuleShape`; перевіряльник корпусу виводить
міжкогові властивості з реєстру.

## 8. Композиція з `@arch_module` {#8-composition-with-archmodule}

Кожен ког у багатокоговому корпусі оголошує свій локальний намір через
`@arch_module(...)`; корінь корпусу оголошує міжкогову дисципліну через
`@arch_corpus(...)`. Обидва поєднуються *через агрегацію*:

```verum
// на рівні кога (є в кожного кога в корпусі)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// корінь корпусу (один на бінарний файл або бібліотеку)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Під час компіляції фаза ATS-V запускає
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` для кожного
модуля, видаючи діагностики `AntiPatternViolation` зі стабільними
кодами `ATS-V-AP-NNN`. На рівні корпусу в ядрі
`verum_kernel::arch_corpus::verify_corpus(...)` (виконується через
`arch_probe` у `verum audit --arch-discharges` та в модульних тестах
ядра) обчислює всі чотири перевірки `CorpusInvariant` над реєстром форм
і видає структуровані записи `CorpusViolation` із тегом інваріанта
(`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"` або `"capability_closure"`).

## 9. Інтеграція з аудит-пакетом {#9-audit-bundle-integration}

Перевірки як окремого кога, так і міжкогові перевірки доступні через
`verum audit`:

- **`verum audit --arch-corpus`** обходить кожен анотований файл `.vr`,
  агрегує розв'язані ребра `mount` у `composes_graph`, запускає
  перевіряльник антипатернів зі змонтованими суміжними когами, рівнями,
  фундаментами й життєвими циклами суміжних когів та транзитивним
  розв'язанням суміжних когів (він не викликає `verify_corpus` і не
  заповнює непідключені поля обходу тіла) та записує
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** викликає 20 інтринсиків розрядки
  ядра ATS-V (включно з `kernel_arch_corpus_verify`, який запускає
  `verify_corpus` через `arch_probe`) і записує
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** запускає набір аудит-гейтів і фіксує
  прив'язані до запуску діагностики в
  `target/audit-reports/bundle.json`.

Чистий `CorpusReport` (`corpus_report_is_load_bearing(r) == true`) і
нуль порушень у `verum audit --arch-corpus` підтверджують перевірені
міжкогові архітектурні властивості.

## 10. Самозастосування — корпус типізує сам себе {#10-self-application-the-corpus-types-itself}

Сам ког `core.architecture.corpus` оголошує `@arch_module(foundation:
Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle:
Lifecycle.Definition)`. Корпус, що включає перевіряльник корпусу,
перевіряється самим перевіряльником корпусу. Це дисципліна
[самозастосування](../self-application.md): ATS-V типізує власну
реалізацію тим самим механізмом, який надає коду користувача. Чотири
канонічні інваріанти застосовуються до `core.architecture.corpus` так
само, як і до будь-якого кога користувача:

- **`NoCircularDependencies`** — `core.architecture.corpus` не
  компонується ні з чим, що транзитивно повторно імпортує його.
- **`FoundationConsistency`** — кожен транзитивний сусід
  `core.architecture.corpus` використовує `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` оголошує `LFnd`, а не
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` не вимагає
  жодних невідкритих повноважень.

## 11. Перехресні посилання {#11-cross-reference}

- [Огляд каталогу антипатернів](../anti-patterns/overview.md)
- [Примітив Capability — онтологія AT-1](./capability.md)
- [Міжсторонні тести-фіксатори](../cross-side-pin.md)
- [Операціоналізаційна поверхня](../operationalisation.md)
- [Самозастосування](../self-application.md)
- [Змагальне моделювання загроз (Red Team)](../red-team.md)
