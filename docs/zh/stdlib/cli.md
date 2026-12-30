---
sidebar_position: 30
title: "core.cli — 声明式 CLI 框架"
description: "以 Verum 方式构建命令行工具：类型化参数协议（FromArg / ValueEnum）、流式 AppBuilder、组合子解析器、结构化诊断、符合 sysexits 的退出码、Shell 补全、man 手册页、JSON Schema、配置解析、污点追踪、REPL 宿主以及 SAT/结构语法验证。"
status: partial
status_detail: "core-tests/cli 中各子模块测试套件（builder、completion、config、context、derive、error、frontmatter、help、json_schema、manpage、parser、permissions、plugin、prelude、refinement、repl、runtime、sat、smt_verify、spec、tainted、testing、types 与 verify——其中 runtime 同时验证 core.cli.example）的解释器一致性测试均已通过。记录类型的 @command 派生会生成 __cli_spec_for_<TypeName>，而和类型子命令与 ConfigSource.FileSource 的磁盘加载仍未实现；原生 AOT 对等性另行追踪。"
slug: "/zh/docs/stdlib/cli"
locale: "zh"
canonicalId: "stdlib/cli"
canonicalSha256: "3ff6c4f112a0e723"
---

# `core.cli` — 声明式 CLI 框架 {#core-cli-declarative-cli-framework}

**分层：** Ring 5（`domain`） · **挂载：** `mount core.cli.*;` 或 `mount core.cli.prelude.*;`

`core.cli` 是 Verum 用于构建命令行界面的标准库工具包。它将 CLI 建模为一棵值类型的 `CommandSpec` 树——包含参数、标志、子命令、关系组、精化约束、环境变量回退与示例——由此单一定义派生出参数解析、自适应帮助渲染、Shell 补全脚本、`man(1)` 手册页、JSON Schema 导出、REPL 分派与静态语法验证。

当构建受益于类型化规范、自动生成的帮助/补全/手册页以及语法验证的多标志或子命令驱动工具时，请选用 `core.cli`。对于仅检查位置参数 `args()` 或运行外部进程的轻量级单文件自动化脚本，优先选择 [`core.shell.script`](./shell.md#script)。

### 选择 API 风格 {#choosing-an-api-style}

| 方式 | 模块 / 特性 | 最适用场景 |
|---|---|---|
| **流式 `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | 具备完整帮助、补全、手册页与 JSON Schema 的生产级多子命令 CLI |
| **记录类型上的 `@command` 派生** | `core.cli.derive`（`__cli_spec_for_<Type>`） | 直接从类型化的标志/参数记录生成 `CommandSpec` |
| **组合子解析器** | `core.cli.parser` | 自定义参数语法或在不借助 `App` 分派的情况下嵌入标志解析 |
| **轻量级 Shell 脚本** | [`core.shell.script`](./shell.md#script) | 读取 `args()` 并调用外部工具的单文件 DevOps/自动化脚本 |

## 快速开始 {#quick-start}

```verum
mount core.cli.prelude.*;
mount core.cli.json_schema;

fn greet_handler(ctx: &HandlerContext) -> ExitCode {
    let name = ctx.arg_value(&"name").unwrap_or("world");
    let count_text = ctx.flag_value(&"count").unwrap_or("1");
    let count = count_text.parse_int().unwrap_or(1);
    let no_newline = ctx.switch_set(&"no-newline");

    let mut i = 0;
    while i < count {
        if no_newline {
            print(f"hello, {name}");
        } else {
            print(f"hello, {name}\n");
        }
        i = i + 1;
    }
    ExitCode.Ok
}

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
        .handler(HandlerRef.NamedHandler("greet"))
        .build();

    // 可选：导出该规范的机器可读 JSON 描述。
    let _schema = json_schema.render(&spec);

    let app = App.from_spec(spec).register("greet", greet_handler);
    app.run_or_exit();
}
```

## 模块布局 {#module-layout}

`mount core.cli.*;` 重导出了核心规范、协议、错误、解析器、帮助、构建器以及运行时符号（`CommandSpec`、`ArgSpec`、`FlagSpec`、`ArgGroup`、`GroupKind`、`Arity`、`CommandSettings`、`ColorChoice`、`ErrorFormat`、`TopicSeparator`、`InvocationStyle`、`InteractivePolicy`、`CompletionSource`、`Example`、`DeprecationNote`、`HandlerRef`、`RefinementHandle`、`FromArg`、`ValueEnum`、`ArgKind`、`ParseError`、`ParseErrorKind`、`ParseDiagnostic`、`ExitCode`、`ParseOutcome`、`parse_argv`、`render_help`、`HelpStyle`、`AppBuilder`、`ArgBuilder`、`FlagBuilder`、`App`、`HandlerContext`、`dispatch`）。

`mount core.cli.prelude.*;` 以精选脚本预导入模块的形式提供相同的日常子集（不包含 `DeprecationNote`、`ParseOutcome` 与 `parse_argv`）。

| 子模块 | 主要接口 |
| --- | --- |
| `core.cli.prelude` | 规范、类型、错误、构建器、运行时与帮助的精选重导出 |
| `core.cli.spec` | `CommandSpec`、`ArgSpec`、`FlagSpec`、`ArgGroup`、`GroupKind`、`Arity`、`CommandSettings`、`ColorChoice`、`ErrorFormat`、`TopicSeparator`、`InvocationStyle`、`InteractivePolicy`、`CompletionSource`、`Example`、`DeprecationNote`、`HandlerRef`、`RefinementHandle` |
| `core.cli.types` | `FromArg`、`ValueEnum`、`ArgKind` |
| `core.cli.error` | `ExitCode`、`ParseError`、`ParseErrorKind`、`ParseDiagnostic` |
| `core.cli.builder` | `AppBuilder`、`ArgBuilder`、`FlagBuilder` |
| `core.cli.parser` | `parse_argv`、`ParseOutcome`、`CapturedArg`、`CapturedFlag`、`Parser<A>`、`ParseStep<A>`、`ParserDescription`、`ArgParser`、`FlagParser`、`OptionalParser`、`ManyParser`、`ParserTransformer`、`arg`、`flag`、`optional`、`many` |
| `core.cli.help` | `HelpStyle`、`render_help`、`render_usage_line` |
| `core.cli.runtime` | `App`、`HandlerContext`、`CliHandler`、`HandlerRegistry`、`dispatch` |
| `core.cli.context` | `CliContext`、`GlobalFlags`、`HookOutcome`、`Hook`、`LifecycleHooks` |
| `core.cli.tainted` | `Tainted<T>`、`sanitize_shell`、`quote_shell`、`sanitize_filename` |
| `core.cli.config` | `ConfigResolver`、`ResolvedConfig`、`ResolvedValue`、`SourceTag`、`ConfigSource`、`FilePathOrPath` |
| `core.cli.completion` | `Shell`、`render`（Bash、Zsh、Fish、PowerShell、Nushell、Elvish） |
| `core.cli.manpage` | `Section`、`render`（groff/troff `man(1)`–`man(8)` 生成器） |
| `core.cli.json_schema` | `render`、`render_compact` |
| `core.cli.frontmatter` | `Frontmatter`、`FrontmatterError`、`parse`（`//! ---` 与 `// /// script` 元数据） |
| `core.cli.permissions` | `Permission`、`PermissionPolicy`、`check_command` |
| `core.cli.repl` | `ReplConfig`、`ReplState`、`LineAction`、`classify`、`tokenise`、`run` |
| `core.cli.plugin` | `PluginManifest`、`PluginRegistry`、`resolve_external` |
| `core.cli.refinement` | `TextPredicate`、`PredicateRegistry`、`validate_value`、`validate_int_range`、`validate_float_range`、`validate_text_length`、`validate_one_of` |
| `core.cli.verify` | `Severity`、`Finding`、`VerificationReport`、`verify` |
| `core.cli.sat` | `BoolFormula`、`EvalResult`、`SatResult`、构造器、`collect_vars`、`evaluate`、`solve`、`is_sat`、`is_unsat`、`find_model`、`is_valid`、`render_assignment` |
| `core.cli.smt_verify` | `Property`、`all_properties`、`verify_smt`、`verify_smt_all`、`verify_full` |
| `core.cli.derive` | `FieldKindHint`、`flag_from_meta`、`arg_from_meta`、`handler_ref` |
| `core.cli.example` | 可运行的 CLI 规范与分派示例 |
| `core.cli.testing` | `SimResult`、`try_parse`、`argv_of`、`snapshot_help`、`snapshot_text`、`ArgvFuzzCallback`、`fuzz_one` |

## 心智模型与入口参数 {#mental-model-and-entry-point-arguments}

一个 CLI 程序是一棵由 `CommandSpec` 节点组成的树。每个命令声明位置参数（`ArgSpec`）、命名选项（`FlagSpec`）、子命令（`CommandSpec`）、关系标志组（`ArgGroup`）、使用示例（`Example`）、设置（`CommandSettings`）以及一个处理函数引用（`HandlerRef`）。

### 在 `main` 中读取参数 {#reading-arguments-in-main}

在解释器和原生 macOS 可执行文件中，`fn main()` 可以读取 `core.base.env.args()`，其第一个元素（`args[0]`）是程序名称。

在这两个目标平台上，`fn main(args: List<Text>) -> Int` 都会按顺序接收一个拥有所有权的用户参数列表，其中第一个用户参数为 `args[0]`。不传参数时得到空列表；空字符串仍计为一个参数；返回的 `Int` 用于设置进程退出码。

原生 macOS 可执行文件会在调用 `main(args)` 之前拒绝无效的 UTF-8。原生 Windows 构建会拒绝 `fn main(args: List<Text>) -> Int` 签名，因为启动代码不提供该列表——在 Windows 上请使用 `fn main()`。

## 规范模型（`core.cli.spec`） {#specification-model-core-cli-spec}

### 核心描述符与元数 {#core-descriptors-and-arity}

| 类型 | 构造器 / 变体 | 用途 |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`、`with_version`、`add_arg`、`add_flag`、`add_subcommand`、`add_group`、`add_example`、`find_subcommand`、`find_flag_long`、`find_flag_short`、`long_names`、`subcommand_names` | 值类型的根命令或子命令描述符 |
| `ArgSpec` | `required(name, help)`、`optional(name, help)`、`variadic(name, help)` | 位置参数规范 |
| `FlagSpec` | `switch(long, help)`、`value(long, help)` 以及修饰器 `.short(ch)`、`.persistent()`、`.counter()`、`.repeated()`、`.negatable()`、`.env(name)` | 命名的 `--long` / `-s` 选项描述符 |
| `Arity` | `Exactly(Int)`、`AtMost(Int)`、`AtLeast(Int)`、`Range(Int, Int)`、`Unlimited`；辅助函数 `one()`、`optional()`、`is_switch()`、`lower_bound()`、`upper_bound()`、`is_required()` | 参数或标志所消耗的 argv 记号数量 |
| `ArgGroup` | `exclusive(name, members)`、`one_required(name, members)`、`with_help(help)` | 作用于一组标志长名称的命名关系约束 |
| `GroupKind` | `Exclusive`（至多一个）、`Required`（恰好一个）、`RequiredAll`（全部必填）、`OptionalAll`（全有或全无） | 关系约束语义 |
| `Example` | `Example.new(command, description)` | 在帮助与手册页中渲染的使用示例 |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | 命令弃用元数据 |
| `HandlerRef` | `NoHandler`、`NamedHandler(Text)` | 由 `HandlerRegistry` 解析的符号化处理函数引用 |
| `RefinementHandle` | 携带可读谓词 `expression` 以及可选的 `lower` 与 `upper` 提示 | 将规范字段连接到帮助输出与 `core.cli.refinement` |

### 设置与策略枚举 {#settings-and-policy-enums}

| 类型 | 变体 / 字段 | 职责 |
| --- | --- | --- |
| `CommandSettings` | 私有/内部解析器与帮助标志（`disable_help_flag`、`disable_version_flag`、`subcommand_required`、`allow_negative_numbers`、`color`、`error_format`、`topic_separator`、`invocation_style` 等；通过 `CommandSettings.default()` 构造） | 逐命令的解析器与帮助行为配置（`Default` 提供标准设置；`spec.vr` 记录/枚举类型派生 `Clone`） |
| `ColorChoice` | `AutoColor`、`AlwaysColor`、`NeverColor` | ANSI 样式策略 |
| `ErrorFormat` | `HumanError`、`JsonError`、`RawError` | 诊断输出格式 |
| `TopicSeparator` | `SpaceSep`、`ColonSep`、`SlashSep` | 子命令分隔符样式 |
| `InvocationStyle` | `GitStyle`、`DockerStyle`、`OclifStyle`、`KubectlStyle` | 顶层命令树风格约定 |
| `InteractivePolicy` | `Never`、`OnTty`（默认）、`Always` | 当必填槽位缺失时的交互式回退策略 |
| `CompletionSource` | `NoCompletion`（默认）、`Static(List<Text>)`、`FilePath`、`DirectoryPath`、`Hostname`、`ProcessName`、`EnumValues(List<Text>)`、`Dynamic(Text)` | 供 Shell 补全生成器使用的值建议来源 |

## 构建器 API（`core.cli.builder`）与运行时（`core.cli.runtime`） {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`、`ArgBuilder` 和 `FlagBuilder` 以流式风格构造 `CommandSpec`、`ArgSpec` 与 `FlagSpec` 值。`AppBuilder.new(name, about)` 同时接收命令名称与单行简介；`FlagBuilder.switch` 与 `FlagBuilder.value` 在构造时即选定开关标志还是带值标志的元数。

| 构建器 | 可链式调用方法 | 终结方法 |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`、`version`、`long_about`、`author`、`alias`、`arg`、`flag`、`subcommand`、`group`、`example`、`hidden`、`after_help`、`settings`、`require_subcommand`、`handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`、`optional`、`variadic`、`arity`、`placeholder`、`long_help`、`default`、`env`、`config`、`refinement`、`completion`、`interactive`、`hidden`、`kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`、`value(long, help)`、`short`、`arity`、`placeholder`、`long_help`、`default`、`env`、`config`、`refinement`、`completion`、`interactive`、`persistent`、`repeated`、`counter`、`negatable`、`requires`、`conflicts_with`、`hidden`、`kind` | `.build() -> FlagSpec` |

### 使用 `App` 与 `HandlerContext` 分派 {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` 将一个 `CommandSpec` 包装为空 `HandlerRegistry` 和默认 `HelpStyle`：

- `.register(name: Text, h: CliHandler) -> App` 将 `CliHandler`（`fn(&HandlerContext) -> ExitCode`）绑定到 `HandlerRef.NamedHandler(name)`。
- `.with_help_style(style: HelpStyle) -> App` 覆写帮助渲染风格（`HelpStyle.default()`、`HelpStyle.plain()`、`HelpStyle.resolve_color(&choice, stdout_is_tty)`）。
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` 解析 `argv`（其中 `argv[0]` 为可执行文件名），对 `--help`/`-h` 和 `--version`/`-V` 执行短路处理，沿着已匹配的命令路径为未提供的标志应用 `env_fallback` 值，执行校验，并在不退出进程的前提下分派至匹配的处理函数。
- `.run_or_exit() -> !` 读取 `core.base.env.args()`，运行 `try_run`，将错误渲染到标准错误输出，并调用 `core.base.env.exit(...)`。
- `dispatch(spec, handler) -> !` 是面向单命令脚本的顶层便捷辅助函数，其根规范绑定 `HandlerRef.NamedHandler("root")`。

在处理函数内部，`HandlerContext` 提供：

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | 借用已捕获的标志记录（`CapturedFlag` 暴露 `values(&self) -> &List<Text>` 与 `occurrences(&self) -> Int`；`CapturedArg` 暴露 `values(&self) -> &List<Text>`） |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | 当 `occurrences > 0` 时返回 `true` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | 返回 `long` 标志捕获到的第一个值 |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | 返回位置参数 `name` 捕获到的第一个值 |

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

// 测试模式：在不退出的情况下解析构造的 argv。
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// 导出该规范的 JSON Schema（`render` 或 `render_compact`）。
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` 构造一个具有必填元数（`Arity.Exact(1)`）的标志。当带值标志可以在 `argv` 中省略时（包括 `ArgGroup.exclusive(...)` 分组中的可选成员），请调用 `.arity(Arity.optional())`。

## 声明式 API — `@command` 派生 {#declarative-api-command-derive}

:::caution{title="声明式属性降级状态"}
`@command` 已在编译器的 `DeriveCommand` 遍中为**记录类型**接入，会生成 `__cli_spec_for_<TypeName>() -> CommandSpec` 工厂函数。和类型子命令枚举以及直接在 `fn main` 上使用自定义 `Args` 参数尚不支持；如需完整的子命令树与自定义分派，请使用 `AppBuilder` 构建规范并注册接收 `&HandlerContext` 的处理函数。
:::

`core.cli.derive` 定义了针对 `core/cli/derive_example.vr` 中所演示属性语法的降级辅助函数（`FieldKindHint`、`flag_from_meta`、`arg_from_meta`、`handler_ref`）：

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

## 解析规则与组合子（`core.cli.parser`） {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` 将 `argv[0]` 消费为可执行程序名称，并按 GNU getopt 风格解析选项：

- 长选项：`--flag value`、`--flag=value`（仅首个 `=` 分隔名称与值，因此 `--mode=λ=x` 得到 `λ=x`，`--mode=` 得到 `""`），以及针对标记了 `.negatable()` 标志的 `--no-flag`。
- 短选项：`-f value`、`-fvalue`（紧贴值）以及打包开关 `-abc`（每个元数均为 `Exactly(0)`）。
- 内置短路处理：`--help` / `-h`（除非启用 `disable_help_flag`）与 `--version` / `-V`（除非启用 `disable_version_flag`）。
- 哨兵记号：`--` 结束选项解析（后续记号捕获在 `ParseOutcome` 中，可通过 `trailing(&self) -> &List<Text>` 读取，同时还有 `command_path(&self) -> &List<Text>`、`help_requested(&self) -> Bool` 与 `version_requested(&self) -> Bool`）；单独的 `-` 视作位置参数；当启用 `allow_negative_numbers` 时，`-1` 也视作位置参数。

### 组合子接口 {#combinator-surface}

`Parser<A>` 在从索引 `at` 开始的借用切片 `tokens: &[Text]` 上操作（对于 `main(args)` 从 `0` 开始，若跳过来自 `env.args()` 的 `argv[0]` 则从 `1` 开始）：

| `ParseStep<A>` 变体 | 含义 |
| --- | --- |
| `Matched { value, next }` | 匹配成功；从索引 `next` 继续解析（`next` 可以等于 `tokens.len()`） |
| `Mismatch(error)` | 在 `at` 处拒绝输入；其他组合子仍可尝试 `at` |
| `Failed(error)` | 已提交的解析错误（例如匹配的长标志缺少其值或索引越界） |

内置组合子：`arg(ArgSpec) -> ArgParser`、`flag(FlagSpec) -> FlagParser`、`optional<A, P>(inner: P) -> OptionalParser<A, P>` 以及 `many<A, P>(inner: P) -> ManyParser<A, P>`。`many` 的每次迭代必须推进 `next > cursor`；零进度匹配会返回 `ParseStep.Failed`。`ParserTransformer`（`ParserTransformer.new(name)`）定义了变换器描述符形态。

## 类型化参数协议（`core.cli.types`） {#typed-argument-protocols-core-cli-types}

| 协议 / 类型 | 契约 |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` 与默认方法 `fn arg_kind() -> ArgKind`。内置实现包括：`Text`、`Int`、`Float`、`Bool`（`true`/`1`/`yes`/`y`/`on` 与 `false`/`0`/`no`/`n`/`off`）、`Char`、`Maybe<T: FromArg>`、`List<Byte>`。 |
| `ValueEnum` | 固定字符串字母表：`variants() -> List<Text>`、`from_variant(s: &Text) -> Result<Self, ParseError>`、`to_variant(&self) -> Text`。 |
| `ArgKind` | 占位符与补全提示枚举（`Generic`、`TextKind`、`IntKind`、`FloatKind`、`BoolKind`、`PathKind`、`DirectoryKind`、`FileKind`、`HostnameKind`、`UrlKind`、`EmailKind`、`PortKind`、`DurationKind`、`DateTimeKind`、`EnumKind(List<Text>)`），提供 `placeholder(&self) -> Text` 与 `tag(&self) -> Text`。 |

## 错误模型与退出码（`core.cli.error`） {#error-model-and-exit-codes-core-cli-error}

`ParseError`（实现了 `Display` 和 `Debug`）携带一个 `ParseErrorKind`、可选的 `field` 与 `value`、通过 `message(&self) -> &Text` 获取的可读摘要、通过 `diagnostics(&self) -> &[ParseDiagnostic]` 获取的有序提示列表（`DidYouMean`、`ExpectedOneOf`、`ValidRange`、`SeeHelp`、`Note`，各自均实现 `to_text()`），以及 `exit_code(&self) -> ExitCode`。未知标志与未知子命令会自动附加基于 Levenshtein 距离的“你是不是想输入”提示。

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

### `ExitCode`（与 `sysexits.h` 对齐） {#exitcode-sysexits-h-alignment}

`ExitCode`（实现了 `Display` 和 `Debug`）通过 `ExitCode.code(&self) -> Int` 将每个变体映射为其 POSIX 退出状态码。便捷辅助方法 `ExitCode.ok()`、`ExitCode.usage()` 与 `ExitCode.fail()` 也可分别构造 `Ok`、`Usage` 和 `GenericError`；任意状态码可使用 `ExitCode.Custom(n)` 或 `core.base.env.exit(n)`。

| 变体 | 退出码 | 含义 |
| --- | ---: | --- |
| `Ok` | 0 | 成功 |
| `GenericError` | 1 | 通用错误 |
| `Usage` | 2 | 无效 argv 或解析错误 |
| `DataErr` | 65 | 输入数据无效或精化校验失败 |
| `NoInput` | 66 | 输入文件不可读 |
| `NoUser` | 67 | 收件人/用户未知 |
| `NoHost` | 68 | 主机未知 |
| `Unavailable` | 69 | 服务不可用 |
| `Software` | 70 | 内部软件错误 |
| `OsErr` | 71 | 操作系统级错误 |
| `CantCreate` | 73 | 无法创建输出 |
| `IoErr` | 74 | 通用 I/O 失败 |
| `TempFail` | 75 | 临时失败（可重试） |
| `NoPerm` | 77 | 权限被拒绝 |
| `ConfigErr` | 78 | 配置错误 |
| `SigInt` | 130 | 被中断（`Ctrl-C`） |
| `SigTerm` | 143 | 被终止 |
| `Custom(Int)` | *n* | 自定义退出码 |

`ParseErrorKind` 提供 13 个变体（`UnknownFlag`、`UnknownSubcommand`、`MissingRequired`、`MissingValue`、`InvalidValue`、`DuplicateFlag`、`TooFewValues`、`TooManyValues`、`RefinementFailed`、`MutexConflict`、`RequiresMissing`、`NotATty`、`InternalError`），并带有 `to_exit(&self) -> ExitCode` 与 `tag(&self) -> Text`。

## 上下文、持久标志与生命周期钩子（`core.cli.context`） {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| 类型 | API | 用途 |
| --- | --- | --- |
| `CliContext` | `new(app_name)`、`with_version(v)`、`with_tty(stdout, stderr, stdin)`、`with_color(color)` | 应用级的 TTY、色彩与身份元数据 |
| `GlobalFlags` | `empty()`、`from_outcome(cmd, path, outcome)`、`switch_set(&long)`、`value(&long)` | 沿当前活动命令路径捕获的所有 `persistent` 标志的物化快照 |
| `HookOutcome` | `HookContinue`、`HookSkip`、`HookAbort(Int)` | 生命周期钩子控制决策（`HookAbort` 携带退出码） |
| `Hook` | `fn(&CliContext) -> HookOutcome` | 钩子函数类型 |
| `LifecycleHooks` | `new()`、`add_before_args_parse`、`add_before_run`、`add_after_run`、`add_on_error`、`run_chain(&hooks, &ctx)` | 有序的生命周期钩子链（遇到首个非 `HookContinue` 结果即停止） |

## 污点追踪输入（`core.cli.tainted`） {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` 使用来源标记 `origin: Text` 包装不可信的 CLI 输入（`Tainted.new(inner, origin)`、`origin(&self) -> &Text`、`into_unchecked(self) -> T`）。由于 `Tainted<Text>` 未实现 `core.shell.escape.ShellEscape`，在经过净化之前将其直接传入 `sh#"..."` 会触发类型错误：

| `Tainted<Text>` 上的方法 | 返回类型 | 行为 |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | 仅接受 `[A-Za-z0-9._/:=-]` 内的字节（不含 Shell 元字符或空白符）；否则返回标明 `origin` 的 `Result.Err` |
| `quote_shell(self)` | `Text` | 用 POSIX 单引号包裹字符串，并将内嵌的 `'` 转义为 `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | 仅接受 `[A-Za-z0-9._/-]` 内的字节；遇到其他字符返回 `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## 配置解析（`core.cli.config`） {#configuration-resolution-core-cli-config}

`core.cli.config` 跨有序优先级层解析标志值，并按每个键追踪来源：

| 类型 | API / 变体 | 用途 |
| --- | --- | --- |
| `ConfigSource` | `CliSource`、`EnvSource(prefix: Text)`、`FileSource(FilePathOrPath)`、`DefaultSource` | 解析层（`EnvSource` 使用 `FlagSpec.env_fallback` 或推导 `<prefix><UPPER_LONG>`） |
| `FilePathOrPath` | `FileText(Text)`、`FileLazy(fn() -> Maybe<Text>)` | 静态或惰性计算的配置文件路径 |
| `SourceTag` | `FromCli`、`FromEnv(Text)`、`FromFile(Text)`、`FromDefault`；`to_text(&self)` | 已解析值的来源标记 |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | 值与其胜出层来源的配对 |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`、`get_text(&key) -> Maybe<Text>`、`debug_render(&self) -> Text` | 按 `config_path`（或标志长名称）索引的已解析查找表 |
| `ConfigResolver` | `new()`、`add_source(src)`、`default_chain()`、`resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | 沿 `outcome.command_path` 按优先级顺序遍历各配置源 |

:::note{title="FileSource 状态"}
`ConfigResolver` 链中接受 `ConfigSource.FileSource`，但目前不读取磁盘文件而直接返回 `Maybe.None`。`CliSource`、`EnvSource` 与 `DefaultSource` 会解析实际值。
:::

## 补全脚本、man 手册页与 JSON Schema {#completions-man-pages-and-json-schema}

### Shell 补全脚本（`core.cli.completion`） {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` 为六种目标 Shell 生成补全脚本：`Shell.Bash`、`Shell.Zsh`、`Shell.Fish`、`Shell.PowerShell`、`Shell.Nushell` 和 `Shell.Elvish`（各自均支持 `shell.name() -> Text`）。

### man 手册页（`core.cli.manpage`） {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` 生成包含 `NAME`、`SYNOPSIS`、`DESCRIPTION`、`OPTIONS`、`COMMANDS`、`EXAMPLES`、`ENVIRONMENT`、`EXIT STATUS` 和 `AUTHOR` 章节的 groff/troff 文档。`Section` 涵盖 `UserCommands`（1）、`SystemCalls`（2）、`LibraryCalls`（3）、`SpecialFiles`（4）、`FileFormats`（5）、`Games`（6）、`Misc`（7）以及 `SystemAdmin`（8），并提供 `section.number() -> Int`。

### JSON Schema（`core.cli.json_schema`） {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` 生成格式化缩进的 JSON，包含 `name`、`about`、`version`、`author`、`long_about`、`aliases`、`args`、`flags`（含元数、类型、persistent/counter/repeated/negatable 标记、精化约束及环境变量回退）、`groups`、`subcommands` 和 `hidden`。`render_compact(&spec) -> Text` 生成单行紧凑摘要对象。

## 内联脚本前置元数据（`core.cli.frontmatter`） {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` 从可选的 `#!` shebang 之后提取元数据块，同时支持 `//! ---` ... `//! ---` 块与 `// /// script` ... `// ///` 块。

| 类型 | 字段 / 变体 | 说明 |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`、`version: Maybe<Text>`、`description: Maybe<Text>`、`requires_verum: Maybe<Text>`（`requires-verum` 或 `verum`）、`requires_cogs: List<Text>`（`requires-cogs` 或 `dependencies`）、`extras: Map<Text, Text>`；构造器 `Frontmatter.empty()` | 扁平键/值与字符串数组子集（非通用 TOML 解析器） |
| `FrontmatterError` | `NoFrontmatter`、`MissingClosing`、`InvalidLine(Int, Text)`、`DuplicateKey(Text)`；方法 `to_text(&self) -> Text` | 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`；当标记缺失、行格式错误或键重复时返回 |

## 交互式 REPL 宿主（`core.cli.repl`） {#interactive-repl-host-core-cli-repl}

`core.cli.repl` 将任意 `App` 转换为行模式的交互式 Shell，直接复用应用的 `CommandSpec` 与处理函数注册表：

| 条目 | 签名 / 变体 | 用途 |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`、`with_prompt(p: Text)`、`with_history(Bool)`、`with_history_max(Int)`、`with_verbose_errors(Bool)`，以及读取方法 `prompt()`、`enable_history()`、`history_max()`、`verbose_errors()` | 会话配置（默认值：提示符 `"<app_name>> "`、启用历史且上限为 `1000`、`verbose_errors = false`） |
| `ReplState` | `new(cfg: ReplConfig)`、`push_history(&mut self, line: Text)`、`history(&self) -> &List<Text>` | 会话内历史缓冲区 |
| `LineAction` | `Quit`、`Skip`、`ShowHelp`、`ShowHistory`、`Forward(List<Text>)` | 原始输入行的分类结果 |
| `classify` | `fn(line: &Text) -> LineAction` | 识别 `:exit`/`:quit`/`:q`、`:help`/`?`、`:history`/`:h`，或转发分词后的 argv |
| `tokenise` | `fn(line: &Text) -> List<Text>` | 按空白符分割记号，同时尊重 `"..."` 双引号区间 |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | 从标准输入逐行读取，通过 `app.try_run` 分派，并返回最后一个处理函数的 `ExitCode` |

## 精化校验（`core.cli.refinement`） {#refinement-validation-core-cli-refinement}

`core.cli.refinement` 将 `RefinementHandle` 元数据与运行时校验器（`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`）配对：

| 条目 | 签名 | 行为 |
| --- | --- | --- |
| `PredicateRegistry` | `new()`、`register(name: Text, p: TextPredicate) -> PredicateRegistry`、`lookup(&self, name: &Text) -> Maybe<TextPredicate>` | 将字段/标志名称映射到运行时谓词函数 |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | 当存在精化约束时查找 `field_name`，并将失败映射为 `ParseError.refinement_failed`（若未注册谓词则直接放行） |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | 检查整数解析结果及闭区间 `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | 检查浮点数解析结果及闭区间 `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | 检查 `v.len()` 是否在 `[min_len, max_len]` 范围内 |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | 检查是否精确属于 `values` 中的成员 |

## 静态语法验证（`verify`、`sat`、`smt_verify`） {#static-grammar-verification-verify-sat-smtverify}

`core.cli` 由内置的命题 DPLL SAT 求解器提供支持，包含两层互补的命令树验证。所有检查均返回一个 `VerificationReport`，其中 `is_clean(&self) -> Bool` 报告是否记录了任何 `Severity.Error` 级别的发现，而 `to_text(&self) -> Text` 则会渲染完整路径，例如 `error [tool > stage]: group 'one' references unknown flag '--missing'`。

### 结构化验证（`core.cli.verify`） {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` 按声明顺序遍历根命令及所有子命令，检查以下各项：

- 命令内无重复的长标志名称。
- 命令内无重复的短标志字母。
- 每个 `ArgGroup` 成员均引用已存在的长标志。
- 不存在必填标志直接与另一个必填标志互设 `conflicts_with`。

类型：`Severity`（`Error`、`Warning`、`Info`）、`Finding`（读取方法 `severity(&self) -> &Severity`、`where_(&self) -> &Text`、`message(&self) -> &Text`）、`VerificationReport`（`empty()`、`findings(&self) -> &List<Finding>`、`is_clean()`、`to_text()`）。

### 命题 SAT 求解器（`core.cli.sat`） {#propositional-sat-solver-core-cli-sat}

`BoolFormula` 拥有其操作数的所有权（`True`、`False`、`Var(Text)`、`Not(Heap<BoolFormula>)`、`And(List<BoolFormula>)`、`Or(List<BoolFormula>)`、`Iff { left, right }`）。求值器以借用方式接收 `&BoolFormula`，因此同一棵公式树可被重复查询。在部分赋值下，只要决定结果所需的任一操作数未赋值，`evaluate(&formula, &assignment) -> EvalResult` 便返回 `EvalResult.Unknown`。

| 分组 | 函数 |
| --- | --- |
| 构造器 | `lit_true()`、`lit_false()`、`var(name)`、`not_(f)`、`and_(fs)`、`or_(fs)`、`imply_(a, b)`、`iff(a, b)` |
| 基数辅助函数 | `at_most_one(&vars)`、`at_least_one(&vars)`、`exactly_one(&vars)` |
| 求解与检查 | `collect_vars(&f)`、`evaluate(&f, &assignment) -> EvalResult`、`solve(&f) -> SatResult`、`is_sat(&f)`、`is_unsat(&f)`、`find_model(&f) -> Maybe<Map<Text, Bool>>`、`is_valid(&f)`、`render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### 约束一致性（`core.cli.smt_verify`） {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` 将必填标志、`ArgGroup` 约束、`requires` 蕴含关系与 `conflicts_with` 互斥关系编码为命题公式，并跨命令树检查选定的 `Property` 变体：

| 条目 | 含义 |
| --- | --- |
| `Property.CoherentGrammar` | 至少存在一种满足所有标志与分组约束的有效调用 |
| `Property.MutexCoverage` | 每个 `GroupKind.Exclusive` 分组均禁止同时激活其任意两个成员 |
| `Property.RequiredReachable` | 每个必填标志均能在至少一种有效调用中为真 |
| `Property.RequiredNoConflict` | 不存在使必填标志联合不可满足的传递性 `requires` / `conflicts_with` 链 |
| `all_properties()` | 返回包含全部四个性质的 `List<Property>` |
| `verify_smt(&cmd, &properties)` | 跨命令树运行请求的 SAT 检查 |
| `verify_smt_all(&cmd)` | 运行全部四个性质检查 |
| `verify_full(&cmd, &properties)` | 先执行结构化 `verify(&cmd)`，再执行 `verify_smt(&cmd, &properties)` |

在 macOS 上，原生执行深度嵌套的验证客户端程序可能在返回报告之前终止；校验大型嵌套命令树时请在解释器上运行验证套件。

## 权限集成（`core.cli.permissions`） {#permissions-integration-core-cli-permissions}

`core.cli.permissions` 定义了粗粒度的 `Permission` 能力（`NoPerm`、`FilesystemRead`、`FilesystemWrite`、`NetworkOutbound`、`NetworkInbound`、`ProcessSpawn`、`EnvRead`、`EnvWrite`、`RawSyscall(Text)`，各自均提供 `.name() -> Text`）、`PermissionPolicy` 容器（`unrestricted()`、`empty()`、`grant(p)`、`allows(&p)`）以及 `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`：

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` 返回指出首个缺失权限的 `Result.Err(ParseError)`；将权限拒绝直接映射为进程退出码的应用程序使用 `ExitCode.NoPerm`（`77`）。关于由 CLI 强制执行的 `--allow=<scope>[=<targets>]` 与 `--deny-all` 脚本沙箱控制，请参阅[脚本模式权限](../getting-started/script-mode.md)。

## 插件注册表与外部子命令（`core.cli.plugin`） {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` 提供两种显式机制：

- **进程内插件清单：** `PluginManifest.new(name, version)` 保存插件元数据及贡献的 `CommandSpec` 子命令；`PluginRegistry.new()`、`.install(manifest)`、`.count()` 与 `.attach_to(&mut root_spec)` 将这些子命令合并到根规范中。目前不提供自动 cog 或文件系统 `discover()`。
- **外部子命令路径查找：** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` 拆分 `$PATH`（Unix 上按 `:`，Windows 上按 `;`）并拼接为 `<dir>/<app_name>-<subcmd>`。当前它会返回由 `$PATH` 构造出的首个非空候选路径，而不会在磁盘上检查文件是否存在或具有可执行权限——调用方在派生子进程前应使用 `core.io.fs` 核实返回的路径。

## 测试辅助工具（`core.cli.testing`） {#testing-helpers-core-cli-testing}

`core.cli.testing` 提供进程内 argv 解析、模糊测试与快照比对能力（`try_parse`、`argv_of`、`fuzz_one`、`snapshot_help`、`snapshot_text`、`SimResult`、`ArgvFuzzCallback`）：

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

使用 `snapshot_help(&spec, &expected)` 或 `snapshot_text(&actual, &expected, &label)` 可将渲染后的帮助、补全脚本或手册页输出与预期字符串进行比对。

## 状态 {#status}

| 子模块 | 状态 | 一致性测试套件 |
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
| `core.cli.runtime`（含 `prelude`、`example`） | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## 另请参阅 {#see-also}

- [脚本模式](../getting-started/script-mode.md) —— 带有前置元数据权限控制的、对 shebang 友好的单文件脚本。
- [`core.shell`](./shell.md) —— 类型化 Shell 脚本、命令管道与 `core.shell.script` 辅助函数。
- [`core.term`](./term.md) —— 终端样式库，是 `core.cli.help` 自适应输出的基础。
- [实用指南：构建 CLI 工具](../cookbook/cli-tool.md) —— 端到端完整示例。
