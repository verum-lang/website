---
title: "Xây dựng công cụ CLI"
description: "Tham số dòng lệnh, lệnh con, cấu hình và báo cáo lỗi."
locale: "vi"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/vi/docs/cookbook/cli-tool"
---

# Xây dựng công cụ CLI {#building-a-cli-tool}

### Tối giản {#minimal}

:::note{title="`env` cần có `mount` tương ứng, nếu không lỗi sẽ chỉ vào một cái tên khác"}

`core.base.env` khai báo `args() -> List<Text>`, và cả ba cách viết sau đều
biên dịch được hiện nay:

| `mount` | vị trí gọi |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(không cần)* | `core.base.env.args()` |

Nếu bỏ qua câu lệnh mount, cái tên `env` đứng một mình **không** báo lỗi là tên chưa khai báo.
Nó sẽ phân giải thành `fn env(key: Text) -> Maybe<Text>` của `core/meta/contexts.vr`,
vốn được prelude hiển thị sẵn, nên lỗi nhận được là
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
một lỗi kiểu về một `env` hoàn toàn khác. Một phiên bản trước đây của ghi chú này
từng hiểu nhầm đó là lỗi phân giải tên đối với mô-đun. Không phải vậy; lỗi chỉ là do thiếu `mount`.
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

### Với các lệnh con {#with-subcommands}

```verum
mount core.base.env;

type Command is
    | Build { release: Bool, target: Maybe<Text> }
    | Test  { filter: Maybe<Text> }
    | Version;

fn parse_args(args: &List<Text>) -> Result<Command, Error> {
    match args.get(1).map(|s| s.as_str()) {
        Maybe.Some("build") => {
            let mut release = false;
            let mut target = Maybe.None;
            for a in args.iter().skip(2) {
                match a.as_str() {
                    "--release"              => release = true,
                    s if s.starts_with("--target=")
                        => target = Maybe.Some(s[9..].to_string()),
                    _ => return Result.Err(Error.new(&f"unknown flag {a}")),
                }
            }
            Result.Ok(Command.Build { release, target })
        }
        Maybe.Some("test") => {
            let filter = args.get(2).cloned();
            Result.Ok(Command.Test { filter })
        }
        Maybe.Some("version") => Result.Ok(Command.Version),
        Maybe.Some(c) => Result.Err(Error.new(&f"unknown command: {c}")),
        Maybe.None    => Result.Err(Error.new(&"no command given")),
    }
}

fn main() {
    match parse_args(&env.args()).and_then(dispatch) {
        Result.Ok(()) => (),
        Result.Err(e) => { eprintln(&f"error: {e}"); env.exit(1); }
    }
}
```

### Đọc tệp cấu hình {#reading-config-files}

```verum
fn load_config() -> Result<Config, Error> {
    let home = env.home_dir().unwrap_or(Text.from("."));
    let path = match env.var_opt(&Text.from("MYTOOL_CONFIG")) {
        Some(p) => p,
        None    => f"{home}/.mytool/config.toml",
    };

    match fs.read_to_string(&Path.from(&path)) {
        Result.Ok(text) => toml_parse(&text).map_err(Error.from),
        Result.Err(e) if e.kind == IoErrorKind.NotFound => Result.Ok(Config.default()),
        Result.Err(e) => Result.Err(Error.from(e)),
    }
}
```

Ghi chú:

- Verum không có macro `format!` — nội suy chuỗi sử dụng literal `f"..."`.
- `Maybe<T>` (tương đương `Option`) giải cấu trúc thông qua `match`,
  không dùng kiểu `.unwrap_or_else(closure)` như Rust. Dùng `.unwrap_or(default)`
  cho một giá trị mặc định được tính tức thì.

### Xuất lỗi có màu {#coloured-error-output}

:::caution{title="`Style` không tự kết xuất"}
`Style` mô tả một tập thuộc tính cho BỘ KẾT XUẤT thiết bị đầu cuối
(`core.term.render.buffer.set_style` tô nó vào một bộ đệm ô ký tự). Nó
không có `paint`, không có `to_ansi`, và không có gì biến một `Style` cộng với một
`Text` thành chuỗi bọc mã thoát — đã kiểm tra trên toàn bộ 25 phương thức của nó.

Muốn ghi màu trực tiếp ra luồng xuất nghĩa là tự phát ra mã thoát,
đây cũng là cách `core/cli/help.vr` thực hiện.
:::

```verum
const RED_BOLD: Text = "\x1b[1;31m";
const RESET:    Text = "\x1b[0m";

fn report_error(e: &Error) {
    eprint(&f"{RED_BOLD}error: {RESET}");
    eprintln(&e.to_string());
    for src in e.chain().skip(1) {
        eprintln(&f"  caused by: {src}");
    }
}
```

### Mã thoát {#exit-codes}

```verum
fn main() {
    match run() {
        Result.Ok(())                                  => env.exit_success(),
        Result.Err(e) if e.is_user_error()             => { report_error(&e); env.exit(1); }
        Result.Err(e) if e.is_config_error()           => { report_error(&e); env.exit(78); }  // sysexits EX_CONFIG
        Result.Err(e)                                  => { report_error(&e); env.exit(1); }
    }
}
```

### Thanh tiến trình & biểu tượng xoay {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Xem thêm {#see-also}

- **[base → env](/vi/docs/stdlib/base)** — tham số CLI, biến môi trường, đường dẫn.
- **[io → process](/vi/docs/stdlib/io)** — chạy lệnh ngoài.
- **[term](/vi/docs/stdlib/term)** — màu sắc, spinner, TUI đầy đủ.
