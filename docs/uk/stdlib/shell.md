---
sidebar_position: 26
title: "core.shell — типізований скриптинг оболонки"
description: "Типізований фреймворк скриптингу оболонки Verum — теговані літерали sh#\"...\" типу ShellCommand, Executor із повторами/тайм-аутом/скасуванням, композиція Pipeline та Transducer, DSL-інтерфейси GitCmd/DockerCmd/KubectlCmd, керовані CBGR файлові дескриптори й блокування, чисті вбудовані утиліти, обробка тексту, запити, індикатори прогресу, сигнали та помічники скриптів."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для core.shell.escape (complete) та часткових наборів у core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker і dsl.kubectl). Executor, jobs, stream та решта підмодулів часу виконання й інтерактивної взаємодії залишаються неперевіреними; стекова диспетчеризація DI для ShellContext підключена до core.shell.exec, ShellCommand та Executor."
slug: "/uk/docs/stdlib/shell"
locale: "uk"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — типізований скриптинг оболонки {#core-shell-typed-shell-scripting}

**Рівень:** Кільце 5 (`domain`) · **Підключення:** `mount core.shell.*;`

`core.shell` — це фреймворк скриптингу оболонки Verum. Він поєднує ергономіку оболонки (теговані літерали `sh#"..."`, конвеєри, маски файлів, спостерігачі файлів, інтерактивні запити, сигнали та внутрішньопроцесні вбудовані файлові й текстові утиліти) із гарантіями системної мови: автоматично екранованою інтерполяцією команд, типізованими значеннями `ShellResult` / `ShellError`, афінними ресурсами ОС під керуванням CBGR (`ShellFd`, `TempFile`, `FileLock`), політиками повноважень (`PermissionSet`) та типізованими DSL команд для `git`, `docker` і `kubectl`.

Обирайте `core.shell` для скриптів автоматизації, збирання, розгортання та DevOps, що оркеструють процеси й файли. Обирайте [`core.cli`](/uk/docs/stdlib/cli) для проєктування складних інтерфейсів прапорців і підкоманд аргументів, та [`core.script`](/uk/docs/stdlib/script), коли вбудовуєте інтерпретатор скриптів часу виконання всередину хостового застосунку Verum.

### Вибір інтерфейсу оболонки {#choosing-a-shell-interface}

| Інтерфейс | Приклад | Для чого найкраще підходить |
|---|---|---|
| **Тегований літерал `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Стислі команди з автоматичним екрануванням від ін’єкцій оболонки |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Прямий запуск процесів із явним скасуванням і перевіркою коду виходу |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Нестабільні мережеві / CI-кроки, що потребують повторів, затримок (backoff) і тайм-аутів |
| **`Pipeline` + трансд’юсери** | `pipeline(...).pipe(...).run()` | Чергування багатоетапних команд і внутрішньопроцесних построкових перетворень |
| **Типізовані DSL (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Уточнені входи (`GitUrl`, `DockerImage`, `KubeName`), що завчасно відхиляють некоректні аргументи |
| **Чисті вбудовані утиліти** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Кросплатформні кроки з файлами й шляхами без запуску зовнішніх бінарників |

## Швидкий старт {#quick-start}

### Чисте екранування команд і текстові утиліти (виконується без запуску процесів) {#pure-shell-helpers}

Будуйте безпечно заекрановані команди та фільтруйте/дедуплікуйте рядки повністю всередині процесу без запуску зовнішніх процесів:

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

### Запуск зовнішніх команд і масок glob (`async`) {#async-shell-commands}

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

## Структура модулів {#module-layout}

`mount core.shell.*;` реекспортує основну поверхню API з усіх підмодулів:

| Підмодуль | Основні експорти |
| --- | --- |
| `core.shell.command` | `ShellCommand` (тип значення літералів `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (реекспортуються через `core.shell.*`); `ExitStatus` і `ShellLinesIter` монтуйте безпосередньо з `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (плюс `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` із `core.base.iterator`) |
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

## Виконання команд (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Базові функції-виконавці {#core-executor-functions}

Стандартні диспетчери визначають активний `ShellContext` зі стекового контексту області дії (`current_shell_context()`); їхні відповідники `*_in` приймають явний `&ShellContext` без зміни фонового стану:

| Функція | Тип повернення | Поведінка |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Запускає текст команди через `<shell> -c`; захоплює stdout, stderr і статус завершення. Помилки диспетчеризації дають синтезований результат із кодом виходу `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Запускає текст команди через `<shell> -c`; повертає помилки диспетчеризації як `Result.Err`. Завершений дочірній процес зберігає свій статус завершення (викличте `.ok()?`, щоб відхилити ненульовий код виходу). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Прямий запуск із передаванням `args: List<Text>` без інтерпретації оболонкою. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Виконання в оболонці з можливістю скасування; надсилає `SIGTERM`, а після `grace: Duration` (`Duration.zero()` використовує типові 5 с) надсилає `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Прямий запуск із можливістю скасування та ідентичним вікном завершення `grace`. |

### `ShellResult` і `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` зберігає сирі байти stdout та stderr (декодування UTF-8 є опціональним): `.stdout()`, `.text()` (обрізаний), `.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()` (перетворює ненульовий вихід на `ShellError.NonZeroExit`), а також `IntoIterator` по рядках stdout через `ShellLinesIter` (який сам реалізує одночасно `Iterator` та `IntoIterator`).

Кожен варіант `ShellError` містить публічне поле `command: Text` (також доступне через `.command(&self) -> &Text`) і реалізує `Display`, `Debug`, `Clone`, `PartialEq`, `Eq` та `Send` (`NonZeroExit` порівнює `command`, `status.code()` і `stderr`):

| Варіант `ShellError` | Додаткові публічні поля |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` та теговані літерали `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` конструює `ShellCommand` із семантикою значення без негайного виконання. Кожна інтерполяція `${expr}` автоматично екранується через `ShellEscape`, тож інтерпольовані дані стають єдиним безпечним токеном оболонки; сире неекрановане вставлення потребує `$unsafe{expr}` усередині блока `unsafe`.

| Метод `ShellCommand` | Сигнатура | Поведінка |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Обгортає вже екранований текст команди |
| `as_text` | `fn(&self) -> &Text` | Запозичує захоплений текст команди для діагностики |
| `run` | `async fn(&self) -> ShellResult` | Виконує через `sh` під активним `ShellContext` |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Виконує через `sh_in` під явним `ShellContext` |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Виконує через `sh_check` під активним `ShellContext` |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Виконує через `sh_check_in` під явним `ShellContext` |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Виконує через `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Скасовує після `after` з пільговим часом 5 с |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Асинхронний генератор, що видає рядки stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` з урахуванням зворотного тиску (backpressure) |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | З’єднує як `self \| other` в одному виклику оболонки |
| `merge_stderr` | `fn(self) -> ShellCommand` | Додає `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Додає `> path` (викликач має екранувати `path`) |

### `Executor` і повтори (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` — незмінний будівник (`new`, `with_timeout`, `with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`). Виклик `with_context(ctx: ShellContext)` прив’язує явне перевизначення `ShellContext`, завдяки чому `Executor.sh` і `Executor.run` диспетчеризуються через `sh_with_cancel_in` / `run_with_cancel_in` без звернення до фонового стека й без його зміни; якщо це не задано, `Executor` читає активний стек `ShellContext`. Без політики повторів `Executor.sh` і `Executor.run` повертають статус завершеного дочірнього процесу, включно з ненульовими кодами виходу. З `with_retry(policy)` ненульові виходи перетворюються на `ShellError.NonZeroExit` і передаються в `policy.retry_on`, доки залишаються спроби (`max_attempts` включає початкову спробу).

Конструктори `ShellRetryPolicy`: `simple(max)` (експоненціальна затримка з повним джиттером 1 с–30 с, повторює все, крім `PermissionDenied`), `on_exit_codes(max, codes)` (джиттер 500 мс–15 с) та `custom(max, backoff, retry_on)`.

`with_timeout(duration)` встановлює один загальний дедлайн на всі спроби та затримки очікування; `with_cancel(token)` поєднує зовнішнє скасування з дедлайном. Будь-який із них перериває сон між повторами й завершує активний дочірній процес із `ShellError.Cancelled`.

## Екранування в оболонці (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` запобігає ін’єкціям команд оболонки у чотирьох діалектах оболонок:

| Тип / Функція | Поверхня | Роль |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` на Linux/macOS, `Cmd` на Windows) | Обирає правила лапкування цільової оболонки |
| `ShellEscape` | Протокол із `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Вбудовані реалізації: `Text`, `Int`, `Bool`, `&T`, `List<T>` (через пробіл), `Maybe<T>` (`""` для `None`), `ShellRaw`. | Обов’язкове обмеження для `${expr}` у `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Дослівний виняток без лапок, що лежить в основі `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Однопрохідне чисте лапкування для кожного діалекту |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Об’єднує екрановані токени пробілами |
| `validate_sh` | `fn(s: &Text) -> Bool` | Перевіряє збалансованість одинарних/подвійних лапок і завершальний зворотний слеш |

## Типізовані конвеєри та трансд’юсери (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` повертає `Pipeline<Text, Text>` (`len(&self) -> Int` повідомляє кількість етапів), який виконує черговані етапи `Command` і рядкові етапи (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) у точному порядку оголошення. Суміжні етапи `Command` об’єднуються каналами оболонки; рядкові етапи виконуються на своїй оголошеній позиції та потоково передають перетворений вивід на stdin будь-якої наступної команди з неблокуючою обробкою зворотного тиску, обробкою раннього виходу (broken-pipe) та підтримкою скасування. Конвеєри, що складаються лише з команд, виконуються безпосередньо та зберігають код виходу, stderr і сирі байти дослівно.

Виконуйте конвеєри за допомогою `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)` або `run_with_cancel_in(&ctx, &token, grace)` — зі збереженням дозволів і меж середовища активного або явно переданого `ShellContext` на кожному етапі.

`core.shell.transducer` надає орієнтовані на оболонку фабрики поверх `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Категорія | Експорти |
| --- | --- |
| Оператори без стану | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Оператори зі станом | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Композиція | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Приймачі (sinks) | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Драйвери | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` споживає `xs` по порядку й зупиняється негайно, щойно етап або приймач повертає `ReduceResult.Reduced(acc)`. Для згорток зі станом поєднуйте `StatefulTransducer.new(initial_state, operation)` із `let (mut state, operation) = stage.into_parts();` та передавайте `operation` і `&mut state` до `transduce_stateful`.

## Типізовані DSL команд (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Усі три DSL моделюють команди як алгебраїчні типи-суми з валідованими атомами-уточненнями (`parse(Text) -> Result<T, ShellError>`), рендерером з екрануванням `.render() -> Text` / `.render_for(ShellFlavour) -> Text` та першокласним асинхронним виконавцем (`git`, `docker`, `kubectl`), що рендерить і запускає команду через `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Валідовані атоми та переліки:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Варіанти `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Виконавець:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

- **Валідовані атоми й помічники:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **Варіанти `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Виконавець:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

`KubectlCmd<R: KubeResource>` параметризує команди маркерним типом, що реалізує `KubeResource`:

| Маркерний тип | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Валідовані атоми та переліки:** `KubeName.parse` (мітка DNS-1123, ≤ 63 символи), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **Варіанти `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Виклик `render` на `Logs` або `Exec` для маркерного ресурсу, де `supports_logs()` / `supports_exec()` дорівнює `false`, викликає паніку.
- **Виконавець:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Чисті вбудовані утиліти та файлова система (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Вбудовані операції з файлами та PATH (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Реалізації чистою мовою Verum поверх `core.io.fs` та `core.base.env` уникають породження підпроцесів і повертають однорідні помилки `Result<..., ShellError>`:

| Група | Функції |
| --- | --- |
| Копіювання / переміщення / видалення | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (відступає до копіювання+видалення між томами), `rm(path)`, `rm_rf(path)` (успіх, якщо шлях уже відсутній) |
| Каталоги | `mkdir(path)`, `mkdir_p(path)` |
| Читання / запис | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Запити та PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (перевіряє `.exe`/`.cmd`/`.bat` на Windows), `command_exists(&program)` |
| Тимчасові помічники | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Пошук за масками у файловій системі (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` повертає лексикографічно відсортовані значення `PathBuf` у вказаному базовому каталозі. `glob`, `glob_files`, `glob_dirs` та `glob_with_hidden` працюють від поточного робочого каталогу процесу. `*` залишається в межах одного компонента шляху, `**` перетинає роздільники, `?` зіставляється з одним нероздільниковим байтом, а `[abc]`/`[!abc]` зіставляються із класами символів. Обхід заходить у справжні каталоги й пропускає спуск крізь символічні посилання; некоректні шаблони повертають `ShellError.SpawnFailed`.

### Спостереження за шляхами (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` опитує поточний каталог кожні 200 мс; `watch_with(pattern, interval, filter)` налаштовує інтервал і `WatchFilter` (`default()` пропускає початкові збіги зі згладжуванням 100 мс; `with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` має чотири варіанти: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`, `Deleted { path }`, `Renamed { path }` (усі надають `.path()`).

Запускайте спостерігачі всередині активного `AsyncRuntime`, читайте події через `handle.receiver.recv_fut().await` або `handle.for_each(f).await` і зупиняйте через `handle.job.kill().await`. На macOS `watch_native(pattern)` використовує `kqueue` (підписується на початково знайдені шляхи; `Modified` несе позначки часу `Maybe.None`). На Linux нативна компіляція `inotify` наразі зазнає збою; на Windows `watch_native` відступає до опитування.

## Чисті текстові утиліти (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Внутрішньопроцесні чисті альтернативи запуску `grep`, `sed`, `awk`, `sort`, `uniq` та `wc`:

| Функція / Тип | Сигнатура | Поведінка |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Точний пошук підрядка, без урахування регістру або інвертований фільтр рядків |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Фільтр рядків за регулярним виразом / видобування першого збігу з кожного рядка, що збігся |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Літеральна або регулярна заміна (підтримує зворотні посилання `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Порядкова літеральна заміна |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Видобування поля за 0-базованим індексом за пробільними символами або явним роздільником (`""`, якщо відсутнє) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Лексикографічне сортування й дедуплікація сусідніх елементів |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; реалізує `Clone`, `PartialEq`, `Eq`, `Debug`) | Підрахунок рядків, слів і байтів |
| `column_format` | `(&List<List<Text>>) -> Text` | Табличний форматувальник з автоматичною шириною й доповненням пробілами |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Обгортки трансд’юсерів, сумісні з конвеєрами |

## Ресурси під керуванням CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` і `FileLock` — це `affine`-типи, що автоматично звільняють дескриптори ОС під час знищення (`drop`); `SharedFd` забезпечує спільне володіння з підрахунком посилань між асинхронними задачами.

| Тип | Ключовий API | Поведінка під час знищення |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Закриває базовий дескриптор `File` |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Закриває дескриптор і видаляє файл, якщо не викликано `persist()` |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Знімає рекомендаційне блокування всього файлу й закриває файл |
| `SharedFd` | `new(ShellFd)`, власний метод `clone(&self) -> SharedFd` (не протокол `Clone`), `as_raw()`, `is_unique()` | Закриває дескриптор при знищенні останнього клону |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // рекомендаційне блокування знімається автоматично тут
```

## Контекст, повноваження та `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, стековий DI та вільні помічники (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` інкапсулює робочий каталог, адитивні перевизначення змінних середовища, діалект оболонки, двійковий файл оболонки, `PermissionSet`, опціональний `MockLayer`, `verbose` і `dry_run`:

- **Конструктори:** `ShellContext.default()`, `ShellContext.for_tests()` (строгий порожній макет + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Ланцюжкові будівники:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Помічники розв’язання:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Вільні помічники:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — кожен читає активний `ShellContext` через `current_shell_context()` і виводить оновлену копію без мутації глобального стану процесу.

`core.shell.context` підтримує потокобезпечний, захищений `Mutex` стек `ShellContext` з областю дії, до якого звертаються `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (коли `.with_context(...)` не задано), а також `cwd` / `cd` / `set_env`:

| Функція / Тип | Сигнатура | Поведінка |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Повертає клон-знімок верхнього `ShellContext`, відступаючи до `ShellContext.default()`, якщо стек порожній |
| `push_shell_context` | `fn(ctx: ShellContext)` | Кладе `ctx` на вершину стека як активний `ShellContext` |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Знімає й повертає останній покладений `ShellContext`, якщо такий є |
| `set_shell_context` | `fn(ctx: ShellContext)` | Замінює активний `ShellContext` на вершині стека (або кладе його, якщо стек порожній) |
| `reset_shell_context` | `fn()` | Очищає всі встановлені кадри, відновлюючи `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Охоронець RAII, що кладе `ctx` на вході й автоматично знімає його при `Drop` (або достроково через `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Виконує `body` усередині `ShellContextGuard.enter(ctx)`, відновлюючи попередній контекст при поверненні або розкручуванні стека |

Для конкурентних асинхронних задач, які потребують по-задачної ізоляції без дотику до загальнопроцесного фонового стека, передавайте `&ctx` явно через `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}` або `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Встановлення за областю дії RAII на активному стеку ShellContext:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // попередній ShellContext відновлюється тут

    // Явний контекст на виклик (ізольований для задачі, без мутації фонового стека):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Синхронний помічник з областю дії:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Повноваження оболонки (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` несе незалежні опціональні білі списки (`run`, `fs_read`, `fs_write`, `net`, `env`) разом із типом-сумою `PermissionKind` (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Починайте з `PermissionSet.deny_all()` і вмикайте можливості через `with_run`, `with_fs_read`, `with_fs_write`, `with_net` і `with_env`, або використовуйте `PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` зіставляє точний шлях до програми або її базове ім’я.
- `check_fs_read` / `check_fs_write` порівнюють лексично нормалізовані абсолютні шляхи з літеральними каталогами (покриваючи нащадків) або масками glob.
- `check_net(host, port)` зіставляє точні хости, домени з маскою (`*.example.invalid:443`) і CIDR IPv4/IPv6 (`[::1]:22`); порт `0` запитує перевірку лише хоста.
- `check_env` зіставляє повні назви змінних.
- `parse_frontmatter(source)` розбирає директиви `// !@permission(...)` поверх базової політики `deny_all()` (або повертає `unrestricted()`, якщо жодної директиви немає).

### `MockLayer` — тестовані скрипти оболонки {#8-mocklayer-testable-shell-scripts}

Створіть макетний контекст зі списку значень `MockResponse` за допомогою `MockResponse.success(pattern, stdout)` і `MockResponse.failure(pattern, stderr, code)`:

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

    // Явна диспетчеризація контексту (підпроцес не породжується):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Або встановлення у фоновий стек з областю дії, щоб вкладені помічники успадкували макет:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` є строгим (`strict_no_match = true`, породжує `ShellError.SpawnFailed` на незіставлених командах); `MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` пропускає далі в разі промаху. Зіставлення перевіряє спочатку точну команду, потім входження підрядка, потім маску `"*"`. Коли `MockLayer` викликається напряму в модульних тестах через `mock.dispatch(&cmd)`, `mock.recorded_calls()` повертає журнал диспетчеризованих команд.

## Фонові задачі та потокова передача (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Фонові задачі (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Викликайте `background(command)` або `background_with_grace(command, grace)` усередині активної асинхронної задачі, щоб отримати `JobHandle` (`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). І `wait()`, і `kill()` споживають дескриптор; очікування `JobWait` повертає `Result<ShellResult, ShellError>`.

| Оркестратор | Сигнатура | Семантика |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Очікує всі дескриптори в порядку входу |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Запускає всі команди конкурентно; помилки не переривають сусідні задачі |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Обмежує кількість одночасних команд, коли `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Скасовує сусідні задачі після першої помилки або ненульового виходу; чекає на очищення перед поверненням першої помилки |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Структуроване виконання в яслах (nursery); ненульові виходи перетворюються на поелементні `NonZeroExit` |

### Обмежене потокове читання рядків (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` повертає `LineStream` (`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, методи `collect()` і `for_each(f)`). `StreamConfig` зберігає свої поля приватними; `StreamConfig.default()` встановлює `buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`, `max_memory = 16 MiB`; пресети `StreamConfig.lossy(cap)` (`DropOldest`) і `StreamConfig.sampled(cap, interval)` (`Sample(interval)`), а також `OverflowPolicy.DropNewest` і `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` керують зворотним тиском. `stream_lines(&command)` обгортає це як асинхронний генератор із `max_memory = 0`.

## Інтерактивні запити, прогрес і сигнали (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Інтерактивні запити (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Запрошує й зчитує один рядок (`input_opt` повертає `Maybe.None` на EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Повертає `default` для порожнього вводу |
| `input_required` | `(&Text) -> Text` | Повторює запит, доки ввід не стане непорожнім |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Повторює запит із виведенням `× <msg>`, доки валідатор не поверне `Result.Ok` |
| `password` | `(&Text) -> Text` | Зчитує рядок пароля (платформні заглушки вимкнення відлуння наразі є no-op, тому ввід ще відображається, доки не підключені інтринсики ехо термінала) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (типово `false`) або `[Y/n]` (типово `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Нумерований вибір із меню (відображення з 1; `multi_select` повертає 0-базовані індекси) |

### Індикатори прогресу та спінери (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, реалізує `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Виводить витрачений час і оцінку часу завершення через повернення каретки.
- `Spinner` (`@must_consume`, реалізує `Drop`): `Spinner.start(label)` запускає асинхронну анімацію на поточному виконавці, використовуючи `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` повертає `Future`, який скасовує задачу, очищає рядок і друкує фінальне повідомлення.

### Обробники сигналів (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Елемент | Сигнатура | Поведінка |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Встановлює обробник сигналу процесу без захоплення оточення |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Встановлює обробник для `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Реєструє `handler` на `Int`, `Term` і `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Обмежене за областю дії встановлення з відновленням RAII через `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ігнорує `sig` під час `body`, потім скидає диспозицію |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Відновлює попередню диспозицію ОС при `release()` або `Drop` |

Передавання неперехоплюваного сигналу (`Signal.Kill` або `Signal.Stop`) до `trap` чи `SignalGuard.install` повертає `Result.Err(SignalError.Uncatchable(sig))`, не змінюючи диспозицій сигналів процесу.

## Конфігурація скриптів із типами-уточненнями (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` надає розібрані атоми конфігурації, що відхиляють невалідні вхідні дані через `ShellError.SpawnFailed`:

| Тип | Контракт валідації | Аксесори |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — вимагає щонайменше один елемент | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — перевіряє `min <= len <= max`; реалізує `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — відповідає `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — відхиляє вбудовані байти NUL (`\0`) | `as_text()` |
| `SemVerRef` | `parse(s)` — рядок семантичної версії | `as_text()` |
| `PortNumber` | `parse(n)` — ціле в діапазоні `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — ім’я хоста за RFC 1123, ≤ 253 символів | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 символи (малі літери/цифри/крапки/дефіси), без `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — поєднує `KubeName`, `SemVerRef`, `KubeNamespace`, шлях `.yaml`/`.yml` і `timeout: PortNumber` | Публічні поля (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Помічники скриптів (`core.shell.script`) {#script}

Універсальні утиліти для автономних скриптів оболонки `#!/usr/bin/env verum`:

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Повертає передані користувачем аргументи CLI (без `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Повертає `n`-й аргумент користувача (0-базований) |
| `args_count` | `fn() -> Int` | Кількість аргументів користувача |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Завершує роботу негайно з кодом `code`, `0` або `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Друкує `msg` у stderr і завершується з кодом `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Розбирає метадані `// !@permission(...)` у `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Читає `path` і викликає `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Завершується з `0` при `Result.Ok(())`, або друкує `error: ...` у stderr і завершується з `1` при `Result.Err` |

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

| Підмодуль | Статус | Набір тестів відповідності |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` і `default_flavour` покриті; методи посимвольної ітерації `Escaper` тестуються на рівні мови) |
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
| `exec`, `interactive` | **unverified** | Окремого каталогу набору тестів ще немає |

## Див. також {#see-also}

- [Книга рецептів: скриптинг оболонки](/uk/docs/cookbook/shell-scripting) — практичні рецепти для `core.shell`.
- [Книга рецептів: створення інструмента CLI](/uk/docs/cookbook/cli-tool) — поєднання `core.cli` і `core.shell`.
- [Режим скриптів](/uk/docs/getting-started/script-mode) — автономні скрипти, шебанги та ізоляція CLI `--allow`.
- [`core.cli`](/uk/docs/stdlib/cli) — декларативний розбір і верифікація аргументів CLI.
- [`core.script`](/uk/docs/stdlib/script) — вбудовування скриптів Verum усередині хостової програми Verum.
- [`core.io`](/uk/docs/stdlib/io) — базові примітиви файлів і процесів.
- [`core.context`](/uk/docs/stdlib/context) — субстрат впровадження залежностей для `ShellContext`.
