---
sidebar_position: 9
title: "CVE — примітиви Constructive / Verifiable / Executable"
description: "Сторона CVE в ATS-V: оголошення Purpose із порогами K/V/E, носій ShapeDeclarations, класифікатори CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness із FixpointClass. Кожне значення, яке ког може помістити в declarations: ShapeDeclarations { ... }."
slug: "/uk/docs/architecture-types/primitives/cve"
locale: "uk"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — примітиви Constructive / Verifiable / Executable {#cve-constructive-verifiable-executable-primitives}

Вісім примітивів рівня окремого кога в ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) описують, **що робить ког**. Описані на цій
сторінці **примітиви CVE** описують, **як ког засвідчує свою розрядку**
— що він стверджує як конструктивно *наявне*, що — як верифіковано
*перевірене*, і що — як виконувано *готове*.

Механізм CVE перетворює архітектурний намір на зобов'язання, піддатне
аудиту. Ког, що оголошує `lifecycle: Lifecycle.Theorem("v1.0")`, висуває
твердження; його `CveClosure` разом із `ShapeDeclarations` фіксують
цитування розрядки та пороги K / V / E, що обмежують аудит цього
твердження.

Ця сторінка є **точкою входу до примітивів** для CVE — кожен варіант,
кожен розумний конструктор і кожна шкала порогів у
`core.architecture.types` (дзеркально відтворених у `verum_kernel::arch`).
Щодо концептуальної рамки (семисимвольної таксономії `Lifecycle`,
семишарового протоколу аудиту та тривісного CVE-замикання) див.
підкаталог [`cve/`](../cve/overview.md).

## 1. Носій — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Кожне оголошення `@arch_module(...)` може містити поле верхнього рівня
`declarations: ShapeDeclarations { ... }`. Запис-носій:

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
**необов'язковим** у м'якому режимі (`shape_declarations_empty()`
заповнює кожен слот значенням `Maybe.None`). Коги на ранніх стадіях
життєвого циклу (`Hypothesis`, `Postulate`) можуть опускати
`declarations`; у режимі `strict: true` пропуск `purpose` спричиняє
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), а
для суворого `[T]` `Theorem`-кога пропуск `substrate` спричиняє
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

П'ять полів — п'ять окремих аспектів:

| Поле | На яке питання відповідає |
|---|---|
| `purpose`        | Яка роль цього кога і які мінімальні пороги K/V/E завершують його аудит? |
| `substrate`      | Який когнітивний режим артикуляції приймає ког — аналітично-декомпозиційний, цілісно-реляційний, дієорієнтований чи традицієпередавальний? |
| `anchoring`      | Яка формальна традиція обґрунтовує тривісне замикання — Каррі — Говарда — Ловера, теорія автоматів, теорія керування, розподілені протоколи, функціональні системи чи інституційний дизайн? |
| `e_sense`        | Яке значення «виконуваного» застосовується — структурна готовність (канонічне для CVE-E), поточне виконання чи хроніка постфактум? |
| `self_reference` | Якщо ког має самореференційну форму, який оператор `T_X`, нерухома точка `Fix(T_X)` і теорема про нерухому точку (`Banach` / `Tarski` / `Adamek` / `Custom`) її розряджають? |

## 2. `Purpose` — роль + пороги K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` — це **контракт завершення аудиту** кога. Поле `role` є
лаконічною людиночитаною міткою ролі кога, а три поля порогів задають
мінімальні рівні K / V / E, достатні для закриття аудиту цієї ролі.
Якщо поле опущено в м'якому режимі, `purpose_default()` підставляє
`role: "unspecified"` із порогами `(FullWitness, TypecheckPlusTests,
StructurallyReady)`.

### 2.1 Вісь K — Конструктивність (Constructive) {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // явний, обчислюваний свідок першого класу
    | TypedSchema            // достатньо типізованої схеми з параметрами
    | ReferenceImplBounded;  // достатньо обмеженої еталонної реалізації
```

Тлумачення: наскільки *конструктивно присутнім* має бути артефакт для
своєї ролі?

| Поріг K | Тлумачення | Типове застосування |
|---|---|---|
| `FullWitness`            | Явний, обчислюваний конструктивний свідок першого класу без прогалин. | Коги рівня `Theorem` із формальними свідками |
| `TypedSchema`            | Достатньо схеми з типізованими параметрами (наприклад, узагальненого інтерфейсу під обмеженнями типів). | Більшість продакшн-когів стандартної бібліотеки |
| `ReferenceImplBounded`   | Достатньо еталонної реалізації, обмеженої заявленою предметною областю. | Коги на ранній стадії або з обмеженим доменом |

### 2.2 Вісь V — Верифікованість (Verifiable) {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Тлумачення: за яким порогом верифікації аудит закривається на осі V?

| Поріг V | Тлумачення | Типове застосування |
|---|---|---|
| `FullFormalProof`     | Перевірене ядром машинне доведення в обраній метатеорії розряджає твердження кога. | Криптографічні примітиви, коректність ядра |
| `TypecheckPlusTests`  | Перевіряльник типів Verum плюс іменований набір тестів із заявленим покриттям. | Більшість когів стандартної бібліотеки |
| `NamedCertification`  | Проходження іменованого зовнішнього аудиту чи набору відповідності (наприклад, FIPS або Common Criteria). | Примітиви рівня комплаєнсу |

### 2.3 Вісь E — Виконуваність (Executable) {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Тлумачення: у якому сенсі виконуваності (у межах канонічної рамки
`StructuralReadiness`) ког повинен закритися на осі E?

| Поріг E | Тлумачення | Типове застосування |
|---|---|---|
| `StructurallyReady`  | Придатний до розгортання в будь-якому середовищі заявленого класу. | Переносимі бібліотечні та продакшн-коги |
| `DeployedInOneEnv`   | Достатньо придатності до розгортання в одному конкретному цільовому середовищі. | Прив'язані до середовища сервіси та інтеграції |
| `FunctorialOnly`     | Достатньо функтора в категорії; окреме розгортання часу виконання не вимагається. | Чисто математичні або метатеоретичні коги |

### 2.4 Компонування трьох порогів {#2-4-composing-the-three-thresholds}

Разом три пороги утворюють **трійку (K, V, E)**, що обмежує аудит. Ког,
який оголошує `Purpose { role: "...", k_min: FullWitness, v_min:
FullFormalProof, e_min: StructurallyReady }`, бере на себе зобов'язання
щодо найсильнішої переносимої розрядки.

Усталені композиції:

| Вид кога | Типова трійка (K, V, E) |
|---|---|
| Продакшн-ког стандартної бібліотеки | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Сервіс, прив'язаний до середовища | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Криптографічний примітив | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Чисто теоретичний ког | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Пошуковий ког | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — стиль пояснення {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Чотири канонічні субстрати. Сам CVE працює в режимі
`AnalyticDecompositional`; альтернативні субстрати є рівноправними у
своїх належних доменах застосовності, а явне розкриття субстрату є
частиною операційної гігієни CVE:

| Субстрат | Тлумачення | Фокус аудиту |
|---|---|---|
| `AnalyticDecompositional` | Артефакт розкладається на окремі проєкції K / V / E, вердикти яких збираються разом. | Структура типів, дисципліна декомпозиції (за замовчуванням у CVE) |
| `HolisticRelational`      | Артефакт оцінюється як нерозкладний вузол у мережі відношень. | Міжкогова композиція, узгодження спостерігачів |
| `ActionCentric`           | Основним об'єктом є сама дія (майстерність ремесла, виконання). | Дисципліна повноважень, спостережувана поведінка під час виконання |
| `TraditionTransmitting`   | Ідентичність зберігається через багатопоколінне відтворення вздовж спадкоємної лінії. | Дисципліна цитування, узгодження спадкоємності |

Допоміжна функція за замовчуванням:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

У суворому режимі `[T]` ког `Lifecycle.Theorem` без оголошеного
`substrate` спричиняє
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — теорієдоведеннева основа {#4-formalanchoring-proof-theoretic-foundation}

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

Сім варіантів (шість іменованих традицій плюс відкритий механізм
розширення). Кожен називає формальний трирегістровий апарат, що
обґрунтовує замикання K / V / E кога:

| Прив'язка | Трирегістровий апарат |
|---|---|
| `CurryHowardLawvere`   | Логіка ↔ типи ↔ категорії — канонічна прив'язка для математичних та інженерно-програмних артефактів |
| `AutomataTheory`       | Граматики ↔ автомати ↔ мови — формальні мови та парсери |
| `ControlTheory`        | Рівняння стану ↔ передавальні функції ↔ реалізації — динамічні системи |
| `DistributedProtocols` | Специфікації ↔ моделі виконання ↔ спостережувані траси — розподілені системи |
| `FunctionalSystems`    | Аферентний синтез ↔ програма дії ↔ акцептор результату — поведінкові та когнітивно-фізіологічні системи |
| `InstitutionalDesign`  | Нормативна структура ↔ процедура ухвалення рішень ↔ стабілізовані практики — соціальні та управлінські інституції |
| `CustomAnchoring(name)`| Зареєстрована користувачем прив'язка поза шістьма іменованими традиціями |

За замовчуванням:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Коли `[T]` ког `Lifecycle.Theorem` використовує `Foundation` поза
шістьма профілями домену CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) без оголошення `anchoring`, спрацьовує
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` у суворому режимі, `Warning` у м'якому режимі). Зауважте, що
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
розбирає шість одиничних варіантів напряму через розв'язання імен serde.

## 5. `ExecutabilitySense` — що означає «виконуваний» {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Три значення, що усувають неоднозначність осі CVE-E (див.
[три осі CVE §3.0](../cve/three-axes.md#three-senses)):

| Значення | Тлумачення |
|---|---|
| `StructuralReadiness`  | Артефакт допускає працездатне представлення, придатне до розгортання у відповідному середовищі. **Єдине канонічне значення** осі CVE-E. |
| `CurrentExecution`     | Артефакт наразі виконується в продакшені на момент оголошення. Сильніше за E, але не еквівалентне структурній повторній розгортальності. |
| `PostFactumChronicle`  | Накопичена історія минулого виконання (матеріал для хроніки антикрихкості, а не свідчення CVE-E). |

Допоміжна функція `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(зафіксована через `executability_sense_canonical_unique()`) повертає
`true` виключно для `StructuralReadiness`.

## 6. `SelfReferenceWitness` — розрядка нерухомої точки {#6-selfreferencewitness-fixed-point-discharge}

Коли `ModuleShape` кога виявляє самореференційний патерн — його власний
шлях модуля фігурує в `composes_with` або з'являється в цілі
повноваження у `exposes` чи `requires` — ког повинен оголосити
`SelfReferenceWitness`, називаючи оператор `T_X`, нерухому точку
`Fix(T_X)` і клас теореми про нерухому точку, що розряджають рекурсію:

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

Три підкласифікатори кодують трійку універсальної властивості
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

`core.architecture.types` надає чотири розумні конструктори, що
дзеркально відтворюють `verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Усередині `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`
функція `verum_kernel::arch_parse::parse_fixpoint_class` приймає ці
чотири виклики розумних конструкторів (наприклад, `fixpoint_class:
fixpoint_class_banach()`).

### 6.1 Три канонічні теореми {#6-1-the-three-canonical-theorems}

| Категорія | Ендоморфізм | Теорема | Розумний конструктор | Коли використовувати |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Стискальний ендоморфізм у метричному просторі (єдина збіжна нерухома точка) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Монотонний оператор на повній ґратці (найменша / найбільша нерухома точка) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Неперервний ендофунктор на коповній категорії (нерухома точка початкової алгебри) |

Для користувацьких теорем про нерухому точку
(`fixpoint_class_custom_fixpoint("...")`) поєднайте цитування з
`@framework(...)`, щоб `verum audit --framework-axioms` перелічував
процитовану основу. (Зауважте, що сама функція
`check_self_reference_without_operator` перевіряє лише
`d.self_reference.is_some()`, коли `ctx.self_module_path` не порожній —
вона не інспектує життєвий цикл кога-оператора й не виконує перехресну
перевірку `@framework(...)` автоматично.)

### 6.2 Несамореференційні коги {#6-2-non-self-referential-cogs}

Несамореференційні коги залишають `self_reference: Maybe.None`. У
`verum_kernel::arch_anti_pattern` антипатерн
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
спрацьовує (`Error` у суворому режимі, `Warning` у м'якому режимі)
щоразу, коли `ctx.self_module_path` не порожній і з'являється в
`composes_with` або в цілі повноваження `exposes` / `requires`, тоді як
`self_reference` дорівнює `Maybe.None`. (`ctx.self_module_path`
використовується в тестах ядра та `arch_probe`; його ще не заповнюють
`phase_ats_v`, `verum arch check` або `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — прапорець наявності для кожної осі {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` моделює три оцінки для кожної осі у просторі конфігурацій
3³ = 27 комірок `CveAxisMode³`. Тотальна 27-гілкова допоміжна функція
`seven_configurations_closure_witness(c, v, e) -> Text` (зафіксована
через `seven_configurations_closure_exhaustive()`) відображає кожну
комірку на її канонічний продуктивний гліф CVE (`"[T]"`, `"[D]"`,
`"[C]"`, `"[P]"`, `"[H]"` або `"[I]"`; `"[✗]"` Retracted — це
метастан відкликання поза `CveAxisMode³`).

## 8. `CveClosure` — запис дуальної форми {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Трійка розрядки для трьох осей CVE:

| Поле | Що несе |
|---|---|
| `constructive`          | Шлях до функції або конструктора, що породжує конструктивного свідка |
| `verifiable_strategy`   | Стратегія зі строго впорядкованої дев'ятирівневої драбини `VerifyStrategy`: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Виконувана точка входу або команда збірки/аудиту, що демонструє свідка |

Усередині `@arch_module(...)` функція
`verum_kernel::arch_parse::parse_arch_module` приймає як записну форму
`cve_closure: CveClosure { ... }`, так і три пласкі поля
`cve_closure_C`, `cve_closure_V_strategy` та `cve_closure_E`. Допоміжні
функції `cve_closure_degree(cve) -> Int` (0..=3) і
`cve_closure_is_fully_closed(cve) -> Bool` безпосередньо перевіряють
повноту замикання. Семантику драбини верифікації див. у розділі
[поступова верифікація](../../verification/gradual-verification.md).

## 9. Читання та запис CVE — повний приклад {#9-reading-and-writing-cve-full-example}

Ког обробника реєстру, який оголошує як `cve_closure`, так і повний
запис `ShapeDeclarations`:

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

Як читати це оголошення:

- Ког несе повне `cve_closure` (`constructive`, `verifiable_strategy`,
  `executable`), задовольняючи `AP-010` і вимоги суворого розбору.
- Його `purpose` фіксує зобов'язання щодо порогів `(TypedSchema,
  TypecheckPlusTests, DeployedInOneEnv)`, задовольняючи `AP-037`.
- Його `substrate` — `ActionCentric`, що задовольняє `AP-038`.
- Його `anchoring` — `DistributedProtocols`, називаючи дисципліну
  верифікації трас протоколу.
- Його `e_sense` — канонічне `StructuralReadiness`.
- Його свідок `self_reference` називає ког-оператор, ког нерухомої
  точки та `fixpoint_class_banach()`, задовольняючи `AP-040`
  (`d.self_reference.is_some()`).

## 10. Стабільні діагностичні теги та допоміжні функції {#10-stable-diagnostic-tags-and-helpers}

Кожен примітив CVE постачає допоміжні функції тегів і конструкторів над
чистими даними в `core.architecture.types` (дзеркально відтворені на
боці ядра в `verum_kernel::arch`):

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

Кожен рядок тегу зафіксований тестами на міжстороннє узгодження через
[`cross-side-pin`](../cross-side-pin.md).

## 11. Значення за замовчуванням — що відбувається, коли CVE опущено {#11-defaults-what-happens-when-cve-is-omitted}

Ког, який оголошує `@arch_module(...)` без поля `declarations:`,
отримує `declarations: Maybe.None`. Під час аудиту діють такі значення
за замовчуванням і правила суворого режиму:

| Поле | За замовчуванням при пропуску | Поведінка в суворому режимі / під час перевірки |
|---|---|---|
| `purpose`        | `Maybe.None` (резервне `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` без `purpose` спричиняє `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (за замовчуванням `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` без `substrate` спричиняє `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (за замовчуванням `CurryHowardLawvere`) | `Lifecycle.Theorem` під не-CHL фундаментом без `anchoring` спричиняє `AP-039 AnchoringOverextension` (`Error` у суворому, `Warning` у м'якому режимі); зауважте, що сьогодні `parse_foundation` приймає лише 6 CHL-фундаментів, тому `AP-039` перевіряється програмно |
| `e_sense`        | `Maybe.None` (канонічне за замовчуванням `StructuralReadiness`) | Неканонічні значення відрізняються від CVE-E через `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (несамореференційний) | Самореференційна форма без свідка спричиняє `AP-040 SelfReferenceWithoutOperator` (`Error` у суворому, `Warning` у м'якому режимі), коли передано `ctx.self_module_path` (іще не підключено в компіляторі/CLI) |

## 12. Самозастосування — механізм CVE типізує сам себе {#12-self-application-the-cve-machinery-types-itself}

Як і кожен примітив ATS-V, механізм CVE типізує сам себе:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
оголошує `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — ког, який
визначає `Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness` і `ShapeDeclarations`, сам
перевіряється тим самим архітектурним перевіряльником типів.

Див. [самозастосування](../self-application.md), щоб дізнатися, як
ATS-V анотує власну реалізацію.

## 13. Перехресні посилання {#13-cross-reference}

- [Семисимвольна таксономія Lifecycle в CVE](../cve/seven-symbols.md)
- [Семишаровий протокол аудиту CVE](../cve/seven-layers.md)
- [Сім конфігурацій CVE](../cve/seven-configurations.md)
- [Тривісне замикання CVE](../cve/three-axes.md)
- [Гігієна артикуляції — поглиблений розбір `FixpointClass`](../cve/articulation-hygiene.md)
- [Хроніка архітектурних ревізій](../cve/architectural-revisions.md)
- [Протокол аудиту — завершення та гейти](../audit-protocol.md)
- [Самозастосування](../self-application.md)
- [Міжсторонні тести-фіксатори](../cross-side-pin.md)
