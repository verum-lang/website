---
title: "Xây dựng công cụ CLI"
description: "Tham số dòng lệnh, lệnh con với core.cli, tệp cấu hình, chuỗi lỗi, mã thoát và con quay tiến trình."
locale: "vi"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/vi/docs/cookbook/cli-tool"
---

# Xây dựng công cụ CLI {#building-a-cli-tool}

Verum cung cấp cả các nguyên thủy tiến trình mức thấp (`core.base.env`,
`core.io.stdio`) cho các tập lệnh nhỏ gọn lẫn một framework CLI có cấu trúc
(`core.cli`) với các lệnh con, cờ bền vững, giá trị dự phòng từ biến môi trường,
tự động sinh trợ giúp và các mã thoát căn chỉnh theo `sysexits.h`.

### Tối giản (`env.args` trực tiếp) {#minimal-direct-env-args}

:::note{title="env cần có mount tường minh"}
`core.base.env` khai báo `args() -> List<Text>`, và cả ba cách viết sau đều
hoạt động:

| `mount` | vị trí gọi |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(không cần)* | `core.base.env.args()` |

Nếu không mount `core.base.env`, một `env` đứng riêng sẽ phân giải thành
hàm trợ giúp meta của prelude `fn env(key: Text) -> Maybe<Text>` từ
`core.meta.contexts`, tạo ra lỗi kiểu không tìm thấy phương thức trên
`fn(Text) -> Maybe<Text>` thay vì lỗi định danh không xác định.
:::

```verum
mount core.base.env;

fn main() {
    let argv = env.args();
    match argv.get(1) {
        Maybe.Some(first) => {
            if first == "--help" || first == "-h" {
                print_help();
            } else {
                greet(&first);
            }
        }
        Maybe.None => print_help(),
    }
}

fn greet(name: &Text) {
    print(f"Hello, {name}!");
}

fn print_help() {
    print("usage: greet <name>");
}
```

### CLI có cấu trúc với `core.cli` {#structured-cli-with-core-cli}

Đối với các công cụ có lệnh con, cờ, giá trị dự phòng từ biến môi trường,
ví dụ sử dụng và kết xuất `--help` / `--version`, hãy sử dụng `core.cli`:

```verum
mount core.cli.prelude.*;
mount core.cli.parser.{ParseOutcome, parse_argv};
mount core.io.stdio;

fn build_spec() -> CommandSpec {
    let verbose = FlagBuilder.switch("verbose", "Enable verbose output")
        .short('v')
        .persistent()
        .build();

    let build_cmd = AppBuilder.new("build", "Build the project")
        .arg(ArgBuilder.new("target", "Build target name").build())
        .flag(FlagBuilder.switch("release", "Build with optimisations").build())
        .build();

    let test_cmd = AppBuilder.new("test", "Run tests")
        .flag(
            FlagBuilder.value("filter", "Only run matching tests")
                .env("MYTOOL_TEST_FILTER")
                .build(),
        )
        .build();

    AppBuilder.new("mytool", "Project automation CLI")
        .version("1.0.0")
        .flag(verbose)
        .subcommand(build_cmd)
        .subcommand(test_cmd)
        .require_subcommand()
        .build()
}

fn dispatch(outcome: &ParseOutcome) -> ExitCode {
    let path = outcome.command_path();
    let sub = if path.len() >= 2 { path[1].clone() } else { "".clone() };
    if sub == "build" {
        let args = outcome.args();
        let target = if args.len() > 0 && args[0].values().len() > 0 {
            args[0].values()[0].clone()
        } else {
            "default".clone()
        };
        stdio.println(&f"Built {target}");
        return ExitCode.ok();
    }
    if sub == "test" {
        stdio.println(&"Running tests");
        return ExitCode.ok();
    }
    ExitCode.usage()
}

fn main() {
    let spec = build_spec();

    // Parse argv and dispatch directly on the matched subcommand.
    let argv: List<Text> = ["mytool", "-v", "build", "app", "--release"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let code = dispatch(&outcome);
    assert_eq(code.code(), 0);

    // `App.try_run` handles `--help` and `--version` without exiting the process.
    let ver_argv: List<Text> = ["mytool", "--version"];
    let ver_code = App.from_spec(spec).try_run(ver_argv).unwrap();
    assert_eq(ver_code.code(), 0);
}
```

`parse_argv` kiểm tra hợp lệ các cờ, tham số, giá trị dự phòng từ biến môi
trường và lệnh con theo `CommandSpec`, trả về một `ParseOutcome` mà bạn có thể
điều phối trực tiếp tới bất kỳ hàm nào. `App.from_spec(spec).try_run(argv)` xử
lý `--help`, `--version` và các chẩn đoán phân tích có cấu trúc mà không thoát
tiến trình (còn `App.run_or_exit()` thoát với `ExitCode` kết quả trong các tệp
nhị phân độc lập; việc truyền con trỏ hàm do người dùng định nghĩa vào
`App.register` hiện vướng kiểm tra ràng buộc gọi đồng bộ (sync-callable) xuyên
mô-đun, vì vậy hãy điều phối trực tiếp trên `ParseOutcome` trong mã ứng dụng).

### Phân tích lệnh con thủ công {#hand-rolled-subcommand-parsing}

Khi bạn muốn không tốn chi phí framework, hãy phân tích trực tiếp `env.args()`
thành một kiểu tổng (sum type):

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.io.stdio.{eprintln};

type Command is
    | Build { release: Bool, target: Maybe<Text> }
    | Test  { filter: Maybe<Text> }
    | Version;

fn parse_args(args: &List<Text>) -> Result<Command, Error> {
    match args.get(1) {
        Maybe.Some(cmd) if cmd == "build" => {
            let mut release = false;
            let mut target: Maybe<Text> = Maybe.None;
            for a in args.iter().skip(2) {
                if a == "--release" {
                    release = true;
                } else if let Maybe.Some(val) = a.strip_prefix(&"--target=") {
                    target = Maybe.Some(val);
                } else {
                    return Result.Err(Error.new(f"unknown flag: {a}"));
                }
            }
            Result.Ok(Command.Build { release, target })
        }
        Maybe.Some(cmd) if cmd == "test" => {
            let filter = args.get(2);
            Result.Ok(Command.Test { filter })
        }
        Maybe.Some(cmd) if cmd == "version" => Result.Ok(Command.Version),
        Maybe.Some(c) => Result.Err(Error.new(f"unknown command: {c}")),
        Maybe.None    => Result.Err(Error.new("no command given")),
    }
}

fn dispatch(cmd: Command) -> Result<(), Error> {
    match cmd {
        Command.Build { release, target } => {
            let name = target.unwrap_or("default");
            print(f"build {name} (release={release})");
            Result.Ok(())
        }
        Command.Test { filter } => {
            let pat = filter.unwrap_or("all");
            print(f"test {pat}");
            Result.Ok(())
        }
        Command.Version => {
            print("1.0.0");
            Result.Ok(())
        }
    }
}

fn main() {
    let outcome = match parse_args(&env.args()) {
        Result.Ok(cmd) => dispatch(cmd),
        Result.Err(e) => Result.Err(e),
    };
    match outcome {
        Result.Ok(()) => (),
        Result.Err(e) => {
            eprintln(&f"error: {e}");
            env.exit(1);
        }
    }
}
```

Lưu ý rằng `List<T>.get(index)` trả về `Maybe<T>` theo giá trị, và
`Text.strip_prefix(&prefix)` trả về `Maybe<Text>` mà không cần cắt lát byte thủ công
(`Text.slice(start, end)` cũng khả dụng khi bạn có các cận tường minh).

### Đọc tệp cấu hình {#reading-config-files}

`core.configuration.toml` cung cấp bộ phân tích TOML (`parse` và
`parse_table`), còn `core.encoding.json` cung cấp `parse_strict` cho cấu hình JSON:

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.configuration.toml;
mount core.io.fs;
mount core.io.path.Path;
mount core.io.protocols.IoErrorKind;

type AppConfig is {
    color: Bool,
    jobs:  Int,
};

implement AppConfig {
    fn defaults() -> AppConfig {
        AppConfig { color: true, jobs: 4 }
    }
}

fn decode_app_config(table: &Map<Text, toml.TomlValue>) -> Result<AppConfig, Error> {
    let mut cfg = AppConfig.defaults();
    if let Maybe.Some(toml.TomlValue.TomlBool(b)) = table.get("color") {
        cfg.color = b;
    }
    if let Maybe.Some(toml.TomlValue.TomlInt(n)) = table.get("jobs") {
        cfg.jobs = n;
    }
    Result.Ok(cfg)
}

fn load_config() -> Result<AppConfig, Error> {
    let home = env.home_dir().unwrap_or(".");
    let path = env.var_opt(&"MYTOOL_CONFIG")
        .unwrap_or_else(|| f"{home}/.mytool/config.toml");

    match fs.read_to_string(&Path.new(&path)) {
        Result.Ok(text) => {
            let table = toml.parse_table(&text)
                .map_err(|e| Error.new(f"invalid config at {path}: {e}"))?;
            decode_app_config(&table)
        }
        Result.Err(e) if e.kind() == IoErrorKind.NotFound => Result.Ok(AppConfig.defaults()),
        Result.Err(e) => Result.Err(Error.new(f"cannot read {path}: {e}")),
    }
}
```

Lưu ý:

- Verum dùng nội suy chuỗi `f"..."` thay cho macro định dạng.
- `Maybe<T>` hỗ trợ cả `.unwrap_or(default)` cho giá trị mặc định tính sẵn lẫn
  `.unwrap_or_else(|| ...)` cho giá trị mặc định tính lười, cũng như `match`.
- `StreamError` (`IoError`) phơi bày loại lỗi qua phương thức `.kind()`. Hãy
  chuyển đổi tường minh `IoError` và `TomlError` bằng `.map_err(...)` khi trả về
  `core.base.result.Error`.

### Đầu ra lỗi có màu và chuỗi lỗi {#coloured-error-output-and-error-chains}

:::caution{title="Style không trực tiếp kết xuất chuỗi ANSI"}
`core.term.style.Style` mô tả các thuộc tính cho bộ đệm ô terminal
(`core.term.render.buffer.set_style`). Nó không cung cấp phương thức để bọc
một `Text` trong các mã thoát ANSI. Muốn ghi màu trực tiếp ra stderr thì cần
phát trực tiếp các chuỗi thoát.
:::

Duyệt chuỗi nguyên nhân trên bất kỳ lỗi nào triển khai `ErrorSource` bằng
`core.base.error.ErrorChain` (hoặc định dạng toàn bộ chuỗi trong một lần gọi với
`format_error_chain(e)`):

```verum
mount core.base.error.ErrorChain;
mount core.base.protocols.ErrorSource;
mount core.io.stdio.{eprint, eprintln};

const RED_BOLD: Text = "\x1b[1;31m";
const RESET:    Text = "\x1b[0m";

fn report_error(e: &dyn ErrorSource) {
    let mut chain = ErrorChain.new(e);
    if let Maybe.Some(top) = chain.next() {
        eprint(&f"{RED_BOLD}error: {RESET}");
        eprintln(&top);
    }
    for cause in chain {
        eprintln(&f"  caused by: {cause}");
    }
}
```

### Mã thoát {#exit-codes}

Ánh xạ gọn gàng các biến thể lỗi miền sang `core.cli.error.ExitCode`
(các giá trị căn chỉnh theo `sysexits.h` được chuyển sang `Int` qua `.code()`):

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.cli.error.ExitCode;
mount core.io.stdio.eprintln;

type AppError is
    | Usage(Text)
    | Config(Text)
    | Runtime(Error);

fn run() -> Result<(), AppError> {
    Result.Ok(())
}

fn main() {
    match run() {
        Result.Ok(()) => env.exit_success(),
        Result.Err(AppError.Usage(msg)) => {
            eprintln(&f"usage error: {msg}");
            env.exit(ExitCode.Usage.code());      // 2
        }
        Result.Err(AppError.Config(msg)) => {
            eprintln(&f"config error: {msg}");
            env.exit(ExitCode.ConfigErr.code());  // 78 (EX_CONFIG)
        }
        Result.Err(AppError.Runtime(e)) => {
            eprintln(&f"runtime error: {e}");
            env.exit(ExitCode.GenericError.code()); // 1
        }
    }
}
```

### Thanh tiến trình & con quay {#progress-bars-spinners}

Các thanh tiến trình và con quay (spinner) CLI nằm trong `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Cả hai đều hạ cấp êm
khi stdout không phải là TTY:

```verum
mount core.shell.progress.{Progress, ProgressStyle, Spinner};
mount core.time.Instant;

async fn run_with_spinner() {
    let started = Instant.now();
    let spin = Spinner.start("loading index");
    let _result = heavy_compute().await;
    spin.stop(f"done in {started.elapsed().as_millis()}ms").await;
}

fn run_with_progress(items: &List<Item>) {
    let mut bar = Progress.new("uploading", items.len())
        .with_style(ProgressStyle.Bar2);
    for item in items {
        upload(item);
        bar.advance();
    }
    bar.done("upload complete");
}
```

`Spinner.start(label)` khởi chạy một tác vụ hoạt ảnh trên runtime bất đồng bộ
hiện tại; `spin.stop(message)` hủy tác vụ đó và trả về một future `SpinnerStop`
xóa dòng hiện tại rồi in thông điệp cuối cùng ngay khi hoạt ảnh dừng hẳn. (Đối
với giao diện TUI toàn màn hình, `core.term.widget.Spinner` là một
`StatefulWidget` được kết xuất vào một `Buffer`.)

### Xem thêm {#see-also}

- **[cli](/vi/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode`, và kết xuất trợ giúp.
- **[configuration](/vi/docs/stdlib/configuration)** — `core.configuration.toml`
  và nạp cấu hình độc lập định dạng.
- **[shell](/vi/docs/stdlib/shell)** — `Progress`, `Spinner`, và thực thi
  lệnh shell.
- **[base → env](/vi/docs/stdlib/base)** — tham số CLI, biến môi trường, mã thoát.
- **[io → process](/vi/docs/stdlib/io)** — chạy các lệnh bên ngoài.
- **[term](/vi/docs/stdlib/term)** — các widget và style TUI đầy đủ.
