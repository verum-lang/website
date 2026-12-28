---
sidebar_position: 36
title: "Рецепты для линтера"
description: "Документация Verum: рецепты для линтера."
locale: "ru"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/ru/docs/cookbook/linter-recipes"
---

# Рецепты для линтера {#linter-recipes}

Готовые к копированию фрагменты для встраивания `verum lint` в повседневный
рабочий процесс разработчика. Схему `[lint]` см. в
**[Справочник → Конфигурация линтера](/ru/docs/reference/lint-configuration)**;
семантику отдельных правил — в
**[Справочник → Правила линтера](/ru/docs/reference/lint-rules)**.

## Быстрый старт {#quick-start}

Начните с чистого с точки зрения линтера модуля Verum, использующего явные
уточнения (refinements), исчерпывающие ветвления и не содержащего неиспользуемых
связываний перед запуском `verum lint`:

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

## Локальная проверка «что сломано прямо сейчас» {#local-what-s-broken-right-now}

```bash
verum lint                        # запуск всех встроенных правил с уровнем по умолчанию
verum lint --format human         # с подчёркиванием диапазонов, цветом, для человека
verum lint --format json | jq .   # NDJSON для ситуативного анализа
verum lint --explain todo-in-code # полная документация одного правила
verum lint --explain todo-in-code --open  # открыть страницу документации в браузере
verum lint --list-rules           # все правила, известные бинарнику
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # повторный запуск при сохранении (дебаунс 300 мс)
```

Формат `--format human` привычен пользователям rust / clippy / ruff — код правила
в скобках, путь к файлу с `--> `, строка исходного кода с подчёркиванием `^`,
подсказка по исправлению. В логах CI задавайте `NO_COLOR=1`.

## Постепенный переход в строгий режим с базовой линией — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Включение более строгого пресета линтера на кодовой базе с 200 существующими
предупреждениями — классическая проблема из серии *«хорошая идея, никогда не случится»*.
Флаг `--write-baseline` сохраняет снимок текущего состояния в JSON-файл в
репозитории; последующие запуски падают только на тех проблемах, которых *нет*
в базовой линии (baseline).

```bash
# 1. Сохраните снимок текущих N замечаний. Закоммитьте файл.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. С этого момента CI падает только на НОВЫХ замечаниях. Существующие 200
#    предупреждений подавлены, пока команда до них не доберётся.
verum lint --severity warn --max-warnings 0
```

Когда кто-то исправляет старое предупреждение, правило больше не срабатывает,
поэтому следующий запуск `--write-baseline` удаляет его из базовой линии (записи,
не появившиеся в текущем прогоне, очищаются автоматически).

Политика сопоставления:
- Тройка `(rule, file, message_hash)` должна совпадать точно.
- Номер строки может сдвигаться в пределах ±5 — перемещение комментария TODO на
  три строки вниз не снимает подавление. За пределами ±5 срабатывание считается новым.

Флаги CLI:

| Флаг | Действие |
|------|----------|
| `--baseline FILE` | Читать подавления из FILE (по умолчанию `.verum/lint-baseline.json`, если существует). |
| `--no-baseline` | Отключить поиск базовой линии для этого запуска. |
| `--write-baseline` | Записать снимок набора замечаний текущего запуска в FILE; вернуть код 0 даже при наличии замечаний. |

Путь к базовой линии по умолчанию определяется автоматически — если файл
`.verum/lint-baseline.json` существует, он используется без каких-либо флагов.
Так что `verum lint` после создания базовой линии сразу работает как нужно.

## Хук pre-commit {#pre-commit-hook}

Быстрый путь — одна команда, ничего не нужно копировать:

```bash
verum hooks install
```

Команда записывает `.git/hooks/pre-commit`, запускающий
`verum lint --since HEAD --severity error` и `verum fmt --check`.
Скрипт содержит маркер в заголовке, поэтому `verum hooks uninstall` удаляет
только созданные нами хуки — написанный вручную хук никогда не будет молча
перезаписан.

```bash
verum hooks status            # установлен ли хук? наш ли он?
verum hooks install --force   # перезаписать существующий хук
verum hooks uninstall         # удалить (только если он принадлежит нам)
```

Если нужен собственный хук (дополнительные проверки, специфичные для проекта
шлюзы), вот рецепт для ручной настройки:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Быстрый выход с кодом 0, если файлы .vr не менялись
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Валидация схемы — быстрый отказ при некорректном verum.toml
verum lint --validate-config

# 2. Запуск линтера только на уровне error — предупреждения / info не
#    блокируют коммит, но отображаются в редакторе.
verum lint --severity error

# 3. Необязательно: бюджет предупреждений для постепенной очистки
verum lint --severity warn --max-warnings 50
```

Сохраните файл как `.git/hooks/pre-commit` и выполните `chmod +x`.

## Закрепление проекта в режиме «strict» {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Допускаем небольшой набор исключений для известных паттернов.
[lint.severity]
todo-in-code = "warn"        # не ронять CI из-за TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` повышает каждое предупреждение категорий Safety / Verification
до ошибки. Переопределение делает исключение для `tests/` и `benches/`, чтобы
паттерны, характерные только для тестов, не ломали сборку.

## Отчётность только по проблемам в PR {#pr-only-issue-reporting}

`--since GIT_REF` проверяет только файлы, изменённые с момента REF, но сообщает
обо *всех* проблемах в этих файлах — старые проблемы тоже попадают в отчёт.
Для шлюза *«оставляй этот PR чистым»* обычно нужны только НОВЫЕ замечания,
внесённые диффом. Именно это делает `--new-only-since`:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Как это работает:

1. Запускает линтер на HEAD (ветка PR) → множество A.
2. Создаёт `git worktree add --detach <REF>` во временном каталоге, запускает
   линтер на нём → множество B.
3. Выводит A − B (сопоставление по правилу, файлу, строке, хешу сообщения).
4. Удаляет worktree.

Подход с worktree означает, что индекс и область подготовки пользователя никогда
не затрагиваются, а параллельная правка живого дерева не может изменить результат
посередине запуска. Взаимоисключающ с `--since`.

## Шлюз CI (GitHub Actions) {#ci-gate-github-actions}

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

`--format github-actions` выводит аннотации `::error file=…,line=N,col=M,title=<rule>::<msg>`,
которые отображаются *прямо в диффе PR* в интерфейсе GitHub — дополнительный
шаг отчётности не нужен.

## Шлюз CI (GitLab) {#ci-gate-gitlab}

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

## Комплексный рецепт CI (промышленная эксплуатация) {#comprehensive-ci-recipe-production}

Этот конвейер объединяет все стабильные флаги в рекомендуемом порядке для
серьёзного промышленного CI:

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

Что даёт каждый шаг:

- **validate-config** — быстрый отказ при некорректном `verum.toml`. Дёшево.
- **--new-only-since** — отклонять PR только из-за НОВЫХ замечаний, чтобы
  базовая линия устаревшего шума не блокировала каждое изменение.
- **--max-warnings + --baseline** — проверка всего корпуса после шлюза PR.
  Базовая линия подавляет старые 200 предупреждений; бюджет не даёт команде
  добавлять новые.
- **Загрузка SARIF** — запускается даже при сбое (`if: always()`), чтобы
  GitHub Code Scanning получал отчёт независимо от исхода сборки.

## Миграция унаследованной кодовой базы {#migrating-a-legacy-codebase}

Шаг 1 — начните с `minimal`, чтобы проявлялись только жёсткие ошибки:

```toml
[lint]
extends = "minimal"
```

Шаг 2 — включайте правила по одному:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import          = "warn"        # включите, когда будете готовы почистить импорты
deprecated-syntax      = "error"       # уже имеет уровень error в minimal
empty-refinement-bound = "error"       # управляется AST, ноль ложных срабатываний
```

Шаг 3 — как только кодовая база станет чистой, переключитесь на `recommended`:

```toml
[lint]
extends = "recommended"
```

## Автоисправление простых замечаний {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # применить подсказку каждого исправимого правила
verum lint --fix && git diff      # просмотреть результат
```

Например, `--fix` умеет заменять `Vec<T>` на `List<T>`. Для вызова в стиле Rust
`Box::new(x)` диагностика `deprecated-syntax` предлагает ручную правку
`Heap.new(x)`.

## Подавление одного замечания {#suppressing-one-issue}

Используйте `@allow / @deny / @warn` в исходном коде для точечных случаев —
когда подавление относится *к* тому коду, который оно объясняет, а не к
удалённому конфигурационному файлу:

```verum
@allow("unused-import", reason = "нужен макросу derive, чтобы его видеть")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Первый аргумент — **строковый литерал** (имена правил используют kebab-case,
который не разбирается как идентификатор Verum). Область подавления — диапазон
исходного кода элемента; при перекрытии побеждает наиболее специфичное (наименьшее)
совпадение; атрибуты в исходном коде всегда имеют приоритет над `[lint.severity]`
и флагами CLI. См.
**[Справочник → Реестр атрибутов → Подавление линтера](/ru/docs/reference/attribute-registry#lint-suppression-promotion)**.

Также можно подавить правило глобально через конфигурацию:

```toml
[lint.severity]
unused-import = "off"       # глобально
```

…или по файлам, если шум сосредоточен в известном наборе путей (унаследованные
модули, сгенерированный связующий код, интеграционные тесты):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Шаблоны glob понимают `**`, `**/`, `/**`, `*` (один сегмент) и общую подстроку `*`.
Когда одному файлу соответствует несколько шаблонов, побеждает самый специфичный
(самый длинный).

## Перехват ловушек типов-уточнений {#catching-refinement-type-traps}

Два правила, управляемых AST, находят ошибки, которые не видит ни один другой линтер:

```verum
type Always is Int{ true };                  // подсказка: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // ОШИБКА: empty-refinement-bound
//                                              граница `101..=49` пуста
```

`Empty` невозможно сконструировать — каждый вызов, который полагал, что у него
есть значение типа `Empty`, является мёртвым кодом. Поймать это на этапе
линтинга намного дешевле, чем во время выполнения.

## Написание локального для проекта правила AST {#author-a-project-local-ast-rule}

Хотите запретить `.unwrap()` в промышленном коде без написания прохода на Rust?
`[lint.custom.ast_match]` декларативно описывает форму AST:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "используйте `?` или `expect(\"причина\")` вместо unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Другие формы, доступные из коробки:

```toml
# Запретить любой прямой вызов `panic(...)`.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "паники должны находиться за предусловием, проверяемым уточнением"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Подсвечивать каждый элемент с `@deprecated` — полезно перед выпуском релиза.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "элементы @deprecated должны быть удалены до релиза"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Запретить любой блок `unsafe { ... }` на уровне приложения.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe зарезервирован для среды выполнения и мостов FFI"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Правила по шаблонам AST строго точнее регулярных выражений — они обходят
разобранный модуль через `verum_ast::visitor::Visitor`, поэтому никогда не сработают
на тексте внутри строковых литералов или комментариев. Обратите внимание, что
`paths` и `exclude` в `[[lint.custom]]` сопоставляются с буквальными
подстроками пути (например, `"src/"` или `"src/legacy/"`), в отличие от
`[lint.per_file_overrides]`, где используются glob-шаблоны. Пользовательские
правила участвуют в `[lint.severity]`, переопределениях для файлов и `@allow(...)`
точно так же, как встроенные правила.

## Программное чтение вывода линтера {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # количество ошибок
```

Схема стабильна между релизами — см. раздел
[конфигурация линтера § форматы вывода](/ru/docs/reference/lint-configuration#severity-output-fix-policy).

## См. также {#see-also}

- **[Справочник → Конфигурация линтера](/ru/docs/reference/lint-configuration)** — полная схема.
- **[Справочник → Правила линтера](/ru/docs/reference/lint-rules)** — каждое правило и пример.
- **[Архитектура → Движок линтера](/ru/docs/architecture/lint-engine)** — внутреннее устройство (текстовое сканирование + AST).
- **[Инструменты → CLI](/ru/docs/tooling/cli)** — краткая справка по `verum lint`.
