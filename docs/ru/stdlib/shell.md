---
sidebar_position: 26
title: "core.shell — типизированные сценарии оболочки"
description: "Фреймворк Verum для сценариев оболочки — тегированные литералы sh#\"...\", типизированные Pipeline / Transducer, DSL GitCmd / DockerCmd, ресурсы под управлением CBGR (FD), контекст оболочки с типизированными разрешениями."
status: regression-only
slug: "/ru/docs/stdlib/shell"
locale: "ru"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — типизированные сценарии оболочки {#core-shell-typed-shell-scripting}

`core.shell` — это фреймворк Verum для написания сценариев оболочки. Это
практический эквивалент `bash` / `zsh` / `fish`, дополненный строгой
типизацией, которую Verum привносит в системные задачи: каждая команда
возвращает типизированный `ShellResult`, каждый файловый дескриптор — это
ресурс под управлением CBGR, каждое разрешение — типизированная возможность
(capability), а каждая внешняя команда допускает подмену через `MockLayer`
для тестирования.

Фреймворк ориентирован на сценарии уровня оболочки (задач, для которых
обычно используют `bash`), без компромиссов в гарантиях верификации,
отличающих Verum как системный язык. Сценарий `core.shell` на 20 строк
получает типы-уточнения, дисциплину возможностей (capabilities) и
опциональную формальную верификацию наряду с привычной эргономикой оболочки.

## 1. Единый импорт {#1-single-import-surface}

```verum
mount core.shell.*;
```

После этой единственной строки импорта вызывающему коду доступны:

- `sh#"..."` — запуск команд оболочки через тегированный литерал (на уровне парсера)
- `sh()` / `sh_check()` / `run()` — исполнители на уровне функций
- `Executor` — исполнитель команд с поддержкой таймаутов, повторов и отмены
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — конкурентное выполнение
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — потоковая передача строк
- `Pipeline<A,B>` — типизированный конструктор для текучих конвейеров
- `Transducer<A,B>` — компонуемые операторы потоков
- `GitCmd` / `DockerCmd` — типизированные DSL для команд
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — встроенные команды
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — ресурсы под управлением CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — примитивы внедрения зависимостей (DI)
- `Escaper` / `ShellEscape` / `ShellRaw` — протокол экранирования
- `ShellResult` / `ShellError` — типы возврата и ошибок

## 2. Три функции исполнения {#2-the-three-executor-functions}

| Функция | Возвращает | Поведение |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Выполняет текст команды оболочки и захватывает stdout, stderr и код завершения. Ошибка запуска даёт результат с кодом выхода 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Выполняет текст команды оболочки и возвращает ошибки запуска вызывающему коду. Завершённый дочерний процесс сохраняет свой код выхода. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Передаёт `List<Text>` аргументов напрямую программе и захватывает её вывод. |

Используйте `result.code()`, `result.stdout()` и `result.stderr()` для проверки завершённого процесса. Вызов `result.ok()` преобразует неуспешный выход в `ShellError.NonZeroExit` с командой, статусом и stderr.

### Повторное выполнение команды {#retrying-a-command}

`Executor.new().sh(&command).await` и `Executor.new().run(&program, args).await` возвращают статус завершённого дочернего процесса, включая ненулевой код выхода. Настройте `with_retry(policy)`, чтобы считать такой выход ошибкой `ShellError.NonZeroExit`. Предикат получает ошибку, пока доступна ещё одна попытка. Первый запуск засчитывается в лимит. Последующая успешная попытка возвращает собственный вывод. Отклонённый или исчерпанный повтор возвращает последнюю ошибку.

`with_timeout(duration)` задаёт единый предельный срок на все попытки и задержки между ними. `with_cancel(token)` также принимает отмену от вызывающего кода. Любой из них может прервать задержку перед повтором. При отмене работающей команды исполнитель останавливает дочерний процесс и возвращает `ShellError.Cancelled`.

Вызывающий код в другом модуле может сконструировать вариант `ShellError` или
связать его именованные поля в `match`. Каждый вариант указывает связанную
команду в публичном поле `command: Text`.

| Вариант | Другие публичные поля |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Шаблоны путей файловой системы (globbing) {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` возвращает
отсортированные значения `PathBuf` для совпадений внутри явно указанного
базового каталога. `glob`, `glob_files` и `glob_dirs` используют рабочий
каталог процесса и исключают имена, начинающиеся с точки. `glob_with_hidden`
позволяет вызывающему коду включить их. `glob_files` выбирает обычные файлы, а
`glob_dirs` — каталоги. Символическая ссылка может совпадать с типом своей
цели. Обход заходит в реальные каталоги и пропускает спуск по ссылкам, включая
ссылки на предков. Некорректный шаблон возвращает `ShellError.SpawnFailed`.

`*` остаётся в пределах одного компонента пути. Завершающий `**` может
поглотить весь оставшийся путь, включая разделители. В `**/file` префикс
соответствует нулю или более полным компонентам каталогов. Шаблон совпадает с
`file` и `src/file` и исключает `profile`. Подстановочный знак `?` соответствует
одному байту.

## 3. Запуск оболочки через тегированный литерал {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` конструирует значение `ShellCommand`, не запуская команду сразу;
для выполнения вызовите `.run().await` или `.run_check().await?`. Каждая
интерполяция `${expr}` автоматически экранируется через `Escaper` /
`ShellEscape`, чтобы встроенные значения оставались одиночными безопасными
аргументами оболочки. Используйте `$unsafe{expr}` внутри блока `unsafe` только
при намеренной подстановке доверенного синтаксиса оболочки.

## 4. Типизированные конвейеры + трансдьюсеры {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` возвращает `Pipeline<Text, Text>`, командные этапы которого
соединяются через каналы оболочки (`|`), а строковые этапы (`with_filter`,
`with_map`, `with_take`, `with_drop`, `with_transducer`) выполняются в
объявленном порядке над перехваченным stdout. `core.base.iterator.Transducer<A, B>`
преобразует редьюсер над `B` в редьюсер над `A`. Каждый вызов выбирает
собственный тип аккумулятора.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` потребляет
список в порядке следования элементов. Тождественное преобразование передаёт
каждый элемент приёмнику `sink`. Возврат `ReduceResult.Reduced(acc)`
останавливает обработку до следующего элемента. Пустой список возвращает
начальный аккумулятор без вызова приёмника.

Передайте `counter` в качестве приёмника, чтобы подсчитать элементы начиная с
заданного целого числа.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` освобождает элемент и возвращает `ReduceResult.Continue(())`.
Синхронный редьюсер требует синхронной очистки для своего входного типа.

Для свёртки с состоянием передайте операцию и состояние вызывающего кода
отдельно в `transduce_stateful(inputs, operation, &mut state, initial, sink)`.
Операция получает приёмник и изменяемое состояние один раз — до первого
элемента. Возвращённый редьюсер обрабатывает элементы по порядку и
останавливается на `Reduced`. `StatefulTransducer.new(initial_state, operation)`
объединяет их в пару для хранения. Используйте
`let (mut state, operation) = stage.into_parts();`, чтобы извлечь оба компонента
по значению и проверить состояние после свёртки. Если аккумулятор хранит
ссылку, объект по ссылке должен оставаться живым, пока используется результат.

## 5. Типизированные DSL для команд — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` и `DockerCmd` — это СУММЫ ТИПОВ с вариантами-записями, а не текучие
конструкторы (fluent builders): вы выбираете подкоманду и заполняете её поля.
Они также не выполняются сами по себе — `render()` формирует экранированный
текст команды, а `sh` запускает его. Ни у одного из этих типов нет `.run()`,
как и конструкторов `GitCmd.log()` / `DockerCmd.build(..)`.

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
    build_args: [("VERSION", "1.2.3")],   // ПОЛЕ, а не шаг `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

Ценность такого DSL заключается в РЕНДЕРИНГЕ: каждое поле проходит через
правила экранирования целевой среды (`render_for(flav)` выбирает другой
`ShellFlavour`), поэтому имя ветки или тег, содержащие пробел или кавычку, не
могут вырваться за пределы своего аргумента.
Каждое поле варианта соответствует типизированному флагу или операнду, поэтому
опечатки в именах выявляются как ошибки компиляции.

## 6. Ресурсы под управлением CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` и `SharedFd` владеют своими дескрипторами ОС
и освобождают их автоматически при уничтожении (`close`, `unlink`, снятие
рекомендательной блокировки) без церемонии с `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // эксклюзивная блокировка удерживается на время жизни `lock`
    do_critical_work();
}  // блокировка снимается здесь автоматически
```

## 7. Разрешения оболочки {#7-shell-permissions}

`PermissionSet` хранит отдельные правила для запуска программ, чтения и записи
путей, сетевых обращений к хостам и доступа к переменным окружения. Постройте
политику с помощью `PermissionSet.deny_all()` и включите каждую нужную
возможность. Каждый метод `with_*` заменяет список разрешений для этой
возможности. Пустой список запрещает все запросы к данной возможности.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Передайте политику в `ShellContext.with_permissions`. Исполнитель команд
проверяет программу перед запуском процесса и возвращает
`ShellError.PermissionDenied`, если проверка не пройдена. Правила для программ
принимают точную команду или её базовое имя (basename). Правила окружения
сопоставляют полное имя переменной.

Используйте `with_fs_read` и `with_fs_write` для правил путей. Обе проверки
сравнивают абсолютный путь после лексической нормализации. Буквальный каталог
покрывает все вложенные пути. Glob-шаблоны, такие как `/project/out/*.log`,
выбирают совпадающие пути. Символические ссылки разрешаются файловой системой,
когда вызывающий код обращается по пути.

Используйте `with_net` для точных имён хостов, доменных масок и сетей IPv4 или
IPv6. Добавьте порт, чтобы ограничить правило, например `*.example.invalid:443`
или `[::1]:22`. Вызывающий код, передающий нулевой порт, запрашивает проверку
только по хосту.

`core.shell.permissions.parse_frontmatter` считывает директивы
`// !@permission(...)`, начиная с политики полного запрета и собирая
перечисленные разрешения. Сценарий без директивы получает
`PermissionSet.unrestricted()`. Для принудительных разрешений CLI на уровнях
Tier 0 и Tier 1 AOT используйте TOML-метаданные `// /// script` с полем
`permissions = [...]` и флаги `verum run --allow` / `--deny-all` (см.
[Режим скриптов](../getting-started/script-mode.md#frontmatter)).

## 8. `MockLayer` — тестируемые сценарии оболочки {#8-mocklayer-testable-shell-scripts}

Слой-заглушка строится из списка `MockResponse` и передаётся в `ShellContext`
через статический конструктор — цепочечного конструктора `.mock(pattern, output)`
нет:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` и
`MockResponse.failure(pattern, stderr, code)` — два доступных конструктора.
Шаблон сначала проверяется на точное совпадение, затем по подстроке; `"*"`
служит универсальным правилом (catch-all). `ShellContext.lenient_mock([..])` —
то же самое с выключенным `strict_no_match`, поэтому несовпавшая команда
передаётся настоящей оболочке вместо выброса ошибки.

:::caution{title="Пока не подключено к системе контекстов"}
`provide ShellContext = ctx;` пока не доходит до `sh()` / `sh_check()`.
Обе функции разрешают свой контекст, вызывая `ShellContext.default()`
ВНУТРИ (`core/shell/exec.vr`), поэтому предоставленный mock-контекст
конструируется, а затем игнорируется — команда всё равно запускается по-настоящему.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` указывает то же
самое в собственном комментарии и является спецификацией `typecheck-pass`
именно по этой причине: она фиксирует поверхность конструирования, которая
УЖЕ поставляется, и не заявляет диспетчеризацию, которая пока не реализована.

Пока эта связка не появится, используйте слой-заглушку через `ShellContext`,
передаваемый явно, и считывайте результаты из `ShellResult` —
`.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Фоновые задания {#9-background-jobs}

Вызывайте `background(command)` или `background_with_grace(command, grace)`
внутри работающей асинхронной задачи. Задание принимает владение текстом
команды и немедленно возвращает `JobHandle`. Используйте `command()` для
просмотра отправленной команды и `is_finished()` для проверки её состояния.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

И `wait()`, и `kill()` поглощают дескриптор и возвращают футуру `JobWait`.
Дождитесь её через `await`, чтобы получить `Result<ShellResult, ShellError>`.
Обычное завершение сохраняет код выхода процесса, включая ненулевой, вместе со
stdout и stderr. Отмена вступает в силу по запросу. Работающему процессу
даётся указанный льготный период (grace period) на завершение, после чего
среда выполнения принудительно завершает его и собирает статус (reap).

`parallel(commands).await` возвращает результат каждой команды в порядке
входного списка. `parallel_bounded(commands, limit).await` удерживает не более
`limit` одновременно выполняющихся команд, если предел положителен. Обе
функции сохраняют код завершения каждого завершившегося процесса.

`fail_fast(commands).await` возвращает успешные результаты в порядке входного
списка. Если одна команда завершается ошибкой, пока более ранняя ещё работает,
группа отменяет её соседей и ждёт их очистки перед возвратом первой
наблюдаемой ошибки. Ненулевой выход даёт `ShellError.NonZeroExit` с исходным
статусом и stderr.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` запускает команды в
питомнике (nursery) и возвращает по одному результату на каждый вход. Команда,
завершившаяся неуспешно, помещает `ShellError.NonZeroExit` на свою позицию.
Питомник сообщает о собственных ошибках задач через внешний `Result`.

## 10. Потоковое чтение — ограниченные читатели строк {#10-streaming-bounded-line-readers}

Вызывайте `core.shell.stream.stream_lines_bounded(&command, config).await` из
активного `AsyncRuntime`. Функция запускает команду оболочки и возвращает
`Result<LineStream, ShellError>`. Получатель выдаёт строки stdout в кодировке
UTF-8. Концы строк удаляются, а последняя строка может оканчиваться на EOF.
Некорректный UTF-8 порождает `ShellError.SpawnFailed`, содержащий команду.

`StreamConfig.default()` буферизует до 256 строк, читает порциями до 8192
байт и ограничивает общий объём stdout величиной 16 МиБ, включая символы
конца строки. Заполненный буфер заставляет производителя ожидать.
`StreamConfig.lossy(capacity)` при заполнении отбрасывает самую старую
буферизованную строку. `StreamConfig.sampled(capacity, interval)` сохраняет
первую строку, а затем по одной строке через каждые `interval` позиций.
Ёмкость и интервал должны быть положительными.

`stream.collect().await` вычитывает `LineStream` в
`Result<List<Text>, ShellError>`. Вызовите `await` на `stream.job.wait()` для
получения кода завершения команды. Асинхронный генератор `stream_lines(&command)`
использует ограниченную предвыборку и не имеет ограничения на общий объём
байтов.

### Отслеживание путей {#watching-paths}

`core.shell.watch.watch(pattern)` опрашивает текущий каталог каждые 200 мс.
Используйте `watch_with(pattern, interval, filter)`, чтобы изменить интервал
или настроить `WatchFilter`. Основной glob и любой шаблон фильтра сопоставляют
пути относительно отслеживаемого каталога. Используйте `/` между компонентами
в glob-шаблоне.

`WatchFilter.default()` пропускает существующие пути и использует окно
подавления дребезга (debounce) в 100 мс. `with_initial(true)` сообщает о
существующих совпадениях как о `Created`. `with_pattern(pattern)` дополнительно
сужает совпадения. `with_debounce(window)` публикует итоговые изменения при
первом сканировании в момент или после истечения окна. Изменение, откатившееся
до этого сканирования, не порождает события. Нулевое окно публикует изменения
на том же сканировании, которое их обнаружило. Опрос сравнивает времена
модификации с разрешением в одну секунду.

Запускайте наблюдатель внутри активного `AsyncRuntime`. В macOS `watch_native(pattern)`
использует kqueue для подписки на пути, совпавшие при запуске. Нативное
переименование передаёт путь, сообщённый ОС. Нативные модификации передают
`Maybe.None` для обеих временных меток. Модификации при опросе передают
`Maybe.Some` с предыдущей и текущей метками времени Unix.

Считывайте событие с помощью `handle.receiver.recv_fut().await`. Ожидание
`handle.job.kill()` запрашивает отмену и возвращает `ShellError.Cancelled`
после остановки рабочего потока. Получатель событий закрывается при завершении
рабочего потока. Дождитесь `handle.job.wait()`, чтобы увидеть ошибку регистрации
или файловой системы.

Нативный бэкенд Linux выбирает inotify и в настоящее время не компилируется.
В Windows `watch_native` переключается на наблюдатель с опросом, использующий
`core.io.fs.read_dir` и `core.io.fs.metadata` поверх нативных дескрипторов
поиска каталогов и запросов сведений о файлах Windows.

## 11. Перекрёстные ссылки {#11-cross-references}

- [Сборник рецептов → CLI-инструмент](../cookbook/cli-tool.md) — создание
  полноценного CLI-приложения с помощью `core.shell`.
- [Сборник рецептов → Сценарии оболочки](../cookbook/shell-scripting.md) —
  рецепты для `core.shell`.
- [Учебники → CLI-инструмент](../tutorials/cli-tool.md) — пошаговое
  руководство.
- [Stdlib → io](./io.md) — основа файлового ввода-вывода.
- [Stdlib → context](./context.md) — механизм DI для `ShellContext`.
- [Язык → система контекстов](../language/context-system.md) —
  базовая языковая поверхность.
- [Архитектурные типы → Capability](../architecture-types/primitives/capability.md)
  — архитектурный аналог `PermissionSet`.
