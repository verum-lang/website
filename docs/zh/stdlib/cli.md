---
sidebar_position: 30
title: "core.cli — 声明式 CLI 框架"
description: "以 Verum 方式构建命令行工具：类型化参数协议（FromArg / ValueEnum）、流式 AppBuilder.new 构建器、基于组合子的解析器、“你是不是想输入”诊断提示、符合 sysexits 的退出码，以及声明式 @command 语法。"
status: regression-only
slug: "/zh/docs/stdlib/cli"
locale: "zh"
canonicalId: "stdlib/cli"
canonicalSha256: "d8f296fb2ace661d"
---

# `core.cli` — 声明式 CLI 框架 {#core-cli-declarative-cli-framework}

`core.cli` 是 Verum 用于构建命令行工具的一等工具包。它将 CLI 视为一个类型化接口表面——每个标志、参数和子命令都是一份声明式规范，由运行时解析为带有结构化诊断信息的已解析值——并将 Rust 风格的即兴 `args.next()` 解析留在属于它的编译器测试角落里。

> **一行入口。** `mount core.cli.*;` 会导入脚本所需的一切：类型、构建器、运行时、错误模型与帮助渲染器。无需第二个 cog，也无需过程宏折腾。

## 1. 心智模型 {#1-the-mental-model}

一个 CLI 程序是一棵由命令组成的树。每个命令包含：

- **标志（Flags）** —— 长选项（`--verbose`）和/或短选项（`-v`），可接收参数值（`--output FILE`）。
- **位置参数（Positional arguments）** —— 必填或可选，可配置**元数（arity）**（单个、重复、剩余全部）。
- **子命令（Subcommands）** —— 解析器递归进入的子命令。
- **处理函数（Handler）** —— 接收已解析参数记录与上下文并返回 `ExitCode` 的 Verum 函数。

其余一切（帮助文本、补全脚本、man 手册页、JSON Schema 描述、空运行模式）均由运行时根据这份规范自动派生。

### 在 `main` 中读取参数 {#read-arguments-in-main}

在解释器和原生 macOS 可执行文件中，`fn main()` 可以读取 `core.base.env.args()`。其第一个元素是程序名称。

在这两种环境下，`fn main(args: List<Text>) -> Int` 都会按顺序接收一个拥有所有权的用户参数列表。第一个用户参数是 `args[0]`。不传入参数时会得到空列表。空字符串仍然算作一个参数。返回的整数用于设置退出码。

原生 macOS 可执行文件会在调用该入口点之前拒绝无效的 UTF-8。原生 Windows 构建会拒绝此签名，因为启动代码无法提供该参数列表；针对该目标请使用 `fn main()`。

### 校验命令树 {#verify-a-command-tree}

`core.cli.verify.verify(&command)` 按声明顺序检查根命令及每个子命令。`VerificationReport.is_clean()` 报告是否发现错误。`to_text()` 包含完整命令路径，例如 `error [tool > stage]: group 'one' references unknown flag '--missing'`。

`core.cli.smt_verify.verify_smt(&command, &properties)` 遍历同一棵命令树。`Property.RequiredReachable` 检查每个必填标志是否都能参与至少一次有效调用。

重复长标志的诊断信息会包含命令路径和重复的标志名称。在 macOS 上，嵌套验证客户端的原生执行可能会在返回报告之前停止。

### 查询布尔约束 {#query-a-boolean-constraint}

`BoolFormula` 拥有其操作数的所有权。使用 `iff` 表示等价，使用 `imply_` 表示蕴含。求值器借用公式，因此你可以针对同一棵树提出多个查询。在部分赋值下，当等价式的任意一侧仍未确定时，`evaluate` 返回 `EvalResult.Unknown`。

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` 在存在可满足赋值时返回该赋值。`is_valid(&formula)` 搜索反例，并在每个赋值都满足约束时返回 `true`。

## 2. 声明式 API —— `@command` 派生（第一阶段） {#2-declarative-api-command-derive-phase-1}

:::caution{title="声明式语法"}
编译器不会根据 `@command` 生成命令解析器。下方示例仅用于演示语法。接收自定义 `Args` 记录的处理函数不能作为程序入口点。

`core/cli/derive_example.vr` 中的声明对属性参数使用 `=`，并使用接收 `&HandlerContext` 的命名处理函数。
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// 问候对象。
    @arg(positional, required) name: Text,

    /// 重复问候 N 次。
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// 省略末尾换行符。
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

`@command` 属性展示了规划中的声明式语法界面，对应生成 `CommandSpec` 与 `App` 以驱动 `core.cli.runtime` 的 `AppBuilder` 构建链。

## 3. 构建器 API —— `AppBuilder.new` {#3-builder-api-app-new-phase-0}

当你需要完全控制时——例如程序化生成规范、动态注册子命令、自定义补全逻辑——请直接使用 `AppBuilder` 构建命令树：

构建器为 `AppBuilder`，它同时接收命令名和单行描述——没有 `.about(…)` 步骤。标志是带值还是开关取决于其构造函数（`FlagSpec.value` 与 `FlagSpec.switch`），而不是 `.takes_value()` 构建器方法；并且每个规范构造函数都将帮助文本作为第二个参数。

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

`AppBuilder.build()` 返回一个 **`CommandSpec`**（即命令的描述），而 `App.from_spec` 将其转换为可运行的 `App`。`App` 不是泛型类型：它由 `{ spec, registry, style }` 组成，处理函数通过 `.register(name, handler)` 挂载。

单个参数的构建器为 `ArgBuilder` 和 `FlagBuilder`；两者均以 `.build()` 结尾并返回对应的规范。如果不需要额外配置步骤，可以直接使用 `ArgSpec` / `FlagSpec` 构造函数：

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

`App` 可以通过以下几种方式调用：

```verum
// 标准模式：从 `env` 解析 argv，分发并退出进程。
// `run_or_exit` 返回 `!` —— 不会返回。其内部读取 `env.args()`，
// 调用 `try_run`，并将 `code.code()` 传递给 `env.exit`。
app.run_or_exit();

// 测试模式：解析人工构造的 argv 向量并直接返回退出码，
// 而不退出进程。用于 `@test` 与黄金测试（golden-test）框架。
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-schema 导出：将规范序列化为供编辑器 / Shell / 补全引擎使用的稳定 schema。
// 它是作用于 SPEC 的自由函数，而非 app 上的方法 ——
// `core.cli.json_schema.{render, render_compact}`。
let schema = json_schema.render(&spec);
```

接收值的长标志同时支持 `--mode value` 和 `--mode=value` 两种形式。只有第一个等号会分隔名称与值。例如，`--mode=λ=x` 提供的值是 `λ=x`，而 `--mode=` 提供空值。命令解析器和标志组合子采用相同的规则。

解析器组合子读取 argv 词元的共享切片。调用 `parser.parse(tokens, at)` 时，对于传入 `main(args: List<Text>)` 的列表从位置 0 开始，或者从位置 1 开始以跳过 `env.args()` 中的程序名。返回结果为包含三个变体的 `core.cli.parser.ParseStep<A>`。

| 结果 | 含义 |
| --- | --- |
| `Matched { value, next }` | 解析器生成了一个值。从 `next` 继续解析，该位置可以等于切片长度。值可以从输入中借用。 |
| `Mismatch(error)` | 解析器在起始位置拒绝了该输入。其他解析器可以尝试该位置。 |
| `Failed(error)` | 解析器报告了已提交的错误，例如匹配的长标志缺少参数值。 |

例如，`many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))` 会收集连续的 `--mode` 值，并在遇到第一个不同的词元时停止。每次成功的重复都必须在切片内向前推进。无效位置或未推进位置的匹配都会产生 `Failed`。

使用 `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))` 最多读取一次出现。当该标志缺席时，结果包含 `Maybe.None` 与原始位置。如果该标志存在但缺少值，两个组合子都会报告其错误。

## 4. 错误模型 {#4-the-error-model}

当参数解析失败时，`App.try_run` 返回 `ParseError`。使用 `message()` 借用其摘要信息，使用 `diagnostics()` 借用有序的提示切片。每条提示都可通过 `to_text()` 渲染。错误类型通过 `exit_code()` 决定退出状态。例如，未知标志会映射到 `ExitCode.Usage`，其数值退出码为 2。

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

## 5. 分层模块 {#5-layered-modules}

当你只想按需导入所需组件时，框架将每个组件作为 `core.cli` 的子模块暴露出来：

| 模块 | 用途 |
|---|---|
| `core.cli.spec`         | `CommandSpec`、`ArgSpec`、`FlagSpec`、`ArgGroup`、`Arity` |
| `core.cli.types`        | `FromArg`、`ValueEnum`、`ArgKind` 协议 |
| `core.cli.error`        | `ParseError`、`ParseDiagnostic`、`ExitCode` |
| `core.cli.parser`       | 基于组合子的 argv 解析器（`Parser<A>`、`parse_argv`） |
| `core.cli.help`         | 自适应帮助渲染器（使用 `core.term.style`） |
| `core.cli.builder`      | 流式 `AppBuilder.new(…)` 调用链 |
| `core.cli.runtime`      | `App` 运行时 + `HandlerContext` 分发器 |
| `core.cli.derive`       | `@command` 派生元数据支持 |
| `core.cli.completion`   | Shell 补全脚本生成（bash、zsh、fish、powershell） |
| `core.cli.manpage`      | `man(1)` 格式渲染器 |
| `core.cli.config`       | XDG 风格配置文件解析 |
| `core.cli.frontmatter`  | 面向库级 CLI 的 `//! ---` TOML 子集元数据解析器 |
| `core.cli.permissions`  | 粗粒度 `Permission` / `PermissionPolicy` 命令权限检查 |
| `core.cli.repl`         | 交互式 REPL 宿主 |
| `core.cli.plugin`       | 显式 `PluginManifest` / `PluginRegistry` 模型 |
| `core.cli.json_schema`  | 任意 `CommandSpec` 的 JSON-schema 导出 |
| `core.cli.refinement`   | 精化类型（refinement-typed）参数校验器（`Int { self > 0 }` 等） |
| `core.cli.testing`      | 面向 `@test` 的解析、模糊测试与快照辅助工具 |

## 6. 退出码规范 {#6-exit-code-discipline}

Verum CLI 遵循 BSD `sysexits.h` 家族规范。`ExitCode` 携带规范成员表：

| 变体 | 退出码 | 适用场景 |
|---|---:|---|
| `Ok` | 0 | 成功 |
| `GenericError` | 1 | 通用错误 |
| `Usage` | 2 | 错误的 argv / 解析错误 |
| `DataErr` | 65 | 无效的输入数据 |
| `NoInput` | 66 | 输入文件不可读 |
| `NoUser` | 67 | 收件人未知 |
| `NoHost` | 68 | 主机未知 |
| `Unavailable` | 69 | 服务不可用 |
| `Software` | 70 | 内部软件错误 |
| `OsErr` | 71 | 操作系统级错误 |
| `CantCreate` | 73 | 无法创建输出 |
| `IoErr` | 74 | 通用 I/O 失败 |
| `TempFail` | 75 | 临时性失败（请重试） |
| `NoPerm` | 77 | 权限被拒绝 |
| `ConfigErr` | 78 | 配置错误 |
| `SigInt` | 130 | 被中断（Ctrl-C） |
| `SigTerm` | 143 | 被终止 |
| `Custom(Int)` | *n* | 上表未列出的任意退出码 |

`ExitCode` 仅支持单向转换：`code(&self) -> Int` 返回 POSIX 数值（`Ok` → 0、`Usage` → 2、`DataErr` → 65，……）。不存在 `from_raw`；若要以枚举未命名的数字退出，请直接调用 `env.exit(n)`。

## 7. 权限集成 {#7-permissions-integration}

`core.cli.permissions` 定义了粗粒度 `Permission` 能力（`FilesystemRead`、`FilesystemWrite`、`NetworkOutbound`、`NetworkInbound`、`ProcessSpawn`、`EnvRead`、`EnvWrite`、`RawSyscall(Text)`、`NoPerm`）、`PermissionPolicy` 容器（`unrestricted()`、`empty()`、`grant(...)`、`allows(...)`）以及 `check_command(&spec, &required, &policy)`：

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` 会在缺少所需权限时返回指明首个缺失权限的 `Result.Err(ParseError)`；将权限拒绝直接映射为进程退出码的应用应使用 `ExitCode.NoPerm`（`77`）。由 CLI 强制执行的 `--allow=<scope>[=<targets>]` 与 `--deny-all` 脚本沙箱权限，请参阅[脚本模式权限](../getting-started/script-mode.md)。

## 8. 测试 {#8-testing}

`core.cli.testing` 提供进程内 argv 解析、模糊测试与快照比对辅助函数（`try_parse`、`argv_of`、`fuzz_one`、`snapshot_help`、`snapshot_text`、`SimResult`）：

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

使用 `snapshot_help(&spec, &expected)` 或 `snapshot_text(&actual, &expected, &label)` 可将渲染生成的帮助文本、补全脚本或手册页与预期字符串进行比对。

## 9. 插件发现 {#9-plugin-discovery}

标准库为需要自行组装命令接口表面的应用提供了显式插件注册表。

`core.cli.plugin` 对插件进行建模，而非负责查找它们：`PluginManifest.new(name, version)`，以及一个用于 `install` 插件、查询 `count` 并将其 `attach_to` 到 `CommandSpec` 的 `PluginRegistry`。枚举 `PATH` 上实际存在的程序不属于它的职责——这里没有 `discover()`，注册表需由调用方自行填充。

## 10. 另请参阅 {#10-see-also}

- [脚本模式](../getting-started/script-mode.md) —— Verum 友好的 shebang 单文件模式，底层使用 `core.cli`。
- [`core.term`](./term.md) —— 终端样式库，`core.cli.help` 渲染的基础。
- [实战指南：构建 CLI 工具](../cookbook/cli-tool.md) —— 完整的实战示例。
