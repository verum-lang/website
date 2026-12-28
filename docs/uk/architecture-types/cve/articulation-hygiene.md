---
sidebar_position: 6
title: "CVE — гігієна артикуляції (L6)"
description: "Дисципліна, яка захищає фреймворк CVE від антифілософських пасток: реєстрові заборони, аудит самозастосування та шар L6, де фреймворк перевіряється сам на собі."
slug: "/uk/docs/architecture-types/cve/articulation-hygiene"
locale: "uk"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — гігієна артикуляції (L6) {#cve-articulation-hygiene-l6}

## Самозастосування CVE документа {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Теорема самозбереження L6 (застосований сам до себе
фреймворк задовольняє три реєстрові заборони — див. §4 нижче). Поле
`self_reference` не дорівнює `None`, оскільки ця сторінка документує
саму перевірку, яка її аудитує.

Фреймворк CVE є рекурсивно самозастосовним: він ставить *собі самому*
ті самі три питання, що й будь-якому іншому артефактові. Саме рекурсивне
застосування надає фреймворку його опорного статусу — фрейм, який не може
артикулювати сам себе у власному словнику, за побудовою слабший за
артефакти, які він претендує класифікувати.

**Гігієна артикуляції** — це дисципліна, яка захищає самозастосування
від невеликого, але добре відомого класу філософських пасток. Гігієна
діє на шарі CVE **L6** — шарі, на якому фреймворк перевіряється
сам на собі.

На цій сторінці задокументовано реєстрові заборони, аудит самозастосування
та те, як Verum виявляє порушення.

## 1. Навіщо потрібна дисципліна артикуляції? {#1-why-an-articulation-discipline}

Фрейм CVE — це метадисципліна. Він застосовується до:

- звичайного коду (L0),
- термів доведень (L1),
- методів доведень (L2),
- метатеорій (L3),
- архітектурних форм (L4),
- звітів аудиту (L5),
- самого фрейму (L6).

На шарі L6 фрейм застосовується *до* самого фрейму. Така рекурсія
відкриває шлях відомим антипатернам, запозиченим із філософії мови:

- **Самопосилання без оператора.** Ствердження «це речення є
  конструктивним» без зазначення, *в якому реєстрі* існує це твердження.
- **Колізія реєстрів.** Змішування лексики об'єктного рівня та
  метарівня в межах одного твердження.
- **Необґрунтована універсальність.** Ствердження «кожне твердження має
  C-тип» без зазначення шару, до якого застосовується універсальність.

Ці пастки є тонкими. Вони не проявляються як очевидні помилки під час
розроблення; вони виринають як *логічна суперечність у хроніці аудиту*.
Гігієна артикуляції перехоплює їх до того, як це станеться.

## 2. Дисципліна реєстрових заборон {#2-the-register-prohibition-discipline}

Гігієна артикуляції Verum на шарі L6 примусово застосовує три
реєстрові заборони:

### 2.1 Заборона 1 — жодного самопосилання без оператора {#2-1-prohibition-1-no-self-reference-without-operator}

Кожне CVE-твердження в хроніці аудиту ПОВИННЕ зазначати шар, до якого
воно застосовується. Твердження виду «цей артефакт є C-V-E» є допустимим
лише тоді, коли шар вказано явно:

- Допустимо: «На CVE-L0 `add(2, 3) = 5` є C-V-E.»
- Допустимо: «На CVE-L4 `Shape` кога `payment.checkout` є C-V-E.»
- Недопустимо: «X є C-V-E.» (який шар? об'єкт? доведення? фрейм?)

Змішування реєстрів і невідповідність між спостерігачем та реєстром
перехоплюються на рівні системи типів антипатернами
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
та
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
тоді як самореферентні форми без явного свідка оператора спричиняють
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Заборона 2 — не змішувати об'єктний рівень і метарівень {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

У межах одного твердження всі терми повинні належати до одного й того
самого шару. Речення, яке поєднує словник L0 зі словником L4, є колізією
реєстрів:

- Допустимо: «Функція `f` (L0) має тип-уточнення `Int { self > 0 }`.»
- Допустимо: «Ког `payment.checkout` (L4) має `Lifecycle` `Theorem`.»
- Недопустимо: «Функція `f` має `Lifecycle` `Theorem`.» — `f` належить
  до L0; `Lifecycle` належить до L4. Це твердження є колізією реєстрів.

### 2.3 Заборона 3 — жодної необґрунтованої універсальності {#2-3-prohibition-3-no-ungrounded-universality}

Квантори загальності (∀, «кожен», «завжди») повинні вказувати шар, над
яким вони квантифікуються:

- Допустимо: «Кожен анотований ког (L4) несе `Lifecycle`.»
- Допустимо: «Кожне правило ядра (L1/L2) є допустимим на ступені
  `BoundedByOneInaccessible` вежі рефлексії MSFS (L3).»
- Недопустимо: «Кожне твердження має C-тип.» (на якому шарі? лише на L0?
  на всіх шарах?)

Необґрунтована універсальність — найтонша з усіх трьох заборон:
необґрунтоване твердження *може* бути істинним на кожному шарі, але аудит
не може механічно його перевірити, оскільки область квантифікації не
визначена.

## 3. Аудитний бар'єр L6 {#3-the-l6-audit-gate}

Це критерії перегляду для аудитних тверджень. Поточна команда
`verum audit --bundle` не реалізує універсальної перевірки
самозастосування L6 для всіх діагностик, посилань і полів звіту. Вона
видає діагностики виконання з `l4_load_bearing: false`; це не можна
подавати як доведення того, що кожне правило артикуляції було перевірено.
Див. [протокол аудиту](../audit-protocol.md).

Структуровані предикати рівня типів у смузі гігієни артикуляції CVE
(`AP-033`..`AP-040`) реалізовані в
`crates/verum_kernel/src/arch_anti_pattern.rs`. Під час фази ATS-V
компілятора (`phase_ats_v`) правила `AP-033`, `AP-035` (через
`strict: true`), `AP-037` та `AP-038` підключені безпосередньо до
розібраних форм `@arch_module`; поля `has_plan_attribute` (`AP-034`),
`in_mature_corpus` (прапорець корпусу для `AP-035`),
`observer_role_register_mismatches` (`AP-036`) та `self_module_path`
(`AP-040`) ще не заповнюються у `phase_ats_v` (а `parse_foundation`
приймає лише шість фундаментів CHL, тому `AP-039` наразі
перевіряється через програмні контексти ядра та модульні/probe-тести).

## 4. Самозастосування — чи витримує фреймворк? {#4-self-application-does-the-frame-survive}

Вирішальна перевірка гігієни артикуляції полягає в тому, чи *задовольняє*
фреймворк CVE, застосований сам до себе, три реєстрові заборони. Відповідь —
**так** — за задумом.

Самозастосування фреймворку:

- *«Чи є фреймворк CVE конструктивним?»* — Так, на CVE-L6. Фреймворк
  реалізовано як типи Verum та диспетчери аудиту.
- *«Чи є фреймворк CVE верифіковним?»* — Так, на CVE-L6. Маніфест
  відповідності «CVE-гліф → правило» є перелічуваним і аудитованим.
- *«Чи є фреймворк CVE виконуваним?»* — Так, на CVE-L6. Кожен аудитний
  бар'єр є виконуваною підкомандою.

Кожна відповідь зазначає свій шар (CVE-L6). Лексика кожної відповіді
залишається в межах L6. Універсальність обґрунтована в конкретному шарі.

Отже, фреймворк *витримує* власну гігієну артикуляції. Саме ця
властивість робить CVE придатним як фундамент, а не просто домовленість.

## 5. Чому заборони необхідні {#5-why-the-prohibitions-are-necessary}

Природний скепсис: *«якщо фреймворк витримує перевірку за умови обережного
застосування, навіщо явно виводити ці заборони на поверхню?»*

Відповідь: заборони захищають не *спроєктований* сценарій використання
фреймворку; вони захищають *ненавмисне* його використання. Кодова база,
що впроваджує CVE, може породжувати аудитні звіти, проза яких порушує
дисципліну гігієни. Без критеріїв перегляду L6 порушення реєстрів тихо
поширюються в хроніку аудиту.

Таким чином, заборони є *критеріями якості для хроніки аудиту* — аналогічно
до того, як перевірювач типів є бар'єром якості для вихідного коду. Обидва
запобігають потраплянню тихо-помилкових артефактів у продакшен.

## 6. Типові тригери реєстрових заборон L6 {#6-common-l6-register-prohibition-triggers}

Критерії перегляду L6 найчастіше порушують три патерни:

**Тригер 1.** Діагностичне повідомлення, яке використовує словник
об'єктного рівня для опису архітектурного поняття:

- Недопустимо: «Ця *функція* має `Lifecycle` `Theorem`.»
- Допустимо: «Цей *ког* має `Lifecycle` `Theorem`.»

**Тригер 2.** Підсумок аудиту, що агрегує дані між шарами без зазначення
шару:

- Недопустимо: «Усього конструктивних артефактів: 1024.»
- Допустимо: «Усього конструктивних артефактів CVE-L0: 1024.
  Усього конструктивних артефактів CVE-L4: 64.»

**Тригер 3.** Посилання на фреймворк, яке підіймає результат без
документування переходу між шарами:

- Недопустимо: «Цитовано за `@framework(joux_2009, "Theorem 4.2")`.»
- Допустимо: «Цитовано за `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`.»
  (посилання уточнює, *який саме* тип теореми й на *якому шарі*)

Виправлення для кожного тригера є механічними під час перегляду хроніки
та написання діагностик.

## 7. Зв'язок L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

Гігієна артикуляції на шарі L6 з'єднується зі смугою гігієни артикуляції
CVE через чотири опорні антипатерни:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — роль спостерігача не збігається з реєстром змісту твердження.
  Відрізняється від [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)
  зі смуги MTAC: `AP-029` спрацьовує на архітектурних рішеннях
  (рефакторинг, заявлений без його оберненого спряженого); `AP-036`
  спрацьовує на прозі хроніки аудиту, де реєстр спостерігача й зміст
  твердження розходяться.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — ког `[T]` у строгому режимі без оголошеного `CognitiveSubstrate`.
  Саморозкриття субстрату є частиною гігієни L6; див.
  [огляд §4.1 розкриття субстрату](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — ког `[T]` під не-CHL-фундаментом (`CustomFoundation`) без оголошеного
  `FormalAnchoring`. Архітектурний закон поширюється між доменами лише
  тоді, коли паралельне заякорення названо явно; див.
  [огляд §4.2 межа формального заякорення](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — самореферентний патерн `Shape` без оголошеного `SelfReferenceWitness`.
  Операціоналізує
  [дисципліну самопосилання](#self-reference-spec) нижче («ніколи само-X,
  завжди оператор + нерухома точка»). Закриває відкритий інваріант
  архітектурного перегляду **R4**.

Разом правила перегляду хроніки L6 охоплюють колізії реєстрів на рівні
прози, тоді як `AP-036`, `AP-038`, `AP-039` і `AP-040` перехоплюють
колізії реєстрів і незасвідчені самореферентні конструкції на рівні
системи типів.

## 8. Самопосилання: оператор + нерухома точка як дисципліна рівня типів {#self-reference-spec}

> **Декларації розділу.**
> `FormalAnchoring`: `CurryHowardLawvere` — теореми Банаха / Тарського /
> Адамека належать до заякорення CHL (категорні теореми про нерухому
> точку). `Substrate`: `AnalyticDecompositional`. `Lifecycle`: `[T]` Теорема
> архітектурного закону (операціоналізована через
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

Принцип гігієни артикуляції є спеціалізацією замкнутості CVE для
**самореферентних конструкцій**, сформульованою на CVE-L4 (архітектурний
закон) та операціоналізованою на CVE-L0 через
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Принцип (CVE-L4).** Для кожної самореферентної конструкції $X$,
> допущеної на CVE-L0, тотожністю цієї конструкції є не голе твердження
> «$X$ є $X$», а нерухома точка $\mathrm{Fix}(\mathcal{T}_X)$ явно названого
> оператора $\mathcal{T}_X$ за цитованою на CVE-L4 теоремою про нерухому
> точку.

Розклад за CVE:

| Вісь | Реалізація |
|---|---|
| **C** | оператор $\mathcal{T}_X$ задається **конструктивно** — як явне правило перетворення аргументу |
| **V** | існування нерухомої точки **доводиться** за теоремою про нерухому точку: Банаха для стискних операторів, Тарського–Кнастера для монотонних, Адамека для неперервних функторів на коповних категоріях |
| **E** | нерухома точка **обчислюється** — ітерації $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ утворюють програму |

Принцип діє в кожному домені, де виникає самопосилання:

| Домен | Форма «само-X» | Гігієна артикуляції |
|---|---|---|
| Математика | «множина всіх множин, що не містять самі себе» | оператор + нерухома точка в категорії, де така точка існує і єдина |
| Програмна інженерія | самомодифікувальний код | типобезпечне середовище метапрограмування; спершу побудувати оператор перетворення, потім знайти стійку точку |
| Правова система | конституція, що регулює власне внесення поправок | формальна процедура внесення поправок (оператор) + нерухома точка як стабільна конституція, що витримує ітерації поправок |
| Архітектура ШІ | самомодифікувальний процес навчання | оператор метанавчання + нерухома точка як стабільна архітектура, що витримує метанавчання |
| Організаційна структура | організація, що реструктуризує сама себе | формальна процедура реструктуризації (оператор) + нерухома точка як стабільна структура |

Техніка гігієни артикуляції є **конструктивним обходом** сімейства
no-go-теорем (Рассела, Геделя, Тарського, Ловера та їхніх узагальнень).
Ці теореми доводять: у повній системі будь-яке формулювання «само-X»
призводить до парадоксу. Гігієна надає операційний спосіб працювати із
самореферентними конструкціями, **не** потрапляючи в парадокс: замість
«само-X» — оператор і його нерухома точка у відповідній категорії. Це
застосовно не лише в математиці, а й у будь-якому домені, де діють
аналоги цих no-go-теорем (програмні системи через теорію обчислюваності,
правові системи через no-go-теореми про повну самовалідацію тощо).

Операційне прочитання: **на CVE-L0 (об'єктний рівень) самореферентне
твердження допустиме лише тоді, коли воно переартикульоване як нерухома
точка явно названого оператора за теоремою класу нерухомої точки CVE-L4.**
Кожне оголошення `Shape` на CVE-L0 із самопосиланням без явного
`SelfReferenceWitness` операційно невідрізненне від конструкції
парадоксу Рассела; голе твердження «X є X» (або його аналоги на CVE-L0 —
ког, що цитує сам себе в `composes_with`, повноваження, спрямоване на
власний холон кога, конституція, що ратифікує власний процес внесення
поправок) спричиняє
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` у строгому режимі, інакше `Warning`).

Verum операціоналізує цю дисципліну за допомогою двох типів першого
класу та одного виділеного антипатерну.

### 8.1 Два типи першого класу {#8-1-the-two-new-types}

#### Класифікатор універсальної властивості {#fixpoint-class-universal}

Категорно теорема про нерухому точку — це твердження про те, що для
обраної категорії $\mathcal{C}$ та обраного класу ендоморфізмів
$\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$ кожен
$\mathcal{T} \in \mathcal{E}$ має нерухому точку
$\mathrm{Fix}(\mathcal{T})$ — і, там де це застосовно, нерухома точка
є єдиною. Тому тип свідчень нерухомої точки індексується трійкою
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Тип `FixpointClass` на боці Verum
(`core.architecture.types.FixpointClass`, віддзеркалений у
`verum_kernel::arch::FixpointClass`) безпосередньо населяє цей
універсальний класифікатор: це тип-запис
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$,
де кожний компонент є окремим переліком:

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

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Три іменовані теореми — Банаха, Тарського–Кнастера, Адамека —
створюються **розумними конструкторами**, які фіксують канонічні трійки
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

| Розумний конструктор | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Єдиність |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | єдина |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | існування гарантоване; єдиність умовна |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | єдина з точністю до канонічного ізоморфізму (початкова алгебра) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | як процитовано |

Свідчення ергономічно конструюється викликом `fixpoint_class_banach()`
(відповідає `verum_kernel::arch::FixpointClass::banach()` на боці ядра), водночас відкриваючи
категорію та клас ендоморфізмів як першокласні поля, доступні для
запитів, а не приховуючи їх усередині плоского тега.

Ця трійка є **відкритою**: інші іменовані теореми (ґратковий варіант
Кнастера–Тарського, нерухома точка Кліні на dcpo, Брауера для неперервних
відображень компактних опуклих множин у себе, Лефшеца для
алгебро-топологічних відображень, …) допускаються через
`fixpoint_class_custom_fixpoint(citation)` із посиланням
`@framework(...)`, яке перелічується через `verum audit --framework-axioms`.
Коли до реєстру фреймворків проєкту додаються нові теореми про нерухому
точку, універсальний класифікатор розширюється без зміни жодного переліку.

Міжстороння паритетність: кожен розумний конструктор і кожен варіант
переліку-компонента закріплений тестом
`pin_fixpoint_class_four_canonical` у
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) пакує пару
«оператор + нерухома точка» разом із цитованим класом нерухомої точки:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

Свідчення міститься в `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) поруч із `purpose`,
`substrate`, `anchoring` та `e_sense`. Предикат правила `AP-040`
`check_self_reference_without_operator` у
`crates/verum_kernel/src/arch_anti_pattern.rs` гарантує, що будь-який
ког, чия `Shape` демонструє патерн «само-X», несе свідчення, відмінне
від `None`.

### 8.2 Правило виявлення (AP-040) {#8-2-the-detection-rule-ap-040}

У функції `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(перевіряється модульними тестами ядра та `arch_probe`;
`ctx.self_module_path` ще не заповнюється у `phase_ats_v` чи
`verum audit --arch-corpus`) `Shape` кога демонструє **патерн «само-X»**,
коли `self_path` непорожній і виконується принаймні одна з таких умов:

1. Власний модульний шлях кога (`self_path`) з'являється в
   `composes_with` (найпоширеніший варіант).
2. Запис `Capability.Read` або `Capability.Write` в `exposes` чи
   `requires` спрямований на ресурс, рядок тегу якого містить
   `self_path` (наприклад,
   `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   із кога `synarc.governance.constitution`).
3. `Capability.CustomCapability(tag)` в `exposes` або `requires`, тег
   якого містить `self_path` (наприклад, `synarc:holon/<self>`).

За наявності «само-X» спрацьовує `AP-040` (`Error` у строгому режимі,
інакше `Warning`), якщо тільки `Shape.declarations.self_reference` не
містить явного свідчення.

### 8.3 Розібраний приклад — ког внесення поправок до конституції {#8-3-worked-example-a-constitution-amendment-cog}

**Без свідчення (спрацьовує AP-040, коли передано `self_module_path`):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

Ког цитує сам себе в `composes_with` (форма парадоксу Рассела:
«конституція складається з конституції»). За
`check_self_reference_without_operator` строгий режим відхиляє це
оголошення на рівні серйозності `Error`.

**Зі свідченням (допущено AP-037, AP-038 та AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Свідчення переартикульовує голе «само-X» так: *конституція є єдиною
нерухомою точкою оператора внесення поправок за теоремою Банаха*.
`AP-040` допускає ког, оскільки `self_reference` наявне; будь-яка
користувацька теорема про нерухому точку, передана через
`fixpoint_class_custom_fixpoint(citation)`, поєднується з маркером
`@framework(...)`, тож `verum audit --framework-axioms` перелічує
цитовану базу.

### 8.4 Дисципліна, застосована до наявних можливостей ланцюга {#8-4-the-discipline-applied-to-existing-chain-features}

Кілька концептів рівня ланцюга, які виглядають як самопосилання,
артикульовані як «оператор + нерухома точка». Шляхи нижче називають
модулі в проєкті **chain**, а не в дереві компілятора чи стандартної
бібліотеки Verum — жоден із них не розв'язується під `core/` чи
`crates/`, і це ілюстративні зовнішні приклади:

| Концепт | Оператор | Нерухома точка | Клас |
|---|---|---|---|
| Ротація набору валідаторів (§A2.6) | `synarc.consensus.rotation_operator` | активний набір валідаторів | `fixpoint_class_tarski()` (монотонний на зваженій за стейком ґратці) |
| Коіндуктивна охоронюваність холону (§L6) | `synarc.cognition.holon_operator` | самоподібний холон на глибині N | `fixpoint_class_adamek()` (неперервний функтор на коалгебрі) |
| Канонічна артикуляція Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | єдина канонічна форма | `fixpoint_class_banach()` (стискний у метриці Буреса) |
| Самозастосування аудит-пакета (§L4) | `chain.audit.self_audit` | аудитний ког статусу `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Кожен із них є легітимним самопосиланням, оскільки ког явно оголошує
оператор і нерухому точку. `AP-040` перехоплює коги, які демонструють
самопосилання без оголошення свідчення.

## 9. Застосована дисципліна — приклад перегляду хроніки {#8-the-discipline-applied-a-real-example}

Короткий розібраний приклад перегляду L6 на прозі хроніки. Припустімо,
що запис у хроніці аудиту містить:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

Перегляд за Забороною 3 позначає *необґрунтовану універсальність* —
над якими сценаріями? Над усіма можливими сценаріями, стандартною
батареєю з п'яти записів чи користувацькими парами?

Переписано з явною областю дії:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

Твердження з обмеженою областю дії називає точний запис і варіант
вердикту, тож аудитор може безпосередньо перевірити його за файлом
`target/audit-reports/counterfactual.json`.

## 10. Перехресні посилання {#9-cross-references}

Маркери відношень за домовленістю, запровадженою в
[трьох осях §5](./three-axes.md#5-cross-references):

- *фрейм:* [Огляд CVE](./overview.md) — універсальний архітектурний
  закон CVE (ця сторінка операціоналізує L6).
- *фрейм:* [Три осі](./three-axes.md) — осі C/V/E, чиє самозастосування
  на L6 аудитує ця сторінка.
- *фрейм:* [Сім шарів](./seven-layers.md) — де саме в стратифікації
  розташований L6.
- *операціоналізація:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  та [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — відповідники на рівні системи типів для колізій реєстрів.
- *операціоналізація:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — саморозкриття субстрату (див.
  [огляд §4.1](./overview.md#substrate-disclosure)).
- *операціоналізація:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — межа формального заякорення (див.
  [огляд §4.2](./overview.md#anchoring-disclosure)).
- *операціоналізація:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — дисципліна самопосилання «оператор + нерухома точка» (див.
  [§8 вище](#self-reference-spec)).
- *операціоналізація:* [Протокол аудиту](../audit-protocol.md)
  — виконавець бар'єрів та область дії діагностик `--bundle`.
