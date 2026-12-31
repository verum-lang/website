---
sidebar_position: 30
title: "core.cli — декларативный фреймворк для CLI"
description: "Создание инструментов командной строки в стиле Verum: типизированные протоколы аргументов (FromArg / ValueEnum), плавный построитель AppBuilder, парсер на комбинаторах, структурированная диагностика, коды выхода в стиле sysexits, автодополнение для оболочек, man-страницы, JSON Schema, разрешение конфигурации, отслеживание недоверенного ввода (taint tracking), REPL и SAT/структурная верификация грамматики."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по наборам подмодулей в core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types и verify). Вывод @command для типов-записей генерирует __cli_spec_for_<TypeName>, тогда как подкоманды на основе типов-сумм и загрузка с диска в ConfigSource.FileSource остаются нереализованными; передача пользовательских указателей на функции в App.register сейчас наталкивается на межмодульную проверку ограничения sync-callable (обработчики, определённые в архиве, такие как core.cli.example.build_demo_app, диспетчеризуются штатно), а паритет нативного AOT отслеживается отдельно."
slug: "/ru/docs/stdlib/cli"
locale: "ru"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — декларативный фреймворк для CLI {#core-cli-declarative-cli-framework}

**Слой:** Кольцо 5 (`domain`) · **Импорт:** `mount core.cli.*;` или `mount core.cli.prelude.*;`

`core.cli` — инструментарий стандартной библиотеки Verum для создания
интерфейсов командной строки. Он моделирует CLI как дерево значений
`CommandSpec` — аргументы, флаги, подкоманды, реляционные группы, уточнения,
резервные переменные окружения и примеры — из одного определения которого
выводятся разбор аргументов, адаптивный вывод справки, скрипты автодополнения
оболочек, страницы `man(1)`, экспорт JSON Schema, диспетчеризация REPL и
статическая верификация грамматики.

Выбирайте `core.cli` для инструментов со множеством флагов или подкоманд,
которым полезны типизированные спецификации, генерация справки/дополнений/man-страниц
и верификация грамматики. Для лёгких однофайловых скриптов автоматизации,
которые лишь читают позиционные `args()` или запускают внешние процессы,
предпочитайте [`core.shell.script`](./shell.md#script).

### Выбор стиля API {#choosing-an-api-style}

| Подход | Модуль / Возможность | Когда лучше применять |
|---|---|---|
| **Плавный `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | Промышленные CLI со множеством подкоманд, полной справкой, автодополнением, man-страницами и JSON Schema |
| **Вывод `@command` на типах-записях** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Генерация `CommandSpec` напрямую из типизированной записи флагов и аргументов |
| **Парсер на комбинаторах** | `core.cli.parser` | Нестандартные грамматики аргументов или встраивание разбора флагов без диспетчеризации `App` |
| **Лёгкий сценарий оболочки** | [`core.shell.script`](./shell.md#script) | Однофайловые DevOps-скрипты и скрипты автоматизации, читающие `args()` и запускающие инструменты |

## Быстрый старт {#quick-start}

```verum
mount core.cli.prelude.*;
mount core.cli.parser.parse_argv;
mount core.cli.json_schema;

fn main() {
    let spec: CommandSpec = AppBuilder.new("wave", "Greet a target from the command line.")
        .version("0.1.0")
        .arg(ArgSpec.required("name", "Who to greet."))
        .flag(
            FlagBuilder.value("count", "Repeat the greeting N times.")
                .short('n')
                .default("1")
                .build()
        )
        .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
        .build();

    // Опционально: экспорт машиночитаемого JSON-описания спецификации.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Разобрать argv и проверить захваченные значения через функции доступа ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Или выполнить диспетчеризацию через App (используйте app.run_or_exit() в автономном бинарном файле).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Структура модуля {#module-layout}

`mount core.cli.*;` реэкспортирует базовые символы спецификации, протоколов,
ошибок, парсера, справки, построителя и среды выполнения (`CommandSpec`,
`ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`,
`ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`,
`InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`,
`HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`,
`ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`,
`parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`,
`FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` предоставляет то же повседневное подмножество (за
исключением `DeprecationNote`, `ParseOutcome` и `parse_argv`) в виде курируемой
прелюдии для скриптов.

| Подмодуль | Основная поверхность |
| --- | --- |
| `core.cli.prelude` | Курируемые реэкспорты спецификации, типов, ошибок, построителя, среды выполнения и справки |
| `core.cli.spec` | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle` |
| `core.cli.types` | `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error` | `ExitCode`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic` |
| `core.cli.builder` | `AppBuilder`, `ArgBuilder`, `FlagBuilder` |
| `core.cli.parser` | `parse_argv`, `ParseOutcome`, `CapturedArg`, `CapturedFlag`, `Parser<A>`, `ParseStep<A>`, `ParserDescription`, `ArgParser`, `FlagParser`, `OptionalParser`, `ManyParser`, `ParserTransformer`, `arg`, `flag`, `optional`, `many` |
| `core.cli.help` | `HelpStyle`, `render_help`, `render_usage_line` |
| `core.cli.runtime` | `App`, `HandlerContext`, `CliHandler`, `HandlerRegistry`, `dispatch` |
| `core.cli.context` | `CliContext`, `GlobalFlags`, `HookOutcome`, `Hook`, `LifecycleHooks` |
| `core.cli.tainted` | `Tainted<T>`, `sanitize_shell`, `quote_shell`, `sanitize_filename` |
| `core.cli.config` | `ConfigResolver`, `ResolvedConfig`, `ResolvedValue`, `SourceTag`, `ConfigSource`, `FilePathOrPath` |
| `core.cli.completion` | `Shell`, `render` (Bash, Zsh, Fish, PowerShell, Nushell, Elvish) |
| `core.cli.manpage` | `Section`, `render` (генератор groff/troff `man(1)`–`man(8)`) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (метаданные `//! ---` и `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, конструкторы, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Исполняемые примеры спецификации и диспетчеризации CLI |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Ментальная модель и аргументы точки входа {#mental-model-and-entry-point-arguments}

CLI-программа — это дерево узлов `CommandSpec`. Каждая команда объявляет
позиционные аргументы (`ArgSpec`), именованные опции (`FlagSpec`), дочерние
подкоманды (`CommandSpec`), реляционные группы флагов (`ArgGroup`), примеры
использования (`Example`), настройки (`CommandSettings`) и ссылку на
обработчик (`HandlerRef`).

### Чтение аргументов в `main` {#reading-arguments-in-main}

В интерпретаторе и нативных исполняемых файлах macOS функция `fn main()` может
читать `core.base.env.args()`, первым элементом которого (`args[0]`) является
имя программы.

На обеих целях `fn main(args: List<Text>) -> Int` получает владеющий список
пользовательских аргументов по порядку, где первым пользовательским аргументом
является `args[0]`. Передача без аргументов даёт пустой список; пустая строка
всё равно считается одним аргументом; возвращаемое значение `Int` задаёт код
завершения процесса.

Нативный исполняемый файл macOS отклоняет некорректный UTF-8 до вызова
`main(args)`. Нативные сборки для Windows отклоняют сигнатуру
`fn main(args: List<Text>) -> Int`, поскольку код запуска не передаёт этот
список — в Windows используйте `fn main()`.

## Модель спецификации (`core.cli.spec`) {#specification-model-core-cli-spec}

### Базовые дескрипторы и арность {#core-descriptors-and-arity}

| Тип | Конструкторы / Варианты | Назначение |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Дескриптор корневой команды или подкоманды со значением |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Спецификация позиционного аргумента |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + модификаторы `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Дескриптор именованной опции `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; помощники `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Число токенов argv, потребляемых аргументом или флагом |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Именованное реляционное ограничение над набором длинных имён флагов |
| `GroupKind` | `Exclusive` (не более одного), `Required` (ровно один), `RequiredAll` (все обязательны), `OptionalAll` (все или ни одного) | Семантика реляционного ограничения |
| `Example` | `Example.new(command, description)` | Пример использования, выводимый в справке и man-страницах |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Метаданные устаревания для команд |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Символическая ссылка на обработчик, разрешаемая через `HandlerRegistry` |
| `RefinementHandle` | Хранит человекочитаемый предикат `expression`, а также опциональные подсказки `lower` и `upper` | Связывает поля спецификации с выводом справки и `core.cli.refinement` |

### Перечисления настроек и политик {#settings-and-policy-enums}

| Тип | Варианты / Поля | Роль |
| --- | --- | --- |
| `CommandSettings` | Приватные/внутренние флаги парсера и справки (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style` и др.; конструируется через `CommandSettings.default()`) | Поведение парсера и справки для каждой команды (`Default` задаёт стандартные настройки; для типов-записей и перечислений в `spec.vr` выведен `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Политика ANSI-раскраски |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Формат вывода диагностики |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Стиль разделителя подкоманд |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Соглашение о дереве команд верхнего уровня |
| `InteractivePolicy` | `Never`, `OnTty` (по умолчанию), `Always` | Политика интерактивного запроса при отсутствии обязательного параметра |
| `CompletionSource` | `NoCompletion` (по умолчанию), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Источник подсказок значений для генераторов автодополнения оболочек |

## API построителя (`core.cli.builder`) и среда выполнения (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` и `FlagBuilder` строят значения `CommandSpec`,
`ArgSpec` и `FlagSpec` в текучем стиле. `AppBuilder.new(name, about)` принимает
имя команды и однострочное описание вместе; `FlagBuilder.switch` и
`FlagBuilder.value` выбирают переключатель или флаг со значением при создании.

| Построитель | Цепочечные методы | Финализатор |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Диспетчеризация через `App` и `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` оборачивает `CommandSpec` с пустым `HandlerRegistry` и
стандартным `HelpStyle`:

- `.register(name: Text, h: CliHandler) -> App` привязывает `CliHandler` (`fn(&HandlerContext) -> ExitCode`) к `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` переопределяет отрисовку справки (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` разбирает `argv` (где `argv[0]` — имя бинарного файла), мгновенно обрабатывает `--help`/`-h` и `--version`/`-V`, применяет значения `env_fallback` для непереданных флагов вдоль сопоставленного пути команд, выполняет валидацию и вызывает подходящий обработчик без завершения процесса.
- `.run_or_exit() -> !` читает `core.base.env.args()`, вызывает `try_run`, выводит ошибки в stderr и вызывает `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` — вспомогательная функция верхнего уровня для однокомандных скриптов, чья корневая спецификация привязана к `HandlerRef.NamedHandler("root")`.

Внутри обработчика `HandlerContext` предоставляет:

| Метод | Сигнатура | Поведение |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Заимствует захваченную запись флага (`CapturedFlag` предоставляет `values(&self) -> &List<Text>` и `occurrences(&self) -> Int`; `CapturedArg` предоставляет `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true`, если `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Первое захваченное значение для `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Первое захваченное значение для позиционного аргумента `name` |

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};
mount core.cli.json_schema;

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec.clone());

// Тестовый режим: разбор синтетического argv без завершения процесса.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Экспорт JSON Schema по спецификации (`render` или `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` создаёт флаг с обязательной арностью (`Arity.Exact(1)`). Вызывайте `.arity(Arity.optional())`, если флаг со значением может отсутствовать в `argv`, в том числе для необязательных членов группы `ArgGroup.exclusive(...)`.

## Декларативный API — derive `@command` {#declarative-api-command-derive}

:::caution{title="Статус понижения декларативных атрибутов"}
`@command` подключён в проходе компилятора `DeriveCommand` для **типов-записей** и генерирует фабрику `__cli_spec_for_<TypeName>() -> CommandSpec`. Перечисления подкоманд на основе сумм-типов и пользовательские параметры `Args` непосредственно в `fn main` пока не подключены; для полноценных деревьев подкоманд и пользовательской диспетчеризации стройте спецификации с помощью `AppBuilder` и регистрируйте обработчики, принимающие `&HandlerContext`.
:::

`core.cli.derive` определяет вспомогательные средства понижения
(`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`),
ориентированные на синтаксис атрибутов, показанный в `core/cli/derive_example.vr`:

```verum
mount core.cli.runtime.HandlerContext;
mount core.cli.error.ExitCode;

@command(
    name = "demo",
    version = "1.0.0",
    about = "Demo CLI built via the @command derive",
)
public type DemoCli is {
    @flag(short = 'v', long = "verbose", help = "Enable verbose output")
    verbose: Bool,

    @flag(long = "config", env = "DEMO_CONFIG", help = "Config file")
    config: Maybe<Text>,

    @flag(long = "tag", help = "Repeatable tag")
    tags: List<Text>,

    @arg(help = "Build target")
    target: Text,
};

public fn demo_handler(ctx: &HandlerContext) -> ExitCode {
    let target = ctx.arg_value(&"target").unwrap_or("unspecified");
    if ctx.switch_set(&"verbose") {
        let cfg = ctx.flag_value(&"config").unwrap_or("(none)");
        print(f"[demo] target={target} verbose=true config={cfg}\n");
    } else {
        print(f"target={target}\n");
    }
    ExitCode.Ok
}
```

## Правила разбора и комбинаторы (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>`
потребляет `argv[0]` как имя бинарного файла и разбирает опции в стиле GNU getopt:

- Длинные опции: `--flag value`, `--flag=value` (только первый символ `=` разделяет имя и значение, поэтому `--mode=λ=x` даёт `λ=x`, а `--mode=` даёт `""`) и `--no-flag` для флагов с `.negatable()`.
- Короткие опции: `-f value`, `-fvalue` (приклеенное значение) и сгруппированные переключатели `-abc` (каждый с арностью `Exactly(0)`).
- Встроенные перехваты: `--help` / `-h` (если не задан `disable_help_flag`) и `--version` / `-V` (если не задан `disable_version_flag`).
- Маркеры: `--` завершает разбор опций (последующие токены сохраняются в `ParseOutcome` и доступны через `trailing(&self) -> &List<Text>`, наряду с `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` и `version_requested(&self) -> Bool`), одиночный `-` трактуется как позиционный аргумент, а `-1` трактуется как позиционный аргумент, когда включён `allow_negative_numbers`.

### Поверхность комбинаторов {#combinator-surface}

`Parser<A>` работает поверх заимствованного среза `tokens: &[Text]`, начиная с
индекса `at` (`0` для `main(args)` или `1` для пропуска `argv[0]` из `env.args()`):

| Вариант `ParseStep<A>` | Значение |
| --- | --- |
| `Matched { value, next }` | Успешно разобрано; продолжайте разбор с индекса `next` (который может равняться `tokens.len()`) |
| `Mismatch(error)` | Вход на позиции `at` отклонён; другой комбинатор может попробовать `at` |
| `Failed(error)` | Зафиксированная ошибка разбора (например, подходящему длинному флагу не хватает значения или индекс вышел за границы) |

Встроенные комбинаторы: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`,
`optional<A, P>(inner: P) -> OptionalParser<A, P>` и
`many<A, P>(inner: P) -> ManyParser<A, P>`. Каждая итерация `many` должна
продвигать `next > cursor`; совпадения с нулевым продвижением возвращают
`ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`)
определяет структуру дескриптора преобразователя.

## Типизированные протоколы аргументов (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Протокол / Тип | Контракт |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` и метод по умолчанию `fn arg_kind() -> ArgKind`. Встроенные реализации: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Фиксированный строковый алфавит: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Перечисление подсказок заполнителя и автодополнения (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) с методами `placeholder(&self) -> Text` и `tag(&self) -> Text`. |

## Модель ошибок и коды завершения (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (реализует `Display` и `Debug`) содержит `ParseErrorKind`, опциональные `field` и `value`,
человекочитаемую сводку через `message(&self) -> &Text`, упорядоченные подсказки
`diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`,
`ValidRange`, `SeeHelp`, `Note`, каждая из которых реализует `to_text()`) и
`exit_code(&self) -> ExitCode`. Для неизвестных флагов и подкоманд
автоматически добавляются подсказки «возможно, вы имели в виду» на основе
расстояния Левенштейна.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(f"{error.message()}\n");
    for hint in error.diagnostics() {
        print(f"{hint.to_text()}\n");
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

### `ExitCode` (совместимость с `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (реализует `Display` и `Debug`) отображает каждый вариант на его код завершения
POSIX с помощью `ExitCode.code(&self) -> Int`. Удобные помощники `ExitCode.ok()`, `ExitCode.usage()` и
`ExitCode.fail()` также конструируют `Ok`, `Usage` и `GenericError`; для
произвольных статусов используйте `ExitCode.Custom(n)` или `core.base.env.exit(n)`.

| Вариант | Код | Значение |
| --- | ---: | --- |
| `Ok` | 0 | Успех |
| `GenericError` | 1 | Общая ошибка |
| `Usage` | 2 | Некорректные аргументы argv или ошибка разбора |
| `DataErr` | 65 | Некорректные входные данные или проваленное уточнение |
| `NoInput` | 66 | Входной файл нечитаем |
| `NoUser` | 67 | Неизвестный адресат |
| `NoHost` | 68 | Неизвестный узел |
| `Unavailable` | 69 | Сервис недоступен |
| `Software` | 70 | Внутренняя программная ошибка |
| `OsErr` | 71 | Ошибка уровня ОС |
| `CantCreate` | 73 | Невозможно создать выходной файл |
| `IoErr` | 74 | Общий сбой ввода-вывода |
| `TempFail` | 75 | Временный сбой (допустим повтор) |
| `NoPerm` | 77 | Доступ запрещён |
| `ConfigErr` | 78 | Ошибка конфигурации |
| `SigInt` | 130 | Прервано (`Ctrl-C`) |
| `SigTerm` | 143 | Завершено по сигналу |
| `Custom(Int)` | *n* | Пользовательский код завершения |

`ParseErrorKind` предоставляет 13 вариантов (`UnknownFlag`, `UnknownSubcommand`,
`MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`,
`TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`,
`RequiresMissing`, `NotATty`, `InternalError`) с методами
`to_exit(&self) -> ExitCode` и `tag(&self) -> Text`.

## Контекст, постоянные флаги и перехватчики жизненного цикла (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Тип | API | Назначение |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Общеприложенческие метаданные TTY, цвета и идентичности |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Материализованный снимок всех `persistent`-флагов, захваченных вдоль активного пути команд |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Управляющее решение перехватчика жизненного цикла (`HookAbort` несёт код завершения) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Тип функции перехватчика |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Упорядоченные цепочки перехватчиков жизненного цикла (останавливается на первом исходе, отличном от `HookContinue`) |

## Отслеживание недоверенного ввода (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` оборачивает недоверенный ввод CLI с тегом происхождения
`origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`,
`into_unchecked(self) -> T`). Поскольку `Tainted<Text>` не реализует
`core.shell.escape.ShellEscape`, его прямая передача в `sh#"..."` является
ошибкой типизации до выполнения очистки:

| Метод на `Tainted<Text>` | Возвращаемый тип | Поведение |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Допускает только байты из `[A-Za-z0-9._/:=-]` (без метасимволов оболочки и пробелов); иначе возвращает `Result.Err` с именем `origin` |
| `quote_shell(self)` | `Text` | Оборачивает строку в одинарные кавычки POSIX, экранируя встроенные `'` как `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Допускает только байты из `[A-Za-z0-9._/-]`; отклоняет прочие символы с `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Разрешение конфигурации (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` разрешает значения флагов по упорядоченным слоям приоритета
с отслеживанием происхождения каждого ключа:

| Тип | API / Варианты | Назначение |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Слой разрешения (`EnvSource` использует `FlagSpec.env_fallback` или выводит `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Статический или лениво вычисляемый путь к файлу конфигурации |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Тег происхождения для разрешённого значения |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Значение в паре с победившим источником |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Таблица поиска разрешённых значений с ключом по `config_path` (или длинному имени флага) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Проходит по источникам в порядке приоритета вдоль `outcome.command_path` |

:::note{title="Статус FileSource"}
`ConfigSource.FileSource` принимается в цепочке `ConfigResolver`, но в
настоящее время возвращает `Maybe.None`, не читая файлы с диска. `CliSource`,
`EnvSource` и `DefaultSource` разрешают реальные значения.
:::

## Автодополнение, man-страницы и JSON Schema {#completions-man-pages-and-json-schema}

### Автодополнение оболочек (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` генерирует скрипты
автодополнения для шести целевых оболочек: `Shell.Bash`, `Shell.Zsh`,
`Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell` и `Shell.Elvish` (каждая
поддерживает `shell.name() -> Text`).

### Man-страницы (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` генерирует документ
groff/troff с разделами `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`,
`COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` и `AUTHOR`. `Section`
охватывает `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3),
`SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) и
`SystemAdmin` (8), с методом `section.number() -> Int`.

### JSON Schema (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` формирует отформатированный JSON, включающий `name`,
`about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (с
арностью, видом, флагами `persistent`/`counter`/`repeated`/`negatable`,
уточнениями и резервными переменными окружения), `groups`, `subcommands` и
`hidden`. `render_compact(&spec) -> Text` выдаёт однострочный объект сводки.

## Метаданные встроенного скрипта (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>`
извлекает блоки метаданных после опциональной строки `#!` (shebang), поддерживая
как блоки `//! ---` ... `//! ---`, так и блоки `// /// script` ... `// ///`.

| Тип | Поля / Варианты | Примечания |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` или `verum`), `requires_cogs: List<Text>` (`requires-cogs` или `dependencies`), `extras: Map<Text, Text>`; конструктор `Frontmatter.empty()` | Плоское подмножество пар ключ/значение и массивов строк (не является общим парсером TOML) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; метод `to_text(&self) -> Text` | Реализует `Display`, `Debug`, `PartialEq` и `Eq`; возвращается при отсутствии маркеров, некорректных строках или дублирующихся ключах |

## Интерактивный хост REPL (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` превращает любое `App` в построчную интерактивную оболочку,
переиспользующую `CommandSpec` и реестр обработчиков приложения:

| Элемент | Сигнатура / Варианты | Назначение |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, а также геттеры `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Конфигурация сессии (по умолчанию: приглашение `"<app_name>> "`, история включена с пределом `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Буфер истории в рамках сессии |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Классификация сырой строки ввода |
| `classify` | `fn(line: &Text) -> LineAction` | Распознаёт `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h` или передаёт токенизированный argv дальше |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Разбивает токены по пробелам, уважая фрагменты в двойных кавычках `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Читает строки из stdin, диспетчеризует через `app.try_run` и возвращает последний `ExitCode` обработчика |

## Валидация уточнений (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` связывает метаданные `RefinementHandle` с валидаторами
времени выполнения (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Элемент | Сигнатура | Поведение |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Сопоставляет имена полей/флагов с функциями предикатов времени выполнения |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Ищет `field_name`, когда присутствует уточнение, и преобразует отказы в `ParseError.refinement_failed` (пропускает, если предикат не зарегистрирован) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Проверяет разбор целого числа и попадание в замкнутый интервал `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Проверяет разбор числа с плавающей точкой и попадание в замкнутый интервал `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Проверяет `v.len()` в диапазоне `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Проверяет точное вхождение в `values` |

## Статическая верификация грамматики (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` предоставляет два взаимодополняющих уровня верификации дерева
команд, опирающихся на автономный пропозициональный DPLL SAT-решатель. Все
проверки возвращают `VerificationReport`, чей метод `is_clean(&self) -> Bool`
сообщает, были ли зафиксированы замечания `Severity.Error`, а `to_text(&self) -> Text`
форматирует пути вроде `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Структурная верификация (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` обходит корень
и все подкоманды в порядке объявления, проверяя:

- Отсутствие дублирующихся длинных имён флагов в пределах одной команды.
- Отсутствие дублирующихся коротких букв флагов в пределах одной команды.
- Каждый член `ArgGroup` ссылается на существующий длинный флаг.
- Ни один обязательный флаг не конфликтует напрямую (`conflicts_with`) с другим обязательным флагом.

Типы: `Severity` (`Error`, `Warning`, `Info`), `Finding` (геттеры `severity(&self) -> &Severity`,
`where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`,
`findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Пропозициональный SAT-решатель (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

`BoolFormula` владеет своими операндами (`True`, `False`, `Var(Text)`,
`Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`,
`Iff { left, right }`). Вычислители заимствуют `&BoolFormula`, поэтому одно и
то же дерево формулы можно запрашивать многократно. При частичном присваивании
`evaluate(&formula, &assignment) -> EvalResult` возвращает `EvalResult.Unknown`,
когда операнд, необходимый для определения результата, не назначен.

| Группа | Функции |
| --- | --- |
| Конструкторы | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Помощники кардинальности | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Решение и инспекция | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Согласованность ограничений (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` кодирует обязательные флаги, ограничения `ArgGroup`,
импликации `requires` и исключения `conflicts_with` в пропозициональную
формулу и проверяет выбранные варианты `Property` по всему дереву команд:

| Элемент | Значение |
| --- | --- |
| `Property.CoherentGrammar` | Существует хотя бы один корректный вызов, удовлетворяющий всем ограничениям флагов и групп |
| `Property.MutexCoverage` | Каждая группа `GroupKind.Exclusive` запрещает одновременную активацию любой пары своих членов |
| `Property.RequiredReachable` | Каждый обязательный флаг может принимать значение true хотя бы в одном корректном вызове |
| `Property.RequiredNoConflict` | Ни одна транзитивная цепочка `requires` / `conflicts_with` не делает обязательные флаги совместно невыполнимыми |
| `all_properties()` | Возвращает `List<Property>`, содержащий все четыре свойства |
| `verify_smt(&cmd, &properties)` | Запускает запрошенные SAT-проверки по дереву команд |
| `verify_smt_all(&cmd)` | Запускает все четыре свойства |
| `verify_full(&cmd, &properties)` | Объединяет структурную `verify(&cmd)` с последующей `verify_smt(&cmd, &properties)` |

На macOS нативное выполнение глубоко вложенных клиентов верификации может
завершиться до возврата отчёта; запускайте наборы верификации в интерпретаторе
при проверке больших вложенных деревьев.

## Интеграция разрешений (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` определяет крупнозернистые разрешения `Permission`
(`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`,
`NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`,
каждое с `.name() -> Text`), контейнер `PermissionPolicy` (`unrestricted()`,
`empty()`, `grant(p)`, `allows(&p)`) и `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` возвращает `Result.Err(ParseError)` с указанием первого
недостающего разрешения; приложения, отображающие отказы напрямую в код
завершения процесса, используют `ExitCode.NoPerm` (`77`). Сведения о
песочнице скриптов с `--allow=<scope>[=<targets>]` и `--deny-all` на уровне
CLI см. в разделе [Режим скриптов: разрешения](../getting-started/script-mode.md).

## Реестр плагинов и внешние подкоманды (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` предоставляет два явных механизма:

- **Внутрипроцессные манифесты плагинов:** `PluginManifest.new(name, version)` хранит метаданные плагина и вносимые подкоманды `CommandSpec`; `PluginRegistry.new()`, `.install(manifest)`, `.count()` и `.attach_to(&mut root_spec)` объединяют эти подкоманды в корневую спецификацию. Автоматический `discover()` по пакетам cog или файловой системе отсутствует.
- **Поиск пути внешней подкоманды:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` разделяет `$PATH` (по `:` на Unix, `;` на Windows) и формирует `<dir>/<app_name>-<subcmd>`. В настоящее время он возвращает первый непустой путь-кандидат, сконструированный из `$PATH`, без проверки существования файла или прав на исполнение на диске — вызывающий код должен проверять возвращённый путь через `core.io.fs` перед запуском.

## Помощники тестирования (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` предоставляет разбор argv внутри процесса, фаззинг и
сравнение со снимками (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`,
`snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Используйте `snapshot_help(&spec, &expected)` или `snapshot_text(&actual, &expected, &label)`,
чтобы сравнить отрисованную справку, автодополнение или man-страницу с
ожидаемой строкой.

## Статус {#status}

| Подмодуль | Статус | Набор соответствия |
| --- | --- | --- |
| `core.cli.error` | **partial** | [core-tests/cli/error](https://github.com/verum-lang/verum/tree/main/core-tests/cli/error) |
| `core.cli.spec` | **partial** | [core-tests/cli/spec](https://github.com/verum-lang/verum/tree/main/core-tests/cli/spec) |
| `core.cli.help` | **partial** | [core-tests/cli/help](https://github.com/verum-lang/verum/tree/main/core-tests/cli/help) |
| `core.cli.context` | **partial** | [core-tests/cli/context](https://github.com/verum-lang/verum/tree/main/core-tests/cli/context) |
| `core.cli.config` | **partial** | [core-tests/cli/config](https://github.com/verum-lang/verum/tree/main/core-tests/cli/config) |
| `core.cli.completion` | **partial** | [core-tests/cli/completion](https://github.com/verum-lang/verum/tree/main/core-tests/cli/completion) |
| `core.cli.manpage` | **partial** | [core-tests/cli/manpage](https://github.com/verum-lang/verum/tree/main/core-tests/cli/manpage) |
| `core.cli.frontmatter` | **partial** | [core-tests/cli/frontmatter](https://github.com/verum-lang/verum/tree/main/core-tests/cli/frontmatter) |
| `core.cli.permissions` | **partial** | [core-tests/cli/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/cli/permissions) |
| `core.cli.plugin` | **partial** | [core-tests/cli/plugin](https://github.com/verum-lang/verum/tree/main/core-tests/cli/plugin) |
| `core.cli.repl` | **partial** | [core-tests/cli/repl](https://github.com/verum-lang/verum/tree/main/core-tests/cli/repl) |
| `core.cli.derive` | **partial** | [core-tests/cli/derive](https://github.com/verum-lang/verum/tree/main/core-tests/cli/derive) |
| `core.cli.sat` | **partial** | [core-tests/cli/sat](https://github.com/verum-lang/verum/tree/main/core-tests/cli/sat) |
| `core.cli.smt_verify` | **partial** | [core-tests/cli/smt_verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/smt_verify) |
| `core.cli.builder` | **partial** | [core-tests/cli/builder](https://github.com/verum-lang/verum/tree/main/core-tests/cli/builder) |
| `core.cli.parser` | **partial** | [core-tests/cli/parser](https://github.com/verum-lang/verum/tree/main/core-tests/cli/parser) |
| `core.cli.runtime` (вкл. `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## См. также {#see-also}

- [Режим скриптов](../getting-started/script-mode.md) — удобные для shebang однофайловые скрипты с разрешениями во frontmatter.
- [`core.shell`](./shell.md) — типизированные сценарии оболочки, конвейеры команд и помощники `core.shell.script`.
- [`core.term`](./term.md) — стилизация терминала, основа для адаптивного вывода `core.cli.help`.
- [Книга рецептов: создание CLI-инструмента](../cookbook/cli-tool.md) — сквозной разобранный пример.
