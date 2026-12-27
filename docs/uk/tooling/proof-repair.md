---
sidebar_position: 13
title: Виправлення доведень
description: "Документація Verum: виправлення доведень."
locale: "uk"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/uk/docs/tooling/proof-repair"
---

# `verum proof-repair` — Структуровані пропозиції виправлення {#verum-proof-repair-structured-repair-suggestions}

Коли ядро доведень відхиляє терм або перевіряльник типів зазнає невдачі на
зобов’язанні, супутнім інструментам (IDE / REPL / CLI) потрібно більше, ніж
просте повідомлення про помилку — їм потрібні **дієві пропозиції виправлення**,
відранжовані за ймовірністю, із підказками щодо споріднених теорем, глибокими
посиланнями на документацію та структурованими полями, придатними для
дій із кодом в IDE.

`verum proof-repair` — це CLI-інтерфейс для цього рушія.

## Швидкий старт {#quick-start}

Верифікована функція, що демонструє посилену передумову, яку пропонує `verum proof-repair`, коли контракт віднімання не проходить верифікацію:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Ментальна модель {#mental-model}

Збій доведення або ядра класифікується як один із дев’яти типізованих
**типів збою** (failure kinds):

| Тип | Причина |
|---|---|
| `refine-depth`  | Правило K-Refine відхилено: суворе за глибиною включення порушує `dp(P) < dp(A) + 1`. |
| `positivity`    | Правило K-Pos відхилено: порушення суворої позитивності в індуктивному типі. |
| `universe`      | Правило K-Univ відхилено: неузгодженість рівнів універсумів. |
| `fwax-not-prop` | Правило K-FwAx відхилено: тіло фреймворкової аксіоми не належить до `Prop`. |
| `adjunction`    | Правило K-Adj-Unit / K-Adj-Counit відхилено: збій кругового перетворення (round-trip). |
| `type-mismatch` | Не вдалося уніфікувати типи. |
| `unbound-name`  | Посилання на незв’язане ім’я. |
| `apply-mismatch`| Сигнатура цілі `apply` не збігається з метою. |
| `tactic-open`   | Тактика повернула `Open` — не вдалося закрити зобов’язання. |

Для кожного типу збою рушій видає 1–4 відранжовані **пропозиції виправлення**.
Кожна пропозиція містить:

- `snippet` — готовий фрагмент коду (IDE застосовує його як дію з кодом).
- `rationale` — однорядкове обґрунтування.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — імовірність в інтервалі `[0, 1]`.
- `doc_link` — необов’язковий символічний URI посилання (`null`, коли опущено).

## Підкоманда {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Параметр `--field` можна вказувати багаторазово. Обов’язкові поля для кожного
типу збою перевіряються наперед, і повідомлення про помилку називає відсутній ключ.

### Схема полів за типом збою {#field-schema-per-kind}

| Тип | Обов’язкові ключі `--field` |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (має бути `unit` або `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Приклади {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="Символічні URI у doc_link"}
Рядки `doc_link`, що видаються `DefaultRepairEngine` (наприклад,
`https://docs.verum.lang/kernel/k-refine`), є символічними URI посилань на
правила, а не чинними веб-адресами цього сайту. Актуальну документацію щодо
правил ядра Verum див. у
[Верифікація → Довірене ядро](/uk/docs/verification/trusted-kernel).
:::

## Контракт валідації — `verum proof-repair` {#validation-contract}

| Правило | Повідомлення про помилку |
|---|---|
| Невідомий `--kind` | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| Відсутній обов’язковий `--field` | `--kind X requires --field <key>=<value>` |
| Некоректний `--field` (без `=`) | `--field must be 'key=value', got '...'` |
| Порожній ключ `--field` | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json'` |

## Контракт ранжування {#ranking-contract}

Пропозиції сортуються за спаданням `score`; у разі рівності пріоритет
визначається порядком у джерелі. Кожен тип збою повертає ≥ 1 пропозицію,
тож споживачі в IDE ніколи не отримують порожній список.

## Каталог пропозицій за типом збою {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine відхиляє суворе за глибиною уточнення, коли модальна глибина
предиката не є строго меншою за глибину базового типу + 1.
Механізм виправлення пропонує:

1. **Зменшити глибину предиката** (оцінка 0.85, `has_placeholders`) —
   принципове виправлення; переформулюйте предикат так, щоб він
   задовольняв `dp(P) < dp(A) + 1`.
2. **Увімкнути K-Refine-omega** (оцінка 0.45, `speculative`) — коли
   скінченна глибина справді занадто обмежувальна, увімкніть правило з
   ординальною глибиною через `@require_extension(vfe_7)`.

### `positivity` {#positivity}

K-Pos відхиляє нестрого позитивну рекурсію (теорема Берарді 1998 виводить
`False` із будь-якого негативного входження).

1. **Перемістити рекурсивне посилання** (оцінка 0.9, `has_placeholders`) —
   перенесіть рекурсивний тип у суворо позитивну позицію (праворуч від
   кожної стрілки, ніколи всередині аргументу функціонального типу).
2. **Оголосіть тип коіндуктивним** (оцінка 0.35, `speculative`) — якщо
   потрібне продуктивне (а не фундоване) самопосилання, використовуйте
   ключове слово `coinductive` (`type T is coinductive { ... };`) замість
   індуктивного оголошення.

### `universe` {#universe}

K-Univ вимагає, щоб універсум джерела був ≤ очікуваного.

1. **Додати явне підняття універсуму** (оцінка 0.8) — обгорніть у
   `Lift<T>(_)` або додайте анотацію типу для підвищення рівня універсуму.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx допускає лише тіла фреймворкових аксіом типу `Prop`. Будь-що
інше дозволяло б користувачам постулювати довільні обчислювані функції.

1. **Переформулювати як предикат зі значенням у `Prop`**, або
2. **Використати звичайне визначувальне зв’язування** (`fn`, `const` або `type`)
   замість оголошення `axiom`, якщо потрібне обчислюване визначення.
   (Примітка: сирий фрагмент коментаря, що видається `DefaultRepairEngine`,
   використовує `@def` як скорочення у прозі; у Verum немає атрибута `@def`.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit забезпечують тотожність кругового перетворення α ⊣ ε.

1. **Перевірити тотожність кругового перетворення** (оцінка 0.7) —
   переконайтеся, що `alpha_of(epsilon(α)) ≡ α` (або двоїста рівність з боку
   коодиниці) з точністю до калібрувальної еквівалентності.

### `type-mismatch` {#type-mismatch}

Виведений тип і очікуваний тип різняться.

1. **Додати явне перетворення / приведення** (оцінка 0.75) або виправити
   навколишній терм.

### `unbound-name` {#unbound-name}

Вказаний ідентифікатор не розв’язується в поточній області видимості.

1. **Додати `mount`** (оцінка 0.8) — `mount <module>.{name};`.
2. **Звернутися до `verum proof-draft`** (оцінка 0.5, `speculative`) для
   отримання ранжованих кандидатів лем/тактик за допомогою
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (примітка: сирий фрагмент коментаря, що видається `DefaultRepairEngine`,
   друкує підказку-заповнювач `verum proof-draft --suggest`, яка не є
   дійсним прапорцем CLI; див.
   [Чернетка доведень](/uk/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

Висновок застосовуваної леми не уніфікується з поточною метою.

1. **Конкретизувати лему явними аргументами** (оцінка 0.78,
   `has_placeholders`) — див. `apply X with [a, b]`.
2. **Перейти до `apply auto;`** (оцінка 0.35, `maybe_incorrect`) —
   портфельний SMT-пошук може закрити мету автоматично.

### `tactic-open` {#tactic-open}

Тактика не змогла закрити мету; поєднайте альтернативи або перейдіть до
ручного доведення.

1. **Побудувати ланцюжок із суворішою стратегією** (оцінка 0.55,
   `speculative`) — `apply <tactic> || apply auto || apply lia`.

## Типова інтеграція з IDE {#typical-ide-integration}

```bash
# Коли прогін верифікації завершується відхиленням правила ядра, IDE викликає
# CLI зі структурованими даними про збій і відображає найкращі
# пропозиції як дії з кодом.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Кожна пропозиція містить поле `doc_link` (`null` або символічний URI
посилання на правило) поряд із `snippet`, `rationale`, `applicability` та
`score` для відображення дій з кодом в IDE.

## Компонування власних рушіїв виправлення {#composing-custom-repair-engines}

Локальні для проєкту рушії підключаються поруч зі стандартним каталогом —
адаптери LLM-виправлення, адаптери з урахуванням корпусу MSFS, локальні для
проєкту каталоги швидких підказок. Інтерфейс CLI залишається незмінним;
об’єднані пропозиції переранжовуються за `score` з розв’язанням рівностей
за порядком у джерелі.

## Область виклику {#future-integration}

`verum proof-repair` приймає `--kind` та структуровані параметри
`--field key=value` явно в командному рядку і виводить відранжовані
пропозиції виправлення у звичайному тексті або версіонованому JSON
(`schema_version: 1`). Інтеграції з IDE та скрипти автоматизації
викликають цю команду безпосередньо, передаючи метадані збою, видобуті з
діагностик компілятора чи верифікації, а не через автоматичну вбудовану
проєкцію всередині `verum verify`.

## Перехресні посилання {#cross-references}

- **[Верифікація → контрприклади](/uk/docs/verification/counterexamples)**
  — коли SMT повертає SAT, модель описує деталі збою; цей рушій
  виправлення є його *конструктивним* доповненням.
- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — багато
  фрагментів виправлення посилаються на виклик тактики (`apply auto;`,
  `mount X;`); каталог є єдиним джерелом істини щодо форм тактик.
- **[Довідник → глосарій](/uk/docs/reference/glossary)** —
  перехресні посилання на описи кодів помилок.
