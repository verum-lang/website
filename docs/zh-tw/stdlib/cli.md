---
sidebar_position: 30
title: "core.cli — 宣告式 CLI 框架"
description: "以 Verum 的方式建構命令列工具：具型別引數協定（FromArg / ValueEnum）、流暢的 AppBuilder、組合子剖析器、結構化診斷訊息、對齊 sysexits 的結束代碼、Shell 自動補全、man 手冊頁、JSON Schema、組態解析、汙點追蹤、REPL 主機，以及 SAT／結構化文法驗證。"
status: partial
status_detail: "core-tests/cli 中各子模組測試套件（builder、completion、config、context、derive、error、frontmatter、help、json_schema、manpage、parser、permissions、plugin、prelude、refinement、repl、runtime、sat、smt_verify、spec、tainted、testing、types 與 verify——其中 runtime 亦一併驗證 core.cli.example）的直譯器一致性測試皆已通過。記錄型別的 @command 衍生會產生 __cli_spec_for_<TypeName>，而和型別子命令與 ConfigSource.FileSource 的磁碟載入仍尚未實作；原生 AOT 對等性另行追蹤。"
slug: "/zh-tw/docs/stdlib/cli"
locale: "zh-tw"
canonicalId: "stdlib/cli"
canonicalSha256: "3ff6c4f112a0e723"
---

# `core.cli` — 宣告式 CLI 框架 {#core-cli-declarative-cli-framework}

**層級：** Ring 5（`domain`） · **掛載：** `mount core.cli.*;` 或 `mount core.cli.prelude.*;`

`core.cli` 是 Verum 用於建構命令列介面的標準程式庫工具套件。它將 CLI 建模為具值型別（value-typed）的 `CommandSpec` 樹——包含位置引數、旗標、子命令、關聯群組、精化約束、環境變數後備與使用範例——並從這單一定義推導出剖析、自適應說明文字渲染、Shell 自動補全、`man(1)` 手冊頁、JSON Schema 匯出、REPL 分派與靜態文法驗證。

當你需要建構多旗標或子命令驅動的工具，並希望獲得具型別規格、自動產生的說明／補全／man 手冊頁與文法驗證時，請選用 `core.cli`。若為僅檢視位置引數 `args()` 或執行外部程序的輕量級單檔自動化指令碼，請優先選用 [`core.shell.script`](./shell.md#script)。

### 選擇 API 風格 {#choosing-an-api-style}

| 方式 | 模組／功能 | 最適合用於 |
|---|---|---|
| **流暢式 `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | 具備完整說明文字、自動補全、man 手冊頁與 JSON Schema 的正式環境多子命令 CLI |
| **記錄型別上的 `@command` 衍生** | `core.cli.derive`（`__cli_spec_for_<Type>`） | 直接從具型別旗標／引數記錄產生 `CommandSpec` |
| **組合子剖析器** | `core.cli.parser` | 自訂引數文法，或在不使用 `App` 分派的情況下內嵌旗標剖析 |
| **輕量級 Shell 指令碼** | [`core.shell.script`](./shell.md#script) | 讀取 `args()` 並呼叫外部工具的單檔 DevOps／自動化指令碼 |

## 快速開始 {#quick-start}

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

    // 選用：匯出機器可讀的規格 JSON 描述。
    let _schema = json_schema.render(&spec);

    let app = App.from_spec(spec).register("greet", greet_handler);
    app.run_or_exit();
}
```

## 模組配置 {#module-layout}

`mount core.cli.*;` 會重新匯出核心規格、協定、錯誤、剖析器、說明文字、建構器與執行階段符號（`CommandSpec`、`ArgSpec`、`FlagSpec`、`ArgGroup`、`GroupKind`、`Arity`、`CommandSettings`、`ColorChoice`、`ErrorFormat`、`TopicSeparator`、`InvocationStyle`、`InteractivePolicy`、`CompletionSource`、`Example`、`DeprecationNote`、`HandlerRef`、`RefinementHandle`、`FromArg`、`ValueEnum`、`ArgKind`、`ParseError`、`ParseErrorKind`、`ParseDiagnostic`、`ExitCode`、`ParseOutcome`、`parse_argv`、`render_help`、`HelpStyle`、`AppBuilder`、`ArgBuilder`、`FlagBuilder`、`App`、`HandlerContext`、`dispatch`）。

`mount core.cli.prelude.*;` 則將相同的日常子集（不含 `DeprecationNote`、`ParseOutcome` 與 `parse_argv`）提供為精選指令碼前導模組。

| 子模組 | 主要介面 |
| --- | --- |
| `core.cli.prelude` | 精選重新匯出規格、型別、錯誤、建構器、執行階段與說明文字 |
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
| `core.cli.manpage` | `Section`、`render`（groff/troff `man(1)`–`man(8)` 產生器） |
| `core.cli.json_schema` | `render`、`render_compact` |
| `core.cli.frontmatter` | `Frontmatter`、`FrontmatterError`、`parse`（`//! ---` 與 `// /// script` 中繼資料） |
| `core.cli.permissions` | `Permission`、`PermissionPolicy`、`check_command` |
| `core.cli.repl` | `ReplConfig`、`ReplState`、`LineAction`、`classify`、`tokenise`、`run` |
| `core.cli.plugin` | `PluginManifest`、`PluginRegistry`、`resolve_external` |
| `core.cli.refinement` | `TextPredicate`、`PredicateRegistry`、`validate_value`、`validate_int_range`、`validate_float_range`、`validate_text_length`、`validate_one_of` |
| `core.cli.verify` | `Severity`、`Finding`、`VerificationReport`、`verify` |
| `core.cli.sat` | `BoolFormula`、`EvalResult`、`SatResult`、建構子、`collect_vars`、`evaluate`、`solve`、`is_sat`、`is_unsat`、`find_model`、`is_valid`、`render_assignment` |
| `core.cli.smt_verify` | `Property`、`all_properties`、`verify_smt`、`verify_smt_all`、`verify_full` |
| `core.cli.derive` | `FieldKindHint`、`flag_from_meta`、`arg_from_meta`、`handler_ref` |
| `core.cli.example` | 可執行的 CLI 規格與分派範例 |
| `core.cli.testing` | `SimResult`、`try_parse`、`argv_of`、`snapshot_help`、`snapshot_text`、`ArgvFuzzCallback`、`fuzz_one` |

## 心智模型與進入點引數 {#mental-model-and-entry-point-arguments}

一個 CLI 程式是一棵由 `CommandSpec` 節點組成的樹。每個命令宣告了位置引數（`ArgSpec`）、具名選項（`FlagSpec`）、子命令（`CommandSpec`）、關聯旗標群組（`ArgGroup`）、使用範例（`Example`）、設定（`CommandSettings`）與處理常式參考（`HandlerRef`）。

### 在 `main` 中讀取引數 {#reading-arguments-in-main}

在直譯器與 macOS 原生執行檔中，`fn main()` 可以讀取 `core.base.env.args()`，其第一個元素（`args[0]`）為程式名稱。

在這兩個目標平台上，`fn main(args: List<Text>) -> Int` 會依序接收一個擁有權使用者引數清單，其中第一個使用者引數為 `args[0]`。未傳入任何引數時會產生空清單；空字串仍算作一個引數；回傳的 `Int` 會設定程序的結束代碼。

macOS 原生執行檔會在呼叫 `main(args)` 前拒絕無效的 UTF-8。Windows 原生建置則會拒絕 `fn main(args: List<Text>) -> Int` 簽章，因為啟動程式碼並未提供該清單——在 Windows 上請使用 `fn main()`。

## 規格模型（`core.cli.spec`） {#specification-model-core-cli-spec}

### 核心描述子與元數 {#core-descriptors-and-arity}

| 型別 | 建構子／變體 | 用途 |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`、`with_version`、`add_arg`、`add_flag`、`add_subcommand`、`add_group`、`add_example`、`find_subcommand`、`find_flag_long`、`find_flag_short`、`long_names`、`subcommand_names` | 具值型別的根命令或子命令描述子 |
| `ArgSpec` | `required(name, help)`、`optional(name, help)`、`variadic(name, help)` | 位置引數規格 |
| `FlagSpec` | `switch(long, help)`、`value(long, help)` + 修飾子 `.short(ch)`、`.persistent()`、`.counter()`、`.repeated()`、`.negatable()`、`.env(name)` | 具名 `--long` / `-s` 選項描述子 |
| `Arity` | `Exactly(Int)`、`AtMost(Int)`、`AtLeast(Int)`、`Range(Int, Int)`、`Unlimited`；輔助函式 `one()`、`optional()`、`is_switch()`、`lower_bound()`、`upper_bound()`、`is_required()` | 引數或旗標消耗的 argv 記號數量 |
| `ArgGroup` | `exclusive(name, members)`、`one_required(name, members)`、`with_help(help)` | 針對一組旗標長名稱的具名關聯約束 |
| `GroupKind` | `Exclusive`（至多一個）、`Required`（恰一個）、`RequiredAll`（全部必填）、`OptionalAll`（全有或全無） | 關聯約束語意 |
| `Example` | `Example.new(command, description)` | 於說明與 man 手冊頁中渲染的使用範例 |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | 命令的棄用中繼資料 |
| `HandlerRef` | `NoHandler`、`NamedHandler(Text)` | 由 `HandlerRegistry` 解析的符號式處理常式參考 |
| `RefinementHandle` | 攜帶人類可讀的述詞 `expression` 以及選用的 `lower` 與 `upper` 提示 | 將規格欄位連接至說明輸出與 `core.cli.refinement` |

### 設定與原則列舉 {#settings-and-policy-enums}

| 型別 | 變體／欄位 | 角色 |
| --- | --- | --- |
| `CommandSettings` | 私有／內部剖析器與說明文字旗標（`disable_help_flag`、`disable_version_flag`、`subcommand_required`、`allow_negative_numbers`、`color`、`error_format`、`topic_separator`、`invocation_style` 等；透過 `CommandSettings.default()` 建構） | 個別命令的剖析器與說明文字行為（`Default` 提供標準設定；`spec.vr` 的記錄與列舉型別衍生 `Clone`） |
| `ColorChoice` | `AutoColor`、`AlwaysColor`、`NeverColor` | ANSI 樣式原則 |
| `ErrorFormat` | `HumanError`、`JsonError`、`RawError` | 診斷輸出格式 |
| `TopicSeparator` | `SpaceSep`、`ColonSep`、`SlashSep` | 子命令分隔符號樣式 |
| `InvocationStyle` | `GitStyle`、`DockerStyle`、`OclifStyle`、`KubectlStyle` | 頂層命令樹慣例 |
| `InteractivePolicy` | `Never`、`OnTty`（預設）、`Always` | 當必填欄位缺席時的互動式後備原則 |
| `CompletionSource` | `NoCompletion`（預設）、`Static(List<Text>)`、`FilePath`、`DirectoryPath`、`Hostname`、`ProcessName`、`EnumValues(List<Text>)`、`Dynamic(Text)` | 供 Shell 自動補全產生器使用的值建議來源 |

## 建構器 API（`core.cli.builder`）與執行階段（`core.cli.runtime`） {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`、`ArgBuilder` 與 `FlagBuilder` 以流暢介面建構 `CommandSpec`、`ArgSpec` 與 `FlagSpec` 值。`AppBuilder.new(name, about)` 一併接收命令名稱與單行描述；`FlagBuilder.switch` 與 `FlagBuilder.value` 在建構時決定開關或攜帶數值的元數。

| 建構器 | 可鏈式呼叫的方法 | 終結函式 |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`、`version`、`long_about`、`author`、`alias`、`arg`、`flag`、`subcommand`、`group`、`example`、`hidden`、`after_help`、`settings`、`require_subcommand`、`handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`、`optional`、`variadic`、`arity`、`placeholder`、`long_help`、`default`、`env`、`config`、`refinement`、`completion`、`interactive`、`hidden`、`kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`、`value(long, help)`、`short`、`arity`、`placeholder`、`long_help`、`default`、`env`、`config`、`refinement`、`completion`、`interactive`、`persistent`、`repeated`、`counter`、`negatable`、`requires`、`conflicts_with`、`hidden`、`kind` | `.build() -> FlagSpec` |

### 透過 `App` 與 `HandlerContext` 進行分派 {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` 將一個 `CommandSpec` 包裝為具備空的 `HandlerRegistry` 與預設 `HelpStyle` 的應用程式：

- `.register(name: Text, h: CliHandler) -> App` 將一個 `CliHandler`（`fn(&HandlerContext) -> ExitCode`）繫結至 `HandlerRef.NamedHandler(name)`。
- `.with_help_style(style: HelpStyle) -> App` 覆寫說明文字渲染（`HelpStyle.default()`、`HelpStyle.plain()`、`HelpStyle.resolve_color(&choice, stdout_is_tty)`）。
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` 剖析 `argv`（其中 `argv[0]` 為執行檔名稱），短路處理 `--help`/`-h` 與 `--version`/`-V`，沿著匹配命令路徑對未提供的旗標套用 `env_fallback` 值，執行驗證，並在不結束程序的情況下分派至匹配的處理常式。
- `.run_or_exit() -> !` 讀取 `core.base.env.args()`，執行 `try_run`，將錯誤渲染至 stderr，並呼叫 `core.base.env.exit(...)`。
- `dispatch(spec, handler) -> !` 是適用於根規格繫結了 `HandlerRef.NamedHandler("root")` 之單一命令指令碼的頂層便利輔助函式。

在處理常式內部，`HandlerContext` 提供以下方法：

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | 借用已擷取的旗標記錄（`CapturedFlag` 公開 `values(&self) -> &List<Text>` 與 `occurrences(&self) -> Int`；`CapturedArg` 公開 `values(&self) -> &List<Text>`） |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | 當 `occurrences > 0` 時為 `true` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | 取得 `long` 的第一個已擷取值 |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | 取得位置引數 `name` 的第一個已擷取值 |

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

// 測試模式：剖析人工建構的 argv 而不結束程序。
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// 針對規格匯出 JSON Schema（`render` 或 `render_compact`）。
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` 會建構一個具備必填元數（`Arity.Exact(1)`）的旗標。當攜帶數值的旗標可於 `argv` 中省略時（包含 `ArgGroup.exclusive(...)` 群組中的選用成員），請呼叫 `.arity(Arity.optional())`。

## 宣告式 API — `@command` 衍生巨集 {#declarative-api-command-derive}

:::caution{title="宣告式屬性降階狀態"}
`@command` 已串接至編譯器的 `DeriveCommand` 遍歷通道以支援**記錄型別（record types）**，會產生 `__cli_spec_for_<TypeName>() -> CommandSpec` 工廠函式。和型別（sum-type）子命令列舉與直接作為 `fn main` 參數的自訂 `Args` 記錄目前尚未串接；若需完整的子命令樹與自訂分派，請使用 `AppBuilder` 建構規格並註冊接收 `&HandlerContext` 的處理常式。
:::

`core.cli.derive` 定義了對應 `core/cli/derive_example.vr` 所示屬性語法的降階輔助函式（`FieldKindHint`、`flag_from_meta`、`arg_from_meta`、`handler_ref`）：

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

## 剖析規則與組合子（`core.cli.parser`） {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` 會消耗 `argv[0]` 作為執行檔名稱，並剖析 GNU-getopt 風格的選項：

- 長選項：`--flag value`、`--flag=value`（僅第一個 `=` 分隔名稱與值，因此 `--mode=λ=x` 會產生 `λ=x`，而 `--mode=` 會產生 `""`），以及針對標記為 `.negatable()` 旗標的 `--no-flag`。
- 短選項：`-f value`、`-fvalue`（緊附值），以及綁定開關 `-abc`（每個的元數皆為 `Exactly(0)`）。
- 內建短路旗標：`--help` / `-h`（除非設定 `disable_help_flag`）與 `--version` / `-V`（除非設定 `disable_version_flag`）。
- 哨兵記號：`--` 結束選項剖析（後續記號會擷取於 `ParseOutcome` 中，可透過 `trailing(&self) -> &List<Text>` 讀取，同時還提供 `command_path(&self) -> &List<Text>`、`help_requested(&self) -> Bool` 與 `version_requested(&self) -> Bool`），獨立的 `-` 視為位置引數，且當啟用 `allow_negative_numbers` 時，`-1` 會視為位置引數。

### 組合子介面 {#combinator-surface}

`Parser<A>` 操作從索引 `at`（對於 `main(args)` 為 `0`，若需跳過來自 `env.args()` 的 `argv[0]` 則為 `1`）開始的借用切片 `tokens: &[Text]`：

| `ParseStep<A>` 變體 | 意義 |
| --- | --- |
| `Matched { value, next }` | 成功；從索引 `next` 繼續剖析（可能等於 `tokens.len()`） |
| `Mismatch(error)` | 在 `at` 處拒絕輸入；其他組合子仍可嘗試 `at` |
| `Failed(error)` | 已承諾的剖析錯誤（例如匹配長旗標卻缺少其值，或索引越界） |

內建組合子包括：`arg(ArgSpec) -> ArgParser`、`flag(FlagSpec) -> FlagParser`、`optional<A, P>(inner: P) -> OptionalParser<A, P>` 與 `many<A, P>(inner: P) -> ManyParser<A, P>`。`many` 的每次疊代必須推進 `next > cursor`；零進度的匹配會回傳 `ParseStep.Failed`。`ParserTransformer`（`ParserTransformer.new(name)`）定義了轉換器描述子的形狀。

## 具型別引數協定（`core.cli.types`） {#typed-argument-protocols-core-cli-types}

| 協定／型別 | 合約 |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` 與預設的 `fn arg_kind() -> ArgKind`。內建實作涵蓋：`Text`、`Int`、`Float`、`Bool`（`true`/`1`/`yes`/`y`/`on`、`false`/`0`/`no`/`n`/`off`）、`Char`、`Maybe<T: FromArg>`、`List<Byte>`。 |
| `ValueEnum` | 固定字串字母表：`variants() -> List<Text>`、`from_variant(s: &Text) -> Result<Self, ParseError>`、`to_variant(&self) -> Text`。 |
| `ArgKind` | 佔位符與補全提示列舉（`Generic`、`TextKind`、`IntKind`、`FloatKind`、`BoolKind`、`PathKind`、`DirectoryKind`、`FileKind`、`HostnameKind`、`UrlKind`、`EmailKind`、`PortKind`、`DurationKind`、`DateTimeKind`、`EnumKind(List<Text>)`），具備 `placeholder(&self) -> Text` 與 `tag(&self) -> Text`。 |

## 錯誤模型與結束代碼（`core.cli.error`） {#error-model-and-exit-codes-core-cli-error}

`ParseError`（實作 `Display` 與 `Debug`）攜帶 `ParseErrorKind`、選用的 `field` 與 `value`、透過 `message(&self) -> &Text` 取得的人類可讀摘要、透過 `diagnostics(&self) -> &[ParseDiagnostic]` 取得的有序提示（`DidYouMean`、`ExpectedOneOf`、`ValidRange`、`SeeHelp`、`Note`，皆實作 `to_text()`），以及 `exit_code(&self) -> ExitCode`。未知旗標與未知子命令會自動附加 Levenshtein「您是否想輸入」提示。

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

### `ExitCode`（對齊 `sysexits.h`） {#exitcode-sysexits-h-alignment}

`ExitCode`（實作 `Display` 與 `Debug`）透過 `ExitCode.code(&self) -> Int` 將每個變體對應至其 POSIX 結束狀態碼。便利輔助函式 `ExitCode.ok()`、`ExitCode.usage()` 與 `ExitCode.fail()` 亦可分別建構 `Ok`、`Usage` 與 `GenericError`；任意狀態碼請使用 `ExitCode.Custom(n)` 或 `core.base.env.exit(n)`。

| 變體 | 代碼 | 意義 |
| --- | ---: | --- |
| `Ok` | 0 | 成功 |
| `GenericError` | 1 | 一般錯誤 |
| `Usage` | 2 | argv 錯誤或剖析錯誤 |
| `DataErr` | 65 | 無效的輸入資料或精化驗證失敗 |
| `NoInput` | 66 | 無法讀取輸入檔案 |
| `NoUser` | 67 | 未知收件人／使用者 |
| `NoHost` | 68 | 未知主機 |
| `Unavailable` | 69 | 服務無法使用 |
| `Software` | 70 | 內部軟體錯誤 |
| `OsErr` | 71 | 作業系統層級錯誤 |
| `CantCreate` | 73 | 無法建立輸出 |
| `IoErr` | 74 | 一般 I/O 失敗 |
| `TempFail` | 75 | 暫時性失敗（可重試） |
| `NoPerm` | 77 | 權限不足 |
| `ConfigErr` | 78 | 組態錯誤 |
| `SigInt` | 130 | 已中斷（`Ctrl-C`） |
| `SigTerm` | 143 | 已終止 |
| `Custom(Int)` | *n* | 自訂結束代碼 |

`ParseErrorKind` 提供 13 個變體（`UnknownFlag`、`UnknownSubcommand`、`MissingRequired`、`MissingValue`、`InvalidValue`、`DuplicateFlag`、`TooFewValues`、`TooManyValues`、`RefinementFailed`、`MutexConflict`、`RequiresMissing`、`NotATty`、`InternalError`），並提供 `to_exit(&self) -> ExitCode` 與 `tag(&self) -> Text`。

## 上下文、持續性旗標與生命週期勾點（`core.cli.context`） {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| 型別 | API | 用途 |
| --- | --- | --- |
| `CliContext` | `new(app_name)`、`with_version(v)`、`with_tty(stdout, stderr, stdin)`、`with_color(color)` | 應用程式層級的 TTY、色彩與識別中繼資料 |
| `GlobalFlags` | `empty()`、`from_outcome(cmd, path, outcome)`、`switch_set(&long)`、`value(&long)` | 沿著活躍命令路徑擷取之所有 `persistent` 旗標的實體化快照 |
| `HookOutcome` | `HookContinue`、`HookSkip`、`HookAbort(Int)` | 生命週期勾點控制決策（`HookAbort` 攜帶結束代碼） |
| `Hook` | `fn(&CliContext) -> HookOutcome` | 勾點函式型別 |
| `LifecycleHooks` | `new()`、`add_before_args_parse`、`add_before_run`、`add_after_run`、`add_on_error`、`run_chain(&hooks, &ctx)` | 有序的生命週期勾點鏈（遇到第一個非 `HookContinue` 結果即停止） |

## 汙點追蹤輸入（`core.cli.tainted`） {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` 使用 `origin: Text` 來源標籤包裝不可信的 CLI 輸入（`Tainted.new(inner, origin)`、`origin(&self) -> &Text`、`into_unchecked(self) -> T`）。由於 `Tainted<Text>` 並未實作 `core.shell.escape.ShellEscape`，在經過清理前直接將其傳入 `sh#"..."` 會產生型別錯誤：

| `Tainted<Text>` 上的方法 | 回傳型別 | 行為 |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | 僅接受 `[A-Za-z0-9._/:=-]` 中的位元組（無 Shell 中介字元或空白）；否則回傳標明 `origin` 的 `Result.Err` |
| `quote_shell(self)` | `Text` | 以 POSIX 單引號包裹字串，並將內嵌的 `'` 跳脫為 `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | 僅接受 `[A-Za-z0-9._/-]` 中的位元組；遇到其他字元則回傳 `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## 組態解析（`core.cli.config`） {#configuration-resolution-core-cli-config}

`core.cli.config` 跨有序優先權層解析旗標值，並追蹤每個鍵的來源：

| 型別 | API／變體 | 用途 |
| --- | --- | --- |
| `ConfigSource` | `CliSource`、`EnvSource(prefix: Text)`、`FileSource(FilePathOrPath)`、`DefaultSource` | 解析層（`EnvSource` 使用 `FlagSpec.env_fallback` 或推導 `<prefix><UPPER_LONG>`） |
| `FilePathOrPath` | `FileText(Text)`、`FileLazy(fn() -> Maybe<Text>)` | 靜態或延遲計算的組態檔路徑 |
| `SourceTag` | `FromCli`、`FromEnv(Text)`、`FromFile(Text)`、`FromDefault`；`to_text(&self)` | 已解析值的來源標籤 |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | 與勝出國來源配對的值 |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`、`get_text(&key) -> Maybe<Text>`、`debug_render(&self) -> Text` | 以 `config_path`（或旗標長名稱）為鍵的已解析查詢表 |
| `ConfigResolver` | `new()`、`add_source(src)`、`default_chain()`、`resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | 沿著 `outcome.command_path` 依優先順序走訪各來源 |

:::note{title="FileSource 狀態"}
`ConfigResolver` 鏈中接受 `ConfigSource.FileSource`，但目前不會讀取磁碟檔案而直接回傳 `Maybe.None`。`CliSource`、`EnvSource` 與 `DefaultSource` 則會解析實際值。
:::

## 自動補全、man 手冊頁與 JSON Schema {#completions-man-pages-and-json-schema}

### Shell 自動補全（`core.cli.completion`） {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` 為六種目標 Shell 輸出自動補全指令碼：`Shell.Bash`、`Shell.Zsh`、`Shell.Fish`、`Shell.PowerShell`、`Shell.Nushell` 與 `Shell.Elvish`（皆支援 `shell.name() -> Text`）。

### Man 手冊頁（`core.cli.manpage`） {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` 輸出包含 `NAME`、`SYNOPSIS`、`DESCRIPTION`、`OPTIONS`、`COMMANDS`、`EXAMPLES`、`ENVIRONMENT`、`EXIT STATUS` 與 `AUTHOR` 章節的 groff/troff 文件。`Section` 涵蓋 `UserCommands`（1）、`SystemCalls`（2）、`LibraryCalls`（3）、`SpecialFiles`（4）、`FileFormats`（5）、`Games`（6）、`Misc`（7）與 `SystemAdmin`（8），並提供 `section.number() -> Int`。

### JSON Schema（`core.cli.json_schema`） {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` 產生美化排版的 JSON，包含 `name`、`about`、`version`、`author`、`long_about`、`aliases`、`args`、`flags`（含元數、種類、persistent/counter/repeated/negatable 旗標、精化約束與環境變數後備）、`groups`、`subcommands` 與 `hidden`。`render_compact(&spec) -> Text` 則輸出單行摘要物件。

## 行內指令碼前置中繼資料（`core.cli.frontmatter`） {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` 在選用的 `#!` shebang 之後擷取中繼資料區塊，支援 `//! ---` ... `//! ---` 區塊與 `// /// script` ... `// ///` 區塊。

| 型別 | 欄位／變體 | 備註 |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`、`version: Maybe<Text>`、`description: Maybe<Text>`、`requires_verum: Maybe<Text>`（`requires-verum` 或 `verum`）、`requires_cogs: List<Text>`（`requires-cogs` 或 `dependencies`）、`extras: Map<Text, Text>`；建構子 `Frontmatter.empty()` | 扁平鍵值與字串陣列子集（非通用 TOML 剖析器） |
| `FrontmatterError` | `NoFrontmatter`、`MissingClosing`、`InvalidLine(Int, Text)`、`DuplicateKey(Text)`；方法 `to_text(&self) -> Text` | 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`；於缺少標記、格式錯誤的行或重複鍵時回傳 |

## 互動式 REPL 主機（`core.cli.repl`） {#interactive-repl-host-core-cli-repl}

`core.cli.repl` 可將任何 `App` 轉換為重複使用該應用程式之 `CommandSpec` 與處理常式登錄表的行模式互動式 Shell：

| 項目 | 簽章／變體 | 用途 |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`、`with_prompt(p: Text)`、`with_history(Bool)`、`with_history_max(Int)`、`with_verbose_errors(Bool)`，加上存取函式 `prompt()`、`enable_history()`、`history_max()`、`verbose_errors()` | 工作階段組態（預設：提示字元 `"<app_name>> "`、啟用歷史記錄且上限為 `1000`、`verbose_errors = false`） |
| `ReplState` | `new(cfg: ReplConfig)`、`push_history(&mut self, line: Text)`、`history(&self) -> &List<Text>` | 工作階段內的歷史記錄緩衝區 |
| `LineAction` | `Quit`、`Skip`、`ShowHelp`、`ShowHistory`、`Forward(List<Text>)` | 原始輸入行的分類 |
| `classify` | `fn(line: &Text) -> LineAction` | 辨識 `:exit`/`:quit`/`:q`、`:help`/`?`、`:history`/`:h`，或轉送已分詞的 argv |
| `tokenise` | `fn(line: &Text) -> List<Text>` | 依空白分割記號，同時保留 `"..."` 雙引號區間 |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | 讀取 stdin 行、透過 `app.try_run` 分派，並傳回最後一個處理常式的 `ExitCode` |

## 精化驗證（`core.cli.refinement`） {#refinement-validation-core-cli-refinement}

`core.cli.refinement` 將 `RefinementHandle` 中繼資料與執行階段驗證器（`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`）配對：

| 項目 | 簽章 | 行為 |
| --- | --- | --- |
| `PredicateRegistry` | `new()`、`register(name: Text, p: TextPredicate) -> PredicateRegistry`、`lookup(&self, name: &Text) -> Maybe<TextPredicate>` | 將欄位／旗標名稱映射至執行階段述詞函式 |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | 當存在精化約束時查詢 `field_name`，並將失敗映射為 `ParseError.refinement_failed`（若未註冊述詞則直接放行） |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | 檢查整數剖析與閉區間 `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | 檢查浮點數剖析與閉區間 `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | 檢查 `v.len()` 是否位於 `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | 檢查是否確切屬於 `values` 成員 |

## 靜態文法驗證（`verify`、`sat`、`smt_verify`） {#static-grammar-verification-verify-sat-smtverify}

`core.cli` 提供了兩層互補的命令樹驗證機制，底層由獨立的命題式 DPLL SAT 求解器支援。所有檢查皆回傳 `VerificationReport`，其 `is_clean(&self) -> Bool` 會回報是否記錄了任何 `Severity.Error` 發現，且 `to_text(&self) -> Text` 會渲染諸如 `error [tool > stage]: group 'one' references unknown flag '--missing'` 的路徑。

### 結構驗證（`core.cli.verify`） {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` 依宣告順序走訪根命令與所有子命令，檢查項目包含：

- 單一命令內沒有重複的長旗標名稱。
- 單一命令內沒有重複的短旗標字母。
- 每個 `ArgGroup` 成員皆指涉一個已存在的長旗標。
- 沒有必填旗標直接與另一個必填旗標發生 `conflicts_with` 衝突。

型別：`Severity`（`Error`、`Warning`、`Info`）、`Finding`（存取函式 `severity(&self) -> &Severity`、`where_(&self) -> &Text`、`message(&self) -> &Text`）、`VerificationReport`（`empty()`、`findings(&self) -> &List<Finding>`、`is_clean()`、`to_text()`）。

### 命題式 SAT 求解器（`core.cli.sat`） {#propositional-sat-solver-core-cli-sat}

`BoolFormula` 擁有其運算元（`True`、`False`、`Var(Text)`、`Not(Heap<BoolFormula>)`、`And(List<BoolFormula>)`、`Or(List<BoolFormula>)`、`Iff { left, right }`）。求值器借用 `&BoolFormula`，因此可重複查詢同一棵公式樹。在部分指派（partial assignment）下，每當決定結果所需的運算元尚未指派時，`evaluate(&formula, &assignment) -> EvalResult` 會回傳 `EvalResult.Unknown`。

| 群組 | 函式 |
| --- | --- |
| 建構子 | `lit_true()`、`lit_false()`、`var(name)`、`not_(f)`、`and_(fs)`、`or_(fs)`、`imply_(a, b)`、`iff(a, b)` |
| 基數輔助函式 | `at_most_one(&vars)`、`at_least_one(&vars)`、`exactly_one(&vars)` |
| 求解與檢視 | `collect_vars(&f)`、`evaluate(&f, &assignment) -> EvalResult`、`solve(&f) -> SatResult`、`is_sat(&f)`、`is_unsat(&f)`、`find_model(&f) -> Maybe<Map<Text, Bool>>`、`is_valid(&f)`、`render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### 約束一致性（`core.cli.smt_verify`） {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` 將必填旗標、`ArgGroup` 約束、`requires` 蘊涵與 `conflicts_with` 互斥編碼為命題公式，並跨命令樹檢查選定的 `Property` 變體：

| 項目 | 意義 |
| --- | --- |
| `Property.CoherentGrammar` | 至少存在一個合法的呼叫滿足所有旗標與群組約束 |
| `Property.MutexCoverage` | 每個 `GroupKind.Exclusive` 群組皆禁止同時啟用其任意一對成員 |
| `Property.RequiredReachable` | 每個必填旗標在至少一個合法呼叫中皆可為 true |
| `Property.RequiredNoConflict` | 沒有遞移的 `requires` / `conflicts_with` 鏈使必填旗標同時無法滿足 |
| `all_properties()` | 回傳包含全部四項性質的 `List<Property>` |
| `verify_smt(&cmd, &properties)` | 跨命令樹執行指定的 SAT 檢查 |
| `verify_smt_all(&cmd)` | 執行全部四項性質檢查 |
| `verify_full(&cmd, &properties)` | 組合結構化 `verify(&cmd)` 與接續的 `verify_smt(&cmd, &properties)` |

在 macOS 上，深度巢狀驗證用戶端的原生執行可能會在回傳報告前終止；驗證大型巢狀樹時，請在直譯器上執行驗證套件。

## 權限整合（`core.cli.permissions`） {#permissions-integration-core-cli-permissions}

`core.cli.permissions` 定義了粗粒度的 `Permission` 能力（`NoPerm`、`FilesystemRead`、`FilesystemWrite`、`NetworkOutbound`、`NetworkInbound`、`ProcessSpawn`、`EnvRead`、`EnvWrite`、`RawSyscall(Text)`，皆具備 `.name() -> Text`）、`PermissionPolicy` 容器（`unrestricted()`、`empty()`、`grant(p)`、`allows(&p)`），以及 `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`：

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` 會回傳指明第一個缺少權限的 `Result.Err(ParseError)`；直接將拒絕結果對應至程序結束代碼的應用程式會使用 `ExitCode.NoPerm`（`77`）。關於 CLI 強制執行的 `--allow=<scope>[=<targets>]` 與 `--deny-all` 指令碼沙箱機制，請參閱[指令碼模式權限](../getting-started/script-mode.md)。

## 外掛登錄表與外部子命令（`core.cli.plugin`） {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` 提供了兩種明確的機制：

- **程序內外掛清單：** `PluginManifest.new(name, version)` 持有外掛中繼資料與貢獻的 `CommandSpec` 子命令；`PluginRegistry.new()`、`.install(manifest)`、`.count()` 與 `.attach_to(&mut root_spec)` 會將這些子命令合併至根規格中。系統並無自動的 cog 或檔案系統 `discover()`。
- **外部子命令路徑查詢：** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` 會分割 `$PATH`（Unix 以 `:` 分隔，Windows 以 `;` 分隔）並格式化為 `<dir>/<app_name>-<subcmd>`。目前它會直接回傳從 `$PATH` 建構出的第一個非空候選路徑，而不會在磁碟上檢查檔案是否存在或具備執行權限——呼叫端在生成程序前應先透過 `core.io.fs` 驗證回傳的路徑。

## 測試輔助函式（`core.cli.testing`） {#testing-helpers-core-cli-testing}

`core.cli.testing` 提供程序內 argv 剖析、模糊測試與快照比對功能（`try_parse`、`argv_of`、`fuzz_one`、`snapshot_help`、`snapshot_text`、`SimResult`、`ArgvFuzzCallback`）：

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

使用 `snapshot_help(&spec, &expected)` 或 `snapshot_text(&actual, &expected, &label)` 可將渲染出的說明文字、補全指令碼或 man 手冊頁輸出與預期字串進行差異比對。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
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

## 延伸閱讀 {#see-also}

- [指令碼模式](../getting-started/script-mode.md) —— 具備前置中繼資料權限、對 shebang 友善的單檔指令碼。
- [`core.shell`](./shell.md) —— 具型別 Shell 指令碼、命令管線與 `core.shell.script` 輔助函式。
- [`core.term`](./term.md) —— 終端機樣式設定，為 `core.cli.help` 自適應輸出的基礎。
- [實戰手冊：建構 CLI 工具](../cookbook/cli-tool.md) —— 端對端完整實作範例。
