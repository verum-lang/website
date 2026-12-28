---
title: "Скриптинг оболочки"
description: "Shell-скрипты промышленного качества с типобезопасным экранированием, структурированным параллелизмом, типизированными DSL команд и верификацией."
locale: "ru"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/ru/docs/cookbook/shell-scripting"
---

# Скриптинг оболочки {#shell-scripting}

Фреймворк Verum для написания shell-скриптов (`core/shell/`) заменяет разрозненные скрипты на `bash` или в стиле `zx` полностью типизированной, верифицируемой средой выполнения, которая масштабируется от одноразовых однострочников до долговременных демонов. Всё нижеследующее предполагает один импорт:

```verum
mount core.shell.*;
```

Он добавляет в область видимости исполнитель (`run`, `sh`, `Executor`), вспомогательные средства структурированного параллелизма (`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`), потоковую обработку (`stream_lines`), типизированные DSL команд (`git`, `docker`, `kubectl`), встроенные команды (`cp`, `which`, `mkdir_p`), интерактивные запросы (`input`, `confirm`, `password`), индикаторы прогресса (`Progress`, `Spinner`) и конфигурационные помощники с типами-уточнениями.

Полный справочник API см. в [stdlib → shell](../stdlib/shell.md).

## Быстрый старт {#quick-start}

Безопасно экранируйте недоверенные аргументы для POSIX-оболочек с помощью
`Escaper.posix` и проверяйте синтаксис команд через `validate_sh`:

```verum
mount core.shell.escape.{Escaper, validate_sh};

fn main() {
    assert(Escaper.posix_safe_unquoted(&"plain-arg"));
    assert(!Escaper.posix_safe_unquoted(&"hello world"));

    let escaped = Escaper.posix(&"'; rm -rf /");
    assert(escaped.starts_with(&"'"));
    assert(escaped.ends_with(&"'"));
    assert(validate_sh(&"echo hello"));
    print(f"shell ok: {escaped}");
}
```

## Выбор API для выполнения команд оболочки {#choosing-a-shell-api}

| Задача | API | Автоэкранирование? | Примечания |
|---|---|---|---|
| Быстрая команда с интерполяцией переменных | `sh#"cmd ${arg}".run_check().await?` | Да (`ShellEscape`) | Выбор по умолчанию; завершается ошибкой при ненулевом коде возврата |
| Проверить код возврата без ошибки при ненулевом коде | `sh#"cmd ${arg}".run().await` | Да (`ShellEscape`) | Возвращает `ShellResult` напрямую с `code()`, `success()`, `text()`, `stderr()` |
| Построчная потоковая обработка большого stdout | `stream_lines(cmd)` | Да | Константное потребление памяти для чтения логов и длинных конвейеров |
| Программные аргументы, переменные окружения, таймауты, повторы | `Executor` / `Pipeline` | Да (список argv) | Лучше всего подходит для переиспользуемых библиотек и структурированных конвейеров |
| Типизированные построители подкоманд | `core.shell.dsl.{git, docker, kubectl}` | Да | Типизированные флаги и структурированный вывод для распространённых CLI-инструментов |

## Диспетчеризация тегированных литералов с автоэкранированием {#tagged-literal-dispatch-with-auto-escape}

Базовым примитивом служит тегированный литерал `sh#"..."`. Каждое выражение `${expr}` внутри литерала автоматически пропускается через протокол `ShellEscape`, поэтому пользовательские данные не могут вырваться из экранированной формы:

`sh#"..."` конструирует значение `ShellCommand` — уже автоэкранированное, но ещё не запущенное. Его выполнение — это отдельный явный шаг (`.run()` или `.run_check()`, оба `async`), считывающий активный локальный для потока `ShellContext` (`core.shell.context.current_shell_context()`, либо передайте явный контекст через `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // безопасно — даже если user_input равно "'; rm -rf /"
    Result.Ok(())
}
```

Когда вам действительно нужно подставить неэкранированный текст команды оболочки (редко, опасно), используйте `$unsafe{...}` внутри блока `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Быстрые рецепты {#quick-recipes}

### Запуск команды и захват вывода {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout без завершающих пробелов
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Конвейер из нескольких команд {#pipe-through-several-commands}

У `Text` нет метода `parse` — преобразование реализовано как протокол `from_str`, вызываемый **на целевом типе**, а не по цепочке от исходной строки:

```verum
async fn feature_commit_count() -> Result<Int, ShellError> {
    let result = sh#"git log --oneline | grep feat: | wc -l".run_check().await?;
    let count: Int = Int.from_str(&result.text()).map_err(|e| ShellError.ParseError {
        command: "git log --oneline | grep feat: | wc -l".to_text(),
        format:  "int".to_text(),
        cause:   e.message,
    })?;
    Result.Ok(count)
}
```

### Разбор JSON-вывода в типизированное значение {#parse-json-output-into-a-typed-value}

Универсальной возможности «разобрать JSON-текст как тип `T`» нет. Единственный в стандартной библиотеке протокол десериализации JSON в значение (`JsonDeserialize<T>`) относится к экстрактору тела HTTP-запроса в Weft — он привязан к проверкам `Content-Type` и кодам состояния HTTP и недоступен для произвольного текста. В общем случае доступна функция `core.encoding.json.parse`, возвращающая нетипизированное дерево `JsonValue`, которое вы обходите вручную:

```verum
mount core.encoding.json.{parse, JsonValue, JsonError};

type Pod is { name: Text, ready: Bool };

async fn pod_count() -> Result<Int, ShellError> {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get("items") {
            Maybe.Some(JsonValue.JsonArray(items)) => items.len(),
            _ => 0,
        },
        _ => 0,
    };
    Result.Ok(count)
}
```

Если вашей программе нужны полноценные записи `Pod`, а не только количество, расширьте приведённую выше ветвь `match` по полям (`JsonValue.JsonString` для `name`, `JsonValue.JsonBool` для `ready`); на сегодняшний день за пределами обработчиков Weft автоматического `@derive` для этого нет.

### Параллельный запуск команд {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Потоковая обработка долгого вывода {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Для очень быстрых производителей используйте ограниченный вариант с явной политикой переполнения:

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1",
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### Отмена с периодом корректного завершения {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

Исполнитель сначала отправляет `SIGTERM`, ждёт до `5s` корректного завершения, затем переходит к `SIGKILL` — в соответствии со стандартными соглашениями завершения процессов в Unix.

### Повтор с экспоненциальной задержкой {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## Типизированные DSL команд {#typed-command-dsls}

Для часто вызываемых утилит отдавайте предпочтение алгебраическим типам команд вместо произвольного `sh#`. Каждый DSL предоставляет атомы аргументов с типами-уточнениями и метод `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Некорректные URL и спецификации веток (refspec) отклоняются при конструировании:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — нарушено ограничение уточнения
```

### Docker {#docker}

```verum
let image = DockerImage.parse("myorg/api:1.2.3")?;
docker(DockerCmd.Run {
    image, cmd: ["serve"],
    env: [("PORT", "8080")],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Maybe.Some("api"),
}).await?;
```

### Kubectl {#kubectl}

DSL для `kubectl` параметризован маркерным типом `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), который
предоставляет имя ресурса и флаги возможностей (`supports_logs()`,
`supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

При рендеринге `KubectlCmd.Logs` или `KubectlCmd.Exec` метод `render()`
проверяет `R.supports_logs()` и `R.supports_exec()` во время выполнения и
вызывает панику при вызове на ресурсе, не поддерживающем данную операцию
(например, `KubectlCmd<ConfigMap>.Logs`).

## Встроенные команды (без запуска процессов) {#built-ins-no-spawning}

Реализации распространённых файловых операций на чистом Verum. Быстрее порождения `cp`/`rm`/`which` на каждый вызов и одинаково переносимы между платформами:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Конфигурации с типами-уточнениями {#refinement-typed-configurations}

Модуль `core/shell/verify.vr` предоставляет переиспользуемые атомы уточнений. Конструкторы возвращают `Err` при некорректном вводе. `NonEmpty.from_list` принимает список по значению и возвращает `ShellError.SpawnFailed` для пустого ввода. Для непустого ввода `first()` заимствует первый элемент, а `into_list()` возвращает элементы в исходном порядке.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` также проверяет имя сервиса, версию, пространство имён, расширение манифеста и таймаут.

## Интерактивные запросы {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Индикаторы прогресса {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> {
    let mut progress = Progress.new("Building", 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released");
    Result.Ok(())
}
```

Запускайте индикатор вращения (spinner) из задачи на активном рантайме. Загрузка может удерживать возвращённый дескриптор до события завершения. Верните будущее остановки планировщику, чтобы вывести итоговое число байтов после остановки анимации. Удаление дескриптора отменяет анимацию и очищает строку.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Разрешения (заголовок файла) {#permissions-frontmatter}

Для автономных скриптов Verum, запускаемых через `verum` или `verum run`,
объявляйте принудительно применяемые разрешения в блоке TOML-метаданных
`// /// script` (а также расширяйте или переопределяйте их флагами `--allow`,
`--allow-all` и `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Полную грамматику разрешений CLI для Tier 0 и Tier 1 AOT см. в разделе
[Режим скриптов — Песочница скриптов с разрешениями](../getting-started/script-mode.md#frontmatter).

На уровне библиотеки функции `core.shell.permissions.parse_frontmatter` и
`bootstrap_from_file` также разбирают директивы `// !@permission(...)` в
`PermissionSet` / `ShellContext`, который можно проверять напрямую (`check_run`,
`check_fs_read`, `check_fs_write`, `check_net`, `check_env`):

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## Областной `ShellContext` и тестирование с моками {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` управляет потокобезопасным стеком значений `ShellContext`
(рабочий каталог, аддитивные переопределения окружения, диалект оболочки,
разрешения и `MockLayer`), который автоматически считывается функциями `sh`,
`sh_check`, `run`, `sh_with_cancel`, `run_with_cancel` и литералами
`sh#"..."`:

- **Синхронная область**: `with_shell_context(ctx, || { ... })` помещает `ctx` в
  стек, выполняет замыкание и восстанавливает предыдущий контекст при возврате
  или раскрутке стека.
- **RAII-охранник (идеален для `async fn`)**:
  `let _guard = ShellContextGuard.enter(ctx);` помещает `ctx` в стек и
  автоматически извлекает его при удалении `_guard` (или раньше через
  `guard.release()`). Считать текущий снимок можно в любой момент с помощью
  `current_shell_context()`.
- **Явные диспетчеры на вызов**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` и `ShellCommand.{run_in, run_check_in}` выполняются под
  явным `&ShellContext`, не затрагивая стек окружения — идеальный вариант для
  конкурентных задач в `nursery`.
- **Привязанный `Executor`**: `Executor.new().with_context(ctx)` напрямую
  привязывает `ShellContext` к конвейеру таймаутов, повторов и отмены
  исполнителя.

Конструируйте заготовленные ответы `ShellContext.mock([...])`, чтобы
тестировать логику оболочки герметично без порождения реальных процессов:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Областной контекст окружения через RAII-охранник (перехватывает sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Явная диспетчеризация на вызов (без мутации окружения):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor, привязанный к мок-контексту:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Используйте `ShellContext.for_tests()` для строгого пустого слоя моков в паре с
`PermissionSet.deny_all()`, а `cd(&path)` / `set_env(&key, &val)` — для
получения изменённых контекстов из `current_shell_context()`. Приоритет
сопоставления (точное совпадение → подстрока → маска `"*"`) и `recorded_calls()`
описаны в разделе
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts).

## Смотрите также {#see-also}

- [stdlib → shell](../stdlib/shell.md) — полный справочник API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — реализация
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — покрытие проверкой типов
