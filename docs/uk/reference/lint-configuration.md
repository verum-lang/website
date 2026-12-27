---
sidebar_position: 11
title: Конфігурація лінтера
description: "Документація Verum: конфігурація лінтера."
locale: "uk"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/uk/docs/reference/lint-configuration"
---

# Конфігурація `[lint]` {#lint-configuration}

`verum lint` зчитує свою політику з блоку `[lint]` у файлі `verum.toml` або —
якщо ви хочете залишити маніфест чистим — з окремого файлу `.verum/lint.toml`.
Схема повторює структуру решти маніфесту (`[verify]`, `[linker]`, `[codegen]`),
тож вона одразу здаватиметься знайомою, якщо ви вже налаштовували будь-який
інший аспект Verum.

Головна відмінність від звичних лінтерів полягає в тому, що правила тут є
**мовно-свідомими (language-aware)** у спосіб, недосяжний для звичайного
обходу AST:

- **З урахуванням типів-уточнень** — правила читають форму предикатів
  (`Int{ x > 0 }`) і реагують на надлишкові чи відсутні обмеження.
- **З урахуванням повноважень** — правила `[lint.capability_policy]`
  налаштовуються для явних анотацій повноважень (примітка: `@cap(...)`
  наразі не зареєстрований у валідаторі атрибутів і видає `W0400`; див.
  [реєстр атрибутів](/uk/docs/reference/attribute-registry)).
- **З урахуванням контекстів** — конструкція `using [Database, Logger]`
  виступає повноцінним вхідним параметром правила.
- **З урахуванням рівнів CBGR** — кероване посилання `&` (~15 нс) на противагу
  `&checked` (0 нс) та `&unsafe` відображається в діагностиці, а правила
  бюджетів контролюють обмеження вартості на рівні модулів.

Наведений нижче довідник документує повну схему конфігурації `verum lint`.

## Швидкий старт {#quick-start}

Стандартні налаштування є раціональними — проєкт без блоку `[lint]`
використовує пресет `recommended`. Щоб змінити параметри:

```toml
# verum.toml
[lint]
extends = "recommended"           # або "minimal" | "strict" | "relaxed"

# налаштування рівня серйозності для окремих правил
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# параметри конкретних правил
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# перевизначення для окремих файлів
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

Ось і все. У наступних розділах описано кожен доступний параметр.

### Виконуваний приклад без зауважень лінтера {#runnable-lint-clean-example}

Збережіть наведений нижче файл і запустіть `verum lint` разом із `verum run`, щоб переконатися, що типи-уточнення, запозичені параметри та явні твердження бездоганно проходять пресети `recommended` і `strict`:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## Верхній рівень `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # базовий пресет (§ Пресети)
disabled = []                     # правила, які потрібно вимкнути (синонім: severity = "off")
denied   = ["deprecated-syntax"]  # правила, примусово переведені у рівень error
allowed  = []                     # приглушені правила (дієслова класу «allow»)
warned   = []                     # правила, примусово переведені у рівень warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Ключ | Тип | Типове значення | Призначення |
|------|-----|-----------------|-------------|
| `extends` | рядок | `"recommended"` | Вбудований пресет, від якого наслідуються налаштування. Див. [§ Пресети](#presets). |
| `disabled` | список рядків | `[]` | Правила, що вимикаються повністю. Має той самий ефект, що й `severity.<rule> = "off"`. |
| `denied` | список рядків | `[]` | Примусово встановлює рівень серйозності `error`. |
| `warned` | список рядків | `[]` | Примусово встановлює рівень серйозності `warn`. |
| `allowed` | список рядків | `[]` | Приглушення (синонім `disabled`; конвенція libtest). |
| `include` | список glob-шаблонів | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Файли, які обходить лінтер. |
| `exclude` | список glob-шаблонів | `["target/**", "vendor/**"]` | Виключається з `include`. |

## Рівень серйозності для окремих правил {#per-rule-severity}

Перевизначення стандартного рівня правила без його вимкнення:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # еквівалентно disabled = ["todo-in-code"]
```

Допустимі значення: `error | warn | info | hint | off`.

Перелік імен правил перевіряється під час завантаження — одруки виводяться як
`error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Налаштування окремих правил {#per-rule-configuration}

Параметри правил задаються в секціях `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # вимагати формат TODO

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*`, що не знаходить жодного збігу

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Кожне правило документує свої параметри у виводі `verum lint --explain <rule>`.
Невідомі ключі всередині секції відомого правила вважаються помилками.

## Перевизначення для окремих файлів {#per-file-overrides}

Зіставлення за glob-шаблоном (або підрядком) із відносним шляхом:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Кожне перевизначення приймає ті самі ключі, що й верхній рівень: `allow`,
`deny`, `warn`, `disable`, `include` (замінює батьківський), `exclude`.

## Профілі {#profiles}

Іменовані профілі вибираються через `verum lint --profile <name>` (або через
змінну середовища `VERUM_LINT_PROFILE`). Профілі типово наслідують основну
конфігурацію й можуть перевизначати будь-який ключ верхнього рівня:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Це дзеркально повторює `[verify.profiles.<name>]`.

## Архітектура та шарування {#architecture-layering}

Шарування та списки заборон перетворюють обмеження імпорту модулів на правила,
що контролюються механічно:

```toml
[lint.architecture]
strict_layering = true                 # помилка для будь-якого забороненого імпорту
report_metrics  = true                 # показувати підказки щодо fan-in / fan-out

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# з урахуванням напрямку: «X не може імпортувати з Y»
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Розв'язання: кожен `mount X.Y.Z` зіставляється з правилами шару файлу, що
здійснює імпорт, а також з усіма явними заборонами. Порушення виводяться як
спрацювання правила `architecture-violation`.

## Правила іменування {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # типи FFI відповідають зовнішній конвенції
```

Розпізнавані значення: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Нерозпізнані значення спричиняють помилку завантаження конфігурації.

## Унікальні блоки політик Verum {#verum-unique-policy-blocks}

Ці блоки — головна перевага лінтера: жодна інша мова не має таких налаштувань,
оскільки жодна інша мова не надає на рівні типів типи-уточнення, систему
контекстів, повноваження та багаторівневу модель пам'яті.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # публічні fn: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # параметри з уточненнями вимагають @verify
disallow_redundant_refinements    = true   # `Int{ true }` тощо
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Перспективний статус атрибута @cap(...)"}
Наведені нижче ключі схеми `[lint.capability_policy]` розбираються у `verum.toml`,
проте `@cap(...)` ще не зареєстрований у валідаторі атрибутів компілятора
(використання `@cap(...)` наразі видає `W0400`; див.
[Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ оголошення @cap
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Ключі `forbid`, `allow`, `forbid_all` повторюють явні списки у стилі VPN.
Розв'язання відбувається за пріоритетом glob-шаблонів секцій маніфесту
(перемагає більш конкретний шлях).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ потрібні &checked / &unsafe
```

Зчитується правилом `cbgr-budget-exceeded`. Якщо через `measurements` налаштовано
валідний файл профілю, лінтер порівнює зафіксоване значення `deref_ns_p99` із
бюджетом; інакше застосовується статична оцінка 15 нс на одне розіменування.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # public fn ⇒ потрібен @verify(...)
default_strategy_for_lint     = "fast"     # режим, який використовує auto-suggest
```

## Політика документування {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # трудомістко — вмикається вручну
example_must_compile      = true           # блоки /// @example повинні проходити `verum check`
```

## Політика стилю поза іменуванням {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Політика серйозності, виводу та виправлень {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # захист від одруків

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

Рівні `auto_fix`:

- `off` — ніколи не застосовувати, лише пропонувати у виводі.
- `safe-only` (типово) — застосовувати правила, для яких формально доведено,
  що вони не змінюють семантику (пробільні символи, надлишковий clone,
  перетворення glob-імпортів на явні).
- `all` — застосовувати кожне правило, що має поле `suggestion`. Може
  переформатувати код для читабельності; перегляньте diff.
- `manual` — записати unified diff у `target/lint/fixes.diff`, щоб
  користувач застосував його самостійно.

## Схеми виводу {#output-schemas}

Кожен `--format` формує стабільний задокументований потік — скрипти CI та
панелі моніторингу можуть розраховувати на незмінність формату в межах
патч-релізів.

### `--format human` — діагностика з підкресленням діапазонів {#format-human-span-underlined-diagnostics}

Формат, знайомий кожному розробнику Rust / Python / JS: код правила в дужках,
шлях до файлу після `--> `, проблемний рядок вихідного коду, підкреслення
символами `^` на колонці, на яку вказує проблема, і рядок допомоги, якщо
правило надає підказку. Для `Box::new(5)` діагностика алокації з'являється на
колонці 13. Друга діагностика вказує на розділювач `::` на колонці 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Довжина підкреслення `^` проходить уздовж ідентифікатороподібного токена,
починаючи з колонки, з обмеженням у 80 символів, щоб надто довгий рядок
ніколи не переповнював екран. Кольори ANSI додаються через наявний механізм
з підтримкою `--color`; встановлення `NO_COLOR=1` виводить ту саму діагностику
в монохромному вигляді — зручно для журналів CI, які вирізають ANSI-коди.

Цей формат рекомендований як типовий для читання людиною. Формат `pretty`
залишається доступним (і є типовим) для сумісності з
наявними скриптами, які розбирають його вивід.

### `--format json` — JSON з розділенням за рядками {#format-json-newline-delimited-json}

Один рядок на одне зауваження. Кожен рядок містить `schema_version`, щоб
споживач міг переконатися, що розуміє структуру перед розбором полів.
Додавання нових полів не порушує сумісності; перейменування або видалення
полів збільшує номер версії. Діагностику алокації нижче розгорнуто для зручності
читання.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Поле | Тип | Примітки |
|------|-----|----------|
| `event` | string | Завжди `"lint"` для рядків діагностики |
| `schema_version` | integer | `1` |
| `rule` | string | Назва правила у форматі kebab-case |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | Шлях відносно каталогу запуску |
| `line` | integer | Нумерація з 1 |
| `column` | integer | Нумерація з 1 |
| `message` | string | Зрозумілий людині підсумок |
| `fixable` | boolean | `true`, коли `--fix` вміє виправляти цю проблему |
| `suggestion` | string | Текст заміни / підказки. Присутнє, коли `fixable` має значення `true`; також може з'являтися в проблемах без автовиправлення як порада для ручного виправлення |
| `fix.edits` | array | Структуровані правки у стилі LSP, коли доступне автовиправлення. Присутнє лише для `fixable`-проблем, що мають точну заміну. Кожен елемент: `{start_line, start_column, end_line, end_column, new_text}`, усе з нумерацією з 1. Додавання цього поля не порушує сумісності — `schema_version` лишається 1; споживачі, які не розуміють `fix`, ігнорують його |

#### Потоковий режим і впорядкування {#streaming-ordering}

`--format json` працює в **потоковому режимі**, якщо запуск не використовує
ні `--baseline` (читання або `--write-baseline`), ні `--fix`. Діагностика
скидається в `stdout` одразу після завершення пофайлової фази для кожного
файлу, а міжфайлові знахідки виводяться наприкінці міжфайлової фази. Час до
першого байта скорочується від «затримки всього корпусу» до «затримки одного
файлу» — це корисно для споживачів у IDE / CI, які хочуть показувати перші
зауваження, поки решта файлів ще аналізуються.

Наслідок: **порядок не відсортований за файлами**. Потоковий порядок відповідає
завершенню робочих потоків, що є недетермінованим за паралелізму `rayon`.
Схемно-стабільним ідентифікатором діагностики є `(rule, file, line, column)` —
споживачі, яким потрібен відсортований список, мають відсортувати його постфактум
за цими ключами.

Коли діє будь-який із прапорців `--baseline` / `--write-baseline` / `--fix`,
виконавець переходить на непотоковий шлях: уся діагностика буферизується,
сортується, фільтрується й виводиться єдиним блоком. Схема та набір полів
ідентичні; змінюється лише порядок.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Один JSON-документ на запуск, що відповідає схемі OASIS SARIF 2.1.0.
Використовується GitHub Code Scanning, Azure DevOps та більшістю
агрегаторів статичного аналізу. Словник рівнів відображається так:

| Рівень Verum | Рівень SARIF |
|--------------|--------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (пропущено) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13`, за яким іде план `1..N` і по одному рядку `ok` /
`not ok` на кожну проблему. Помилки та попередження виводяться як `not ok`;
`info` та `hint` — як `ok ... # SKIP info`, щоб суворі споживачі TAP не
падали на неблокуючих зауваженнях. Кожен `not ok` містить діагностичний
YAML-блок із правилом, рівнем, файлом, рядком і колонкою.

### `--format github-actions` {#format-github-actions}

Один рядок анотації робочого процесу (workflow annotation) на проблему:
`::error file=path,line=N,col=M,title=<rule><message>`. Переноси рядків у
повідомленні кодуються як `%0A`, щоб багаторядкові повідомлення коректно
проходили крізь рядковий парсер анотацій GitHub.

## Атрибути у вихідному коді {#in-source-attributes}

Перевизначення для одного елемента без редагування `verum.toml`. Імена правил
у форматі kebab-case потрібно брати в лапки як рядкові літерали (без лапок
`unused-import` розбирається як віднімання `unused - import`):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

Параметр `reason = "..."` є обов'язковим, коли `require_allow_reason = true`
(типово у пресеті `strict`). Причина потрапляє до виводу `--format json`,
щоб рецензенти бачили, *чому* лінт було приглушено.

Область дії атрибута:

- на `fn` → охоплює діапазон вихідного коду функції
- на `type` → охоплює діапазон вихідного коду оголошення типу
- на `theorem`, `lemma`, `corollary` або `axiom` → охоплює діапазон вихідного коду цього оголошення
- на рівні модуля (файлу) → охоплює кожен рядок у файлі

## Застарівання правил і міграція {#rule-deprecations-migration}

Коли правило перейменовується (або планується до видалення), воно не
зникає миттєво — це зламало б кожну конфігурацію, що на нього посилається.
Натомість правило переходить у статус *Deprecated*: воно більше не видає
власної діагностики, але посилання на нього (`[lint.severity]`,
`@allow / @deny / @warn`, прапорці CLI) продовжують працювати протягом
одного мінорного релізу та виводять підказку із вказівкою на заміну.

Цикл застарівання:

1. **Позначення застарілим.** Правило переноситься до допоміжної карти
   `DEPRECATED_RULES` із полями `since: "<version>"` та `replacement: Some(...)`.
   `--list-rules` позначає його так: `[DEPRECATED — use new-name]`.
2. **Перехідний період в один реліз.** Протягом цього вікна працюють обидві
   назви; приглушення для старої назви все ще застосовуються до спрацювань нової.
3. **Видалення.** Наступний мінорний реліз прибирає запис і з каталогу, і з
   карти застарілих правил. Конфігурації, що досі посилаються на стару назву,
   не проходять `--validate-config`.

Список застарілих правил залишається порожнім, доки правила не будуть
перейменовані або виведені з експлуатації через цей процес застарівання.

## Групи правил лінтера {#lint-groups}

Параметр `extends` приймає чотири вбудовані пресети *та* дескриптори
`verum::<group>` для додаткових сімейств правил. Використовуйте групу, коли
потрібно увімкнути іменований набір правил, не перераховуючи кожну назву
в `[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Доступні групи:

| Група | Склад |
|-------|-------|
| `verum::correctness` | усі правила рівня `error`. Мінімально необхідний бар'єр, що відловлює реальні помилки. |
| `verum::strict` | усі правила безпеки та верифікації, а також усі правила рівня `error`. Рівень CI. |
| `verum::pedantic` | усі правила рівня `hint`. Режим рефакторингу кодової бази. |
| `verum::nursery` | експериментальні правила (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Типово вимкнені в усіх інших пресетах. |
| `verum::deprecated` | правила, заплановані до видалення; група порожня, коли немає застарілих правил. |

Запустіть `verum lint --list-groups`, щоб вивести кожну групу з її поточним
переліком правил — першоджерелом є реєстр, тож ця команда завжди узгоджена з
тим, що реально застосовує бінарний файл.

## Власні правила {#custom-rules}

Два різновиди: **regex**-правила (текстове сканування — швидке, нечітке,
зручне для перевірки рядкових домовленостей на кшталт форматів TODO) та
**AST-шаблонні** правила (на основі AST, значно точніші — вони обходять
розібраний модуль, тож не можуть спрацювати на підрядках усередині рядкових
літералів чи коментарів). Правило задає рівно одне з полів: `pattern` або
`[lint.custom.ast_match]`.

### Регулярні вирази (regex) {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # заміна для автовиправлення (необов'язково)
```

### Правила на основі AST-шаблонів {#ast-pattern-rules}

```toml
# 1. Зіставлення виклику методу: будь-який виклик `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Зіставлення вільного виклику: адресат через крапковий шлях.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Зіставлення атрибута: будь-який елемент із цим @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Зіставлення unsafe-блоку: будь-який блок `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Чотири значення `kind` вичерпно покривають форми AST, потрібні більшості
команд — виклики методів, вільні виклики, перевірки атрибутів і блоки
`unsafe`. Кожне правило обходить розібраний модуль через `verum_ast.Visitor`
і видає діагностику під своїм `name`, тож ті самі `[lint.severity]`,
пофайлові перевизначення, атрибути `@allow(...)` і фільтр `--severity`, які
використовують вбудовані правила, однаково застосовуються до правил користувача.

| Поле | Обов'язковість | Призначення |
|------|----------------|-------------|
| `name` | так | назва правила (kebab-case, без конфліктів зі вбудованими) |
| `pattern` | одне з pattern / ast_match | регулярний вираз у стилі PCRE |
| `ast_match.kind` | одне з pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | для `method_call` | ім'я методу (напр., `"unwrap"`); порожнє значення збігається з будь-яким методом |
| `ast_match.path` | для `call` | крапковий шлях функції, що викликається (напр., `"core.unsafe.from_raw"`); порожнє значення збігається з будь-яким вільним викликом |
| `ast_match.name` | для `attribute` | назва атрибута без `@` (напр., `"deprecated"`) |
| `message` / `description` | так | текст, що відображається |
| `level` / `severity` | ні | `error \| warn \| info \| hint`; типово `warn` |
| `paths` | ні | glob-шаблони включення |
| `exclude` | ні | glob-шаблони виключення |
| `suggestion` | ні | текст заміни для `--fix` (лише для regex-правил) |

## Пресети {#presets}

Вбудовані значення `extends`. Кожен пресет заповнює карту серйозності згідно
з наведеною нижче таблицею; явні записи `[lint.severity]` завжди мають пріоритет
над вибором пресета, тож `extends = "strict"` разом із
`severity.deprecated-syntax = "warn"` зберігає суворість скрізь, окрім цього
одного правила.

| Пресет | Поведінка |
|--------|-----------|
| `minimal` | Лише правила рівня `Error` залишаються на рівні `error`; усе інше отримує `Off`. Зручно при перенесенні застарілого коду на Verum без лавини попереджень. |
| `recommended` *(типово)* | Кожне правило зберігає свій вбудований рівень. Стандартна поведінка за відсутності пресета. |
| `strict` | Кожна помилка лишається помилкою; попередження категорій **Safety** та **Verification** *підвищуються до помилок*; усе інше зберігає свій рівень. Рівень CI. |
| `relaxed` | Помилки лишаються помилками; `warn` → `info`; `info` → `hint`. Зручно як «режим підказок» виключно для IDE без зриву збірки. |

Таблиця нижче показує, як пресети впливають на поширені правила. Повний
каталог виводиться командою `verum lint --list-rules`.

| Правило | категорія | типово | minimal | recommended | strict | relaxed |
|---------|-----------|--------|---------|-------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Реалізація: див. `LintPreset.level_for` у модулі `lint`.

## Стек пріоритетів {#precedence-stack}

Коли `verum lint` визначає ефективний рівень серйозності для `(rule, file,
item)`, він застосовує правила в такому порядку — спершу найвищий пріоритет:

1. **Атрибути у вихідному коді** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` на елементі або в охоплювальному файлі (перемагає найменший
   діапазон рядків, що збігся). `@allow` відкидає відповідну діагностику ще до
   пошуку рівня серйозності в конфігурації; `@deny` і `@warn` задають рівень
   діагностики для елемента, якщо його не перевизначає запис конфігурації файлу
   чи правила.
2. **Активний профіль** — вибраний через `--profile <name>` або
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), об'єднаний поверх
   базової конфігурації.
3. **Пофайлове перевизначення** — `[lint.per_file_overrides]` (перемагає
   найдовший glob-шаблон, що збігся).
4. **Рівень серйозності правила** — `[lint.severity]`.
5. **Списки allow / deny / warn / disable** — верхній рівень `[lint]`
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Базовий пресет або група (`extends`)** — `recommended` / `strict` /
   `minimal` / `relaxed` або `verum::<group>`.
7. **Вбудований рівень за замовчуванням** — власний рівень правила.

Порожні або незадані записи пропускаються далі. Явне `off` (або `allow` /
`disable`) приглушує правило на цьому рівні. Після визначення рівня серйозності
для окремих правил застосовуються параметри запуску CLI: `--severity <level>`
фільтрує вивід до діагностики на цьому порозі чи вище, `--baseline` приглушує
зафіксовані в базовій лінії зауваження, а `--deny-warnings` / `--max-warnings <N>`
керують кодом виходу.

## Інтерфейс CLI {#cli-surface}

Окрім `--fix` та `--deny-warnings`:

```bash
verum lint --profile ci                  # активний профіль
verum lint --explain unused-import       # документація та приклади для правила
verum lint --list-rules                  # усі відомі правила + категорії
verum lint --list-groups                 # усі групи лінтів + правила-учасники
verum lint --validate-config             # лише валідація конфігу, вихід 0 / не-0
verum lint --since origin/main           # лише файли, змінені відносно ref
verum lint --new-only-since origin/main  # лише нові проблеми, внесені відносно ref
verum lint --severity error              # повідомляти від цього рівня і вище
verum lint --format human                # зрозумілий людині вивід із підкресленням
verum lint --format sarif > x.sarif      # машинозчитуваний формат
verum lint --format github-actions       # анотації ::warning file=…::msg
verum lint --max-warnings 50             # помилка, якщо попереджень більше за бюджет
verum lint --no-cache                    # обійти пофайловий кеш дайджестів
verum lint --clean-cache                 # очистити target/lint-cache/ і вийти
verum lint --watch                       # стежити за змінами, перезапуск при збереженні
verum lint --threads 4                   # кількість потоків (0 = послідовно)
```

`verum lint` **не** приймає прапорців `-D`, `-W`, `-A` чи `-F` — ці прапорці
належать до `verum build` для лінтів збирання компілятора (таких як
`missing_intrinsic`, `missing_docs`, `missing_param_docs` і `doc_integrity`).
Щоб налаштувати окремі правила `verum lint`, використовуйте `[lint.severity]`,
`[lint.per_file_overrides]`, `[lint.profiles.*]` або атрибути
`@allow` / `@deny` / `@warn` у вихідному коді.

### Бюджет `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Завершує запуск із помилкою, якщо видано понад N попереджень (після всіх
фільтрів — `severity_map`, пофайлових перевизначень, `--severity`, baseline,
`@allow`). Помилки завжди призводять до збою незалежно від N — бюджет
стосується лише категорії попереджень.

| Виклик | Ефект |
|--------|-------|
| `--max-warnings 0` | Будь-яке попередження спричиняє збій. Еквівалентно `--deny-warnings`. |
| `--max-warnings 50` | Успіх, поки попереджень ≤ 50; збій, коли > 50. |
| (опущено) | Без обмеження. Застосовується семантика `--deny-warnings`, якщо її вказано. |

Типовий бар'єр CI під час поступового очищення коду:

```bash
verum lint --severity warn --max-warnings 50
```

У міру того як команда виправляє попередження, бюджет зменшують. Збірка
падає в ту ж мить, коли хтось додає 51-ше попередження, тож планка ніколи
не рухається назад.

## Валідація {#validation}

Помилки конфігурації мають бути інформативними. Завантажувач перевіряє по
черзі:

1. **Схема** — кожен ключ розпізнано; невідомі ключі видають
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Ім'я правила** — кожне згадане правило має бути відомим. Одруки
   супроводжуються підказками.
3. **Діапазони порогів** — від'ємні або позадіапазонні значення відхиляються.
4. **Цикли профілів** — цикли `extends` між профілями виявляються з
   трасуванням циклу.
5. **Посилання на шари** — заборони, що посилаються на неоголошені шари,
   видають попередження.

`verum lint --validate-config` запускає лише валідатор. Код виходу дорівнює
0 / не-0 — зручно використовувати в хуках pre-commit і CI.

## Приклади конфігурацій {#sample-configs}

### Невелика бібліотека — мінімум церемоній {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Продакшн-застосунок — суворий режим {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # гарячі шляхи мають бути підвищені за рівнем

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Дослідницька кодова база — лише підказки в IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Див. також {#see-also}

- **[Довідник → Команди CLI → verum lint](/uk/docs/reference/cli-commands#verum-lint)** — усі прапорці.
- **[Довідник → verum.toml](/uk/docs/reference/verum-toml)** — повна схема маніфесту.
- **[Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Інструментарій → CLI](/uk/docs/tooling/cli)** — стисла шпаргалка.
