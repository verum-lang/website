---
sidebar_position: 8
title: Диагностика сбоев
description: Как инструментарий Verum перехватывает паники и фатальные сигналы, а также как инспектировать создаваемые структурированные отчёты о сбоях.
locale: "ru"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/ru/docs/tooling/diagnostics"
---

# Диагностика сбоев {#crash-diagnostics}

Исполняемый файл `verum` устанавливает обработчик отчётов о сбоях при запуске процесса. Каждая
паника и каждый фатальный сигнал (`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT` в Unix; `SetUnhandledExceptionFilter` в Windows) создаёт
структурированный отчёт на диске, содержащий:

- запущенную пользователем команду, её `cwd` и отфильтрованное представление
  окружения процесса (ключи, похожие на секреты, маскируются);
- зафиксированные идентификационные данные сборки — версию `verum`, git SHA,
  профиль сборки, целевой трипл, `rustc --version`;
- фазу компилятора, на которой произошёл сбой, с помощью RAII-**цепочки хлебных крошек**
  (**breadcrumb trail**), поддерживаемой конвейером;
- обратную трассировку Rust (backtrace), которая разрешается в `file:line`, когда бинарный файл
  поставляется с таблицами строк DWARF (см. [профили](#debug-info-profile)).

Метаданные сборки поступают из исполняемого файла, установившего обработчик отчётов. CLI
`verum` и его команда `lsp` используют одни и те же встроенные идентификационные данные, включая
ревизию Git и состояние dirty, целевой и сборочный хост-триплы, версию компилятора,
профиль сборки и временную метку. Архив исходного кода без метаданных Git сообщает
`unknown` для ревизии и состояния dirty.

Отчёты хранятся в `~/.verum/crashes/` в виде пары из соответствующих файлов `.log` (для человека)
и `.json` (с версионированной схемой). По умолчанию обработчик хранит последние 50
отчётов и удаляет более старые при ротации.

Подкоманда `verum diagnose` — это пользовательский интерфейс для работы с
хранилищем отчётов: просмотр списка, отображение, очистка путей, упаковка в архив и отправка.

## Быстрый старт {#quick-start}

Соберите структурированный `PanicReport` с `Location` и метаданными потока из
`core.diagnostics` и проверьте его отформатированный контекст `file:line:column`:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Структура отчётов {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← человекочитаемый формат
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← структурированный формат (схема v1)
```

Имена файлов сортируются хронологически (дата в формате ISO-8601 с `-` вместо
`:` для переносимости между файловыми системами).

### Пример `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Пример `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Хлебные крошки {#breadcrumbs}

Конвейер инструментирует свои основные фазы с помощью RAII-хлебных крошек —
цепочки имён фаз и пофазовых деталей, предшествующих сбою.
Типичные фазы:

| Фаза | Когда |
|-------|------|
| `compiler.run_native_compilation` | Драйвер AOT-сборки |
| `compiler.phase.stdlib_loading` | Встроенная стандартная библиотека |
| `compiler.phase.project_modules` | Смежные модули |
| `compiler.phase.load_source` / `.parse` | Фронтенд |
| `compiler.phase.type_check` | Вывод типов |
| `compiler.phase.verify` | Типы-уточнения / SMT |
| `compiler.phase.cbgr_analysis` | Анализ уровней CBGR |
| `compiler.phase.ffi_validation` | Проверки границы FFI |
| `compiler.phase.rayon_fence` | Ожидание воркеров rayon перед LLVM |
| `compiler.phase.generate_native` | Кодогенерация LLVM |
| `compiler.codegen.vbc_to_llvm` | Внутреннее понижение VBC → LLVM |
| `compiler.phase.interpret` | Уровень 0 (интерпретатор VBC) |

Сторонний код, встраивающий `verum_compiler` / `verum_vbc`, может
добавлять собственные хлебные крошки, получая scoped-охранник через
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API Rust-крейта компилятора). Охранник
автоматически извлекается при выходе из области видимости, поэтому хлебная крошка
не может пережить окружающую её работу.

Цепочка ограничена (64 записи) и дублируется в межпоточный
снимок (cross-thread snapshot), чтобы обработчик сигнала мог включить её даже
тогда, когда TLS сбойного потока недоступен.

## Конфиденциальные данные {#sensitive-data}

Обработчик отчётов консервативно подходит к тому, что он собирает:

- `argv`, `cwd` и детали хлебных крошек **сохраняются дословно**
  в отчёте на диске. Они предназначены для разработчика, запустившего
  сборку — отчёт локальный и никуда не загружается.
- Переменные окружения фильтруются. Сохраняются только `VERUM_*`, `RUST*`,
  `CARGO*` и курируемый белый список (`HOME`, `USER`, `LANG`,
  `TERM`, `TMPDIR`, `LLVM_*` и т. д.). Любая переменная, имя которой
  содержит `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`,
  `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` или `PASSPHRASE`,
  заменяется на `<redacted>`, даже если само имя входит в белый список.

При передаче отчёта вовне используйте `--scrub-paths`, чтобы заменить
`$HOME` на `~`, а текущее имя пользователя на `<user>` в
выводимом тексте. Оригиналы на диске не изменяются.

## Команда `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Вывести список недавних отчётов в `~/.verum/crashes/`, от самых новых к старым, с
однострочной сводкой по каждому (тип, сообщение, сборка, последняя известная фаза).

```bash
verum diagnose list                # последние 20
verum diagnose list --limit 50     # расширить окно
```

### `show` {#show}

Вывести полный отчёт в stdout. По умолчанию выбирается самый свежий.

```bash
verum diagnose show                                # самый новый .log
verum diagnose show path/to/report.log
verum diagnose show --json                         # структурированная форма
verum diagnose show --scrub-paths                  # безопасный для публикации вывод
```

### `bundle` {#bundle}

Упаковать недавние отчёты (как `.log`, так и `.json`) в единый
`.tar.gz`, пригодный для прикрепления к issue. Файл README внутри
архива поясняет, куда его загрузить.

```bash
verum diagnose bundle                              # последние 5 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # очистить пути во всех файлах архива
```

`--scrub-paths` перезаписывает каждый файл в архиве — оригиналы в
`~/.verum/crashes` остаются нетронутыми.

### `submit` {#submit}

Открыть новый GitHub issue через `gh` CLI. Пути всегда очищаются
перед отправкой; путь к `.tar.gz` выводится пользователю для ручного
прикрепления (CLI `gh` не принимает вложения в момент создания
issue).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # вывести команду gh
```

Требуется выполненный `gh auth login`.

### `env` {#env}

Вывести снимок окружения сборки и хоста, который обработчик отчётов зафиксировал
при установке — полезно при ответе на вопрос «какой именно `verum` у меня запущен»
без необходимости воспроизводить сбой.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Удалить все отчёты в `~/.verum/crashes/`.

```bash
verum diagnose clean          # запрашивает подтверждение
verum diagnose clean --yes    # без интерактивного подтверждения
```

## Профиль отладочной информации {#debug-info-profile}

Основной `[profile.release]` остаётся очищенным от символов (stripped) ради размера бинарного файла и
стабильности выполнения (сохранение DWARF в release вновь вводит гонку регистрации
проходов LLVM на macOS — см. примечание ниже). Отдельный
профиль сохраняет таблицы строк, чтобы трассировки стека в отчётах о сбоях разрешались в
`file:line`:

```bash
cargo build --profile release-debug-tables --bin verum
```

Эта команда создаёт `target/release-debug-tables/verum` и внешний
бандл `.dSYM` (macOS) или `.dwp` (Linux) рядом с бинарным файлом. Размер основного
бинарного файла не меняется; дополнительные данные хранятся в бандле, к которому
крейт `backtrace` обращается автоматически при разрешении фреймов.

Поставляйте сборку с таблицами отладки пользователям, которые проводят триаж сообщённой
ошибки; оставляйте основную сборку `release` для продакшн-путей. **Не**
добавляйте `debug = "line-tables-only"` в `[profile.release]` —
дополнительные проходы генерации DWARF расширяют поверхность ленивой инициализации, которая конфликтует
с путями пробуждения воркеров rayon, возвращая ~70 % частоту SIGSEGV на
этапе кодогенерации `phase_generate_native`.

## Цепочка собственного panic hook {#chaining-your-own-panic-hook}

`crash.install` встраивается в цепочку поверх любого обработчика, установленного до него. Если
вам нужны собственные метрики паник в дополнение к отчёту о сбое,
установите сначала свой обработчик, а затем вызовите
`verum_error.crash.install(...)` — обработчик отчётов о сбоях передаст управление
ранее установленному обработчику перед выполнением собственной работы.

Сам Verum CLI по умолчанию **не** устанавливает штатный `PanicLogger`
из `verum_error.panic_handler`. Бенчмарки показали, что
дополнительный обработчик ощутимо дестабилизировал релизные сборки на
пути гонки кодогенерации; структурированный отчёт, формируемый обработчиком
сбоев, уже содержит всё, что записал бы `PanicLogger`,
плюс цепочку хлебных крошек и снимок окружения.

## Оговорки по безопасности сигналов {#signal-safety-caveats}

Обработчик отчётов является async-signal-safe по принципу «наилучших усилий» (best-effort), а не строго. Он:

- устанавливается на альтернативном стеке сигналов (`sigaltstack`), чтобы переполнение
  стека всё равно доходило до обработчика;
- заранее создаёт каталог отчётов во время установки;
- использует крейт `backtrace` для захвата фреймов из обработчика сигнала
  (прагматичный выбор — не строго sig-safe, но на практике работает для
  инструментов разработки);
- повторно отправляет исходный сигнал после записи отчёта, чтобы
  ядро всё равно создало дамп памяти (core dump), если это разрешено `ulimit -c`.

Жёсткий сбой может оставить глобальный аллокатор отравленным; в этом случае
запись JSON может завершиться неудачей, и сохранится только короткое уведомление в stderr.
Это уведомление по-прежнему содержит идентификатор отчёта, чтобы последующий запуск мог
сопоставить оба события.

## Конфигурация {#configuration}

Всё перечисленное выше управляется структурой
`verum_error.crash.CrashReporterConfig`:

| Поле | По умолчанию | Чем управляет |
|-------|---------|------------------|
| `app_name` | `"verum"` | Дословная строка бренда, выводимая в пяти местах: заголовок лога `=== {Titlecased} crash report ===` (первая буква автоматически переводится в верхний регистр), строка `Build: {app_name} {ver} (...)` человекочитаемого отчёта, поле `app_name` блока `environment` JSON-конверта, префикс stderr `{app_name}: internal compiler error...` и подсказка `` run `{app_name} diagnose bundle` ``, отображаемая после сбоя. Встраивающие приложения переопределяют это поле, чтобы перебрендировать все поверхности в одном месте. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Дублируется в `EnvSnapshot.verum_version` (имя сохранено для стабильности схемы) и выводится в строке Build человекочитаемого отчёта. |
| `build` | `BuildIdentity::default()` | Профиль, цель, хост сборки, версия компилятора, ревизия Git, состояние dirty и временная метка встраивающего исполняемого файла. Неуказанные поля выводят `not supplied`; CLI передаёт собственные встроенные идентификационные данные. |
| `report_dir` | `None` | Если не задано, используется `default_report_dir()`: `~/.verum/crashes/`, когда разрешается `HOME` (или `USERPROFILE`), и `$TMPDIR/verum-crashes` в противном случае — headless CI-контейнер использует второй вариант. Создаётся во время установки, чтобы обработчику сигнала не приходилось этого делать. |
| `retention` | `50` | Более старые отчёты удаляются по ротации после каждой успешной записи — ротатор удаляет сначала самые старые по mtime. |
| `capture_backtrace` | `true` | Также принудительно задаёт `RUST_BACKTRACE=1`, чтобы символизатор захватывал фреймы, даже если пользователь не установил переменную окружения. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` на альтернативном стеке сигналов через `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Установите `false`, если хост-процесс владеет собственным обработчиком. |
| `redact_sensitive_env` | `true` | При `true` переменные окружения, чьи имена совпадают с `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (подстрока без учёта регистра), отображаются как `<redacted>`, даже если проходят белый список. Устанавливайте `false` только в dev-окружениях, где нужно сырое окружение. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Выводится дословно в строке «Please file an issue at:» при сбое. Встраивающие приложения указывают здесь собственный трекер. |

Сторонние инструменты, встраивающие компилятор, должны устанавливать обработчик с подходящими для них
`app_name` + `issue_tracker_url`, чтобы их сообщения о сбоях
направляли пользователей в правильный баг-трекер. `app_name` проходит
через каждую пользовательскую поверхность вывода — заголовок лога, строку сборки,
JSON-конверт, брендинг stderr, подсказку `diagnose bundle` — поэтому одно
переопределение перебрендирует весь обработчик отчётов без изменения кода
рендеринга:

На практике встраивающее приложение конструирует `CrashReporterConfig`,
устанавливает `app_name` и `issue_tracker_url` в свои собственные идентификаторы, передаёт
свой встроенный `BuildIdentity` через `build` и вызывает
`verum_error.crash.install(cfg)`. Библиотека обработки ошибок не выводит
идентичность приложения из собственной компиляции или из переменных окружения
времени выполнения.

В заголовке первая буква переводится в верхний регистр, поэтому `myapp` отображается как
`Myapp`. Значение `app_name` в нижнем регистре используется дословно в
префиксе stderr и подсказке `diagnose bundle`, соответствуя принятому в shell
соглашению об именовании утилит в нижнем регистре.

## Параметры конфигурации рендеринга {#render-configuration-knobs}

Встраивающие приложения, управляющие `verum_diagnostics::Renderer` напрямую,
контролируют формат вывода через `RenderConfig`. Каждое задокументированное поле
учитывается потребителем (без фиктивных заглушек):

| Поле                | По умолчанию | Чем управляет                                          |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | Escape-коды ANSI вокруг уровня серьёзности / фрагментов (spans). |
| `context_lines`      | `2`     | Число строк, показываемых выше / ниже каждой размеченной строки. |
| `show_line_numbers`  | `true`  | При `false` левое поле дополняется пробелами той же ширины, чтобы выравнивание вертикальной черты оставалось согласованным для последующих парсеров. |
| `max_line_width`     | `120`   | Ограничивает длину выводимой строки исходного кода. Строки длиннее предела выводятся с суффиксом многоточия (UTF-8-безопасный срез по числу символов). `0` отключает усечение. Ограничивает размер диагностики на минифицированном коде. |
| `show_source`        | `true`  | Главный переключатель блока фрагмента файла. |
| `show_suggestions`   | `true`  | Переключает встроенные подсказки по исправлению (fix-it). |
| `show_doc_urls`      | `true`  | Переключает нижние колонтитулы со ссылками `verum-lang.org/errors/<code>`. |
| `unicode_output`     | `true`  | Псевдографика и символы стрелок вместо ASCII-замены. |
| `terminal_width`     | `80`    | Зеркало чтения через `Renderer::terminal_width()`. Сам рендерер не делает мягкого переноса строк (терминалы делают это автоматически); значение открыто для того, чтобы внешние компоновщики (LSP-серверы при формировании JSON-RPC, CI pretty-printer'ы) могли считывать заданную установку. |
| `relative_paths`     | `false` | При `true` заголовок фрагмента файла удаляет префикс CWD из абсолютных путей. Откатывается к исходному пути при любой ошибке (ошибка определения CWD, другая точка монтирования файловой системы, путь не является дочерним по отношению к CWD). |

## См. также {#see-also}

- **[Справочник → Команды CLI — `verum diagnose`](/ru/docs/reference/cli-commands#verum-diagnose)** — полный справочник флагов.
- **[Руководства → Устранение неполадок](/ru/docs/guides/troubleshooting)** — рецепты решения распространённых ошибок.
- **[Сообщество → Участие в разработке](/ru/docs/community/contributing)** — как сообщить об ошибке компилятора.
