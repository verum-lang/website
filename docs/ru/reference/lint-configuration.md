---
sidebar_position: 11
title: Конфигурация линтера
description: "Документация Verum: Конфигурация линтера."
locale: "ru"
canonicalId: "reference/lint-configuration"
canonicalSha256: "a2fb7a680f9c3c5e"
slug: "/ru/docs/reference/lint-configuration"
---

# Конфигурация `[lint]` {#lint-configuration}

`verum lint` считывает свою политику из блока `[lint]` в файле `verum.toml`,
либо — если вы предпочитаете сохранять манифест чистым — из отдельного файла
`.verum/lint.toml`. Схема повторяет структуру остальных секций манифеста
(`[verify]`, `[linker]`, `[codegen]`), поэтому работать с ней сразу привычно,
если вы уже настраивали что-либо ещё в Verum.

Отличие этого линтера от привычных вам инструментов в том, что его правила
**учитывают семантику языка** на уровне, недоступном обычному обходу AST:

- **Учёт типов-уточнений** — правила умеют читать форму предикатов
  (`Int{ x > 0 }`) и реагировать на избыточные или отсутствующие ограничения.
- **Учёт способностей** — правила `[lint.capability_policy]` настраиваются для
  явных аннотаций способностей (примечание: атрибут `@cap(...)` в настоящее время
  не зарегистрирован в валидаторе атрибутов и выдаёт `W0400`; см.
  [реестр атрибутов](/ru/docs/reference/attribute-registry)).
- **Учёт контекстов** — конструкция `using [Database, Logger]` является
  полноправным входным параметром правил.
- **Учёт уровней CBGR** — управляемые ссылки `&` (~15 нс) vs `&checked` (0 нс)
  vs `&unsafe` отображаются в диагностиках, а правила бюджетов
  обеспечивают соблюдение предельных затрат на уровне модуля.

В приведённом ниже справочнике документирована полная схема конфигурации `verum lint`.

## Быстрый старт {#quick-start}

Значения по умолчанию разумны — проект без блока `[lint]` использует пресет
`recommended`. Для настройки добавьте:

```toml
# verum.toml
[lint]
extends = "recommended"           # или "minimal" | "strict" | "relaxed"

# настройка уровня серьёзности для отдельных правил
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# параметры конкретных правил
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# переопределения для отдельных файлов
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

На этом всё. В следующих разделах показаны все доступные параметры.

### Запускаемый пример без предупреждений линтера {#runnable-lint-clean-example}

Сохраните следующий файл и запустите `verum lint` вместе с `verum run`, чтобы убедиться, что типы-уточнения, заимствованные параметры и явные утверждения проходят пресеты `recommended` и `strict` без предупреждений:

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

## Верхний уровень `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # базовый пресет (§ Пресеты)
disabled = []                     # отключаемые правила (синоним: severity = "off")
denied   = ["deprecated-syntax"]  # правила, принудительно переводимые в error
allowed  = []                     # заглушаемые правила (глаголы класса "allow")
warned   = []                     # правила, принудительно переводимые в warn
```

| Ключ | Тип | По умолчанию | Назначение |
|------|-----|--------------|------------|
| `extends` | string | `"recommended"` | Встроенный пресет для наследования. См. [§ Пресеты](#presets). |
| `disabled` | list of strings | `[]` | Правила, которые нужно полностью отключить. Тот же эффект, что `severity.<rule> = "off"`. |
| `denied` | list of strings | `[]` | Принудительно задаёт уровень `error`. |
| `warned` | list of strings | `[]` | Принудительно задаёт уровень `warn`. |
| `allowed` | list of strings | `[]` | Заглушает правило (синоним `disabled`; соглашение из libtest). |

## Серьёзность для каждого правила {#per-rule-severity}

Переопределяет уровень правила по умолчанию без его отключения:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # эквивалентно disabled = ["todo-in-code"]
```

Допустимые значения: `error | warn | info | hint | off`.

Запустите `verum lint --validate-config`, чтобы проверить упомянутые имена правил,
пресеты/группы `extends` и булевы параметры политики документации.

## Конфигурация отдельных правил {#per-rule-configuration}

Таблицы конфигурации конкретных правил располагаются в секции `[lint.rules.<rule_name>]`.
В настоящее время движок считывает три таблицы конфигурации отдельных правил:

```toml
[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.rules.documentation-policy]
public_must_have_doc = true
```

`LintConfig::rule_config` десериализует таблицы отдельных правил в мягком режиме с
использованием значений по умолчанию `serde::Deserialize`; неизвестные ключи внутри
таблицы правила игнорируются, а не отклоняются.

## Переопределения по файлам {#per-file-overrides}

Сопоставление по glob-шаблону (или подстроке) с относительным путём:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Каждое переопределение принимает ключи `allow`, `deny`, `warn` и `disable`.

## Профили {#profiles}

Именованные профили выбираются с помощью `verum lint --profile <name>` (или
переменной окружения `VERUM_LINT_PROFILE`). Профили наследуют базовые настройки по умолчанию и
переопределяют `extends`, списки серьёзности и уровни серьёзности отдельных правил:

```toml
[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]

[lint.profiles.dev]
extends = "recommended"

[lint.profiles.legacy]
extends  = "relaxed"
disabled = ["public-must-have-doc"]
```

Эта структура повторяет `[verify.profiles.<name>]`. Передавайте флаги CLI, такие как
`--deny-warnings` или `--format sarif`, при запуске `verum lint` в CI.

## Архитектура и слои {#architecture-layering}

Слои и списки запретов превращают ограничения на импорт модулей в
механически проверяемые правила:

```toml
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# с учётом направления: "X не может импортировать из Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Разрешение: каждый `mount X.Y.Z` проверяется по правилам слоя
импортирующего файла, а также по явным запретам. Нарушения отображаются как
срабатывания правила `architecture-violation`.

## Соглашения об именовании {#naming-conventions}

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
type = ["I32", "F64"]                  # типы FFI следуют внешним соглашениям
```

Распознаваемые значения: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Нераспознанные значения вызывают ошибку при загрузке конфигурации.

## Уникальные для Verum блоки политик {#verum-unique-policy-blocks}

Эти блоки — главная особенность линтера: ни один другой язык не имеет
их, потому что ни один другой язык не раскрывает типы-уточнения, систему
контекстов, способности и уровневую модель памяти на уровне типов.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # публичные функции: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # параметры с уточнениями требуют @verify
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Перспективный статус атрибута @cap(...)"}
Приведённые ниже ключи схемы `[lint.capability_policy]` разбираются в `verum.toml`,
но атрибут `@cap(...)` пока не зарегистрирован в валидаторе атрибутов компилятора
(использование `@cap(...)` сейчас выдаёт `W0400`; см.
[Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ объявление @cap
require_cap_for_ffi      = true
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Ключи `forbid`, `allow`, `forbid_all` повторяют привычные явные списки
доступа. Разрешение следует приоритету glob-шаблонов секций манифеста (более
конкретный путь побеждает).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ требуются &checked / &unsafe
```

Считывается правилом `cbgr-budget-exceeded`. Когда через `measurements`
настроен корректный файл профиля, линтер сравнивает записанное значение
`deref_ns_p99` с бюджетом; в противном случае он откатывается к статической
оценке в 15 нс на одно разыменование.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # публичная fn ⇒ требуется @verify(...)
```

## Политика документации {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
```

## Политика стиля помимо именования {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
```

## Политика серьёзности / вывода / исправлений {#severity-output-fix-policy}

Формат вывода, применение автоматических исправлений, пороги серьёзности и
превращение предупреждений в ошибки управляются флагами CLI команды `verum lint`,
а не отдельными таблицами манифеста `[lint.policy]` или `[lint.output]`:

- `--fix` — применить автоматические исправления для правил, предоставляющих структурированные правки.
- `--format pretty|human|json|sarif|github-actions|tap` — выбрать формат вывода.
- `--severity error|warn|info|hint` — минимальный уровень отображаемой серьёзности.
- `--deny-warnings` / `--max-warnings <N>` — завершать сборку CI ошибкой при наличии предупреждений.
- `--color auto|always|never` (или `NO_COLOR=1`) — управлять цветным выводом в терминале.

## Схемы вывода {#output-schemas}

Каждый формат `--format` порождает стабильный, документированный поток — CI-скрипты
и дашборды могут полагаться на неизменность структуры между
патч-релизами.

### `--format human` — диагностики с подчёркиванием фрагментов {#format-human-span-underlined-diagnostics}

Формат, знакомый каждому разработчику на Rust / Python / JS: код правила
в квадратных скобках, путь к файлу с `--> `, проблемная строка исходного кода,
подчёркивание символом `^` в столбце, на который указывает проблема, и строка справки,
если правило предлагает исправление. Для `Box::new(5)` диагностика аллокации
появляется в столбце 13. Вторая диагностика указывает на разделитель `::` в столбце 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Длина подчёркивания `^` проходит по токену, похожему на идентификатор, начиная со
столбца, и ограничена 80 символами, чтобы слишком длинная строка никогда не
заполняла экран. ANSI-цвета добавляются через существующий путь, учитывающий
`--color`; установка `NO_COLOR=1` даёт ту же
диагностику в монохромном виде — удобно для логов CI, очищающих ANSI.

Этот формат является рекомендуемым по умолчанию для чтения человеком. Формат
`pretty` остаётся доступным (и используется по умолчанию)
для совместимости с существующими скриптами, разбирающими его вывод.

### `--format json` — JSON с разделителем новой строки {#format-json-newline-delimited-json}

Одна проблема на строку. Каждая строка содержит `schema_version`, чтобы
потребитель мог убедиться, что понимает формат, до разбора полей.
Добавление новых полей не ломает совместимость; переименование или удаление полей
увеличивает номер версии. Диагностика аллокации ниже отформатирована для удобства чтения.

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

| Поле | Тип | Примечания |
|------|-----|------------|
| `event` | string | Всегда `"lint"` для строк диагностики |
| `schema_version` | integer | `1` |
| `rule` | string | Имя правила в kebab-case |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | Путь относительно каталога запуска |
| `line` | integer | Нумерация с 1 |
| `column` | integer | Нумерация с 1 |
| `message` | string | Человекочитаемое описание |
| `fixable` | boolean | `true`, когда `--fix` умеет исправлять эту проблему |
| `suggestion` | string | Текст замены / подсказки. Присутствует, когда `fixable` равно `true`; может также появляться у неисправляемых автоматически проблем как подсказка для ручного действия |
| `fix.edits` | array | Структурированные правки в стиле LSP, когда доступно автоисправление. Присутствует только у `fixable`-проблем с точной заменой. Каждый элемент: `{start_line, start_column, end_line, end_column, new_text}`, вся нумерация с 1. Добавление этого поля не ломает совместимость — `schema_version` остаётся равным 1; потребители, не понимающие `fix`, игнорируют его |

#### Потоковый режим и упорядочивание {#streaming-ordering}

`--format json` работает в **потоковом режиме**, когда при запуске не используются
ни `--baseline` (чтение или `--write-baseline`), ни `--fix`.
Диагностики сбрасываются в stdout по мере завершения пофайловой фазы для каждого файла,
а кросс-файловые находки выводятся в конце кросс-файловой фазы. Время до первого байта
сокращается с «задержки всего корпуса» до «задержки одного файла» — это удобно для
потребителей в IDE и CI, которые хотят отображать первые проблемы, пока остальные
файлы ещё анализируются.

Следствие: **порядок не отсортирован по файлам**. Порядок в потоковом режиме
соответствует завершению рабочих потоков, что недетерминировано при
параллелизме rayon. Стабильным относительно схемы идентификатором диагностики является
`(rule, file, line, column)` — потребители, которым нужен отсортированный список,
должны выполнять сортировку постфактум по этим ключам.

Когда задействован любой из флагов `--baseline` / `--write-baseline` / `--fix`,
исполнитель переключается на непотоковый путь: все диагностики буферизуются,
сортируются, фильтруются и выводятся единым блоком. Схема и набор полей идентичны;
меняется только порядок.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Один JSON-документ на запуск, соответствующий схеме OASIS SARIF 2.1.0.
Используется в GitHub Code Scanning, Azure DevOps и большинстве
агрегаторов статического анализа. Словарь уровней отображается следующим образом:

| Уровень Verum | Уровень SARIF |
|---------------|---------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (опущено) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13`, за которым следует план `1..N` и по одной строке `ok` /
`not ok` на каждую проблему. Ошибки и предупреждения выводят `not ok`; info
и hint выводят `ok ... # SKIP info`, чтобы строгие потребители TAP не
завершались сбоем на неблокирующих сообщениях. Каждая строка `not ok` содержит
блок диагностики YAML с правилом, уровнем, файлом, строкой и столбцом.

### `--format github-actions` {#format-github-actions}

По одной строке аннотации рабочего процесса на проблему:
`::error file=path,line=N,col=M,title=<rule><message>`. Переводы строк
в сообщении кодируются как `%0A`, чтобы многострочные сообщения корректно
обрабатывались построчным парсером аннотаций GitHub.

## Атрибуты в исходном коде {#in-source-attributes}

Переопределение для одного элемента без изменения `verum.toml`. Имена правил в
kebab-case необходимо заключать в кавычки как строковые литералы (без кавычек
`unused-import` разбирается как вычитание `unused - import`):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

Необязательный аргумент `reason = "..."` документирует, *почему* правило линтера
было заглушено, для рецензентов, читающих исходный код.

Область действия атрибута:

- на `fn` → охватывает диапазон исходного кода функции
- на `type` → охватывает диапазон исходного кода объявления типа
- на `theorem`, `lemma`, `corollary` или `axiom` → охватывает диапазон исходного кода этого объявления
- на уровне модуля (файла) → охватывает каждую строку в файле

## Устаревание правил и миграция {#rule-deprecations-migration}

Когда правило переименовывается (или планируется к удалению), оно не
исчезает мгновенно — это сломало бы каждую конфигурацию, которая на него
ссылается. Вместо этого правило переходит в статус *Deprecated*: оно
больше не выдаёт собственных диагностик, но ссылки на него
(`[lint.severity]`, `@allow / @deny / @warn`, флаги CLI) продолжают
работать в течение одного минорного релиза и выводят подсказку, указывающую на
замену.

Цикл устаревания:

1. **Пометка как устаревшего.** Правило переносится во вспомогательную карту `DEPRECATED_RULES`
   с полями `since: "<version>"` и `replacement: Some(...)`.
   `--list-rules` помечает его так: `[DEPRECATED — use new-name]`.
2. **Переходный период в один релиз.** В течение этого окна работают оба имени;
   подавления старого имени продолжают применяться к срабатываниям нового.
3. **Удаление.** Следующий минорный релиз удаляет запись как из
   каталога, так и из карты устаревших правил. Конфигурации, всё ещё
   ссылающиеся на старое имя, не проходят `--validate-config`.

Список устаревших правил остаётся пустым до тех пор, пока правила не
будут переименованы или выведены из эксплуатации через этот цикл устаревания.

## Группы правил {#lint-groups}

`extends` принимает четыре встроенных пресета, *а также* идентификаторы `verum::<group>`
для подключаемых семейств правил. Используйте группу, когда хотите включить
именованный набор правил без перечисления каждого имени в
`[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Доступные группы:

| Группа | Состав |
|--------|--------|
| `verum::correctness` | каждое правило уровня error. Минимальный барьер, отлавливающий реальные ошибки. |
| `verum::strict` | каждое правило безопасности и верификации, плюс каждое правило уровня error. Подходит для CI. |
| `verum::pedantic` | каждое правило уровня hint. Режим рефакторинга кодовой базы. |
| `verum::nursery` | экспериментальные правила (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Выключены по умолчанию во всех остальных пресетах. |
| `verum::deprecated` | правила, запланированные к удалению; группа пуста, пока нет устаревших правил. |

Запустите `verum lint --list-groups`, чтобы вывести каждую группу с её
текущим списком правил — источником истины является реестр, поэтому эта
команда всегда соответствует тому, что реально применяет бинарный файл.

## Пользовательские правила {#custom-rules}

Два варианта: правила по **шаблону подстроки** (быстрое построчное текстовое сканирование
с использованием буквального поиска подстроки через `line.contains`) и **AST-шаблонные**
правила (учитывают AST, строго точнее — обходят разобранный
модуль, поэтому не могут сработать на подстроках внутри строковых литералов или
комментариев). Правило задаёт ровно одно из двух: `pattern` или
`[lint.custom.ast_match]`.

### Правила по шаблону {#regex-rules}

```toml
[[lint.custom]]
name        = "no-raw-todo"
pattern     = "TODO:"
message     = "TODO must reference an issue: TODO(#XXXX)"
level       = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
suggestion  = "TODO(#XXXX):"   # необязательная подсказка для ручного исправления
```

И `pattern`, и `paths`/`exclude` используют буквальное сопоставление подстрок
(`line.contains(&rule.pattern)` и `path.contains(p)`), а не регулярные выражения PCRE или
glob-шаблоны оболочки.

### Правила по AST-шаблонам {#ast-pattern-rules}

```toml
# 1. Сопоставление вызова метода: любой вызов `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Сопоставление свободного вызова: вызываемый объект по точечному пути.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Сопоставление атрибута: любой элемент с этим @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Сопоставление unsafe-блока: любой блок `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Четыре значения `kind` исчерпывающе покрывают формы AST, нужные большинству
команд — вызовы методов, свободные вызовы, проверки атрибутов и блоки `unsafe`.
Каждое правило обходит разобранный модуль через `verum_ast.Visitor`
и выдаёт диагностики под своим `name`, поэтому те же `[lint.severity]`,
переопределения по файлам, атрибуты `@allow(...)` и фильтр `--severity`,
которые используют встроенные правила, единообразно применяются и к пользовательским правилам.

| Поле | Обязательно | Назначение |
|------|-------------|------------|
| `name` | да | имя правила (kebab-case, без конфликтов со встроенными) |
| `pattern` | одно из pattern / ast_match | буквальная подстрока, сопоставляемая с каждой строкой исходного кода (`line.contains`) |
| `ast_match.kind` | одно из pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | для `method_call` | имя метода (например, `"unwrap"`); пустое совпадает с любым методом |
| `ast_match.path` | для `call` | точечный путь вызываемого объекта (например, `"core.unsafe.from_raw"`); пустой совпадает с любым свободным вызовом |
| `ast_match.name` | для `attribute` | имя атрибута без `@` (например, `"deprecated"`) |
| `message` / `description` | да | выводимое сообщение |
| `level` / `severity` | нет | `error \| warn \| info \| hint`; по умолчанию `warn` |
| `paths` | нет | подстроки пути для включения (`path.contains`) |
| `exclude` | нет | подстроки пути для исключения (`path.contains`) |
| `suggestion` | нет | необязательный текст подсказки, отображаемый вместе с диагностикой |

## Пресеты {#presets}

Встроенные значения для `extends`. Каждый пресет заполняет карту уровней серьёзности из
таблицы ниже; явные записи `[lint.severity]` всегда перекрывают
выбор пресета, поэтому `extends = "strict"` и
`severity.deprecated-syntax = "warn"` сохраняют строгий режим везде, кроме
этого единственного правила.

| Пресет | Поведение |
|--------|-----------|
| `minimal` | На уровне error остаются только правила уровня `Error`; всё остальное имеет уровень `Off`. Удобно при переносе унаследованного кода на Verum без потока предупреждений. |
| `recommended` *(по умолчанию)* | Каждое правило сохраняет свой встроенный уровень. Поведение по умолчанию, когда пресет не задан. |
| `strict` | Каждая ошибка остаётся ошибкой; предупреждения категорий **Safety** и **Verification** *повышаются до ошибок*; всё остальное сохраняет свой уровень. Подходит для CI. |
| `relaxed` | Ошибки остаются ошибками; warnings → info; info → hint. Полезно в качестве «режима подсказок» только для IDE без поломки сборки. |

В таблице показано, как пресеты влияют на распространённые правила. Используйте `verum lint --list-rules`
для просмотра полного каталога.

| Правило | категория | по умолчанию | minimal | recommended | strict | relaxed |
|---------|-----------|--------------|---------|-------------|--------|---------|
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

Реализация: см. `LintPreset.level_for` в
модуле `lint`.

## Стек приоритетов {#precedence-stack}

Когда `verum lint` вычисляет итоговую серьёзность для `(rule, file, item)`,
он применяет правила в следующем порядке — от высшего приоритета к низшему:

1. **Атрибуты в исходном коде** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` на элементе или охватывающем файле (побеждает наименьший
   совпадающий диапазон строк). `@allow` отбрасывает совпадающие диагностики до
   обращения к конфигурации уровней серьёзности; `@deny` и `@warn` задают
   уровень диагностики элемента, если он не переопределён записью конфигурации
   для файла или правила.
2. **Активный профиль** — выбранный через `--profile <name>` или
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), накладывается поверх
   базовой конфигурации.
3. **Переопределение по файлу** — `[lint.per_file_overrides]` (побеждает
   наиболее длинный совпадающий glob-шаблон).
4. **Серьёзность по правилу** — `[lint.severity]`.
5. **Списки allow / deny / warn / disable** — верхний уровень `[lint]`
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Пресет или группа `extends`** — `recommended` / `strict` / `minimal` /
   `relaxed` или `verum::<group>`.
7. **Встроенное значение по умолчанию** — собственный уровень правила.

Пустые / незаданные записи пропускаются дальше. Явное `off` (или `allow` /
`disable`) подавляет правило на этом уровне. После вычисления серьёзности
для каждого правила применяются параметры времени выполнения CLI: `--severity <level>`
фильтрует вывод до диагностик на этом уровне и выше, `--baseline` заглушает
базовые проблемы, а `--deny-warnings` / `--max-warnings <N>` управляют кодом
завершения.

## Интерфейс CLI {#cli-surface}

Помимо `--fix` и `--deny-warnings`:

```bash
verum lint --profile ci                  # активный профиль
verum lint --explain unused-import       # документация + примеры для правила
verum lint --list-rules                  # все известные правила + категории
verum lint --list-groups                 # все группы линтера + правила в них
verum lint --validate-config             # только проверка конфигурации, код выхода 0/не-0
verum lint --since origin/main           # только файлы, изменённые относительно ссылки
verum lint --new-only-since origin/main  # только новые проблемы, появившиеся относительно ссылки
verum lint --severity error              # сообщать об этом уровне или выше
verum lint --format human                # человекочитаемый вывод с подчёркиванием фрагментов
verum lint --format sarif > x.sarif      # машиночитаемый формат
verum lint --format github-actions       # аннотации ::warning file=…::msg
verum lint --max-warnings 50             # ошибка, если предупреждений больше бюджета
verum lint --no-cache                    # обойти кэш дайджестов файлов
verum lint --clean-cache                 # очистить target/lint-cache/ и выйти
verum lint --watch                       # отслеживать изменения, перезапускать при сохранении
verum lint --threads 4                   # число рабочих потоков (0 = последовательно)
```

`verum lint` **не** принимает флаги `-D`, `-W`, `-A` или `-F` — эти флаги
относятся к `verum build` и управляют линтами сборки компилятора (такими как
`missing_intrinsic`, `missing_docs`, `missing_param_docs` и `doc_integrity`).
Чтобы настроить отдельные правила `verum lint`, используйте `[lint.severity]`,
`[lint.per_file_overrides]`, `[lint.profiles.*]` или атрибуты `@allow` /
`@deny` / `@warn` в исходном коде.

### Бюджет `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Завершает запуск ошибкой, если выдано более N предупреждений (после всех
фильтров — severity_map, переопределений по файлам, `--severity`, baseline,
`@allow`). Ошибки всегда приводят к провалу независимо от N — бюджет
относится только к категории предупреждений.

| Вызов | Эффект |
|-------|--------|
| `--max-warnings 0` | Любое предупреждение приводит к ошибке. Эквивалентно `--deny-warnings`. |
| `--max-warnings 50` | Успех при числе предупреждений ≤ 50, провал при > 50. |
| (опущено) | Без ограничения. Применяется семантика `--deny-warnings`, если он задан. |

Типичный CI-барьер при постепенной очистке кода:

```bash
verum lint --severity warn --max-warnings 50
```

По мере исправления предупреждений командой уменьшайте бюджет. Сборка падает в тот же
момент, когда кто-то добавляет 51-е предупреждение, поэтому планка никогда не сдвигается
назад.

## Валидация {#validation}

`verum lint --validate-config` запускает валидатор конфигурации и завершается с кодом
0 или ненулевым кодом — подходит для pre-commit хуков и CI. Он проверяет:

1. **Настройки документации** — проверяет булевы значения и отклоняет
   конфликтующие объявления `public_must_have_doc` между `[lint]`,
   `[lint.documentation]` и `[lint.rules.documentation-policy]`.
2. **Пресет / группа `extends`** — проверяет, что `extends` указывает на известный
   пресет (`minimal`, `recommended`, `strict`, `relaxed`) или `verum::<group>`.
3. **Имена правил** — проверяет, что каждое правило, упомянутое в `disabled`,
   `denied`, `allowed`, `warned` и `[lint.severity]`, является известным правилом
   (или устаревшим псевдонимом, что вызывает уведомление о миграции).

## Примеры конфигураций {#sample-configs}

### Небольшая библиотека — минимум церемоний {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Промышленное приложение — строгий режим {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # горячие пути должны быть переведены на высший уровень ссылок

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc = true

[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]
```

### Исследовательская кодовая база — только подсказки в IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## См. также {#see-also}

- **[Справочник → Команды CLI → verum lint](/ru/docs/reference/cli-commands#verum-lint)** — каждый флаг.
- **[Справочник → verum.toml](/ru/docs/reference/verum-toml)** — полная схема манифеста.
- **[Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Инструменты → CLI](/ru/docs/tooling/cli)** — краткий справочник.
