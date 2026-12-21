---
sidebar_position: 30
title: "core.cli — декларативный фреймворк для CLI"
description: "Создание утилит командной строки в стиле Verum: типизированные протоколы аргументов (FromArg / ValueEnum), плавный построитель AppBuilder.new, парсер на комбинаторах, диагностика опечаток, коды выхода в стиле sysexits и декларативный синтаксис @command."
status: regression-only
slug: "/ru/docs/stdlib/cli"
locale: "ru"
canonicalId: "stdlib/cli"
canonicalSha256: "d8f296fb2ace661d"
---

# `core.cli` — декларативный фреймворк для CLI {#core-cli-declarative-cli-framework}

`core.cli` — это первоклассный инструментарий Verum для создания утилит
командной строки. Он рассматривает CLI как типизированную поверхность — каждый
флаг, аргумент и подкоманда представляют собой декларативную спецификацию,
которую среда выполнения преобразует в разобранное значение со структурированной
диагностикой, — и оставляет ручной разбор в стиле `args.next()` в углу тестов
компилятора, где ему и место.

> **Однострочная точка входа.** `mount core.cli.*;` импортирует всё, что нужно
> скрипту: типы, построитель, среду выполнения, модель ошибок, рендерер
> справки. Никакого второго `cog`, никакой возни с процедурными макросами.

## 1. Ментальная модель {#1-the-mental-model}

CLI-программа — это дерево команд. Каждая команда содержит:

- **Флаги** — длинные (`--verbose`) и/или короткие (`-v`) опции, которые могут
  принимать значения (`--output FILE`).
- **Позиционные аргументы** — обязательные или необязательные, с опциональной
  **арностью** (одиночный, повторяющийся, все оставшиеся).
- **Подкоманды** — дочерние команды, в которые рекурсивно спускается парсер.
- **Обработчик** — функцию Verum, которая получает запись с разобранными
  аргументами и контекст, и возвращает `ExitCode`.

Всё остальное (текст справки, автодополнение, man-страницы, описание
JSON-схемы, режим пробного запуска dry-run) выводится из этой спецификации
средой выполнения.

### Чтение аргументов в `main` {#read-arguments-in-main}

В интерпретаторе и нативных исполняемых файлах macOS функция `fn main()` может
читать `core.base.env.args()`. Её первым элементом является имя программы.

В обоих случаях `fn main(args: List<Text>) -> Int` получает владеющий список
пользовательских аргументов по порядку. Первый пользовательский аргумент —
`args[0]`. Если аргументы не переданы, список пуст. Пустая строка всё равно
считается одним аргументом. Возвращаемое целое число задаёт код выхода.

Нативный исполняемый файл macOS отклоняет некорректный UTF-8 ещё до вызова этой
точки входа. Нативные сборки для Windows отклоняют такую сигнатуру, поскольку
стартовый код не может передать список аргументов. Для этой целевой платформы
используйте `fn main()`.

### Проверка дерева команд {#verify-a-command-tree}

`core.cli.verify.verify(&command)` проверяет корневую команду и каждую
подкоманду в порядке объявления. `VerificationReport.is_clean()` сообщает,
обнаружена ли хотя бы одна ошибка. `to_text()` включает полный путь команды,
например `error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` обходит то же дерево.
`Property.RequiredReachable` проверяет, может ли каждый обязательный флаг
участвовать в корректном вызове.

Диагностика дублирующегося длинного флага включает путь команды и повторяющееся
имя флага. На macOS нативное выполнение вложенного клиента верификации может
завершиться до возврата отчёта.

### Проверка булева ограничения {#query-a-boolean-constraint}

`BoolFormula` владеет своими операндами. Используйте `iff` для эквивалентности
и `imply_` для импликации. Вычислитель заимствует формулу, поэтому вы можете
задавать несколько вопросов об одном и том же дереве. При частичном
присваивании `evaluate` возвращает `EvalResult.Unknown`, если любая из сторон
эквивалентности остаётся неопределённой.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` возвращает выполняющее присваивание, если оно
существует. `is_valid(&formula)` ищет контрпример и возвращает `true`, когда
каждое присваивание удовлетворяет ограничению.

## 2. Декларативный API — derive `@command` (фаза 1) {#2-declarative-api-command-derive-phase-1}

:::caution{title="Декларативный синтаксис"}
Компилятор не генерирует парсер команд из `@command`.
Приведённый ниже пример иллюстрирует синтаксис. Обработчик, принимающий
пользовательскую запись `Args`, не может служить точкой входа программы.

Объявление в `core/cli/derive_example.vr` использует `=` для аргументов
атрибутов и именованный обработчик, принимающий `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Кого приветствовать.
    @arg(positional, required) name: Text,

    /// Повторить приветствие N раз.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Подавить завершающий перевод строки.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

Атрибут `@command` иллюстрирует планируемый декларативный синтаксис,
соответствующий цепочке `AppBuilder`, которая создаёт `CommandSpec` и `App`
для `core.cli.runtime`.

## 3. API построителя — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Когда вам нужен полный контроль — программная генерация спецификации,
динамическая регистрация подкоманд, собственная логика автодополнения —
собирайте дерево команд напрямую с помощью `AppBuilder`:

Построитель называется `AppBuilder` и принимает имя И однострочное описание
вместе — шага `.about(…)` нет. Природа флага (принимает значение или является
переключателем) задаётся КОНСТРУКТОРОМ (`FlagSpec.value` против
`FlagSpec.switch`), а не методом `.takes_value()`, и каждый конструктор
спецификации принимает текст справки вторым аргументом.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` возвращает **`CommandSpec`** — описание команды, — а
`App.from_spec` превращает его в запускаемый `App`. Тип `App` не параметризован
(не generic): он устроен как `{ spec, registry, style }`, а обработчики
подключаются через `.register(name, handler)`.

Поаргументные построители — `ArgBuilder` и `FlagBuilder`; каждый завершается
вызовом `.build()` и даёт соответствующую спецификацию. Используйте
конструкторы `ArgSpec` / `FlagSpec` напрямую, когда дополнительные шаги не
нужны:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

`App` можно запускать несколькими способами:

```verum
// Стандартный: разобрать argv из `env`, выполнить диспетчеризацию и завершить процесс.
// `run_or_exit` возвращает `!` — он не возвращается. Внутри он читает
// `env.args()`, вызывает `try_run` и передаёт `code.code()` в `env.exit`.
app.run_or_exit();

// Тестовый режим: разобрать искусственный вектор argv и получить код выхода
// обратно вместо завершения процесса. Используется в `@test` и эталонных тестах.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Экспорт JSON-схемы: спецификация сериализуется в стабильную схему для
// редакторов / оболочек / движков автодополнения. Это свободная функция над
// СПЕЦИФИКАЦИЕЙ, а не метод приложения —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Длинный флаг, принимающий значение, допускает как `--mode value`, так и
`--mode=value`. Только первый знак равенства отделяет имя от значения.
Например, `--mode=λ=x` передаёт `λ=x`, а `--mode=` передаёт пустое значение.
Парсер команд и комбинатор флага используют одно и то же правило.

Комбинатор парсера читает разделяемый срез токенов argv. Вызывайте
`parser.parse(tokens, at)` с позицией 0 для списка, переданного в
`main(args: List<Text>)`, или с позицией 1, чтобы пропустить имя программы в
`env.args()`. Результатом является `core.cli.parser.ParseStep<A>` с тремя
вариантами.

| Результат | Значение |
| --- | --- |
| `Matched { value, next }` | Парсер получил значение. Продолжайте с позиции `next`, которая может равняться длине среза. Значение может заимствовать из входных данных. |
| `Mismatch(error)` | Парсер отклонил вход в стартовой позиции. Эту позицию может попробовать другой парсер. |
| `Failed(error)` | Парсер сообщает о зафиксированной ошибке, например о совпавшем длинном флаге без значения. |

Например, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
собирает подряд идущие значения `--mode` и останавливается на первом отличном
токене. Каждое успешное повторение обязано продвигаться вперёд внутри среза.
Недопустимая позиция или совпадение без продвижения дают `Failed`.

Используйте `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`,
чтобы прочитать не более одного вхождения. Если флаг отсутствует, результат
содержит `Maybe.None` и исходную позицию. Присутствующий флаг с отсутствующим
значением сообщает об ошибке через оба комбинатора.

## 4. Модель ошибок {#4-the-error-model}

`App.try_run` возвращает `ParseError` при сбое разбора аргументов. Используйте
`message()`, чтобы заимствовать краткое описание, и `diagnostics()`, чтобы
заимствовать упорядоченный срез подсказок. Каждая подсказка умеет отображать
себя методом `to_text()`. Вид ошибки определяет код завершения через
`exit_code()`. Например, неизвестный флаг отображается в `ExitCode.Usage`,
числовой код которого равен 2.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Многослойные модули {#5-layered-modules}

Когда нужно импортировать только необходимое, фреймворк предоставляет каждый
компонент как подмодуль `core.cli`:

| Модуль | Назначение |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | протоколы `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | парсер argv на комбинаторах (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | адаптивный рендерер справки (использует `core.term.style`) |
| `core.cli.builder`      | плавная цепочка `AppBuilder.new(…)` |
| `core.cli.runtime`      | среда выполнения `App` + диспетчер `HandlerContext` |
| `core.cli.derive`       | поддержка метаданных derive `@command` |
| `core.cli.completion`   | генерация скриптов автодополнения оболочки (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | рендерер формата `man(1)` |
| `core.cli.config`       | разрешение конфигурационных файлов в стиле XDG |
| `core.cli.frontmatter`  | парсер блоков метаданных `//! ---` (подмножество TOML) для библиотечных CLI |
| `core.cli.permissions`  | крупнозернистые проверки команд `Permission` / `PermissionPolicy` |
| `core.cli.repl`         | интерактивный хост REPL |
| `core.cli.plugin`       | явная модель `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema`  | экспорт JSON-схемы любой спецификации `CommandSpec` |
| `core.cli.refinement`   | валидаторы аргументов на базе типов-уточнений (`Int { self > 0 }` и т.д.) |
| `core.cli.testing`      | вспомогательные средства парсинга, фаззинга и снимков для `@test` |

## 6. Дисциплина кодов завершения {#6-exit-code-discipline}

CLI на Verum следуют семейству BSD `sysexits.h`. `ExitCode` содержит
канонический перечень:

| Вариант | Код | Когда используется |
|---|---:|---|
| `Ok` | 0 | успех |
| `GenericError` | 1 | общая ошибка |
| `Usage` | 2 | неверный argv / ошибка разбора |
| `DataErr` | 65 | некорректные входные данные |
| `NoInput` | 66 | входной файл нечитаем |
| `NoUser` | 67 | адресат неизвестен |
| `NoHost` | 68 | узел неизвестен |
| `Unavailable` | 69 | сервис недоступен |
| `Software` | 70 | внутренняя ошибка ПО |
| `OsErr` | 71 | ошибка уровня ОС |
| `CantCreate` | 73 | не удаётся создать вывод |
| `IoErr` | 74 | общий сбой ввода-вывода |
| `TempFail` | 75 | временный сбой (повторите попытку) |
| `NoPerm` | 77 | отказ в доступе |
| `ConfigErr` | 78 | ошибка конфигурации |
| `SigInt` | 130 | прервано (Ctrl-C) |
| `SigTerm` | 143 | завершено сигналом |
| `Custom(Int)` | *n* | любой код, не названный в перечне выше |

`ExitCode` преобразуется только в одном направлении: `code(&self) -> Int` даёт
число POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Обратного `from_raw`
нет; чтобы завершиться с кодом, которого нет в перечислении, вызовите
`env.exit(n)` напрямую.

## 7. Интеграция разрешений {#7-permissions-integration}

Модуль `core.cli.permissions` определяет крупнозернистые возможности `Permission`
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), контейнер
`PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`, `allows(...)`) и
функцию `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` возвращает `Result.Err(ParseError)` с указанием первой
отсутствующей возможности; приложения, отображающие отказ напрямую в код выхода
процесса, используют `ExitCode.NoPerm` (`77`). Для принудительных флагов
песочницы скриптов `--allow=<scope>[=<targets>]` и `--deny-all` см.
[Разрешения режима скрипта](../getting-started/script-mode.md).

## 8. Тестирование {#8-testing}

Модуль `core.cli.testing` предоставляет внутрипроцессные средства разбора argv,
фаззинга и проверки снимков (`try_parse`, `argv_of`, `fuzz_one`,
`snapshot_help`, `snapshot_text`, `SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Используйте `snapshot_help(&spec, &expected)` или
`snapshot_text(&actual, &expected, &label)` для сравнения сгенерированной
справки, скрипта автодополнения или man-страницы с эталонной строкой.

## 9. Обнаружение плагинов {#9-plugin-discovery}

Стандартная библиотека предоставляет явный реестр плагинов для приложений,
собирающих собственную поверхность команд.

`core.cli.plugin` моделирует плагины, а не ищет их:
`PluginManifest.new(name, version)` и `PluginRegistry`, в который вы делаете
`install`, запрашиваете `count` и присоединяете `attach_to` к `CommandSpec`.
Перечисление того, что реально находится в `PATH`, сюда не входит — функции
`discover()` нет, и реестр заполняется вызывающей стороной.

## 10. См. также {#10-see-also}

- [Режим скрипта](../getting-started/script-mode.md) — дружественный к shebang
  однофайловый режим Verum, использующий `core.cli` под капотом.
- [`core.term`](./term.md) — стилизация терминала, основа рендеринга
  `core.cli.help`.
- [Книга рецептов: создание CLI-утилиты](../cookbook/cli-tool.md) — полный
  разобранный пример.
