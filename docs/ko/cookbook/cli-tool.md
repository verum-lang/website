---
title: "CLI 도구 만들기"
description: "인자, 하위 명령, 설정 파일, 오류 보고를 다룹니다."
locale: "ko"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/ko/docs/cookbook/cli-tool"
---

# CLI 도구 만들기 {#building-a-cli-tool}

### 최소 구현 {#minimal}

:::note{title="`env`에는 `mount`가 필요하며, 실패 시 다른 대상의 이름을 가리킵니다"}

`core.base.env`는 `args() -> List<Text>`를 선언하며, 오늘날 아래 세 가지 표기 모두 컴파일됩니다:

| `mount` | 호출 지점 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(생략)* | `core.base.env.args()` |

mount를 생략하면 단독 `env`는 알 수 없는 이름으로 실패하지 **않습니다**. prelude가 가시화하는 `core/meta/contexts.vr`의 `fn env(key: Text) -> Maybe<Text>`로 해석되기 때문에, 오류는 `no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` — 즉 완전히 다른 `env`에 대한 타입 오류로 나타납니다. 이 노트의 이전 버전에서는 이를 해당 모듈의 이름 해석이 망가진 것으로 읽었지만, 그렇지 않습니다. 단지 mount가 빠졌을 뿐입니다.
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

### 하위 명령 추가하기 {#with-subcommands}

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

### 설정 파일 읽기 {#reading-config-files}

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

참고 사항:

- Verum에는 `format!` 매크로가 없습니다. 문자열 보간에는 `f"..."` 리터럴을 사용합니다.
- `Maybe<T>`(`Option`에 해당)는 Rust 스타일의 `.unwrap_or_else(closure)`가 아니라 `match`를 통해 분해합니다. 즉시 평가되는 기본값에는 `.unwrap_or(default)`를 사용하십시오.

### 색상 있는 오류 출력 {#coloured-error-output}

:::caution{title="`Style`은 스스로 렌더링되지 않습니다"}
`Style`은 터미널 렌더러(`core.term.render.buffer.set_style`이 셀 버퍼에 이를 그림)를 위한 속성 집합을 기술합니다. 여기에는 `paint`, `to_ansi`를 비롯해 `Style`과 `Text`를 이스케이프 시퀀스로 감싼 문자열로 변환하는 메서드가 전혀 없습니다(보유한 25개 메서드 기준 확인됨).

스트림에 색상을 직접 출력하려면 `core/cli/help.vr`에서 하는 것처럼 이스케이프 시퀀스를 직접 내보내야 합니다.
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

### 종료 코드 {#exit-codes}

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

### 진행률 표시줄과 스피너 {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### 참고 {#see-also}

- **[base → env](/ko/docs/stdlib/base)** — CLI 인자, 환경 변수, 경로.
- **[io → process](/ko/docs/stdlib/io)** — 외부 명령 실행.
- **[term](/ko/docs/stdlib/term)** — 색상, 스피너, 전체 TUI.
