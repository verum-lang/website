---
sidebar_position: 13
title: Виправлення доведень
description: "Документація Verum: виправлення доведень."
locale: "uk"
canonicalId: "tooling/proof-repair"
canonicalSha256: "318c2c8ea9536530"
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
- `doc_link` — необов’язкове глибоке посилання на документацію.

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
$ verum proof-repair --kind unbound-name --field name=foo_lemma
Failure kind: unbound-name
Suggestions (2):

  1. [0.80 | has_placeholders] mount <module>.{foo_lemma};
     ↪ unbound name — add a `mount` declaration importing the symbol from its defining module
     📖 https://docs.verum.lang/kernel/module-system
  2. [0.50 | speculative]      // `foo_lemma` is undefined.  Did you mean a lemma in scope?
     ↪ unbound name — query the suggestion engine for near-miss alternatives
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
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
2. **Перетворити на `@coinductive`** (оцінка 0.35, `speculative`) — якщо
   потрібне продуктивне (а не фундоване) самопосилання, оголосіть тип
   як коіндуктивний.

### `universe` {#universe}

K-Univ вимагає, щоб універсум джерела був ≤ очікуваного.

1. **Додати явне підняття універсуму** (оцінка 0.8) — обгорніть у
   `Lift<T>(_)` або додайте анотацію типу для підвищення рівня універсуму.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx допускає лише тіла фреймворкових аксіом типу `Prop`. Будь-що
інше дозволяло б користувачам постулювати довільні обчислювані функції.

1. **Переформулювати як предикат зі значенням у `Prop`** АБО
2. **Понизити до `@def`**, якщо потрібне визначувальне зв’язування.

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
2. **Звернутися до рушія підказок** для пошуку близьких альтернатив через
   `verum proof-draft --suggest`.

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

Посилання на документацію в кожній пропозиції відкривається в браузері,
коли користувач обирає «More info» у дії з кодом.

## Компонування власних рушіїв виправлення {#composing-custom-repair-engines}

Локальні для проєкту рушії підключаються поруч зі стандартним каталогом —
адаптери LLM-виправлення, адаптери з урахуванням корпусу MSFS, локальні для
проєкту каталоги швидких підказок. Інтерфейс CLI залишається незмінним;
об’єднані пропозиції переранжовуються за `score` з розв’язанням рівностей
за порядком у джерелі.

## Подальша інтеграція {#future-integration}

Поточний CLI вимагає від користувача вручну передавати `--kind` і
структуровані поля. Природний продакшн-шлях — автоматична проєкція: кожне
відхилення ядра під час `verum verify` відображається на типізований тип
збою, емітер діагностик викликає рушій виправлення вбудовано, і споживачі
в IDE бачать відранжовані пропозиції виправлення в кожній діагностиці
помилки типізації / збою типу-уточнення / відхилення ядра без додаткового
налаштування.

Ця проєкція перебуває в розробці; інтерфейс CLI постачається вже зараз,
щоб зовнішні інструменти могли інтегруватися зі стабільною JSON-схемою
вже сьогодні.

## Перехресні посилання {#cross-references}

- **[Верифікація → контрприклади](/uk/docs/verification/counterexamples)**
  — коли SMT повертає SAT, модель описує деталі збою; цей рушій
  виправлення є його *конструктивним* доповненням.
- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — багато
  фрагментів виправлення посилаються на виклик тактики (`apply auto;`,
  `mount X;`); каталог є єдиним джерелом істини щодо форм тактик.
- **[Довідник → глосарій](/uk/docs/reference/glossary)** —
  перехресні посилання на описи кодів помилок.
