---
sidebar_position: 1
title: "Вісім архітектурних примітивів"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — вісім нативних примітивів Verum, з яких побудовано ATS-V."
slug: "/uk/docs/architecture-types/primitives"
locale: "uk"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Архітектурні примітиви {#the-architectural-primitives}

Архітектурна система типів для Verum (ATS-V) не запозичує жодних
сторонніх концепцій. Кожне архітектурне твердження — повноваження
(capability), межа, життєвий цикл, дисципліна композиції — виражається
в *наявному синтаксисі Verum*: варіантах, записах, атрибутах і
протоколах. Перелічені нижче примітиви утворюють канонічний словник.

Перші вісім (примітиви рівня кога) описують архітектурний намір одного
кога. Дев'ятий (CVE) визначає, як ког засвідчує власну розрядку
Constructive / Verifiable / Executable (конструктивність /
верифікованість / виконуваність). Десятий (Corpus) охоплює міжкогові
властивості, які жоден ког не здатен засвідчити самотужки.

Ця сторінка є оглядовим туром. Кожен примітив має власний поглиблений
документ із посиланням у таблиці; читачам, які вперше знайомляться з
ATS-V, варто прочитати цю сторінку послідовно, а потім переходити до
поглиблених описів у тому порядку, в якому вони виникають у власній
роботі.

## 1. Короткий огляд примітивів {#1-the-primitives-at-a-glance}

### Примітиви рівня кога {#per-cog-primitives}

| # | Примітив | Поверхня у Verum | На яке питання відповідає | Детальніше |
|---|----------|------------------|---------------------------|------------|
| 1 | **Capability** | `type Capability is …` (варіант) | Що цьому когу дозволено *робити*? | [докладніше](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (запис) | Що перетинає край кога і яким чином? | [докладніше](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Із якими суміжними когами компонується цей ког? | [докладніше](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (варіант) | На якому етапі CVE перебуває цей артефакт? | [докладніше](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (варіант) | Який метатеоретичний профіль несе корпус доведень? | [докладніше](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (варіант) | Де виконується цей код? | [докладніше](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (варіант) | Яку страту логічної допустимості він займає? | [докладніше](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (у ядрі `Shape`) | Агрегований носій — `ModuleShape` *і є* архітектурним відбитком. | [докладніше](./shape.md) |

### Примітив засвідчення розрядки {#discharge-attestation-primitive}

| # | Примітив | Поверхня у Verum | На яке питання відповідає | Детальніше |
|---|----------|------------------|---------------------------|------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Як ког засвідчує свою розрядку Constructive / Verifiable / Executable? | [докладніше](./cve.md) |

### Міжкоговий примітив {#cross-cog-primitive}

| # | Примітив | Поверхня у Verum | На яке питання відповідає | Детальніше |
|---|----------|------------------|---------------------------|------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Який вигляд має *весь граф когів* у сукупності? | [докладніше](./corpus.md) |

## 2. Агрегат — `Shape` {#2-the-aggregate-shape}

Кожен ког оголошує свій архітектурний намір через атрибут
`@arch_module(...)`. Компілятор зчитує цей атрибут у носій ядра
`verum_kernel::arch::Shape`, дзеркально відтворений у стандартній
бібліотеці як `core.architecture.types.ModuleShape` — 13-польний запис,
що поєднує примітиви рівня кога, прапорці явної присутності полів
повноважень, трійку CVE-замикання, необов'язкові оголошення CVE та
прапорець суворості:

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

`ModuleShape` — це архітектурний тип кога. Два коги із сумісними
формами компонуються безпосередньо під `A ⊗ B`; коги, чиї фундаменти
або рівні виконання розходяться, потребують явного мосту (див.
[композицію](./composition.md)).

## 3. Як `@arch_module` зчитується в `Shape` {#3-how-archmodule-reads-onto-shape}

Анотація приймає іменовані аргументи в довільному порядку — у м'якому
режимі кожне поле є необов'язковим і за замовчуванням набуває значення
з `shape_default_for_unannotated()`. Мінімальна анотація має такий
вигляд:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…що породжує форму з опущеними обмеженнями `exposes` / `requires`
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc`
(значення за замовчуванням), `MsfsStratum.LFnd`, `strict: false` і
`declarations: Maybe.None`.

Повне оголошення `Theorem` у суворому режимі постачає CVE-замикання та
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

Компілятор перевіряє кожне поле окремо під час розбору, а потім звіряє
форму з тілом кога та реєстром суміжних когів. Оголошення в `requires`
повноваження, яке тіло не використовує, є консервативним (виявляється
як `dead_rights` командою `verum arch query`, коли граф викликів
замкнений, або викликає попередження `AP-017 OrphanCapability` для
релевантних повноважень); зворотна ситуація — коли тіло використовує
розпізнане повноваження поза явно заданим списком `requires` — є
антипатерном [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Дисципліна «без нової граматики» {#4-the-discipline-of-no-new-grammar}

Кожен примітив використовує одну з трьох уже наявних граматичних форм
Verum:

- **Типи-варіанти** (`type X is A | B(T) | …`) несуть переліки:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding` тощо.
- **Типи-записи** (`type X is { … }`) несуть агрегати: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Атрибути** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) несуть анотації, прикріплені до
  оголошень.

Не існує ключового слова `architecture`. Не існує ключового слова
`capability`. Не існує спеціальної форми оголошення `module …` для
архітектурних когів. Ця дисципліна є *суворою*: розширення, яке
потребувало б нового продукційного правила граматики, свідчило б про
те, що примітив не належить до канонічного набору.

Це окупається трьома способами:

1. **Повторне використання інструментів.** LSP, форматувальник, парсер,
   перевіряльник типів і розширювач макросів працюють із кодом ATS-V
   без жодних спеціальних граматичних правил.
2. **Зручність міграції.** Кодова база може впроваджувати ATS-V
   поступово — анотуючи по одному когу за раз — без «днів
   перемикання», без розщеплення версій парсера й без оновлень мовного
   сервера.
3. **Самозастосування.** Власний ког ATS-V `core.architecture.types`
   анотовано через `@arch_module(...)`. Перевіряльник типів, який
   валідує код застосунку, також валідує власні примітиви ATS-V.
   Жодного привілейованого обхідного шляху не існує.

## 5. Читання примітивів без контексту {#5-reading-primitives-without-context}

Сторінка поглибленого опису кожного примітива є самодостатньою. Ви
можете прочитати [capability](./capability.md), не читаючи спершу
[boundary](./boundary.md). Усі перехресні посилання всередині
поглиблених описів ведуть на інші документи цієї категорії та на
пов'язані типи стандартної бібліотеки `core/` — ніколи на внутрішні
специфікації.

Читач, який знайомиться із системою без попереднього досвіду
архітектурної типізації, отримає найбільшу користь у такому порядку
читання:

1. **[Lifecycle](./lifecycle.md)** — семисимвольна таксономія CVE.
   `Lifecycle` є найпростішим примітивом і найчастіше фігурує під час
   перегляду коду.
2. **[Capability](./capability.md)** — тип «дозволу» першого класу.
   Повноваження є одиницею архітектурної влади та зберігаються при
   композиції.
3. **[Shape](./shape.md)** — агрегат. Щойно `Lifecycle` і `Capability`
   стають звичними, решта полів `ModuleShape` читаються легко.
4. **[Foundation](./foundation.md)** — метатеоретичний профіль.
   Особливо важливий для команд, які поєднують різні корпуси доведень.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — розміщення
   виконання та позиціювання логічної допустимості. Більшість когів
   використовують значення за замовчуванням (`MultiTier([Interp, Aot])`
   або `Aot`, `LFnd`); ці примітиви набувають ваги передусім для
   міжрівневих мостів і стратифікації корпусів доведень.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   дисципліна міжкогового трафіку. Більшість когів використовують
   розумні значення за замовчуванням; ці примітиви стають опорними в
   багатокогових проєктах.

## 6. Дисципліна на прикладі {#6-the-discipline-by-example}

Невеликий розібраний приклад показує, як примітиви зчіплюються між
собою. Маємо ког розрахунків за платежами, архітектурний намір якого
такий:

- Артефакт *класу теорем* (`Theorem` — опорний, із повним CVE-замиканням
  та оголошеними `Purpose` / `CognitiveSubstrate`).
- Вимагає читань із бази даних реєстру (`ledger`), записів розрахунків
  (`settlement`), вихідного gRPC до детектора шахрайства, а також читань
  журналу й конфігурації, натомість відкриваючи вищим викликачам
  збереження розрахунків.
- Компонується з `payment.fraud` і `payment.audit`.
- Виконується на рівні AOT 1 у фундаменті ZFC + 2-inacc, страта `LFnd`.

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

Фаза ATS-V зчитує це як вісім взаємопов'язаних зобов'язань:

1. **Lifecycle** — оголошує `[T]` Theorem; повне CVE-замикання є
   обов'язковим (`AP-010`), а в суворому режимі також обов'язкові
   `Purpose` (`AP-037`) і `CognitiveSubstrate` (`AP-038`).
2. **Foundation** — корпус доведень використовує `ZfcTwoInacc`; сторонні
   цитування HoTT або Cubical потребують функтора-мосту (`AP-005`,
   `AP-026`).
3. **Stratum** — перебуває в `LFnd`; оголошення `LAbs` безумовно
   відхиляється (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — тіло націлене на рівень AOT 1; несумісні рівні суміжних
   когів спричиняють `AP-004 TierMixing` (парсер `@bridge_tier(...)`
   існує в `verum_kernel::arch_parse`, проте `check_tier_mixing` ще не
   звертається до `@bridge_tier` для приглушення невідповідностей).
5. **Capability `requires`** — фіксує, що саме тіло може використовувати
   (читання реєстру, записи розрахунків, вихідний gRPC, журнал,
   конфігурація). Будь-яке розпізнане повноваження тіла поза `requires`
   спричиняє `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — оголошує поверхню, пропоновану суміжним
   когам у композиції (`B.requires ⊆ A.exposes`, забезпечується через
   `AP-018 MissingHandoff` у `verum_kernel::arch_composition` і зондах
   ядра; ще не підключено в `phase_ats_v`); воно не розширює власних
   дозволів тіла.
7. **Boundary invariants** — оголошує семантику «усе або нічого»,
   обробку з попередньою автентифікацією та дотримання зворотного тиску
   (`AP-012 InvariantViolation` та `AP-014 UnauthenticatedCrossing`
   розташовані в `verum_kernel::arch_anti_pattern` і перевіряються через
   `arch_probe` / модульні тести, а не заповнюються з обходів тіл у
   `phase_ats_v` на сьогодні).
8. **Composition** — оголошує вихідні суміжні ребра до `payment.fraud`
   і `payment.audit` для порядку життєвих циклів сусідів (`AP-009` /
   `AP-024`) і сумісності фундаментів сусідів (`AP-005` / `AP-019`);
   виявлення циклів (`AP-003`) виконується у `verum audit --arch-corpus`
   понад розв'язаними ребрами `mount` (ще не підключено з `composes_with`
   у `phase_ats_v`).

Ці зобов'язання живуть у системі типів. Фаза ATS-V видає стабільні
діагностики `ATS-V-AP-NNN` для кожного порушення поруч зі звичайними
помилками типів.

## 7. Як кожен примітив підключається до решти системи {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Примітив | Підключається до … |
|----------|--------------------|
| **Capability** | системи властивостей (`PropertySet`), системи контекстів (`using [...]`), рядкового виведення повноважень (`verum arch query`) та [Трьох ортогональних осей](../orthogonality.md). |
| **Boundary** | дротового кодування (`core.encoding`), зворотного тиску (`core.runtime`) та автентифікації (`core.security`). |
| **Composition** | модульної системи (`mount`), `core.architecture.composition` і залежностей пакетів-когів (`verum package`). |
| **Lifecycle** | CVE ([сім символів](../cve/seven-symbols.md)), звітів аудиту та дозрівання корпусів доведень. |
| **Foundation** | інвентаризації аксіом фреймворку (`verum audit --framework-axioms`), класифікації фундаментів (`verum audit --foundation-profiles`) та експорту доведень. |
| **Tier** | конвеєра байткоду VBC + LLVM AOT + GPU; `verum run --interp` проти `--aot`. |
| **Stratum** | логічної допустимості (`AP-011`) та дисципліни [Координати MSFS](../../verification/msfs-coord.md). |
| **Shape** | агрегованого носія — споживається командами `verum arch check`, `verum arch query`, `verum inspect` і кожним аудит-гейтом ATS-V. |

Кожен зв'язок задокументовано у відповідному поглибленому описі.

## 8. Чим анотація ATS-V *не є* {#8-what-ats-v-annotation-is-not}

Кілька уточнень, що запобігають поширеним хибним прочитанням.

- **`@arch_module(...)` не є системою прав доступу часу виконання.** Це
  *тип* — статична архітектурна специфікація, що перевіряється відносно
  тіла й графа суміжних когів. Підключення залежностей під час виконання
  — це завдання [системи контекстів](../../language/context-system.md).
- **`ModuleShape` не має представлення часу виконання на кожен виклик.**
  Компілятор перевіряє `Shape` статично під час компіляції з нульовими
  накладними витратами диспетчеризації під час виконання. Для аудиту
  ланцюга постачання без сирцевого коду AOT-бінарні файли вбудовують
  маніфест JSON `VERUM_SHAPE_MANIFEST_v1` лише для читання, доступний
  через `verum inspect <binary> [--json]`.
- **Надлишкове оголошення `requires` є консервативним, а не помилкою
  ескалації.** *Недостатнє оголошення* (тіло використовує X поза явно
  заданим списком `requires`) спричиняє `AP-001`. Надлишково оголошені
  невикористані записи з'являються як `dead_rights` у `verum arch query`,
  щойно граф викликів замкнений (а релевантні невикористані повноваження
  видають попередження через `AP-017`).
- **`requires: []` — це не те саме, що пропуск `requires`.** Явний
  порожній список обмежує тіло нулем потрібних повноважень
  (`capability_fields.requires == true`); пропуск `requires` залишає
  тіло необмеженим (`capability_fields.requires == false`). Натомість
  `composes_with: []` просто оголошує відсутність вихідних суміжних
  когів композиції.

## 9. Перехресні посилання {#9-cross-references}

- [Capability — можливість першого класу](./capability.md)
- [Boundary — типізований міжкоговий трафік](./boundary.md)
- [Composition — алгебра композиції когів](./composition.md)
- [Lifecycle — семисимвольна таксономія CVE](./lifecycle.md)
- [Foundation — метатеоретичний профіль](./foundation.md)
- [Tier — розміщення виконання](./tier.md)
- [Stratum — страта логічної допустимості](./stratum.md)
- [Shape — агрегований носій](./shape.md)
- [CVE — примітиви Constructive / Verifiable / Executable](./cve.md)
- [Corpus — міжкогові примітиви](./corpus.md)
- [Три ортогональні осі](../orthogonality.md) — повноваження проти
  властивості проти контексту.
- [Огляд антипатернів](../anti-patterns/overview.md) — сорок шість
  канонічних дефектів, які ATS-V виявляє у п'яти смугах
  (`AP-001`..`AP-046`).
- [Протокол аудиту](../audit-protocol.md) — як запускати аудит-гейти,
  що споживають `Shape`.
