---
sidebar_position: 26
title: "core.shell — типизированные сценарии оболочки"
description: "Фреймворк Verum для типизированных сценариев оболочки — литералы sh#\"...\" ShellCommand, Executor с повторами, таймаутами и отменой, композиция Pipeline и Transducer, DSL GitCmd/DockerCmd/KubectlCmd, файловые дескрипторы и блокировки под управлением CBGR, чистые встроенные команды, текстовые утилиты, запросы ввода, индикаторы прогресса, сигналы и вспомогательные функции для скриптов."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят для core.shell.escape (complete) и частичных наборов в core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker и dsl.kubectl). Executor, jobs, stream и остальные подмодули среды выполнения и интерактивного ввода остаются непроверенными; диспетчеризация внедрения зависимостей с областным ShellContext подключена в core.shell.exec, ShellCommand и Executor."
slug: "/ru/docs/stdlib/shell"
locale: "ru"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — типизированные сценарии оболочки {#core-shell-typed-shell-scripting}

**Слой:** Ring 5 (`domain`) · **Монтирование:** `mount core.shell.*;`

`core.shell` — это фреймворк Verum для написания сценариев оболочки. Он сочетает
эргономику оболочки (тегированные литералы `sh#"..."`, конвейеры, шаблоны glob,
отслеживание файлов, интерактивные запросы, сигналы и встроенные операции над
файлами и текстом внутри процесса) с гарантиями системного языка:
автоматически экранируемой интерполяцией команд, типизированными значениями
`ShellResult` / `ShellError`, аффинными ресурсами ОС под управлением CBGR
(`ShellFd`, `TempFile`, `FileLock`), политиками возможностей (`PermissionSet`)
и типизированными DSL команд для `git`, `docker` и `kubectl`.

Выбирайте `core.shell` для сценариев автоматизации, сборки, развёртывания и
DevOps, оркестрирующих процессы и файлы. Выбирайте [`core.cli`](./cli.md) при
проектировании сложных интерфейсов флагов и подкоманд, и [`core.script`](./script.md)
при встраивании интерпретатора скриптов времени выполнения внутрь хостового
приложения на Verum.

### Выбор интерфейса оболочки {#choosing-a-shell-interface}

| Интерфейс | Пример | Когда лучше применять |
|---|---|---|
| **Тегированный литерал `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Краткие команды с автоматическим экранированием против инъекций оболочки |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Прямой запуск процессов с явной отменой и проверкой кода выхода |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Нестабильные сетевые/CI-шаги, требующие повторов, задержек (backoff) и таймаутов |
| **`Pipeline` + трансдьюсеры** | `pipeline(...).pipe(...).run()` | Комбинированные многоступенчатые конвейеры команд и построчной обработки в процессе |
| **Типизированные DSL (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Уточнённые входы (`GitUrl`, `DockerImage`, `KubeName`), рано отклоняющие некорректные аргументы |
| **Чистые встроенные команды** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Кроссплатформенные операции с файлами и путями без порождения внешних процессов |

## Быстрый старт {#quick-start}

### Чистое экранирование команд и текстовые утилиты (запускается без порождения процессов) {#pure-shell-helpers}

Собирайте безопасно экранированные команды и фильтруйте/удаляйте дубликаты строк целиком внутри процесса, без запуска внешних процессов:

```verum
mount core.shell.command.ShellCommand;
mount core.shell.escape.{ShellFlavour, shell_join_for};
mount core.shell.text_utils.{grep, sort_unique};

fn main() {
    let args: List<Text> = ["rg".clone(), "--fixed-strings".clone(), "hello world".clone()];
    let joined = shell_join_for(&args, ShellFlavour.Posix);
    assert_eq(joined, "rg --fixed-strings 'hello world'");

    let cmd = ShellCommand.new("echo ok".clone());
    assert_eq(*cmd.as_text(), "echo ok");

    let lines: List<Text> = ["ok:2".clone(), "skip".clone(), "ok:1".clone(), "ok:2".clone()];
    let matched = grep(&"ok:", &lines);
    let sorted = sort_unique(&matched);
    assert_eq(sorted.len(), 2);
    assert_eq(sorted[0], "ok:1");
    assert_eq(sorted[1], "ok:2");
}
```

### Запуск внешних команд и шаблонов glob (`async`) {#async-shell-commands}

```verum
mount core.shell.*;

async fn main() -> Result<(), ShellError> {
    let status: ShellResult = git(GitCmd.Status { short: true, porcelain: true }).await?;
    let branch: ShellResult = status.ok()?;
    if !branch.is_empty() {
        print(f"Working tree changes:\n{branch.stdout()}");
    }

    let files = glob_files(&"src/**/*.vr")?;
    let count = f"{files.len()}";
    let cmd_res: ShellResult = sh#"echo Found ${count} Verum sources".run_check().await?;
    let summary: ShellResult = cmd_res.ok()?;
    print(f"{summary.text()}\n");
    Result.Ok(())
}
```

## Структура модуля {#module-layout}

`mount core.shell.*;` реэкспортирует основной публичный API из всех подмодулей:

| Подмодуль | Основные экспорты |
| --- | --- |
| `core.shell.command` | `ShellCommand` (тип значения литералов `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (реэкспортируются из `core.shell.*`); `ExitStatus` и `ShellLinesIter` импортируйте напрямую из `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (плюс `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` из `core.base.iterator`) |
| `core.shell.jobs` | `JobHandle`, `JobWait`, `background`, `background_with_grace`, `wait_all`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout` |
| `core.shell.stream` | `OverflowPolicy`, `StreamConfig`, `LineStream`, `stream_lines`, `stream_lines_bounded` |
| `core.shell.resources` | `ShellFd`, `TempFile`, `FileLock`, `LockKind`, `SharedFd` |
| `core.shell.builtins` | `cp`, `mv`, `rm`, `rm_rf`, `mkdir`, `mkdir_p`, `cat`, `cat_bytes`, `write`, `write_str`, `append`, `path_exists`, `is_file`, `is_dir`, `which`, `command_exists`, `temp_dir`, `temp_file` |
| `core.shell.glob` | `glob`, `glob_with_hidden`, `glob_in`, `glob_files`, `glob_dirs` |
| `core.shell.watch` | `WatchEvent`, `WatchFilter`, `WatchHandle`, `watch`, `watch_with`, `watch_native` |
| `core.shell.interactive` | `input`, `input_opt`, `input_default`, `input_required`, `input_validated`, `password`, `confirm`, `confirm_default_yes`, `select`, `multi_select` |
| `core.shell.progress` | `Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop` |
| `core.shell.signal` | `SignalGuard`, `trap`, `on_interrupt`, `on_terminate`, `cleanup_on_exit`, `with_trap`, `with_interrupt_trap`, `with_signal_ignored` |
| `core.shell.text_utils` | `grep`, `grep_i`, `grep_v`, `grep_re`, `grep_capture`, `sed_replace`, `sed_replace_re`, `sed_each_line`, `awk_field`, `awk_field_sep`, `sort`, `uniq`, `sort_unique`, `Counts`, `wc`, `column_format`, `t_grep`, `t_sed` |
| `core.shell.verify` | `NonEmpty<T>`, `BoundedText`, `EnvName`, `EnvValue`, `SemVerRef`, `PortNumber`, `HostName`, `DeployConfig`, `S3Bucket` |
| `core.shell.script` | `args`, `arg`, `args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main` |
| `core.shell.dsl.git` | `GitCmd`, `GitUrl`, `GitRefspec`, `GitBranch`, `ForceMode`, `GitLogFormat`, `git` |
| `core.shell.dsl.docker` | `DockerCmd`, `DockerImage`, `DockerTag`, `PortMapping`, `VolumeMount`, `docker` |
| `core.shell.dsl.kubectl` | `KubectlCmd<R>`, `KubeResource`, `Pod`, `Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`, `KubeName`, `KubeNamespace`, `KubeOutput`, `kubectl` |

## Выполнение команд (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Базовые функции исполнителя {#core-executor-functions}

Стандартные диспетчеры извлекают активный `ShellContext` из стека областных контекстов (`current_shell_context()`); их аналоги `*_in` принимают явный `&ShellContext`, не изменяя внешнее состояние:

| Функция | Возвращаемый тип | Поведение |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Запускает текст команды через `<shell> -c`; захватывает stdout, stderr и код завершения. Ошибки диспетчеризации возвращают синтетический результат с кодом выхода `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Запускает текст команды через `<shell> -c`; ошибки диспетчеризации возвращаются как `Result.Err`. Завершившийся дочерний процесс сохраняет свой статус выхода (вызовите `.ok()?` для отклонения ненулевых кодов). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Прямой запуск с передачей `args: List<Text>` без интерпретации оболочкой. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Отменяемое выполнение через оболочку; отправляет `SIGTERM`, а по истечении `grace: Duration` (`Duration.zero()` использует 5 с по умолчанию) отправляет `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Отменяемый прямой запуск с тем же льготным периодом завершения. |

### `ShellResult` и `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` сохраняет сырые байты stdout и stderr (декодирование UTF-8
выполняется по запросу): `.stdout()`, `.text()` (с обрезкой пробелов),
`.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`,
`.elapsed()`, `.command_text()`, `.ok()` (преобразует ненулевой выход в
`ShellError.NonZeroExit`), а также `IntoIterator` по строкам stdout через `ShellLinesIter` (который сам реализует как `Iterator`, так и `IntoIterator`).

Каждый вариант `ShellError` открывает публичное поле `command: Text` (также
доступное через `.command(&self) -> &Text`) и реализует `Display`, `Debug`,
`Clone`, `PartialEq`, `Eq` и `Send` (`NonZeroExit` сравнивает `command`,
`status.code()` и `stderr`):

| Вариант `ShellError` | Дополнительные публичные поля |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` и тегированные литералы `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` конструирует `ShellCommand` со семантикой значения без
немедленного выполнения. Каждая интерполяция `${expr}` автоматически
экранируется через `ShellEscape`, так что интерполированные данные становятся
одним безопасным токеном оболочки; сырая вставка без кавычек требует
`$unsafe{expr}` внутри блока `unsafe`.

| Метод `ShellCommand` | Сигнатура | Поведение |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Оборачивает уже экранированный текст команды |
| `as_text` | `fn(&self) -> &Text` | Заимствует захваченный текст команды для диагностики |
| `run` | `async fn(&self) -> ShellResult` | Выполняет через `sh` в активном `ShellContext` |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Выполняет через `sh_in` в явном `ShellContext` |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Выполняет через `sh_check` в активном `ShellContext` |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Выполняет через `sh_check_in` в явном `ShellContext` |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Выполняет через `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Отменяет по истечении `after` со льготным периодом 5 с |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Асинхронный генератор, выдающий строки stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` с учётом обратного давления |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Объединяет в `self \| other` в одном вызове оболочки |
| `merge_stderr` | `fn(self) -> ShellCommand` | Дописывает `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Дописывает `> path` (вызывающий код обязан экранировать `path`) |

### `Executor` и повторы (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` — это неизменяемый построитель (`new`, `with_timeout`, `with_retry`,
`with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`).
Вызов `with_context(ctx: ShellContext)` привязывает явное переопределение
`ShellContext`, так что `Executor.sh` и `Executor.run` выполняют диспетчеризацию
через `sh_with_cancel_in` / `run_with_cancel_in` без обращения к стеку
окружения и без его изменения; если переопределение не задано, `Executor`
считывает активный стек `ShellContext`. Без политики повторов `Executor.sh` и
`Executor.run` возвращают статус завершившегося дочернего процесса, включая
ненулевые коды выхода. С `with_retry(policy)` ненулевые коды выхода
преобразуются в `ShellError.NonZeroExit` и передаются в `policy.retry_on`, пока
остаются попытки (`max_attempts` включает исходную попытку).

Конструкторы `ShellRetryPolicy`: `simple(max)` (экспоненциальный full-jitter
1 с–30 с, повторяет всё, кроме `PermissionDenied`),
`on_exit_codes(max, codes)` (джиттер 500 мс–15 с) и
`custom(max, backoff, retry_on)`.

`with_timeout(duration)` задаёт единый общий дедлайн на все попытки и задержки
между ними; `with_cancel(token)` композирует внешнюю отмену с дедлайном. Любое
из этих событий прерывает сон перед повтором и завершает активный дочерний
процесс с `ShellError.Cancelled`.

## Экранирование оболочки (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` предотвращает инъекции оболочки в четырёх диалектах:

| Тип / функция | Поверхность | Роль |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` в Linux/macOS, `Cmd` в Windows) | Выбирает правила экранирования целевой оболочки |
| `ShellEscape` | Протокол с `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Встроенные реализации: `Text`, `Int`, `Bool`, `&T`, `List<T>` (через пробел), `Maybe<T>` (`""` для `None`), `ShellRaw`. | Обязательное ограничение для `${expr}` в `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Явный отказ от кавычек для `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Однопроходное чистое экранирование для каждого диалекта |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Объединяет экранированные токены через пробел |
| `validate_sh` | `fn(s: &Text) -> Bool` | Проверяет баланс одинарных/двойных кавычек и отсутствие висящей обратной косой черты |

## Типизированные конвейеры и трансдьюсеры (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` возвращает `Pipeline<Text, Text>` (`len(&self) -> Int` возвращает число этапов), который выполняет чередующиеся этапы `Command` и построчные этапы (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) строго в порядке объявления. Смежные этапы `Command` объединяются каналами оболочки; построчные этапы выполняются на своих объявленных позициях и передают преобразованный вывод потоком в stdin любой последующей команды с неблокирующей обработкой обратного давления, обработкой раннего завершения (broken-pipe) и поддержкой отмены. Конвейеры, состоящие только из команд, выполняются напрямую и сохраняют код возврата, stderr и сырые байты без изменений.

Запускайте конвейеры с помощью `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)` или `run_with_cancel_in(&ctx, &token, grace)` — с сохранением активных или явно заданных разрешений и границ окружения `ShellContext` на каждом этапе.

`core.shell.transducer` предоставляет ориентированные на оболочку фабрики
поверх `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Категория | Экспорты |
| --- | --- |
| Операторы без состояния | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Операторы с состоянием | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Композиция | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Приёмники (sinks) | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Драйверы | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` потребляет `xs` по порядку и немедленно останавливается,
когда этап или приёмник возвращает `ReduceResult.Reduced(acc)`. Для свёрток с
состоянием сочетайте `StatefulTransducer.new(initial_state, operation)` с
`let (mut state, operation) = stage.into_parts();` и передавайте `operation` и
`&mut state` в `transduce_stateful`.

## Типизированные DSL команд (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Все три DSL моделируют команды как алгебраические типы-суммы с валидируемыми
атомами-уточнениями (`parse(Text) -> Result<T, ShellError>`), рендерером с
экранированием (`.render() -> Text` / `.render_for(ShellFlavour) -> Text`) и
асинхронным исполнителем первого класса (`git`, `docker`, `kubectl`), который
рендерит команду и запускает её через `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Валидируемые атомы и перечисления:** `GitUrl.parse`, `GitRefspec.parse`,
  `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat`
  (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Варианты `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`,
  `Status`, `Add`, `Diff`.
- **Исполнитель:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{GitCmd, GitLogFormat, git};

let log = git(GitCmd.Log {
    format:    GitLogFormat.Oneline,
    max_count: Maybe.Some(20),
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
}).await?.ok()?;
```

### `core.shell.dsl.docker` {#core-shell-dsl-docker}

- **Валидируемые атомы и помощники:** `DockerImage.parse`, `DockerTag.parse`,
  `PortMapping.tcp(host, container)` / `udp(...)`,
  `VolumeMount.rw(host, container)` / `ro(...)`.
- **Варианты `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Исполнитель:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{DockerCmd, DockerImage, docker};
mount core.io.path.PathBuf;

let img = docker(DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],
}).await?.ok()?;
```

### `core.shell.dsl.kubectl` {#core-shell-dsl-kubectl}

`KubectlCmd<R: KubeResource>` параметризует команды типом-маркером,
реализующим `KubeResource`:

| Тип-маркер | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Валидируемые атомы и перечисления:** `KubeName.parse` (метка DNS-1123,
  ≤ 63 символов), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`,
  `Name`, `Custom(Text)`).
- **Варианты `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`,
  `Exec`, `RolloutStatus`, `PortForward`. Вызов `render` для `Logs` или `Exec`
  на типе-маркере ресурса, у которого `supports_logs()` / `supports_exec()`
  равны `false`, вызывает панику.
- **Исполнитель:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Чистые встроенные команды и утилиты ФС (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Встроенные операции с файлами и PATH (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Реализации на чистом Verum поверх `core.io.fs` и `core.base.env` избавляют от
порождения подпроцессов и возвращают единообразные ошибки `Result<..., ShellError>`:

| Группа | Функции |
| --- | --- |
| Копирование / перенос / удаление | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (переходит к копированию + удалению между томами), `rm(path)`, `rm_rf(path)` (успешна, даже если путь уже отсутствует) |
| Каталоги | `mkdir(path)`, `mkdir_p(path)` |
| Чтение / запись | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Запросы и PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (проверяет `.exe`/`.cmd`/`.bat` в Windows), `command_exists(&program)` |
| Временные файлы | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Поиск файлов по шаблону glob (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` возвращает лексикографически
отсортированные значения `PathBuf` внутри явно указанного базового каталога.
`glob`, `glob_files`, `glob_dirs` и `glob_with_hidden` работают от текущего
рабочего каталога процесса. `*` остаётся в пределах одного компонента пути,
`**` пересекает разделители, `?` соответствует одному байту, отличному от
разделителя, а `[abc]`/`[!abc]` сопоставляют классы символов. Обход заходит в
обычные каталоги и не спускается по символическим ссылкам; некорректные шаблоны
возвращают `ShellError.SpawnFailed`.

### Наблюдение за путями (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` опрашивает текущий каталог каждые 200 мс;
`watch_with(pattern, interval, filter)` настраивает интервал и `WatchFilter`
(`default()` пропускает начальные совпадения с устранением дребезга 100 мс;
`with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` имеет четыре
варианта: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`,
`Deleted { path }`, `Renamed { path }` (все предоставляют `.path()`).

Запускайте наблюдателей внутри активного `AsyncRuntime`, читайте события через
`handle.receiver.recv_fut().await` или `handle.for_each(f).await` и
останавливайте через `handle.job.kill().await`. В macOS `watch_native(pattern)`
использует `kqueue` (подписываясь на изначально совпавшие пути; `Modified`
содержит метки времени `Maybe.None`). В Linux нативная компиляция inotify в
настоящее время не проходит; в Windows `watch_native` переходит на опрос.

## Чистые текстовые утилиты (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Внутрипроцессные чистые альтернативы порождению `grep`, `sed`, `awk`, `sort`,
`uniq` и `wc`:

| Функция / тип | Сигнатура | Поведение |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Фильтр строк по точной подстроке, без учёта регистра или с инверсией |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Фильтр строк по регулярному выражению / извлечение первого совпадения для каждой совпавшей строки |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Буквальная или регулярная замена (поддерживает обратные ссылки `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Построчная буквальная замена |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Извлечение поля с индексом от 0 по пробельными символам или явному разделителю (`""` при отсутствии) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Лексикографическая сортировка и удаление последовательных дубликатов |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; реализует `Clone`, `PartialEq`, `Eq`, `Debug`) | Подсчёт строк, слов и байтов |
| `column_format` | `(&List<List<Text>>) -> Text` | Табличный форматтер с автоматическим выравниванием пробелами |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Обёртки трансдьюсеров, совместимые с конвейерами |

## Ресурсы под управлением CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` и `FileLock` являются аффинными (`affine`) типами,
автоматически освобождающими дескрипторы ОС при удалении; `SharedFd`
обеспечивает совместное владение между асинхронными задачами с подсчётом ссылок.

| Тип | Основной API | Поведение при удалении (drop) |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Закрывает базовый дескриптор `File` |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Закрывает дескриптор и удаляет файл, если не вызван `persist()` |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Снимает рекомендательную блокировку всего файла и закрывает файл |
| `SharedFd` | `new(ShellFd)`, собственный метод `clone(&self) -> SharedFd` (не протокол `Clone`), `as_raw()`, `is_unique()` | Закрывает дескриптор при удалении последнего клона |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // рекомендательная блокировка автоматически снимается здесь
```

## Контекст, разрешения и `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, стек областного DI и свободные функции (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` инкапсулирует рабочий каталог, аддитивные переопределения
переменных окружения, диалект оболочки, бинарный файл оболочки, `PermissionSet`,
опциональный `MockLayer`, `verbose` и `dry_run`:

- **Конструкторы:** `ShellContext.default()`, `ShellContext.for_tests()`
  (строгий пустой mock + `PermissionSet.deny_all()`), `ShellContext.at(path)`,
  `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Цепочечные построители:** `with_cwd`, `with_env`, `with_flavour`,
  `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Помощники разрешения:** `effective_cwd() -> Maybe<Text>`,
  `configure_command(&mut Command)`, `resolve_shell() -> Text`,
  `shell_command_flag() -> Text`.
- **Свободные функции:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`,
  `set_env(key: &Text, value: &Text) -> ShellContext` — каждая считывает
  активный `ShellContext` через `current_shell_context()` и строит обновлённую
  копию без мутации глобального состояния процесса.

`core.shell.context` поддерживает потокобезопасный стек областного
`ShellContext` под защитой `Mutex`, к которому обращаются `sh`, `sh_check`,
`run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`,
`Executor` (если не задан `.with_context(...)`) и `cwd` / `cd` / `set_env`:

| Функция / тип | Сигнатура | Поведение |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Возвращает клон снимка верхнего `ShellContext`, откатываясь к `ShellContext.default()`, если стек пуст |
| `push_shell_context` | `fn(ctx: ShellContext)` | Помещает `ctx` в качестве активного `ShellContext` |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Извлекает и возвращает последний помещённый `ShellContext`, если он есть |
| `set_shell_context` | `fn(ctx: ShellContext)` | Заменяет активный `ShellContext` на вершине стека (или помещает его, если стек пуст) |
| `reset_shell_context` | `fn()` | Очищает все установленные кадры, восстанавливая `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | RAII-охранник, помещающий `ctx` при входе и автоматически извлекающий его при `Drop` (или досрочно через `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Выполняет `body` внутри `ShellContextGuard.enter(ctx)`, восстанавливая предыдущий контекст при возврате или раскрутке стека |

Для конкурентных асинхронных задач, требующих изоляции на уровне отдельной
задачи без затрагивания глобального для процесса стека, передавайте `&ctx` явно
с помощью `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`,
`run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}` или
`Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Областная RAII-установка в активном стеке ShellContext:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // здесь восстанавливается предыдущий ShellContext

    // Явный контекст на вызов (изолирован по задачам, без мутации общего стека):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Синхронная областная обёртка:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Разрешения оболочки (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` хранит независимые опциональные белые списки (`run`, `fs_read`,
`fs_write`, `net`, `env`) вместе с типом-суммой `PermissionKind` (`Run`,
`FsRead`, `FsWrite`, `Net`, `Env`). Начните с `PermissionSet.deny_all()` и
включайте возможности с помощью `with_run`, `with_fs_read`, `with_fs_write`,
`with_net` и `with_env`, либо используйте `PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` сопоставляет точный путь к программе или её базовое имя (`basename`).
- `check_fs_read` / `check_fs_write` сравнивают лексически нормализованные
  абсолютные пути с буквальными каталогами (включая потомков) или шаблонами glob.
- `check_net(host, port)` сопоставляет точные хосты, масочные домены
  (`*.example.invalid:443`) и подсети IPv4/IPv6 CIDR (`[::1]:22`); порт `0`
  запрашивает проверку только хоста.
- `check_env` сопоставляет полные имена переменных.
- `parse_frontmatter(source)` разбирает директивы `// !@permission(...)` поверх
  базового `deny_all()` (либо возвращает `unrestricted()`, если директивы
  отсутствуют).

### `MockLayer` — тестируемые сценарии оболочки {#8-mocklayer-testable-shell-scripts}

Постройте mock-контекст из списка значений `MockResponse` с помощью
`MockResponse.success(pattern, stdout)` и `MockResponse.failure(pattern, stderr, code)`:

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, MockResponse,
    sh_check, sh_check_in, ShellError,
};

async fn test_deploy_commands() -> Result<(), ShellError> {
    let ctx = ShellContext.mock([
        MockResponse.success("git status", "On branch main\nnothing to commit\n"),
        MockResponse.success("docker ps", ""),
    ]);

    // Явная диспетчеризация контекста (подпроцесс не запускается):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Или установка в областной стек окружения, чтобы вложенные функции унаследовали мок:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` является строгим (`strict_no_match = true`,
возвращает `ShellError.SpawnFailed` для несовпавших команд);
`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` пропускает
выполнение дальше при промахе. Сопоставление проверяет сначала точное
совпадение команды, затем вхождение подстроки, затем маску `"*"`. При прямом
вызове `MockLayer` в модульных тестах через `mock.dispatch(&cmd)` метод
`mock.recorded_calls()` возвращает журнал отправленных команд.

## Фоновые задания и потоковая передача (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Фоновые задания (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Вызовите `background(command)` или `background_with_grace(command, grace)` внутри
активной асинхронной задачи для получения `JobHandle` (`command()`,
`is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Оба метода `wait()`
и `kill()` поглощают дескриптор; ожидание `JobWait` возвращает
`Result<ShellResult, ShellError>`.

| Оркестратор | Сигнатура | Семантика |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Ожидает все дескрипторы в порядке входа |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Запускает все команды конкурентно; ошибки не прерывают соседей |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Ограничивает число одновременно выполняемых команд при `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Отменяет соседей при первой ошибке или ненулевом выходе; ждёт очистки перед возвратом первой ошибки |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Структурное выполнение в `nursery`; ненулевые коды выхода отображаются в поэлементный `NonZeroExit` |

### Ограниченная потоковая передача строк (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` возвращает `LineStream`
(`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, методы
`collect()` и `for_each(f)`). `StreamConfig` сохраняет свои поля приватными;
`StreamConfig.default()` задаёт `buffer = 256`,
`on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`,
`max_memory = 16 MiB`; пресеты `StreamConfig.lossy(cap)` (`DropOldest`) и
`StreamConfig.sampled(cap, interval)` (`Sample(interval)`), а также
`OverflowPolicy.DropNewest` и `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)`
управляют обратным давлением. `stream_lines(&command)` оборачивает этот механизм
как асинхронный генератор с `max_memory = 0`.

## Интерактивные запросы, прогресс и сигналы (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Интерактивные запросы (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Выводит приглашение и считывает одну строку (`input_opt` возвращает `Maybe.None` при EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Возвращает `default` при пустом вводе |
| `input_required` | `(&Text) -> Text` | Повторно запрашивает, пока строка не станет непустой |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Повторно запрашивает, выводя `× <msg>`, пока валидатор не вернёт `Result.Ok` |
| `password` | `(&Text) -> Text` | Считывает строку пароля (платформенные заглушки отключения эха сейчас не выполняют действий, поэтому ввод отображается на экране до подключения интринсиков эха терминала) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (по умолчанию `false`) или `[Y/n]` (по умолчанию `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Нумерованное меню выбора (отображение с 1; `multi_select` возвращает индексы с 0) |

### Индикаторы прогресса и спиннеры (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, реализует `Drop`): `Progress.new(label, total)`,
  `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`),
  `.advance()`, `.set(current)`, `.done(message)`. Отрисовывает прошедшее время
  и ETA с возвратом каретки.
- `Spinner` (`@must_consume`, реализует `Drop`): `Spinner.start(label)` запускает
  асинхронную анимацию в текущем рантайме с помощью `SpinnerFrames.dots()`;
  `.stop(message) -> SpinnerStop` возвращает `Future`, которая отменяет задачу,
  очищает строку и выводит итоговое сообщение.

### Обработчики сигналов (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Элемент | Сигнатура | Поведение |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Устанавливает обработчик сигнала процесса без захвата окружения |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Устанавливает обработчик для `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Регистрирует `handler` на `Int`, `Term` и `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Областная установка с RAII-восстановлением через `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Игнорирует `sig` на время `body`, затем восстанавливает реакцию |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Восстанавливает прежнюю реакцию ОС в `release()` или `Drop` |

Передача неперехватываемого сигнала (`Signal.Kill` или `Signal.Stop`) в `trap` или `SignalGuard.install` возвращает `Result.Err(SignalError.Uncatchable(sig))`, не изменяя реакции процесса на сигналы.

## Конфигурация скриптов с типами-уточнениями (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` предоставляет разбираемые атомы конфигурации, отклоняющие
недопустимые входные данные с ошибкой `ShellError.SpawnFailed`:

| Тип | Контракт валидации | Методы доступа |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — требует хотя бы один элемент | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — проверяет `min <= len <= max`; реализует `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — соответствует `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — отклоняет встроенные нулевые байты (`\0`) | `as_text()` |
| `SemVerRef` | `parse(s)` — строка семантической версии | `as_text()` |
| `PortNumber` | `parse(n)` — целое в `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — имя хоста RFC-1123, ≤ 253 символов | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 символа из строчных букв, цифр, точек и дефисов, без `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — объединяет `KubeName`, `SemVerRef`, `KubeNamespace`, путь `.yaml`/`.yml` и `timeout: PortNumber` | Публичные поля (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Вспомогательные функции для скриптов (`core.shell.script`) {#script}

Универсальные утилиты для автономных скриптов `#!/usr/bin/env verum`:

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Возвращает переданные пользователем аргументы CLI (без `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Возвращает `n`-й пользовательский аргумент (индексация с 0) |
| `args_count` | `fn() -> Int` | Количество пользовательских аргументов |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Немедленно завершает процесс с кодом `code`, `0` или `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Печатает `msg` в stderr и завершает процесс с кодом `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Разбирает аннотацию `// !@permission(...)` в `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Читает `path` и вызывает `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Завершает процесс с `0` при `Result.Ok(())`, либо выводит `error: ...` в stderr и завершает с `1` при `Result.Err` |

```verum
mount core.shell.script.{arg, die, script_main};
mount core.shell.{sh_check, ShellError};

async fn run_task() -> Result<(), ShellError> {
    let target = match arg(0) {
        Maybe.Some(t) => t,
        Maybe.None => die(&"usage: deploy.vr <environment>", 2),
    };
    let out = sh_check(&f"echo Deploying to {target}").await?;
    print(f"{out.stdout()}");
    Result.Ok(())
}

async fn main() {
    script_main(run_task().await).await;
}
```

## Статус {#status}

| Подмодуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` и `default_flavour` покрыты; методы посимвольной итерации `Escaper` тестируются на уровне языка) |
| `core.shell.command` | **partial** | [core-tests/shell/command](https://github.com/verum-lang/verum/tree/main/core-tests/shell/command) |
| `core.shell.context` | **partial** | [core-tests/shell/context](https://github.com/verum-lang/verum/tree/main/core-tests/shell/context) |
| `core.shell.permissions` | **partial** | [core-tests/shell/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/shell/permissions) |
| `core.shell.result` | **partial** | [core-tests/shell/result](https://github.com/verum-lang/verum/tree/main/core-tests/shell/result) |
| `core.shell.builtins` | **partial** | [core-tests/shell/builtins](https://github.com/verum-lang/verum/tree/main/core-tests/shell/builtins) |
| `core.shell.executor` | **unverified** | [core-tests/shell/executor](https://github.com/verum-lang/verum/tree/main/core-tests/shell/executor) |
| `core.shell.jobs` | **unverified** | [core-tests/shell/jobs](https://github.com/verum-lang/verum/tree/main/core-tests/shell/jobs) |
| `core.shell.pipeline` | **partial** | [core-tests/shell/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/shell/pipeline) |
| `core.shell.stream` | **unverified** | [core-tests/shell/stream](https://github.com/verum-lang/verum/tree/main/core-tests/shell/stream) |
| `core.shell.text_utils` | **partial** | [core-tests/shell/text_utils](https://github.com/verum-lang/verum/tree/main/core-tests/shell/text_utils) |
| `core.shell.verify` | **partial** | [core-tests/shell/verify](https://github.com/verum-lang/verum/tree/main/core-tests/shell/verify) |
| `core.shell.dsl.git` | **partial** | [core-tests/shell/dsl/git](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/git) |
| `core.shell.dsl.docker` | **partial** | [core-tests/shell/dsl/docker](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/docker) |
| `core.shell.dsl.kubectl` | **partial** | [core-tests/shell/dsl/kubectl](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/kubectl) |
| `core.shell.glob` | **partial** | [core-tests/shell/glob](https://github.com/verum-lang/verum/tree/main/core-tests/shell/glob) |
| `core.shell.progress` | **partial** | [core-tests/shell/progress](https://github.com/verum-lang/verum/tree/main/core-tests/shell/progress) |
| `core.shell.resources` | **partial** | [core-tests/shell/resources](https://github.com/verum-lang/verum/tree/main/core-tests/shell/resources) |
| `core.shell.script` | **partial** | [core-tests/shell/script](https://github.com/verum-lang/verum/tree/main/core-tests/shell/script) |
| `core.shell.signal` | **partial** | [core-tests/shell/signal](https://github.com/verum-lang/verum/tree/main/core-tests/shell/signal) |
| `core.shell.transducer` | **partial** | [core-tests/shell/transducer](https://github.com/verum-lang/verum/tree/main/core-tests/shell/transducer) |
| `core.shell.watch` | **partial** | [core-tests/shell/watch](https://github.com/verum-lang/verum/tree/main/core-tests/shell/watch) |
| `exec`, `interactive` | **unverified** | Отдельный каталог набора тестов пока отсутствует |

## См. также {#see-also}

- [Сборник рецептов: сценарии оболочки](../cookbook/shell-scripting.md) — практические рецепты `core.shell`.
- [Сборник рецептов: создание CLI-утилиты](../cookbook/cli-tool.md) — сочетание `core.cli` и `core.shell`.
- [Режим скриптов](../getting-started/script-mode.md) — автономные скрипты, shebang и изоляция CLI `--allow`.
- [`core.cli`](./cli.md) — декларативный разбор и верификация аргументов CLI.
- [`core.script`](./script.md) — встраивание скриптов Verum в хостовую программу на Verum.
- [`core.io`](./io.md) — лежащие в основе примитивы файлов и процессов.
- [`core.context`](./context.md) — субстрат внедрения зависимостей для `ShellContext`.
