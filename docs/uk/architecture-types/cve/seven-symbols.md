---
sidebar_position: 4
title: "CVE — Сім канонічних символів"
description: "Семигліфова таксономія, яка класифікує кожен артефакт Verum: [T] [D] [C] [P] [H] [I] [✗]."
slug: "/uk/docs/architecture-types/cve/seven-symbols"
locale: "uk"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — Сім канонічних символів {#cve-seven-canonical-symbols}

## Самозастосування CVE документа {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Визначення (сім гліфів визначаються тут; подальші
вузли використовують ці визначення). Міжстороннє закріплення:
`pin_lifecycle_variants_aligned` у
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

Кожен артефакт Verum несе рівно один із семи канонічних статусів CVE,
що подається як компактний гліф. Гліфи використовуються в аудитних
звітах, у примітиві ATS-V [`Lifecycle`](../primitives/lifecycle.md) та
в діагностиках, які видають компілятор, лінтер і LSP.

Ці сім статусів покривають *кожну* продуктивну комірку
[таблиці істинності CVE](./seven-configurations.md). Конфігурації, не
показані в таблиці, не опущено — вони є перехідними або недосяжними на
практиці («верифіковне, але не конструктивне» твердження не є стійким).

## 1. Таксономія одним поглядом {#1-the-taxonomy-at-a-glance}

| Гліф | Назва варіанта | C | V | E | Короткий опис |
|---|---|---|---|---|---|
| `[T]` | Theorem (Теорема) | присутня | присутня | присутня | Повне замикання — доведене, виконуване, найсильніше твердження. |
| `[D]` | Definition (Визначення) | присутня | тривіальна | присутня | Межа, встановлена директивно; нічого доводити. |
| `[C]` | Conditional (Умовне) | умовн. | умовн. | умовн. | Доведене за перелічених гіпотез. |
| `[P]` | Postulate (Постулат) | присутня | зовнішня | присутня | Прийняте через зовнішнє цитування. |
| `[H]` | Hypothesis (Гіпотеза) | часткова | відсутня | відсутня | Спекулятивне, із планом дозрівання. |
| `[I]` | Interpretation (Інтерпретація) | відсутня | відсутня | відсутня | Лише описове; перехідний статус. |
| `[✗]` | Retracted (Відкликане) | н/з | н/з | н/з | Відкликане; запис зберігається як негативний приклад. |

Окремий застарілий статус — `Obsolete` (відображається як `"O"`
функцією `lifecycle_cve_glyph`) — збережено для позначення «визнано
застарілим, заплановано до видалення». Він *менш* суворий, ніж `[✗]`
Відкликане: артефакт усе ще працює, але очікується його заміна. Новий
код має віддавати перевагу `[✗]` для свідомих відкликань.

### 1.1. Три сенси E (виконуваності) {#three-senses-of-e}

Вісь CVE-E розрізняє три операційно відмінні сенси слова «виконуване» —
канонічне усунення неоднозначності див. у
[трьох осях §3.0](./three-axes.md#three-senses):

| Сенс | Значення | Канонічний для E? |
|---|---|---|
| **Структурна готовність** | Артефакт допускає робоче подання, придатне до розгортання у відповідному середовищі | Так — ЦЕ І Є вісь E |
| **Поточне виконання** | Артефакт зараз виконується в продакшені | Сильніше — характеризує зрілість L0, А НЕ вісь E |
| **Постфактум-хроніка** | Накопичена історія минулого виконання | Матеріал для хроніки антикрихкості §15, А НЕ вісь E |

Перелік `ExecutabilitySense` на боці Verum
(`core.architecture.types.ExecutabilitySense`) відкриває всі три
варіанти; закріплення коректності `executability_sense_canonical_unique`
(`core/architecture/types.vr`) примусово забезпечує, що рівно один із
них (`StructuralReadiness`) якорить CVE-E. Змішування сенсів є
колізією реєстрів і породжує тихі дефекти хроніки аудиту (аудит читає
«виконуване», але артефакт не готовий до розгортання, або навпаки).

Таксономія семи символів трактує E у **сенсі структурної готовності**:
`[T]` Теорема вимагає, щоб артефакт був придатним до розгортання, а не
просто «працював сьогодні» чи «працював учора».

## 2. Частково впорядкована множина Lifecycle {#2-the-lifecycle-poset}

Сім символів (плюс застарілі `Plan` і `Obsolete`) утворюють частковий
порядок за `rank`. Антипатерн
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
використовує цей порядок, щоб відхиляти посилання від артефакта
високого рангу до цитованого артефакта строго нижчого рангу.

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ a high-rank artefact MAY cite a high-rank artefact ───┘
   ↓ a high-rank artefact MUST NOT cite a low-rank artefact
```

Ця частково впорядкована множина не є лінійним порядком — `[D]` і `[C]`
рівні за рангом (ранг 5), так само `[✗]` і `[O]` рівні за рангом
(ранг 0). Частковий порядок зберігається крізь імпорти, `mount` та
ребра `composes_with`. Ког `[T]`, який цитує ког `[H]`, породжує
діагностику часу компіляції `LifecycleRegression` з іменем кога, що
цитує, іменем цитованого кога та різницею рангів.

## 3. Специфікація за гліфами {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Теорема — повне замикання CVE {#3-1-t-theorem-full-cve-closure}

**Варіант:** `Lifecycle.Theorem(since)`

**CVE:** C ∧ V ∧ E — усі три осі позитивні.

**Конструктор:** явний, обчислюваний, першокласний.
**Перевірка:** алгоритмічна, обмежена, придатна до перевірки ядром.
**Виконуваність:** екстрагується у виконуваний код без відкоту до
перевірки під час виконання.

**Коли використовувати:** артефакт повністю доведено, доведення повторно
перевірено довіреним ядром, а поведінка під час виконання відповідає
специфікації. Найсильніше твердження, яке може зробити Verum. Ког
`Theorem` *може* цитуватися з будь-якого іншого життєвого циклу, може
екстрагуватися для будь-якої цілі та є єдиним життєвим циклом,
придатним для маркування «критичний до безпеки» («safety-critical»).

**Розібраний приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

Декорація `@verify(certified)` розряджає післяумову за допомогою
перехресно валідованих рушіїв верифікації, експортує сертифікат
доведення й повторно перевіряє його через ядро. Анотація
`Lifecycle.Theorem("v1.0")` (разом із її обов'язковими полями
CVE-замикання згідно з AT-2 / `AP-010`) фіксує цей факт на
архітектурному шарі.

### 3.2 `[D]` Визначення — межа директивно {#3-2-d-definition-boundary-by-fiat}

**Варіант:** `Lifecycle.Definition`

**CVE:** C ∧ trivial ∧ E — конструктор наявний, перевірка тривіальна
(визначення не мають змісту, який треба верифікувати), виконуваність у
тривіальному сенсі (визначення редукуються до самих себе).

**Коли використовувати:** артефакт встановлює *межу* — оголошення типу,
запис онтології повноважень, фундаментальну константу. Немає теореми,
яку потрібно доводити; саме визначення *і є* змістом.

**Розібраний приклад:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` визначає, що означає бути URL бази даних у цій кодовій
базі. Про саме визначення немає жодної теореми, яку треба доводити;
подальший код, що створює `DatabaseUrl`, мусить задовольняти тип-уточнення,
але статус CVE самого визначення — `[D]`.

### 3.3 `[C]` Умовне — доведене за гіпотез {#3-3-c-conditional-proven-under-hypotheses}

**Варіант:** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE:** C ∧ V ∧ E — *відносно перелічених умов*. Поза цими умовами
артефакт не визначений; усередині він читається як `[T]` Теорема.

**Коли використовувати:** доведення спирається на припущення, які
сам артефакт не розряджає — зазвичай обмеження повноважень, інваріанти
середовища або зовнішні твердження про коректність. Умови
перелічуються дослівно, щоб подальші аудитори могли перевірити їх у
місці виклику.

**Розібраний приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

Коректність функції є умовною відносно того, що `fs.realpath` повертає
канонічний шлях — властивості, яку програмі заборгувала навколишня ОС.
Аудитори перевіряють ці умови ззовні; сам артефакт має статус `[C]`.

### 3.4 `[P]` Постулат — прийняте через цитування {#3-4-p-postulate-accepted-via-citation}

**Варіант:** `Lifecycle.Postulate(citation: Text)`

**CVE:** C ∧ external ∧ E — конструктор наявний, перевірку делеговано
зовнішній довіреній базі, виконуване.

**Коли використовувати:** артефакт приймається *без* внутрішнього
доведення на підставі зовнішнього цитування: рецензованої статті,
опублікованого корпусу доведень, аксіоми розряджання ядра. Цитування
є обов'язковим і машиночитаним.

**Розібраний приклад:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

Ког оголошує, що його зміст спирається на правило ядра
`K-Universe-Ascent`, яке саме приймається довіреною базою. Зверніть
увагу, що `@framework(...)` прикріплюється до оголошень `axiom` /
`theorem` / `lemma` / `corollary` усередині модуля (а не до самого
заголовка `module`), тож `verum audit --framework-axioms` перелічує
кожен процитований елемент.

### 3.5 `[H]` Гіпотеза — спекулятивне із планом {#3-5-h-hypothesis-speculative-with-a-plan}

**Варіант:** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE:** C-часткова ∧ V-відсутня ∧ E-відсутня — формулювання може бути
наявним, але немає перевірки й немає виконуваної форми.

**Коли використовувати:** артефакт є *ставкою*, яку робить команда —
сформульований, оцінений за впевненістю (`Low` / `Medium` / `High`),
але ще ані доведений, ані реалізований. Артефакт `[H]` супроводжується
планом дозрівання; у каталозі ядра гіпотеза без плану спричиняє
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(У поточному проході парсера/компілятора `@plan(...)` ще не підключено до
`DiagnosticContext.has_plan_attribute`, тому `AP-034` наразі спрацьовує на
кожному когу з `Lifecycle.Hypothesis`; `parse_lifecycle` також нормалізує
`Hypothesis(...)` до `ConfidenceLevel.Medium`, `Conditional(...)` до
порожнього списку умов, а `Retracted(...)` до `replacement: Maybe.None`.)

**Розібраний приклад:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Ког перебуває на етапі активного проєктування. Продакшен-код НЕ
ПОВИНЕН цитувати його: цитування `[H]` (ранг 2) із `[T]` Теореми
(ранг 6) або будь-якого кога вищого рангу спричиняє
`AP-009 LifecycleRegression` (а багатокрокові ланцюжки спричиняють
`AP-024 TransitiveLifecycleRegression`).

### 3.6 `[I]` Інтерпретація — лише описове {#3-6-i-interpretation-descriptive-only}

**Варіант:** `Lifecycle.Interpretation(reason: Text)`

**CVE:** C-відсутня ∧ V-відсутня ∧ E-відсутня — жодна з трьох осей не
присутня. Артефакт існує *лише* як описова проза.

**Коли використовувати:** *перехідний* статус — артефакт записано,
але ще не переартикульовано в жодному з вищих статусів. Зрілі корпуси
ПОВИННІ містити нуль записів `[I]`.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
позначає будь-яку анотацію `[I]` на когу, оголошеному в режимі
`strict: true` або всередині зрілого корпусу; ця діагностика змушує
автора або підвищити статус (`[H]` із планом, `[C]` з умовами чи
вище), або видалити анотацію.

**Навіщо він узагалі існує:** під час раннього архітектурного
дослідження деякі артефакти записуються раніше, ніж реалізується
будь-який механізм C/V/E. Називання статусу `[I]`, а не «todo»,
примушує команду або явно довести його до зрілості, або явно
відкликати — тихого шляху від `[I]` до «в продакшені» не існує.

### 3.7 `[✗]` Відкликане — вилучене з обігу {#37-retracted--withdrawn}

**Варіант:** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE:** не застосовно — артефакт було відкликано.

**Коли використовувати:** раніше оголошений артефакт було спростовано,
оголошено застарілим або замінено. Запис зберігається як *негативний
приклад* у хроніці аудиту, але жоден активний ког не може цитувати
`[✗]`.

Анотація `[✗]` ПОВИННА нести:

1. `reason` — чому її було відкликано? (спростовано, замінено, вилучено
   з області дії тощо)
2. Необов'язкове `replacement` — канонічне ім'я артефакта, який
   приходить йому на заміну, якщо такий є.

Цитування кога `[✗]` з активного життєвого циклу спричиняє помилку часу
компіляції
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Застарілі варіанти `Plan` та `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Для зворотної сумісності існують ще два варіанти `Lifecycle`:

- **`Plan(target_completion: Text)`** — застарілий варіант ATS-V для
  «взято в роботу, але ще не реалізовано». Відмінний від `[P]`
  Постулата; `lifecycle_cve_glyph` повертає літерал `"Plan"` (поза
  семисимвольним алфавітом). Новий код МАЄ віддавати перевагу `[H]`
  Гіпотезі (у супроводі плану дозрівання; зауважте, що `@plan(...)` ще
  не підключено до `has_plan_attribute`) або `[D]` Визначенню з
  реалізаціями-заглушками.
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — застарілий
  варіант для «визнано застарілим, заплановано до видалення»
  (відображається як `"O"` функцією `lifecycle_cve_glyph`; поле в ядрі
  — `deprecation_reason`). Відмінний від `[✗]` Відкликаного: артефакт
  усе ще працює, але очікується його заміна. Історичні артефакти
  зберігають цей варіант; для нових визнань застарілості слід
  віддавати перевагу `[✗]`.

Сім канонічних гліфів є *основною* таксономією; застарілі варіанти
існують для міграції.

## 5. Відображення гліфів на різних поверхнях {#5-glyph-rendering-across-surfaces}

| Поверхня | Відображення `[T]` Теорема |
|---|---|
| Вихідний код (Verum) | `Lifecycle.Theorem("v1.0")` |
| Діагностичне повідомлення | `[T]` |
| `verum_kernel::arch::Lifecycle::meta()` у ядрі | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| JSON аудиту корпусу (`--arch-corpus`) | `"lifecycle_tag": "theorem"` |
| Підказка при наведенні в LSP (`verum_lsp/src/hover.rs`) | Ще не відображається (підказка при наведенні в LSP наразі показує типи/документацію елементів, а не гліфи `@arch_module` / `Lifecycle`) |

`verum export` підтримує лише `typed-ir` і `owl2-fs` та відхиляє експорт
теорем зовнішніх асистентів доведення (`coq`, `lean`, `agda`, `dedukti`,
`metamath`) за принципом відмови при помилці (fail-closed) із кодом виходу
`106` (лише абстрактний каталог схем правил ядра виводиться окремо командою
`verum audit --kernel-soundness`).

Відображення є стабільними між версіями. Канонічні токени гліфів — це
`"T"`, `"D"`, `"C"`, `"P"`, `"H"`, `"I"`, `"✗"` (символ Unicode
ballot X, U+2717), а також `"O"` для застарілого `Obsolete` та
`"Plan"` для застарілого `Plan`.

## 6. Програмний доступ до гліфа CVE кога {#6-programmatic-access-to-a-cog-s-cve-glyph}

На **боці ядра Rust** тип `verum_kernel::arch::Lifecycle` надає методи
`.cve_glyph() -> &'static str`, `.tag() -> &'static str` та
`.rank() -> u8` (усі вони є тонкими проєкціями поверх
`verum_kernel::arch::Lifecycle::meta()`).

На **боці стандартної бібліотеки Verum** модуль
`core.architecture.types` надає відповідні функції над чистими даними
`lifecycle_cve_glyph`, `lifecycle_tag` та `lifecycle_rank` для
`ModuleShape.lifecycle`:

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

Інструментарій та споживачі на боці Verum повинні викликати ці
канонічні аксесори, а не виводити гліфи повторно з імен варіантів.
Повне оголошення типу `Lifecycle` та реєстр допоміжних функцій див. у
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md).

## 7. Перехресні посилання {#7-cross-references}

Маркери відношень за домовленістю, запровадженою в
[трьох осях §5](./three-axes.md#5-cross-references):

- *фрейм:* [Три осі](./three-axes.md) — ортогональні осі C/V/E, чиї
  конфігурації породжують ці сім гліфів.
- *фрейм:* [Сім конфігурацій](./seven-configurations.md) — семантика
  таблиці істинності, що лежить в основі кожного гліфа.
- *уточнення:* [Сім шарів](./seven-layers.md) — пошарове застосування
  фрейму CVE крізь об'єкт / доведення / метод / фундамент / форму /
  комунікацію / фрейм.
- *уточнення:* [Гігієна артикуляції](./articulation-hygiene.md) —
  реєстрові заборони CVE-L6 щодо самозастосування.
- *операціоналізація:* [primitives/lifecycle](../primitives/lifecycle.md)
  — примітив ATS-V `Lifecycle`, який несе ці гліфи.
- *операціоналізація:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  та [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — антипатерни, що використовують упорядкування життєвого циклу.
