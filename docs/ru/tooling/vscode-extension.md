---
sidebar_position: 7
title: "Расширение для VS Code"
description: "Поддержка языка Verum для Visual Studio Code — подсветка синтаксиса, LSP, встроенные подсказки, отладчик и панель профилирования."
locale: "ru"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/ru/docs/tooling/vscode-extension"
---

# Расширение для VS Code {#vs-code-extension}

Расширение **Verum for VS Code** — это основная интеграция Verum с IDE.
Оно представляет собой тонкую обёртку VS Code вокруг `verum lsp` и `verum dap`:
вся основная работа (разбор, проверка типов, валидация уточнений, анализ CBGR,
верификация на базе SMT) выполняется в исполняемом файле `verum`. Расширение
добавляет интерфейс редактора: подсветку синтаксиса, сниппеты, команды,
встроенные подсказки (inlay hints), действия с кодом (code actions), панель
профилирования и интеграцию отладчика.

## Быстрый старт {#quick-start}

Создайте один файл `.vr` в рабочей области VS Code, чтобы сквозным образом проверить подсветку синтаксиса, типы при наведении, встроенные подсказки и отладку через `verum run` / `verum dap`:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## Установка {#install}

### Из Marketplace {#from-the-marketplace}

Установите [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) из Marketplace или выполните команду в терминале. Требуется VS Code 1.150 или новее.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Из файла `.vsix` {#from-a-vsix-file}

В разделе «Расширения» откройте меню **…**, выберите «Установить из VSIX…» и укажите скачанный файл `verum-vscode-<version>.vsix`.

Для работы расширения требуется исполняемый файл `verum` в `$PATH` (либо
абсолютный путь в параметре `verum.lsp.serverPath`). Установите инструментарий
согласно руководству [Установка](/ru/docs/getting-started/installation).

## Что входит в состав {#what-ships-inside}

| Компонент | Назначение | Реализация |
|-----------|------------|------------|
| **Грамматика TextMate** | Автономная подсветка синтаксиса, полностью соответствующая [спецификации EBNF](../reference/grammar-ebnf.md): ключевые слова, предикаты уточнения, сырые многострочные строки, тегированные литералы, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Семантическая подсветка** | Дополнения на базе LSP поверх TextMate: типы-уточнения в отличие от обычных типов, уровни ссылок CBGR, идентификаторы доказательств, поставщики и потребители контекстов. | `verum lsp` → `textDocument/semanticTokens` |
| **Сниппеты** | Шаблоны по префиксам для `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, форм уточнений, тегированных литералов, блоков доказательств. | `snippets/verum.json` |
| **Диагностика** | Версионированные сообщения диагностики компилятора для открытых буферов; результаты явной проверки уточнений под курсором имеют отдельный статус доказательства. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Действия с кодом (Code actions)** | Повышение `&T` → `&checked T`, вставка резервной проверки во время выполнения, ослабление уточнения, преобразование в сигма-тип. | `textDocument/codeAction` |
| **Встроенные подсказки (Inlay hints)** | Выведенные типы-уточнения, выведенные обобщённые параметры, подсказки уровней CBGR. | `textDocument/inlayHint` |
| **Панель профилирования** | Webview-панель с метриками верификации, CBGR и компиляции, а также переходом к горячим точкам. | Пользовательский запрос `verum/getProfile` |
| **Адаптер отладки** | Запуск, пошаговое выполнение и точки останова через `verum dap` по протоколу DAP через stdio. | `verum dap --transport stdio` |
| **Поставщик задач** | Задачи `build` / `run` / `test` / `check`, привязанные к `verum` с сопоставлением ошибок `$verum`. | VS Code task API |
| **Ссылки в терминале** | Запись `file.vr:42:10` в любом терминале становится кликабельной ссылкой. | VS Code terminal-link API |

## Активация {#activation}

Расширение активируется при любом из следующих событий:

- Открытие файла `.vr` (`onLanguage:verum`).
- Запуск или разрешение сеанса отладки с типом `type: verum` (`onDebugResolve:verum`).
- Запуск или разрешение задачи Verum (`onTaskType:verum`).

При активации расширение запускает процесс:

```
${verum.lsp.serverPath} lsp --transport stdio
```

и поддерживает работу клиента на протяжении всего времени жизни окна. Первый
открытый файл `.vr` анализируется как модуль. Последующие правки запускают
версионированный анализ; для проверки импортированных типов и контрактов
всего проекта требуется проверка проекта.

## Обзор архитектуры {#explore-architecture}

Откройте команду **Verum: Show Architecture**, чтобы просмотреть объявления,
явные требования к контекстам, импорты и диагностику активного файла. Дерево
использует тот же ответ `verum/documentSnapshot`, что и [Studio](./studio.md),
без второго парсера внутри расширения. Выбор элемента переносит курсор к его
диапазону в исходном коде.

Снимок должен совпадать с URI, версией и хешем исходного текста открытого
буфера. Редактирование, закрытие или переключение документов очищает
устаревшие записи; запоздавшие ответы не могут их восстановить. Это
представление на уровне исходного кода для принципа «Архитектура как тип»
(Architecture as Type), а не доказательство поведения во время выполнения или
полный межмодульный анализ. Чтобы использовать этот протокол, обновите
исполняемый файл `verum` вместе с расширением.

Действия по проверке уточнений под курсором выполняются явно и требуют
сохранённого исходного файла. Результаты и предлагаемые правки сверяются с
ревизией документа перед отображением или применением. Возможны четыре исхода
валидации: **valid**, **invalid**, **unknown** и **not applicable**; пустой
список диагностики никогда не помечается как верифицированный. Точную границу
см. в разделе [результаты верификации](./lsp.md#analysis-revisions-and-verification-outcomes).

## Команды {#commands}

Все команды находятся в категории **`Verum`** (Ctrl/Cmd-Shift-P):

| Команда | Сочетание по умолчанию | Действие |
|---------|------------------------|----------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Запускает `verum run <file>` как задачу VS Code (добавляя `-- <args>`, если `verum.run.defaultArgs` не пуст). |
| `Verum: Run Test` | — | Запускает `verum test --filter <fn>`, когда курсор находится на объявлении `fn`, либо `verum test` по всему проекту (`verum test` сам обнаруживает тесты проекта и не принимает позиционный аргумент `<file>`). |
| `Verum: Show Architecture` | — | Переводит фокус на представление `Verum Architecture` в проводнике на базе `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Показывает отчёт анализа ускользания CBGR для сигила `&` под курсором через вызов `editor.action.showHover` (всплывающая подсказка отображает уровень, изменяемость, вердикт об ускользании и доступность повышения). Вызывается действием LSP «View escape analysis details». |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Запрашивает `verum/promoteToChecked` для повышения `&T` → `&checked T` с комментарием-доказательством. |
| `Verum: Show Quick Fixes` | — | Вызывает быстрые исправления редактора (включая резервные проверки во время выполнения, когда повышение по анализу ускользания недоступно). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Запрашивает `verum/inferRefinement` для символа под курсором. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Запрашивает `verum/validateRefinement` для явной разовой валидации уточнения под курсором. |
| `Verum: Profile Current File` | — | Запрашивает `verum/getProfile` для активного файла и заполняет панель профилирования. |
| `Verum: Open Profile Dashboard` | — | Переводит фокус на webview-панель `Verum Profile` в проводнике. |
| `Verum: Show CBGR Performance Profile` | — | Отображает разбивку CBGR из профиля активного файла. |
| `Verum: Show Verification Timing Availability` | — | Сообщает, доступны ли пофункционные данные о времени верификации для активного файла. |
| `Verum: Show Type Hierarchy` | — | Открывает представление иерархии типов LSP для символа под курсором. |
| `Verum: Find All References` | — | Открывает представление всех ссылок LSP для символа под курсором. |
| `Verum: Show Implementations` | — | Открывает представление реализаций LSP для символа под курсором. |
| `Verum: Restart Language Server` | — | Останавливает и перезапускает `verum lsp`. |
| `Verum: Show Language Server Status` | — | Записывает текущее состояние сервера в канал вывода *Verum Language Server*. |
| `Verum: Format Document` | — | Делегирует форматирование в `editor.action.formatDocument` через форматтер LSP. |

Верификация контрактов на уровне всей функции (`verum.verifyFunction`) не
предоставляется языковым сервером; используйте `verum verify` из CLI для
обязательств доказательства целых функций.

Поддерживаемые методы JSON-RPC `verum/*`, обеспечивающие инспекцию языка,
являются общими с Studio; сервер маршрутизирует их через
`LspService.build(...).custom_method(...)`. Слой SMT изолирован в отдельном
потоке ОС `verum-smt-worker`, благодаря чему фьючерсы обработчиков реализуют
`Send` — полный путь вызова описан в разделе
[LSP → Пользовательские методы JSON-RPC `verum/*` — архитектура](/ru/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture).

## Конфигурация {#configuration}

Расширение читает параметры в пространстве имён `verum.*`. Значения по
умолчанию соответствуют рекомендациям из разделов [CLI](/ru/docs/tooling/cli)
и [LSP](/ru/docs/tooling/lsp).

### LSP {#lsp}

| Параметр | По умолчанию | Описание |
|----------|--------------|----------|
| `verum.lsp.enable` | `true` | Главный переключатель языкового сервера Verum. |
| `verum.lsp.serverPath` | `"verum"` | Путь к исполняемому файлу CLI `verum` (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (лимит < 100 мс) / `thorough` (< 1 с) / `complete` (использует настроенный таймаут). |
| `verum.lsp.enableRefinementValidation` | `true` | Включить явную валидацию уточнений под курсором; стандартная диагностика компилятора остаётся независимой. |
| `verum.lsp.showCounterexamples` | `true` | Прикреплять конкретные значения-свидетели к ошибкам уточнений. |
| `verum.lsp.showInlayHints` | `true` | Встроенное отображение выведенных типов и стандартных встроенных подсказок LSP. |
| `verum.lsp.diagnosticDelay` | `200` мс | Задержка debounce (`0`–`2000` мс) перед обновлением представления Architecture после правки. |
| `verum.lsp.smtTimeout` | `50` мс | Таймаут верификации на одно обязательство (`10`–`1000` мс) для интерактивной валидации под курсором, передаваемый в `verum lsp` (таймаут времени сборки задаётся отдельно; см. `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Кешировать результаты проверки под курсором по содержимому исходного кода, позиции, режиму и конфигурации. |
| `verum.lsp.cacheTtlSeconds` | `300` | Время жизни записи в кеше (TTL, `60`–`3600` с). Сервер горячо переключает ёмкость и TTL по `workspace/didChangeConfiguration` без перезапуска. |
| `verum.lsp.cacheMaxEntries` | `1000` | Ёмкость кеша (`100`–`10000`). При уменьшении размера наиболее старые записи вытесняются. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Максимальное число шагов трассы выполнения (`1`–`20`), прикрепляемых к контрпримеру. |
| `verum.lsp.showBreakingFixes` | `true` | Включать быстрые исправления, способные нарушить существующие места вызова. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` записывает трафик LSP в канал вывода. |

:::note{title="Настройки расширения и параметры инициализации сервера LSP"}
`verum lsp` принимает дополнительные серверные ключи в LSP
`initializationOptions` и `workspace/didChangeConfiguration` — включая
`verificationEngine` (`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout` (который принимает `smtTimeout` в качестве псевдонима),
`lint.{enabled, profile, binary}` и `fmt.{enabled, binary}` (см.
[LSP → Конфигурация](/ru/docs/tooling/lsp#configuration)). Текущая схема
расширения VS Code объявляет указанный выше параметр `verum.lsp.smtTimeout` и не
объявляет настройки `verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*` или `verum.fmt.*`; внутри VS Code эти серверные параметры
остаются со значениями по умолчанию `verum lsp` (`verificationEngine: "auto"`,
`lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Параметр | По умолчанию | Описание |
|----------|--------------|----------|
| `verum.cbgr.enableProfiling` | `false` | Включить подробные оценки CBGR от языкового сервера (целевой показатель `< 15 нс` на проверку). |
| `verum.cbgr.showOptimizationHints` | `false` | Необязательные встроенные подсказки для каждой ссылки `&`, предлагающие повышение до `&checked T`. По умолчанию выключено; всплывающая подсказка уже показывает эти сведения по запросу. |

### Верификация {#verification}

| Параметр | По умолчанию | Описание |
|----------|--------------|----------|
| `verum.verification.showCostWarnings` | `true` | Предупреждать, когда отдельное обязательство превышает порог медленной проверки. |
| `verum.verification.slowThresholdMs` | `5000` | Порог медленной верификации (`100`–`60000` мс). |

### CodeLens, запуск, форматирование и отладка {#code-lens-run-formatting-and-debug}

| Параметр | По умолчанию | Описание |
|----------|--------------|----------|
| `verum.codeLens.enable` | `true` | Включить или выключить все линзы кода (CodeLens). |
| `verum.codeLens.showRunButton` | `true` | «▶ Run» над `fn main`. |
| `verum.codeLens.showTestButton` | `true` | «▶ Test» над `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Счётчик ссылок над символами верхнего уровня. |
| `verum.run.defaultArgs` | `[]` | Аргументы командной строки по умолчанию, передаваемые после `--` командой `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Включить форматирование через языковой сервер Verum (для форматирования при сохранении используйте `editor.formatOnSave`). |
| `verum.semanticHighlighting.enable` | `true` | Использовать семантические токены LSP поверх TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, полная поддержка шагов и точек останова) или `aot` (LLVM, урезанная поддержка). |
| `verum.debug.dapServerPath` | `""` | Переопределить путь к серверу DAP; при пустом значении используется `verum.lsp.serverPath`. |

Изменения настроек передаются в реальном времени через
`workspace/didChangeConfiguration` — перезапуск не требуется ни для одного из
параметров.

## Модель подсветки синтаксиса {#syntax-highlighting-model}

Подсветка **управляется грамматикой**: каждое ключевое слово, форма литерала
и конструкция атрибута из [спецификации EBNF](../reference/grammar-ebnf.md)
имеет соответствующий шаблон TextMate. Основные особенности:

- **Ключевые слова**. Все четыре уровня — зарезервированные (`let` / `fn` / `is`),
  первичные (`type` / `where` / `using`), управления потоком, асинхронности,
  доказательств и модификаторы владения (`ref` / `move`) — распознаются
  исчерпывающе. Объявления в стиле Rust (`struct` / `enum` / `trait`) и
  макросы с `!` **не** являются синтаксисом Verum и не подсвечиваются как
  ключевые слова Verum.
- **Строки**. Тройные кавычки `"""..."""` (всегда сырые, всегда
  многострочные), байтовые строки `b"..."`, интерполированные `f"..."` /
  `f"""..."""` (с областью видимости спецификатора формата `{expr:format}`
  внутри), символьные литералы `'x'`.
- **Тегированные литералы**. `sql#"""..."""` и около 40 его аналогов с тегами
  форматов (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`, `rx`,
  `url`, `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`, `asm` и др.) со
  встроенными грамматиками соответствующих языков там, где это уместно, а
  также интерполяцией `${expr}`.
- **Предикаты уточнения**. Конструкция `{ self > 0 && self <= 100 }` после
  ссылки на тип определяется эвристически и получает область видимости
  `meta.refinement.verum`, при этом `self` подсвечивается как переменная
  языка.
- **Атрибуты**. `@derive(A, B)` подсвечивает каждый выводимый протокол;
  `@verify(formal)` проверяется по 13 стратегиям из грамматики;
  `@name(args)` получает общие области видимости для параметров и значений.
- **Без `#[...]`**. Verum использует исключительно `@`; атрибутов в стиле
  Rust с решёткой нет.
- **Без макросов `name!`**. В Verum нет синтаксиса макросов с восклицательным
  знаком — все конструкции времени компиляции используют `@` (`@derive`,
  `@const`, `@cfg`, `@sql_query`, пользовательский `@my_macro`).

## Шпаргалка по сниппетам {#snippets-cheatsheet}

Наиболее частые префиксы:

| Префикс | Во что разворачивается |
|---------|------------------------|
| `fn` | Объявление функции |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Функция с типизированной границей ошибок |
| `fn-using` | Функция с предложением `using [Context]` |
| `type` | Псевдоним типа |
| `type-refined` | Тип-уточнение (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Тип-запись / сумма типов |
| `type-newtype` | Непрозрачная обёртка (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Формы `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Импорты модулей |
| `match-maybe` / `match-result` | Сопоставление с образцом для `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Блоки обработки ошибок |
| `defer` / `errdefer` | Отложенная очистка в области видимости |
| `async-fn` / `spawn` / `nursery` / `select` | Асинхронность / структурированная конкурентность |
| `ref-checked` / `ref-unsafe` | Сигилы уровней CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Конструкции доказательств |
| `sql` / `regex` / `json` / `html` / `url` / `date` | Заготовки тегированных литералов |
| `fstring` / `fstring-multi` / `raw-string` | Формы строковых литералов |

## Отладка {#debugging}

Расширение поставляет тип конфигурации отладки VS Code `verum`. Нажмите F5
в любом файле `.vr`, чтобы запустить конфигурацию по умолчанию:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` запускает программу через интерпретатор VBC (байткод
Verum) с полной поддержкой DAP (заход в функцию, шаг с обходом, точки
останова, просмотр переменных). `tier: "aot"` выполняет нативную компоновку и
предоставляет сокращённый набор точек останова. Палитра начальных
конфигураций предлагает три шаблона: *Debug Current File*, *Debug with
Arguments*, *Debug (Stop on Entry)*.

## Задачи {#tasks}

Расширение регистрирует тип задач `verum`. В файле `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Сопоставитель ошибок `$verum` распознаёт заголовки диагностики в квадратных
скобках вида `(error|warning|info)[A-Z\d+]: …`, за которыми следует
`--> file.vr:L:C`. Поскольку текущая версия CLI Verum форматирует коды
диагностик в угловых скобках (например, `error<E400>: …`), сопоставление
вывода задач перехватывает только строки в квадратных скобках; для прямого
перехода к ошибкам CLI используйте интерактивную диагностику LSP на панели
Problems или кликабельные ссылки в терминале (`file.vr:L:C`), предоставляемые
расширением.

## Устранение неполадок {#troubleshooting}

### Строка состояния показывает `Verum: Error` {#status-bar-shows-verum-error}

Не удалось запустить сервер LSP. Проверьте фактический вывод `stderr` в
канале вывода *Verum Language Server*. Наиболее вероятные причины:

- `verum` отсутствует в `$PATH` — укажите корректный `verum.lsp.serverPath`.
- Версия `verum` слишком старая для грамматики в вашем файле — скачайте
  исполняемый файл заново из [GitHub Releases](https://github.com/verum-lang/verum/releases)
  и замените `/usr/local/bin/verum`.
- Корпоративный VPN переподписывает сертификаты — не связано с проблемой;
  LSP использует stdio.

### Валидация уточнений под курсором возвращает `unknown` или пропускает сложные уточнения {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Когда интерактивная валидация под курсором возвращает `unknown` для сложного
уточнения, повысьте `verum.lsp.validationMode` с `"quick"` (< 100 мс) до
`"thorough"` (< 1 с) или `"complete"` и увеличьте `verum.lsp.smtTimeout`
(по умолчанию `50` мс, до `1000` мс). В пользовательских LSP-клиентах,
настраивающих `verificationEngine` напрямую, учитывайте, что `"fast"` использует
уменьшенный бюджет, а `"disabled"` отключает запросы к воркеру (всегда
возвращая `unknown`). Для полного бюджета решателя запускайте `verum verify` из
CLI. См. [Верификация / Маршрутизация SMT](/ru/docs/verification/smt-routing).

### Превышение таймаута для обязательств `@verify(formal)` при наборе кода {#verify-formal-obligations-time-out-while-typing}

По умолчанию `verum.lsp.validationMode` имеет значение `quick` (бюджет ≤ 100 мс).
Для активно доказываемых файлов переключитесь на `thorough` — этот режим
допускает потолок в 1 с и повторяет попытку с другой тактикой. Для полного
бюджета решателя запускайте верификацию на этапе сборки через `verum check`,
а не при наборе текста.

### «Cannot promote: escape analysis could not prove safety» {#cannot-promote-escape-analysis-could-not-prove-safety}

Команда `Verum: Promote to &checked Reference` запрашивает у компилятора
повышение ссылки CBGR до уровня с нулевыми накладными расходами. Если анализ
ускользания не смог доказать, что ссылка остаётся локальной на стеке, запрос на
повышение отклоняется. Используйте вместо этого `Verum: Show Quick Fixes`,
чтобы вставить резервную проверку во время выполнения, когда она предлагается
для этой ссылки.

## См. также {#see-also}

- **[LSP](/ru/docs/tooling/lsp)** — набор возможностей уровня протокола,
  который предоставляет расширение.
- **[CLI](/ru/docs/tooling/cli)** — команды, вызываемые действиями задач,
  запуска, тестирования и отладки.
- **[Установка](/ru/docs/getting-started/installation)** — установка
  исполняемого файла `verum`, которым управляет расширение.
- **[Studio](/ru/docs/tooling/studio)** — графическая рабочая среда,
  использующая общий языковой сервис.
