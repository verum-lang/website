---
sidebar_position: 5
title: "Життєвий цикл (Lifecycle) — семисимвольна таксономія CVE"
description: "Як Verum кодує зрілість кожного архітектурного артефакту: дев'ять варіантів, відображених на сім канонічних гліфів CVE."
slug: "/uk/docs/architecture-types/primitives/lifecycle"
locale: "uk"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Життєвий цикл (Lifecycle) — семисимвольна таксономія CVE {#lifecycle-cve-7-symbol-taxonomy}

Кожен ког Verum оголошує своє поле `ModuleShape.lifecycle` (у ядрі
`Shape.lifecycle`) — позицію артефакту в
[семисимвольній таксономії CVE](../cve/seven-symbols.md). Це оголошення
зчитують механізм аудиту, лінтер, каталог антипатернів компілятора та
двоаудиторна поверхня, що формує подання як для розробників, так і для
аудиторів.

Ця сторінка є операційним довідником. Із концептуальною основою семи
символів ознайомтеся в розділі
[CVE — Constructive / Verifiable / Executable](../cve/overview.md);
канонічну таблицю гліфів наведено в розділі
[CVE — сім канонічних символів](../cve/seven-symbols.md). Ця сторінка
спирається на обидва документи.

## 1. Варіант `Lifecycle` {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Дев'ять варіантів — сім із них відповідають канонічним гліфам CVE; два
(`Plan` і `Obsolete`) є успадкованими (legacy) варіантами ATS-V,
збереженими для зворотної сумісності.

| Варіант | Гліф CVE (`lifecycle_cve_glyph`) | Тег (`lifecycle_tag`) | Ранг (`lifecycle_rank`) | Допустимий у зрілому корпусі? |
|---------|----------------------------------|-----------------------|-------------------------|-------------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | так (вимагає повного CVE-замикання) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | так |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | так |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | так |
| `Plan(target_completion)` | `"Plan"` (legacy) | `"plan"` | 3 | успадковане значення за замовчуванням без анотації |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | ядро вимагає `@plan(...)` (`AP-034`, наразі спрацьовує безумовно в компіляторі/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | ні — заборонено в `strict: true` (`AP-035`; прапорець корпусу не підключено) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | ні — цитування спричиняє `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, legacy) | `"obsolete"` | 0 | ні — замініть перед вилученням |

## 2. Місця оголошення {#2-declaration-sites}

Ког оголошує `Lifecycle` один раз — в атрибуті `@arch_module(...)` над
інструкцією `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Два наслідки:

1. **Один `Lifecycle` на ког.** `Lifecycle` — це твердження рівня
   модуля, а не атрибут окремої функції. Гранулярність верифікації на
   рівні функцій виражається через `@verify(strategy)` (драбину
   верифікації). (У `verum_kernel::arch_parse::parse_lifecycle` варіант
   `Hypothesis(...)` наразі нормалізується до `ConfidenceLevel.Medium`,
   `Conditional(...)` нормалізує список умов до порожнього, а
   `Retracted(...)` нормалізує `replacement` до `Maybe.None`; атрибут
   `@plan(...)` ще не розбирається в
   `DiagnosticContext.has_plan_attribute`.)
2. **Значення за замовчуванням і суворість.** Якщо `lifecycle` опущено
   в `@arch_module(...)`, `shape_default_for_unannotated()` за
   замовчуванням встановлює `Lifecycle.Plan("unspecified")`. Коли задано
   `strict: true`, парсер вимагає повного CVE-замикання (`cve_closure`
   або три пласкі поля `cve_closure_*`), `AP-035` відхиляє
   `Lifecycle.Interpretation`, `AP-037` вимагає `declarations.purpose`,
   а для `Lifecycle.Theorem(...)` антипатерн `AP-038` вимагає
   `declarations.substrate`.

## 3. Впорядкування життєвого циклу та дисципліна цитування {#3-lifecycle-ordering-and-citation-discipline}

Частково впорядкована множина (poset) на `Lifecycle` є *опорною* в
архітектурному перевіряльнику.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
примусово забезпечує єдину сувору нерівність рангів на кожному прямому
цитуванні:

> Ког із `Lifecycle` рангу `R` може цитувати лише коги з `Lifecycle`
> рангу `≥ R` (порушення спрацьовує щоразу, коли
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

Впорядкування рангів таке:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Наслідки часткового порядку рангів:

- `[T]` `Theorem`-ког (ранг 6) може цитувати `[T]` коги (ранг 6);
  цитування будь-якого кога строго нижчого рангу (як-от `[D]`/`[C]`
  рангу 5, `[P]` рангу 4 або `[H]` рангу 2) спричиняє `AP-009`.
- `[D]` `Definition`-ког або `[C]` `Conditional`-ког (ранг 5) може
  цитувати `[T]` (6), `[D]` (5) або `[C]` (5), але не `[P]` (4),
  `Plan` (3), `[H]` (2), `[I]` (1) чи `[✗]`/`[O]` (0).
- `[P]` `Postulate`-ког (ранг 4) може цитувати ранг `≥ 4`, і так далі
  вниз за частковим порядком.

Поширена пастка — *транзитивна* регресія життєвого циклу: ког `A`
(ранг 6) цитує ког `B` (ранг 6), який своєю чергою цитує ког `C`
(ранг 2 `[H]`). Пряме ребро `A → B` задовольняє `AP-009`, але
двоперехідний ланцюг `A → B → C` спричиняє
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
через `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Поваріантний операційний посібник {#4-variant-by-variant-operational-guide}

Кожен варіант має рекомендовану дисципліну щодо того, *коли його
використовувати*, *які додаткові атрибути додавати* та *як доводити
його до зрілості*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Коли:** ког повністю доведено, його верифікаційні твердження
розряджаються на оголошеній стратегії `VerifyStrategy`, і всі три осі
CVE (Constructive, Verifiable, Executable) замкнені.

**Супутні атрибути:** `@verify(certified)` (або інша сильна стратегія)
на публічних функціях, повне `cve_closure` (або запис `cve_closure:
CveClosure { ... }`, або пласкі поля `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`), а за потреби — маркери
`@framework(...)` для процитованих зовнішніх результатів. У **суворому
режимі** ког також повинен оголосити:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — оголошені
  пороги, що обмежують аудит
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  розкриття когнітивного субстрату
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — обов'язково щоразу, коли
  `Foundation` лежить **поза** шістьма профілями домену CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Значення осі E.** `[T]` `Theorem` вимагає вісь E у сенсі
**`StructuralReadiness`**, згідно з
[трьома осями CVE §3.0](../cve/three-axes.md#three-senses). «Наразі
працює в продакшені» (`CurrentExecution`) та «працював у минулому»
(`PostFactumChronicle`) — це відмінні поняття; їхнє змішування зі
структурною готовністю є колізією регістрів.

**Примусова перевірка.** Оголошення `Lifecycle.Theorem(...)` без
повністю замкненої трійки CVE спричиняє
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) на рівні
серйозності `Error` у `verum_kernel::arch_anti_pattern` **незалежно від
прапорця `strict`** (замикання AT-2 `check_theorem_cve_required_v`).
Оскільки `CveIncomplete` класифікується як невиконане зобов'язання
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), звичайна компіляція виводить
його як попередження з кодом `ATS-V-AP-010`, щоб борг доведень не
поширювався каскадом на залежні модулі, тоді як `verum arch check --strict`
і `verum audit` трактують його як критичну помилку (а `strict: true`
вимагає всі три поля CVE ще на етапі розбору). Саме тому заголовки
стандартної бібліотеки за замовчуванням мають `Lifecycle.Definition`:
модуль, який визначає власну поверхню без претензії на теорему, прямо
це вказує та підвищується до `Theorem` разом зі своїм CVE-замиканням.

**Шлях дозрівання:** відсутній — `[T]` є термінальним статусом. Щоб
*відкликати* `[T]`, перейдіть до
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Коли:** ког встановлює *межу* — типи, записи онтології повноважень,
константи конфігурації. Немає теореми для доведення; самі визначення є
змістом.

**Супутні атрибути:** `@derive(...)` для автоматичного виведення
протоколів, `@repr(C)` для важливих для FFI записів.

**Шлях дозрівання:** відсутній — `Definition` є термінальним. Якщо межа
набуває теорем, що потребують формальної розрядки, підвищіть статус до
`Conditional` або `Theorem` разом із повним CVE-замиканням.

**Приклад:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Коли:** ког доведено *за перелічених припущень*. Поза цими
припущеннями твердження кога не застосовуються. Корисно, коли доведення
спираються на зовнішні інваріанти (гарантії ОС, поведінку апаратного
забезпечення або явні передумови протоколу).

**Супутні атрибути:** `@verify(formal)` (або сильніше) на функціях, що
розряджають умовні властивості.

**Шлях дозрівання:** розрядіть умови (перехід до `[T]`) або понизьте
до `[H]`, якщо умови неможливо задовольнити.

**Приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Примітка: `parse_lifecycle` наразі приймає `Lifecycle.Conditional(...)`
і зберігає порожній список умов у розібраній `Shape`.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Коли:** ког приймається *без* внутрішнього доведення на підставі
зовнішнього цитування: рецензованої наукової статті, опублікованого
корпусу доведень або аксіоми розрядки ядра.

**Супутні атрибути:** `@framework(name, "citation")` або
`@kernel_discharge("...")` на постульованих аксіомах, щоб команди
`verum audit --framework-axioms` і `verum audit --arch-discharges`
перелічували їх.

**Шлях дозрівання:** зазвичай термінальний. Щоб інтерналізувати
постулат (замінити зовнішню довіру внутрішнім доведенням), перейдіть
до `[C]` або `[T]` та приберіть цитування аксіоми фреймворку.

**Приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(успадкований, legacy)* {#4-5-plan-targetcompletion-text-legacy}

**Коли:** запланована робота, ще не реалізована. Відрізняється від `[P]`
`Postulate` (який спирається на зовнішнє цитування). Також
використовується як `lifecycle` за замовчуванням у
`shape_default_for_unannotated()` (`Lifecycle.Plan("unspecified")`).

**Чому збережено.** Наявні оголошення `@arch_module(lifecycle:
Lifecycle.Plan(...))` залишаються підтримуваними для зворотної
сумісності.

**Рекомендації щодо заміни.** Новий код має надавати перевагу
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` у парі з явним планом
дозрівання (з огляду на те, що `@plan(...)` ще не підключено до
`DiagnosticContext.has_plan_attribute`), `Postulate` — для процитованих
припущень і `Conditional` — для умовних доведень.

**Обробка в аудиті.** `Plan` має ранг `3` (вище за `Hypothesis` рангу 2
й нижче за `Postulate` рангу 4) і тег `"plan"` / гліф `"Plan"`. Сам по
собі він не спричиняє помилки, але коги вищого рангу (`Theorem`,
`Definition`, `Conditional`, `Postulate`) не можуть цитувати `Plan`-ког
без спрацювання `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Коли:** припущення або активне проєктування ще без доведень і тестів.
У предикаті ядра `check_hypothesis_without_maturation_plan` ког `[H]`
без `ctx.has_plan_attribute` спричиняє
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` у суворому режимі, `Warning` у м'якому режимі). У поточному
проході компілятора та CLI атрибут `@plan(...)` ще не розбирається в
`has_plan_attribute`, тож `AP-034` спрацьовує на кожному когу з
`Lifecycle.Hypothesis` (а `parse_lifecycle` нормалізує розібраний
рівень довіри до `ConfidenceLevel.Medium`).

**Супутні атрибути:** `@plan(target: "...", milestones: [...])`
(документаційна конвенція, доки атрибут не буде підключено до
`has_plan_attribute`).

**Шлях дозрівання:** у міру дозрівання кога переходьте до:

- `Conditional(...)`, щойно з'являється доведення за явних гіпотез,
- `Theorem(...)`, щойно з'являється безумовне доведення з повним
  CVE-замиканням, або
- `Retracted(...)`, якщо гіпотезу відхилено чи спростовано.

**Приклад:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Коли:** ког записано за відсутності всіх трьох осей CVE й без плану
дозрівання. *Лише перехідний стан*. Зрілий корпус містить нуль записів
`[I]` — кожна `Interpretation` повинна або дозріти до вищого статусу,
або бути вилученою перед випуском.

У режимі `strict: true` (або коли в перевірках ядра встановлено
`ctx.in_mature_corpus` — `phase_ats_v` та `verum audit --arch-corpus`
наразі залишають `in_mature_corpus` зі значенням `false`, тож на шляху
компілятора/CLI це спрацьовує лише за `strict: true`) оголошення
`Lifecycle.Interpretation(...)` спричиняє
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), а функція `lifecycle_is_mature_corpus_forbidden` повертає
`true` виключно для `Interpretation`.

**Шлях дозрівання:** доведіть (`→ [T]` / `[C]`), понизьте з планом
(`→ [H]` + `@plan(...)`) або видаліть.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Коли:** артефакт навмисно відкликано — спростовано, оголошено
застарілим або вилучено з області застосування. Запис зберігається як
*негативний приклад* у хроніці аудиту.

Цитування `[✗]` кога з будь-якого невідкликаного життєвого циклу
спричиняє
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
на рівні серйозності `Error` незалежно від рангу кога, що цитує.
(Цитування одним `[✗]` когом іншого `[✗]` кога дозволене для зв'язності
хроніки.)

**Приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Примітка: `parse_lifecycle` наразі захоплює перший рядковий аргумент
як `reason` і встановлює `replacement` у `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(успадкований, legacy)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Коли:** оголошено застарілим і заплановано до вилучення. Менш
суворий, ніж `[✗]` `Retracted`: артефакт усе ще працює, поки викликачі
мігрують, а його цитування не спричиняє `AP-033` (хоча коги вищого
рангу, які цитують `Obsolete`-ког рангу 0, усе одно спричиняють
`AP-009 LifecycleRegression`).

**Рекомендації щодо заміни.** Новий код має надавати перевагу
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` для явних
відкликань і `Lifecycle.Definition` для `[D]` модулів меж.

## 5. Зведення перевірок часу компіляції {#5-compile-time-checks-summary}

Архітектурний перевіряльник типів забезпечує такі пов'язані з
`Lifecycle` перевірки у `verum_kernel::arch_anti_pattern` та
`verum_kernel::arch_parse`:

| Перевірка | Код / Помилка | Коли спрацьовує |
|-----------|---------------|-----------------|
| Ког, що цитує, має строго вищий ранг, ніж цитований ког | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | пряме цитування |
| Транзитивний ланцюг (`depth ≥ 2`) досягає кога нижчого рангу | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | транзитивний обхід сусідів |
| `Lifecycle.Theorem(...)` без повного CVE-замикання (або `strict: true` з пропущеними осями CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | оголошення / arch-check |
| Активний ког цитує `[✗]` `Retracted`-ког | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | пряме цитування |
| `[H]` `Hypothesis` без `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | місце оголошення (`@plan` не підключено, тож наразі спрацьовує на всіх когах `Hypothesis`) |
| `[I]` `Interpretation` у `strict: true` (або ядровому `in_mature_corpus`) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | місце оголошення (`strict: true` у компіляторі/CLI) |
| Суворий `[T]` `Theorem` без `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | місце оголошення |
| `[T]` `Theorem` під не-CHL фундаментом без `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | місце оголошення |

Усі ці перевірки виконуються статично під час компіляції або аудиту з
нульовими накладними витратами часу виконання.

## 6. Перелік під час аудиту {#6-audit-time-enumeration}

Команда `verum audit --arch-corpus` обходить кожен анотований ког,
виконує всі 46 перевірок антипатернів у межах корпусу, друкує таблицю
за когами та записує `target/audit-reports/arch-corpus.json` (який
фіксує `lifecycle_tag`, `foundation`, `stratum`, `mount_count` і
`violations` кожного кога):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Передайте `--format json`, щоб вивести структурований JSON безпосередньо
в stdout для подальшого архівування або запитів розподілу життєвих
циклів.

## 7. Програмний доступ {#7-programmatic-access}

Обидві сторони надають узгоджені засоби доступу над чистими даними,
зафіксовані через [`cross-side-pin`](../cross-side-pin.md):

**На боці Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — однотокенний тег
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — канонічний гліф
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — цілочисельний ранг `0..=6`,
  що використовується в `AP-009` і `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` тоді й лише тоді, коли `Interpretation(_)`.

**На боці ядра (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — єдине джерело істини, що
  повертає `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` та
  `lifecycle.is_mature_corpus_forbidden()` — проєкції над `meta()`.

## 8. Перехресні посилання {#8-cross-references}

- [Огляд CVE](../cve/overview.md) — універсальна рамка коректності.
- [CVE — сім канонічних символів](../cve/seven-symbols.md) — довідник
  гліфів.
- [CVE — сім шарів](../cve/seven-layers.md) — місце `Lifecycle` у
  пошаровому застосуванні CVE.
- [Shape](./shape.md) — агрегований носій, одним із полів якого є
  `Lifecycle`.
- [Антипатерн AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Антипатерн AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Антипатерн AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Антипатерн AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Антипатерн AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Антипатерн AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
