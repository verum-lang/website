---
sidebar_position: 36
title: "Рецепти для лінтера"
description: "Документація Verum: рецепти для лінтера."
locale: "uk"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/uk/docs/cookbook/linter-recipes"
---

# Рецепти для лінтера {#linter-recipes}

Готові до копіювання фрагменти для інтеграції `verum lint` у
повсякденний процес розроблення. Схему `[lint]` дивіться в розділі
**[Довідник → Конфігурація лінтера](/uk/docs/reference/lint-configuration)**;
семантику окремих правил дивіться в розділі
**[Довідник → Правила лінтера](/uk/docs/reference/lint-rules)**.

## Швидкий старт {#quick-start}

Почніть із чистого щодо лінтера модуля Verum, який використовує явні уточнення,
вичерпні гілки та не містить невикористаних прив'язок, перш ніж запускати `verum lint`:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Локальна перевірка «що зламано просто зараз» {#local-what-s-broken-right-now}

```bash
verum lint                        # запуск усіх вбудованих правил із серйозністю за замовчуванням
verum lint --format human         # з підкресленням діапазонів, кольором, у зручному для людини форматі
verum lint --format json | jq .   # NDJSON для оперативного аналізу
verum lint --explain todo-in-code # повна документація одного правила
verum lint --explain todo-in-code --open  # відкрити сторінку документації у браузері
verum lint --list-rules           # усі правила, які знає бінарний файл
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # повторний лінтинг при збереженні (затримка 300 мс)
```

Формат `--format human` знайомий користувачам rust / clippy / ruff — код
правила у квадратних дужках, шлях до файлу з `--> `, підкреслений
символом `^` рядок вихідного коду та підказка щодо виправлення. Задайте
`NO_COLOR=1` у логах CI.

## Поступове впровадження суворого режиму з базовою лінією — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Увімкнення суворішого пресета лінтера на кодовій базі, де вже є 200
попереджень, — класична проблема з категорії *«гарна ідея, яка ніколи
не реалізується»*. Прапорець `--write-baseline` зберігає знімок поточного
стану в JSON-файл, що комітиться в репозиторій; наступні запуски
завершуватимуться помилкою лише на проблемах, яких *немає* у базовій лінії.

```bash
# 1. Зберегти знімок поточних N проблем. Закомітити файл.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. Відтепер CI завершується помилкою лише на НОВИХ проблемах.
#    Наявні 200 попереджень приглушені, доки команда до них не дійде.
verum lint --severity warn --max-warnings 0
```

Коли хтось виправляє старе попередження, правило більше не спрацьовує,
тож наступний запуск `--write-baseline` прибирає його з базової лінії
(записи, які не з’являються під час поточного запуску, очищаються автоматично).

Політика зіставлення:
- `(rule, file, message_hash)` мають збігатися точно.
- Позиція рядка може зміщуватися в межах ±5 — перенесення коментаря TODO
  на три рядки нижче не знімає придушення. За межами ±5 проблема
  вважається новим спрацьовуванням.

Прапорці CLI:

| Прапорець | Дія |
|-----------|-----|
| `--baseline FILE` | Зчитувати придушення з файлу FILE (за замовчуванням `.verum/lint-baseline.json`, якщо він існує). |
| `--no-baseline` | Вимкнути пошук у базовій лінії для цього запуску. |
| `--write-baseline` | Зберегти знімок набору проблем поточного запуску до файлу FILE; завершити з кодом 0 навіть за наявності проблем. |

Шлях до базової лінії за замовчуванням визначається автоматично — якщо
`.verum/lint-baseline.json` існує, він використовується без жодного
прапорця. Тож `verum lint` після ініціалізації базової лінії одразу робить
те, що потрібно.

## Pre-commit хук {#pre-commit-hook}

Швидкий шлях — одна команда, без копіювання:

```bash
verum hooks install
```

Вона записує `.git/hooks/pre-commit`, який запускає
`verum lint --since HEAD --severity error` та `verum fmt --check`.
Скрипт містить заголовок-маркер, тож `verum hooks uninstall` видаляє лише
хуки, створені нами — написаний вручну хук ніколи не буде тихо
перезаписаний.

```bash
verum hooks status      # чи встановлено хук? чи наш він?
verum hooks install --force   # перезаписати наявний хук
verum hooks uninstall   # видалити (лише якщо належить нам)
```

Коли вам потрібен власний хук (додаткові перевірки, специфічні для
проєкту критерії допуску), ось ручний рецепт:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Швидкий вихід із кодом 0, якщо жоден .vr-файл не змінився
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Валідація схеми — швидке падіння при некоректному verum.toml
verum lint --validate-config

# 2. Запуск лінтера лише на рівні error — попередження / info не
#    блокують коміти, але відображаються в редакторі.
verum lint --severity error

# 3. Необов'язково: бюджет попереджень для поступового очищення
verum lint --severity warn --max-warnings 50
```

Збережіть як `.git/hooks/pre-commit` і виконайте `chmod +x`.

## Закріплення проєкту на режимі «strict» {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Дозволити невеликий набір винятків для відомих патернів.
[lint.severity]
todo-in-code = "warn"        # не валити CI через TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` підвищує кожне попередження з категорій Safety /
Verification до помилки. Перевизначення робить винятки для `tests/` і
`benches/`, щоб патерни, притаманні лише тестам, не ламали збірку.

## Звітування про проблеми лише в межах PR {#pr-only-issue-reporting}

`--since GIT_REF` перевіряє лише файли, змінені з моменту REF, але
повідомляє про *всі* проблеми в цих файлах — уже наявні проблеми також
потрапляють у звіт. Для воріт *«тримати цей PR чистим»* зазвичай потрібні
лише НОВІ проблеми, внесені дифом. Саме це робить `--new-only-since`:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Як це працює:

1. Лінтить HEAD (гілку PR) → множина A.
2. Створює `git worktree add --detach <REF>` у тимчасовому каталозі, лінтить
   її → множина B.
3. Повідомляє A − B (зіставляючи за правилом, файлом, рядком і хешем повідомлення).
4. Прибирає робоче дерево (worktree).

Підхід із worktree означає, що індекс / область підготовки користувача
ніколи не зачіпаються, а паралельне редагування в живому дереві не може
змінити результат посеред запуску. Взаємовиключний із `--since`.

## Ворота CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` виводить анотації `::error file=…,line=N,col=M,title=<rule>::<msg>`,
які з’являються *вбудовано на дифі PR* в інтерфейсі GitHub — додатковий
крок репортера не потрібен.

## Ворота CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Комплексний рецепт для CI (продакшн) {#comprehensive-ci-recipe-production}

Цей конвеєр поєднує всі стабільні прапорці у рекомендованому порядку
для серйозного продакшн-CI:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Що дає вам кожен крок:

- **validate-config** — швидке падіння на некоректному `verum.toml`. Дешево.
- **--new-only-since** — падіння PR лише на НОВИХ проблемах, щоб
  базова лінія старого шуму не блокувала кожну зміну.
- **--max-warnings + --baseline** — перевірка всього корпусу після воріт
  PR. Базова лінія приглушує старі 200 попереджень; бюджет не дає команді
  додавати нові.
- **Завантаження SARIF** — виконується навіть у разі збою (`if: always()`),
  щоб GitHub Code Scanning отримував звіт незалежно від результату збірки.

## Міграція застарілої кодової бази {#migrating-a-legacy-codebase}

Крок 1 — почніть із `minimal`, щоб проявлялися лише жорсткі помилки:

```toml
[lint]
extends = "minimal"
```

Крок 2 — вмикайте правила по одному:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # додайте, коли будете готові виправляти імпорти
deprecated-syntax     = "error"       # уже було error у minimal
empty-refinement-bound = "error"      # керується AST, нуль хибних спрацьовувань
```

Крок 3 — коли кодову базу буде очищено, перейдіть на `recommended`:

```toml
[lint]
extends = "recommended"
```

## Автоматичне виправлення простих проблем {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # застосувати підказки для кожного правила з автовиправленням
verum lint --fix && git diff      # переглянути результат
```

Наприклад, `--fix` може замінити `Vec<T>` на `List<T>`. Для виклику в
стилі Rust `Box::new(x)` діагностика `deprecated-syntax` пропонує ручну
заміну `Heap.new(x)`.

## Придушення окремої проблеми {#suppressing-one-issue}

Використовуйте `@allow / @deny / @warn` у вихідному коді для локальних
випадків — коли придушення належить *самому коду*, який воно пояснює,
а не далекому файлу конфігурації:

```verum
@allow("unused-import", reason = "потрібно, щоб макрос derive бачив його")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Першим аргументом є **рядковий літерал** (назви правил використовують
kebab-case, який не розбирається як ідентифікатор Verum). Областю дії
придушення є діапазон коду елемента; при перекритті перемагає
найспецифічніший (найменший) збіг; атрибути в коді завжди мають пріоритет
над `[lint.severity]` і прапорцями CLI. Дивіться
**[Довідник → Реєстр атрибутів → Придушення лінтера](/uk/docs/reference/attribute-registry#lint-suppression-promotion)**.

Також можна придушити правило на глобальному рівні через конфігурацію:

```toml
[lint.severity]
unused-import = "off"       # глобально
```

…або для окремих файлів, коли шум зосереджений у відомому наборі шляхів
(застарілі модулі, згенерований клейовий код, інтеграційні тести):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Glob-патерни розуміють `**`, `**/`, `/**`, `*` (один сегмент) і загальний
підрядковий `*`. Якщо одному файлу відповідає кілька патернів, перемагає
найспецифічніший (найдовший).

## Виявлення пасток типів-уточнень {#catching-refinement-type-traps}

Два правила, керовані AST, знаходять помилки, яких не бачить жоден інший
лінтер:

```verum
type Always is Int{ true };                  // підказка: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // ПОМИЛКА: empty-refinement-bound
//                                              межа `101..=49` порожня
```

`Empty` неможливо сконструювати — кожен виклик, який вважав, що має
значення типу `Empty`, є мертвим кодом. Виявити це під час лінтингу
значно дешевше, ніж під час виконання.

## Створення локального AST-правила для проєкту {#author-a-project-local-ast-rule}

Хочете заборонити `.unwrap()` у продакшн-коді без написання проходу на
Rust? `[lint.custom.ast_match]` описує форму AST декларативно:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "використовуйте `?` або `expect(\"why\")` замість unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Інші форми, доступні «з коробки»:

```toml
# Заборонити кожен прямий виклик `panic(...)`.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panic мають бути за передумовою, перевіреною типом-уточненням"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Виявляти кожен елемент із `@deprecated` — корисно перед випуском релізу.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "елементи з @deprecated потрібно видалити перед релізом"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Заборонити кожен блок `unsafe { ... }` у шарі застосунку.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe зарезервовано для рантайму / FFI-мостів"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Правила на основі AST-патернів є суворо точнішими за regex-правила — вони
обходять розібраний модуль через `verum_ast::visitor::Visitor`, тож не спрацюють на
тексті всередині рядкових літералів чи коментарів. Зауважте, що `paths` та
`exclude` у `[[lint.custom]]` зіставляють буквальні підрядки шляху (як-от
`"src/"` чи `"src/legacy/"`), на відміну від `[lint.per_file_overrides]`, де
використовуються glob-патерни. Користувацькі правила беруть участь у
`[lint.severity]`, пофайлових перевизначеннях і `@allow(...)` точно так
само, як вбудовані правила.

## Програмне читання виводу лінтера {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # кількість помилок
```

Схема є стабільною між релізами — дивіться розділ
[конфігурація лінтера § формати виводу](/uk/docs/reference/lint-configuration#severity-output-fix-policy).

## Дивіться також {#see-also}

- **[Довідник → Конфігурація лінтера](/uk/docs/reference/lint-configuration)** — повна схема.
- **[Довідник → Правила лінтера](/uk/docs/reference/lint-rules)** — кожне правило + приклад.
- **[Архітектура → Рушій лінтера](/uk/docs/architecture/lint-engine)** — внутрішня будова (текстове сканування + AST).
- **[Інструментарій → CLI](/uk/docs/tooling/cli)** — короткий довідник із `verum lint`.
