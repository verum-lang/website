---
sidebar_position: 30
title: "core.cli — Framework CLI khai báo"
description: "Xây dựng công cụ dòng lệnh theo cách của Verum: giao thức tham số định kiểu (FromArg / ValueEnum), bộ dựng chuỗi mượt AppBuilder.new, trình phân tích cú pháp dựa trên tổ hợp tử (combinator), chẩn đoán gợi ý sửa lỗi, mã thoát chuẩn sysexits và cú pháp khai báo @command."
status: regression-only
slug: "/vi/docs/stdlib/cli"
locale: "vi"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — Framework CLI khai báo {#core-cli-declarative-cli-framework}

`core.cli` là bộ công cụ hạng nhất của Verum để xây dựng các công cụ dòng
lệnh. Nó xem CLI như một bề mặt định kiểu — mọi cờ, tham số và lệnh con
đều là một đặc tả khai báo mà thời gian chạy phân giải thành giá trị đã phân
tích kèm theo các chẩn đoán có cấu trúc — và để lại kiểu phân tích `args.next()`
tùy biến theo lối Rust ở góc kiểm thử trình biên dịch nơi nó thuộc về.

> **Điểm nhập một dòng.** `mount core.cli.*;` nhập mọi thứ mà một
> tập lệnh cần: các kiểu, bộ dựng, thời gian chạy, mô hình lỗi, bộ kết xuất
> trợ giúp. Không cần cog thứ hai, không cần múa may macro thủ tục.

## 1. Mô hình tư duy {#1-the-mental-model}

Một chương trình CLI là một cây các lệnh. Mỗi lệnh mang:

- **Các cờ (Flag)** — tùy chọn dài (`--verbose`) và / hoặc ngắn (`-v`)
  có thể nhận giá trị (`--output FILE`).
- **Các tham số vị trí (Positional argument)** — bắt buộc hoặc tùy chọn, với
  **số lượng tham số (arity)** tùy chọn (đơn, lặp lại, tất cả phần còn lại).
- **Các lệnh con (Subcommand)** — các lệnh con mà bộ phân tích đệ quy vào trong.
- **Một hàm xử lý (Handler)** — một hàm Verum nhận bản ghi tham số đã
  phân tích cùng một ngữ cảnh, và trả về một `ExitCode`.

Mọi thứ khác (văn bản trợ giúp, tự động hoàn thành shell, trang hướng dẫn man,
mô tả JSON-schema, chế độ chạy thử dry-run) đều được thời gian chạy suy ra từ
đặc tả này.

### Đọc tham số trong `main` {#read-arguments-in-main}

Trong trình thông dịch và các tệp thực thi macOS thuần, `fn main()` có thể đọc
`core.base.env.args()`. Phần tử đầu tiên của nó là tên chương trình.

Trên cả hai môi trường, `fn main(args: List<Text>) -> Int` nhận một danh sách
sở hữu gồm các tham số người dùng theo đúng thứ tự. Tham số người dùng đầu tiên
là `args[0]`. Không truyền tham số nào sẽ cho một danh sách rỗng. Một chuỗi
rỗng vẫn được tính là một tham số. Số nguyên trả về sẽ đặt mã thoát.

Một tệp thực thi macOS thuần sẽ từ chối UTF-8 không hợp lệ trước khi gọi điểm
nhập này. Các bản dựng Windows thuần từ chối chữ ký này vì mã khởi động không
thể cung cấp danh sách tham số. Hãy sử dụng `fn main()` cho đích đó.

### Kiểm chứng cây lệnh {#verify-a-command-tree}

`core.cli.verify.verify(&command)` kiểm tra lệnh gốc và từng lệnh con theo
thứ tự khai báo. `VerificationReport.is_clean()` báo cáo liệu nó có tìm thấy
lỗi nào hay không. `to_text()` bao gồm đường dẫn lệnh đầy đủ, chẳng hạn như
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` duyệt qua cùng một
cây lệnh. `Property.RequiredReachable` kiểm tra liệu mỗi cờ bắt buộc có thể
tham gia vào một lời gọi hợp lệ hay không.

Chẩn đoán cho một cờ dài bị trùng lặp bao gồm đường dẫn lệnh và tên cờ bị lặp.
Trên macOS, việc thực thi thuần một máy khách kiểm chứng lồng nhau có thể dừng
trước khi trả về báo cáo.

### Truy vấn một ràng buộc Boolean {#query-a-boolean-constraint}

Một `BoolFormula` sở hữu các toán hạng của nó. Hãy dùng `iff` cho tương đương
và `imply_` cho phép kéo theo. Bộ đánh giá mượn một công thức, nên bạn có thể
đặt nhiều câu hỏi trên cùng một cây. Dưới một phép gán bộ phận, `evaluate` trả
về `EvalResult.Unknown` khi một trong hai vế của phép tương đương vẫn chưa xác định.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` trả về một phép gán thỏa mãn khi tồn tại một nghiệm như vậy.
`is_valid(&formula)` tìm kiếm một phản ví dụ và trả về `true`
khi mọi phép gán đều thỏa mãn ràng buộc.

## 2. API khai báo — dẫn xuất `@command` {#2-declarative-api-command-derive-phase-1}

:::caution{title="Cú pháp khai báo"}
Trình biên dịch không sinh bộ phân tích lệnh từ `@command`.
Ví dụ dưới đây minh họa cú pháp. Một hàm xử lý nhận một bản ghi `Args`
tùy chỉnh không thể đóng vai trò là điểm nhập chương trình.

Khai báo trong `core/cli/derive_example.vr` sử dụng `=` cho các tham số
thuộc tính và một hàm xử lý có tên nhận `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Who to greet.
    @arg(positional, required) name: Text,

    /// Repeat the greeting N times.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Suppress trailing newline.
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

Thuộc tính `@command` minh họa thiết kế bề mặt khai báo, phản ánh
một chuỗi `AppBuilder` tạo ra một `CommandSpec` và `App` cho
`core.cli.runtime`.

## 3. API bộ dựng — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Khi bạn cần quyền kiểm soát toàn phần — sinh đặc tả theo chương trình, đăng ký
lệnh con động, logic hoàn thành tùy chỉnh — hãy dựng trực tiếp cây lệnh
bằng `AppBuilder`:

Bộ dựng là `AppBuilder`, và nó nhận ĐỒNG THỜI tên VÀ mô tả một dòng —
không có bước `.about(…)`. Bản chất nhận-giá-trị hay công-tắc của một cờ được
chọn bằng HÀM KHỞI TẠO của nó (`FlagSpec.value` so với `FlagSpec.switch`),
không phải qua bộ dựng `.takes_value()`, và mọi hàm khởi tạo đặc tả đều nhận
văn bản trợ giúp làm tham số thứ hai.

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

`AppBuilder.build()` trả về một **`CommandSpec`** — mô tả của lệnh —
và `App.from_spec` biến mô tả đó thành `App` có thể chạy được.
`App` không mang tham số kiểu tổng quát: nó là `{ spec, registry, style }`,
và các hàm xử lý được gắn thông qua `.register(name, handler)`.

Các bộ dựng theo từng tham số là `ArgBuilder` và `FlagBuilder`; mỗi bộ dựng
kết thúc bằng `.build()` và trả về đặc tả tương ứng. Hãy dùng trực tiếp các
hàm khởi tạo `ArgSpec` / `FlagSpec` khi không cần thêm bước nào:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Một `App` có thể được gọi theo nhiều cách:

```verum
// Tiêu chuẩn: phân tích argv từ `env`, điều phối và thoát tiến trình.
// `run_or_exit` trả về `!` — nó không quay lại. Bên trong, nó
// đọc `env.args()`, gọi `try_run`, và truyền `code.code()` vào `env.exit`.
app.run_or_exit();

// Chế độ kiểm thử: phân tích một vectơ argv tự tạo và nhận lại
// mã thoát thay vì thoát tiến trình. Dùng trong `@test` và các bộ khung golden-test.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Xuất JSON-schema: một đặc tả tuần tự hóa thành một lược đồ ổn định cho
// trình soạn thảo / shell / bộ máy hoàn thành. Đây là một hàm tự do trên
// ĐẶC TẢ, không phải phương thức trên app —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Một cờ dài nhận giá trị chấp nhận cả `--mode value` lẫn `--mode=value`.
Chỉ dấu bằng đầu tiên mới tách tên khỏi giá trị. Ví dụ,
`--mode=λ=x` cung cấp `λ=x`, và `--mode=` cung cấp một giá trị rỗng.
Bộ phân tích lệnh và tổ hợp tử cờ sử dụng cùng một quy tắc.

Một tổ hợp tử bộ phân tích đọc một lát cắt dùng chung của các token argv.
Hãy gọi `parser.parse(tokens, at)` với vị trí 0 cho danh sách truyền vào
`main(args: List<Text>)` hoặc vị trí 1 để bỏ qua tên chương trình trong
`env.args()`. Kết quả là một `core.cli.parser.ParseStep<A>` có ba biến thể.

| Kết quả | Ý nghĩa |
| --- | --- |
| `Matched { value, next }` | Bộ phân tích đã tạo ra một giá trị. Tiếp tục tại `next`, có thể bằng độ dài lát cắt. Một giá trị có thể mượn từ đầu vào. |
| `Mismatch(error)` | Bộ phân tích từ chối đầu vào tại vị trí bắt đầu. Một bộ phân tích khác có thể thử vị trí đó. |
| `Failed(error)` | Bộ phân tích báo cáo một lỗi đã cam kết, chẳng hạn như một cờ dài khớp nhưng bị thiếu giá trị. |

Ví dụ, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
thu thập các giá trị `--mode` liên tiếp và dừng lại ở token khác biệt đầu tiên.
Mỗi lần lặp thành công phải tiến lên trong phạm vi lát cắt. Một vị trí không
hợp lệ hoặc một lần khớp không tạo ra tiến triển sẽ sinh ra `Failed`.

Hãy dùng `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
để đọc tối đa một lần xuất hiện. Khi cờ vắng mặt, kết quả chứa `Maybe.None`
và vị trí ban đầu. Một cờ có mặt nhưng thiếu giá trị sẽ báo lỗi qua cả hai
tổ hợp tử.

## 4. Mô hình lỗi {#4-the-error-model}

`App.try_run` trả về một `ParseError` khi việc phân tích tham số thất bại.
Dùng `message()` để mượn bản tóm tắt của nó và `diagnostics()` để mượn lát cắt
có thứ tự gồm các gợi ý. Mỗi gợi ý có thể tự kết xuất qua `to_text()`. Loại
lỗi quyết định trạng thái thoát thông qua `exit_code()`. Ví dụ, một cờ không
xác định ánh xạ tới `ExitCode.Usage`, với mã số là 2.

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

## 5. Các mô-đun phân tầng {#5-layered-modules}

Khi bạn chỉ muốn nhập những gì mình cần, framework phơi bày
từng thành phần dưới dạng một mô-đun con của `core.cli`:

| Mô-đun | Mục đích |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | Các giao thức `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | bộ phân tích argv dựa trên tổ hợp tử (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | bộ kết xuất trợ giúp thích ứng (sử dụng `core.term.style`) |
| `core.cli.builder`      | chuỗi `AppBuilder.new(…)` mượt mà |
| `core.cli.runtime`      | thời gian chạy `App` + bộ điều phối `HandlerContext` |
| `core.cli.derive`       | hỗ trợ siêu dữ liệu dẫn xuất `@command` |
| `core.cli.completion`   | sinh tập lệnh tự động hoàn thành shell (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | bộ kết xuất định dạng `man(1)` |
| `core.cli.config`       | phân giải tệp cấu hình kiểu XDG |
| `core.cli.frontmatter`  | bộ phân tích khối siêu dữ liệu tập con TOML `//! ---` cho CLI thư viện |
| `core.cli.permissions`  | kiểm tra lệnh theo quyền thô `Permission` / `PermissionPolicy` |
| `core.cli.repl`         | máy chủ REPL tương tác |
| `core.cli.plugin`       | mô hình `PluginManifest` / `PluginRegistry` tường minh |
| `core.cli.json_schema`  | xuất JSON-schema cho bất kỳ `CommandSpec` nào |
| `core.cli.refinement`   | các bộ xác thực tham số kiểu tinh chỉnh (`Int { self > 0 }`, v.v.) |
| `core.cli.testing`      | bộ phân tích chế độ `@test`, các hàm trợ giúp fuzz và snapshot |

## 6. Kỷ luật mã thoát {#6-exit-code-discipline}

Các CLI của Verum tuân theo họ `sysexits.h` của BSD. `ExitCode` mang
danh sách chuẩn tắc:

| Biến thể | Mã | Khi nào |
|---|---:|---|
| `Ok` | 0 | thành công |
| `GenericError` | 1 | lỗi chung |
| `Usage` | 2 | argv sai / lỗi phân tích cú pháp |
| `DataErr` | 65 | dữ liệu đầu vào không hợp lệ |
| `NoInput` | 66 | không đọc được tệp đầu vào |
| `NoUser` | 67 | không rõ người nhận |
| `NoHost` | 68 | không rõ máy chủ |
| `Unavailable` | 69 | dịch vụ không khả dụng |
| `Software` | 70 | lỗi phần mềm nội bộ |
| `OsErr` | 71 | lỗi mức hệ điều hành |
| `CantCreate` | 73 | không thể tạo đầu ra |
| `IoErr` | 74 | lỗi I/O chung |
| `TempFail` | 75 | lỗi tạm thời (hãy thử lại) |
| `NoPerm` | 77 | bị từ chối quyền |
| `ConfigErr` | 78 | lỗi cấu hình |
| `SigInt` | 130 | bị ngắt (Ctrl-C) |
| `SigTerm` | 143 | bị kết thúc |
| `Custom(Int)` | *n* | bất kỳ mã nào mà danh sách trên không gọi tên |

`ExitCode` chỉ chuyển đổi theo một chiều: `code(&self) -> Int` trả về
số POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Không có
`from_raw`; để thoát với một số mà kiểu liệt kê không đặt tên, hãy gọi
trực tiếp `env.exit(n)`.

## 7. Tích hợp quyền hạn {#7-permissions-integration}

`core.cli.permissions` định nghĩa các quyền năng `Permission` mức thô
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), một
vật chứa `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`), và `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` trả về `Result.Err(ParseError)` nêu tên quyền bị thiếu đầu tiên;
các ứng dụng ánh xạ trực tiếp việc từ chối sang mã thoát tiến trình sử dụng
`ExitCode.NoPerm` (`77`). Đối với cơ chế hộp cát tập lệnh `--allow=<scope>[=<targets>]`
và `--deny-all` do CLI cưỡng chế, xem
[Quyền hạn chế độ tập lệnh](../getting-started/script-mode.md).

## 8. Kiểm thử {#8-testing}

`core.cli.testing` cung cấp các hàm trợ giúp phân tích argv nội tiến trình,
kiểm thử ngẫu nhiên (fuzzing) và chụp ảnh đầu ra (`try_parse`, `argv_of`,
`fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`):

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

Sử dụng `snapshot_help(&spec, &expected)` hoặc `snapshot_text(&actual, &expected, &label)`
để so sánh sự khác biệt của đầu ra trợ giúp, hoàn thành lệnh hoặc trang man
với một chuỗi kỳ vọng.

## 9. Khám phá plugin {#9-plugin-discovery}

Thư viện chuẩn cung cấp một sổ đăng ký plugin tường minh cho các ứng dụng
tự lắp ráp bề mặt lệnh của riêng chúng.

`core.cli.plugin` mô hình hóa các plugin thay vì tự tìm kiếm chúng:
`PluginManifest.new(name, version)`, và một `PluginRegistry` mà bạn dùng
`install` để cài vào, hỏi `count` trên đó, và `attach_to` vào một `CommandSpec`.
Việc liệt kê những gì thực sự có trên `PATH` không thuộc phạm vi của nó —
không có `discover()`, và sổ đăng ký được nạp dữ liệu bởi bên gọi.

## 10. Xem thêm {#10-see-also}

- [Chế độ tập lệnh](../getting-started/script-mode.md) — chế độ một tệp
  thân thiện với shebang của Verum sử dụng `core.cli` ở tầng dưới.
- [`core.term`](./term.md) — định dạng kiểu thiết bị đầu cuối, nền tảng
  cho việc kết xuất của `core.cli.help`.
- [Sổ tay: xây dựng một công cụ CLI](../cookbook/cli-tool.md) — một
  ví dụ hoàn chỉnh có giải thích từng bước.
