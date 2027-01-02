---
sidebar_position: 13
title: "Робочий процес CLI"
description: "Як перевіряти контракти Verum, аналізувати помилки доведення й використовувати звіти JSON у CI."
locale: "uk"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/uk/docs/verification/cli-workflow"
---

# Робочий процес CLI {#cli-workflow}

Почніть із `verum check`, щоб знайти синтаксичні помилки й помилки типів. Потім перевірте сам контракт командою `verum verify`. У [прикладі](#4-typical-invocations) розглянемо правильну післяумову, порушену післяумову та ділення на нуль.

## Швидкий старт {#quick-start}

Збережіть цей самодостатній модуль, щоб послідовно перевірити `verum check`, `verum verify` і `verum run --interp`:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Огляд команд {#1-command-overview}

Під час редагування використовуйте `check` і `verify`. Для аналізу проєкту запустіть `analyze`, для перегляду припущень — `audit`. Команда `smt-info` показує доступні розв’язувачі, а `smt-stats` читає телеметрію. Решту команд описано в [довіднику CLI](../tooling/cli.md).

## 2. `verum check` — Перевірка файлу чи проєкту {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Прапорці {#flags}

Для окремого файлу `--parse-only` завершує перевірку після синтаксичного аналізу. Для файлу зі скриптовим синтаксисом укажіть `--script`, для робочого простору — `--workspace`. Ці два прапорці несумісні.

### Коди виходу {#exit-codes}

Успішна перевірка повертає `0`. Помилка компіляції під час розбору файлу чи перевірки типів дає `101`. За іншого ненульового коду з’ясуйте причину з діагностики.

## 3. `verum verify` — Перевірка контрактів і теорем {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

З аргументом `FILE` команда аналізує один файл. Виберіть оголошення через `--function NAME`. Без шляху запускайте команду в корені проєкту. Для окремих звітів перевіряйте файли по одному й задавайте кожному свій шлях виведення.

### Режими верифікації {#mode-flags-layer-1-verificationlevel}

Типовий режим — `--mode proof`. Значення `thorough` і `certified` вибирають відповідні стратегії. Для файлу `cubical` та `dependent` також запускають доведення. У режимі `runtime` проєкт перевіряється без доведення контрактів.

### Вибір стратегії {#strategy-flags-layer-2-verifystrategy}

`verum verify` відхиляє `--mode static` і не приймає `--strategy`. Щоб переглянути обробку атрибутів `@verify(...)` окремих оголошень, скористайтеся [диспетчером стратегій](#ladder-dispatch-ladder).

### Вибір розв'язувача {#solver-selection}

Типове значення — `--solver auto`. Укажіть `--solver capability` для вибору за можливостями розв’язувача або `--solver portfolio` для запиту кількох стратегій. Для порівняння запусків запишіть вибраний варіант.

### Таймаут та бюджет {#timeout-and-budget}

`--timeout 60` задає час очікування розв’язувача в секундах. `--budget 5m` обмежує тривалість перевірки проєкту. Активний запит може завершитися пізніше. З аргументом `FILE` команда попереджає, що ігнорує `--budget`.

### Контрприклади {#counterexamples}

Результат `failed` може містити текст моделі в полі `counterexample`. Зіставте значення з порушеною умовою. Відсутність моделі чи `timeout` не підтверджують [контрприклад](./counterexamples.md).

### Профілювання {#profiling}

`--profile` окремо показує час аналізу, підготовки доведення й верифікації. `--profile-obligation` також виводить до десяти найповільніших перевірок. І `--profile-obligation`, і `--export PATH` вмикають профілювання. Для порад додайте `--show-cost`.

### Експорт {#export}

`verum verify FILE --export report.json` записує звіт верифікації. Для кожного запуску вибирайте новий шлях, відмінний від шляху коду. Після ранньої помилки за старим шляхом може залишитися попередній звіт.

У звіті проєкту `files[].status` містить результат кожного файлу. Стратегію доведення вказано в `mode`. Якщо `mode` дорівнює `compare`, стратегію вказано в `comparison_strategy`. Поле `budget_status` має значення `exhausted`, якщо через брак часу пропущено файл або етап порівняння (`runtime_check`) з позначкою `skipped_budget`. Якщо вся робота завершилася після дедлайну без пропусків, значення поля — `exceeded`. Обидва випадки дають код виходу `105`.

`verum export` і його псевдонім `verum export-proofs` підтримують `typed-ir` та `owl2-fs`. Запит сертифікатів для Lean, Coq, Agda, Dedukti чи Metamath повертає `106` до запису файлу. Див. [експорт доведень](./proof-export.md).

### Режими порівняння та інтерактивний режим {#comparison-and-interactive-modes}

Для проєкту `--compare-modes` зіставляє доведення зі звичайною перевіркою. `--interactive` і `--interactive-tactic` відкривають однаковий інтерактивний сеанс. Використовуйте їх без `FILE`.

### Диспетчеризація сходами (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` окремо запускає диспетчер стратегій проєкту. У полі `theorems[].verdict` значення `open` і `timeout` означають помилку. `dispatch_pending` є помилкою для `thorough` та `certified`, а для інших стратегій — повідомленням. Лише `closed` означає, що диспетчер закрив зобов’язання.

Теорема в очікуванні враховується у `pending_strict` один раз, якщо серед заявлених стратегій є `thorough` або `certified`. У `totals` лічильник `dispatch_pending` включає `pending_strict`. Додатне значення `hard_failures` дає код виходу `105`. `hard_failures = open + timeout + pending_strict`.

### Інкрементальна верифікація з кешем замикань (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Для проєкту `--closure-cache` запитує кешування результатів перевірки теорем. `--closure-cache-root PATH` також задає каталог. Порівнюйте запуски з однаковими [вхідними даними](../tooling/incremental-cache.md) й перевіряйте влучання в кеш, перш ніж пов’язувати з ним прискорення.

### Прапорці налагодження {#debug-flags}

`--dump-smt DIR` і `--solver-protocol` допомагають дослідити запити до розв’язувача. `--check-smt-formula FILE` перевіряє окрему формулу SMT. Сам `--smt-proof-preference` не створює сертифіката.

Список змін через `--diff` не гарантує, що перевірка обмежиться цими файлами. Для окремої перевірки вкажіть шлях до конкретного файлу.

### Коди виходу {#exit-codes-1}

Звичайний запуск `verum verify FILE` повертає `0` у разі успіху. Помилки верифікації, зокрема порушення зобов’язань і тайм-аути, дають `105`. Команда може записати JSON перед поверненням `105`. Інші помилки, як-от хибні аргументи, можуть мати окремі коди.

## 4. Розбір трьох результатів верифікації {#4-typical-invocations}

Збережіть код у `sample.vr` у новому каталозі. Усі три функції проходять перевірку типів. Лише перша задовольняє всі зобов’язання.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Перевірка вхідного файлу {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Цей крок виявляє помилки у вихідному коді до запуску верифікатора.

### 4.2 Перевірка незміненого значення {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Очікуйте код `0` і один запис зі значенням `unchanged` у полі `function` та `proved` у полі `status`. Тіло повертає саме те значення, яке обіцяє контракт.

### 4.3 Перевірка порушеної післяумови {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Для `broken` очікуйте `105` та `failed`. Тіло й далі повертає `x`. Будь-яка модель з `result = x` суперечить строгій нерівності. Перевіряйте саме це співвідношення незалежно від конкретного числа.

### 4.4 Пошук помилки в тілі функції {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Для `quotient` очікуйте `105` і `failed`. Навіть без явної післяумови ділення має бути безпечним. Модель дає `b = 0`. Вирішіть, чи вимагати ненульовий дільник у передумові, чи обробляти нуль у тілі.

Нижче наведено поля з `results[0]` у `quotient.json`. Модель передається текстом, її оформлення може змінюватися.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Контроль змін у CI {#4-5-migration-audit}

Перевірте оригінал і копію з однією зміненою умовою. Оригінал має пройти перевірку, змінене оголошення — дати очікувану помилку, а решта результатів — збігтися. Помилка розбору, тайм-аут або сторонній збій знецінюють такий тест.

## 5. `verum analyze` — набір статичного аналізу {#5-verum-analyze-static-analysis-suite}

Для аналізу виходу посилань за межі області видимості, використання контекстів і покриття уточненнями призначені `--escape`, `--context` і `--refinement`. `--all` запитує всі три перевірки.

## 6. `verum smt-stats` — Статистика розв’язувача {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` читає статистику розв’язувача. Збережіть її перед `--reset`. Зведення сеансу може охоплювати кілька файлів.

## 7. `verum smt-info` — діагностика бекенду {#7-verum-smt-info-backend-diagnostics}

Якщо однакові дані дають різні результати локально й у CI, порівняйте вивід `verum smt-info --json` в обох середовищах.

## 8. `verum audit` — перелік меж довіри {#8-verum-audit-trusted-boundary-enumeration}

За допомогою `verum audit --proof-honesty` оцініть якість доведень, а через `--framework-axioms` перегляньте припущення. Для машинозчитуваного звіту виберіть `--format json`.

## 9. Довідник файлу конфігурації {#9-configuration-file-reference}

Задайте загальне обмеження часу в `verum.toml` проєкту. За потреби змініть його в іменованому профілі.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Виберіть профіль проєкту командою `verum verify --verify-profile release`. Явний `--budget` має пріоритет.

## 10. Взаємодія {#10-interoperability}

### 10.1 Контракт кодів виходу {#10-1-exit-code-contract}

У CI перевірте код завершення процесу і знайдіть кожне очікуване оголошення за `results[].function`. Перегляньте `status` і, за наявності, `diagnostic`. Відхиляйте звіти з пропусками або повтореннями.

Рахуйте `proved` і `tactic_checked` окремо. `no_obligations` означає, що доводити було нічого. `assumed`, `admitted`, `skipped` і `timeout` не підтверджують завершеного доведення.

Для теореми поле `function` може містити `theorem workspace_window_fits`. Під час зіставлення імен зберігайте префікс. У негативному тесті також перевірте наявність очікуваних значень у `counterexample`.

Загальний лічильник `failed` охоплює три результати. Перевіряйте `results[].status` для кожного оголошення. Рядок зі статусом `failed` може містити контрприклад. Якщо статус `interrupted`, перевірку перервано. За статусу `inconclusive` перевірка не дала однозначної відповіді. В обох випадках питання залишається відкритим.

### 10.2 Читання форматів JSON {#10-2-json-schema-stability}

`verify FILE --export PATH` надає `results` і загальні лічильники. `verify --ladder --ladder-format json` надає `theorems` і `totals`. У `audit --format json` власний формат. Команда `verum verify` не має загального прапорця `--json`.

### 10.3 LSP і Studio {#10-3-lsp}

`--lsp-mode` або `VERUM_LSP_MODE` вмикає виведення діагностики у форматі JSON по одному запису на рядок. `--export` та звичайні коди виходу діють і далі. Під час перевірки проєкту в режимі `--mode runtime` без порівняння CLI виводить звичайний текст та ігнорує `--budget` і `--export`.

Для перевірки окремого доведення [Studio](../tooling/studio.md) використовує `verum-source-replay`. Разом з окремим звітом CLI запишіть вибране оголошення та профіль.

## 11. Швидка таблиця усунення несправностей {#11-troubleshooting-quick-table}

| Симптом | Дія |
| --- | --- |
| Немає звіту | Перевірте каталог виведення, діагностику вихідного коду й режим LSP. |
| Неочікуваний успіх | Перевірте ім’я оголошення, наявність `no_obligations` і чи не порожній набір результатів. |
| Тривала перевірка | Відокремте час розв’язувача від аналізу й підготовки через `--profile-obligation`. |
| Немає сертифіката | Перегляньте запитаний формат і діагностику для коду `106`. |

## 12. Дивіться також {#12-see-also}

- [Поступова верифікація](./gradual-verification.md)
- [Довірене ядро](./trusted-kernel.md)
- [Маршрутизація SMT](./smt-routing.md)
- [Контрприклади](./counterexamples.md)
- [Інструментарій → CLI](../tooling/cli.md)
