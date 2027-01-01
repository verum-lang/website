---
title: "CLI 도구 만들기"
description: "core.cli를 사용한 인자와 하위 명령, 설정 파일, 오류 체인, 종료 코드 및 스피너를 다룹니다."
locale: "ko"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/ko/docs/cookbook/cli-tool"
---

# CLI 도구 만들기 {#building-a-cli-tool}

Verum은 간단한 스크립트를 위한 저수준 프로세스 프리미티브(`core.base.env`,
`core.io.stdio`)와 함께 하위 명령, 영속 플래그, 환경 변수 폴백, 자동 생성
도움말 및 `sysexits.h` 준거 종료 코드를 갖춘 구조화된 CLI 프레임워크(`core.cli`)를
모두 제공합니다.

### 최소 구현(직접 `env.args` 사용) {#minimal-direct-env-args}

:::note{title="env에는 명시적인 mount가 필요합니다"}
`core.base.env`는 `args() -> List<Text>`를 선언하며, 아래 세 가지 표기 모두
동작합니다:

| `mount` | 호출 지점 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(생략)* | `core.base.env.args()` |

`core.base.env`를 마운트하지 않으면 단독 `env`는 `core.meta.contexts`의 프렐류드
메타 헬퍼 `fn env(key: Text) -> Maybe<Text>`로 해석되어, 알 수 없는 식별자 오류가
아니라 `fn(Text) -> Maybe<Text>`에 대한 메서드를 찾을 수 없다는 타입 오류가 발생합니다.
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

### `core.cli`를 사용한 구조화된 CLI {#structured-cli-with-core-cli}

하위 명령, 플래그, 환경 변수 폴백, 사용 예제 및 `--help` / `--version` 렌더링이
필요한 도구에는 `core.cli`를 사용하십시오:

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

`parse_argv`는 `CommandSpec`에 따라 플래그, 인자, 환경 변수 폴백 및 하위 명령을
검증하고, 원하는 어떤 함수로도 직접 디스패치할 수 있는 `ParseOutcome`을 반환합니다.
`App.from_spec(spec).try_run(argv)`는 프로세스를 종료하지 않고 `--help`,
`--version` 및 구조화된 파싱 진단을 처리합니다(단독 실행 바이너리에서는
`App.run_or_exit()`가 결과 `ExitCode`로 종료합니다. 현재 사용자 정의 함수 포인터를
`App.register`에 전달하면 모듈 간 동기 호출 가능(sync-callable) 바운드 검사에
걸리므로, 애플리케이션 코드에서는 `ParseOutcome`을 기준으로 직접 디스패치하십시오).

### 직접 구현하는 하위 명령 파싱 {#hand-rolled-subcommand-parsing}

프레임워크 오버헤드 없이 구현하고 싶다면 `env.args()`를 합 타입으로 직접
파싱하십시오:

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

참고로 `List<T>.get(index)`는 `Maybe<T>`를 값으로 반환하며,
`Text.strip_prefix(&prefix)`는 수동 바이트 슬라이싱 없이 `Maybe<Text>`를
반환합니다(명시적 경계가 있는 경우에는 `Text.slice(start, end)`도 사용할
수 있습니다).

### 설정 파일 읽기 {#reading-config-files}

`core.configuration.toml`은 TOML 파서(`parse` 및 `parse_table`)를 제공하며,
`core.encoding.json`은 JSON 설정을 위한 `parse_strict`를 제공합니다:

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

참고 사항:

- Verum은 별도의 포맷 매크로 대신 `f"..."` 문자열 보간을 사용합니다.
- `Maybe<T>`는 즉시 기본값용 `.unwrap_or(default)`와 지연 기본값용
  `.unwrap_or_else(|| ...)`는 물론 `match`도 모두 지원합니다.
- `StreamError`(`IoError`)는 `.kind()` 메서드로 종류를 노출합니다.
  `core.base.result.Error`를 반환할 때는 `.map_err(...)`로 `IoError`와
  `TomlError`를 명시적으로 변환하십시오.

### 색상 오류 출력 및 오류 체인 {#coloured-error-output-and-error-chains}

:::caution{title="Style은 ANSI 문자열을 직접 렌더링하지 않습니다"}
`core.term.style.Style`은 터미널 셀 버퍼(`core.term.render.buffer.set_style`)의
속성을 기술합니다. `Text`를 ANSI 이스케이프 코드로 감싸는 메서드는 제공하지
않습니다. 표준 오류(stderr)에 직접 색상을 출력하려면 이스케이프 시퀀스를 직접
방출해야 합니다.
:::

`ErrorSource`를 구현하는 모든 오류의 인과 체인은
`core.base.error.ErrorChain`으로 순회하거나(또는 `format_error_chain(e)`로 한 번에
전체 체인을 포맷팅하여) 확인할 수 있습니다:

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

### 종료 코드 {#exit-codes}

도메인 오류 배리언트를 `core.cli.error.ExitCode`(`.code()`를 통해 `Int`로
변환되는 `sysexits.h` 준거 값)에 깔끔하게 매핑하십시오:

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

### 진행 표시줄 및 스피너 {#progress-bars-spinners}

CLI 진행 표시줄과 스피너는 `core.shell.progress`(`Progress`,
`ProgressStyle`, `Spinner`, `SpinnerStop`)에 있습니다. 두 도구 모두 stdout이
TTY가 아닐 때 깔끔하게 저하(degrade)됩니다:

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

`Spinner.start(label)`은 현재 비동기 런타임에 애니메이션 태스크를 생성하며,
`spin.stop(message)`는 해당 태스크를 취소하고 애니메이션이 종료되면 줄을
지우고 최종 메시지를 출력하는 `SpinnerStop` future를 반환합니다(전체 화면
TUI의 경우 `core.term.widget.Spinner`가 `Buffer`에 렌더링되는
`StatefulWidget`입니다).

### 관련 문서 {#see-also}

- **[cli](/ko/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` 및 도움말 렌더링.
- **[configuration](/ko/docs/stdlib/configuration)** — `core.configuration.toml`
  및 형식 비의존 설정 로딩.
- **[shell](/ko/docs/stdlib/shell)** — `Progress`, `Spinner` 및 셸 명령 실행.
- **[base → env](/ko/docs/stdlib/base)** — CLI 인자, 환경 변수, 종료 코드.
- **[io → process](/ko/docs/stdlib/io)** — 외부 명령 실행.
- **[term](/ko/docs/stdlib/term)** — 전체 TUI 위젯 및 스타일.
