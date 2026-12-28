---
sidebar_position: 1
title: "Архітектура як типи (ATS-V)"
description: "Архітектурна система типів Verum — перетворення самої архітектури на типізований, перевірюваний компілятором артефакт. Вісім примітивів, сорок шість антипатернів, поверхня для двох аудиторій."
slug: "/uk/docs/architecture-types"
locale: "uk"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Архітектура як типи (ATS-V) {#architecture-as-types-ats-v}

**Архітектурна система типів Verum (Architectural Type System for Verum,
ATS-V)** — це підсистема, що підіймає архітектурний задум (*хто, що і
через яку межу може робити, і за якої дисципліни*) з рівня тексту до
рівня системи типів. Діаграма — це лише миттєвий знімок у часі; `Shape`
у ATS-V — це перевірюване компілятором зобов'язання, яке подорожує
разом із кодом.

Ця сторінка є концептуальною точкою входу. Вона знайомить із вісьмома
примітивами, їхньою композиційною дисципліною, канонічним каталогом із
46 антипатернів і поверхнею для двох аудиторій (ергономіка для
розробника + строгість для аудитора), яку надає ATS-V.

## Швидкий старт {#quick-start}

Анотуйте модуль за допомогою `@arch_module(...)`, а потім огляньте й перевірте його архітектурну форму через CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # виведені повноваження проти зафіксованого @arch_module
verum arch check src/config_loader.vr              # запуск каталогу антипатернів проти @arch_module
verum arch explain [COG]                           # людиночитане зведення Shape (наразі заглушка Shape за замовчуванням)
verum arch catalog                                 # перелік канонічних кодів ATS-V-AP-NNN
```

## 1. Проблема дрейфу {#1-the-drift-problem}

Кожна довгоживуча система несе два архітектурні артефакти:

- **Мапу** — діаграми (C4 / UML / ArchiMate), текстові README, схеми на
  дошці.
- **Територію** — виконуваний код: сигнатури функцій, межі модулів,
  повноваження часу виконання, розгорнуті бінарні файли.

Вони починають розходитися в ту мить, коли команда випускає реліз. Мапи
відстають від рефакторингів; рефакторинги ламають інваріанти, зафіксовані
на мапах; кодова база стає єдиним авторитетним джерелом, але сам код не
пояснює, *чому* він влаштований саме так. Рев'юерам доводиться
відновлювати задум через `grep`, `git blame` і усні знання команди.

ATS-V усуває цей дрейф, **згортаючи мапу в саму територію**.
Архітектурний задум виражається тим самим поверхневим синтаксисом, що й
звичайні типи — варіантами, записами, протоколами, атрибутами — і
перевіряється тим самим компілятором, який перевіряє `Int + Int : Int`.
Існує рівно одне джерело істини, і це — сам код.

## 2. Вісім архітектурних примітивів {#2-the-eight-architectural-primitives}

Кожна анотація ATS-V будується з восьми базових примітивів рівня кога
(у парі з поверхнями атестації CVE та рівня корпусу), і кожен із них
виражається наявним синтаксисом Verum. Жоден не додає нової продукції
граматики: усе навантаження несуть уже наявні в мові варіанти, записи,
атрибути та протоколи.

| Примітив | Носій | На яке питання відповідає |
|----------|-------|---------------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (варіант) | Що цьому когу *дозволено* робити? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (запис) | Що перетинає межу кога і за якої дисципліни? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Які інші коги можуть легально компонуватися з цим? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (варіант) | На якій стадії зрілості перебуває цей артефакт? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (варіант) | У якому метатеоретичному профілі живе корпус доведень? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (варіант) | Де виконується цей код? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (варіант) | Який стратум логічної допустимості (конструктивний → класичний → +рефлексія → абсолютний) він займає? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (у ядрі `Shape`) | Агрегований носій — `Shape` *і є* типізований архітектурний відбиток. |

Ког (`cog`, одиниця компіляції) оголошує свій `Shape` через атрибут
`@arch_module(...)` на своєму оголошенні `module …;`.

### Мінімальна форма {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Компілятор читає це як зобов'язання. Кожне задеклароване твердження — *я
вимагаю ці повноваження, я відкриваю оті для композиції, я зберігаю ці
межові інваріанти, я виконуюся на цьому рівні, мій корпус доведень
спирається на цей фундамент* — перевіряється проти фактичного тіла коду
та навколишнього графа когів.

### Продакшен-форма строгого режиму {#production-grade-strict-form}

Продакшен-коги у строгому режимі надають повне CVE-замикання разом із
[примітивами CVE](./primitives/cve.md) у полі `declarations:`,
використовуючи канонічні конструктори `Capability.<Variant>(...)` в
атрибутах `@arch_module(...)`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Зведення ключових полів** (докладний розбір див. у
[primitives/overview](./primitives/overview.md)):

| Поле | Тип | Де читати |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | примітиви рівня кога | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | списки повноважень + межові інваріанти | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | ребра графа композиції | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | поверхня атестації CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (або запис `cve_closure`) | цитування розряджання по осях (обов'язкові в строгому режимі) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | чи примусово вимагає ког повної наявності CVE-замикання та CVE-AH | [audit-protocol](./audit-protocol.md) |

## 3. Архітектурна перевірка типів — що робить компілятор {#3-architectural-type-checking-what-the-compiler-does}

Звичайний перевіряльник типів запитує: *чи має значення, що потрапляє в
цей слот, належний тип?* Архітектурний перевіряльник типів ставить те
саме запитання на рівень вище: *чи має ког, що потрапляє в цей слот
композиції, належну форму `Shape`, і чи залишається тіло кога в межах
оголошеного обмеження повноважень?*

Перевірка є структурною, а не номінальною:

- **Тіло проти `requires`** — транзитивне виведення повноважень на
  основі рядків видобуває повноваження, що застосовуються розпізнаними
  викликами в тілі кога, і звіряє їх із явно заданим списком `requires`
  (`AP-001 CapabilityEscalation`). Пропущений `requires` не накладає
  обмеження; `requires: []` фіксує тіло на нульовій кількості
  потрібних повноважень.
- **Композиція (`B.requires ⊆ A.exposes`)** — якщо `Shape.exposes`
  кога A містить `Capability.Read(ResourceTag.Database("ledger"))`, а
  `Shape.requires` кога B перелічує його, структурна перевірка
  композиції допускає передачу; інакше композиція відхиляється зі
  стабільним RFC-кодом (`AP-018 MissingHandoff`,
  `AP-005 FoundationDrift`, …), який поіменно вказує на обидва коги.

Перевіряйте виведену та зафіксовану поверхні напряму за допомогою
`verum arch query --at FILE [--json]` або перевіряйте файл через
`verum arch check FILE [--strict]` (див.
[архітектуру ATS-V-2 з пріоритетом виведення](./ats-v2-direction.md)).

Архітектурні діагностики подаються через ту саму діагностичну
інфраструктуру, що й звичайні помилки типів — ті самі вказівники на
позиції в коді, та сама інтеграція з LSP, той самий робочий процес
`verum check`. Архітектура більше не є окремим етапом рев'ю; вона є
частиною компілятора.

Фаза ATS-V (`phase_ats_v`) виконується на **кожному шляху, що парсить
модуль** — `verum check`, `verum build`, `verum run`, режим одного
файлу чи проєктний режим — щойно з'являються оголошення модуля.
Некоректний `@arch_module(...)` сам є помилкою компіляції й ніколи не
ігнорується: невідоме поле (`UnknownField`, із підказкою щодо
написання), невідоме значення переліку (`UnknownVariant` — напр.,
стратум поза `{LFnd, LCls, LClsTop, LAbs}`) або пропущений обов'язковий
аргумент точно називають, що саме парсер не зміг прийняти. Модуль без
жодного `@arch_module(...)` проходить перевірку тривіально — анотування
є добровільним, а ось оцінювання того, що ви вже анотували, — ні.

## 4. Каталог із сорока шести антипатернів {#4-the-forty-six-anti-pattern-catalog}

Наведена вище перевірка — це фундамент; поверх нього ATS-V накладає
канонічний каталог із **сорока шести** архітектурних дефектів, кожен із
яких зареєстровано як предикат у `verum_kernel::arch_anti_pattern` і
дзеркально відтворено в `core.architecture.anti_patterns`. Каталог
поділяється на п'ять смуг:

- **Ядро повноважень / композиції (`AP-001` .. `AP-010`)** — ескалація
  повноважень, витік повноважень, цикл залежностей, змішування рівнів
  виконання, дрейф фундаменту, змішування реєстрів, перетин меж
  транзакції / ресурсу, регресія життєвого циклу, повнота
  CVE-замикання. Див.
  [класичні антипатерни](./anti-patterns/classical.md).

- **Онтологія меж / життєвого циклу / повноважень (`AP-011` .. `AP-026`)** —
  допустимість стратуму, межові інваріанти, неоголошені типи
  повідомлень, неавтентифіковані мережеві перетини, дисципліна
  `@deterministic`, лінійні / релевантні різновиди повноважень,
  пропущені передачі повноважень, зниження фундаменту, контракти
  персистентності й часових обмежень, відмивання повноважень,
  транзитивний життєвий цикл, дрейф між оголошенням і тілом,
  узгодженість фундаменту зі змістом. Див.
  [антипатерни онтології меж / життєвого циклу / повноважень](./anti-patterns/articulation.md).

- **Модально-часові (`AP-027` .. `AP-032`)** — часова неузгодженість,
  контрфактична крихкість, пропущене спряжене, порушення універсальної
  властивості, фантомна еволюція, нееквівалентний за Йонедою
  рефакторинг. Див.
  [модально-часові антипатерни](./anti-patterns/mtac.md) і
  [набір примітивів MTAC](./mtac.md).

- **Гігієна артикуляції CVE (`AP-033` .. `AP-040`)** — операціоналізує
  опорні поняття [архітектури CVE](./cve/overview.md): використання
  відкликаних цитувань, гіпотеза без плану дозрівання, інтерпретація у
  зрілому корпусі, підміна ролі спостерігача, безмежний аудит, неявний
  субстрат, надмірне розширення заякорення, самореференція без
  оператора й нерухомої точки. Див.
  [смугу гігієни артикуляції CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Чесність доведень і захист від обходу перевірок (`AP-041` .. `AP-046`)** —
  порожні контракти (`ensures true`, `requires == ensures`, нездійсненні
  передумови), тихі витоки `admit`/`sorry`, поля-свідки з голим `Bool`,
  відсутні свідки непорожності, несертифіковані вбудовані операції або
  аксіоми та відсутні семантичні негативні контролі. Див.
  [смугу чесності доведень](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Кожен антипатерн публікує:

1. **Стабільний RFC-код** (`ATS-V-AP-NNN`) — код ніколи не змінюється,
   навіть коли переписується текстове пояснення.
2. **Предикат перевірки** — формальну умову, за якої спрацьовує патерн.
3. **Виконуваний зонд** — найменший синтетичний контрприклад
   `Shape` + `DiagnosticContext` у парі з чистим еталоном у
   `verum_kernel::arch_probe`.
4. **Рецепт усунення** — конкретну трансформацію коду, яка розв'язує
   дефект.

Повний каталог перелічується командами `verum audit --arch-discharges`
і `verum arch catalog` та, отже, є частиною зовнішнього інтерфейсу
корпусу, а не приватною деталлю компілятора.

## 5. Узгодження з CVE — Constructive / Verifiable / Executable {#5-the-cve-alignment-constructive-verifiable-executable}

Примітив `Lifecycle` в ATS-V несе **канонічну семисимвольну таксономію
CVE**:

| Гліф | Варіант | Constructive | Verifiable | Executable |
|------|---------|--------------|------------|------------|
| `[T]` | `Theorem(since)` | так | так | так |
| `[D]` | `Definition` | так | тривіально | так |
| `[C]` | `Conditional(conds)` | умовно | умовно | умовно |
| `[P]` | `Postulate(citation)` | так | зовні | так |
| `[H]` | `Hypothesis(confidence)` | частково | відсутня | відсутня |
| `[I]` | `Interpretation(reason)` | відсутня | відсутня | відсутня |
| `[✗]` | `Retracted(reason, repl)` | н/з (відкликано) | — | — |

CVE — це *універсальний фрейм коректності*, який Verum застосовує до
кожного твердження, а не лише до архітектури. Тіло функції має
CVE-типізацію: *чи несе воно конструктор (C), чи допускає перевірку (V),
чи зводиться до виконуваного коду (E)?* Твердження теореми має
CVE-типізацію. Архітектурний `Shape` має CVE-типізацію. Сім символів
утворюють наскрізну таксономію, що дає змогу аудитору перелічити за
гліфом, які саме слоти вже зрілі (`[T]`/`[D]`), а які ще потребують
розряджання (`[H]`/`[I]`).

Повну модель CVE — три осі, сім конфігурацій, сім шарів L0..L6 —
задокументовано в:

- [CVE — три осі](./cve/three-axes.md) — Constructive, Verifiable,
  Executable як ортогональні виміри.
- [CVE — сім конфігурацій](./cve/seven-configurations.md) — семантика
  таблиці істинності над трьома осями та значення кожної клітинки.
- [CVE — сім символів](./cve/seven-symbols.md) — канонічна таксономія
  гліфів, уживана в `Lifecycle`, звітах аудиту й на поверхні для двох
  аудиторій.
- [CVE — сім шарів](./cve/seven-layers.md) — від L0 (об'єкт) до L6
  (антифілософський шар) і чому внутрішні підшари ATS-V L0..L7
  населяють лише CVE-L4.
- [Гігієна артикуляції](./cve/articulation-hygiene.md) — дисципліна
  заборони реєстрів на рівні CVE-L6.

## 6. Три ортогональні осі — Повноваження, Властивість, Контекст {#6-three-orthogonal-axes-capability-property-context}

Verum несе три незалежні виміри, які на практиці постійно плутають.
ATS-V робить їхню ортогональність явною та перевірюваною.

| Вісь | Носій | Фаза | Вартість | Що відстежує |
|------|-------|------|----------|--------------|
| **Повноваження (Capability)** | `@arch_module(requires: …, exposes: …)`, перелік `Capability` | архітектурна, під час компіляції | 0 нс | Що когу *дозволено* робити |
| **Властивість (Property)** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | під час компіляції на типах функцій | 0 нс | Що *тіло* функції фактично робить |
| **Контекст (Context)** | `using [Database, Logger, Clock]` | DI під час виконання | ~5–30 нс пошук | Які провайдери потрібні функції *зараз* |

Ці три осі вільно поєднуються. Функція може одночасно:

- Належати до кога з обмеженням
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (їй архітектурно дозволено відкривати вихідні TCP-з'єднання).
- Нести обчислювальні властивості `{Async, Fallible, IO}` (її тіло
  фактично виконує асинхронний ввід-вивід, що може завершитися помилкою).
- Вимагати контекст часу виконання `using [Logger, MetricsSink]`
  (сторона виклику мусить забезпечити ці залежності через `provide`).

Кожна відмова належить до власного рівня:

- Тіло, яке застосовує розпізнане повноваження поза задекларованим у
  когу списком `requires`, спричиняє
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Функція `pure fn`, що викликає операцію `{IO}` або `{Mutates}`, не
  проходить перевірку обчислювальних властивостей (`E503`).
- Місце виклику, що викликає функцію `using [...]` без охоплювального
  `provide`, не проходить перевірку контекстів (`E600`).

Повний розбір див. у розділі [Три ортогональні осі](./orthogonality.md).

## 7. Поверхня для двох аудиторій {#7-the-dual-audience-surface}

ATS-V має дві одночасні аудиторії, і кожен породжений нею артефакт
формується для обох:

**Поверхня для розробника** — лаконічна, ергономічна, необов'язкова.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

Анотація читається за секунди. Коли тіло відповідає оголошенню,
компілятор видає нуль діагностик; від розробника не вимагається
повторювати жодну інформацію, яку вже можна вивести з коду.

**Поверхня для аудитора** — вичерпна, машиночитана, обов'язкова.

```bash
$ verum arch query --at src/checkout.vr --json # виведені vs зафіксовані рядки повноважень
$ verum audit --arch-discharges                # 46 антипатернів + архітектурні інтринсики ядра
$ verum audit --counterfactual                 # що зміниться, якщо підмінити рішення?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3-слотова перевірка: підстановка + NbE + обгортка політики kernel_v0
$ verum audit --reflection-tower               # структурна діагностика рефлексії (structural_only; без реплею теорем)
$ verum audit --bundle                         # діагностика поточного виконання гейтів; без сукупного доказу доведення
```

Аудитор бачить стабільні RFC-коди, цитування, транзитивні залежності
графа доведень та інвентарі аксіом фреймворку — і жодного з цих
елементів розробникові не доводиться підтримувати вручну. Одне й те
саме джерело породжує обидва подання.

Детальну будову наведено на сторінці
[Поверхня для двох аудиторій](./dual-audience.md); гейти аудиту
каталогізовано в [Протоколі аудиту](./audit-protocol.md).

## 8. За межами статичних перевірок — модальні та контрфактичні міркування {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V — це не лише статичний перевіряльник форм. Система містить три
рушії міркувань, що працюють над архітектурним графом:

- **[Модально-часове архітектурне числення (MTAC)](./mtac.md)** —
  примітиви для міркування про те, *коли* було ухвалено архітектурне
  рішення (`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`),
  *хто* його спостерігає та *за якої модальності* воно справджується.
  Шість операторів модальної архітектурної логіки (`Necessity` □,
  `Possibility` ◇, `Eventually` ◇F, `Always` □G, `Until` U,
  `CounterfactualImpl` ⇨) компонуються з п'ятьма канонічними
  спостерігачами Йонеди (`EndUser`, `PeerCog`, `Stakeholder`,
  `Auditor`, `Adversary`).

- **[Рушій контрфактичних міркувань](./counterfactual.md)** —
  недеструктивний оцінювач, що відповідає на запитання *«а що, якщо…?»*
  щодо архітектурного графа. Підмініть рішення, змініть `Foundation`
  або скоригуйте набір повноважень — рушій повідомить, які інваріанти
  справджуються за обох сценаріїв (`HoldsBoth` — стабільний), лише за
  базового (`HoldsBaseOnly` — регресія), лише за альтернативного
  (`HoldsAltOnly` — поліпшення) або за жодного (`HoldsNeither` —
  нестабільний). Контрфактичний звіт є артефактом першого класу; він
  має версіонований за схемою JSON-формат і придатний для
  довгострокового зберігання у хроніках аудиту.

- **[Аналізатор спряжень](./adjunctions.md)** — розпізнає чотири
  канонічні спряження у графі проєктування (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, а також `CustomAdjunction`). Кожен примірник
  супроводжується маніфестом збереження/надбання, який описує, які
  інваріанти зберігаються при переході та які зобов'язання набуваються.

## 9. Самозастосування — ATS-V типізує сам себе {#9-self-application-ats-v-types-itself}

Згідно з дисципліною *відсутності чужорідних понять*
(no-foreign-concepts), сам ATS-V є когом мови Verum:
`core.architecture.types` оголошує власну анотацію `@arch_module(...)`.
Визначення типів для `Capability`, `Boundary`, `Lifecycle`,
`ModuleShape` тощо живуть у файлах `.vr`, які перевіряє той самий
перевіряльник типів. Привілейованих обхідних шляхів не існує. Якщо
система типів ATS-V відхиляє `Shape`, це стосується і форм `Shape`, що
належать її власній реалізації.

Це більше, ніж естетика. Самозастосування — це *перевірка* достатності
примітивів ATS-V. Примітив, якого сам ATS-V потребує, але не здатен
виразити у власній поверхні, за побудовою не належить до канонічного
набору.

Формальну самоатестацію наведено в розділі
[Самозастосування](./self-application.md).

## 10. Що містить цей розділ {#10-what-this-section-contains}

Від цього огляду категорія розгалужується на наведені нижче ґрунтовні
документи. Кожен із них є самодостатнім — ви можете починати читання з
будь-якого та переходити за внутрішніми перехресними посиланнями до
решти.

```text
architecture-types/
├── index.md                         (ця сторінка)
│
├── primitives/
│   ├── overview.md                  · підсумок примітивів
│   ├── capability.md                · повноваження першого класу
│   ├── boundary.md                  · дисципліна типізованого обміну між когами
│   ├── composition.md               · алгебра композиції когів
│   ├── lifecycle.md                 · 7-символьна таксономія CVE
│   ├── foundation.md                · метатеоретичний профіль
│   ├── tier.md                      · розміщення виконання
│   ├── stratum.md                   · стратум логічної допустимості
│   ├── shape.md                     · агрегований носій
│   ├── cve.md                       · оголошення атестації CVE
│   └── corpus.md                    · міжкогові інваріанти корпусу
│
├── cve/
│   ├── overview.md                  · універсальний фрейм коректності
│   ├── three-axes.md                · виміри C / V / E
│   ├── seven-configurations.md      · семантика таблиці істинності
│   ├── seven-symbols.md             · канонічна таксономія гліфів
│   ├── seven-layers.md              · стратифікація L0 .. L6
│   ├── articulation-hygiene.md      · дисципліна самозастосування CVE-L6
│   └── architectural-revisions.md   · хроніка ревізій L4
│
├── anti-patterns/
│   ├── overview.md                  · каталог із 46 патернів + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · повний індекс патернів AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Повноваження / Властивість / Контекст — три осі
├── mtac.md                          · модально-часове архітектурне числення
├── counterfactual.md                · рушій контрфактичних міркувань
├── adjunctions.md                   · канонічні архітектурні спряження
├── audit-protocol.md                · робочий процес аудиту корпусу
├── dual-audience.md                 · поверхня розробника проти поверхні аудитора
├── self-application.md              · ATS-V, анотований самим ATS-V
├── operationalisation.md            · допоміжні функції чистих даних і фіксатори коректності
├── ats-v2-direction.md              · архітектура з пріоритетом виведення та verum arch query
├── red-team.md                      · змагальне моделювання загроз — вектори атак і закриття
└── cross-side-pin.md                · дисципліна узгодження ядро ↔ Verum
```

Бібліотека `core/architecture/` на боці Verum складається з одинадцяти
файлів підмодулів, реекспортованих через `mod.vr`, які відкривають
операційний шар ATS-V: `types.vr`, `capability_ontology.vr`,
`anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`,
`yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr` та `parse.vr`.
Кожен із них містить свої типи, допоміжні функції та аксіомні містки
`@kernel_discharge(...)` до відповідника на боці ядра в
`crates/verum_kernel/src/arch*.rs`. Повний каталог див. у
[operationalisation](./operationalisation.md), а гарантію синхронного
узгодження обох сторін — у [cross-side-pin](./cross-side-pin.md).

Читачеві, який тільки знайомиться з архітектурною типізацією, варто
пройти маршрутом **[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) →
[audit-protocol](./audit-protocol.md)**. Читач із досвідом інженерії
верифікації може віддати перевагу маршруту
**[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Місце ATS-V у ширшій картині Verum {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V — це один із трьох взаємопов'язаних вимірів системи типів, які
несе Verum:

- **Система типів значень** — Гіндлі — Мілнера з типами-уточненнями,
  залежними типами, лінійністю та поліморфізмом рядків. Задокументовано
  в [Мова → Типи](/uk/docs/language/types).
- **Драбина верифікації** — впорядковані семантичні стратегії від
  `runtime` до `certified` і `synthesize` (із дев'ятьма впорядкованими
  рівнями `VerifyStrategy` у `core.architecture.types` та тринадцятьма
  ключовими словами граматики `@verify(...)`). Задокументовано в
  [Верифікація](/uk/docs/category/verification).
- **Архітектурна система типів** — те, що охоплює *ця* категорія.

Ці три виміри поділяють спільний компілятор, спільну діагностичну
інфраструктуру та спільну довірену межу. Помилка в механізмі
верифікації не може зробити ATS-V некоректною; помилка в архітектурному
перевіряльнику не може вкинути хибні теореми до корпусу доведень.
Ортогональність є структурною, а не лише стилістичною.

Високорівневе бачення, яке поєднує всі три виміри, викладено в
[Філософія → Принципи](/uk/docs/foundations/principles).
