---
sidebar_position: 30
title: "core.cli — декларативний фреймворк CLI"
description: "Створення інструментів командного рядка у стилі Verum: типізовані протоколи аргументів (FromArg / ValueEnum), плавний конструктор AppBuilder, парсер на комбінаторах, структурована діагностика, коди виходу за стандартом sysexits, автодоповнення оболонки, man-сторінки, JSON Schema, розв'язання конфігурації, відстеження забрудненості (taint), хост REPL та верифікація граматики через SAT/структурні перевірки."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для наборів підмодулів у core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types та verify). Derive-макрос @command для типів записів генерує __cli_spec_for_<TypeName>, тоді як підкоманди для сум-типів і завантаження з диска в ConfigSource.FileSource залишаються нереалізованими; передавання користувацьких вказівників на функції в App.register наразі наштовхується на міжмодульну перевірку обмеження sync-callable (визначені в архіві обробники, такі як core.cli.example.build_demo_app, диспетчеризуються штатно), а паритет нативного AOT відстежується окремо."
slug: "/uk/docs/stdlib/cli"
locale: "uk"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — декларативний фреймворк CLI {#core-cli-declarative-cli-framework}

**Рівень:** Кільце 5 (`domain`) · **Монтування:** `mount core.cli.*;` або `mount core.cli.prelude.*;`

`core.cli` — це інструментарій стандартної бібліотеки Verum для створення
інтерфейсів командного рядка. Він моделює CLI як типізоване за значенням дерево
`CommandSpec` — аргументи, прапорці, підкоманди, реляційні групи, уточнення,
резервні змінні оточення та приклади — з якого єдиним визначенням виводяться
розбір, адаптивний рендеринг довідки, автодоповнення для оболонок, сторінки `man(1)`,
експорт JSON Schema, диспетчеризація REPL і статична верифікація граматики.

Обирайте `core.cli`, коли будуєте утиліти з багатьма прапорцями або підкомандами,
де корисні типізовані специфікації, згенеровані довідка/доповнення/man-сторінки та
верифікація граматики. Для легких однофайлових скриптів автоматизації, що лише
переглядають позиційні `args()` або запускають зовнішні процеси, надавайте перевагу
[`core.shell.script`](./shell.md#script).

### Вибір стилю API {#choosing-an-api-style}

| Підхід | Модуль / Можливість | Для чого найкраще підходить |
|---|---|---|
| **Плавний `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | Продакшн-CLI з багатьма підкомандами, повною довідкою, автодоповненням, man-сторінками та JSON Schema |
| **Derive `@command` на типах записів** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Генерація `CommandSpec` безпосередньо з типізованого запису прапорців і аргументів |
| **Парсер на комбінаторах** | `core.cli.parser` | Власні граматики аргументів або вбудовування розбору прапорців без диспетчеризації `App` |
| **Легкий скрипт оболонки** | [`core.shell.script`](./shell.md#script) | Однофайлові DevOps-/автоматизаційні скрипти, що читають `args()` і викликають утиліти |

## Швидкий старт {#quick-start}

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

    // Необов'язково: експортувати машинозчитуваний JSON-опис специфікації.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Розібрати argv та перевірити захоплені значення через методи доступу ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Або виконати диспетчеризацію через App (використовуйте app.run_or_exit() в автономному виконуваному файлі).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Структура модуля {#module-layout}

`mount core.cli.*;` реекспортує основні символи специфікації, протоколів, помилок,
парсера, довідки, конструктора та середовища виконання (`CommandSpec`, `ArgSpec`, `FlagSpec`,
`ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`,
`TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`,
`DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`,
`ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`,
`render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` надає ту саму повсякденну підмножину (без `DeprecationNote`,
`ParseOutcome` і `parse_argv`) як куровану прелюдію для скриптів.

| Підмодуль | Основна поверхня |
| --- | --- |
| `core.cli.prelude` | Куровані реекспорти специфікації, типів, помилок, конструктора, середовища виконання та довідки |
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
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (метадані `//! ---` і `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, конструктори, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Виконувані приклади специфікації CLI та диспетчеризації |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Ментальна модель і аргументи точки входу {#mental-model-and-entry-point-arguments}

CLI-програма — це дерево вузлів `CommandSpec`. Кожна команда оголошує позиційні
аргументи (`ArgSpec`), іменовані опції (`FlagSpec`), дочірні підкоманди (`CommandSpec`),
реляційні групи прапорців (`ArgGroup`), приклади використання (`Example`), налаштування
(`CommandSettings`) та посилання на обробник (`HandlerRef`).

### Читання аргументів у `main` {#reading-arguments-in-main}

В інтерпретаторі та нативних виконуваних файлах macOS `fn main()` може читати
`core.base.env.args()`, першим елементом якого (`args[0]`) є ім'я програми.

На обох цілях `fn main(args: List<Text>) -> Int` отримує список аргументів користувача
у власності в порядку передавання, де першим аргументом користувача є `args[0]`.
Запуск без аргументів дає порожній список; порожній рядок усе одно рахується як один
аргумент; повернене `Int` задає код виходу процесу.

Нативний виконуваний файл macOS відхиляє невалідний UTF-8 ще до виклику `main(args)`.
Нативні збірки Windows відхиляють сигнатуру `fn main(args: List<Text>) -> Int`, оскільки
стартовий код не передає цей список — у Windows використовуйте `fn main()`.

## Модель специфікації (`core.cli.spec`) {#specification-model-core-cli-spec}

### Основні дескриптори та арність {#core-descriptors-and-arity}

| Тип | Конструктори / Варіанти | Призначення |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Типізований за значенням дескриптор кореня або підкоманди |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Специфікація позиційного аргументу |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + модифікатори `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Дескриптор іменованої опції `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; допоміжні `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Кількість токенів `argv`, яку споживає аргумент або прапорець |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Іменоване реляційне обмеження над множиною довгих імен прапорців |
| `GroupKind` | `Exclusive` (щонайбільше один), `Required` (рівно один), `RequiredAll` (усі обов'язкові), `OptionalAll` (усі або жодного) | Семантика реляційного обмеження |
| `Example` | `Example.new(command, description)` | Приклад використання, що виводиться в довідці та man-сторінках |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Метадані застарілості для команд |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Символічне посилання на обробник, що розв'язується через `HandlerRegistry` |
| `RefinementHandle` | Містить людиночитний предикат `expression` і необов'язкові підказки `lower` та `upper` | Зв'язує поля специфікації з виводом довідки та `core.cli.refinement` |

### Налаштування та переліки політик {#settings-and-policy-enums}

| Тип | Варіанти / Поля | Роль |
| --- | --- | --- |
| `CommandSettings` | Приватні/внутрішні прапорці парсера й довідки (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style` тощо; створюйте через `CommandSettings.default()`) | Поведінка парсера та довідки на рівні окремої команди (`Default` задає стандартні параметри; типи записів і переліків у `spec.vr` виводять `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Політика оформлення ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Формат виведення діагностики |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Стиль розділювача підкоманд |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Конвенція дерева команд верхнього рівня |
| `InteractivePolicy` | `Never`, `OnTty` (типово), `Always` | Політика інтерактивного запиту за відсутності обов'язкового слота |
| `CompletionSource` | `NoCompletion` (типово), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Джерело підказок значень для генераторів автодоповнення оболонки |

## API конструктора (`core.cli.builder`) та середовища виконання (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` і `FlagBuilder` плавно конструюють значення `CommandSpec`,
`ArgSpec` і `FlagSpec`. `AppBuilder.new(name, about)` приймає одночасно назву команди
й однорядковий опис; `FlagBuilder.switch` проти `FlagBuilder.value` обирає при
конструюванні арність перемикача або опції зі значенням.

| Конструктор | Ланцюжкові методи | Завершувач |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Диспетчеризація за допомогою `App` і `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` обгортає `CommandSpec` із порожнім `HandlerRegistry` та типовим `HelpStyle`:

- `.register(name: Text, h: CliHandler) -> App` прив'язує `CliHandler` (`fn(&HandlerContext) -> ExitCode`) до `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` перевизначає рендеринг довідки (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` розбирає `argv` (де `argv[0]` — назва виконуваного файлу), коротко замикає `--help`/`-h` і `--version`/`-V`, підставляє значення `env_fallback` для ненаданих прапорців уздовж зіставленого шляху команди, виконує валідацію та викликає відповідний обробник без завершення процесу.
- `.run_or_exit() -> !` зчитує `core.base.env.args()`, виконує `try_run`, виводить помилки в stderr і викликає `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` — зручна функція верхнього рівня для однокомандних скриптів, коренева специфікація яких прив'язує `HandlerRef.NamedHandler("root")`.

Усередині обробника `HandlerContext` надає:

| Метод | Сигнатура | Поведінка |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Позичає захоплений запис прапорця (`CapturedFlag` надає `values(&self) -> &List<Text>` і `occurrences(&self) -> Int`; `CapturedArg` надає `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true`, коли `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Перше захоплене значення для `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Перше захоплене значення для позиційного аргументу `name` |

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

// Режим тестування: розбір сформованого argv без виходу з процесу.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Експорт JSON-схеми специфікації (`render` або `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` створює прапорець з обов'язковою арністю (`Arity.Exact(1)`). Викликайте `.arity(Arity.optional())`, коли прапорець зі значенням може бути відсутнім в `argv`, включно з необов'язковими учасниками групи `ArgGroup.exclusive(...)`.

## Декларативний API — `@command` derive {#declarative-api-command-derive}

:::caution{title="Статус зниження декларативних атрибутів"}
`@command` підключено в проході `DeriveCommand` компілятора для **типів-записів**, де генерується фабрика `__cli_spec_for_<TypeName>() -> CommandSpec`. Переліки підкоманд на основі типів-сум і користувацькі параметри `Args` безпосередньо у `fn main` ще не підключено; для повних дерев підкоманд і власної диспетчеризації будуйте специфікації за допомогою `AppBuilder` та реєструйте обробники, що приймають `&HandlerContext`.
:::

`core.cli.derive` визначає допоміжні засоби зниження (`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`), орієнтовані на синтаксис атрибутів, показаний у `core/cli/derive_example.vr`:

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

## Правила розбору та комбінатори (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` споживає `argv[0]` як ім'я виконуваного файлу й розбирає опції у стилі GNU `getopt`:

- Довгі опції: `--flag value`, `--flag=value` (лише перший символ `=` розділяє ім'я та значення, тож `--mode=λ=x` дає `λ=x`, а `--mode=` дає `""`), і `--no-flag` для прапорців із `.negatable()`.
- Короткі опції: `-f value`, `-fvalue` (прикріплене значення) та згруповані перемикачі `-abc` (кожен з арністю `Exactly(0)`).
- Вбудовані короткі замикання: `--help` / `-h` (якщо не задано `disable_help_flag`) та `--version` / `-V` (якщо не задано `disable_version_flag`).
- Маркери: `--` завершує розбір опцій (наступні токени фіксуються в `ParseOutcome` і доступні через `trailing(&self) -> &List<Text>` поряд із `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` та `version_requested(&self) -> Bool`), одинокий `-` трактується як позиційний аргумент, а `-1` трактується як позиційний аргумент, коли увімкнено `allow_negative_numbers`.

### Інтерфейс комбінаторів {#combinator-surface}

`Parser<A>` працює над позиченим зрізом `tokens: &[Text]`, починаючи з індексу `at` (`0` для `main(args)` або `1`, щоб пропустити `argv[0]` з `env.args()`):

| Варіант `ParseStep<A>` | Значення |
| --- | --- |
| `Matched { value, next }` | Успіх; продовжити розбір з індексу `next` (який може дорівнювати `tokens.len()`) |
| `Mismatch(error)` | Відхилено вхід у `at`; інший комбінатор може спробувати `at` |
| `Failed(error)` | Зафіксована помилка розбору (наприклад, відповідний довгий прапорець без значення або вихід індексу за межі) |

Вбудовані комбінатори: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>` та `many<A, P>(inner: P) -> ManyParser<A, P>`. Кожна ітерація `many` має просувати `next > cursor`; збіги з нульовим просуванням повертають `ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`) визначає форму дескриптора трансформера.

## Типізовані протоколи аргументів (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Протокол / Тип | Контракт |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` і типова `fn arg_kind() -> ArgKind`. Вбудовані реалізації: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Фіксована рядкова абетка: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Перелік підказок заповнювачів та автодоповнення (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) з методами `placeholder(&self) -> Text` і `tag(&self) -> Text`. |

## Модель помилок і коди виходу (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (реалізує `Display` і `Debug`) містить `ParseErrorKind`, необов'язкові `field` і `value`, людиночитне зведення через `message(&self) -> &Text`, упорядковані підказки `diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, кожна з яких реалізує `to_text()`) та `exit_code(&self) -> ExitCode`. Невідомі прапорці й невідомі підкоманди автоматично додають підказки «можливо, ви мали на увазі» на основі відстані Левенштейна.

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

### `ExitCode` (відповідність `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (реалізує `Display` і `Debug`) відображає кожен варіант у його статус виходу POSIX через `ExitCode.code(&self) -> Int`. Зручні допоміжні методи `ExitCode.ok()`, `ExitCode.usage()` і `ExitCode.fail()` також конструюють `Ok`, `Usage` та `GenericError`; довільні статуси використовують `ExitCode.Custom(n)` або `core.base.env.exit(n)`.

| Варіант | Код | Значення |
| --- | ---: | --- |
| `Ok` | 0 | Успіх |
| `GenericError` | 1 | Загальна помилка |
| `Usage` | 2 | Неправильний `argv` або помилка розбору |
| `DataErr` | 65 | Некоректні вхідні дані або провалене уточнення |
| `NoInput` | 66 | Вхідний файл нечитабельний |
| `NoUser` | 67 | Невідомий адресат |
| `NoHost` | 68 | Невідомий хост |
| `Unavailable` | 69 | Сервіс недоступний |
| `Software` | 70 | Внутрішня програмна помилка |
| `OsErr` | 71 | Помилка рівня ОС |
| `CantCreate` | 73 | Не вдалося створити вивід |
| `IoErr` | 74 | Загальний збій вводу-виводу |
| `TempFail` | 75 | Тимчасовий збій (можна повторити) |
| `NoPerm` | 77 | Доступ заборонено |
| `ConfigErr` | 78 | Помилка конфігурації |
| `SigInt` | 130 | Перервано (`Ctrl-C`) |
| `SigTerm` | 143 | Завершено |
| `Custom(Int)` | *n* | Користувацький код виходу |

`ParseErrorKind` надає 13 варіантів (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`) з методами `to_exit(&self) -> ExitCode` і `tag(&self) -> Text`.

## Контекст, постійні прапорці та хуки життєвого циклу (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Тип | API | Призначення |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Метадані TTY, кольору та ідентичності для всього застосунку |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Матеріалізований знімок усіх `persistent`-прапорців, захоплених уздовж активного шляху команди |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Рішення керування хука життєвого циклу (`HookAbort` містить код виходу) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Тип функції хука |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Упорядковані ланцюжки хуків життєвого циклу (зупиняються на першому результаті, відмінному від `HookContinue`) |

## Ввід із відстеженням забрудненості (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` обгортає недовірений ввід CLI тегом походження `origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). Оскільки `Tainted<Text>` не реалізує `core.shell.escape.ShellEscape`, безпосереднє передавання його у `sh#"..."` є помилкою типів до моменту санітизації:

| Метод на `Tainted<Text>` | Тип повернення | Поведінка |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Приймає лише байти з `[A-Za-z0-9._/:=-]` (без метасимволів оболонки чи пробілів); інакше повертає `Result.Err` із назвою `origin` |
| `quote_shell(self)` | `Text` | Обгортає рядок в одинарні лапки POSIX, екрануючи вбудовані `'` як `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Приймає лише байти з `[A-Za-z0-9._/-]`; відхиляє інші символи через `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Розв'язання конфігурації (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` розв'язує значення прапорців крізь упорядковані шари пріоритету з відстеженням походження для кожного ключа:

| Тип | API / Варіанти | Призначення |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Шар розв'язання (`EnvSource` використовує `FlagSpec.env_fallback` або формує `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Статичний або ліниво обчислюваний шлях до файлу конфігурації |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Тег походження для розв'язаного значення |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Значення в парі з джерелом-переможцем |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Таблиця пошуку розв'язаних значень за ключем `config_path` (або довгим ім'ям прапорця) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Обходить джерела в порядку пріоритету вздовж `outcome.command_path` |

:::note{title="Статус FileSource"}
`ConfigSource.FileSource` приймається в ланцюжку `ConfigResolver`, але наразі повертає `Maybe.None` без читання файлів із диска. `CliSource`, `EnvSource` і `DefaultSource` розв'язують живі значення.
:::

## Автодоповнення, man-сторінки та JSON Schema {#completions-man-pages-and-json-schema}

### Автодоповнення оболонки (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` генерує скрипти автодоповнення для шести цільових оболонок: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell` і `Shell.Elvish` (кожен підтримує `shell.name() -> Text`).

### Man-сторінки (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` генерує документ groff/troff із розділами `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` та `AUTHOR`. `Section` охоплює `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) і `SystemAdmin` (8), із методом `section.number() -> Int`.

### JSON Schema (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` формує відформатований JSON, що містить `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (з арністю, видом, прапорцями persistent/counter/repeated/negatable, уточненнями й резервними змінними оточення), `groups`, `subcommands` і `hidden`. `render_compact(&spec) -> Text` виводить однорядковий підсумковий об'єкт.

## Вбудований frontmatter скриптів (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` витягує блоки метаданих після необов'язкового шебанга `#!`, підтримуючи як блоки `//! ---` ... `//! ---`, так і блоки `// /// script` ... `// ///`.

| Тип | Поля / Варіанти | Примітки |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` або `verum`), `requires_cogs: List<Text>` (`requires-cogs` або `dependencies`), `extras: Map<Text, Text>`; конструктор `Frontmatter.empty()` | Плоска підмножина ключ/значення та рядкових масивів (не універсальний парсер TOML) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; метод `to_text(&self) -> Text` | Реалізує `Display`, `Debug`, `PartialEq` та `Eq`; повертається за відсутності маркерів, некоректних рядків або дублікатів ключів |

## Інтерактивний хост REPL (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` перетворює будь-який `App` на рядковий інтерактивний інтерпретатор, що повторно використовує `CommandSpec` та реєстр обробників застосунку:

| Елемент | Сигнатура / Варіанти | Призначення |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, а також геттери `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Конфігурація сеансу (типово: запрошення `"<app_name>> "`, історія увімкнена з обмеженням `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Буфер історії в межах сеансу |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Класифікація сирого вхідного рядка |
| `classify` | `fn(line: &Text) -> LineAction` | Розпізнає `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h` або передає далі токенізований `argv` |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Розбиває за пробілами, зберігаючи фрагменти у подвійних лапках `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Читає рядки зі stdin, диспетчеризує через `app.try_run` і повертає останній `ExitCode` обробника |

## Валідація уточнень (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` поєднує метадані `RefinementHandle` із валідаторами часу виконання (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Елемент | Сигнатура | Поведінка |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Зіставляє імена полів/прапорців із функціями-предикатами часу виконання |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Шукає `field_name`, коли наявне уточнення, і відображає збої на `ParseError.refinement_failed` (пропускає, якщо предикат не зареєстровано) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Перевіряє розбір цілого числа та належність замкненому інтервалу `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Перевіряє розбір числа з рухомою комою та належність замкненому інтервалу `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Перевіряє `v.len()` у межах `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Перевіряє точну належність до `values` |

## Статична верифікація граматики (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` надає два взаємодоповнювальні шари верифікації дерева команд, що спираються на автономний пропозиційний SAT-розв'язувач DPLL. Усі перевірки повертають `VerificationReport`, чий метод `is_clean(&self) -> Bool` повідомляє, чи зафіксовано бодай одну знахідку рівня `Severity.Error`, а `to_text(&self) -> Text` формує шляхи на кшталт `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Структурна верифікація (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` обходить корінь і всі підкоманди в порядку оголошення, перевіряючи:

- Відсутність дублікатів довгих імен прапорців у межах команди.
- Відсутність дублікатів коротких літер прапорців у межах команди.
- Що кожен учасник `ArgGroup` посилається на наявний довгий прапорець.
- Що жоден обов'язковий прапорець не має прямого `conflicts_with` з іншим обов'язковим прапорцем.

Типи: `Severity` (`Error`, `Warning`, `Info`), `Finding` (геттери `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Пропозиційний SAT-розв'язувач (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

`BoolFormula` володіє своїми операндами (`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`). Обчислювачі позичають `&BoolFormula`, тож одне дерево формули можна опитувати багаторазово. За часткового присвоєння `evaluate(&formula, &assignment) -> EvalResult` повертає `EvalResult.Unknown`, коли будь-який операнд, потрібний для визначення результату, не призначений.

| Група | Функції |
| --- | --- |
| Конструктори | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Кардинальні помічники | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Розв'язання та інспекція | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Когерентність обмежень (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` кодує обов'язкові прапорці, обмеження `ArgGroup`, імплікації `requires` та виключення `conflicts_with` у пропозиційну формулу й перевіряє обрані варіанти `Property` уздовж дерева команд:

| Елемент | Значення |
| --- | --- |
| `Property.CoherentGrammar` | Існує щонайменше один коректний виклик, що задовольняє всі обмеження прапорців і груп |
| `Property.MutexCoverage` | Кожна група `GroupKind.Exclusive` забороняє одночасну активацію будь-якої пари своїх учасників |
| `Property.RequiredReachable` | Кожен обов'язковий прапорець може бути істинним принаймні в одному коректному виклику |
| `Property.RequiredNoConflict` | Жоден транзитивний ланцюжок `requires` / `conflicts_with` не робить обов'язкові прапорці спільно невиконуваними |
| `all_properties()` | Повертає `List<Property>`, що містить усі чотири властивості |
| `verify_smt(&cmd, &properties)` | Запускає запитані SAT-перевірки по всьому дереву команд |
| `verify_smt_all(&cmd)` | Запускає всі чотири властивості |
| `verify_full(&cmd, &properties)` | Компонує структурну перевірку `verify(&cmd)` із подальшим `verify_smt(&cmd, &properties)` |

На macOS нативне виконання глибоко вкладених клієнтів верифікації може завершитися аварійно до повернення звіту; запускайте набори верифікації в інтерпретаторі під час перевірки великих вкладених дерев.

## Інтеграція дозволів (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` визначає грубозернисті повноваження `Permission` (`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, кожне з `.name() -> Text`), контейнер `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`) і `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` повертає `Result.Err(ParseError)` із назвою першого відсутнього дозволу; застосунки, що безпосередньо відображають відмови на код виходу процесу, використовують `ExitCode.NoPerm` (`77`). Про примусову ізоляцію скриптів через `--allow=<scope>[=<targets>]` і `--deny-all` на рівні CLI див. [Дозволи режиму скриптів](../getting-started/script-mode.md).

## Реєстр плагінів і зовнішні підкоманди (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` надає два явні механізми:

- **Внутрішньопроцесні маніфести плагінів:** `PluginManifest.new(name, version)` зберігає метадані плагіна та надані підкоманди `CommandSpec`; `PluginRegistry.new()`, `.install(manifest)`, `.count()` і `.attach_to(&mut root_spec)` зливають ці підкоманди до кореневої специфікації. Автоматичного пошуку плагінів у `cog` чи файловій системі через `discover()` немає.
- **Пошук шляхів зовнішніх підкоманд:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` розбиває `$PATH` (за `:` у Unix, `;` у Windows) і формує `<dir>/<app_name>-<subcmd>`. Наразі функція повертає перший непорожній шлях-кандидат, побудований із `$PATH`, не перевіряючи наявність файлу чи прав виконання на диску — перед запуском викликачі мають перевірити повернутий шлях за допомогою `core.io.fs`.

## Допоміжні засоби тестування (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` надає розбір `argv` у межах процесу, фазинг і порівняння зі знімками (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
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

Використовуйте `snapshot_help(&spec, &expected)` або `snapshot_text(&actual, &expected, &label)`, щоб звірити згенеровану довідку, автодоповнення чи man-сторінку з очікуваним рядком.

## Статус {#status}

| Підмодуль | Статус | Набір тестів відповідності |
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

## Див. також {#see-also}

- [Режим скриптів](../getting-started/script-mode.md) — однофайлові скрипти з підтримкою шебанга та дозволами у frontmatter.
- [`core.shell`](./shell.md) — типізований скриптинг оболонки, конвеєри команд і допоміжні функції `core.shell.script`.
- [`core.term`](./term.md) — оформлення термінала, що лежить в основі адаптивного виведення `core.cli.help`.
- [Книга рецептів: створення утиліти CLI](../cookbook/cli-tool.md) — наскрізний розібраний приклад.
