---
sidebar_position: 30
title: "core.cli — 宣告式 CLI 框架"
description: "以 Verum 的方式建構命令列工具：具型別引數協定（FromArg / ValueEnum）、流暢的 AppBuilder.new 建構器、基於組合子的剖析器、您是否想輸入（did-you-mean）診斷訊息、對齊 sysexits 的結束代碼，以及宣告式 @command 語法。"
status: regression-only
slug: "/zh-tw/docs/stdlib/cli"
locale: "zh-tw"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — 宣告式 CLI 框架 {#core-cli-declarative-cli-framework}

`core.cli` 是 Verum 用於建構命令列工具的一等工具套件。它將 CLI 視為具型別的介面——每個旗標、引數與子命令都是一份宣告式規格，由執行階段解析為已剖析的值並附上結構化診斷訊息——並將 Rust 風格那種臨時性的 `args.next()` 剖析留在它原本所屬的編譯器測試角落。

> **一行進入點。** `mount core.cli.*;` 即可匯入指令碼所需的一切：型別、建構器、執行階段、錯誤模型、說明渲染器。無須第二個 cog，也無須繁瑣的程序巨集體操。

## 1. 心智模型 {#1-the-mental-model}

一個 CLI 程式是一棵命令樹。每個命令都攜帶：

- **旗標（Flags）** — 長旗標（`--verbose`）與／或短旗標（`-v`）選項，可選擇性地接收值（`--output FILE`）。
- **位置引數（Positional arguments）** — 必填或選填，並可帶有選用的**元數（arity）**（單一、重複、所有剩餘引數）。
- **子命令（Subcommands）** — 剖析器會遞迴進入的子命令。
- **處理常式（Handler）** — 一個接收已剖析引數記錄與上下文、並傳回 `ExitCode` 的 Verum 函式。

其餘一切（說明文字、自動補全、man 手冊頁、JSON-schema 描述、試運行模式）皆由執行階段根據此規格推導產生。

### 在 `main` 中讀取引數 {#read-arguments-in-main}

在直譯器與原生 macOS 執行檔中，`fn main()` 可以讀取 `core.base.env.args()`。其第一個元素為程式名稱。

在這兩者上，`fn main(args: List<Text>) -> Int` 會依序接收一個擁有所有權的使用者引數清單。第一個使用者引數為 `args[0]`。未傳入任何引數時會得到空清單。空字串仍計為一個引數。傳回的整數會設定結束代碼。

原生 macOS 執行檔會在呼叫此進入點之前拒絕無效的 UTF-8。原生 Windows 建置會拒絕此簽章，因為啟動程式碼無法提供引數清單；在該目標平台上請使用 `fn main()`。

### 驗證命令樹 {#verify-a-command-tree}

`core.cli.verify.verify(&command)` 會依宣告順序檢查根命令與每個子命令。`VerificationReport.is_clean()` 會回報是否發現錯誤。`to_text()` 會包含完整的命令路徑，例如 `error [tool > stage]: group 'one' references unknown flag '--missing'`。

`core.cli.smt_verify.verify_smt(&command, &properties)` 會走訪同一棵樹。`Property.RequiredReachable` 會檢查每個必填旗標是否都能參與某個合法的呼叫。

重複長旗標的診斷訊息會包含命令路徑與重複的旗標名稱。在 macOS 上，巢狀驗證用戶端的原生執行可能會在傳回報告前提前停止。

### 查詢布林約束 {#query-a-boolean-constraint}

`BoolFormula` 擁有其運算元。使用 `iff` 表示等價，使用 `imply_` 表示蘊涵。評估器會借用公式，因此你可以針對同一棵樹提出多個問題。在部分指派（partial assignment）下，當等價關係的任一側仍未確定時，`evaluate` 會傳回 `EvalResult.Unknown`。

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` 會在存在滿足指派時傳回該指派。`is_valid(&formula)` 會搜尋反例，並在每個指派都滿足約束時傳回 true。

## 2. 宣告式 API — `@command` 衍生巨集 {#2-declarative-api-command-derive-phase-1}

:::caution{title="宣告式語法"}
編譯器不會從 `@command` 自動產生命令剖析器。下方範例僅展示語法形式。接收自訂 `Args` 記錄的處理常式無法作為程式進入點。

`core/cli/derive_example.vr` 中的宣告使用 `=` 來指定屬性引數，並使用一個接收 `&HandlerContext` 的具名處理常式。
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// 要問候的對象。
    @arg(positional, required) name: Text,

    /// 重複問候 N 次。
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// 隱藏結尾換行符號。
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

`@command` 屬性展示的是宣告式介面設計，它對應到為 `core.cli.runtime` 產生 `CommandSpec` 與 `App` 的 `AppBuilder` 鏈式呼叫。

## 3. 建構器 API — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

當你需要完整控制時——例如以程式動態產生規格、動態註冊子命令、自訂補全邏輯——請直接使用 `AppBuilder` 建構命令樹：

此建構器為 `AppBuilder`，它同時接收名稱與單行說明描述——不存在 `.about(…)` 步驟。旗標究竟是取值型還是開關型，是由其「建構子」（`FlagSpec.value` 與 `FlagSpec.switch`）決定，而非透過 `.takes_value()` 建構器，且每個規格建構子都將說明文字作為第二個引數。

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

`AppBuilder.build()` 會傳回 **`CommandSpec`**——命令的描述規格——而 `App.from_spec` 會將其轉換為可執行的 `App`。`App` 不是泛型型別：它是 `{ spec, registry, style }`，且處理常式透過 `.register(name, handler)` 附加。

個別引數的建構器分別為 `ArgBuilder` 與 `FlagBuilder`；每個建構器皆以 `.build()` 結尾並產生對應的規格。當無須額外步驟時，可直接使用 `ArgSpec` / `FlagSpec` 建構子：

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

`App` 可以透過數種方式呼叫：

```verum
// 標準方式：從 `env` 剖析 argv、分派並結束處理程序。
// `run_or_exit` 傳回 `!` —— 它不會返回。其內部會讀取 `env.args()`、
// 呼叫 `try_run`，並將 `code.code()` 傳遞給 `env.exit`。
app.run_or_exit();

// 測試模式：剖析人工建構的 argv 向量並取得結束代碼，而非直接結束處理程序。
// 用於 `@test` 與黃金測試（golden-test）測試框架。
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-schema 匯出：規格可序列化為穩定的 schema，供編輯器／Shell／
// 補全引擎使用。它是作用於 SPEC 上的自由函式，而非 App 上的方法 ——
// `core.cli.json_schema.{render, render_compact}`。
let schema = json_schema.render(&spec);
```

接收值的長旗標同時支援 `--mode value` 與 `--mode=value` 兩種格式。只有第一個等號會分隔名稱與值。例如，`--mode=λ=x` 會提供 `λ=x`，而 `--mode=` 會提供空值。命令剖析器與旗標組合子採用相同的規則。

剖析器組合子會讀取 argv 語彙單元（token）的共享切片。若要處理傳遞給 `main(args: List<Text>)` 的清單，請以位置 0 呼叫 `parser.parse(tokens, at)`；若要跳過 `env.args()` 中的程式名稱，請以位置 1 呼叫。結果為具有三個變體的 `core.cli.parser.ParseStep<A>`。

| 結果 | 意義 |
| --- | --- |
| `Matched { value, next }` | 剖析器產生了一個值。從 `next` 繼續，該位置可能等於切片長度。值可以借用自輸入。 |
| `Mismatch(error)` | 剖析器在起始位置拒絕了該輸入。另一個剖析器可以嘗試該位置。 |
| `Failed(error)` | 剖析器回報一個已提交的錯誤（committed error），例如匹配的長旗標缺少其值。 |

例如，`many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))` 會收集連續的 `--mode` 值，並在遇到第一個不同的語彙單元時停止。每次成功的重複都必須在切片內向前推進。無效的位置或未向前推進的匹配會產生 `Failed`。

使用 `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))` 可讀取最多一次出現。當旗標缺席時，結果包含 `Maybe.None` 與原始位置。若旗標存在但缺少值，兩個組合子皆會回報其錯誤。

## 4. 錯誤模型 {#4-the-error-model}

當引數剖析失敗時，`App.try_run` 會傳回 `ParseError`。使用 `message()` 借用其摘要，並使用 `diagnostics()` 借用有序的提示切片。每個提示都可使用 `to_text()` 自我渲染。錯誤種類會透過 `exit_code()` 決定結束狀態碼。例如，未知旗標會映射至 `ExitCode.Usage`，其數值代碼為 2。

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

## 5. 分層模組 {#5-layered-modules}

當你只想匯入所需功能時，框架會將每個元件公開為 `core.cli` 的子模組：

| 模組 | 用途 |
|---|---|
| `core.cli.spec`         | `CommandSpec`、`ArgSpec`、`FlagSpec`、`ArgGroup`、`Arity` |
| `core.cli.types`        | `FromArg`、`ValueEnum`、`ArgKind` 協定 |
| `core.cli.error`        | `ParseError`、`ParseDiagnostic`、`ExitCode` |
| `core.cli.parser`       | 基於組合子的 argv 剖析器（`Parser<A>`、`parse_argv`） |
| `core.cli.help`         | 自適應說明渲染器（使用 `core.term.style`） |
| `core.cli.builder`      | 流暢的 `AppBuilder.new(…)` 鏈式呼叫 |
| `core.cli.runtime`      | `App` 執行階段與 `HandlerContext` 分派器 |
| `core.cli.derive`       | `@command` 衍生中繼資料支援 |
| `core.cli.completion`   | Shell 自動補全指令碼產生（bash、zsh、fish、powershell） |
| `core.cli.manpage`      | `man(1)` 格式渲染器 |
| `core.cli.config`       | XDG 風格設定檔解析 |
| `core.cli.frontmatter`  | 程式庫 CLI 的 `//! ---` TOML 子集中繼資料區塊剖析器 |
| `core.cli.permissions`  | 粗粒度 `Permission` / `PermissionPolicy` 命令檢查 |
| `core.cli.repl`         | 互動式 REPL 宿主 |
| `core.cli.plugin`       | 明確的 `PluginManifest` / `PluginRegistry` 模型 |
| `core.cli.json_schema`  | 任意 `CommandSpec` 的 JSON-schema 匯出 |
| `core.cli.refinement`   | 精化型別引數驗證器（`Int { self > 0 }` 等） |
| `core.cli.testing`      | `@test` 模式剖析器、模糊測試與快照輔助函式 |

## 6. 結束代碼紀律 {#6-exit-code-discipline}

Verum CLI 遵循 BSD `sysexits.h` 家族。`ExitCode` 攜帶正準名冊：

| 變體 | 代碼 | 時機 |
|---|---:|---|
| `Ok` | 0 | 成功 |
| `GenericError` | 1 | 一般性錯誤 |
| `Usage` | 2 | argv 錯誤／剖析錯誤 |
| `DataErr` | 65 | 無效的輸入資料 |
| `NoInput` | 66 | 無法讀取輸入檔案 |
| `NoUser` | 67 | 收件者未知 |
| `NoHost` | 68 | 主機未知 |
| `Unavailable` | 69 | 服務無法使用 |
| `Software` | 70 | 內部軟體錯誤 |
| `OsErr` | 71 | 作業系統層級錯誤 |
| `CantCreate` | 73 | 無法建立輸出 |
| `IoErr` | 74 | 一般性 I/O 失敗 |
| `TempFail` | 75 | 暫時性失敗（請重試） |
| `NoPerm` | 77 | 權限遭拒 |
| `ConfigErr` | 78 | 設定錯誤 |
| `SigInt` | 130 | 被中斷（Ctrl-C） |
| `SigTerm` | 143 | 被終止 |
| `Custom(Int)` | *n* | 上述名冊未列名的任何代碼 |

`ExitCode` 僅提供單向轉換：`code(&self) -> Int` 傳回 POSIX 數值（`Ok` → 0、`Usage` → 2、`DataErr` → 65，…）。沒有 `from_raw`；若要以列舉未命名的數值結束程式，請直接呼叫 `env.exit(n)`。

## 7. 權限整合 {#7-permissions-integration}

`core.cli.permissions` 定義了粗粒度 `Permission` 能力（`FilesystemRead`、`FilesystemWrite`、`NetworkOutbound`、`NetworkInbound`、`ProcessSpawn`、`EnvRead`、`EnvWrite`、`RawSyscall(Text)`、`NoPerm`）、`PermissionPolicy` 容器（`unrestricted()`、`empty()`、`grant(...)`、`allows(...)`），以及 `check_command(&spec, &required, &policy)`：

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` 會傳回指明第一個缺失權限的 `Result.Err(ParseError)`；將拒絕直接映射至處理程序結束代碼的應用程式會使用 `ExitCode.NoPerm`（`77`）。關於 CLI 強制執行的 `--allow=<scope>[=<targets>]` 與 `--deny-all` 指令碼沙箱機制，請參閱[指令碼模式權限](../getting-started/script-mode.md)。

## 8. 測試 {#8-testing}

`core.cli.testing` 提供處理程序內（in-process）的 argv 剖析、模糊測試與快照輔助函式（`try_parse`、`argv_of`、`fuzz_one`、`snapshot_help`、`snapshot_text`、`SimResult`）：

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

使用 `snapshot_help(&spec, &expected)` 或 `snapshot_text(&actual, &expected, &label)` 將渲染後的說明、自動補全或 man 手冊頁輸出與預期字串進行比對。

## 9. 外掛探索 {#9-plugin-discovery}

標準程式庫為自行組裝命令介面的應用程式提供了一套明確的外掛登錄檔。

`core.cli.plugin` 負責建立外掛模型而非主動搜尋它們：`PluginManifest.new(name, version)`，以及供你進行 `install`、查詢 `count` 與透過 `attach_to` 附加到 `CommandSpec` 的 `PluginRegistry`。列舉 `PATH` 上實際存在的外掛並不屬於此模組的範疇——其中沒有 `discover()`，登錄檔是由呼叫端主動填入的。

## 10. 另請參閱 {#10-see-also}

- [指令碼模式](../getting-started/script-mode.md) — Verum 支援 shebang 的單一檔案模式，底層即使用 `core.cli`。
- [`core.term`](./term.md) — 終端機樣式設定，為 `core.cli.help` 渲染功能的基礎。
- [實戰指南：建構 CLI 工具](../cookbook/cli-tool.md) — 完整的實作範例。
