---
sidebar_position: 2
title: 建置具型別的 CLI 工具
description: 解析命令列引數、讀取檔案、格式化輸出，並加入測試與基準測試。
locale: "zh-tw"
canonicalId: "tutorials/cli-tool"
canonicalSha256: "0b59cf932cf518a4"
slug: "/zh-tw/docs/tutorials/cli-tool"
---

# 建置具型別的 CLI 工具 {#build-a-typed-cli-tool}

**時間：30 分鐘。先備知識：[Hello, World](/zh-tw/docs/getting-started/hello-world)。**

我們將建置 `wordcount` —— 用來計算輸入檔案中的行數、單字數與位元組數，具備旗標選項、可設定的輸出格式、單元測試與基準測試。

## 1. 建立專案骨架 {#1-scaffold}

```bash
$ verum new wordcount --profile application
$ cd wordcount
```

產生的 `verum.toml` 關鍵區段如下：

```toml
[cog]
name = "wordcount"
version = "0.1.0"

[language]
profile = "application"
```

## 2. 解析引數 {#2-parse-arguments}

將可重複使用的程式庫邏輯放在 `src/lib.vr`，讓 `src/main.vr` 與 `tests/wordcount_test.vr` 都能掛載它。當外部模組需要讀取或建構記錄欄位時，將記錄欄位標記為 `public`：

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

## 3. 計數 {#3-count}

將檔案計數函式加入 `src/lib.vr`：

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

## 4. 格式化輸出 {#4-format-output}

將輸出格式化函式加入 `src/lib.vr`：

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

## 5. 主程式 {#5-main}

:::note{title="`env.args()` 需要掛載 `core.base.env`"}
`core.base.env` 宣告了 `args() -> List<Text>`，這是讀取命令列引數的標準方式。若未加上 `mount core.base.env;`，單獨寫 `env` 會解析為前導套件（prelude）中可見的 `core/meta/contexts.vr` 內的 `fn env(key: Text) -> Maybe<Text>`，進而對該函式產生型別錯誤，而非未定義名稱的診斷訊息。參閱[CLI 工具實戰指南](/zh-tw/docs/cookbook/cli-tool)。
:::

替換 `src/main.vr` 的內容：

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

## 6. 執行程式 {#6-run-it}

```bash
$ printf 'hello world\nsecond line\n' > /tmp/a.txt
$ verum run --interp src/main.vr -- /tmp/a.txt
     2      4       24  /tmp/a.txt

$ verum run --interp src/main.vr -- --json /tmp/a.txt
[
  {"path": "/tmp/a.txt", "lines": 2, "words": 4, "bytes": 24}
]
```

## 7. 加入測試 {#7-add-tests}

`verum test` 會自動探索 `tests/` 中的 `@test` 函式。將 `tests/main_test.vr` 替換為 `tests/wordcount_test.vr`：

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

## 8. 基準測試 {#8-benchmark}

`verum bench` 會在 `src/`、`tests/` 與 `benches/` 中探索無引數的 `@bench` 函式。建立 `benches/wordcount_bench.vr`：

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

## 9. 打包發行 {#9-ship-it}

```bash
$ verum build --release
$ cp target/release/wordcount ~/bin/
```

## 你學到了什麼 {#what-you-learned}

- 將可重複使用的邏輯拆分為帶有 `public` 型別與欄位的 `src/lib.vr`，並在 `src/main.vr` 中連接 CLI 進入點。
- 透過 `mount core.base.env;` 與 `env.args()` 讀取命令列引數，並使用 `eprintln` 與 `env.exit` 回報錯誤。
- 將測試放在 `tests/` 中，並將基準測試作為無引數的 `@bench` 函式放在 `benches/` 中。
- 檔案與文字操作：`fs.read_to_string`、`fs.write_str`、`text.split_whitespace().len()` 與 `text.lines().count()`。
- 在 `f"{c.lines:>6}"` 中使用格式規格來對齊輸出。

## 下一步 {#next}

- **[經驗證的資料結構](/zh-tw/docs/tutorials/verified-data-structure)** —— 為具狀態的型別加入 `@verify(formal)` 證明。
- **[實戰指南 → CLI 工具](/zh-tw/docs/cookbook/cli-tool)** —— 子命令、彩色錯誤訊息、進度旋轉圖示。
