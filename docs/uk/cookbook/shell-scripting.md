---
title: Скрипти оболонки
description: Скрипти оболонки промислової якості з типобезпечним екрануванням, структурованою конкурентністю, типізованими DSL команд і верифікацією.
locale: "uk"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/uk/docs/cookbook/shell-scripting"
---

# Скрипти оболонки {#shell-scripting}

Фреймворк скриптів оболонки у Verum (`core/shell/`) замінює ситуативні `bash`-
або `zx`-подібні скрипти повністю типізованим, верифікованим середовищем виконання, яке масштабується
від одноразових однорядкових команд до довгоживучих демонів. Усе подальше
передбачає єдиний імпорт:

```verum
mount core.shell.*;
```

Це вводить у область видимості виконавець (`run`, `sh`, `Executor`), допоміжні засоби
структурованої конкурентності (`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`), потокове читання (`stream_lines`),
типізовані DSL команд (`git`, `docker`, `kubectl`), вбудовані утиліти (`cp`, `which`,
`mkdir_p`), інтерактивні запити (`input`, `confirm`, `password`), індикатори
прогресу (`Progress`, `Spinner`) та допоміжні засоби конфігурації з типами-уточненнями.

Повний довідник API див. у
[stdlib → shell](../stdlib/shell.md).

## Швидкий старт {#quick-start}

Безпечно екрануйте недовірені аргументи для оболонок POSIX за допомогою
`Escaper.posix` і перевіряйте синтаксис команд через `validate_sh`:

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

## Вибір API для виконання команд оболонки {#choosing-a-shell-api}

| Потреба | API | Автоекранування? | Примітки |
|---|---|---|---|
| Швидка команда з інтерпольованими змінними | `sh#"cmd ${arg}".run_check().await?` | Так (`ShellEscape`) | Вибір за замовчуванням; завершується помилкою при ненульовому коді виходу |
| Перевірка коду виходу без збою на ненульовому значенні | `sh#"cmd ${arg}".run().await` | Так (`ShellEscape`) | Повертає `ShellResult` напряму з `code()`, `success()`, `text()`, `stderr()` |
| Потокове читання великого `stdout` рядок за рядком | `stream_lines(cmd)` | Так | Константна пам’ять для відстеження логів або великих конвеєрів |
| Програмні аргументи, змінні середовища, таймаути, повтори | `Executor` / `Pipeline` | Так (список `argv`) | Найкраще для повторно використовуваних бібліотек і структурованих конвеєрів |
| Типізовані конструктори підкоманд | `core.shell.dsl.{git, docker, kubectl}` | Так | Типізовані прапорці та структуровані виводи для поширених CLI-утиліт |

## Диспетчеризація тегованих літералів з автоекрануванням {#tagged-literal-dispatch-with-auto-escape}

Основним примітивом є тегований літерал `sh#"..."`. Кожен `${expr}`
усередині літерала автоматично проходить через протокол
`ShellEscape`, тож дані користувача не можуть вийти
за межі форми в лапках:

`sh#"..."` створює значення `ShellCommand` — автоекрановане, але ще не
запущене. Його виконання — це окремий явний крок (`.run()` або
`.run_check()`, обидва `async`), який зчитує активний локальний для потоку
`ShellContext` (`core.shell.context.current_shell_context()`, або передайте
явний контекст через `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // безпечно — навіть якщо user_input це "'; rm -rf /"
    Result.Ok(())
}
```

Коли справді потрібно підставити неекранований текст оболонки (рідко, небезпечно),
використовуйте `$unsafe{...}` усередині блока `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Швидкі рецепти {#quick-recipes}

### Запуск команди та захоплення виводу {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, без крайніх пробілів
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Конвеєр через кілька команд {#pipe-through-several-commands}

`Text` не має методу `parse` — перетворення відбувається через протокол `from_str`, що викликається
**на цільовому типі**, а не ланцюжком від вихідного рядка:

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

### Розбір JSON-виводу в типізоване значення {#parse-json-output-into-a-typed-value}

Загального механізму «розібрати JSON-текст як тип `T`» немає. Єдиний
у стандартній бібліотеці протокол перетворення типізованого JSON у значення (`JsonDeserialize<T>`) належить
екстрактору тіла HTTP-запиту Weft — він прив'язаний до перевірок `Content-Type`
і кодів стану HTTP і недоступний для довільного тексту. Для загального використання
є `core.encoding.json.parse`, яка повертає нетипізоване дерево `JsonValue`, що обходиться вручну:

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

Якщо вашій програмі потрібні повні записи `Pod`, а не їхня кількість, розширте
гілку `match` вище поле за полем (`JsonValue.JsonString` для `name`,
`JsonValue.JsonBool` для `ready`); наразі немає механізму derive, який робив би це за
вас поза шляхом обробників Weft.

### Паралельний запуск команд {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Потокове читання довготривалого виводу {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Для дуже швидких постачальників використовуйте обмежений варіант із явною політикою переповнення:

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

### Скасування з пільговим періодом {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

Виконавець спочатку надсилає `SIGTERM`, чекає до `5s` на коректне завершення,
а потім переходить до `SIGKILL` — відповідно до стандартних угод Unix щодо завершення процесів.

### Повторна спроба з експоненційною затримкою {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## Типізовані DSL команд {#typed-command-dsls}

Для інструментів, що викликаються часто, надавайте перевагу алгебраїчним типам команд замість
довільного `sh#`. Кожен DSL надає атоми аргументів із типами-уточненнями та
метод `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Некоректні URL і refspec відхиляються на етапі конструювання:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — порушено уточнення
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

DSL для kubectl параметризований маркерним типом `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), який надає
іменник ресурсу та прапорці можливостей (`supports_logs()`, `supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Під час рендерингу `KubectlCmd.Logs` або `KubectlCmd.Exec` метод `render()`
перевіряє `R.supports_logs()` та `R.supports_exec()` у runtime і панікує в разі
виклику на ресурсі, який не підтримує цю операцію (наприклад,
`KubectlCmd<ConfigMap>.Logs`).

## Вбудовані засоби (без породження процесів) {#built-ins-no-spawning}

Чисті Verum-реалізації поширених файлових операцій. Швидші за запуск
`cp`/`rm`/`which` на кожен виклик і однаково переносимі між платформами:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Конфігурації з типами-уточненнями {#refinement-typed-configurations}

`core/shell/verify.vr` надає багаторазові атоми уточнень. Конструктори
повертають `Err` на некоректних вхідних даних. `NonEmpty.from_list` приймає власницький список
і повідомляє `ShellError.SpawnFailed` для порожнього входу. Для непорожнього
входу `first()` позичає його перший елемент, а `into_list()` повертає
елементи в початковому порядку.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` також перевіряє назву сервісу, версію, простір імен,
розширення маніфесту й таймаут.

## Інтерактивні запити {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Індикатори прогресу {#progress-indicators}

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

Запускайте індикатор обертання (`Spinner`) із завдання на активному середовищі виконання. Завантаження може утримувати повернутий дескриптор до події завершення. Поверніть планувальнику майбутнє зупинки (`SpinnerStop`), щоб вивести підсумкову кількість байтів після зупинки анімації. Знищення дескриптора скасовує анімацію та очищає рядок.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Дозволи (frontmatter) {#permissions-frontmatter}

Для автономних скриптів Verum, що запускаються через `verum` або `verum run`,
оголошуйте примусові дозволи можливостей у TOML-блоці метаданих `// /// script`
(і розширюйте або перевизначайте їх прапорцями `--allow`, `--allow-all` чи
`--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Повну граматику дозволів CLI для Tier 0 і Tier 1 AOT див. у розділі
[Режим скриптів — Ізоляція скриптів за допомогою дозволів](../getting-started/script-mode.md#frontmatter).

На рівні бібліотеки `core.shell.permissions.parse_frontmatter` та
`bootstrap_from_file` також розбирають директиви `// !@permission(...)` у
`PermissionSet` / `ShellContext`, який можна перевіряти напряму (`check_run`,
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

## Стековий `ShellContext` та тестування з моками {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` керує потокобезпечним стеком значень `ShellContext`
(робочий каталог, адитивні перевизначення змінних середовища, діалект оболонки,
повноваження та `MockLayer`), які автоматично зчитують `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel` і літерали `sh#"..."`:

- **Синхронна область дії**: `with_shell_context(ctx, || { ... })` кладе `ctx`
  на стек, виконує замикання й відновлює попередній контекст при поверненні
  або розкручуванні стека.
- **Охоронець RAII (ідеально для `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  кладе `ctx` і автоматично знімає його при знищенні `_guard` (або раніше
  через `guard.release()`). Зчитуйте активний знімок у будь-який момент через
  `current_shell_context()`.
- **Явні по-викликові диспетчери**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` і `ShellCommand.{run_in, run_check_in}` виконуються під
  явним `&ShellContext`, не торкаючись фонового стека — ідеально для
  конкурентних задач у `nursery`.
- **Прив'язаний `Executor`**: `Executor.new().with_context(ctx)` прикріплює
  `ShellContext` безпосередньо до конвеєра таймаутів, повторів і скасування
  виконавця.

Формуйте заготовлені відповіді `ShellContext.mock([...])`, щоб герметично
тестувати shell-логіку без породження реальних процесів:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Фоновий контекст з областю дії через RAII-охоронець (перехоплює sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Явна диспетчеризація на виклик (без мутації фонового стека):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor, прив'язаний до підставного контексту:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Використовуйте `ShellContext.for_tests()` для строгого порожнього шару моків у парі
з `PermissionSet.deny_all()`, а `cd(&path)` / `set_env(&key, &val)` — щоб
виводити змінені контексти з `current_shell_context()`. Див.
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
щодо пріоритету зіставлення (точний збіг → підрядок → маска `"*"`) і
`recorded_calls()`.

## Дивіться також {#see-also}

- [stdlib → shell](../stdlib/shell.md) — повний довідник API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — реалізація
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — покриття перевіркою типів
