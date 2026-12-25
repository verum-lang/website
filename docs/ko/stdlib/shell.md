---
sidebar_position: 26
title: "core.shell — 타입 안전 셸 스크립팅"
description: "Verum의 셸 스크립팅 프레임워크 — sh#\"...\" 태그 리터럴, 타입 지정 Pipeline / Transducer, GitCmd / DockerCmd DSL, CBGR(권한 기반 세대 참조) 관리 파일 디스크립터, 권한 타입이 지정된 셸 컨텍스트."
status: regression-only
slug: "/ko/docs/stdlib/shell"
locale: "ko"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — 타입 안전 셸 스크립팅 {#core-shell-typed-shell-scripting}

`core.shell`은 Verum의 셸 스크립팅 프레임워크입니다. `bash` / `zsh` / `fish`의 실용적 대안인 동시에 시스템 작업에 Verum 특유의 타입 규율을 더합니다: 모든 명령은 타입이 지정된 `ShellResult`이고, 모든 파일 디스크립터는 CBGR(권한 기반 세대 참조)로 관리되는 리소스이며, 모든 권한은 타입이 지정된 캐퍼빌리티이고, 모든 외부 명령은 테스트를 위해 `MockLayer`를 허용합니다.

이 프레임워크는 Verum을 시스템 언어로 구별 짓는 검증 보장을 훼손하지 않으면서 셸 수준 스크립트(`bash` 대체 작업)를 목표로 합니다. 20줄짜리 `core.shell` 스크립트도 일반적인 셸 인체공학적 편의성과 함께 정제 타입, 캐퍼빌리티 규율 및 정형 검증 선택 적용을 누릴 수 있습니다.

## 1. 단일 임포트 표면 {#1-single-import-surface}

```verum
mount core.shell.*;
```

이 한 줄의 마운트 구문만으로 호출자는 다음 기능에 접근할 수 있습니다:

- `sh#"..."` — 태그 리터럴 셸 디스패치(파서 수준)
- `sh()` / `sh_check()` / `run()` — 함수 수준 실행기
- `Executor` — 타임아웃 / 재시도 / 취소 인식 명령 실행기
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — 동시성
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — 스트리밍
- `Pipeline<A,B>` — 유창한 파이프라인용 타입 지정 빌더
- `Transducer<A,B>` — 합성 가능한 스트림 연산자
- `GitCmd` / `DockerCmd` — 타입 지정 명령 DSL
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — 내장 유틸리티
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — CBGR(권한 기반 세대 참조) 관리 리소스
- `ShellContext` / `PermissionSet` / `MockLayer` — DI 프리미티브
- `Escaper` / `ShellEscape` / `ShellRaw` — 이스케이프 프로토콜
- `ShellResult` / `ShellError` — 반환 / 오류 타입

## 2. 세 가지 실행기 함수 {#2-the-three-executor-functions}

| 함수 | 반환 타입 | 동작 |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | 셸 텍스트를 실행하고 stdout, stderr 및 종료 상태를 캡처합니다. 디스패치 오류가 발생하면 종료 코드 255인 결과를 생성합니다. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | 셸 텍스트를 실행하고 디스패치 오류를 호출자에게 반환합니다. 완료된 자식 프로세스는 자신의 종료 상태를 유지합니다. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | 인자 목록 `List<Text>`를 프로그램에 직접 전달하고 그 출력을 캡처합니다. |

완료된 프로세스를 확인하려면 `result.code()`, `result.stdout()`, `result.stderr()`를 사용하십시오. `result.ok()`를 호출하면 실패 종료를 명령, 상태 및 stderr이 포함된 `ShellError.NonZeroExit`로 변환합니다.

### 명령 재시도 {#retrying-a-command}

`Executor.new().sh(&command).await`와 `Executor.new().run(&program, args).await`는 0이 아닌 종료를 포함해 완료된 자식 프로세스의 상태를 반환합니다. 해당 종료를 `ShellError.NonZeroExit`로 처리하려면 `with_retry(policy)`를 구성하십시오. 다른 시도가 가능한 경우 조건자(predicate)가 해당 오류를 전달받습니다. 첫 번째 디스패치도 제한 횟수에 포함됩니다. 이후 시도가 성공하면 해당 시도의 출력을 반환합니다. 재시도가 거부되거나 소진되면 마지막 오류를 반환합니다.

`with_timeout(duration)`은 시도와 백오프 전체에 단일 데드라인을 적용합니다. `with_cancel(token)`은 호출자로부터의 취소도 수락합니다. 둘 다 재시도 대기 지연을 중단시킬 수 있습니다. 실행 중인 명령이 취소되면 실행기는 자식 프로세스를 중지하고 `ShellError.Cancelled`를 반환합니다.

다른 모듈의 호출자는 `ShellError` 배리언트를 생성하거나 `match`에서 해당 이름의 필드를 바인딩할 수 있습니다. 모든 배리언트는 공개 `command: Text` 필드로 관련 명령을 식별합니다.

| 배리언트 | 기타 공개 필드 |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### 파일시스템 글로빙 {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)`은 명시된 기준 디렉터리 아래에서 일치하는 `PathBuf` 값들을 정렬하여 반환합니다. `glob`, `glob_files` 및 `glob_dirs`는 프로세스의 작업 디렉터리를 사용하며 점(`.`)으로 시작하는 이름은 제외합니다. `glob_with_hidden`을 사용하면 호출자가 숨김 파일도 포함할 수 있습니다. `glob_files`는 일반 파일을, `glob_dirs`는 디렉터리를 선택합니다. 링크는 대상의 종류와 일치할 수 있습니다. 순회는 실제 디렉터리에만 진입하며 상위 디렉터리로의 링크를 포함해 링크를 통한 하강 탐색은 건너뜁니다. 유효하지 않은 패턴은 `ShellError.SpawnFailed`를 반환합니다.

`*`는 하나의 경로 구성 요소 내에서만 일치합니다. 후행 `**`는 구분자를 포함해 남은 전체 경로를 소비할 수 있습니다. `**/file`에서 접두사는 0개 이상의 완전한 디렉터리 구성 요소와 일치합니다. 이 패턴은 `file` 및 `src/file`과 일치하고 `profile`은 제외합니다. `?` 와일드카드는 1바이트와 일치합니다.

## 3. 태그 리터럴 셸 디스패치 {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."`는 즉시 실행하지 않고 `ShellCommand` 값을 생성합니다. 실행하려면 `.run().await` 또는 `.run_check().await?`를 호출하십시오. 모든 `${expr}` 보간은 `Escaper` / `ShellEscape`를 통해 자동으로 이스케이프되므로 삽입된 값이 단일 안전 셸 토큰으로 유지됩니다. 신뢰할 수 있는 셸 문법을 의도적으로 이어 붙일 때만 `unsafe` 블록 내부에서 `$unsafe{expr}`를 사용하십시오.

## 4. 타입 지정 파이프라인 + 트랜스듀서 {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()`은 `Pipeline<Text, Text>`를 반환하며, 이 파이프라인의 명령 단계들은 셸 파이프(`|`)로 연결되고 라인 단계들(`with_filter`, `with_map`, `with_take`, `with_drop`, `with_transducer`)은 캡처된 stdout에 대해 선언된 순서대로 실행됩니다. `core.base.iterator.Transducer<A, B>`는 `B`에 대한 리듀서(reducer)를 `A`에 대한 리듀서로 변환합니다. 각 호출은 자체 누적기(accumulator) 타입을 선택합니다.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)`는 입력 순서대로 리스트를 소비합니다. 항등 변환은 각 항목을 싱크(sink)로 전달합니다. `ReduceResult.Reduced(acc)`를 반환하면 다음 항목 전에 중단됩니다. 빈 리스트는 싱크를 호출하지 않고 초기 누적기를 반환합니다.

초기 정수부터 항목 수를 세려면 싱크로 `counter`를 전달하십시오.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)`은 항목을 해제하고 `ReduceResult.Continue(())`를 반환합니다. 동기 리듀서는 입력 타입에 대한 동기 정리(cleanup)를 요구합니다.

상태를 유지하는 폴드(fold)를 위해서는 연산과 호출자의 상태를 `transduce_stateful(inputs, operation, &mut state, initial, sink)`에 별도로 전달하십시오. 연산은 첫 번째 항목을 처리하기 전에 싱크와 가변 상태를 한 번 전달받습니다. 반환된 리듀서는 항목을 순서대로 처리하고 `Reduced`에서 중단합니다. `StatefulTransducer.new(initial_state, operation)`는 저장을 위해 둘을 짝지어 줍니다. 값으로 둘 다 회수하여 폴드 후 상태를 검사하려면 `let (mut state, operation) = stage.into_parts();`를 사용하십시오. 누적기가 참조를 보유하는 경우, 결과가 사용되는 동안 해당 참조 대상이 살아 있어야 합니다.

## 5. 타입 지정 명령 DSL — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd`와 `DockerCmd`는 유창한 빌더가 아니라 레코드 배리언트를 가진 합 타입입니다: 하위 명령을 지정하고 필드를 채우는 방식으로 사용합니다. 또한 직접 실행하지 않으며, `render()`가 따옴표 처리된 명령 텍스트를 생성하고 `sh`가 이를 실행합니다. 두 타입 모두 `.run()`이 없으며, `GitCmd.log()` / `DockerCmd.build(..)` 같은 생성자도 없습니다.

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // a FIELD, not a `.build_arg` step
};
let img = sh(&build.render()).await.ok()?;
```

이 DSL의 핵심 가치는 렌더링(RENDERING)에 있습니다: 모든 필드가 호스트의 따옴표 규칙을 거치므로(`render_for(flav)`는 다른 `ShellFlavour`를 선택), 공백이나 따옴표가 포함된 브랜치 이름이나 태그라도 인자 밖으로 탈출할 수 없습니다.
각 배리언트 필드는 타입이 지정된 플래그나 피연산자에 매핑되므로 오타가 컴파일 타임 오류로 드러납니다.

## 6. CBGR(권한 기반 세대 참조) 관리 리소스 {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock`, `SharedFd`는 OS 핸들을 소유하며 `defer` 의식 없이도 드롭 시(`close`, `unlink`, 권고 잠금 해제) 자동으로 해제합니다.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // exclusive lock held for the lifetime of `lock`
    do_critical_work();
}  // lock released here, automatically
```

## 7. 셸 권한 {#7-shell-permissions}

`PermissionSet`은 프로그램 실행, 경로 읽기 및 쓰기, 호스트 접속, 환경 변수 접근에 대한 개별 규칙을 보유합니다. `PermissionSet.deny_all()`로 정책을 생성한 뒤 필요한 각 캐퍼빌리티를 활성화하십시오. 각 `with_*` 메서드는 해당 캐퍼빌리티의 허용 목록을 교체합니다. 빈 리스트는 해당 캐퍼빌리티에 대한 모든 요청을 거부합니다.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

정책을 `ShellContext.with_permissions`에 전달하십시오. 명령 실행기는 프로그램을 생성하기 전에 검사하고 검사에 실패하면 `ShellError.PermissionDenied`를 반환합니다. 프로그램 규칙은 정확한 명령 또는 그 기본 이름(basename)을 허용합니다. 환경 변수 규칙은 전체 변수 이름과 일치해야 합니다.

경로 규칙에는 `with_fs_read`와 `with_fs_write`를 사용하십시오. 두 검사는 어휘적 정규화(lexical normalization) 후의 절대 경로를 비교합니다. 리터럴 디렉터리는 그 하위 항목들을 포괄합니다. `/project/out/*.log`와 같은 글롭 패턴은 일치하는 경로를 선택합니다. 호출자가 경로를 사용할 때 파일시스템에 의해 심볼릭 링크가 해석됩니다.

정확한 호스트, 와일드카드 도메인 및 IPv4 또는 IPv6 네트워크에는 `with_net`을 사용하십시오. `*.example.invalid:443` 또는 `[::1]:22`처럼 포트를 붙여 규칙을 제한할 수 있습니다. 포트 0을 전달하는 호출자는 호스트 전용 검사를 요청합니다.

`core.shell.permissions.parse_frontmatter`는 `// !@permission(...)` 지시문을 읽어 전체 거부(deny-all) 정책에서 시작해 나열된 허용 권한을 수집합니다. 지시문이 없는 스크립트는 `PermissionSet.unrestricted()`를 받습니다. Tier 0 및 Tier 1 AOT 전반에서 CLI가 강제하는 스크립트 권한을 사용하려면 `// /// script` TOML `permissions = [...]` 프론트매터와 `verum run --allow` / `--deny-all`을 사용하십시오([스크립트 모드](../getting-started/script-mode.md#frontmatter) 참고).

## 8. MockLayer — 테스트 가능한 셸 스크립트 {#8-mocklayer-testable-shell-scripts}

모의(mock) 계층은 `MockResponse` 목록으로 구성되어 정적 생성자를 통해 `ShellContext`에 전달됩니다 — 체이닝 가능한 `.mock(pattern, output)` 빌더는 존재하지 않습니다:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)`와 `MockResponse.failure(pattern, stderr, code)`가 두 가지 생성자입니다. 패턴은 먼저 정확 일치로 검사한 뒤 부분 문자열로 일치 여부를 검사하며, `"*"`는 모든 명령을 포괄하는 와일드카드입니다. `ShellContext.lenient_mock([..])`은 `strict_no_match`가 꺼져 있다는 점을 제외하면 동일하므로, 일치하지 않는 명령은 예외를 발생시키는 대신 실제 셸로 전달됩니다.

:::caution{title="아직 컨텍스트 시스템에 연결되지 않음"}
`provide ShellContext = ctx;`는 아직 `sh()` / `sh_check()`에 도달하지 않습니다. 두 함수 모두 내부적으로(`core/shell/exec.vr`) `ShellContext.default()`를 호출하여 컨텍스트를 해석하므로, 제공된 모의 컨텍스트는 생성된 뒤 무시되고 명령은 여전히 실제로 실행됩니다.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` 역시 자체 주석에서 동일한 내용을 설명하며 바로 그 이유로 `typecheck-pass` 명세로 지정되어 있습니다: 이는 이미 제공되는 생성 표면을 고정할 뿐 아직 제공되지 않은 디스패치를 주장하지는 않습니다.

이 연결이 구현될 때까지는 명시적으로 전달하는 `ShellContext`를 통해 모의 계층을 사용하고, `ShellResult`에서 `.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`를 통해 결과를 읽으십시오.
:::

## 9. 백그라운드 작업 {#9-background-jobs}

실행 중인 비동기 태스크 내부에서 `background(command)` 또는 `background_with_grace(command, grace)`를 호출하십시오. 이 작업은 명령 텍스트의 소유권을 가져오고 즉시 `JobHandle`을 반환합니다. 제출된 명령을 확인하려면 `command()`를, 상태를 확인하려면 `is_finished()`를 사용하십시오.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

`wait()`와 `kill()` 모두 핸들을 소비하고 `JobWait` 퓨처를 반환합니다. 이를 `await`하면 `Result<ShellResult, ShellError>`를 받습니다. 정상 종료는 0이 아닌 종료 코드를 포함한 프로세스 종료 코드와 stdout 및 stderr을 보존합니다. 취소는 요청 시 즉시 효력을 발휘합니다. 실행 중인 프로세스는 런타임이 강제 종료하고 회수(reap)하기 전에 지정된 유예 기간(grace period) 동안 종료할 기회를 얻습니다.

`parallel(commands).await`는 각 명령의 결과를 입력 순서대로 반환합니다. `parallel_bounded(commands, limit).await`는 `limit`가 양수일 때 최대 `limit`개의 명령을 동시에 실행 중으로 유지합니다. 두 함수 모두 완료된 각 프로세스의 종료 상태를 보존합니다.

`fail_fast(commands).await`는 성공한 결과들을 입력 순서대로 반환합니다. 앞선 명령이 아직 실행 중일 때 다른 명령이 실패하면, 그룹은 동료 작업들을 취소하고 정리가 끝날 때까지 기다린 후 처음 관찰된 오류를 반환합니다. 0이 아닌 종료는 원래의 상태와 stderr을 담은 `ShellError.NonZeroExit`를 생성합니다.

`fanout(commands, NurseryErrorBehavior.WaitAll).await`는 너서리(nursery)에서 명령들을 실행하고 입력당 하나의 결과를 반환합니다. 실패로 종료된 명령은 해당 위치에 `ShellError.NonZeroExit`를 기록합니다. 너서리 자체의 태스크 실패는 바깥쪽 `Result`를 통해 보고됩니다.

## 10. 스트리밍 — 유계 라인 리더 {#10-streaming-bounded-line-readers}

활성 `AsyncRuntime` 내부에서 `core.shell.stream.stream_lines_bounded(&command, config).await`를 호출하십시오. 이 함수는 셸 명령을 시작하고 `Result<LineStream, ShellError>`를 반환합니다. 수신기는 stdout 라인을 UTF-8로 산출합니다. 줄 끝 문자는 제거되며 마지막 줄은 EOF에서 끝날 수 있습니다. 유효하지 않은 UTF-8은 해당 명령을 담은 `ShellError.SpawnFailed`를 생성합니다.

`StreamConfig.default()`는 최대 256줄을 버퍼링하고, 한 번에 최대 8192바이트를 읽으며, 줄 끝 문자를 포함해 전체 stdout을 16 MiB로 제한합니다. 버퍼가 가득 차면 생산자가 대기합니다. `StreamConfig.lossy(capacity)`는 버퍼가 가득 찼을 때 가장 오래된 버퍼링된 줄을 버립니다. `StreamConfig.sampled(capacity, interval)`은 첫 번째 줄을 유지한 뒤 `interval` 위치마다 한 줄씩 유지합니다. 용량과 간격은 양수여야 합니다.

`stream.collect().await`는 `LineStream`을 소진하여 `Result<List<Text>, ShellError>`로 모읍니다. 명령의 종료 상태를 얻으려면 `stream.job.wait()`를 await하십시오. `stream_lines(&command)` 비동기 제너레이터는 유계 프리페치(bounded prefetch)를 사용하며 전체 바이트 제한은 없습니다.

### 경로 감시 {#watching-paths}

`core.shell.watch.watch(pattern)`은 현재 디렉터리를 200 ms마다 폴링합니다. 간격을 변경하거나 `WatchFilter`를 구성하려면 `watch_with(pattern, interval, filter)`를 사용하십시오. 기본 글롭과 모든 필터 패턴은 감시 대상 디렉터리에 상대적인 경로와 일치합니다. 글롭에서 구성 요소 사이에는 `/`를 사용하십시오.

`WatchFilter.default()`는 기존 경로를 건너뛰고 100 ms 디바운스(debounce) 윈도우를 사용합니다. `with_initial(true)`는 기존 일치 항목을 `Created`로 보고합니다. `with_pattern(pattern)`은 일치 항목을 추가로 제한합니다. `with_debounce(window)`는 윈도우가 만료되거나 그 이후의 첫 스캔 시점에 순 변경 사항을 게시합니다. 해당 스캔 전에 되돌려진 변경은 이벤트를 생성하지 않습니다. 윈도우가 0이면 변경을 관찰한 스캔 시점에 즉시 게시합니다. 폴링은 1초 해상도로 수정 시각을 비교합니다.

감시자(watcher)는 활성 `AsyncRuntime` 내부에서 시작하십시오. macOS에서 `watch_native(pattern)`은 시작 시점에 일치하는 경로를 구독하기 위해 kqueue를 사용합니다. 네이티브 이름 변경(rename)은 OS가 보고한 경로를 전달합니다. 네이티브 수정 이벤트는 두 타임스탬프 모두에 `Maybe.None`을 전달합니다. 폴링 수정 이벤트는 이전 및 현재 Unix 타임스탬프를 담은 `Maybe.Some`을 전달합니다.

`handle.receiver.recv_fut().await`로 이벤트를 읽습니다. `handle.job.kill()`을 await하면 취소를 요청하고 워커가 중지된 후 `ShellError.Cancelled`를 반환합니다. 워커가 종료되면 이벤트 수신기가 닫힙니다. 등록 또는 파일시스템 오류를 관찰하려면 `handle.job.wait()`를 await하십시오.

Linux 네이티브 백엔드는 inotify를 선택하며 현재 컴파일에 실패합니다. Windows에서 `watch_native`는 폴링 감시자로 폴백하며, 이는 네이티브 Windows 디렉터리 검색 핸들과 파일 정보 쿼리를 기반으로 하는 `core.io.fs.read_dir` 및 `core.io.fs.metadata`를 사용합니다.

## 11. 상호 참조 {#11-cross-references}

- [쿡북 → CLI 도구](../cookbook/cli-tool.md) — `core.shell`로 완전한 CLI 앱 구축하기.
- [쿡북 → 셸 스크립팅](../cookbook/shell-scripting.md) — `core.shell` 레시피.
- [튜토리얼 → CLI 도구](../tutorials/cli-tool.md) — 단계별 안내서.
- [표준 라이브러리 → io](./io.md) — 파일 I/O 기반.
- [표준 라이브러리 → context](./context.md) — `ShellContext`를 위한 DI 메커니즘.
- [언어 → 컨텍스트 시스템](../language/context-system.md) — 기반이 되는 언어 표면.
- [아키텍처 타입 → 캐퍼빌리티](../architecture-types/primitives/capability.md)
  — `PermissionSet`의 아키텍처적 대응 개념.
