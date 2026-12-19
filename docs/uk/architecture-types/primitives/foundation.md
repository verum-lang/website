---
sidebar_position: 6
title: "Foundation — метатеоретичний профіль"
description: "Примітив Foundation: ZFC-2-inacc, HoTT, Cubical, CIC, MLTT, EFF, власний (custom) — кожен cog оголошує фундаментальний профіль, на який спирається його корпус доведень."
slug: "/uk/docs/architecture-types/primitives/foundation"
locale: "uk"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "5322644ce211488a"
---

# Foundation — метатеоретичний профіль {#foundation-meta-theoretic-profile}

**Фундамент (foundation)** в ATS-V — це метатеоретичний профіль, на
який спирається корпус доведень cog. Механізм верифікації Verum
допускає кілька фундаментів, і не кожна пара автоматично сумісна —
композиція двох cog, чиї фундаменти суперечать один одному, без
явного функтора-мосту запускає
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

Примітив Foundation відповідає на питання *«у якому математичному
універсумі живе корпус доведень цього cog?»* і перелічується через
`verum audit --framework-axioms`.

## 1. Варіант Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (назва, цитування)
```

Шість канонічних профілів плюс механізм розширення (escape hatch) для
власного профілю.

| Фундамент | Тлумачення | Типове застосування |
|-----------|------------|---------------------|
| **ZfcTwoInacc** | Теорія множин Цермело — Френкеля + 2 сильно недосяжні кардинали | За замовчуванням. Правила ядра Verum доведено коректними за цим профілем. |
| **Hott** | Гомотопічна теорія типів (унівалентні основи) | Вищі індуктивні типи, еквівалентність як рівність. |
| **Cubical** | Кубічна теорія типів | Обчислювальна інтерпретація типів шляхів у HoTT. |
| **Cic** | Числення індуктивних конструкцій | Фундамент Coq. |
| **Mltt** | Теорія типів Мартіна — Льофа | Інтуїціоністське ядро залежної теорії типів. |
| **Eff** | Теорія типів з ефектами | Фундамент у стилі алгебраїчних ефектів. |
| **CustomFoundation(name, citation)** | Специфічний для проєкту | Коли канонічна шістка не охоплює вимог. |

## 2. Значення за замовчуванням — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Коли `@arch_module(...)` не вказує фундамент, компілятор за
замовчуванням обирає `Foundation.ZfcTwoInacc`. Це фундамент, у якому:

- Правила ядра Verum доведено коректними.
- Ієрархія універсумів довіреного базового ядра є інтерпретованою.
- Рівень `REF^2` вежі рефлексії підтверджується (discharges).

Отже, проєкт, який не оголошує фундаменту, живе в ZFC + 2-inacc.
Більшість продакшен-коду залишається саме тут.

## 3. Таблиця сумісності фундаментів {#3-foundation-compatibility-table}

Verum визнає невеликий набір пар фундаментів сумісними без явного
мосту:

| З | До | Цитування |
|---|---|-----------|
| `Cic` | `ZfcTwoInacc` | Стандартна теоретико-множинна інтерпретація |
| `Mltt` | `ZfcTwoInacc` | Aczel 1978 |
| `Hott` | `Cubical` | Cohen, Coquand, Huber, Mörtberg 2018 |
| `Cubical` | `Hott` | (те саме — двосторонній) |

Усі інші пари потребують явного атрибута `@bridge_foundation(...)`,
який цитує відповідну теорему інтерпретації.

## 4. Атрибут `@bridge_foundation(...)` {#4-the-bridgefoundation-attribute}

Коли двом cog із несумісними фундаментами потрібно поєднатися,
зв'язувальний cog оголошує міст явно:

```verum
@bridge_foundation(
    from:     Foundation.Hott,
    to:       Foundation.ZfcTwoInacc,
    citation: "Voevodsky 2014 — simplicial set model of UF",
)
public fn lift_research_to_production(...) -> ...
```

Цей міст:

- Знімає архітектурну заборону (`AP-005 FoundationDrift` більше не
  спрацьовує для композицій крізь цей міст).
- Додає цитування до реєстру аксіом фреймворку проєкту
  (`verum audit --framework-axioms` звітує про нього).
- Стає опорним — коректність проєкту тепер спирається на процитовану
  теорему інтерпретації.

## 5. Чому фундаменти мають значення — наслідки для коректності {#5-why-foundations-matter-soundness-consequences}

Наївне питання: *«чому б просто не допустити всі фундаменти
універсально?»* Дві причини:

### 5.1 Різні фундаменти мають різні теореми {#5-1-different-foundations-have-different-theorems}

Аксіома унівалентності Воєводського є теоремою HoTT, але *не є*
допустимою у звичайній MLTT. Cog, доведення якого спирається на
унівалентність, не може бути коректно поєднаний із cog, що відкидає
унівалентність — якщо тільки немає мосту, який робить процитований
результат довідним у приймаючому фундаменті.

Примітив Foundation запобігає мовчазній композиції, яка інакше
дозволила б теоремі, дійсній лише в HoTT, проникнути до корпусу
доведень, заснованого на MLTT.

### 5.2 Різні фундаменти мають різні ієрархії *універсумів* {#5-2-different-foundations-have-different-universe-hierarchies}

ZFC + 2-inacc надає послідовність універсумів `U_0 ⊆ U_1 ⊆ U_2`,
змодельовану недосяжними кардиналами. CIC має власну ієрархію
універсумів, яка *не* інтерпретується напряму у звичайній ZFC.
Змішування типів універсумів між фундаментами без мосту призводить до
мовчазно хибних перевірок рівнів універсумів.

Перевірка примітиву Foundation на етапі компіляції захищає від
такого дрейфу.

## 6. Інтеграція з `verum audit --framework-axioms` {#6-the-verum-audit-framework-axioms-integration}

Оголошення `Foundation` кожного cog перелічується аудитом аксіом
фреймворку. Вивід групується за фундаментом:

```text
$ verum audit --framework-axioms

Framework axiom inventory · 2026-05-02

foundation: ZfcTwoInacc                     (default — implicit)
  cogs: 256
  axioms cited: 17
    - K-Universe-Ascent           (verum_internal_meta)
    - K-Norm                      (verum_internal_meta)
    - separation_logic_alignment  (verum_internal)
    ...

foundation: Hott                            (declared in 8 cogs)
  cogs: 8
  axioms cited: 3
    - voevodsky_univalence_axiom  (HoTT-Book 2.10.3)
    - hott_function_extensionality (HoTT-Book 2.9.3)
    ...

bridge_foundation: Hott → ZfcTwoInacc       (declared in 1 cog)
  citation: "Voevodsky 2014 — simplicial set model of UF"
  cogs using bridge: 8
```

Такий реєстр робить *повну* межу довіри проєкту машиночитаною: кожен
оголошений фундамент, кожен процитований міст, кожна специфічна для
фундаменту аксіома перелічені явно.

## 7. Власні фундаменти {#7-custom-foundations}

Проєкти з вимогами до фундаменту поза межами канонічної шістки
використовують `CustomFoundation(name, citation)`:

```verum
@arch_module(
    foundation: Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — λΠ-calculus modulo",
    ),
)
module my_app.lambda_pi_dispatch;
```

Власні фундаменти:

- Обов'язково несуть *цитування* — без опублікованого джерела
  фундамент не є допустимим.
- Є *непрозорими* для таблиці сумісності — кожна композиція з
  не-власним фундаментом вимагає явного мосту.
- Перелічуються окремо в `--framework-axioms`.

## 8. Взаємодія Foundation та CVE Lifecycle {#8-foundation-and-cve-lifecycle-interaction}

Тонка взаємодія: найсильніший CVE `Lifecycle`, який може оголосити
cog, обмежений його `Foundation`. Зокрема:

- Cog рівня `[T]` Theorem під канонічним фундаментом є повністю
  опорним (load-bearing).
- Cog рівня `[T]` Theorem під `CustomFoundation` вимагає, щоб
  цитування допускало цю теорему; інакше найсильніший допустимий
  статус — `[P]` Postulate.

Це обмеження примусово перевіряється перевіркою L4 у команді
`verum audit --bundle`: cog, чий `Lifecycle` перевищує силу, яку
допускає його `Foundation`, позначається як
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023).

## 9. Робочий приклад — багатофундаментний проєкт {#9-worked-example-multi-foundation-project}

Дослідницько-насичений проєкт поєднує продакшен на базі ZFC із
дослідженнями на базі HoTT:

```verum
// Продакшен-cog — на основі ZFC
@arch_module(
    lifecycle:  Lifecycle.Theorem("v3.2"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Дослідницький cog — на основі HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog-міст — явна інтерпретація
@arch_module(lifecycle: Lifecycle.Postulate(
    "Voevodsky 2014 · simplicial set model"
))
@bridge_foundation(from: Foundation.Hott, to: Foundation.ZfcTwoInacc,
                   citation: "Voevodsky 2014")
module my_app.bridges.hott_to_zfc;
```

Тоді хроніка аудиту перелічує:

- 256 cog під `ZfcTwoInacc`.
- 8 cog під `Hott`.
- 1 явний міст між ними.
- Процитовану теорему інтерпретації (Voevodsky 2014) як аксіому
  фреймворку.

Композиція є коректно типізованою на архітектурному рівні; міст є
опорним припущенням.

## 10. Перехресні посилання {#10-cross-references}

- [Примітив Lifecycle](./lifecycle.md) — семисимвольна таксономія CVE,
  що взаємодіє з `Foundation`.
- [Shape](./shape.md) — агрегований носій.
- [Антипатерн AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Антипатерн AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Верифікація → аксіоми фреймворку](../../verification/framework-axioms.md)
  — повний механізм інвентаризації.
- [Верифікація → вежа рефлексії](../../verification/reflection-tower.md)
  — метатеоретична ієрархія, у якій бере участь `Foundation`.
