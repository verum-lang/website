---
sidebar_position: 30
title: "core.cli — 선언형 CLI 프레임워크"
description: "Verum 방식으로 커맨드라인 도구를 구축합니다: 타입이 지정된 인자 프로토콜(FromArg / ValueEnum), 플루언트 AppBuilder.new 빌더, 콤비네이터 기반 파서, 추천 수정 진단, sysexits 규격 종료 코드, 선언형 @command 구문을 제공합니다."
status: regression-only
slug: "/ko/docs/stdlib/cli"
locale: "ko"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — 선언형 CLI 프레임워크 {#core-cli-declarative-cli-framework}

`core.cli`는 커맨드라인 도구를 구축하기 위한 Verum의 일급 툴킷입니다. CLI를 타입이 지정된 표면으로 취급하여 모든 플래그, 인자 및 하위 명령을 런타임이 구조화된 진단과 함께 파싱된 값으로 해석하는 선언형 명세로 다루며, Rust 스타일의 임시방편적 `args.next()` 파싱은 컴파일러 테스트 구석에 남겨둡니다.

> **한 줄 진입점.** `mount core.cli.*;`는 스크립트에 필요한 모든 것 — 타입, 빌더, 런타임, 오류 모델, 도움말 렌더러 — 을 가져옵니다. 두 번째 cog도, 절차적 매크로 춤도 필요하지 않습니다.

## 1. 멘탈 모델 {#1-the-mental-model}

CLI 프로그램은 명령들의 트리입니다. 각 명령은 다음을 포함합니다.

- **플래그** — 값을 받을 수 있는(`--output FILE`) 긴 옵션(`--verbose`) 및/또는 짧은 옵션(`-v`).
- **위치 인자** — 필수 또는 선택이며 선택적으로 **인자 수(arity)**(단일, 반복, 나머지 전체)를 가집니다.
- **하위 명령** — 파서가 재귀적으로 진입하는 자식 명령입니다.
- **핸들러** — 파싱된 인자 레코드와 컨텍스트를 받아 `ExitCode`를 반환하는 Verum 함수입니다.

그 밖의 모든 요소(도움말 텍스트, 자동 완성, 매뉴얼 페이지, JSON-schema 설명, 드라이런(dry-run) 모드)는 런타임이 이 명세로부터 파생시킵니다.

### `main`에서 인자 읽기 {#read-arguments-in-main}

인터프리터와 네이티브 macOS 실행 파일에서 `fn main()`은 `core.base.env.args()`를 읽을 수 있습니다. 그 첫 번째 요소는 프로그램 이름입니다.

두 환경 모두에서 `fn main(args: List<Text>) -> Int`는 사용자 인자들의 소유된 리스트를 순서대로 전달받습니다. 첫 번째 사용자 인자는 `args[0]`입니다. 인자를 전달하지 않으면 빈 리스트가 됩니다. 빈 문자열도 하나의 인자로 계산됩니다. 반환된 정수는 종료 코드를 설정합니다.

네이티브 macOS 실행 파일은 이 진입점을 호출하기 전에 유효하지 않은 UTF-8을 거부합니다. 네이티브 Windows 빌드는 시작 코드가 인자 리스트를 제공할 수 없으므로 이 시그니처를 거부합니다. 해당 대상에서는 `fn main()`을 사용하십시오.

### 명령 트리 검증 {#verify-a-command-tree}

`core.cli.verify.verify(&command)`는 루트와 각 하위 명령을 선언 순서대로 검사합니다. `VerificationReport.is_clean()`은 오류 발견 여부를 보고합니다. `to_text()`는 `error [tool > stage]: group 'one' references unknown flag '--missing'`과 같은 전체 명령 경로를 포함합니다.

`core.cli.smt_verify.verify_smt(&command, &properties)`는 동일한 트리를 방문합니다. `Property.RequiredReachable`은 각 필수 플래그가 유효한 호출에 참여할 수 있는지 검사합니다.

중복된 긴 플래그에 대한 진단에는 명령 경로와 반복된 플래그 이름이 포함됩니다. macOS에서는 중첩된 검증 클라이언트의 네이티브 실행이 보고서를 반환하기 전에 중단될 수 있습니다.

### 불리언 제약 조건 질의 {#query-a-boolean-constraint}

`BoolFormula`는 피연산자를 소유합니다. 동치에는 `iff`를, 함의에는 `imply_`를 사용하십시오. 평가기는 수식을 차용하므로 동일한 트리에 대해 여러 질의를 수행할 수 있습니다. 부분 할당(partial assignment) 하에서 동치의 어느 한쪽이라도 미결정 상태로 남아 있으면 `evaluate`는 `EvalResult.Unknown`을 반환합니다.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)`는 충족 가능한 할당이 존재할 때 해당 할당을 반환합니다. `is_valid(&formula)`는 반례를 탐색하여 모든 할당이 제약 조건을 만족할 때 참을 반환합니다.

## 2. 선언형 API — `@command` 파생 {#2-declarative-api-command-derive-phase-1}

:::caution{title="선언형 구문"}
컴파일러는 `@command`로부터 명령 파서를 자동 생성하지 않습니다. 아래 예제는 구문을 설명하기 위한 것입니다. 사용자 정의 `Args` 레코드를 받는 핸들러는 프로그램 진입점으로 사용할 수 없습니다.

`core/cli/derive_example.vr`의 선언은 속성 인자에 `=`를 사용하며 `&HandlerContext`를 받는 이름 있는 핸들러를 사용합니다.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// 인사할 대상.
    @arg(positional, required) name: Text,

    /// 인사를 N번 반복.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// 끝의 줄바꿈 생략.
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

`@command` 속성은 선언형 표면 설계를 보여주며, 이는 `core.cli.runtime`용 `CommandSpec` 및 `App`을 생성하는 `AppBuilder` 체인에 대응합니다.

## 3. 빌더 API — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

프로그래밍 방식의 명세 생성, 동적 하위 명령 등록, 사용자 정의 자동 완성 로직 등 완전한 제어가 필요할 때는 `AppBuilder`로 명령 트리를 직접 구축하십시오.

빌더는 `AppBuilder`이며 이름과 한 줄 설명을 함께 전달받습니다 — 별도의 `.about(…)` 단계는 없습니다. 플래그가 값을 받는지 스위치인지의 여부는 `.takes_value()` 빌더가 아니라 생성자(`FlagSpec.value` 대 `FlagSpec.switch`)로 결정되며, 모든 명세 생성자는 두 번째 인자로 도움말 텍스트를 받습니다.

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

`AppBuilder.build()`는 명령의 설명인 **`CommandSpec`**을 반환하며, `App.from_spec`은 이를 실행 가능한 `App`으로 변환합니다. `App`은 제네릭이 아니며 `{ spec, registry, style }` 형태를 가지고, 핸들러는 `.register(name, handler)`로 등록합니다.

인자별 빌더는 `ArgBuilder`와 `FlagBuilder`이며, 각각 `.build()`로 끝나고 해당 명세를 반환합니다. 추가 단계가 필요 없을 때는 `ArgSpec` / `FlagSpec` 생성자를 직접 사용하십시오.

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

`App`은 여러 방식으로 호출할 수 있습니다.

```verum
// 표준: `env`에서 argv를 파싱하고, 디스패치한 뒤 프로세스를 종료합니다.
// `run_or_exit`은 `!`를 반환하며 되돌아오지 않습니다. 내부적으로 `env.args()`를
// 읽고 `try_run`을 호출한 뒤 `code.code()`를 `env.exit`에 전달합니다.
app.run_or_exit();

// 테스트 모드: 인위적으로 만든 argv 벡터를 파싱하고 종료하는 대신
// 종료 코드를 돌려받습니다. `@test` 및 골든 테스트 하네스에서 사용됩니다.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-schema 내보내기: 명세는 편집기 / 셸 / 자동 완성 엔진을 위해
// 안정적인 스키마로 직렬화됩니다. 이는 앱의 메서드가 아니라
// SPEC에 대한 독립 함수입니다 —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

값을 받는 긴 플래그는 `--mode value`와 `--mode=value`를 모두 허용합니다. 첫 번째 등호(`=`)만 이름과 값을 구분합니다. 예를 들어 `--mode=λ=x`는 `λ=x`를 제공하고 `--mode=`는 빈 값을 제공합니다. 명령 파서와 플래그 콤비네이터는 동일한 규칙을 사용합니다.

파서 콤비네이터는 argv 토큰들의 공유 슬라이스를 읽습니다. `main(args: List<Text>)`에 전달된 리스트에는 위치 0으로, `env.args()`에서 프로그램 이름을 건너뛰려면 위치 1로 `parser.parse(tokens, at)`를 호출하십시오. 결과는 세 가지 배리언트를 가진 `core.cli.parser.ParseStep<A>`입니다.

| 결과 | 의미 |
| --- | --- |
| `Matched { value, next }` | 파서가 값을 생성했습니다. `next`에서 계속 진행하며, `next`는 슬라이스 길이와 같을 수 있습니다. 값은 입력으로부터 차용할 수 있습니다. |
| `Mismatch(error)` | 파서가 시작 위치의 입력을 거부했습니다. 다른 파서가 해당 위치를 시도할 수 있습니다. |
| `Failed(error)` | 파서가 확정된 오류(예: 값이 누락된 일치하는 긴 플래그)를 보고합니다. |

예를 들어 `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`는 연속된 `--mode` 값들을 수집하고 첫 번째 다른 토큰에서 멈춥니다. 각 성공적인 반복은 슬라이스 내에서 전진해야 합니다. 유효하지 않은 위치이거나 진전이 없는 일치는 `Failed`를 생성합니다.

최대 한 번의 출현을 읽으려면 `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`를 사용하십시오. 플래그가 없으면 결과에 `Maybe.None`과 원래 위치가 포함됩니다. 플래그는 있지만 값이 누락된 경우 두 콤비네이터 모두 해당 오류를 보고합니다.

## 4. 오류 모델 {#4-the-error-model}

인자 파싱이 실패하면 `App.try_run`은 `ParseError`를 반환합니다. `message()`를 사용해 요약을 차용하고 `diagnostics()`를 사용해 정렬된 힌트 슬라이스를 차용하십시오. 각 힌트는 `to_text()`로 자신을 렌더링할 수 있습니다. 오류 종류는 `exit_code()`를 통해 종료 상태를 결정합니다. 예를 들어 알 수 없는 플래그는 숫자 코드가 2인 `ExitCode.Usage`에 매핑됩니다.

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

## 5. 계층화된 모듈 {#5-layered-modules}

필요한 것만 가져오고 싶을 때 프레임워크는 각 구성 요소를 `core.cli`의 하위 모듈로 노출합니다.

| 모듈 | 용도 |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | `FromArg`, `ValueEnum`, `ArgKind` 프로토콜 |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | 콤비네이터 기반 argv 파서 (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | 적응형 도움말 렌더러 (`core.term.style` 사용) |
| `core.cli.builder`      | 플루언트 `AppBuilder.new(…)` 체인 |
| `core.cli.runtime`      | `App` 런타임 + `HandlerContext` 디스패처 |
| `core.cli.derive`       | `@command` 파생 메타데이터 지원 |
| `core.cli.completion`   | 셸 자동 완성 스크립트 생성 (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | `man(1)` 형식 렌더러 |
| `core.cli.config`       | XDG 스타일 설정 파일 해석 |
| `core.cli.frontmatter`  | 라이브러리 CLI용 `//! ---` TOML 하위 집합 메타데이터 블록 파서 |
| `core.cli.permissions`  | 거친 입자(coarse-grained)의 `Permission` / `PermissionPolicy` 명령 검사 |
| `core.cli.repl`         | 대화형 REPL 호스트 |
| `core.cli.plugin`       | 명시적 `PluginManifest` / `PluginRegistry` 모델 |
| `core.cli.json_schema`  | 임의의 `CommandSpec`에 대한 JSON-schema 내보내기 |
| `core.cli.refinement`   | 정제 타입 기반 인자 검증기 (`Int { self > 0 }` 등) |
| `core.cli.testing`      | `@test` 모드 파서, 퍼징 및 스냅샷 헬퍼 |

## 6. 종료 코드 규율 {#6-exit-code-discipline}

Verum CLI는 BSD `sysexits.h` 계열을 따릅니다. `ExitCode`는 다음 정규 목록을 제공합니다.

| 배리언트 | 코드 | 사용 시점 |
|---|---:|---|
| `Ok` | 0 | 성공 |
| `GenericError` | 1 | 일반 오류 |
| `Usage` | 2 | 잘못된 argv / 파싱 오류 |
| `DataErr` | 65 | 유효하지 않은 입력 데이터 |
| `NoInput` | 66 | 입력 파일을 읽을 수 없음 |
| `NoUser` | 67 | 수신자를 알 수 없음 |
| `NoHost` | 68 | 호스트를 알 수 없음 |
| `Unavailable` | 69 | 서비스 사용 불가 |
| `Software` | 70 | 내부 소프트웨어 오류 |
| `OsErr` | 71 | OS 수준 오류 |
| `CantCreate` | 73 | 출력을 생성할 수 없음 |
| `IoErr` | 74 | 일반 I/O 실패 |
| `TempFail` | 75 | 일시적 실패 (다시 시도) |
| `NoPerm` | 77 | 권한 거부됨 |
| `ConfigErr` | 78 | 설정 오류 |
| `SigInt` | 130 | 중단됨 (Ctrl-C) |
| `SigTerm` | 143 | 종료됨 |
| `Custom(Int)` | *n* | 위 목록에 이름이 없는 임의의 코드 |

`ExitCode`는 단방향으로만 변환됩니다. `code(&self) -> Int`는 POSIX 숫자를 제공합니다(`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). `from_raw`는 없으므로 열거형에 없는 숫자로 종료하려면 `env.exit(n)`을 직접 호출하십시오.

## 7. 권한 통합 {#7-permissions-integration}

`core.cli.permissions`는 거친 입자의 `Permission` 역량(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), `PermissionPolicy` 컨테이너(`unrestricted()`, `empty()`, `grant(...)`, `allows(...)`) 및 `check_command(&spec, &required, &policy)`를 정의합니다.

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command`는 첫 번째 누락된 권한 이름을 담은 `Result.Err(ParseError)`를 반환합니다. 거부 결과를 프로세스 종료 코드로 직접 매핑하는 애플리케이션은 `ExitCode.NoPerm`(`77`)을 사용합니다. CLI가 강제하는 `--allow=<scope>[=<targets>]` 및 `--deny-all` 스크립트 샌드박싱에 대해서는 [스크립트 모드 권한](../getting-started/script-mode.md)를 참고하십시오.

## 8. 테스트 {#8-testing}

`core.cli.testing`은 프로세스 내 argv 파싱, 퍼징 및 스냅샷 헬퍼(`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`)를 제공합니다.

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

렌더링된 도움말, 자동 완성 또는 매뉴얼 페이지 출력을 예상 문자열과 비교하려면 `snapshot_help(&spec, &expected)` 또는 `snapshot_text(&actual, &expected, &label)`을 사용하십시오.

## 9. 플러그인 탐색 {#9-plugin-discovery}

표준 라이브러리는 자신만의 명령 표면을 조립하는 애플리케이션을 위해 명시적 플러그인 레지스트리를 제공합니다.

`core.cli.plugin`은 플러그인을 찾는 대신 모델링합니다. `PluginManifest.new(name, version)`과 `install`로 등록하고 `count`로 개수를 조회하며 `CommandSpec`에 `attach_to`로 연결하는 `PluginRegistry`를 제공합니다. `PATH`에 실제로 존재하는 항목을 열거하는 기능은 포함되지 않습니다 — `discover()`는 없으며 레지스트리는 호출자가 채웁니다.

## 10. 참고 항목 {#10-see-also}

- [스크립트 모드](../getting-started/script-mode.md) — 내부적으로 `core.cli`를 사용하는 Verum의 셔뱅(shebang) 친화적 단일 파일 모드.
- [`core.term`](./term.md) — `core.cli.help` 렌더링의 기반이 되는 터미널 스타일링.
- [쿡북: CLI 도구 만들기](../cookbook/cli-tool.md) — 완전한 동작 예제.
