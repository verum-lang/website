---
sidebar_position: 2
title: 构建一个带类型的 CLI 工具
description: 解析命令行参数、读取文件、格式化输出，并添加测试与基准测试。
locale: "zh"
canonicalId: "tutorials/cli-tool"
canonicalSha256: "0b59cf932cf518a4"
slug: "/zh/docs/tutorials/cli-tool"
---

# 构建一个带类型的 CLI 工具 {#build-a-typed-cli-tool}

**预计用时：30 分钟。前置要求：[Hello, World](/zh/docs/getting-started/hello-world)。**

我们将构建 `wordcount`——一个统计输入文件中行数、单词数和字节数的工具，支持命令行标志、可配置的输出格式、单元测试以及基准测试。

## 1. 创建脚手架 {#1-scaffold}

```bash
$ verum new wordcount --profile application
$ cd wordcount
```

生成的 `verum.toml` 中的关键配置节：

```toml
[cog]
name = "wordcount"
version = "0.1.0"

[language]
profile = "application"
```

## 2. 解析参数 {#2-parse-arguments}

将可复用的库逻辑放在 `src/lib.vr` 中，这样 `src/main.vr` 和 `tests/wordcount_test.vr` 都可以挂载它。当外部模块需要读取或构造记录字段时，将其标记为 `public`：

```verum
mount core.io.{fs, Path, IoResult};

public type OutputFormat is Text | Json | Csv;

public type Args is {
    public paths: List<Text>,
    public format: OutputFormat,
    public show_help: Bool,
};

public fn parse_args(argv: &List<Text>) -> Result<Args, Text> {
    let mut paths: List<Text> = [];
    let mut format = OutputFormat.Text;
    let mut show_help = false;

    let mut i = 1;
    while i < argv.len() {
        let arg = argv[i].clone();
        if arg == "-h" || arg == "--help" {
            show_help = true;
        } else if arg == "--json" {
            format = OutputFormat.Json;
        } else if arg == "--csv" {
            format = OutputFormat.Csv;
        } else if arg.starts_with("--format=") {
            let fmt = arg.slice(9, arg.len());
            if fmt == "text" {
                format = OutputFormat.Text;
            } else if fmt == "json" {
                format = OutputFormat.Json;
            } else if fmt == "csv" {
                format = OutputFormat.Csv;
            } else {
                return Result.Err(f"unknown format: {fmt}");
            }
        } else if arg.starts_with("-") {
            return Result.Err(f"unknown flag: {arg}");
        } else {
            paths.push(arg);
        }
        i += 1;
    }
    Result.Ok(Args { paths, format, show_help })
}
```

## 3. 计数 {#3-count}

将文件计数函数添加到 `src/lib.vr`：

```verum
public type Counts is {
    public lines: Int,
    public words: Int,
    public bytes: Int,
    public path: Text,
};

public fn count_one(path: &Path) -> IoResult<Counts> {
    let text = fs.read_to_string(path)?;
    let bytes = text.len();
    let lines = text.lines().count();
    let words = text.split_whitespace().len();
    Result.Ok(Counts { lines, words, bytes, path: path.to_text() })
}

public fn count_all(paths: &List<Text>) -> IoResult<List<Counts>> {
    let mut out: List<Counts> = [];
    for p in paths {
        let path = Path.from_str(p);
        out.push(count_one(&path)?);
    }
    Result.Ok(out)
}
```

## 4. 格式化输出 {#4-format-output}

将输出格式化函数添加到 `src/lib.vr`：

```verum
public fn format_counts(counts: &List<Counts>, fmt: OutputFormat) -> Text {
    match fmt {
        OutputFormat.Text => {
            let mut s = Text.with_capacity(256);
            for c in counts {
                s.push_str(&f"{c.lines:>6} {c.words:>6} {c.bytes:>8}  {c.path}\n");
            }
            s
        }
        OutputFormat.Csv => {
            let mut s = Text.from("path,lines,words,bytes\n");
            for c in counts {
                s.push_str(&f"{c.path},{c.lines},{c.words},{c.bytes}\n");
            }
            s
        }
        OutputFormat.Json => {
            let mut s = Text.from("[\n");
            let mut i = 0;
            while i < counts.len() {
                let c = &counts[i];
                let sep = if i + 1 == counts.len() { "" } else { "," };
                s.push_str(&f"  {{\"path\": \"{c.path}\", \"lines\": {c.lines}, \"words\": {c.words}, \"bytes\": {c.bytes}}}{sep}\n");
                i += 1;
            }
            s.push_str("]\n");
            s
        }
    }
}
```

## 5. 主函数 {#5-main}

:::note{title="使用 `env.args()` 需要挂载 `core.base.env`"}
`core.base.env` 声明了 `args() -> List<Text>`，这是读取命令行参数的标准方式。如果不写 `mount core.base.env;`，裸写的 `env` 会解析为 prelude 中来自 `core/meta/contexts.vr` 的 `fn env(key: Text) -> Maybe<Text>`，从而产生针对该函数的类型错误，而不是未知名称诊断。请参阅[CLI 实战手册页面](/zh/docs/cookbook/cli-tool)。
:::

替换 `src/main.vr`：

```verum
mount core.base.env;
mount core.io.stdio.{eprintln};
mount wordcount.lib.{parse_args, count_all, format_counts};

fn print_help() {
    print("usage: wordcount [--format=text|json|csv] [--json] [--csv] FILE...");
}

fn main() {
    let argv = env.args();
    let args = match parse_args(&argv) {
        Result.Ok(a) => a,
        Result.Err(e) => { eprintln(&f"error: {e}"); env.exit(2); }
    };

    if args.show_help { print_help(); return; }
    if args.paths.is_empty() { print_help(); env.exit(2); }

    match count_all(&args.paths) {
        Result.Ok(counts) => print(format_counts(&counts, args.format)),
        Result.Err(e) => { eprintln(&f"error: {e}"); env.exit(1); }
    }
}
```

## 6. 运行程序 {#6-run-it}

```bash
$ printf 'hello world\nsecond line\n' > /tmp/a.txt
$ verum run --interp src/main.vr -- /tmp/a.txt
     2      4       24  /tmp/a.txt

$ verum run --interp src/main.vr -- --json /tmp/a.txt
[
  {"path": "/tmp/a.txt", "lines": 2, "words": 4, "bytes": 24}
]
```

## 7. 添加测试 {#7-add-tests}

`verum test` 会自动发现 `tests/` 中的 `@test` 函数。将 `tests/main_test.vr` 替换为 `tests/wordcount_test.vr`：

```verum
mount core.base.env;
mount core.io.{fs, Path};
mount wordcount.lib.{OutputFormat, Counts, parse_args, count_one, format_counts};

@test
fn parses_format_flag() {
    let argv: List<Text> = [Text.from("prog"), Text.from("--json"), Text.from("a.txt")];
    let args = parse_args(&argv).expect("should parse");
    assert(args.format is OutputFormat.Json);
    assert_eq(args.paths.len(), 1);
}

@test
fn counts_simple_file() {
    let tmp = Path.from_str(&env.temp_dir()).join_str(&"wc_test.txt");
    let path = tmp.as_path();
    fs.write_str(&path, &"hello world\nfoo bar baz").unwrap();
    let c = count_one(&path).unwrap();
    assert_eq(c.lines, 2);
    assert_eq(c.words, 5);
    fs.remove_file(&path).ok();
}

@test
fn formats_csv_header() {
    let counts = [Counts { lines: 1, words: 2, bytes: 10, path: Text.from("x") }];
    let out = format_counts(&counts, OutputFormat.Csv);
    assert(out.starts_with("path,lines,words,bytes\n"));
}
```

```bash
$ verum test --interp
     Testing wordcount v0.1.0 (interpret)

running 3 tests (tier=interpret, threads=16)
test wordcount_test::parses_format_flag ... ok
test wordcount_test::counts_simple_file ... ok
test wordcount_test::formats_csv_header ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

## 8. 基准测试 {#8-benchmark}

`verum bench` 会自动发现 `src/`、`tests/` 和 `benches/` 中的无参 `@bench` 函数。创建 `benches/wordcount_bench.vr`：

```verum
@bench
fn bench_count_1kb() {
    let sample = "lorem ipsum ".repeat(80);
    let _lines = sample.lines().count();
    let _words = sample.split_whitespace().len();
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

## 9. 发布二进制文件 {#9-ship-it}

```bash
$ verum build --release
$ cp target/release/wordcount ~/bin/
```

## 你学到了什么 {#what-you-learned}

- 将可复用的逻辑拆分到包含 `public` 类型和字段的 `src/lib.vr` 中，并在 `src/main.vr` 中组装 CLI 入口点。
- 通过 `mount core.base.env;` 和 `env.args()` 读取命令行参数，并使用 `eprintln` 与 `env.exit` 报告错误。
- 将测试放在 `tests/` 中，并将基准测试作为无参 `@bench` 函数放在 `benches/` 中。
- 文件与文本操作：`fs.read_to_string`、`fs.write_str`、`text.split_whitespace().len()` 以及 `text.lines().count()`。
- 在 `f"{c.lines:>6}"` 中使用格式说明符实现对齐输出。

## 下一步 {#next}

- **[一个经验证的数据结构](/zh/docs/tutorials/verified-data-structure)** —
  为有状态类型添加 `@verify(formal)` 证明。
- **[实战手册 → cli-tool](/zh/docs/cookbook/cli-tool)** — 子命令、彩色错误输出、进度指示器。
