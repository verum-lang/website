---
sidebar_position: 26
title: "core.shell — типізований скриптинг оболонки"
description: "Фреймворк скриптингу оболонки Verum — теговані літерали sh#\"...\", типізовані Pipeline / Transducer, DSL-інтерфейси GitCmd / DockerCmd, керовані CBGR файлові дескриптори, контекст оболонки з типізованими дозволами."
status: regression-only
slug: "/uk/docs/stdlib/shell"
locale: "uk"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — типізований скриптинг оболонки {#core-shell-typed-shell-scripting}

`core.shell` — це фреймворк Verum для написання скриптів оболонки. Він є
практичним аналогом `bash` / `zsh` / `fish`, доповненим типізованою
дисципліною, яку Verum привносить у системні задачі: кожна команда повертає
типізований `ShellResult`, кожен файловий дескриптор є ресурсом під керуванням
CBGR (посилань з поколіннями та повноваженнями), кожен дозвіл є типізованою можливістю,
а кожна зовнішня команда підтримує `MockLayer` для тестування.

Фреймворк орієнтований на скрипти рівня оболонки (задачі, що зазвичай виконуються
на `bash`), без компромісів щодо гарантій верифікації, які виділяють
Verum серед системних мов. Скрипт `core.shell` на 20 рядків отримує
типи-уточнення, дисципліну можливостей та опціональну формальну
верифікацію поряд зі звичною ергономікою оболонки.

## 1. Поверхня єдиного імпорту {#1-single-import-surface}

```verum
mount core.shell.*;
```

Після цього одного рядка `mount` викликач отримує доступ до:

- `sh#"..."` — виклику оболонки через тегований літерал (на рівні парсера)
- `sh()` / `sh_check()` / `run()` — функцій-виконавців
- `Executor` — виконавця команд із підтримкою тайм-аутів, повторів і скасування
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — конкурентності
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — потокового читання
- `Pipeline<A,B>` — типізованого конструктора для конвеєрів у стилі fluent
- `Transducer<A,B>` — композиційних операторів потоків
- `GitCmd` / `DockerCmd` — типізованих DSL-інтерфейсів команд
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — вбудованих утиліт
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — ресурсів під керуванням CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — примітивів впровадження залежностей (DI)
- `Escaper` / `ShellEscape` / `ShellRaw` — протоколу екранування
- `ShellResult` / `ShellError` — типів результатів і помилок

## 2. Три функції-виконавці {#2-the-three-executor-functions}

| Функція | Повертає | Поведінка |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Виконує текст команди оболонки та перехоплює stdout, stderr і код виходу. Помилка запуску дає результат із кодом виходу 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Виконує текст команди оболонки та повертає помилки запуску викликачу. Завершений дочірній процес зберігає свій код виходу. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Передає `List<Text>` аргументів безпосередньо програмі та перехоплює її вивід. |

Використовуйте `result.code()`, `result.stdout()` та `result.stderr()`, щоб інспектувати завершений процес. Виклик `result.ok()` перетворює неуспішне завершення на `ShellError.NonZeroExit` із командою, статусом і stderr.

### Повторне виконання команди {#retrying-a-command}

`Executor.new().sh(&command).await` та `Executor.new().run(&program, args).await` повертають статус завершеного дочірнього процесу, включно з ненульовим кодом виходу. Налаштуйте `with_retry(policy)`, щоб трактувати такий вихід як `ShellError.NonZeroExit`. Предикат отримує помилку, доки доступна ще одна спроба. Перший запуск враховується в ліміт спроб. Наступна успішна спроба повертає власний вивід. Відхилений або вичерпаний повтор повертає останню помилку.

`with_timeout(duration)` застосовує один спільний дедлайн до всіх спроб і пауз між ними. `with_cancel(token)` також приймає скасування від викликача. Будь-яке з них може перервати затримку перед повтором. Коли запущена команда скасовується, виконавець зупиняє дочірній процес і повертає `ShellError.Cancelled`.

Викликач в іншому модулі може сконструювати варіант `ShellError` або зв'язати його
іменовані поля у `match`. Кожен варіант ідентифікує пов'язану команду
в публічному полі `command: Text`.

| Варіант | Інші публічні поля |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Пошук за шаблоном у файловій системі (globbing) {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` повертає відсортовані
значення `PathBuf` для збігів нижче вказаного базового каталогу. `glob`,
`glob_files` і `glob_dirs` використовують поточний робочий каталог процесу та
виключають імена, що починаються з крапки. `glob_with_hidden` дає викликачу змогу
включати їх. `glob_files` відбирає звичайні файли, а `glob_dirs` —
каталоги. Символічне посилання може відповідати типу своєї цілі. Обхід входить у реальні
каталоги й пропускає спуск крізь посилання, включно з посиланнями на предків.
Некоректний шаблон повертає `ShellError.SpawnFailed`.

`*` залишається в межах одного компонента шляху. Кінцевий `**` може поглинути весь
решту шляху включно з розділювачами. У `**/file` префікс відповідає нулю
або більше повних компонентів каталогу. Шаблон відповідає `file` і
`src/file` та виключає `profile`. Символ підстановки `?` відповідає одному байту.

## 3. Виклик оболонки через тегований літерал {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` конструює значення `ShellCommand`, не запускаючи його одразу; для
виконання викликайте `.run().await` або `.run_check().await?`. Кожна
інтерполяція `${expr}` автоматично екранується через `Escaper` / `ShellEscape`,
тому вбудовані значення залишаються єдиними безпечними токенами оболонки.
Використовуйте `$unsafe{expr}` у блоці `unsafe` лише для навмисної підстановки
довіреного синтаксису оболонки.

## 4. Типізовані конвеєри та трансдюсери {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` повертає `Pipeline<Text, Text>`, командні етапи якого з'єднуються
каналами оболонки (`|`), а рядкові етапи (`with_filter`, `with_map`,
`with_take`, `with_drop`, `with_transducer`) виконуються у вказаному порядку
над перехопленим stdout. `core.base.iterator.Transducer<A, B>` перетворює
редьюсер над `B` у редьюсер над `A`. Кожен виклик обирає власний тип акумулятора.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` поглинає
список у вхідному порядку. Тотожне перетворення передає кожен елемент у
приймач (`sink`). Повернення `ReduceResult.Reduced(acc)` зупиняє обробку перед наступним елементом.
Порожній список повертає початковий акумулятор без виклику приймача.

Передайте `counter` як приймач, щоб підрахувати елементи від початкового цілого числа.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` вивільняє елемент і повертає `ReduceResult.Continue(())`.
Синхронний редьюсер вимагає синхронного очищення для свого вхідного типу.

Для згортання зі станом передайте операцію та стан викликача окремо в
`transduce_stateful(inputs, operation, &mut state, initial, sink)`.
Операція отримує приймач і мутабельний стан один раз, перед першим
елементом. Повернутий редьюсер обробляє елементи по черзі й зупиняється на `Reduced`.
`StatefulTransducer.new(initial_state, operation)` поєднує їх у пару для зберігання.
Використовуйте `let (mut state, operation) = stage.into_parts();`, щоб повернути обидва
за значенням та інспектувати стан після згортання. Якщо акумулятор утримує
посилання, об'єкт, на який воно вказує, має залишатися живим, доки результат використовується.

## 5. Типізовані DSL команд — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` і `DockerCmd` — це СУМАРНІ ТИПИ з варіантами-записами, а не fluent-конструктори:
ви називаєте підкоманду та заповнюєте її поля. Вони також не виконують
команду самі — `render()` формує екранований текст команди, а `sh` її запускає.
У жодного з цих типів немає `.run()`, а також немає конструкторів `GitCmd.log()` /
`DockerCmd.build(..)`.

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // ПОЛЕ, а не крок `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

Цінність DSL полягає в РЕНДЕРИНГУ (`render()`): кожне поле проходить крізь
правила цитування хоста (`render_for(flav)` обирає інший `ShellFlavour`),
тому ім'я гілки чи тег із пробілом або лапками не можуть вирватися за межі свого аргументу.
Кожне поле варіанта відповідає типізованому прапорцю або операнду, тож одруки в
назвах виявляються як помилки компіляції.

## 6. Ресурси під керуванням CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` та `SharedFd` володіють своїми дескрипторами
ОС і звільняють їх автоматично при знищенні (`close`, `unlink`, зняття
рекомендаційного блокування) без церемонії `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // ексклюзивне блокування утримується протягом часу життя `lock`
    do_critical_work();
}  // блокування знімається тут автоматично
```

## 7. Дозволи оболонки {#7-shell-permissions}

`PermissionSet` зберігає окремі правила для запуску програм, читання та запису шляхів, звернення до хостів і доступу до змінних середовища. Створіть політику через `PermissionSet.deny_all()` та увімкніть кожну потрібну можливість. Кожен метод `with_*` замінює список дозволів для цієї можливості. Порожній список забороняє всі запити для цієї можливості.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Передайте політику до `ShellContext.with_permissions`. Виконавець команд перевіряє програму перед її запуском і повертає `ShellError.PermissionDenied`, якщо перевірка не пройдена. Правила програм приймають точну команду або її базове ім'я. Правила середовища зіставляються з повним іменем змінної.

Використовуйте `with_fs_read` та `with_fs_write` для правил шляхів. Обидві перевірки порівнюють абсолютний шлях після лексичної нормалізації. Буквальний каталог охоплює всіх своїх нащадків. Шаблони glob, як-от `/project/out/*.log`, обирають відповідні шляхи. Символічні посилання розв'язуються файловою системою, коли викликач використовує шлях.

Використовуйте `with_net` для точних хостів, доменів із маскою підстановки та мереж IPv4 або IPv6. Додайте порт, щоб обмежити правило, наприклад `*.example.invalid:443` або `[::1]:22`. Викликач, що передає нульовий порт, запитує перевірку лише хоста.

`core.shell.permissions.parse_frontmatter` читає директиви `// !@permission(...)`, починаючи з політики повної заборони (`deny_all`) та збираючи перелічені дозволи. Скрипт без директиви отримує `PermissionSet.unrestricted()`. Для примусових дозволів CLI на рівнях Tier 0 і Tier 1 AOT використовуйте TOML-метадані `// /// script` із `permissions = [...]` та прапорці `verum run --allow` / `--deny-all` (див. [Режим скриптів](../getting-started/script-mode.md#frontmatter)).

## 8. `MockLayer` — тестовані скрипти оболонки {#8-mocklayer-testable-shell-scripts}

Шар імітації будується зі списку `MockResponse` і передається до
`ShellContext` через статичний конструктор — ланцюжкового конструктора
`.mock(pattern, output)` немає:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` та
`MockResponse.failure(pattern, stderr, code)` — два конструктори.
Шаблон спочатку зіставляється точно, потім за підрядком; `"*"` є
загальним шаблоном. `ShellContext.lenient_mock([..])` робить те саме з вимкненим
`strict_no_match`, тож команда без збігу переходить до реальної
оболонки замість виклику помилки.

:::caution{title="Ще не підключено до системи контекстів"}
`provide ShellContext = ctx;` наразі ще не доходить до `sh()` / `sh_check()`.
Обидві функції визначають свій контекст викликом `ShellContext.default()`
ВНУТРІШНЬО (`core/shell/exec.vr`), тому наданий mock-контекст
конструюється, а потім ігнорується — команда все одно запускається по-справжньому.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` зазначає те саме
у власному коментарі й є специфікацією `typecheck-pass` саме з цієї
причини: вона фіксує поверхню конструювання, яка ВЖЕ реалізована, та
не заявляє про диспетчеризацію, якої ще немає.

Доки це підключення не буде реалізовано, використовуйте шар імітації через `ShellContext`,
який ви передаєте явно, і читайте результати з `ShellResult` —
`.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Фонові завдання {#9-background-jobs}

Викликайте `background(command)` або `background_with_grace(command, grace)` усередині активної асинхронної задачі. Завдання переймає володіння текстом команди й негайно повертає `JobHandle`. Використовуйте `command()`, щоб оглянути передану команду, та `is_finished()`, щоб перевірити її стан.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

І `wait()`, і `kill()` поглинають дескриптор і повертають футуру `JobWait`. Очікуйте її через `.await`, щоб отримати `Result<ShellResult, ShellError>`. Звичайне завершення зберігає код виходу процесу, включно з ненульовим кодом, разом зі stdout і stderr. Скасування набуває чинності за запитом. Запущений процес має вказаний пільговий період для завершення, перш ніж середовище виконання примусово завершить його та збере статус.

`parallel(commands).await` повертає результат кожної команди в порядку вхідних даних. `parallel_bounded(commands, limit).await` утримує одночасно до `limit` команд у роботі, коли ліміт додатний. Обидві функції зберігають код виходу кожного завершеного процесу.

`fail_fast(commands).await` повертає успішні результати в порядку вхідних даних. Якщо команда зазнає невдачі, поки раніша ще виконується, група скасовує її сусідів і чекає на їхнє очищення перед поверненням першої зафіксованої помилки. Ненульовий вихід дає `ShellError.NonZeroExit` із початковим статусом та stderr.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` запускає команди в nursery і повертає по одному результату на кожен вхід. Команда, що завершилася неуспішно, дає `ShellError.NonZeroExit` на своїй позиції. Помилки власних задач nursery передає через зовнішній `Result`.

## 10. Потокове читання — обмежені читачі рядків {#10-streaming-bounded-line-readers}

Викликайте `core.shell.stream.stream_lines_bounded(&command, config).await` з активного `AsyncRuntime`. Функція запускає команду оболонки й повертає `Result<LineStream, ShellError>`. Отримувач видає рядки stdout у кодуванні UTF-8. Переноси рядків видаляються, а останній рядок може закінчуватися на EOF. Некоректний UTF-8 породжує `ShellError.SpawnFailed` із командою.

`StreamConfig.default()` буферизує до 256 рядків, читає до 8192 байтів за раз і обмежує загальний обсяг stdout до 16 МіБ включно з переносами рядків. Повний буфер змушує виробника чекати. `StreamConfig.lossy(capacity)` відкидає найстаріший буферизований рядок при заповненні. `StreamConfig.sampled(capacity, interval)` зберігає перший рядок, а потім по одному рядку через кожні `interval` позицій. Ємність та інтервал мають бути додатними.

`stream.collect().await` вичерпує `LineStream` у `Result<List<Text>, ShellError>`. Очікуйте `stream.job.wait()` для отримання статусу виходу команди. Асинхронний генератор `stream_lines(&command)` використовує обмежене попереднє читання й не має обмеження на загальну кількість байтів.

### Спостереження за шляхами {#watching-paths}

`core.shell.watch.watch(pattern)` опитує поточний каталог кожні 200 мс. Використовуйте
`watch_with(pattern, interval, filter)`, щоб змінити інтервал або налаштувати
`WatchFilter`. Основний glob і будь-який шаблон фільтра зіставляються зі шляхами відносно
каталогу спостереження. Використовуйте `/` між компонентами в шаблоні glob.

`WatchFilter.default()` пропускає наявні шляхи й використовує вікно усунення брязкоту (debounce)
100 мс. `with_initial(true)` повідомляє про наявні збіги як про `Created`.
`with_pattern(pattern)` додатково обмежує збіги. `with_debounce(window)`
публікує підсумкові зміни при першому скануванні під час або після завершення вікна.
Зміна, що відкотилася до того сканування, не створює події. Нульове вікно
публікує зміни на тому самому скануванні, яке їх зафіксувало. Опитування порівнює
час модифікації з точністю до однієї секунди.

Запускайте спостерігач усередині активного `AsyncRuntime`. На macOS `watch_native(pattern)` використовує kqueue для підписки на шляхи, що збігаються під час запуску. Нативне перейменування несе шлях, повідомлений ОС. Нативні модифікації містять `Maybe.None` для обох часових міток. Модифікації при опитуванні містять `Maybe.Some` із попередніми та поточними часовими мітками Unix.

Читання події виконується через `handle.receiver.recv_fut().await`. Очікування `handle.job.kill()` запитує скасування й повертає `ShellError.Cancelled` після зупинки робочого потоку. Отримувач подій закривається при виході робочого потоку. Очікуйте `handle.job.wait()`, щоб зафіксувати помилку реєстрації або файлової системи.

Нативний бекенд Linux обирає inotify й наразі не компілюється. На Windows `watch_native` переходить на спостерігач з опитуванням, який використовує `core.io.fs.read_dir` і `core.io.fs.metadata` на базі нативних дескрипторів пошуку каталогів і запитів відомостей про файли Windows.

## 11. Перехресні посилання {#11-cross-references}

- [Книга рецептів → Інструмент CLI](../cookbook/cli-tool.md) — створення
  повноцінного CLI-застосунку за допомогою `core.shell`.
- [Книга рецептів → Скриптинг оболонки](../cookbook/shell-scripting.md) —
  рецепти `core.shell`.
- [Посібники → Інструмент CLI](../tutorials/cli-tool.md) — покроковий
  путівник.
- [Stdlib → io](./io.md) — основа файлового вводу-виводу.
- [Stdlib → context](./context.md) — механізм DI для
  `ShellContext`.
- [Мова → Система контекстів](../language/context-system.md) —
  базова мовна конструкція.
- [Типи архітектури → Capability](../architecture-types/primitives/capability.md)
  — архітектурний відповідник для `PermissionSet`.
