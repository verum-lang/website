---
sidebar_position: 5
title: "Lifecycle — семисимвольна таксономія CVE"
description: "Як Verum кодує зрілість кожного архітектурного артефакту: дев'ять варіантів, відображених на сім канонічних символів CVE."
slug: "/uk/docs/architecture-types/primitives/lifecycle"
locale: "uk"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "c7cc88da55b2c27d"
---

# Lifecycle — семисимвольна таксономія CVE {#lifecycle-cve-7-symbol-taxonomy}

Кожен cog у Verum оголошує своє поле `Shape.lifecycle` — позицію
артефакту в
[семисимвольній таксономії CVE](../cve/seven-symbols.md). Це
оголошення зчитують механізм аудиту, лінтер, каталог антипатернів
компілятора та двоаудиторна поверхня, що формує подання як для
розробників, так і для аудиторів.

Ця сторінка є операційним довідником. Із концептуальною історією
семи символів ознайомтеся в розділі
[CVE — Constructive / Verifiable / Executable](../cve/overview.md);
канонічну таблицю символів наведено в розділі
[CVE — сім канонічних символів](../cve/seven-symbols.md). Ця
сторінка спирається на обидва документи.

## 1. Варіант Lifecycle {#1-the-lifecycle-variant}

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

Дев'ять варіантів — сім із них є канонічними символами CVE; два
(`Plan` та `Obsolete`) є успадкованими (legacy) варіантами ATS-V,
збереженими для зворотної сумісності.

| Варіант | Символ CVE | Ранг | Допустимий у зрілому корпусі? |
|---------|------------|------|-------------------------------|
| `Theorem(since)` | `[T]` | 6 | так |
| `Definition` | `[D]` | 5 | так |
| `Conditional(conditions)` | `[C]` | 5 | так |
| `Postulate(citation)` | `[P]` | 4 | так |
| `Plan(target_completion)` | (legacy) | 3 | небажано |
| `Hypothesis(confidence)` | `[H]` | 2 | лише з `@plan(...)` |
| `Interpretation(reason)` | `[I]` | 1 | ні — позначається в `strict` |
| `Retracted(reason, repl)` | `[✗]` | 0 | ні — цитування спричиняє помилку |
| `Obsolete(reason, repl)` | (legacy) | 0 | ні — замініть перед вилученням |

## 2. Місця оголошення {#2-declaration-sites}

Cog оголошує `Lifecycle` рівно один раз — в атрибуті
`@arch_module(...)` над інструкцією `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.checkout;
```

Два наслідки:

1. **Один Lifecycle на cog.** `Lifecycle` не є атрибутом рівня
   окремої функції. Гранулярність на рівні функцій виражається через
   `@verify(strategy)` (шкала верифікації) та через макроси
   `@plan(...)` / `@retracted(...)`, які обгортають оголошення
   всередині загалом зрілого cog.
2. **Lifecycle є обов'язковим у cog зі `strict: true`.** Cog, який
   встановлює `strict: true`, *повинен* оголосити `Lifecycle`. Поведінка
   за замовчуванням (коли `strict` опущено або дорівнює `false`) трактує
   відсутній `Lifecycle` як `Lifecycle.Plan("unspecified")` — дозвільне
   значення за замовчуванням, придатне для відкритої розробки.

## 3. Впорядкування життєвого циклу та дисципліна цитування {#3-lifecycle-ordering-and-citation-discipline}

Частково впорядкована множина (poset) на `Lifecycle` є *опорною* в
системі типів. Антипатерн
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
примусово перевіряє одне правило:

> Cog із `Lifecycle` рангу R може цитувати лише cog із `Lifecycle`
> рангу ≥ R.

Іншими словами: cog `[T]` Theorem може цитувати cog `[T]`, `[D]`,
`[C]`, `[P]` — але *не* `[H]`, `[I]`, `[✗]`. Ця дисципліна гарантує,
що «зрілі артефакти залежать від зрілих артефактів»; cog `[T]`, який
цитує `[H]` Hypothesis, насправді не сильніший за `[H]`, але розробник
стверджує, що це `[T]` — перевіряльник типів відхиляє таку
неузгодженість.

Типова пастка: *транзитивна* регресія життєвого циклу. Cog `[T]`
імпортує cog `[D]` Definition, який сам імпортує cog `[H]` Hypothesis.
Пряме відношення є коректним (`[T] → [D]`, обидва мають ранг ≥ 5), але
транзитивний ланцюжок виявляє, що `[T]` зрештою спирається на `[H]`.
Антипатерн
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
обходить граф імпортів і позначає цей ланцюжок.

## 4. Поваріантний операційний посібник {#4-variant-by-variant-operational-guide}

Кожен варіант має рекомендовану дисципліну щодо того, *коли його
використовувати*, *які додаткові атрибути додавати* та *як доводити
його до зрілості*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Коли:** cog повністю доведено, кожна публічна функція має
`@verify(certified)` (або сильніше), а корпус доведень повторно
перевірено через довірене ядро.

**Супутні атрибути:** `@verify(certified)` на кожній публічній функції;
за потреби маркери `@framework(...)` для процитованих аксіом. У
**суворому режимі (`strict`)** cog ПОВИНЕН також оголосити:

- `declarations.purpose: Some(Purpose { ... })` — оголошені пороги, що
  обмежують аудит
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Some(CognitiveSubstrate.AnalyticDecompositional)` —
  розкриття когнітивного субстрату
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Some(FormalAnchoring.CurryHowardLawvere)` —
  вимагається лише тоді, коли `Foundation` лежить **поза** доменом CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Значення осі E.** `[T]` Theorem вимагає вісь E у сенсі
**`StructuralReadiness`**, згідно зі
[специфікацією cve-architecture §2.3.0](../cve/three-axes.md#three-senses).
«Наразі працює в продакшені» та «працював у минулому» — це суміжні,
але різні поняття; їх змішування є колізією регістрів.

**Примусова перевірка.** Оголошення `Theorem(…)` без повністю
замкнутої трійки CVE є **помилкою компіляції незалежно від прапорця
`strict`** — [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)
спрацьовує на рівні `Error`, оскільки `[T]` є безумовним зобов'язанням
CVE⁺. Саме тому власні заголовки стандартної бібліотеки за
замовчуванням мають `Definition`: модуль, що визначає свою поверхню й
не претендує на доведення, прямо це вказує, і підвищується до
`Postulate` / `Conditional` / `Theorem` лише разом із доказами, на які
вказує статус.

**Шлях дозрівання:** відсутній — `[T]` є термінальним статусом. Щоб
*відкликати* `[T]`, перейдіть до `Retracted("reason", Some(replacement))`.

**Приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    strict: true,
    declarations: ShapeDeclarations {
        purpose: Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true)
{ … }
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Коли:** cog встановлює *межу* — типи, записи онтології повноважень,
константи конфігурації. Немає теореми для доведення; самі визначення
І Є змістом.

**Супутні атрибути:** `@derive(...)` для автоматичного виведення
протоколів, `@repr(C)` для записів, важливих для FFI.

**Шлях дозрівання:** відсутній — `Definition` є термінальним. Якщо межа
потребує доведення (наприклад, задовільності типів-уточнень), cog
переходить у `Theorem`, щойно додаються доведення.

**Приклад:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Коли:** cog повністю доведено *за перелічених припущень*. Поза цими
припущеннями cog не визначений. Корисно, коли доведення спирається на
зовнішні інваріанти (гарантії ОС, поведінку апаратного забезпечення,
криптографічні стандарти).

**Супутні атрибути:** типовим є `@verify(formal)`; маркери
`@condition(...)` можуть прив'язувати окремі умови до точок виклику.

**Шлях дозрівання:** підтвердьте (discharge) умови (перехід до `[T]`)
або понизьте до `[H]`, якщо умови неможливо задовольнити.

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

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Коли:** cog приймається *без* внутрішнього доведення, на підставі
зовнішнього цитування: рецензованої наукової статті, опублікованого
корпусу доведень або аксіоми підтвердження ядром.

**Супутні атрибути:** `@framework(name, "citation")` або
`@kernel_discharge` є обов'язковими; гейт аудиту перелічує їх.

**Шлях дозрівання:** зазвичай термінальний. Щоб «інтерналізувати»
постулат (замінити зовнішню довіру внутрішнім доведенням), перейдіть
до `[C]` або `[T]` та вилучіть цитування фреймворку.

**Приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
module my_app.crypto.security_arguments;
```

### 4.5 `Plan(target_completion: Text)` — *(застарілий, legacy)* {#4-5-plan-targetcompletion-text-legacy}

**Коли:** запланована робота, ще не реалізована. Відрізняється від `[P]`
Postulate (який спирається на цитування).

**Чому збережено.** Наявні в корпусі cog уже цитують записи
життєвого циклу `Plan(...)`; вилучення цього варіанта зламало б ці
цитування. Збережено як успадковану форму до майбутнього RFC, який
згорне `Plan` у `Hypothesis(...)` разом з атрибутом `@plan(...)`.

**Рекомендації щодо заміни.** Новий код ПОВИНЕН надавати перевагу
`Hypothesis(ConfidenceLevel.X)` плюс `@plan(target: "...",
milestones: [...])` — той самий намір («заплановано, але ще не
реалізовано»), виражений через канонічну пару дозрівання.

**Обробка в аудиті.** Попередження лінтера, не помилка. Гейт аудиту
позначає оголошення `Plan(...)` як «legacy» у виводі аудит-пакета
(`audit-bundle`), але не блокує реліз. Для cog із задокументованим
планом міграції існує виняток на рівні cog — `@suppress("legacy_lifecycle")`.

**Супутні атрибути:** `@plan(target: "...", milestones: [...])`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Коли:** припущення/гіпотеза. Cog перебуває в активному проєктуванні,
без реалізації, без доведення, без тестів. ПОВИНЕН мати план
дозрівання; гіпотеза без атрибута `@plan(...)` є антипатерном
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).

**Супутні атрибути:** `@plan(target: ..., milestones: [...])`.

**Шлях дозрівання:** у міру дозрівання cog переходить до:

- `Conditional(...)`, щойно доведення існує за певних гіпотез, або
- `Theorem(...)`, щойно доведення існує безумовно, або
- `Retracted(...)`, якщо ставка не виправдалася.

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

**Коли:** cog уже записано, але ще ані реалізовано, ані перевірено, ані
видобуто. *Лише перехідний стан*. Зрілий корпус містить нуль записів
`[I]` — кожна `Interpretation` повинна або дозріти до вищого статусу,
або бути вилучена перед випуском корпусу.

У режимі `strict: true` анотація `Interpretation` спричиняє
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Шлях дозрівання:** перейдіть на інший статус, щойно артефакт набуде
змісту C, V або E.

**Навіщо він узагалі існує:** під час дослідження деякі артефакти
записують ще до реалізації будь-якої з осей C/V/E. Явне іменування
статусу `[I]` замість «todo» чи «draft» змушує до явного переходу, а
не до тихого занепаду.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Коли:** артефакт навмисно відкликано — спростовано, оголошено
застарілим, вилучено з області застосування. Запис зберігається як
*негативний приклад* у хроніці аудиту.

Цитування cog зі статусом `[✗]` спричиняє помилку часу компіляції
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

**Супутні атрибути:** `@retracted_as_of(date: "YYYY-MM-DD")`
необов'язково фіксує дату відкликання для хронології аудиту.

**Приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Some("my_app.crypto.aes256_gcm"),
    ),
)
@retracted_as_of(date: "2024-03-15")
module my_app.crypto.des_legacy;
```

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(застарілий, legacy)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Коли:** заплановано до вилучення. *Менш* суворий, ніж `[✗]`
Retracted: артефакт усе ще працює, але очікується, що його буде
замінено.

**Чому збережено.** Етап поетапного вилучення в життєвому циклі є
справді корисним — `Retracted` означає «не цитувати», `Obsolete`
означає «ще можна викликати, але надалі цитуйте заміну». Наявні cog
використовують `Obsolete` для плавних шляхів міграції там, де зламати
всіх викликачів за один реліз було б непрактично. Збережено до
майбутнього RFC, який згорне `Obsolete` у `Retracted` з анотацією
`@migration_window(release: "...")`.

**Рекомендації щодо заміни.** Новий код ПОВИНЕН надавати перевагу
`Retracted(reason, Some(replacement))` для явних відкликань. Для
шляхів міграції, де артефакт має залишатися доступним для виклику
протягом одного чи кількох циклів релізів перед остаточним вилученням,
явно задокументуйте вікно міграції в полі `reason` і використовуйте
`Retracted(...)` із вказівником на заміну — більшість споживачів
прочитають `reason` і мігрують.

**Обробка в аудиті.** Попередження лінтера, не помилка. Cog, які
оголошують `Obsolete(...)`, перелічуються в розділі `legacy_status`
аудит-пакета (`audit-bundle`); гейт аудиту видає попередження, але не
блокує реліз. Цитування cog із `Obsolete(...)` дозволене на етапі
компіляції (на відміну від `Retracted`, яке спричиняє AP-033).

## 5. Зведення перевірок часу компіляції {#5-compile-time-checks-summary}

Компілятор Verum виконує такі перевірки, пов'язані з `Lifecycle`:

| Перевірка | Антипатерн | Коли спрацьовує |
|-----------|------------|-----------------|
| Cog, що цитує, має нижчий ранг, ніж цитований | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) | пряме цитування |
| Ланцюжок цитування виявляє ланку низького рангу | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) | транзитивний обхід |
| Цитування cog зі статусом `[✗]` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) | пряме цитування |
| `[H]` Hypothesis без `@plan` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) | місце оголошення |
| `[I]` Interpretation у режимі `strict: true` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) | місце оголошення |
| Відсутній `Lifecycle` у cog зі `strict: true` | `ATS-V-LIFECYCLE-MISSING` (помилка оголошення) | місце оголошення |
| Cog із `Lifecycle.Theorem`, тіло якого не має `@verify(...)` | `ATS-V-LIFECYCLE-UNDERSPECIFIED` | місце оголошення |

Усі ці перевірки виконуються на *етапі компіляції*. Накладних витрат
під час виконання немає.

## 6. Перелік під час аудиту {#6-audit-time-enumeration}

Команда `verum audit --arch-corpus` перелічує кожен анотований cog із
його символом CVE, рангом і графом цитувань. Вивід придатний для
архівування в хроніках аудиту:

```
$ verum audit --arch-corpus

corpus: 267 annotated cogs
  [T] Theorem        : 89   (33%)
  [D] Definition     : 121  (45%)
  [C] Conditional    : 31   (11%)
  [P] Postulate      : 17   (6%)
  Plan (legacy)      : 4    (1%)
  [H] Hypothesis     : 4    (1%)
  [I] Interpretation : 0    (0%)  ✓ mature corpus
  [✗] Retracted      : 1    (0%)
  Obsolete (legacy)  : 0    (0%)

regression edges: 0   (✓ Lifecycle poset honoured)
retracted citations: 0   (✓ no [✗] cited)

audit duration: 1.4s
```

Позначка «mature corpus» з'являється, коли кількість `[I]` дорівнює
нулю. Ненульова кількість `[I]` у режимі `strict` є помилкою збірки; у
дозвільному режимі — підказкою.

## 7. Програмний доступ {#7-programmatic-access}

Варіант `Lifecycle` надає три методи, що використовуються конвеєром
аудиту та інструментами:

- `lifecycle.tag()` — повертає стабільний однотокенний рядок
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle.cve_glyph()` — повертає канонічний символ у вигляді рядка
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle.rank()` — повертає цілочисельний ранг, що
  використовується в `LifecycleRegression`.

Інструменти, які споживають вивід аудиту, повинні надавати перевагу
цим методам доступу, а не повторно виводити значення з тегу варіанта.

## 8. Перехресні посилання {#8-cross-references}

- [Огляд CVE](../cve/overview.md) — універсальна рамка коректності.
- [CVE — сім канонічних символів](../cve/seven-symbols.md) — довідник
  символів.
- [CVE — сім шарів](../cve/seven-layers.md) — місце `Lifecycle` у
  пошаровому застосуванні CVE.
- [Shape](./shape.md) — агрегований носій, одним із полів якого є
  `Lifecycle`.
- [Антипатерн AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Антипатерн AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Антипатерн AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Антипатерн AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
- [Антипатерн AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
