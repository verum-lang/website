---
sidebar_position: 30
title: "core.cli — framework CLI khai báo"
description: "Xây dựng công cụ dòng lệnh theo cách của Verum: giao thức tham số định kiểu (FromArg / ValueEnum), AppBuilder chuỗi mượt, bộ phân tích tổ hợp tử, chẩn đoán có cấu trúc, mã thoát chuẩn sysexits, hoàn thiện lệnh shell, trang man, lược đồ JSON, phân giải cấu hình, theo dõi vết nhiễm, máy chủ REPL và xác minh văn phạm SAT/cấu trúc."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên các bộ kiểm thử mô-đun con trong core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types và verify). Dẫn xuất @command trên kiểu bản ghi sinh ra __cli_spec_for_<TypeName>, trong khi lệnh con dạng kiểu tổng và việc nạp từ đĩa của ConfigSource.FileSource vẫn chưa được triển khai; việc truyền con trỏ hàm do người dùng định nghĩa vào App.register hiện gặp kiểm tra ràng buộc hàm khả gọi đồng bộ liên mô-đun (các handler định nghĩa trong kho lưu trữ như core.cli.example.build_demo_app điều phối bình thường), và mức tương đương AOT gốc được theo dõi riêng."
slug: "/vi/docs/stdlib/cli"
locale: "vi"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — framework CLI khai báo {#core-cli-declarative-cli-framework}

**Tầng:** Vòng 5 (`domain`) · **Mount:** `mount core.cli.*;` hoặc `mount core.cli.prelude.*;`

`core.cli` là bộ công cụ thư viện chuẩn của Verum để xây dựng giao diện dòng lệnh. Mô-đun này mô hình hóa một CLI thành cây `CommandSpec` định kiểu giá trị — gồm tham số, cờ, lệnh con, nhóm quan hệ, tinh chỉnh, giá trị dự phòng từ biến môi trường và ví dụ — từ đó việc phân tích cú pháp, kết xuất trợ giúp thích ứng, hoàn thiện lệnh shell, trang `man(1)`, xuất lược đồ JSON, điều phối REPL và xác minh văn phạm tĩnh đều được suy dẫn từ một định nghĩa duy nhất.

Hãy chọn `core.cli` khi xây dựng các công cụ có nhiều cờ hoặc vận hành theo lệnh con cần đặc tả định kiểu, tự sinh trợ giúp/hoàn thiện lệnh/trang man và xác minh văn phạm. Với các tập lệnh tự động hóa gọn nhẹ trong một tệp chỉ đọc `args()` theo vị trí hoặc chạy tiến trình ngoài, hãy ưu tiên [`core.shell.script`](./shell.md#script).

### Chọn phong cách API {#choosing-an-api-style}

| Hướng tiếp cận | Mô-đun / Tính năng | Phù hợp nhất cho |
|---|---|---|
| **`AppBuilder` mượt + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | Các CLI đa lệnh con cấp sản xuất với đầy đủ trợ giúp, hoàn thiện lệnh shell, trang man và lược đồ JSON |
| **Dẫn xuất `@command` trên kiểu bản ghi** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Sinh trực tiếp một `CommandSpec` từ bản ghi cờ/tham số định kiểu |
| **Bộ phân tích tổ hợp tử** | `core.cli.parser` | Văn phạm tham số tùy chỉnh hoặc nhúng phân tích cờ mà không qua điều phối `App` |
| **Tập lệnh shell gọn nhẹ** | [`core.shell.script`](./shell.md#script) | Tập lệnh DevOps/tự động hóa đơn tệp đọc `args()` và gọi công cụ ngoài |

## Khởi động nhanh {#quick-start}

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

    // Tùy chọn: xuất mô tả JSON có thể đọc bằng máy của đặc tả.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Phân tích argv và kiểm tra các giá trị đã thu được qua các hàm truy cập của ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Hoặc điều phối qua App (dùng app.run_or_exit() trong tệp nhị phân độc lập).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Bố cục mô-đun {#module-layout}

`mount core.cli.*;` tái xuất các ký hiệu cốt lõi về đặc tả, giao thức, lỗi, bộ phân tích, trợ giúp, bộ dựng và runtime (`CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` cung cấp cùng tập con dùng hằng ngày (trừ `DeprecationNote`, `ParseOutcome` và `parse_argv`) dưới dạng prelude tuyển chọn cho tập lệnh.

| Mô-đun con | Bề mặt chính |
| --- | --- |
| `core.cli.prelude` | Tái xuất tuyển chọn các phần đặc tả, kiểu, lỗi, bộ dựng, runtime và trợ giúp |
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
| `core.cli.manpage` | `Section`, `render` (trình phát `man(1)`–`man(8)` dạng groff/troff) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (siêu dữ liệu `//! ---` và `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, hàm tạo, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Các ví dụ đặc tả CLI và điều phối có thể chạy được |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Mô hình tư duy và đối số điểm vào {#mental-model-and-entry-point-arguments}

Một chương trình CLI là một cây các nút `CommandSpec`. Mỗi lệnh khai báo các tham số vị trí (`ArgSpec`), tùy chọn có tên (`FlagSpec`), lệnh con (`CommandSpec`), nhóm cờ quan hệ (`ArgGroup`), ví dụ sử dụng (`Example`), cài đặt (`CommandSettings`), và tham chiếu handler (`HandlerRef`).

### Đọc đối số trong `main` {#reading-arguments-in-main}

Trong trình thông dịch và tệp thực thi gốc trên macOS, `fn main()` có thể đọc `core.base.env.args()`, với phần tử đầu tiên (`args[0]`) là tên chương trình.

Trên cả hai đích, `fn main(args: List<Text>) -> Int` nhận một danh sách có sở hữu gồm các đối số người dùng theo thứ tự trong đó đối số người dùng đầu tiên là `args[0]`. Không truyền đối số nào sẽ tạo ra danh sách rỗng; một chuỗi rỗng vẫn tính là một đối số; giá trị `Int` trả về đặt mã thoát của tiến trình.

Một tệp thực thi gốc trên macOS sẽ từ chối UTF-8 không hợp lệ trước khi gọi `main(args)`. Các bản dựng gốc trên Windows từ chối chữ ký `fn main(args: List<Text>) -> Int` vì mã khởi động không cung cấp danh sách này — hãy dùng `fn main()` trên Windows.

## Mô hình đặc tả (`core.cli.spec`) {#specification-model-core-cli-spec}

### Bộ mô tả cốt lõi và số ngôi (arity) {#core-descriptors-and-arity}

| Kiểu | Hàm tạo / Biến thể | Mục đích |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Bộ mô tả lệnh gốc hoặc lệnh con định kiểu giá trị |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Đặc tả tham số vị trí |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + các bổ trợ `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Bộ mô tả tùy chọn có tên `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; hàm trợ giúp `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Số lượng token argv mà một tham số hoặc cờ tiêu thụ |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Ràng buộc quan hệ có tên trên một tập các tên dài của cờ |
| `GroupKind` | `Exclusive` (tối đa một), `Required` (đúng một), `RequiredAll` (bắt buộc tất cả), `OptionalAll` (tất cả hoặc không cái nào) | Ngữ nghĩa ràng buộc quan hệ |
| `Example` | `Example.new(command, description)` | Ví dụ sử dụng được kết xuất trong trợ giúp và trang man |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Siêu dữ liệu đánh dấu lỗi thời cho lệnh |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Tham chiếu handler ký hiệu được phân giải bởi `HandlerRegistry` |
| `RefinementHandle` | Mang biểu thức vị từ dễ đọc `expression` cùng các gợi ý `lower` và `upper` tùy chọn | Kết nối các trường đặc tả với đầu ra trợ giúp và `core.cli.refinement` |

### Cài đặt và các enum chính sách {#settings-and-policy-enums}

| Kiểu | Biến thể / Trường | Vai trò |
| --- | --- | --- |
| `CommandSettings` | Các cờ bộ phân tích và trợ giúp riêng tư/nội bộ (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, v.v.; khởi tạo qua `CommandSettings.default()`) | Hành vi bộ phân tích và trợ giúp theo từng lệnh (`Default` cung cấp cài đặt chuẩn; các kiểu bản ghi/enum trong `spec.vr` dẫn xuất `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Chính sách tô màu ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Định dạng đầu ra chẩn đoán |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Kiểu dấu phân cách lệnh con |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Quy ước cây lệnh cấp cao nhất |
| `InteractivePolicy` | `Never`, `OnTty` (mặc định), `Always` | Chính sách dự phòng tương tác khi thiếu khe bắt buộc |
| `CompletionSource` | `NoCompletion` (mặc định), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Nguồn gợi ý giá trị cho trình sinh hoàn thiện shell |

## API bộ dựng (`core.cli.builder`) và runtime (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` và `FlagBuilder` khởi tạo các giá trị `CommandSpec`, `ArgSpec` và `FlagSpec` theo chuỗi mượt. `AppBuilder.new(name, about)` nhận đồng thời cả tên lệnh và mô tả một dòng; `FlagBuilder.switch` so với `FlagBuilder.value` chọn số ngôi kiểu công tắc hay kiểu mang giá trị ngay lúc khởi tạo.

| Bộ dựng | Phương thức nối chuỗi | Kết thúc |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Điều phối với `App` và `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` bọc một `CommandSpec` với một `HandlerRegistry` rỗng và `HelpStyle` mặc định:

- `.register(name: Text, h: CliHandler) -> App` gắn một `CliHandler` (`fn(&HandlerContext) -> ExitCode`) vào một `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` ghi đè kiểu kết xuất trợ giúp (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` phân tích `argv` (trong đó `argv[0]` là tên tệp nhị phân), xử lý ngắn mạch `--help`/`-h` và `--version`/`-V`, áp dụng các giá trị `env_fallback` cho những cờ chưa cung cấp dọc theo đường dẫn lệnh khớp, chạy xác thực, và điều phối tới handler khớp mà không thoát tiến trình.
- `.run_or_exit() -> !` đọc `core.base.env.args()`, chạy `try_run`, kết xuất lỗi ra stderr và gọi `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` là hàm trợ giúp tiện lợi cấp cao nhất cho tập lệnh đơn lệnh có đặc tả gốc gắn `HandlerRef.NamedHandler("root")`.

Bên trong một handler, `HandlerContext` cung cấp:

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Mượn bản ghi cờ đã thu được (`CapturedFlag` phơi bày `values(&self) -> &List<Text>` và `occurrences(&self) -> Int`; `CapturedArg` phơi bày `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true` khi `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Giá trị đầu tiên thu được cho `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Giá trị đầu tiên thu được cho tham số vị trí `name` |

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

// Chế độ kiểm thử: phân tích một argv tự tạo mà không thoát chương trình.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Xuất lược đồ JSON trên đặc tả (`render` hoặc `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` tạo một cờ với số ngôi bắt buộc (`Arity.Exact(1)`). Hãy gọi `.arity(Arity.optional())` khi một cờ mang giá trị có thể được lược bỏ khỏi `argv`, bao gồm cả các thành viên tùy chọn trong một nhóm `ArgGroup.exclusive(...)`.

## API khai báo — dẫn xuất `@command` {#declarative-api-command-derive}

:::caution{title="Trạng thái hạ bậc thuộc tính khai báo"}
`@command` đã được kết nối trong lượt xử lý `DeriveCommand` của trình biên dịch cho **các kiểu bản ghi**, tạo ra hàm khởi tạo `__cli_spec_for_<TypeName>() -> CommandSpec`. Các enum lệnh con dạng kiểu tổng (sum-type) và các tham số `Args` tùy chỉnh trực tiếp trên `fn main` hiện chưa được kết nối; đối với cây lệnh con đầy đủ và cơ chế điều phối tùy chỉnh, hãy dựng đặc tả bằng `AppBuilder` và đăng ký các handler nhận `&HandlerContext`.
:::

`core.cli.derive` định nghĩa các hàm trợ giúp hạ bậc (`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`) nhắm tới cú pháp thuộc tính được minh họa trong `core/cli/derive_example.vr`:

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

## Quy tắc phân tích cú pháp và tổ hợp tử (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` tiêu thụ `argv[0]` làm tên tệp nhị phân và phân tích các tùy chọn theo kiểu GNU-getopt:

- Tùy chọn dài: `--flag value`, `--flag=value` (chỉ dấu `=` đầu tiên phân tách tên và giá trị, nên `--mode=λ=x` cho ra `λ=x` và `--mode=` cho ra `""`), và `--no-flag` đối với các cờ được đánh dấu `.negatable()`.
- Tùy chọn ngắn: `-f value`, `-fvalue` (giá trị dính liền), và các công tắc gộp `-abc` (mỗi công tắc có số ngôi `Exactly(0)`).
- Xử lý ngắn mạch tích hợp: `--help` / `-h` (trừ khi bật `disable_help_flag`) và `--version` / `-V` (trừ khi bật `disable_version_flag`).
- Dấu hiệu kết thúc: `--` kết thúc phân tích tùy chọn (các token tiếp theo được thu giữ trong `ParseOutcome`, có thể đọc qua `trailing(&self) -> &List<Text>`, bên cạnh `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool`, và `version_requested(&self) -> Bool`), `-` đứng riêng được coi là tham số vị trí, và `-1` được coi là tham số vị trí khi bật `allow_negative_numbers`.

### Bề mặt tổ hợp tử {#combinator-surface}

`Parser<A>` hoạt động trên một lát cắt mượn `tokens: &[Text]` bắt đầu tại chỉ mục `at` (`0` cho `main(args)` hoặc `1` để bỏ qua `argv[0]` từ `env.args()`):

| Biến thể `ParseStep<A>` | Ý nghĩa |
| --- | --- |
| `Matched { value, next }` | Thành công; tiếp tục phân tích tại chỉ mục `next` (có thể bằng `tokens.len()`) |
| `Mismatch(error)` | Từ chối đầu vào tại `at`; một tổ hợp tử khác có thể thử lại tại `at` |
| `Failed(error)` | Lỗi phân tích đã cam kết (ví dụ: cờ dài khớp tên nhưng thiếu giá trị hoặc chỉ mục vượt biên) |

Các tổ hợp tử tích hợp sẵn: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>`, và `many<A, P>(inner: P) -> ManyParser<A, P>`. Mỗi vòng lặp của `many` phải tiến lên `next > cursor`; các lần khớp không tiến thêm nào trả về `ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`) định nghĩa hình dạng bộ mô tả biến đổi.

## Giao thức tham số định kiểu (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Giao thức / Kiểu | Hợp đồng |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` và mặc định `fn arg_kind() -> ArgKind`. Các cài đặt tích hợp: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Bộ chữ cái chuỗi cố định: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Enum gợi ý giữ chỗ và hoàn thiện (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) với `placeholder(&self) -> Text` và `tag(&self) -> Text`. |

## Mô hình lỗi và mã thoát (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (triển khai `Display` và `Debug`) mang theo một `ParseErrorKind`, `field` và `value` tùy chọn, tóm tắt dễ đọc qua `message(&self) -> &Text`, danh sách có thứ tự các gợi ý `diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, mỗi biến thể cài đặt `to_text()`), và `exit_code(&self) -> ExitCode`. Các cờ và lệnh con không xác định tự động đính kèm gợi ý "có phải bạn muốn nói" theo khoảng cách Levenshtein.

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

### `ExitCode` (căn chỉnh `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (triển khai `Display` và `Debug`) ánh xạ từng biến thể sang mã trạng thái thoát POSIX tương ứng qua `ExitCode.code(&self) -> Int`. Các hàm trợ giúp tiện lợi `ExitCode.ok()`, `ExitCode.usage()` và `ExitCode.fail()` cũng khởi tạo `Ok`, `Usage` và `GenericError`; các mã trạng thái tùy ý dùng `ExitCode.Custom(n)` hoặc `core.base.env.exit(n)`.

| Biến thể | Mã | Ý nghĩa |
| --- | ---: | --- |
| `Ok` | 0 | Thành công |
| `GenericError` | 1 | Lỗi chung |
| `Usage` | 2 | Sai argv hoặc lỗi phân tích cú pháp |
| `DataErr` | 65 | Dữ liệu đầu vào không hợp lệ hoặc kiểm tra tinh chỉnh thất bại |
| `NoInput` | 66 | Không đọc được tệp đầu vào |
| `NoUser` | 67 | Không tìm thấy người nhận |
| `NoHost` | 68 | Không tìm thấy máy chủ |
| `Unavailable` | 69 | Dịch vụ không khả dụng |
| `Software` | 70 | Lỗi phần mềm nội bộ |
| `OsErr` | 71 | Lỗi cấp hệ điều hành |
| `CantCreate` | 73 | Không thể tạo đầu ra |
| `IoErr` | 74 | Lỗi I/O chung |
| `TempFail` | 75 | Lỗi tạm thời (có thể thử lại) |
| `NoPerm` | 77 | Từ chối quyền truy cập |
| `ConfigErr` | 78 | Lỗi cấu hình |
| `SigInt` | 130 | Bị ngắt (`Ctrl-C`) |
| `SigTerm` | 143 | Bị kết thúc |
| `Custom(Int)` | *n* | Mã thoát tùy chỉnh |

`ParseErrorKind` cung cấp 13 biến thể (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`) với `to_exit(&self) -> ExitCode` và `tag(&self) -> Text`.

## Ngữ cảnh, cờ bền vững và hook vòng đời (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Kiểu | API | Mục đích |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Siêu dữ liệu TTY, màu sắc và danh tính trên toàn ứng dụng |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Ảnh chụp hiện thực hóa mọi cờ `persistent` thu được dọc theo đường dẫn lệnh đang hoạt động |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Quyết định điều khiển của hook vòng đời (`HookAbort` mang theo mã thoát) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Kiểu hàm hook |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Chuỗi hook vòng đời có thứ tự (dừng ở kết quả đầu tiên không phải `HookContinue`) |

## Đầu vào được theo dõi vết nhiễm (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` bọc đầu vào CLI chưa tin cậy cùng thẻ nguồn gốc `origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). Vì `Tainted<Text>` không cài đặt `core.shell.escape.ShellEscape`, việc truyền trực tiếp nó vào `sh#"..."` sẽ gây lỗi kiểu cho đến khi được làm sạch:

| Phương thức trên `Tainted<Text>` | Kiểu trả về | Hành vi |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Chỉ chấp nhận các byte trong `[A-Za-z0-9._/:=-]` (không ký tự đặc biệt shell hay khoảng trắng); nếu không sẽ trả về `Result.Err` nêu tên `origin` |
| `quote_shell(self)` | `Text` | Bọc chuỗi trong dấu nháy đơn POSIX, thoát ký tự `'` nhúng bên trong thành `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Chỉ chấp nhận các byte trong `[A-Za-z0-9._/-]`; từ chối các ký tự khác bằng `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Phân giải cấu hình (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` phân giải giá trị cờ qua các tầng ưu tiên có thứ tự kèm theo dõi nguồn gốc theo từng khóa:

| Kiểu | API / Biến thể | Mục đích |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Tầng phân giải (`EnvSource` dùng `FlagSpec.env_fallback` hoặc suy dẫn `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Đường dẫn tệp cấu hình tĩnh hoặc được tính lười |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Thẻ nguồn gốc cho một giá trị đã phân giải |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Giá trị đi kèm với nguồn thắng cuộc |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Bảng tra cứu đã phân giải được đánh khóa theo `config_path` (hoặc tên dài của cờ) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Duyệt các nguồn theo thứ tự ưu tiên dọc theo `outcome.command_path` |

:::note{title="Trạng thái FileSource"}
`ConfigSource.FileSource` được chấp nhận trong chuỗi `ConfigResolver`, nhưng hiện tại trả về `Maybe.None` mà không đọc tệp từ đĩa. `CliSource`, `EnvSource` và `DefaultSource` phân giải các giá trị trực tiếp.
:::

## Hoàn thiện lệnh, trang man và lược đồ JSON {#completions-man-pages-and-json-schema}

### Hoàn thiện lệnh shell (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` phát ra các tập lệnh hoàn thiện cho sáu shell đích: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell` và `Shell.Elvish` (mỗi biến thể hỗ trợ `shell.name() -> Text`).

### Trang man (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` phát ra tài liệu groff/troff với các mục `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` và `AUTHOR`. `Section` bao phủ `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) và `SystemAdmin` (8), với `section.number() -> Int`.

### Lược đồ JSON (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` tạo JSON định dạng đẹp bao gồm `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (với số ngôi, loại, cờ persistent/counter/repeated/negatable, tinh chỉnh và giá trị dự phòng env), `groups`, `subcommands` và `hidden`. `render_compact(&spec) -> Text` phát ra đối tượng tóm tắt trên một dòng.

## Siêu dữ liệu đầu tệp cho tập lệnh nội tuyến (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` trích xuất các khối siêu dữ liệu sau dòng shebang `#!` tùy chọn, hỗ trợ cả khối `//! ---` ... `//! ---` và khối `// /// script` ... `// ///`.

| Kiểu | Trường / Biến thể | Ghi chú |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` hoặc `verum`), `requires_cogs: List<Text>` (`requires-cogs` hoặc `dependencies`), `extras: Map<Text, Text>`; hàm tạo `Frontmatter.empty()` | Tập con khóa/giá trị phẳng và mảng chuỗi (không phải bộ phân tích TOML tổng quát) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; phương thức `to_text(&self) -> Text` | Triển khai `Display`, `Debug`, `PartialEq`, và `Eq`; trả về khi thiếu dấu hiệu, dòng sai định dạng hoặc trùng khóa |

## Máy chủ REPL tương tác (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` biến bất kỳ `App` nào thành một shell tương tác theo dòng tái sử dụng `CommandSpec` và bảng đăng ký handler của ứng dụng:

| Thành phần | Chữ ký / Biến thể | Mục đích |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, cùng các hàm getter `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Cấu hình phiên (mặc định: dấu nhắc `"<app_name>> "`, bật lịch sử với giới hạn `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Bộ đệm lịch sử trong phiên |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Phân loại một dòng đầu vào thô |
| `classify` | `fn(line: &Text) -> LineAction` | Nhận diện `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h`, hoặc chuyển tiếp argv đã tách token |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Tách các token theo khoảng trắng trong khi tôn trọng các đoạn đặt trong ngoặc kép `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Đọc các dòng từ stdin, điều phối qua `app.try_run`, và trả về `ExitCode` của handler cuối cùng |

## Xác thực tinh chỉnh (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` ghép nối siêu dữ liệu `RefinementHandle` với các trình xác thực lúc chạy (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Thành phần | Chữ ký | Hành vi |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Ánh xạ tên trường/cờ tới các hàm vị từ lúc chạy |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Tra cứu `field_name` khi có mặt một tinh chỉnh và ánh xạ các lỗi sang `ParseError.refinement_failed` (cho qua nếu không có vị từ nào được đăng ký) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Kiểm tra phân tích số nguyên và đoạn đóng `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Kiểm tra phân tích số thực và đoạn đóng `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Kiểm tra `v.len()` nằm trong `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Kiểm tra tư cách thành viên chính xác trong `values` |

## Xác minh văn phạm tĩnh (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` cung cấp hai tầng xác minh cây lệnh bổ trợ cho nhau được hậu thuẫn bởi bộ giải SAT mệnh đề DPLL khép kín. Mọi kiểm tra đều trả về một `VerificationReport` với `is_clean(&self) -> Bool` cho biết có phát hiện `Severity.Error` nào được ghi nhận hay không, và `to_text(&self) -> Text` kết xuất các đường dẫn dạng `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Xác minh cấu trúc (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` duyệt nút gốc và mọi lệnh con theo thứ tự khai báo, kiểm tra:

- Không trùng tên cờ dài trong cùng một lệnh.
- Không trùng chữ cái cờ ngắn trong cùng một lệnh.
- Mọi thành viên `ArgGroup` đều trỏ tới một tên cờ dài đang tồn tại.
- Không có cờ bắt buộc nào trực tiếp `conflicts_with` một cờ bắt buộc khác.

Các kiểu: `Severity` (`Error`, `Warning`, `Info`), `Finding` (các hàm getter `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Bộ giải SAT mệnh đề (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

Một `BoolFormula` sở hữu các toán hạng của nó (`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`). Các bộ đánh giá mượn `&BoolFormula`, nên cùng một cây công thức có thể được truy vấn lặp đi lặp lại. Dưới một phép gán bộ phận, `evaluate(&formula, &assignment) -> EvalResult` trả về `EvalResult.Unknown` bất cứ khi nào một toán hạng cần thiết để quyết định kết quả chưa được gán.

| Nhóm | Hàm |
| --- | --- |
| Hàm tạo | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Hàm trợ giúp lực lượng | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Giải & kiểm tra | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Tính nhất quán ràng buộc (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` mã hóa các cờ bắt buộc, ràng buộc `ArgGroup`, kéo theo `requires`, và loại trừ `conflicts_with` thành một công thức mệnh đề rồi kiểm tra các biến thể `Property` được chọn trên khắp cây lệnh:

| Thành phần | Ý nghĩa |
| --- | --- |
| `Property.CoherentGrammar` | Tồn tại ít nhất một lời gọi hợp lệ thỏa mãn mọi ràng buộc cờ và nhóm |
| `Property.MutexCoverage` | Mọi nhóm `GroupKind.Exclusive` đều cấm kích hoạt đồng thời bất kỳ cặp thành viên nào của nó |
| `Property.RequiredReachable` | Mọi cờ bắt buộc đều có thể nhận giá trị đúng trong ít nhất một lời gọi hợp lệ |
| `Property.RequiredNoConflict` | Không có chuỗi `requires` / `conflicts_with` bắc cầu nào khiến các cờ bắt buộc đồng thời không thỏa mãn được |
| `all_properties()` | Trả về một `List<Property>` chứa cả bốn tính chất |
| `verify_smt(&cmd, &properties)` | Chạy các kiểm tra SAT được yêu cầu trên cây lệnh |
| `verify_smt_all(&cmd)` | Chạy cả bốn tính chất |
| `verify_full(&cmd, &properties)` | Kết hợp `verify(&cmd)` cấu trúc theo sau bởi `verify_smt(&cmd, &properties)` |

Trên macOS, việc thực thi gốc các máy khách xác minh lồng sâu có thể kết thúc trước khi trả về báo cáo; hãy chạy các bộ kiểm thử xác minh trên trình thông dịch khi xác thực các cây lồng nhau lớn.

## Tích hợp quyền hạn (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` định nghĩa các năng lực `Permission` thô (`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, mỗi biến thể có `.name() -> Text`), một vật chứa `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`), và `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` trả về `Result.Err(ParseError)` nêu tên quyền bị thiếu đầu tiên; các ứng dụng ánh xạ trực tiếp từ chối quyền sang mã thoát tiến trình sử dụng `ExitCode.NoPerm` (`77`). Về cơ chế sandbox `--allow=<scope>[=<targets>]` và `--deny-all` do CLI áp đặt cho tập lệnh, hãy xem [Chế độ tập lệnh và quyền hạn](../getting-started/script-mode.md).

## Bảng đăng ký plugin và lệnh con bên ngoài (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` cung cấp hai cơ chế tường minh:

- **Tệp kê khai plugin nội tiến trình:** `PluginManifest.new(name, version)` giữ siêu dữ liệu plugin và các lệnh con `CommandSpec` đóng góp; `PluginRegistry.new()`, `.install(manifest)`, `.count()`, và `.attach_to(&mut root_spec)` gộp các lệnh con đó vào đặc tả gốc. Không có `discover()` tự động trên cog hay hệ thống tệp.
- **Tra cứu đường dẫn lệnh con bên ngoài:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` tách `$PATH` (theo `:` trên Unix, `;` trên Windows) và định dạng `<dir>/<app_name>-<subcmd>`. Hiện tại hàm này trả về đường dẫn ứng viên không rỗng đầu tiên dựng từ `$PATH` mà không kiểm tra sự tồn tại tệp hay quyền thực thi trên đĩa — bên gọi cần kiểm chứng đường dẫn trả về bằng `core.io.fs` trước khi khởi chạy.

## Hàm trợ giúp kiểm thử (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` cung cấp phân tích argv nội tiến trình, kiểm thử mờ (fuzzing) và so sánh ảnh chụp (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Dùng `snapshot_help(&spec, &expected)` hoặc `snapshot_text(&actual, &expected, &label)` để đối chiếu đầu ra trợ giúp, hoàn thiện lệnh hoặc trang man đã kết xuất với một chuỗi kỳ vọng.

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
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
| `core.cli.runtime` (gồm `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## Xem thêm {#see-also}

- [Chế độ tập lệnh](../getting-started/script-mode.md) — tập lệnh một tệp thân thiện với shebang cùng quyền hạn từ frontmatter.
- [`core.shell`](./shell.md) — viết tập lệnh shell định kiểu, đường ống lệnh và các hàm trợ giúp `core.shell.script`.
- [`core.term`](./term.md) — định kiểu terminal, nền tảng cho đầu ra thích ứng của `core.cli.help`.
- [Sổ tay: xây dựng công cụ CLI](../cookbook/cli-tool.md) — ví dụ minh họa hoàn chỉnh từ đầu đến cuối.
