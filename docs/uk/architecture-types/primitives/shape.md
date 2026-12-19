---
sidebar_position: 9
title: "Shape — агрегатний носій"
description: "Запис Shape: сукупність усіх архітектурних примітивів, які декларує ког. Читання та запис форм через @arch_module."
slug: "/uk/docs/architecture-types/primitives/shape"
locale: "uk"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "cff9692f130384a9"
---

# Shape — агрегатний носій {#shape-aggregate-carrier}

**Shape** в ATS-V — це агрегатний носій, тобто запис, що
містить *кожен* архітектурний примітив, задекларований когом, упакований
у єдине типізоване значення. Саме Shape зчитує перевіряльник
архітектурних типів, саме його споживають аудит-гейти і саме над ним
міркує алгебра композиції проєкту.

Якщо ви читаєте лише один поглиблений опис ATS-V, нехай це буде саме цей, щоб
звести решту докупи — він пов'язує всі примітиви воєдино.

## 1. Запис Shape {#1-the-shape-record}

Носієм у стандартній бібліотеці є `core.architecture.types.ModuleShape`. Компілятор використовує `verum_kernel::arch::Shape`. Обидва зберігають наявність полів можливостей окремо від збережених списків. Їхні поля включають:

| Поле | Тип | Що несе |
|------|-----|---------|
| `exposes` | `List<Capability>` | Можливості, що надаються іншим компонентам |
| `requires` | `List<Capability>` | Необхідні можливості, обмежені відносно виведення використання в тілі |
| `capability_fields` | `CapabilityFieldPresence` | Чи були `requires` та `exposes` явно зазначені, включно з порожніми списками |
| `preserves` | `List<BoundaryInvariant>` | Інваріанти межі Boundary, яких дотримується ког |
| `consumes` | `List<Text>` | Відновлювані / одноразові ресурси часу виконання |
| `at_tier` | `Tier` | Розміщення виконання |
| `foundation` | `Foundation` | Метатеоретичний профіль |
| `stratum` | `MsfsStratum` | Страта модулів MSFS |
| `cve_closure` | `CveClosure` | Зведення трійки C / V / E |
| `lifecycle` | `Lifecycle` | Статус за 7 символами CVE |
| `composes_with` | `List<Text>` | Список дозволів композиції |
| `strict` | `Bool` | Чи застосовувати антипатерни суворого режиму |

Восьмий примітив ATS-V — *Boundary* — не є окремим полем Shape;
він *синтезується* з `preserves` + сигнатур публічних функцій кога +
загальнопроєктного мережевого кодування + `physical_layer`,
який береться за замовчуванням із цілі розгортання.

## 2. Трійка CveClosure {#2-the-cveclosure-triple}

`Shape.cve_closure` підсумовує позицію кога на осях CVE у вигляді
запису:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Три поля, кожне з типом `Maybe`:

- **`constructive`** — `Some(description)`, якщо ког постачає
  конструктор, із описом у вільній формі; `None`, якщо ког
  є лише описовим.
- **`verifiable_strategy`** — `Some(strategy)`, якщо вміст кога
  допускає стратегію верифікації зі
  [сходинок верифікації](../../verification/gradual-verification.md);
  `None` в іншому разі.
- **`executable`** — `Some(extraction_command)`, якщо вміст кога
  екстрагується; `None`, якщо ког існує лише на папері.

CveClosure є *надлишковим* відносно Lifecycle (який уже
кодує стан C/V/E), але надає дрібнішу деталізацію
для звітів аудиту. Обидва мають бути узгодженими;
невідповідність спричиняє
[`AP-015 DeclarationBodyDrift`](../anti-patterns/articulation.md#ap-015).

## 3. Прапорець strict {#3-the-strict-flag}

`Shape.strict: Bool` керує тим, наскільки агресивним є перевіряльник
архітектурних типів. За замовчуванням: `false`.

У режимі `strict: true`:

- Lifecycle є обов'язковим. Ког без `lifecycle: ...`
  відхиляється.
- `Lifecycle.Interpretation` заборонено
  ([`AP-017`](../anti-patterns/articulation.md#ap-017)).
- Усі попередження підвищуються до помилок.
- Підказки виведення можливостей підвищуються до обов'язкових
  декларацій.

`strict: true` є рекомендованим налаштуванням для продакшн-когів.
Зрілі кодові бази вмикають суворий режим для кожного анотованого кога;
дисципліна впроваджується поступово — вмикайте суворий режим для одного кога
за раз у міру його дозрівання.

## 4. Атрибут `@arch_module(...)` — повний синтаксис {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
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
    consumes:      ["randomness/16 bytes per call"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Some("explicit_settlement_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module payment.settlement;
```

Кожне поле необов'язкове. Значення за замовчуванням розумні:

| Поле | За замовчуванням |
|------|------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` (у несуворому режимі) |
| `at_tier` | `Tier.Aot` |
| `exposes` | Опущене обмеження; збережений список порожній |
| `requires` | Опущене обмеження; збережений список порожній |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | (дозвільне значення за замовчуванням — імпорти дозволено) |
| `cve_closure` | усі `None` |
| `strict` | `false` |

Парсер зберігає інформацію про те, чи було присутнє кожне поле можливостей. Явне
`requires: []` обмежує необхідні можливості порожньою множиною; опускання цього
поля не робить такого твердження. `exposes` має власний прапорець присутності. Носій Verum
`ModuleShape` зберігає обидва прапорці в `capability_fields`; виведений
список не стає авторським наміром.

Ког із Shape, де всі поля мають значення за замовчуванням, не несе жодної архітектурної інформації,
крім факту свого існування. Компілятор не відхиляє його, але
хроніка аудиту позначає його як `unannotated`, а
`verum audit --arch-coverage` звітує про нього як про прогалину в покритті.

## 5. Як перевіряється Shape {#5-how-the-shape-is-checked}

Перевіряльник архітектурних типів верифікує Shape відносно
тіла кога у п'ять фаз:

1. **Валідація полів.** Тип кожного поля перевіряється
   незалежно. Невалідні значення (`Foundation.UnknownProfile(...)`
   без посилання на джерело) відхиляються.
2. **Тіло проти Shape.** Виведені можливості тіла порівнюються з
   явно задекларованим обмеженням `requires`. Можливість поза межами цього
   обмеження викликає `AP-001`. Опущена вимога залишається необмеженою.
   `exposes` описує пропоновану поверхню і не може розширювати права тіла.
   Нерозв'язані виклики залишаються видимими; частковий результат не може довести, що
   невикористані задекларовані можливості є зайвими.
3. **Міжкоговий граф.** Ребра `composes_with` обходяться
   по всьому проєкту. Цикли викликають `AP-003`. Порядок Lifecycle
   викликає `AP-009` / `AP-026`. Сумісність Foundation
   викликає `AP-005`.
4. **Узгодженість замикання CVE.** Lifecycle та CveClosure
   перевіряються перехресно на узгодженість. Невідповідності викликають
   `AP-015`.
5. **Перевірки суворості.** Якщо `strict: true`, застосовуються правила §3.

Кожна фаза видає власні діагностики зі стабільними кодами RFC.

## 6. Читання Shape-записів проєкту {#6-reading-a-project-s-shapes}

`verum audit --arch-corpus` обходить кожен анотований ког і видає
структуровану інвентаризацію:

```text
$ verum audit --arch-corpus

corpus: 267 annotated cogs

  by lifecycle:
    Theorem        : 89
    Definition     : 121
    Conditional    : 31
    Postulate      : 17
    Plan           : 4
    Hypothesis     : 4
    Interpretation : 0
    Retracted      : 1
    Obsolete       : 0

  by tier:
    Aot    : 213
    Interp : 38
    Gpu    : 12
    Check  : 4

  by foundation:
    ZfcTwoInacc       : 256
    Hott              : 8
    Cubical           : 1
    CustomFoundation  : 2

  by stratum:
    LFnd     : 256
    LCls     : 8
    LClsTop  : 1

  strict mode: 121 cogs (45%)
  composes_with cycles: 0

  audit duration: 1.4s
```

Інвентаризація придатна для архівування. `arch-corpus.json` конкретної ревізії
є частиною хроніки аудиту.

## 7. Програмний доступ {#7-programmatic-access}

Тип `verum_kernel::arch::Shape` надає такі
методи доступу, які використовуються конвеєром аудиту:

- `Shape::lifecycle.cve_glyph()` — канонічний гліф CVE як `&str`.
- `Shape::lifecycle.tag()` — однотокенний тег Lifecycle.
- `Shape::lifecycle.rank()` — цілочисельний ранг.
- `Shape::lifecycle.is_mature_corpus_forbidden()` — true тоді і тільки тоді, коли
  Lifecycle заборонений у зрілих корпусах (`Interpretation`).

Інструменти, які споживають звіти аудиту — IDE, боти перевірки коду —
повинні використовувати ці методи доступу, а не виводити значення повторно.

## 8. Стирання Shape {#8-shape-erasure}

`Shape` існує *лише під час компіляції*. Після завершення фази ATS-V
компілятор стирає Shape і не генерує жодних метаданих часу виконання.
Архітектурна інформація *відсутня* у продакшн-бінарних файлах.

Два винятки:

1. **`@embed_shape(...)`** — опційний атрибут, що вбудовує
   серіалізовану форму Shape як константу в бінарний файл для
   інтроспекції під час виконання (рідкісний випадок, використовується для
   самоописних сервісів).
2. **Передача можливостей (Capability handoffs)** — можливості, що перетинають
   мережеві межі, серіалізуються як частина мережевого формату;
   перевірка часу виконання на стороні приймача забезпечує дотримання
   інваріанта можливості. Це *не* сам Shape, а значення
   Capability.

Поведінка за замовчуванням — повне стирання. Продакшн-бінарні файли не стають ні більшими,
ні повільнішими, ні більш вимогливими до пам'яті, ніж без
анотацій ATS-V.

## 9. Перехресні посилання {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — сім типізованих примітивів, які
  агрегує Shape.
- [Огляд CVE](../cve/overview.md) — базова рамка
  трійки CveClosure.
- [Огляд антипатернів](../anti-patterns/overview.md) — 32
  патерни, що споживають Shape-записи.
- [Протокол аудиту](../audit-protocol.md) — виконавець гейтів.
- [Три ортогональні осі](../orthogonality.md) — можливість проти
  властивості проти контексту.
