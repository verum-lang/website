---
sidebar_position: 1
title: "Вісім архітектурних примітивів"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — вісім нативних примітивів Verum, з яких побудовано ATS-V."
slug: "/uk/docs/architecture-types/primitives"
locale: "uk"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "c24da45f2987ce5d"
---

# Архітектурні примітиви {#the-architectural-primitives}

Архітектурна система типів для Verum (ATS-V) не запозичує жодних сторонніх
концепцій. Кожне архітектурне твердження — можливість (capability), межа, життєвий цикл,
дисципліна композиції — виражається в *наявному синтаксисі Verum*:
варіантах, записах, атрибутах, протоколах. Перелічені нижче примітиви
утворюють канонічний словник.

Перші вісім (примітиви рівня кога) описують архітектурний намір
одного кога. Дев'ятий (CVE) визначає, як ког засвідчує власне
закриття зобов'язань Constructive / Verifiable / Executable (конструктивність / верифіковність / виконуваність). Десятий (Corpus)
охоплює міжкогові властивості, які жоден ког не здатен засвідчити самотужки.

Ця сторінка є оглядовим туром. Кожен примітив має окремий документ із поглибленим розглядом,
посилання на який наведено в таблиці; читачам, які вперше знайомляться з ATS-V, варто прочитати цю сторінку
послідовно, а потім звертатися до детальних описів у тому порядку, в якому вони виникають
у їхній власній роботі.

## 1. Короткий огляд примітивів {#1-the-primitives-at-a-glance}

### Примітиви рівня кога {#per-cog-primitives}

| # | Примітив | Поверхня у Verum | На яке питання відповідає | Детальніше |
|---|----------|------------------|---------------------------|------------|
| 1 | **Capability** | `type Capability is …` (варіант) | Що цьому когу дозволено *робити*? | [докладніше](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (запис) | Що перетинає край кога і в який спосіб? | [докладніше](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Які інші коги можуть законно компонуватися з цим? | [докладніше](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (варіант) | На якому етапі CVE перебуває цей артефакт? | [докладніше](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (варіант) | Який метатеоретичний профіль несе корпус доведень? | [докладніше](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (варіант) | Де виконується цей код? | [докладніше](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (варіант) | Який рівень модульно-стратифікованого фундаменту (MSFS)? | [докладніше](./stratum.md) |
| 8 | **Shape** | `type Shape is { … }` (запис) | Агрегатний носій — `Shape` *і є* архітектурним відбитком. | [докладніше](./shape.md) |

### Примітив засвідчення закриття {#discharge-attestation-primitive}

| # | Примітив | Поверхня у Verum | На яке питання відповідає | Детальніше |
|---|----------|------------------|---------------------------|------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Як ког засвідчує своє закриття зобов'язань Constructive / Verifiable / Executable? | [докладніше](./cve.md) |

### Міжкоговий примітив {#cross-cog-primitive}

| # | Примітив | Поверхня у Verum | На яке питання відповідає | Детальніше |
|---|----------|------------------|---------------------------|------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Який вигляд має *весь граф когів* у сукупності? | [докладніше](./corpus.md) |

## 2. Агрегат — `Shape` {#2-the-aggregate-shape}

Кожен ког декларує свій архітектурний намір через атрибут `@arch_module(...)`.
Компілятор зчитує цей атрибут як значення типу `Shape` —
запис, полями якого є сім із восьми примітивів, а також
прапорець суворості та трійка CVE-замикання:

```verum
public type Shape is {
    exposes:        List<Capability>,
    requires:       List<Capability>,
    preserves:      List<BoundaryInvariant>,
    consumes:       List<Text>,                  // список тегів ресурсів
    at_tier:        Tier,
    foundation:     Foundation,
    stratum:        MsfsStratum,
    cve_closure:    CveClosure,
    lifecycle:      Lifecycle,
    composes_with:  List<Text>,
    strict:         Bool,
};
```

`Shape` — це архітектурний тип кога. Два коги з
однаковим `Shape` є архітектурно взаємозамінними; два коги з
різними `Shape` потребують явного функтор-моста для композиції
(див. [composition](./composition.md)).

## 3. Як `@arch_module` зчитується в `Shape` {#3-how-archmodule-reads-onto-shape}

Анотація має довільний порядок полів — кожне поле є необов'язковим
і за замовчуванням набуває розумного нейтрального значення. Мінімальна анотація виглядає так:

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

…що розгортається у `Shape` з порожніми `exposes` / `requires`,
`Tier.Aot`, `Foundation.ZfcTwoInacc` (за замовчуванням), `MsfsStratum.LFnd`
та `strict: false`. Повна розгорнута форма має такий вигляд:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Some("explicit_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module my_app.fetcher;
```

Компілятор перевіряє кожне поле окремо, а потім валідує
*комбінацію* відносно тіла кога. Декларація
`Capability.Network(Tcp, Outbound)`, яку тіло фактично не
використовує, дозволена (надлишкова декларація є консервативною);
зворотна ситуація — коли тіло виконує мережевий виклик, але явний список `requires`
його опускає — є антипатерном [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Дисципліна «без нової граматики» {#4-the-discipline-of-no-new-grammar}

Кожен примітив використовує одну з трьох уже наявних форм граматики Verum:

- **Типи-варіанти** (`type X is A | B(T) | …`) несуть перелічення:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding` тощо.
- **Типи-записи** (`type X is { … }`) несуть агрегати: `Boundary`,
  `Shape`, `CveClosure`.
- **Атрибути** (`@arch_module(...)`, `@framework(...)`, `@verify(...)`)
  несуть анотації, прикріплені до декларацій.

Не існує ключового слова `architecture`. Не існує ключового слова `capability`.
Не існує спеціальної форми декларації `module …` для
архітектурних когів. Ця дисципліна є *суворою*: розширення, яке
вимагало б нового правила граматики, свідчило б про те, що
примітив не належить до канонічного набору.

Це окупається трьома способами:

1. **Повторне використання інструментів.** LSP, форматувальник, парсер,
   перевіряльник типів і розширювач макросів працюють із кодом ATS-V без
   жодної спеціальної логіки.
2. **Зручність міграції.** Кодова база може впроваджувати ATS-V
   поступово — анотуючи по одному когу за раз — без «днів перемикання»,
   без розщеплення версій парсера, без оновлень мовного сервера.
3. **Самозастосування.** Власний ког ATS-V `core.architecture.types`
   анотовано за допомогою `@arch_module(...)`. Перевіряльник типів,
   який валідує код застосунку, також валідує власні примітиви ATS-V.
   Жодного привілейованого обхідного шляху не існує.

## 5. Читання примітивів без контексту {#5-reading-primitives-without-context}

Сторінка поглибленого опису кожного примітива є самодостатньою. Ви можете прочитати
[capability](./capability.md), не читаючи спершу
[boundary](./boundary.md). Усі перехресні посилання всередині
поглиблених описів ведуть на інші документи в цій категорії та на
пов'язані типи стандартної бібліотеки `core/` — і ніколи на внутрішні
специфікації.

Читач, який знайомиться із системою без попереднього досвіду архітектурної типізації,
отримає найбільшу користь, якщо читатиме в такому порядку:

1. **[Lifecycle](./lifecycle.md)** — таксономія з 7 символів CVE.
   Lifecycle є найпростішим примітивом і найчастіше фігурує під час
   перегляду коду.
2. **[Capability](./capability.md)** — першокласний тип
   «дозволу». Можливості (Capabilities) є одиницею архітектурних
   повноважень і зберігаються при композиції.
3. **[Shape](./shape.md)** — агрегат. Щойно Lifecycle та
   Capability стають зрозумілими, решта полів `Shape` сприймаються
   легко.
4. **[Foundation](./foundation.md)** — метатеоретичний профіль.
   Особливо важливий для команд, що поєднують різні корпуси доведень.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** —
   розміщення виконання та позиціювання в MSFS. Більшість когів використовують
   значення за замовчуванням (`Aot`, `LFnd`); ці примітиви набувають ваги передусім для міжрівневого
   FFI та міграції корпусів доведень.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   дисципліна міжкогової взаємодії. Більшість когів використовують розумні
   значення за замовчуванням; ці примітиви стають опорними в багатокогових проєктах.

## 6. Дисципліна на прикладі {#6-the-discipline-by-example}

Невеликий розібраний приклад показує, як вісім примітивів зчіплюються між собою.
Ми маємо ког обробки платежів, архітектурний намір якого такий:

- Артефакт *класу теорем* (`Theorem` — опорний, повністю доведений).
- Читає стан реєстру (ledger), записує розрахункові записи (settlement).
- Спілкується по вихідному gRPC із детектором шахрайства.
- Компонується лише з когами з тієї самої межі безпеки.
- Виконується на Рівні 1 (AOT) у фундаменті ZFC + 2-inacc, страта MSFS
  `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    strict:        true,
)
module payment.settlement;
```

Фаза ATS-V зчитує це як вісім зобов'язань:

1. **Lifecycle** — тіло повністю доведене; для кожної публічної
   функції очікується `@verify(certified)`.
2. **Foundation** — корпус доведень використовує ZFC + 2-inacc; сторонні
   посилання на HoTT або Cubical потребують функтор-моста.
3. **Stratum** — перебуває в `LFnd`; ког *не може* згадувати
   об'єкти типу `LAbs` без перевірки стратної допустимості.
4. **Tier** — тіло генерує код, придатний для AOT; точки виклику зі змішуванням рівнів
   позначаються.
5. **Capability exposes** — читає реєстр, записує розрахунки,
   здійснює вихідний gRPC. *Усе інше*, що робить тіло, є
   порушенням AP-001.
6. **Capability requires** — потребує провайдерів Logger та Clock у
   контексті часу виконання.
7. **Boundary invariants** — кожна публічна функція повинна зберігати
   семантику «усе або нічого», виконувати автентифікацію до першого байта
   та дотримуватися сигналів зворотного тиску (back-pressure).
8. **Composition** — лише `payment.fraud` та `payment.audit`
   можуть імпортувати з цього кога. Імпорти з інших когів є
   архітектурними помилками, *навіть якщо типи значень збігаються*.

Ці вісім зобов'язань живуть у системі типів. Перевіряльник типів
видає стабільні діагностики з кодами RFC для кожного порушення. Окремого
кроку «архітектурного рев'ю» не існує.

## 7. Як кожен примітив підключається до решти системи {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Примітив | Підключається до … |
|----------|--------------------|
| **Capability** | системи властивостей (`PropertySet`), системи контекстів (`using [...]`) та документа про [ортогональність](../orthogonality.md). |
| **Boundary** | мережевого кодування (`stdlib/encoding`), зворотного тиску (`stdlib/runtime`), автентифікації (`stdlib/security`). |
| **Composition** | модульної системи (монтування), реєстру пакетів-когів (`tooling/cog-packages`). |
| **Lifecycle** | CVE ([сім символів](../cve/seven-symbols.md)), звітів аудиту, міграції корпусів доведень. |
| **Foundation** | інвентаризації аксіом фреймворку (`verum audit --framework-axioms`), експорту доведень. |
| **Tier** | конвеєра байткоду VBC + LLVM AOT; `verum run --interp` проти `--aot`. |
| **Stratum** | дисципліни [MSFS coord](../../verification/msfs-coord.md). |
| **Shape** | агрегатного носія — на нього посилається кожен аудит-гейт. |

Кожен зв'язок документовано у відповідному поглибленому описі.

## 8. Чим анотація ATS-V *не є* {#8-what-ats-v-annotation-is-not}

Кілька уточнень, що запобігають типовим хибним тлумаченням.

- **`@arch_module(...)` — це не система прав доступу.** Це
  *тип* — статичний опис того, що ког стверджує про
  себе. Примусове забезпечення прав під час виконання — це завдання
  [системи контекстів](../../language/context-system.md).
- **`Shape` — це не об'єкт часу виконання.** Компілятор стирає
  `Shape` після завершення перевірки архітектурних типів. Продакшн-бінарні файли
  не містять жодних архітектурних метаданих, якщо це не ввімкнено явно через
  `@embed_shape(...)`.
- **Надлишково задекларована можливість не є помилкою.** Консервативність
  завжди дозволена; помилкою є *недодекларація* (тіло робить X, але
  Shape не перелічує X). Ця асиметрія віддзеркалює
  те, як працюють `unsafe` та володіння у посиланнях рівня 0.
- **`composes_with: []` — це не те саме, що відсутній `composes_with`.**
  Явний порожній список є найсуворішою можливою декларацією
  композиції: *жоден інший ког не може імпортувати цей*. Відсутня
  композиція є *дозвільним* значенням за замовчуванням: імпорти дозволені
  за умови проходження перевірок можливостей та меж.

## 9. Перехресні посилання {#9-cross-references}

- [Capability — першокласна можливість](./capability.md)
- [Boundary — типізований міжкоговий трафік](./boundary.md)
- [Composition — алгебра композиції когів](./composition.md)
- [Lifecycle — таксономія з 7 символів CVE](./lifecycle.md)
- [Foundation — метатеоретичний профіль](./foundation.md)
- [Tier — розміщення виконання](./tier.md)
- [Stratum — страта модулів MSFS](./stratum.md)
- [Shape — агрегатний носій](./shape.md)
- [Три ортогональні осі](../orthogonality.md) — можливість проти
  властивості проти контексту.
- [Огляд антипатернів](../anti-patterns/overview.md) — сорок
  канонічних дефектів, які виявляє ATS-V (32 базові + 8 зі смуги
  гігієни артикуляції CVE).
- [Протокол аудиту](../audit-protocol.md) — як запускати аудит-гейти,
  що споживають Shape-записи.
