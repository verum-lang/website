---
sidebar_position: 30
title: "core.cli — 선언형 CLI 프레임워크"
description: "Verum 방식으로 커맨드라인 도구를 구축합니다: 타입이 지정된 인자 프로토콜(FromArg / ValueEnum), 플루언트 AppBuilder, 콤비네이터 기반 파서, 구조화된 진단, sysexits 규격 종료 코드, 셸 자동 완성, 매뉴얼 페이지, JSON 스키마, 설정 해석, 오염 추적(taint tracking), REPL 호스트 및 SAT/구조적 문법 검증을 제공합니다."
status: partial
status_detail: "core-tests/cli의 하위 모듈 스위트(builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types 및 verify) 전반에서 인터프리터 적합성 테스트가 통과합니다. 레코드 타입의 @command 파생은 __cli_spec_for_<TypeName>을 생성하는 반면 합 타입 하위 명령과 ConfigSource.FileSource 디스크 로딩은 아직 구현되지 않았습니다. 사용자 정의 함수 포인터를 App.register에 전달하면 현재 모듈 간 동기 호출 가능 바운드 검사에 걸리며(core.cli.example.build_demo_app 같은 아카이브 정의 핸들러는 정상적으로 디스패치됨), 네이티브 AOT 동등성은 별도로 추적됩니다."
slug: "/ko/docs/stdlib/cli"
locale: "ko"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — 선언형 CLI 프레임워크 {#core-cli-declarative-cli-framework}

**계층:** Ring 5 (`domain`) · **마운트:** `mount core.cli.*;` 또는 `mount core.cli.prelude.*;`

`core.cli`는 커맨드라인 인터페이스를 구축하기 위한 Verum의 표준 라이브러리 툴킷입니다.
CLI를 값 타입의 `CommandSpec` 트리 — 인자, 플래그, 하위 명령, 관계형 그룹, 정제(refinement),
환경 변수 폴백 및 사용 예제 — 로 모델링하며, 이를 기반으로 파싱, 적응형 도움말 렌더링,
셸 자동 완성, `man(1)` 페이지, JSON 스키마 내보내기, REPL 디스패치 및 정적 문법 검증을
모두 단일 정의에서 도출합니다.

타입이 지정된 명세, 자동 생성된 도움말/완성/매뉴얼 페이지 및 문법 검증의 이점이 필요한
다중 플래그 또는 하위 명령 기반 도구를 구축할 때는 `core.cli`를 선택하십시오. 위치 인자
`args()`만 검사하거나 외부 프로세스만 실행하는 경량 단일 파일 자동화 스크립트의 경우에는
[`core.shell.script`](./shell.md#script)를 권장합니다.

### API 스타일 선택하기 {#choosing-an-api-style}

| 접근 방식 | 모듈 / 기능 | 적합한 용도 |
|---|---|---|
| **플루언트 `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | 전체 도움말, 자동 완성, 매뉴얼 페이지, JSON 스키마를 갖춘 프로덕션 다중 하위 명령 CLI |
| **레코드 타입의 `@command` 파생** | `core.cli.derive` (`__cli_spec_for_<Type>`) | 타입이 지정된 플래그/인자 레코드에서 `CommandSpec` 직접 생성 |
| **콤비네이터 파서** | `core.cli.parser` | 사용자 정의 인자 문법 또는 `App` 디스패치 없이 플래그 파싱 임베딩 |
| **경량 셸 스크립트** | [`core.shell.script`](./shell.md#script) | `args()`를 읽고 도구를 호출하는 단일 파일 DevOps/자동화 스크립트 |

## 빠른 시작 {#quick-start}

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

    // 선택 사항: 명세의 기계 판독 가능 JSON 설명을 내보냅니다.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // argv를 파싱하고 ParseOutcome 접근자를 통해 캡처된 값을 검사합니다.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // 또는 App을 통해 디스패치합니다(독립 실행 바이너리에서는 app.run_or_exit() 사용).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## 모듈 구조 {#module-layout}

`mount core.cli.*;`는 핵심 명세, 프로토콜, 오류, 파서, 도움말, 빌더 및 런타임 심볼(`CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`)을 재내보내기합니다.

`mount core.cli.prelude.*;`는 일상적인 스크립트 작성에 필요한 부분집합(`DeprecationNote`, `ParseOutcome`, `parse_argv` 제외)을 큐레이션된 스크립트 프렐류드로 제공합니다.

| 하위 모듈 | 주요 표면 |
| --- | --- |
| `core.cli.prelude` | 명세, 타입, 오류, 빌더, 런타임 및 도움말의 큐레이션된 재내보내기 |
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
| `core.cli.manpage` | `Section`, `render` (groff/troff `man(1)`–`man(8)` 방출기) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (`//! ---` 및 `// /// script` 메타데이터) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, 생성자, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | 실행 가능한 CLI 명세 및 디스패치 예제 |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## 멘탈 모델과 진입점 인자 {#mental-model-and-entry-point-arguments}

CLI 프로그램은 `CommandSpec` 노드의 트리입니다. 각 명령은 위치 인자(`ArgSpec`), 이름 지정 옵션(`FlagSpec`), 자식 하위 명령(`CommandSpec`), 관계형 플래그 그룹(`ArgGroup`), 사용 예제(`Example`), 설정(`CommandSettings`) 및 핸들러 참조(`HandlerRef`)를 선언합니다.

### `main`에서 인자 읽기 {#reading-arguments-in-main}

인터프리터와 네이티브 macOS 실행 파일에서 `fn main()`은 `core.base.env.args()`를 읽을 수 있으며, 그 첫 번째 요소(`args[0]`)는 프로그램 이름입니다.

두 대상 모두에서 `fn main(args: List<Text>) -> Int`는 사용자 인자들의 소유된 리스트를 순서대로 전달받으며, 첫 번째 사용자 인자는 `args[0]`입니다. 인자를 전달하지 않으면 빈 리스트가 되고, 빈 문자열도 하나의 인자로 계산되며, 반환된 `Int`는 프로세스 종료 코드를 설정합니다.

네이티브 macOS 실행 파일은 `main(args)`를 호출하기 전에 유효하지 않은 UTF-8을 거부합니다. 네이티브 Windows 빌드는 시작 코드가 인자 리스트를 제공하지 않으므로 `fn main(args: List<Text>) -> Int` 시그니처를 거부합니다 — Windows에서는 `fn main()`을 사용하십시오.

## 명세 모델 (`core.cli.spec`) {#specification-model-core-cli-spec}

### 핵심 기술자와 인자 수(arity) {#core-descriptors-and-arity}

| 타입 | 생성자 / 배리언트 | 목적 |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | 값 타입의 루트 또는 하위 명령 기술자 |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | 위치 인자 명세 |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + 수정자 `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | 이름 지정 `--long` / `-s` 옵션 기술자 |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; 헬퍼 `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | 인자 또는 플래그가 소비하는 argv 토큰 수 |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | 플래그 긴 이름 집합에 대한 이름 지정 관계 제약 |
| `GroupKind` | `Exclusive` (최대 하나), `Required` (정확히 하나), `RequiredAll` (모두 필수), `OptionalAll` (모두 또는 없음) | 관계 제약 의미론 |
| `Example` | `Example.new(command, description)` | 도움말과 매뉴얼 페이지에 렌더링되는 사용 예제 |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | 명령에 대한 지원 중단 메타데이터 |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | `HandlerRegistry`가 해석하는 심볼릭 핸들러 참조 |
| `RefinementHandle` | 사람이 읽을 수 있는 술어 `expression`과 선택적 `lower`/`upper` 힌트 보유 | 명세 필드를 도움말 출력 및 `core.cli.refinement`와 연결 |

### 설정 및 정책 열거형 {#settings-and-policy-enums}

| 타입 | 배리언트 / 필드 | 역할 |
| --- | --- | --- |
| `CommandSettings` | 비공개/내부 파서 및 도움말 플래그(`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style` 등; `CommandSettings.default()`를 통해 생성) | 명령별 파서 및 도움말 동작(`Default`가 표준 설정 제공; `spec.vr` 레코드/열거형 타입은 `Clone` 파생) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | ANSI 스타일링 정책 |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | 진단 출력 형식 |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | 하위 명령 구분자 스타일 |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | 최상위 명령 트리 관례 |
| `InteractivePolicy` | `Never`, `OnTty` (기본값), `Always` | 필수 슬롯이 비어 있을 때의 대화형 폴백 정책 |
| `CompletionSource` | `NoCompletion` (기본값), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | 셸 자동 완성 생성기를 위한 값 제안 소스 |

## 빌더 API (`core.cli.builder`) 및 런타임 (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder`, `FlagBuilder`는 `CommandSpec`, `ArgSpec`, `FlagSpec` 값을 플루언트 방식으로 구성합니다. `AppBuilder.new(name, about)`은 명령 이름과 한 줄 설명을 함께 받으며, `FlagBuilder.switch`와 `FlagBuilder.value`는 생성 시점에 스위치 인자 수와 값 보유 인자 수를 선택합니다.

| 빌더 | 체이닝 가능 메서드 | 최종화 |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### `App`과 `HandlerContext`로 디스패치하기 {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)`은 빈 `HandlerRegistry`와 기본 `HelpStyle`로 `CommandSpec`을 감쌉니다:

- `.register(name: Text, h: CliHandler) -> App`은 `CliHandler`(`fn(&HandlerContext) -> ExitCode`)를 `HandlerRef.NamedHandler(name)`에 바인딩합니다.
- `.with_help_style(style: HelpStyle) -> App`은 도움말 렌더링(`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`)을 재정의합니다.
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>`는 `argv`(`argv[0]`은 바이너리 이름)를 파싱하고, `--help`/`-h`와 `--version`/`-V`를 단락 처리하며, 매칭된 명령 경로에서 제공되지 않은 플래그에 `env_fallback` 값을 적용하고, 검증을 실행한 뒤, 프로세스를 종료하지 않고 매칭된 핸들러를 디스패치합니다.
- `.run_or_exit() -> !`는 `core.base.env.args()`를 읽고 `try_run`을 실행하며 오류를 stderr에 렌더링한 뒤 `core.base.env.exit(...)`를 호출합니다.
- `dispatch(spec, handler) -> !`는 루트 명세가 `HandlerRef.NamedHandler("root")`를 바인딩하는 단일 명령 스크립트용 최상위 편의 헬퍼입니다.

핸들러 내부에서 `HandlerContext`는 다음을 제공합니다:

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | 캡처된 플래그 레코드를 대여(`CapturedFlag`는 `values(&self) -> &List<Text>`와 `occurrences(&self) -> Int`를 노출; `CapturedArg`는 `values(&self) -> &List<Text>`를 노출) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `occurrences > 0`일 때 `true` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | `long`에 대해 첫 번째로 캡처된 값 |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | 위치 인자 `name`에 대해 첫 번째로 캡처된 값 |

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

// 테스트 모드: 프로세스를 종료하지 않고 인위적인 argv를 파싱합니다.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// 명세에 대한 JSON-schema 내보내기 (`render` 또는 `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)`는 필수 인자 수(`Arity.Exact(1)`)를 갖는 플래그를 생성합니다. `ArgGroup.exclusive(...)` 그룹의 선택적 멤버를 포함하여 값 보유 플래그를 `argv`에서 생략할 수 있어야 하는 경우 `.arity(Arity.optional())`를 호출하십시오.

## 선언형 API — `@command` 파생 매크로 {#declarative-api-command-derive}

:::caution{title="선언형 애트리뷰트 로어링(lowering) 상태"}
`@command`는 컴파일러의 `DeriveCommand` 패스에서 **레코드 타입**에 대해 연결되어 `__cli_spec_for_<TypeName>() -> CommandSpec` 팩토리를 생성합니다. 합 타입(sum-type) 서브커맨드 열거형과 `fn main`에 직접 전달하는 사용자 정의 `Args` 매개변수는 아직 연결되지 않았습니다. 전체 서브커맨드 트리와 사용자 정의 디스패치에는 `AppBuilder`로 명세를 구축하고 `&HandlerContext`를 받는 핸들러를 등록하십시오.
:::

`core.cli.derive`는 `core/cli/derive_example.vr`에 시연된 애트리뷰트 구문을 대상으로 하는
로어링 헬퍼(`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`)를 정의합니다:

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

## 파싱 규칙 및 콤비네이터 (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>`는 `argv[0]`을 바이너리 이름으로 소비하고 GNU-getopt 스타일 옵션을 파싱합니다:

- 긴 옵션: `--flag value`, `--flag=value` (첫 번째 `=`만 이름과 값을 구분하므로 `--mode=λ=x`는 `λ=x`, `--mode=`는 `""`를 산출), `.negatable()`로 표시된 플래그에 대한 `--no-flag`.
- 짧은 옵션: `-f value`, `-fvalue` (붙여 쓴 값), 그리고 묶음 스위치 `-abc` (각각 `Exactly(0)` 인자 수).
- 내장 단락 처리: `--help` / `-h` (`disable_help_flag`가 설정되지 않은 경우) 및 `--version` / `-V` (`disable_version_flag`가 설정되지 않은 경우).
- 구분자(sentinel): `--`는 옵션 파싱을 종료하고(이후 토큰은 `ParseOutcome`에 캡처되어 `trailing(&self) -> &List<Text>`로 읽을 수 있으며, `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool`, `version_requested(&self) -> Bool`도 함께 제공됨), 단독 `-`는 위치 인자로 취급하며, `allow_negative_numbers`가 활성화되면 `-1`도 위치 인자로 취급합니다.

### 콤비네이터 표면 {#combinator-surface}

`Parser<A>`는 인덱스 `at`(`main(args)`의 경우 `0`, `env.args()`에서 `argv[0]`을 건너뛸 경우 `1`)에서 시작하는 대여 슬라이스 `tokens: &[Text]` 위에서 동작합니다:

| `ParseStep<A>` 배리언트 | 의미 |
| --- | --- |
| `Matched { value, next }` | 성공; 인덱스 `next`(`tokens.len()`과 같을 수 있음)에서 파싱 계속 |
| `Mismatch(error)` | `at`에서 입력 거부; 다른 콤비네이터가 `at`에서 시도 가능 |
| `Failed(error)` | 확정 파싱 오류(예: 일치하는 긴 플래그의 값 누락 또는 범위 초과 인덱스) |

내장 콤비네이터: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>`, `many<A, P>(inner: P) -> ManyParser<A, P>`. `many`의 각 반복은 반드시 `next > cursor`만큼 전진해야 하며, 전진 없는 일치는 `ParseStep.Failed`를 반환합니다. `ParserTransformer` (`ParserTransformer.new(name)`)는 변환기 기술자 형태를 정의합니다.

## 타입 지정 인자 프로토콜 (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| 프로토콜 / 타입 | 계약 |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` 및 기본 `fn arg_kind() -> ArgKind`. 내장 구현: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | 고정 문자열 알파벳: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | 플레이스홀더 및 자동 완성 힌트 열거형(`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`), `placeholder(&self) -> Text` 및 `tag(&self) -> Text` 제공. |

## 오류 모델 및 종료 코드 (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError`(`Display` 및 `Debug` 구현)는 `ParseErrorKind`, 선택적 `field` 및 `value`, `message(&self) -> &Text`를 통한 사람용 요약, 정렬된 `diagnostics(&self) -> &[ParseDiagnostic]` 힌트(`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, 각각 `to_text()` 구현), 그리고 `exit_code(&self) -> ExitCode`를 보유합니다. 알 수 없는 플래그와 알 수 없는 하위 명령에는 Levenshtein 기반 유사 제안 힌트가 자동으로 부착됩니다.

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

### `ExitCode` (`sysexits.h` 준거) {#exitcode-sysexits-h-alignment}

`ExitCode`(`Display` 및 `Debug` 구현)는 `ExitCode.code(&self) -> Int`를 통해 각 배리언트를 POSIX 종료 상태로 매핑합니다. 편의 헬퍼 `ExitCode.ok()`, `ExitCode.usage()`, `ExitCode.fail()` 역시 `Ok`, `Usage`, `GenericError`를 생성하며, 임의의 상태 코드는 `ExitCode.Custom(n)`이나 `core.base.env.exit(n)`을 사용합니다.

| 배리언트 | 코드 | 의미 |
| --- | ---: | --- |
| `Ok` | 0 | 성공 |
| `GenericError` | 1 | 일반 오류 |
| `Usage` | 2 | 잘못된 argv 또는 파싱 오류 |
| `DataErr` | 65 | 유효하지 않은 입력 데이터 또는 정제 실패 |
| `NoInput` | 66 | 입력 파일을 읽을 수 없음 |
| `NoUser` | 67 | 수신자를 알 수 없음 |
| `NoHost` | 68 | 호스트를 알 수 없음 |
| `Unavailable` | 69 | 서비스 사용 불가 |
| `Software` | 70 | 내부 소프트웨어 오류 |
| `OsErr` | 71 | OS 수준 오류 |
| `CantCreate` | 73 | 출력을 생성할 수 없음 |
| `IoErr` | 74 | 일반 I/O 실패 |
| `TempFail` | 75 | 일시적 실패(재시도 가능) |
| `NoPerm` | 77 | 권한 거부됨 |
| `ConfigErr` | 78 | 구성 오류 |
| `SigInt` | 130 | 인터럽트됨 (`Ctrl-C`) |
| `SigTerm` | 143 | 종료됨 |
| `Custom(Int)` | *n* | 사용자 지정 종료 코드 |

`ParseErrorKind`는 `to_exit(&self) -> ExitCode` 및 `tag(&self) -> Text`와 함께 13개 배리언트(`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`)를 제공합니다.

## 컨텍스트, 영속 플래그 및 수명 주기 훅 (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| 타입 | API | 목적 |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | 애플리케이션 전역 TTY, 색상 및 식별 메타데이터 |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | 활성 명령 경로에서 캡처된 모든 `persistent` 플래그의 구체화된 스냅샷 |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | 수명 주기 훅 제어 결정(`HookAbort`는 종료 코드 보유) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | 훅 함수 타입 |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | 순서가 지정된 수명 주기 훅 체인(`HookContinue`가 아닌 첫 번째 결과에서 중단) |

## 오염 추적 입력 (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>`는 신뢰할 수 없는 CLI 입력을 `origin: Text` 출처 태그로 감쌉니다(`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). `Tainted<Text>`는 `core.shell.escape.ShellEscape`를 구현하지 않으므로, 위생 처리(sanitize) 전에는 `sh#"..."`에 직접 전달하는 것이 타입 오류로 차단됩니다:

| `Tainted<Text>` 메서드 | 반환 타입 | 동작 |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | `[A-Za-z0-9._/:=-]` 바이트만 허용(셸 메타문자나 공백 불가); 그 외에는 `origin`을 명시한 `Result.Err` 반환 |
| `quote_shell(self)` | `Text` | 문자열을 POSIX 작은따옴표로 감싸고 내부의 `'`를 `'\''`로 이스케이프 |
| `sanitize_filename(self)` | `Result<Text, Text>` | `[A-Za-z0-9._/-]` 바이트만 허용; 다른 문자는 `Result.Err`로 거부 |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## 구성 해석 (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config`는 키별 출처 추적을 유지하면서 우선순위가 정해진 계층 전반에 걸쳐 플래그 값을 해석합니다:

| 타입 | API / 배리언트 | 목적 |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | 해석 계층(`EnvSource`는 `FlagSpec.env_fallback`을 사용하거나 `<prefix><UPPER_LONG>`을 도출) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | 정적 또는 지연 계산되는 설정 파일 경로 |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | 해석된 값에 대한 출처 태그 |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | 우승 소스와 짝을 이룬 값 |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | `config_path`(또는 플래그 긴 이름)로 키 지정된 해석 조회 테이블 |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | `outcome.command_path`를 따라 우선순위 순서대로 소스를 순회 |

:::note{title="FileSource 상태"}
`ConfigSource.FileSource`는 `ConfigResolver` 체인에서 허용되지만, 현재는 디스크 파일을 읽지 않고 `Maybe.None`을 반환합니다. `CliSource`, `EnvSource`, `DefaultSource`는 실제 값을 해석합니다.
:::

## 자동 완성, 매뉴얼 페이지 및 JSON 스키마 {#completions-man-pages-and-json-schema}

### 셸 자동 완성 (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text`는 여섯 가지 대상 셸에 대한 자동 완성 스크립트를 생성합니다: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell`, `Shell.Elvish` (각각 `shell.name() -> Text` 지원).

### 매뉴얼 페이지 (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text`는 `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS`, `AUTHOR` 섹션을 포함하는 groff/troff 문서를 생성합니다. `Section`은 `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7), `SystemAdmin` (8)을 포괄하며 `section.number() -> Int`를 제공합니다.

### JSON 스키마 (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text`는 `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags`(인자 수, 종류, persistent/counter/repeated/negatable 플래그, 정제 및 환경 변수 폴백 포함), `groups`, `subcommands`, `hidden`을 포함하는 보기 좋게 포맷팅된 JSON을 생성합니다. `render_compact(&spec) -> Text`는 한 줄 요약 객체를 방출합니다.

## 인라인 스크립트 프론트매터 (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>`는 선택적 `#!` 셔뱅 뒤의 메타데이터 블록을 추출하며, `//! ---` ... `//! ---` 블록과 `// /// script` ... `// ///` 블록을 모두 지원합니다.

| 타입 | 필드 / 배리언트 | 비고 |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` 또는 `verum`), `requires_cogs: List<Text>` (`requires-cogs` 또는 `dependencies`), `extras: Map<Text, Text>`; 생성자 `Frontmatter.empty()` | 평면 키/값 및 문자열 배열 부분집합(범용 TOML 파서가 아님) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; 메서드 `to_text(&self) -> Text` | `Display`, `Debug`, `PartialEq`, `Eq`를 구현함. 마커 누락, 잘못된 행 또는 중복 키 발견 시 반환 |

## 대화형 REPL 호스트 (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl`은 애플리케이션의 `CommandSpec`과 핸들러 레지스트리를 재사용하여 모든 `App`을 줄 단위 대화형 셸로 전환합니다:

| 항목 | 시그니처 / 배리언트 | 목적 |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)` 및 게터 `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | 세션 구성(기본값: 프롬프트 `"<app_name>> "`, 이력 활성화 및 상한 `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | 세션 내 이력 버퍼 |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | 원시 입력 줄의 분류 |
| `classify` | `fn(line: &Text) -> LineAction` | `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h`를 인식하거나 토큰화된 argv를 전달 |
| `tokenise` | `fn(line: &Text) -> List<Text>` | `"..."` 큰따옴표 구간을 유지하면서 공백 토큰을 분리 |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | stdin 줄을 읽고 `app.try_run`으로 디스패치하며 마지막 핸들러 `ExitCode`를 반환 |

## 정제 검증 (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement`는 `RefinementHandle` 메타데이터를 런타임 검증기(`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`)와 연결합니다:

| 항목 | 시그니처 | 동작 |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | 필드/플래그 이름을 런타임 술어 함수에 매핑 |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | 정제가 존재할 때 `field_name`을 조회하고 실패를 `ParseError.refinement_failed`로 매핑(등록된 술어가 없으면 통과) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | 정수 파싱 및 닫힌 구간 `[lo, hi]` 검사 |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | 부동소수점 파싱 및 닫힌 구간 `[lo, hi]` 검사 |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | `[min_len, max_len]` 내의 `v.len()` 검사 |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | `values` 내 정확한 멤버십 검사 |

## 정적 문법 검증 (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli`는 독립형 명제 DPLL SAT 솔버로 뒷받침되는 두 가지 상호 보완적인 명령 트리 검증 계층을 제공합니다. 모든 검사는 `VerificationReport`를 반환하며, `is_clean(&self) -> Bool`은 `Severity.Error` 발견 여부를 보고하고, `to_text(&self) -> Text`는 `error [tool > stage]: group 'one' references unknown flag '--missing'`과 같은 경로를 렌더링합니다.

### 구조적 검증 (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport`는 루트와 모든 하위 명령을 선언 순서대로 순회하며 다음을 검사합니다:

- 하나의 명령 내 중복 긴 플래그 이름 없음.
- 하나의 명령 내 중복 짧은 플래그 문자 없음.
- 모든 `ArgGroup` 멤버가 기존 긴 플래그를 가리킴.
- 필수 플래그가 다른 필수 플래그와 직접 `conflicts_with` 관계가 아님.

타입: `Severity` (`Error`, `Warning`, `Info`), `Finding` (게터 `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### 명제 SAT 솔버 (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

`BoolFormula`는 피연산자(`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`)를 소유합니다. 평가기는 `&BoolFormula`를 대여하므로 동일한 수식 트리에 반복적으로 질의할 수 있습니다. 부분 할당 하에서 `evaluate(&formula, &assignment) -> EvalResult`는 결과를 결정하는 데 필요한 피연산자가 미할당 상태이면 `EvalResult.Unknown`을 반환합니다.

| 그룹 | 함수 |
| --- | --- |
| 생성자 | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| 기수 헬퍼 | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| 풀이 및 검사 | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### 제약 일관성 (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify`는 필수 플래그, `ArgGroup` 제약, `requires` 함의 및 `conflicts_with` 배타성을 명제 수식으로 인코딩하고 명령 트리 전반에서 선택된 `Property` 배리언트를 검사합니다:

| 항목 | 의미 |
| --- | --- |
| `Property.CoherentGrammar` | 최소 하나의 유효한 호출이 모든 플래그 및 그룹 제약을 만족함 |
| `Property.MutexCoverage` | 모든 `GroupKind.Exclusive` 그룹이 멤버 쌍의 동시 활성화를 금지함 |
| `Property.RequiredReachable` | 모든 필수 플래그가 최소 하나의 유효한 호출에서 참이 될 수 있음 |
| `Property.RequiredNoConflict` | 전이적 `requires` / `conflicts_with` 체인이 필수 플래그를 공동으로 불만족 가능하게 만들지 않음 |
| `all_properties()` | 네 가지 속성을 모두 담은 `List<Property>` 반환 |
| `verify_smt(&cmd, &properties)` | 명령 트리 전반에서 요청된 SAT 검사를 실행 |
| `verify_smt_all(&cmd)` | 네 가지 속성을 모두 실행 |
| `verify_full(&cmd, &properties)` | 구조적 `verify(&cmd)`에 이어 `verify_smt(&cmd, &properties)`를 합성 실행 |

macOS에서는 깊이 중첩된 검증 클라이언트의 네이티브 실행이 보고서를 반환하기 전에 종료될 수 있으므로, 대규모 중첩 트리를 검증할 때는 인터프리터에서 검증 스위트를 실행하십시오.

## 권한 통합 (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions`는 개략적 `Permission` 권한(`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, 각각 `.name() -> Text` 제공), `PermissionPolicy` 컨테이너(`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`), 그리고 `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`를 정의합니다:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command`는 첫 번째 누락된 권한 이름을 담은 `Result.Err(ParseError)`를 반환하며, 거부를 프로세스 종료 코드로 직접 매핑하는 애플리케이션은 `ExitCode.NoPerm` (`77`)을 사용합니다. CLI가 강제하는 `--allow=<scope>[=<targets>]` 및 `--deny-all` 스크립트 샌드박싱은 [스크립트 모드 권한](../getting-started/script-mode.md)을 참조하십시오.

## 플러그인 레지스트리 및 외부 하위 명령 (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin`은 두 가지 명시적 메커니즘을 제공합니다:

- **프로세스 내 플러그인 매니페스트:** `PluginManifest.new(name, version)`은 플러그인 메타데이터와 기여된 `CommandSpec` 하위 명령을 보유하며, `PluginRegistry.new()`, `.install(manifest)`, `.count()`, `.attach_to(&mut root_spec)`은 이러한 하위 명령을 루트 명세에 병합합니다. 자동 cog 또는 파일 시스템 `discover()`는 없습니다.
- **외부 하위 명령 경로 조회:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>`는 `$PATH`(Unix에서는 `:`, Windows에서는 `;`)를 분할하고 `<dir>/<app_name>-<subcmd>` 형식을 구성합니다. 현재는 디스크의 파일 존재 여부나 실행 권한을 확인하지 않고 `$PATH`에서 구성된 첫 번째 비어 있지 않은 후보 경로를 반환하므로, 호출자는 스폰하기 전에 `core.io.fs`로 반환된 경로를 확인해야 합니다.

## 테스트 헬퍼 (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing`은 프로세스 내 argv 파싱, 퍼징 및 스냅샷 비교(`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`)를 제공합니다:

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

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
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
| `core.cli.runtime` (`prelude`, `example` 포함) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## 함께 보기 {#see-also}

- [스크립트 모드](../getting-started/script-mode.md) — 프론트매터 권한을 갖춘 셔뱅 호환 단일 파일 스크립트.
- [`core.shell`](./shell.md) — 타입 지정 셸 스크립팅, 명령 파이프라인 및 `core.shell.script` 헬퍼.
- [`core.term`](./term.md) — `core.cli.help`의 적응형 출력 기반이 되는 터미널 스타일링.
- [쿡북: CLI 도구 만들기](../cookbook/cli-tool.md) — 종단 간 구현 예제.
