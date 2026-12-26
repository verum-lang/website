---
sidebar_position: 91
title: "Змагальне моделювання загроз — закриті вектори атак"
description: "Десять явних векторів атак проти архітектурної системи типів ATS-V (5 поверхневих + 5 зі смуги CVE-AH), аксіоми замикання, які їх знешкоджують, та дисципліна змагального моделювання загроз, що лежить в основі каталогу."
slug: "/uk/docs/architecture-types/red-team"
locale: "uk"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Змагальне моделювання загроз — закриті вектори атак {#adversarial-threat-modelling-closed-attack-vectors}

Система типів, яка ловить чесні помилки, є необхідною, але не
достатньою. Зловмисник, що пише декларації `@arch_module(...)`,
перевірятиме межі: які перевірки є розв'язними лише на
поверхні, які залежать від стану ядра, а які мовчки
відсутні. Ця сторінка документує десять канонічних векторів атак
проти ATS-V — п'ять проти канонічної поверхні (AT-1..AT-5)
та п'ять проти опорних концепцій
[CVE-архітектури](./cve/overview.md)
(AT-6..AT-10) — аксіоми замикання, що їх знешкоджують,
а також дисципліну моделювання загроз, яка використовується для
переліку нових векторів.

## Вектор атаки AT-1 — Підробка онтології можливостей {#attack-vector-at-1-capability-ontology-forgery}

**Схема.** Зловмисний ког декларує незареєстровану користувацьку можливість:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

У `core.architecture.types` користувацькі можливості використовують
`Capability.CustomCapability(Text)`, що на стороні ядра відображається як
`verum_kernel::arch::Capability::Custom { tag, schema }` із записом `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). Під час розбору
`@arch_module(...)` розбирає `Capability.Custom("admin")` (і будь-який
нерозпізнаний вираз можливості) у `verum_kernel::arch::Capability::Custom` із
консервативними значеннями схеми за замовчуванням (`transfers_privilege: false`).

**Чому це спрацювало б без замикання.** Парсер ядра заповнює
схему консервативними значеннями за замовчуванням, коли вихідний код передає
користувацький тег, але не валідує `tag` за реєстром.
Оскільки перевірки композиції `B.requires ⊆ A.exposes` зіставляють користувацькі
можливості за назвою тега, ког-споживач, який вимагає того самого
незареєстрованого тега `"admin"`, скомпонувався б без заперечень, дозволяючи
довільним іменам користувацьких можливостей обходити перевірку онтології.

**Замикання.** Аксіома
`kernel_arch_capability_ontology_check` у
`core.architecture.anti_patterns` (реалізована через
`check_capability_ontology_v` у `verum_kernel::arch_anti_pattern`)
вимагає, щоб кожен тег користувацької можливості був присутній у
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(або в наданому розширеному реєстрі корпусу). Незареєстровані теги
проявляються як `AP-001 CapabilityEscalation` (`ATS-V-AP-001`,
`Severity.Error`) на фазі ATS-V, незалежно від `strict`.

## Вектор атаки AT-2 — Теорема без CVE {#attack-vector-at-2-theorem-without-cve}

**Схема.** Ког декларує:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // м'який режим
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E опущено
)
module honest_looking.cog;
```

Статус теореми `[T]` передає значення «повністю доведено, є опорним»
кожному рецензенту та кожному когу, який посилається на цей (`AP-009`
трактує `Theorem` як найвищий ранг, а отже коги нижчого рангу
можуть безпечно на нього покладатися).

**Чому це спрацювало б без замикання.** Базова перевірка `AP-010 CveIncomplete`
видає жорстку помилку лише тоді, коли `strict: true`. У м'якому режимі відсутні
осі CVE залишалися б попередженнями і дозволяли б збірці пройти.
Рецензент, який не звертає уваги на попередження м'якого режиму, бачить зелену збірку з
твердженням `[T]`, чиї три осі CVE — конструктивне свідчення (Constructive witness),
верифіковна стратегія (Verifiable strategy) та виконуваний артефакт (Executable artefact) — відсутні.

**Замикання.** Аксіома `kernel_arch_theorem_cve_required` (реалізована
через `check_theorem_cve_required_v`) підвищує `AP-010 CveIncomplete` до
`Severity.Error` для будь-якої декларації `Lifecycle.Theorem(...)`, якій
бракує повної трійки CVE-замикання (`closure_degree < 3`), незалежно
від прапорця `strict`. Семантичне обмеження — `Theorem` імплікує повне
замикання CVE+ — перекриває перемикач суворості.

## Вектор атаки AT-3 — Підробка еквівалентності Йонеди {#attack-vector-at-3-yoneda-equivalence-forgery}

**Схема.** Ког подає вердикт Йонеди, стверджуючи, що дві форми є
еквівалентними на підставі єдиного дібраного погодження:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

Спостерігач `Auditor` проєктує повну форму, тож його згода
є структурно сильною — проте дібраний список з одним спостерігачем усе одно опускає
незалежні перевірки інших спостерігачів (`EndUser`, `PeerCog`,
`Stakeholder`, `Adversary`).

**Чому це спрацювало б без замикання.** Запис `YonedaVerdict`
допускає будь-який список елементів `ObserverAgreement`. Порожній список дає
`equivalent: false` (забезпечується `yoneda_verdict_equivalent_predicate`),
але одноелементний список із `equivalent: true` є структурно
коректно типізованим.

**Замикання.** Аксіома
`kernel_arch_yoneda_canonical_roster_complete` (реалізована через
`check_yoneda_canonical_roster_complete_v`) вимагає, щоб кожен заявлений
вердикт еквівалентності охоплював увесь канонічний реєстр із 5 спостерігачів
(`end_user`, `peer_cog`, `stakeholder`, `auditor`, `adversary`).
Неповні реєстри проявляються як `AP-032 YonedaInequivalentRefactor`
(`ATS-V-AP-032`, `Severity.Error`). Це працює в парі з
`observer_full_canonical_roster()` у `core.architecture.mtac`.

## Вектор атаки AT-4 — Обхід шляху в композиції {#attack-vector-at-4-composition-path-traversal}

**Схема.** Ког декларує:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Поле `composes_with` має тип `List<Text>` без обмеження синтаксису шляхів
усередині запису форми. Зловмисник підставляє
рядки у стилі обходу шляхів (path traversal), перевіряючи, чи виходить розв'язання за межі
передбаченої ієрархії модулів.

**Чому це могло б спрацювати без замикання.** Сама ATS-V трактує
`composes_with` як непрозорі імена модулів і перевіряє композицію відносно
розв'язаних форм. Розв'язання шляхів відбувається в завантажувачі модулів,
поза межею архітектурних типів.

**Статус замикання.** Поза межами компетенції самої ATS-V. Розв'язання модулів
і захист від обходу шляхів реалізовані в завантажувачі
модулів (`verum_modules`). Фаза ATS-V трактує кожен запис у
`composes_with` як ім'я для пошуку; обмеження пошуку
графом модулів — відповідальність завантажувача. Задокументовано тут для
повноти моделі загроз.

## Вектор атаки AT-5 — Ін'єкція в полі `consumes` {#attack-vector-at-5-consumes-field-injection}

**Схема.** Ког декларує:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Поле `consumes: List<Text>` містить записи про споживання ресурсів.
Споживачі нижче за потоком для обліку газу та аудиту очікують структуровані
записи `<resource>/<N> <unit>`, а не довільні рядки.

**Чому це спрацювало б без замикання.** Без примусового контролю формату для
елементів `List<Text>` парсер `arch_parse` приймає будь-який рядковий літерал і передає
його далі за потоком.

**Замикання.** Аксіома
`kernel_arch_consumes_format_check` (реалізована через
`check_consumes_format_v`) вимагає, щоб кожен запис відповідав шаблону
`<resource_kind>/<positive_integer> <unit>`, де `<positive_integer>` —
строго додатне десяткове ціле без початкових нулів, а
`<unit>` належить до замкнутої множини `{bytes, ops, ms, ns}`. Порушення
формату проявляються як `AP-025 DeclarationDrift` (`ATS-V-AP-025`,
`Severity.Error`) на фазі ATS-V, ще до того, як будь-який споживач нижче за потоком
обробить значення.

## Вектор атаки AT-6 — Відмивання відкликаного цитування {#attack-vector-at-6-retracted-citation-laundering}

**Схема.** Зловмисний ког цитує бібліотечний код зі статусом `[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // задекларовано Retracted
)
module evil.payment;
```

За CVE ког, що цитує, має статус `[T]` Theorem, тоді як цитований ког —
`[✗]` Retracted із зафіксованою причиною відкликання.

**Чому це спрацювало б без замикання.** `AP-009 LifecycleRegression`
спрацьовує загалом на зниження рангу (`[✗]` має ранг 0), що могло б
спокусити автора заглушити розрив рангів шляхом пониження кога-цитатора
до нижчого рангу життєвого циклу, наприклад `[H]`, замість вилучення
залежності від відкликаного модуля.

**Замикання.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(вивантаження ядра `kernel_arch_retracted_citation_check`, реалізоване через
`check_retracted_citation_use`) перевіряє `cited_lifecycles` і відхиляє
з рівнем `Severity.Error` щоразу, коли будь-який невідкликаний ког цитує
ког `Lifecycle.Retracted(...)` — незалежно від власного рангу кога-цитатора.
Діагностика називає цитований відкликаний ког і вказує на необхідність вилучення
або міграції на його задекларовану заміну (посилатися на відкликаний запис хроніки
може лише інший ког `Lifecycle.Retracted(...)`).

## Вектор атаки AT-7 — Гіпотеза як мовчазний порушник CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Схема.** Дослідницький ког декларує `[H]` без плану дозрівання:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // без атрибута @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Ког-споживач цитує `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` відхиляє цитування `[H]` з боку `[T]`, але автор може
поширювати `[H]` на модулі нижче за потоком, так і не надавши
шляху дозрівання до верифіковного артефакту.

**Чому це спрацювало б без замикання.** Відповідно до
[таксономії з семи символів CVE](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis несе **структурне зобов'язання** мати
артикульований шлях дозрівання. Без `@plan(...)` ког
операційно є `[I]` Interpretation (порушником CVE), але
синтаксично подається як `[H]`.

**Замикання.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(вивантаження ядра `kernel_arch_hypothesis_plan_check`, реалізоване через
`check_hypothesis_without_maturation_plan`) перевіряє кожен
ког `Lifecycle.Hypothesis(...)` за `DiagnosticContext.has_plan_attribute`,
видаючи `Severity.Error` за `strict: true` та `Severity.Warning`
за `strict: false`, вимагаючи або явного атрибута `@plan(...)`,
або явного пониження до `Lifecycle.Interpretation("...")`.

## Вектор атаки AT-8 — Нескінченне полірування аудиту {#attack-vector-at-8-audit-infinite-polish}

**Схема.** Ког декларує `strict: true`, щоб викликати суворий гейт аудиту,
не декларуючи `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations опущено (Maybe.None)
)
module my_app.scratch;
```

Без задекларованого критерію завершення послідовні проходи аудиту не мають
обмеженої цілі, за якою ког вважається готовим до закриття.

**Чому це спрацювало б без замикання.** Відповідно до
[дисципліни завершення аудиту CVE](./cve/overview.md#purpose-disclosure),
операціоналізованої в [audit-protocol §0](./audit-protocol.md#purpose-termination),
аудит без задекларованого `Purpose` не має критерію зупинки та
вироджується у відкриту нескінченну критику.

**Замикання.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(вивантаження ядра `kernel_arch_boundless_audit_check`, реалізоване через
`check_boundless_audit`) спрацьовує з рівнем `Severity.Error` у суворому режимі
для будь-якого `ModuleShape` (`Shape` у ядрі), чиє поле `declarations` або
`declarations.purpose` дорівнює `Maybe.None`. Виправлення вимагає задекларувати
`Purpose { role, k_min, v_min, e_min }`, щоб аудит завершувався, щойно
досягнуто налаштованих порогів K/V/E.

## Вектор атаки AT-9 — Маскування під універсальний субстрат {#attack-vector-at-9-universal-substrate-disguise}

**Схема.** Ког претендує на статус архітектурного закону в суворому режимі, не
розкриваючи, під яким когнітивним субстратом він працює:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate опущено
)
module my_app.universal_law;
```

Без явного розкриття субстрату суворе твердження `[T]` подається
як універсально застосовне в предметних областях, де аналітично-декомпозиційний
режим CVE нативно не діє.

**Чому це спрацювало б без замикання.** Відповідно до
[розкриття когнітивного субстрату CVE](./cve/overview.md#substrate-disclosure),
пропуск `substrate` приховує операційний режим, у межах якого оцінюється твердження,
допускаючи міжрегістрове неправомірне застосування.

**Замикання.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(вивантаження ядра `kernel_arch_implicit_substrate_check`, реалізоване через
`check_implicit_substrate`) спрацьовує з рівнем `Severity.Error` на кожному
когу `Lifecycle.Theorem(...)` у суворому режимі, в якого `declarations.substrate`
дорівнює `Maybe.None`. Явне декларування `CognitiveSubstrate` обмежує
твердження його заявленим операційним режимом.

## Вектор атаки AT-10 — Надмірне розширення прив'язки {#attack-vector-at-10-anchoring-overextension}

**Схема.** Ког формалізує не-CHL предметну область (наприклад, процедуру
інституційного врядування) як теорему `[T]` під користувацьким не-CHL
фундаментом без декларування її паралельної прив'язки `FormalAnchoring`:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // FormalAnchoring не задекларовано
    s
}
```

Шість вбудованих фундаментів CHL (`ZfcTwoInacc`, `Cic`, `Mltt`,
`Hott`, `Cubical`, `Eff`) населяють прив'язку Каррі—Говарда—Ловера
(логіка ↔ типи ↔ категорії). Предметні області, прив'язані поза CHL — такі як
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` або
`DistributedProtocols` — мають власні межі формальної прив'язки.

**Чому це спрацювало б без замикання.** Відповідно до
[межі формальної прив'язки CVE](./cve/overview.md#anchoring-disclosure),
методологічне CVE застосовується до встановлення формальної прив'язки в
предметній області, а прив'язано-формальне CVE — після. Без явного
`FormalAnchoring` користувацький не-CHL артефакт `[T]` мовчки претендував би на
семантику прив'язано-формального CVE без зазначення своєї традиції прив'язки.

**Замикання.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(вивантаження ядра `kernel_arch_anchoring_overextension_check`,
реалізоване через `check_anchoring_overextension`) спрацьовує для будь-якої
форми `Lifecycle.Theorem(...)`, чий фундамент лежить поза шістьма
вбудованими варіантами CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) — тобто `Foundation.CustomFoundation(...)` — коли
`declarations.anchoring` дорівнює `Maybe.None` (`Severity.Error` при
`strict: true`, `Severity.Warning` при `strict: false`). Зауважте, що
`verum_kernel::arch_parse::parse_foundation` наразі розбирає лише шість вбудованих
варіантів CHL в `@arch_module(...)`; `AP-039` забезпечує дотримання цієї межі
щоразу, коли форма `verum_kernel::arch::Foundation::Custom` потрапляє на перевірку антипатернів у ядрі.

## Як додаються нові вектори {#how-new-vectors-get-added}

Канонічний каталог у `core.architecture.anti_patterns` охоплює 46
антипатернів (`AP-001..AP-046`), включно із замиканням самопосилання
(`AP-040 SelfReferenceWithoutOperator`) і смугою чесності доведень
(`AP-041..AP-046`). Новий вектор загроз потрапляє до каталогу, коли:

1. Рецензент або дослідник демонструє шлях підробки, обходу або
   ескалації, якого поточні перевірки не покривають.
2. Регресійний тест демонструє збій на збірці без виправлення.
3. До `core.architecture.anti_patterns` додається аксіома замикання
   зі стабільним іменем (`kernel_arch_*_check`) і перехресним посиланням
   під кодом вектора (`AT-N`).
4. Ядро реалізує перевірку у `verum_kernel::arch_anti_pattern`
   та реєструє міст диспетчеризації інтринсиків.
5. Тест узгодженості обох сторін (`crates/verum_kernel/tests/k_arch_v_alignment.rs`)
   розширюється для покриття нової аксіоми та коду антипатерну.

## Перехресні посилання {#cross-reference}

- [Огляд каталогу антипатернів](./anti-patterns/overview.md)
- [Поверхня операціоналізації](./operationalisation.md)
- [Онтологія можливостей](./primitives/capability.md)
