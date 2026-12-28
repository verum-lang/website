---
sidebar_position: 6
title: "Фундамент (Foundation) — метатеоретичний профіль"
description: "Примітив Foundation: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff та CustomFoundation — кожен ког оголошує фундаментальний профіль, на який спирається його корпус доведень."
slug: "/uk/docs/architecture-types/primitives/foundation"
locale: "uk"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Фундамент (Foundation) — метатеоретичний профіль {#foundation-meta-theoretic-profile}

**Фундамент (foundation)** в ATS-V — це метатеоретичний профіль, на
який спирається корпус доведень кога. Механізм верифікації Verum
допускає кілька фундаментів, і не кожна пара є автоматично сумісною —
композиція двох когів, чиї фундаменти суперечать один одному, без
явного функтора-мосту спричиняє
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

Примітив Foundation відповідає на запитання *«у якому математичному
універсумі живе корпус доведень цього кога?»* Міжфундаментні цитування
та профілі фундаментів підлягають аудиту через
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` та `verum audit --arch-corpus`.

## 1. Варіант `Foundation` {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Шість канонічних профілів плюс механізм розширення для користувацького
профілю (дзеркально відтворений на боці ядра як
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`):

| Фундамент | Тег (`foundation_tag`) | Тлумачення | Типове застосування |
|-----------|------------------------|------------|---------------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Теорія множин Цермело — Френкеля + 2 сильно недосяжні кардинали | За замовчуванням. Правила ядра Verum доведено коректними за цим профілем. |
| **`Hott`** | `"hott"` | Гомотопічна теорія типів (Унівалентні основи) | Вищі індуктивні типи, еквівалентність як рівність. |
| **`Cubical`** | `"cubical"` | Кубічна теорія типів | Обчислювальна інтерпретація типів шляхів у HoTT. |
| **`Cic`** | `"cic"` | Числення індуктивних конструкцій | Залежна індуктивна теорія типів у стилі Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Теорія типів Мартіна — Льофа | Інтуїціоністське ядро залежної теорії типів. |
| **`Eff`** | `"eff"` | Ефективний топос | Топос реалізовності Хайленда (конструктивна семантика реалізовності). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Специфічний для проєкту | Визначений користувачем фундамент із цитуванням зареєстрованого корпусу фреймворку. |

## 2. Значення за замовчуванням — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Коли `@arch_module(...)` не вказує фундамент, компілятор за
замовчуванням обирає `Foundation.ZfcTwoInacc`. Це фундамент, у якому:

- Правила ядра Verum доведено коректними.
- Ієрархія універсумів довіреного базового ядра є інтерпретованою.
- Скінченні діагностики рефлексії вежі рефлексії розряджаються.

### Конвенція використання тегів {#tag-usage-convention}

Тип-варіант `Foundation` має сім конструкторів, проте `ZfcTwoInacc` є
стандартним тегом у всьому `core/` — включно з `core/math/hott.vr` та
`core/math/cubical.vr`. Ці модулі *відкривають* примітиви HoTT і
кубічної теорії типів, але їхній власний сирцевий код `.vr`
реалізовано в стандартній ZFC-метатеорії Verum.

Не-ZFC канонічні варіанти (`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
зарезервовані для когів, власна семантика `.vr` яких вимагає аксіом
цього фундаменту для коректності. У `verum_kernel::arch_anti_pattern`
заявлення фундаменту, що суперечить процитованим аксіомам, відповідає
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(наразі перевіряється в тестах і зондах ядра; `foundation_forgeries`
іще не заповнюється через `phase_ats_v` або `verum audit --arch-corpus`).

## 3. Таблиця сумісності фундаментів {#3-foundation-compatibility-table}

Функція `foundation_directly_subsumed_by(src, target)` (дзеркально
відтворює `verum_kernel::arch::Foundation::directly_subsumed_by`)
визнає без явного мосту лише тотожність і два асиметричні канонічні
включення:

| `src` | `target` | Обґрунтування |
|-------|----------|---------------|
| `F` | `F` (будь-який канонічний `F`) | Тотожність (рефлексивність) |
| `Mltt` | `Cic` | CIC поглинає теорію типів Мартіна — Льофа (MLTT + індуктивні сімейства) |
| `Hott` | `Cubical` | Кубічна теорія типів поглинає книжкову HoTT |

`foundation_directly_subsumed_by` є навмисно **асиметричною**:
`foundation_directly_subsumed_by(Cic, Mltt)` дорівнює `false`, і
`foundation_directly_subsumed_by(Cubical, Hott)` дорівнює `false`
(зафіксовано функцією `foundation_canonical_inclusions_hold()` у
`core.architecture.types`).

Під час композиції двох когів `A` і `B` перевірки
`check_foundation_drift` (`AP-005`), `compose(A, B)` і
`CorpusInvariant.FoundationConsistency` приймають пару тоді й лише
тоді, коли `A.foundation == B.foundation` або пряме поглинання
виконується в одному з напрямків (`Mltt ↔ Cic`, `Hott ↔ Cubical`). Усі
міжпарадигмальні пари — такі як `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt` або будь-яка пара за участі
`CustomFoundation` — потребують явного функтора-мосту.

## 4. Мости між фундаментами — `@framework(bridge_corpus, ...)` та `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Коли двом когам із несумісними фундаментами потрібно скомпонуватися,
ATS-V документує міжфундаментний шов через дві поверхні атрибутів:

1. **Маркер цитування на мостовій аксіомі чи теоремі** через
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Оголошення мосту на рівні корпусу** через
   `@arch_corpus(foundation_bridges: [...])` (розбирається функцією
   `verum_kernel::arch_parse::parse_arch_corpus`, яка наразі не має
   викликів у компіляторі чи CLI поза модульними тестами ядра):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Примітка щодо поточного підключення перевіряльника:

- `@framework(bridge_corpus, "...")` відображається в
  `verum audit --framework-axioms` та
  `verum audit --foundation-profiles` як частина машиночитаної
  довіреної межі проєкту, роблячи теорему інтерпретації явною для
  аудиторів.
- Ані `check_foundation_drift` (`AP-005`), ані
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  сьогодні не пригнічують несумісні пари фундаментів на основі
  `foundation_bridges` або `@framework(bridge_corpus, ...)`;
  автоматичне пригнічення з урахуванням мостів іще не підключено до
  компілятора чи CLI.

## 5. Чому фундаменти мають значення — наслідки для коректності {#5-why-foundations-matter-soundness-consequences}

Дві причини, чому ATS-V відстежує фундаменти явно замість допускати
довільну міжфундаментну композицію:

### 5.1 Різні фундаменти мають несумісні аксіоми {#5-1-different-foundations-have-incompatible-axioms}

Аксіома унівалентності Воєводського виконується в `Hott` і `Cubical`,
але несумісна з UIP (єдиністю доведень тотожності) у класичних
контекстах `MlttUip` / `Cic`. Композиція кога, залежного від
унівалентності, з когом, залежним від UIP, без ізоляції або явного
мосту виводить суперечність.

Примітив Foundation запобігає мовчазній міжпарадигмальній композиції,
виявляючи прямі ребра через
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005), а
багатоперехідні ланцюги (`depth ≥ 2`) — через
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Різні фундаменти мають різні ієрархії універсумів {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` моделює універсуми через два сильно недосяжні кардинали
(`κ₁ < κ₂`), тоді як `Cic`, `Mltt` та `Hott` несуть відмінні дисципліни
кумулятивності та поліморфізму універсумів. Змішування припущень щодо
універсумів між фундаментами без явної інтерпретації породжує некоректні
міркування на рівнях універсумів.

## 6. Аудит фундаментів і цитувань фреймворків {#6-auditing-foundations-and-framework-citations}

Чотири прапорці `verum audit` інспектують фундаментальну поверхню
проєкту:

- **`verum audit --framework-axioms`** — перелічує кожен маркер
  `@framework(name, "citation")`, прикріплений до оголошень `axiom`,
  `theorem`, `lemma` та `corollary`, згрупований за назвою фреймворку:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — класифікує кожне цитування
  `@framework(...)` у відповідний базовий логічний фундамент
  (`FoundationProfile` у `verum_kernel::foundation_profile`), виводить
  лічильники за фундаментами та нерозв'язані імена фреймворків, позначає
  несумісні пари (такі як UIP ⊥ унівалентність) і записує
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — перевіряє різні процитовані
  імена фреймворків за відомою матрицею несумісностей і завершується з
  ненульовим кодом у разі конфліктів.
- **`verum audit --arch-corpus`** — звітує про оголошений тег
  `@arch_module(foundation: ...)` кожного анотованого кога поруч із
  міжкоговими порушеннями `AP-005` / `AP-019` у файлі
  `target/audit-reports/arch-corpus.json`.

## 7. Користувацькі фундаменти {#7-custom-foundations}

Проєкти, які потребують фундаменту поза шістьма канонічними профілями,
конструюють `Foundation.CustomFoundation(name, framework_corpus)` на
боці Verum (що дзеркально відтворює
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Користувацькі фундаменти:

- Несуть як людиночитане ім'я `name`, так і цитування `framework_corpus`,
  і повертають тег `"custom"` через `foundation_tag`.
- Є **непрозорими** для `foundation_directly_subsumed_by` — кожна
  композиція з іншим фундаментом вимагає явного мосту.
- Спричиняють
  [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  у парі з `Lifecycle.Theorem(...)` без явного поля
  `declarations.anchoring` (оскільки користувацькі фундаменти лежать
  поза шістьма профілями домену CHL).

**Обмеження парсера:** `verum_kernel::arch_parse::parse_foundation`
приймає шість канонічних голих варіантів (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) у `@arch_module(foundation: ...)`.
Коги, що працюють під користувацьким фундаментом, цитують свій
зовнішній корпус через `@framework(<corpus>, "<citation>")` поруч із
програмним значенням `Foundation.CustomFoundation(...)`.

## 8. Антипатерни фундаментів {#8-foundation-anti-patterns}

Чотири антипатерни забезпечують дисципліну фундаментів у межах
оголошень, тіл і міжкогових графів:

| Антипатерн | Область дії | Тригер |
|------------|-------------|--------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Пряма композиція | Композиція двох когів, фундаменти яких не є рівними й не перебувають у прямому поглинанні (`Mltt → Cic`, `Hott → Cubical`), без мосту |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Багатоперехідна (`depth ≥ 2`) | Транзитивний ланцюг `composes_with` досягає несумісного фундаменту без мосту |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Оголошення ↔ цитування | Оголошений `Shape.foundation` суперечить процитованим аксіомам фреймворку (предикат ядра перевіряється тестами/зондами; `foundation_forgeries` іще не підключено в компіляторі/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Оголошення ↔ тіло | Тіло цитує конструкції зі стороннього фундаменту, що не поглинається прямо `Shape.foundation` |

Крім того,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
вимагає від будь-якого `[T]` `Theorem`-кога поза шістьма фундаментами
домену CHL явно оголошувати `declarations.anchoring`.

## 9. Розібраний приклад — багатофундаментний проєкт {#9-worked-example-multi-foundation-project}

Проєкт, який поєднує продакшн-ког на основі ZFC, дослідницький ког на
основі HoTT та явний міст корпусу:

```verum
// Продакшн-ког — на основі ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Дослідницький ког — на основі HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Ког-міст — явне цитування фреймворку
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` перелічує оголошений фундамент кожного кога
(позначаючи неперекриті мостом міжфундаментні суміжні коги через
`AP-005` / `AP-019`), тоді як `verum audit --framework-axioms` і
`verum audit --foundation-profiles` виводять опорне цитування
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
розбирається функцією `verum_kernel::arch_parse::parse_arch_corpus` у
тестах ядра й іще не підключений для пригнічення `AP-005` у CLI.)

## 10. Перехресні посилання {#10-cross-references}

- [Примітив Lifecycle](./lifecycle.md) — семисимвольна таксономія CVE,
  що компонується поруч із `Foundation`.
- [Примітив Stratum](./stratum.md) — страта логічної допустимості в
  парі з `Foundation`.
- [Shape](./shape.md) — агрегований носій.
- [Антипатерн AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Антипатерн AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Антипатерн AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Антипатерн AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Верифікація → аксіоми фреймворку](../../verification/framework-axioms.md)
  — механізм цитування `@framework(...)` та інвентаризації.
- [Верифікація → вежа рефлексії](../../verification/reflection-tower.md)
  — метатеоретична ієрархія, в якій бере участь `Foundation`.
