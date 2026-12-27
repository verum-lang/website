---
sidebar_position: 8
title: 크래시 진단
description: Verum 도구 체인이 패닉과 치명적 시그널을 포착하는 방법과 생성되는 구조화된 크래시 보고서를 검사하는 방법을 설명합니다.
locale: "ko"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/ko/docs/tooling/diagnostics"
---

# 크래시 진단 {#crash-diagnostics}

`verum` 바이너리는 프로세스 시작 시 크래시 리포터를 설치합니다. 모든
패닉과 모든 치명적 시그널(Unix의 `SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT`; Windows의 `SetUnhandledExceptionFilter`)은 다음 정보를 담은
구조화된 보고서를 디스크에 생성합니다:

- 사용자가 실행한 명령, 작업 디렉터리(cwd), 그리고 필터링된 프로세스 환경
  뷰(비밀처럼 보이는 키는 마스킹됨);
- 고정된 빌드 신원 — `verum` 버전, git SHA, 빌드 프로필, 타깃 트리플,
  `rustc --version`;
- 파이프라인이 유지 관리하는 RAII **브레드크럼 추적(breadcrumb trail)**을 통한
  오류 발생 컴파일러 단계;
- 바이너리가 DWARF 라인 테이블과 함께 제공될 때 `file:line`으로 해석되는
  Rust 백트레이스([프로필](#debug-info-profile) 참조).

빌드 메타데이터는 리포터를 설치하는 실행 파일에서 가져옵니다. `verum` CLI와
`lsp` 명령은 Git 리비전 및 dirty 상태, 타깃 및 빌드 호스트 트리플, 컴파일러
버전, 빌드 프로필 및 타임스탬프를 포함한 동일한 내장 신원을 사용합니다. Git
메타데이터가 없는 소스 아카이브는 리비전과 dirty 상태를 `unknown`으로 보고합니다.

보고서는 `~/.verum/crashes/` 아래에 서로 쌍을 이루는 `.log`(사람용) 및
`.json`(스키마 버전 관리) 파일로 저장됩니다. 리포터는 기본적으로 최근
50개를 유지하고 오래된 보고서는 순환 삭제합니다.

`verum diagnose` 하위 명령은 보고서 저장소를 다루는 사용자 인터페이스입니다
— 목록 조회(list), 보기(show), 정제(sanitise), 번들 생성(bundle), 제출(submit).

## 빠른 시작 {#quick-start}

`core.diagnostics`의 `Location`과 스레드 메타데이터로 구조화된 `PanicReport`를 조립하고 포맷된 `file:line:column` 컨텍스트를 확인해 보겠습니다:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## 보고서 레이아웃 {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← 사람이 읽을 수 있는 형식
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← 구조화된 형식 (schema v1)
```

파일 이름은 시간순으로 정렬됩니다(파일 시스템 이식성을 위해 `:` 대신 `-`를
사용한 ISO-8601 날짜).

### `.log` 예제 {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### `.json` 예제 {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## 브레드크럼 {#breadcrumbs}

파이프라인은 주요 단계를 RAII 브레드크럼으로 계측합니다 — 이는 크래시로
이어진 단계 이름과 단계별 세부 정보의 추적 기록입니다. 일반적인 단계는
다음과 같습니다:

| 단계 | 시점 |
|---|---|
| `compiler.run_native_compilation` | AOT 빌드 드라이버 |
| `compiler.phase.stdlib_loading` | 내장 stdlib |
| `compiler.phase.project_modules` | 형제 모듈 |
| `compiler.phase.load_source` / `.parse` | 프론트엔드 |
| `compiler.phase.type_check` | 타입 추론 |
| `compiler.phase.verify` | 정제 / SMT |
| `compiler.phase.cbgr_analysis` | CBGR(권한 기반 세대 참조) 계층 분석 |
| `compiler.phase.ffi_validation` | FFI 경계 검사 |
| `compiler.phase.rayon_fence` | LLVM 전 rayon 워커 대기 |
| `compiler.phase.generate_native` | LLVM 코드 생성 |
| `compiler.codegen.vbc_to_llvm` | 내부 VBC(Verum 바이트코드) → LLVM 로워링 |
| `compiler.phase.interpret` | Tier 0 (VBC 인터프리터) |

`verum_compiler` / `verum_vbc`를 임베딩하는 서드파티 코드는
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (Rust 컴파일러 크레이트 API)에서 스코프 가드를
획득하여 자체 브레드크럼을 푸시할 수 있습니다. 가드는 스코프를 벗어날 때
자동으로 pop되므로, 브레드크럼이 주변 작업보다 오래 남을 수 없습니다.

추적 기록은 크기가 제한되어 있으며(64개 항목), 오류가 발생한 스레드의 TLS에
접근할 수 없을 때도 시그널 핸들러가 이를 포함할 수 있도록 스레드 간 스냅샷으로
미러링됩니다.

## 민감 데이터 {#sensitive-data}

리포터는 수집 대상에 대해 보수적으로 동작합니다:

- `argv`, `cwd` 및 브레드크럼 세부 정보는 디스크상 보고서에 **원본 그대로
  보존**됩니다. 이는 빌드를 실행한 개발자를 위한 것이며, 보고서는 로컬에
  저장되고 외부로 업로드되지 않습니다.
- 환경 변수는 필터링됩니다. `VERUM_*`, `RUST*`, `CARGO*` 및 엄선된
  허용 목록(`HOME`, `USER`, `LANG`, `TERM`, `TMPDIR`, `LLVM_*` 등)만
  남습니다. 이름에 `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`,
  `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` 또는 `PASSPHRASE`가 포함된
  변수는 허용 목록에 있더라도 `<redacted>`로 대체됩니다.

보고서를 외부에 공유할 때는 `--scrub-paths`를 사용하여 출력에서 `$HOME`을
`~`로, 현재 사용자 이름을 `<user>`로 치환하십시오. 디스크상의 원본은
수정되지 않습니다.

## `verum diagnose` 명령 {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

`~/.verum/crashes/`의 최근 보고서를 최신순으로 나열하며, 각 항목에 대한
한 줄 요약(종류, 메시지, 빌드, 마지막으로 알려진 단계)을 표시합니다.

```bash
verum diagnose list                # 최근 20개
verum diagnose list --limit 50     # 범위 확대
```

### `show` {#show}

전체 보고서를 stdout에 출력합니다. 기본값은 가장 최근 보고서입니다.

```bash
verum diagnose show                                # 최신 .log
verum diagnose show path/to/report.log
verum diagnose show --json                         # 구조화된 형식
verum diagnose show --scrub-paths                  # 공유 가능한 안전한 출력
```

### `bundle` {#bundle}

최근 보고서(`.log` 및 `.json` 모두)를 이슈에 첨부하기 적합한 단일
`.tar.gz` 파일로 묶습니다. 아카이브 내부의 README에 업로드 위치가 안내됩니다.

```bash
verum diagnose bundle                              # 최근 5개 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # 아카이브 내 모든 파일 정제
```

`--scrub-paths`는 번들에 포함된 각 파일을 다시 기록하며, `~/.verum/crashes`
아래의 원본은 그대로 유지됩니다.

### `submit` {#submit}

`gh` CLI를 통해 새 GitHub 이슈를 엽니다. 업로드 전에 경로는 항상 정제되며,
사용자가 수동으로 첨부할 수 있도록 `.tar.gz` 경로가 출력됩니다(`gh` CLI는
이슈 생성 시점에 파일 첨부를 지원하지 않습니다).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # gh 호출 명령 출력
```

`gh auth login`이 필요합니다.

### `env` {#env}

리포터가 설치 시점에 캡처한 빌드/호스트 환경 스냅샷을 출력합니다 — 크래시
없이도 "내가 어떤 `verum`을 실행 중인가"를 진단할 때 유용합니다.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

`~/.verum/crashes/`의 모든 보고서를 삭제합니다.

```bash
verum diagnose clean          # 확인 프롬프트 표시
verum diagnose clean --yes    # 확인 없이 실행
```

## 디버그 정보 프로필 {#debug-info-profile}

기본 `[profile.release]`는 바이너리 크기와 런타임 안정성을 위해 스트립(strip)된
상태로 유지됩니다(릴리스 빌드에 DWARF를 유지하면 macOS에서 LLVM 패스 등록
경합이 다시 발생합니다 — 아래 참고 참조). 별도의 전용 프로필은 크래시 보고서
백트레이스가 `file:line`으로 해석되도록 라인 테이블을 유지합니다:

```bash
cargo build --profile release-debug-tables --bin verum
```

이 명령은 `target/release-debug-tables/verum`과 함께 바이너리 옆에 외부
`.dSYM`(macOS) 또는 `.dwp`(Linux) 번들을 생성합니다. 주 바이너리 크기는
변하지 않으며, 추가 데이터는 번들에 저장되어 `backtrace` 크레이트가 프레임을
해석할 때 자동으로 참조합니다.

보고된 버그를 분류(triage)하는 사용자에게는 debug-tables 빌드를 배포하고,
프로덕션 경로에서는 기본 `release` 빌드를 유지하십시오. `[profile.release]`에
`debug = "line-tables-only"`를 **절대** 합치지 마십시오 — 추가된 DWARF 방출
패스가 rayon 워커 웨이크 경로와 경합하는 지연 초기화(lazy-init) 표면을 넓혀
`phase_generate_native` 코드 생성 단계에서 약 70%의 SIGSEGV 발생률이 다시
나타납니다.

## 자체 패닉 훅 체이닝 {#chaining-your-own-panic-hook}

`crash.install`은 이전에 설정되어 있던 모든 훅에 체이닝됩니다. 크래시
보고서와 함께 사용자 정의 패닉 메트릭이 필요한 경우, 먼저 자체 훅을
설치한 다음 `verum_error.crash.install(...)`을 호출하십시오 — 크래시
리포터는 자체 작업을 수행하기 전에 이전에 설치된 훅으로 먼저 제어를
넘깁니다.

Verum CLI 자체는 기본적으로 `verum_error.panic_handler`의 기본
`PanicLogger`를 설치하지 **않습니다**. 벤치마크 결과 추가 훅이 코드 생성
경합 경로에서 릴리스 빌드를 측정 가능할 정도로 불안정하게 만드는 것으로
확인되었습니다. 크래시 리포터가 생성하는 구조화된 보고서에는 이미
`PanicLogger`가 기록하는 모든 내용에 더해 브레드크럼 추적과 환경 스냅샷이
포함되어 있습니다.

## 시그널 안전성 주의 사항 {#signal-safety-caveats}

리포터는 엄격한 비동기 시그널 안전(async-signal-safe)이 아니라 최선 노력
(best-effort) 방식입니다. 동작 방식은 다음과 같습니다:

- 스택 오버플로도 핸들러에 도달할 수 있도록 대체 시그널 스택(`sigaltstack`)에
  설치됩니다;
- 설치 시점에 보고서 디렉터리를 미리 생성합니다;
- 시그널 경로에서 프레임을 캡처하기 위해 `backtrace` 크레이트를 사용합니다
  (실용적인 선택 — 엄격히 시그널 안전하지는 않지만 개발자 도구에서는
  실제로 잘 작동합니다);
- `ulimit -c`가 허용하는 경우 커널이 코어 덤프를 생성할 수 있도록 보고서를
  기록한 뒤 원래 시그널을 다시 발생(re-raise)시킵니다.

치명적 결함으로 인해 전역 할당자가 오염(poisoned)된 경우 JSON 쓰기가
실패할 수 있으며 짧은 stderr 알림만 남을 수 있습니다. 해당 알림에도
보고서 ID가 포함되므로 후속 실행에서 두 이벤트를 연관 지을 수 있습니다.

## 설정 {#configuration}

위의 모든 동작은 `verum_error.crash.CrashReporterConfig`로 제어됩니다:

| 필드 | 기본값 | 제어 대상 |
|---|---|---|
| `app_name` | `"verum"` | 다섯 곳에 표시되는 브랜드 문자열 그대로입니다: `=== {Titlecased} crash report ===` 로그 헤더(첫 글자가 자동으로 대문자화됨), 사람용 보고서의 `Build: {app_name} {ver} (...)` 줄, JSON 엔벨로프 `environment` 블록의 `app_name` 필드, `{app_name}: internal compiler error...` stderr 접두사, 그리고 크래시 후 표시되는 `` run `{app_name} diagnose bundle` `` 안내 문구입니다. 임베더는 이 값을 재정의하여 모든 표면을 한 번에 리브랜딩할 수 있습니다. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | `EnvSnapshot.verum_version`(스키마 안정성을 위해 이 이름 유지)에 미러링되고 사람용 보고서의 Build 줄에 렌더링됩니다. |
| `build` | `BuildIdentity::default()` | 임베딩 실행 파일의 프로필, 타깃, 빌드 호스트, 컴파일러 버전, Git 리비전, dirty 상태 및 타임스탬프입니다. 지정되지 않은 필드는 `not supplied`로 표시되며, CLI는 자체 내장 신원을 전달합니다. |
| `report_dir` | `None` | 설정하지 않으면 `default_report_dir()`를 사용합니다: `HOME`(또는 `USERPROFILE`)이 해석되면 `~/.verum/crashes/`, 그렇지 않으면 `$TMPDIR/verum-crashes`입니다 — 헤드리스 CI 컨테이너는 두 번째 경로를 사용합니다. 시그널 핸들러가 생성하지 않도록 설치 시점에 디렉터리를 만듭니다. |
| `retention` | `50` | 쓰기가 성공할 때마다 오래된 보고서를 순환 삭제합니다 — 로테이터는 mtime 기준으로 가장 오래된 것부터 삭제합니다. |
| `capture_backtrace` | `true` | 사용자가 환경 변수를 설정하지 않았더라도 심볼라이저가 프레임을 캡처할 수 있도록 `RUST_BACKTRACE=1`을 강제 설정합니다. |
| `install_signal_handlers` | `true` | Unix: `sigaltstack`을 통한 대체 시그널 스택의 `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT`. Windows: `SetUnhandledExceptionFilter`. 호스트 프로세스가 자체 핸들러를 소유하는 경우 `false`로 설정합니다. |
| `redact_sensitive_env` | `true` | `true`일 때 이름이 `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE`(대소문자 구분 없는 부분 문자열)와 일치하는 환경 변수는 허용 목록을 통과하더라도 `<redacted>`로 렌더링됩니다. 원본 환경이 필요한 개발 환경에서만 `false`로 설정하십시오. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | 크래시 시 "Please file an issue at:" 줄 아래에 그대로 렌더링됩니다. 임베더는 이를 자체 트래커 URL로 지정할 수 있습니다. |

컴파일러를 임베딩하는 다운스트림 도구는 크래시 화면이 사용자를 올바른 버그
트래커로 안내하도록 자체에 맞는 `app_name` + `issue_tracker_url`로 설치해야
합니다. `app_name`은 로그 헤더, 빌드 줄, JSON 엔벨로프, stderr 브랜딩,
`diagnose bundle` 안내 등 모든 사용자 대면 렌더링 표면에 전파되므로, 단 한 번의
재정의로 렌더링 코드를 전혀 건드리지 않고 전체 리포터를 리브랜딩할 수
있습니다:

실제로 임베더는 `CrashReporterConfig`를 생성하고, `app_name` 및
`issue_tracker_url`을 자체 식별자로 설정한 뒤, `build`를 통해 내장된
`BuildIdentity`를 제공하고 `verum_error.crash.install(cfg)`를 호출합니다.
오류 처리 라이브러리는 자체 컴파일이나 런타임 환경 변수에서 애플리케이션의
신원을 유추하지 않습니다.

헤더는 첫 글자를 대문자화하므로 `myapp`은 `Myapp`으로 렌더링됩니다.
소문자 도구 이름이라는 셸 관례에 맞춰 stderr 접두사와 `diagnose bundle`
안내에서는 소문자 `app_name`이 그대로 사용됩니다.

## 렌더링 설정 옵션 {#render-configuration-knobs}

`verum_diagnostics::Renderer`를 직접 구동하는 임베더는 `RenderConfig`를 통해
출력 형태를 제어합니다. 문서화된 모든 필드는 소비자가 실제로 준수합니다
(동작하지 않는 형식적 옵션은 없습니다):

| 필드 | 기본값 | 제어 대상 |
|---|---|---|
| `colors` | `true` | 심각도 / 스팬 주변의 ANSI 이스케이프 코드. |
| `context_lines` | `2` | 레이블이 붙은 줄 위아래로 표시되는 줄 수. |
| `show_line_numbers` | `true` | `false`일 때 다운스트림 파서의 파이프 정렬이 일관되게 유지되도록 거터(gutter)를 동일한 너비의 공백으로 채웁니다. |
| `max_line_width` | `120` | 소스 줄 렌더링 길이를 제한합니다. 상한을 초과하는 줄은 말줄임표 접미사와 함께 렌더링됩니다(UTF-8 안전한 문자 수 슬라이싱). `0`은 자르기를 비활성화합니다. 축소된(minified) 소스 워크로드에서 진단 크기를 제한합니다. |
| `show_source` | `true` | 파일 스니펫 블록의 마스터 스위치입니다. |
| `show_suggestions` | `true` | 인라인 수정 제안(fix-it)을 토글합니다. |
| `show_doc_urls` | `true` | `verum-lang.org/errors/<code>` URL 바닥글을 토글합니다. |
| `unicode_output` | `true` | 박스 그리기 및 화살표 글리프 대 ASCII 폴백. |
| `terminal_width` | `80` | `Renderer::terminal_width()`를 통한 읽기 미러입니다. 렌더러 자체는 소프트 래핑을 수행하지 않으며(터미널이 자동으로 처리), 외부 컴포저(JSON-RPC로 프레이밍하는 LSP 서버, CI 프리티 프린터)가 구성된 값을 조회할 수 있도록 노출됩니다. |
| `relative_paths` | `false` | `true`일 때 파일 스니펫 헤더가 절대 경로에서 CWD 접두사를 제거합니다. 실패 시(CWD 조회 오류, 다른 파일 시스템 마운트, 경로가 CWD의 하위가 아님) 원래 경로로 폴백합니다. |

## 관련 항목 {#see-also}

- **[레퍼런스 → CLI 명령 — `verum diagnose`](/ko/docs/reference/cli-commands#verum-diagnose)** — 전체 플래그 레퍼런스.
- **[가이드 → 문제 해결](/ko/docs/guides/troubleshooting)** — 자주 발생하는 오류 해결 방법.
- **[커뮤니티 → 기여하기](/ko/docs/community/contributing)** — 컴파일러 버그 보고 방법.
