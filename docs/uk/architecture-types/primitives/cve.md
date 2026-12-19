---
sidebar_position: 9
title: "CVE — примітиви Constructive / Verifiable / Executable"
description: "Сторона CVE в ATS-V: оголошення Purpose із порогами K/V/E, носій ShapeDeclarations, класифікатори CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness із FixpointClass. Кожне значення, яке cog може помістити в `declarations: ShapeDeclarations { ... }`."
slug: "/uk/docs/architecture-types/primitives/cve"
locale: "uk"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "df0aba5500f1e070"
---

# CVE — примітиви Constructive / Verifiable / Executable {#cve-constructive-verifiable-executable-primitives}

Вісім примітивів рівня окремого cog в ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) описують, **що робить cog**. Описані на цій
сторінці **примітиви CVE** описують, **як cog засвідчує своє
підтвердження (discharge)** — що він стверджує як конструктивно
*наявне*, що — як верифіковано *перевірене*, і що — як виконувано
*демонстроване*.

Механізм CVE перетворює архітектурний задум на зобов'язання, яке
можна піддати аудиту. Cog, що оголошує `lifecycle: Theorem("v1.0")`,
висуває твердження; його `Purpose` разом із `ShapeDeclarations`
фіксують, який саме поріг підтвердження K / V / E підпирає це
твердження.

Ця сторінка є **точкою входу до примітивів** для CVE — кожен
варіант, кожен розумний конструктор, кожна шкала порогів. Глибшу
філософію (семисимвольну таксономію `Lifecycle`, семишаровий
протокол аудиту, тривісне замикання CVE) дивіться в підкаталозі
[`cve/`](../cve/overview.md).

## 1. Носій — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Кожне оголошення `@arch_module(...)` може містити поле верхнього
рівня `declarations: ShapeDeclarations { ... }`. Запис-носій:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Усі п'ять полів мають тип `Maybe<...>` — кожне оголошення CVE є
**необов'язковим**. Cog на ранніх стадіях життєвого циклу
(`Hypothesis`, `Postulate`) можуть не оголошувати жодного з них; cog
рівня `Theorem` зазвичай оголошують принаймні `purpose` і `substrate`.
Гейт аудиту трактує відсутні оголошення як сигнал пониження за віссю K
(відсутність `purpose` → вісь K за замовчуванням знижується до
`ReferenceImplBounded`).

П'ять полів — п'ять окремих аспектів:

| Поле | На яке питання відповідає |
|---|---|
| `purpose`        | Яка роль цього cog і яких мінімальних порогів K/V/E він зобов'язується дотримуватися? |
| `substrate`      | Який когнітивний стиль пояснення приймає cog — аналітичний / реляційний / дієорієнтований / традицієпередавальний? |
| `anchoring`      | Який формальний математичний апарат лежить в основі доведень — Каррі — Говарда? Теорія автоматів? Теорія керування? Розподілені протоколи? |
| `e_sense`        | Яке значення «виконуваного» застосовується — структурно готовий, наразі виконуваний чи зафіксований постфактум у хроніці? |
| `self_reference` | Якщо cog є самореференційним, який оператор нерухомої точки іменує замикання і яка канонічна теорема про нерухому точку (Банаха / Тарського / Адамека) його підтверджує? |

## 2. `Purpose` — роль + пороги K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` — це **декларативний контракт** cog із гейтом аудиту. Поле
`role` є описом для людини («OCSP client end-to-end: кодування
запиту + HTTP-запит + перевірка підпису + перевірка свіжості»), а три
поля порогів повідомляють: «гейт аудиту може трактувати цей cog як
такий, що гарантує принаймні такі рівні K/V/E».

### 2.1 Вісь K — Конструктивність (Constructive) {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // явний конструктивний артефакт доведення
    | TypedSchema            // типізована поверхня, але доведення винесене назовні
    | ReferenceImplBounded;  // еталонна реалізація слугує свідком
```

Тлумачення: наскільки *конструктивно присутнім* є артефакт?

| Поріг K | Тлумачення | Типове застосування |
|---|---|---|
| `FullWitness`            | Повне конструктивне доведення або виконуваний свідок постачається разом із cog. | Cog рівня `Theorem` із формальними доведеннями |
| `TypedSchema`            | Інтерфейс повністю типізований, але конструктивне доведення перебуває поза cog (наприклад, у сусідньому артефакті в `verification/`). | Більшість продакшен-cog стандартної бібліотеки |
| `ReferenceImplBounded`   | Еталонна реалізація (можливо, часткова) слугує свідком; можуть існувати альтернативні реалізації з відхиленнями. | Cog на ранній стадії, пошукова розробка |

### 2.2 Вісь V — Верифікованість (Verifiable) {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Тлумачення: якими засобами cog є *верифікованим*?

| Поріг V | Тлумачення | Типове застосування |
|---|---|---|
| `FullFormalProof`     | Машинно перевірений артефакт доведення (Lean / Coq / Isabelle) підтверджує твердження cog. | Криптографічні примітиви, коректність ядра |
| `TypecheckPlusTests`  | Авторитетом верифікації є перевіряльник типів Verum плюс набір тестів. | Більшість cog стандартної бібліотеки |
| `NamedCertification`  | Зовнішній орган сертифікації провів аудит cog (FIPS, Common Criteria). | Примітиви рівня комплаєнсу |

### 2.3 Вісь E — Виконуваність (Executable) {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Тлумачення: у якому сенсі cog є *виконуваним*?

| Поріг E | Тлумачення | Типове застосування |
|---|---|---|
| `StructurallyReady`  | Cog компілюється чисто і його типи розпізнаються, але він ще не розгортався в продакшені. | Нові cog, бібліотечний код |
| `DeployedInOneEnv`   | Cog розгорнуто принаймні в одному продакшен-середовищі. | Перевірений боєм продакшен-код |
| `FunctorialOnly`     | Cog існує лише як категорний функтор; семантика виконання не заявляється. | Чисто теоретичні cog у `verification/` |

### 2.4 Компонування трьох порогів {#2-4-composing-the-three-thresholds}

Разом три пороги утворюють **трійку (K, V, E)**, яку гейт аудиту
порівнює з фактичним станом підтвердження cog. Cog, що оголошує
`Purpose { k_min: FullWitness, v_min: FullFormalProof, e_min: DeployedInOneEnv }`,
узяв на себе зобов'язання щодо найсильнішого підтвердження — гейт
аудиту позначить його, якщо фактичне підтвердження виявиться нижчим
бодай за одним порогом.

Умовні композиції:

| Вид cog | Типова трійка (K, V, E) |
|---|---|
| Продакшен-cog стандартної бібліотеки | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Загартований cog стандартної бібліотеки | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Криптографічний примітив | `(FullWitness, FullFormalProof, DeployedInOneEnv)` |
| Чисто теоретичний cog | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Пошуковий cog | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — стиль пояснення {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Чотири канонічні субстрати. Це не суб'єктивна філософія — це
*підказка для споживача* в аудит-пакеті (`audit-bundle`) та IDE: cog,
який оголошує `substrate: ActionCentric`, просить аудитора зосередитися
на його спостережуваній поведінці, а не на внутрішній онтології; cog,
що оголошує `substrate: AnalyticDecompositional`, просить структурного
огляду своїх складових частин.

| Субстрат | Тлумачення | Фокус аудиту |
|---|---|---|
| `AnalyticDecompositional` | «Розуміти це через розкладання на частини.» | Структура типів, дисципліна декомпозиції |
| `HolisticRelational`      | «Розуміти це через читання відношень між елементами.» | Міжмодульна композиція cog, узгодження спостерігачів |
| `ActionCentric`           | «Розуміти це через те, що воно робить.» | Дисципліна повноважень, поведінка під час виконання |
| `TraditionTransmitting`   | «Розуміти це через читання того, що воно цитує.» | Дисципліна цитування, узгодження з фреймворками |

Допоміжна функція за замовчуванням:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

…що відображає схильність Verum до першочергового читання
типізованої поверхні через декомпозицію.

## 4. `FormalAnchoring` — теорієдоведеннева основа {#4-formalanchoring-proof-theoretic-foundation}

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

Сім канонічних прив'язок (anchorings). Кожна іменує формальний
апарат, на який спираються верифікаційні твердження cog. Аудитор
використовує це, щоб обрати правильну дисципліну перевірки доведень.

| Прив'язка | Апарат |
|---|---|
| `CurryHowardLawvere`  | Відповідність Каррі — Говарда + універсалії Ловера — канонічний субстрат Verum |
| `AutomataTheory`      | Скінченні автомати / магазинні автомати / машини Тюрінга |
| `ControlTheory`       | Стійкість, керованість, спостережуваність |
| `DistributedProtocols` | Кворум, консенсус, повний порядок, візантійська стійкість |
| `FunctionalSystems`   | Лямбда-числення, теорія типів, теорія монад |
| `ProcessAlgebra`      | π-числення, CSP, CCS — першочерговість конкурентності |
| `CustomAnchoring(...)`| Механізм розширення (escape hatch) із цитуванням |

За замовчуванням:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

## 5. `ExecutabilitySense` — що означає «виконуваний» {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Три значення (senses). Це дрібнозернистий супутник до порогу E із
`Purpose`: поріг каже «принаймні `DeployedInOneEnv`», а
`ExecutabilitySense` уточнює: «і спосіб, у який цей cog *розуміє*
виконуваність — це …».

| Значення | Тлумачення |
|---|---|
| `StructuralReadiness`  | Cog *структурно* готовий до виконання — типи розпізнано, залежності задоволено. Канонічне значення за замовчуванням. |
| `CurrentExecution`     | Cog *наразі виконується* в продакшені на момент оголошення. |
| `PostFactumChronicle`  | Cog *виконувався* в минулому; поточне оголошення є хронікою того попереднього запуску. |

Допоміжна функція `executability_sense_is_canonical_e(s) -> Bool`
повертає `true` лише для `StructuralReadiness` — ядро трактує
канонічну вісь E як *структурну готовність*, а не як присутність у
середовищі виконання. Твердження `CurrentExecution` піддається лише
слабкій перевірці (знімок `verum run` у певний момент часу), а
`PostFactumChronicle` є суто описовим.

## 6. `SelfReferenceWitness` — підтвердження нерухомої точки {#6-selfreferencewitness-fixed-point-discharge}

Коли cog *посилається на самого себе* у своєму функціональному
зобов'язанні (реєстр, що публікує сам реєстр; аудит-пакет, що проводить
аудит самого аудит-пакета), cog повинен оголосити оператор нерухомої
точки та канонічну теорему, яка підтверджує цю рекурсію. Свідок:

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

Три підкласифікатори — трійка універсальної властивості будь-якої
теореми про нерухому точку:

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

### 6.1 Три канонічні теореми {#6-1-the-three-canonical-theorems}

| Категорія | Ендоморфізм | Теорема | Коли використовувати |
|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | Рекурсія є стискальним відображенням у певній метриці (більшість інженерних рекурсій: кожна ітерація збігається) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | Рекурсія є монотонною у впорядкуванні ґратки (рекурсії в стилі логіки: найменша / найбільша нерухома точка) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | Рекурсія є неперервним функтором на коповній категорії (алгебраїчні типи даних як початкові алгебри) |

Коли cog постачає `self_reference: Some(witness)`, гейт аудиту
перевіряє, чи справді названа теорема застосовна до названого
оператора. Наприклад, самопублікувальне замикання реєстру
(«`registry.publish(registry-cog)` перебудовує `registry-cog`») має
оголошувати `FixpointClass { CompleteMetricSpace, Contracting, Banach }`,
оскільки монотонність semver робить кожну повторну публікацію
стискальним відображенням — версії зростають лише вперед.

### 6.2 Несамореференційні cog {#6-2-non-self-referential-cogs}

Несамореференційні cog залишають `self_reference: None`. Це звичайний
випадок. Антипатерн AP-040 `SelfReferenceWithoutOperator` спрацьовує
тоді, коли cog *неявно* посилається на себе (`composes_with`
транзитивно досягає самого себе або захоплює власну поверхню
публікації), не надавши свідка.

## 7. `CveAxisMode` — прапорець наявності для кожної осі {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

Використовується у виводі аудит-пакета (`audit-bundle`) для
підсумовування статусу підтвердження окремого cog: кожна з осей
K / V / E звітується як позитивно підтверджена, частково підтверджена
або відсутня. Гейт аудиту зчитує три значення `CveAxisMode` для
кожного cog і застосовує шкалу порогів з оголошеного в cog `Purpose`.

## 8. `CveClosure` — запис дуальної форми {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Форма підтвердження для трьох осей CVE. Кожне поле містить цитування,
що підпирає відповідну вісь:

| Поле | Що містить |
|---|---|
| `constructive`          | Цитування конструктивного свідка (напр., шлях до артефакту доведення) |
| `verifiable_strategy`   | Вказівник на гілку `VerifyStrategy`, що підтверджує V (одна з дев'яти: `BasicTypecheck`, `RefinementTypecheck`, `SmtBacked`, `KernelDischarge`, `MetaProgrammatic`, `RuntimeContract`, `ExternalProver`, `ManualReview`, `NoProof`) |
| `executable`            | Цитування артефакту часу виконання (URL розгортання, геш бінарника, журнал відтворення) |

Поле `verifiable_strategy: Maybe<VerifyStrategy>` є мостом до наявної у
Verum дев'ятирівневої шкали верифікації — див.
[Протокол аудиту](../audit-protocol.md) §3.

## 9. Читання та запис CVE — повний приклад {#9-reading-and-writing-cve-full-example}

Cog обробника реєстру, який публікує пакети:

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

Як читати це оголошення:

- Роль cog — «обробник потоку публікації»; він зобов'язується
  дотримуватися порогів `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)`.
- Його субстрат — `ActionCentric` — огляд зосереджується на тому, що
  він робить, а не на його внутрішніх типах.
- Його прив'язка — `DistributedProtocols` — доведення спираються на
  гарантії протоколів Sigstore / OIDC, а не на Каррі — Говарда.
- Його значення E — `CurrentExecution` — на момент оголошення cog
  перебуває в продакшені.
- Його свідок самореференції — замикання «реєстр-публікує-реєстр»,
  підтверджене теоремою Банаха, оскільки монотонність semver робить
  оператор стискальним відображенням.

## 10. Стабільні діагностичні теги {#10-stable-diagnostic-tags}

Кожен примітив CVE постачає допоміжну функцію `_tag` для генерації
аудит-пакета (`audit-bundle`):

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

Кожен тег є стабільним між версіями Verum і перевіряється через
[`cross-side-pin`](../cross-side-pin.md). JSON аудит-пакета використовує
ці теги напряму — додавання нового варіанта вимагає синхронного
оновлення відповідної функції тегу.

## 11. Значення за замовчуванням — що відбувається, коли CVE опущено {#11-defaults-what-happens-when-cve-is-omitted}

Cog, який оголошує `@arch_module(...)` узагалі без поля `declarations:`,
отримує:

| Поле | За замовчуванням |
|---|---|
| `purpose`        | `None` (гейт аудиту: нижня межа осі K = `ReferenceImplBounded`) |
| `substrate`      | `None` (під час аудиту відображається як `AnalyticDecompositional` за замовчуванням) |
| `anchoring`      | `None` (під час аудиту відображається як `CurryHowardLawvere` за замовчуванням) |
| `e_sense`        | `None` (під час аудиту відображається як `StructuralReadiness` за замовчуванням) |
| `self_reference` | `None` (гейт аудиту: AP-040 спрацьовує лише за виявлення неявної самореференції) |

Це означає, що мінімальне оголошення `@arch_module(lifecycle: Theorem("v0.1"))`
піддається аудиту, але є консервативним — кожна вісь CVE спадає до
свого найслабшого значення за замовчуванням. Cog, які прагнуть
сильнішого підтвердження, повинні явно вказувати відповідні поля.

## 12. Самозастосування — механізм CVE типізує сам себе {#12-self-application-the-cve-machinery-types-itself}

Як і кожен примітив ATS-V, механізм CVE типізує сам себе:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
оголошує `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd,
lifecycle: Theorem("v0.1"))` — cog, який визначає `Purpose`, сам *має*
власний `Purpose`; cog, який визначає `CognitiveSubstrate`, оголошує
власний субстрат. Дисципліна свідків — це той самий механізм, що
використовується для її власної верифікації.

Див. [самозастосування](../self-application.md), щоб ознайомитися з
фреймворком рекурсивних операторів, який дозволяє верифікатору
верифікувати самого себе.

## 13. Перехресні посилання {#13-cross-reference}

- [Семисимвольна таксономія Lifecycle в CVE](../cve/seven-symbols.md)
- [Семишаровий протокол аудиту CVE](../cve/seven-layers.md)
- [Сім конфігурацій CVE](../cve/seven-configurations.md)
- [Тривісне замикання CVE](../cve/three-axes.md)
- [Гігієна артикуляції — поглиблений розбір `FixpointClass`](../cve/articulation-hygiene.md)
- [Хроніка архітектурних ревізій](../cve/architectural-revisions.md)
- [Протокол аудиту — шкала верифікації осі V](../audit-protocol.md)
- [Самозастосування](../self-application.md)
- [Перехресні pin-тести](../cross-side-pin.md)
