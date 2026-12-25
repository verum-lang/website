---
sidebar_position: 2
title: 타입 안전 CLI 도구 만들기
description: 명령줄 인자 파싱, 파일 읽기, 출력 포맷팅, 테스트와 벤치마크 추가하기.
locale: "ko"
canonicalId: "tutorials/cli-tool"
canonicalSha256: "0b59cf932cf518a4"
slug: "/ko/docs/tutorials/cli-tool"
---

# 타입 안전 CLI 도구 만들기 {#build-a-typed-cli-tool}

**소요 시간: 30분. 선수 지식: [Hello, World](/ko/docs/getting-started/hello-world).**

플래그, 설정 가능한 출력 형식, 단위 테스트, 벤치마크를 갖추고 입력 파일의
줄 수, 단어 수, 바이트 수를 세는 `wordcount` 도구를 만들어 보겠습니다.

## 1. 스캐폴딩 {#1-scaffold}

```bash
$ verum new wordcount --profile application
$ cd wordcount
```

생성된 `verum.toml`의 주요 섹션은 다음과 같습니다.

```toml
[cog]
name = "wordcount"
version = "0.1.0"

[language]
profile = "application"
```

## 2. 인자 파싱 {#2-parse-arguments}

`src/main.vr`과 `tests/wordcount_test.vr` 모두에서 마운트할 수 있도록
재사용 가능한 라이브러리 로직을 `src/lib.vr`에 둡니다. 외부 모듈에서 읽거나
생성해야 하는 레코드 필드는 `public`으로 표시합니다.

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

## 3. 카운트 {#3-count}

파일 카운트 함수를 `src/lib.vr`에 추가합니다.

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

## 4. 출력 포맷팅 {#4-format-output}

출력 포매터를 `src/lib.vr`에 추가합니다.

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

## 5. 메인 함수 {#5-main}

:::note{title="`env.args()`를 사용하려면 `core.base.env`를 마운트해야 합니다"}
`core.base.env`는 명령줄 인자를 읽는 표준 방법인 `args() -> List<Text>`를 선언합니다.
`mount core.base.env;`가 없으면 단순 `env`는 `core/meta/contexts.vr`의
프렐루드(prelude)에 노출된 `fn env(key: Text) -> Maybe<Text>`로 해석되어,
알 수 없는 이름 진단 대신 해당 함수에 대한 타입 에러를 발생시킵니다.
[CLI 쿡북 페이지](/ko/docs/cookbook/cli-tool)를 참고하십시오.
:::

`src/main.vr`의 내용을 다음으로 교체합니다.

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

## 6. 실행하기 {#6-run-it}

```bash
$ printf 'hello world\nsecond line\n' > /tmp/a.txt
$ verum run --interp src/main.vr -- /tmp/a.txt
     2      4       24  /tmp/a.txt

$ verum run --interp src/main.vr -- --json /tmp/a.txt
[
  {"path": "/tmp/a.txt", "lines": 2, "words": 4, "bytes": 24}
]
```

## 7. 테스트 추가 {#7-add-tests}

`verum test`는 `tests/` 디렉터리에서 `@test` 함수를 자동으로 탐색합니다.
`tests/main_test.vr`을 `tests/wordcount_test.vr`로 교체하십시오.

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

## 8. 벤치마크 {#8-benchmark}

`verum bench`는 `src/`, `tests/`, `benches/` 전반에서 인자가 없는 `@bench` 함수를
탐색합니다. `benches/wordcount_bench.vr`을 생성하십시오.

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

## 9. 배포하기 {#9-ship-it}

```bash
$ verum build --release
$ cp target/release/wordcount ~/bin/
```

## 배운 내용 {#what-you-learned}

- 재사용 가능한 로직을 `public` 타입 및 필드를 포함한 `src/lib.vr`로 분리하고,
  CLI 진입점을 `src/main.vr`에 연결하는 방법.
- `mount core.base.env;`와 `env.args()`로 명령줄 인자를 읽고, `eprintln`과
  `env.exit`으로 에러를 보고하는 방법.
- `tests/`에 테스트를 배치하고 `benches/`에 인자 없는 `@bench` 함수를 작성하는 방법.
- 파일 및 텍스트 연산: `fs.read_to_string`, `fs.write_str`,
  `text.split_whitespace().len()`, `text.lines().count()`.
- 정렬된 출력을 위한 `f"{c.lines:>6}"` 포맷 지정자.

## 다음 단계 {#next}

- **[검증된 자료구조 만들기](/ko/docs/tutorials/verified-data-structure)** —
  상태를 가진 타입에 `@verify(formal)` 증명을 추가해 봅니다.
- **[쿡북 → cli-tool](/ko/docs/cookbook/cli-tool)** — 서브커맨드,
  컬러 에러 메시지, 스피너.
