---
sidebar_position: 26
title: "core.shell — 타입 안전 셸 스크립팅"
description: "Verum의 타입 안전 셸 스크립팅 프레임워크 — sh#\"...\" ShellCommand 리터럴, 재시도/타임아웃/취소를 지원하는 Executor, Pipeline 및 Transducer 합성, GitCmd/DockerCmd/KubectlCmd DSL, CBGR 관리 FD 및 잠금, 순수 내장 유틸리티, 텍스트 유틸리티, 프롬프트, 진행률, 시그널 및 스크립트 도우미."
status: partial
status_detail: "core.shell.escape(complete) 및 core-tests/shell의 부분(partial) 스위트(command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker 및 dsl.kubectl)에서 인터프리터 적합성 테스트가 통과합니다. executor, jobs, stream 및 나머지 런타임/대화형 하위 모듈은 미검증 상태로 유지되며, 스코프 지정된 ShellContext DI 디스패치가 core.shell.exec, ShellCommand 및 Executor에 연결되어 있습니다."
slug: "/ko/docs/stdlib/shell"
locale: "ko"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — 타입 안전 셸 스크립팅 {#core-shell-typed-shell-scripting}

**계층:** Ring 5 (`domain`) · **마운트:** `mount core.shell.*;`

`core.shell`은 Verum의 셸 스크립팅 프레임워크입니다. 셸의 인체공학적 편의성(`sh#"..."` 태그 리터럴, 파이프라인, 글롭, 파일 감시자, 프롬프트, 시그널 및 프로세스 내 파일/텍스트 내장 유틸리티)에 시스템 언어의 보장(자동 이스케이프 명령 보간, 타입이 지정된 `ShellResult` / `ShellError` 값, 아핀 CBGR 관리 OS 리소스(`ShellFd`, `TempFile`, `FileLock`), 캐퍼빌리티 정책(`PermissionSet`), 그리고 `git`, `docker`, `kubectl`용 타입 지정 명령 DSL)을 결합합니다.

프로세스와 파일을 조율하는 자동화, 빌드, 배포, DevOps 스크립트에는 `core.shell`을 선택하십시오. 복잡한 플래그/하위 명령 인자 인터페이스를 설계할 때는 [`core.cli`](./cli.md)를, 호스트 Verum 애플리케이션 내부에 런타임 스크립트 인터프리터를 내장할 때는 [`core.script`](./script.md)를 선택하십시오.

### 셸 인터페이스 선택하기 {#choosing-a-shell-interface}

| 인터페이스 | 예제 | 적합한 용도 |
|---|---|---|
| **`sh#"..."` 태그 리터럴** | `sh#"rg ${pat} src".run_check().await?` | 셸 인젝션 자동 이스케이프가 적용된 간결한 명령 실행 |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | 명시적 취소 및 종료 상태 검사가 필요한 직접 프로세스 실행 |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | 재시도, 백오프, 타임아웃이 필요한 불안정한 네트워크/CI 단계 |
| **`Pipeline` + 트랜스듀서** | `pipeline(...).pipe(...).run()` | 다단계 명령과 인프로세스 라인 변환의 결합 실행 |
| **타입 지정 DSL (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | 잘못된 인자를 조기에 거부하는 정제 입력 (`GitUrl`, `DockerImage`, `KubeName`) |
| **순수 내장 유틸리티** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | 외부 바이너리를 실행하지 않는 크로스 플랫폼 파일/경로 작업 |

## 빠른 시작 {#quick-start}

### 순수 명령 이스케이프 및 텍스트 유틸리티 (프로세스 스폰 없이 실행 가능) {#pure-shell-helpers}

외부 프로세스를 전혀 스폰하지 않고 프로세스 내에서 안전하게 따옴표 처리된 명령을 구성하고 줄을 필터링/중복 제거합니다:

```verum
mount core.shell.command.ShellCommand;
mount core.shell.escape.{ShellFlavour, shell_join_for};
mount core.shell.text_utils.{grep, sort_unique};

fn main() {
    let args: List<Text> = ["rg".clone(), "--fixed-strings".clone(), "hello world".clone()];
    let joined = shell_join_for(&args, ShellFlavour.Posix);
    assert_eq(joined, "rg --fixed-strings 'hello world'");

    let cmd = ShellCommand.new("echo ok".clone());
    assert_eq(*cmd.as_text(), "echo ok");

    let lines: List<Text> = ["ok:2".clone(), "skip".clone(), "ok:1".clone(), "ok:2".clone()];
    let matched = grep(&"ok:", &lines);
    let sorted = sort_unique(&matched);
    assert_eq(sorted.len(), 2);
    assert_eq(sorted[0], "ok:1");
    assert_eq(sorted[1], "ok:2");
}
```

### 외부 명령 및 글롭 실행 (`async`) {#async-shell-commands}

```verum
mount core.shell.*;

async fn main() -> Result<(), ShellError> {
    let status: ShellResult = git(GitCmd.Status { short: true, porcelain: true }).await?;
    let branch: ShellResult = status.ok()?;
    if !branch.is_empty() {
        print(f"Working tree changes:\n{branch.stdout()}");
    }

    let files = glob_files(&"src/**/*.vr")?;
    let count = f"{files.len()}";
    let cmd_res: ShellResult = sh#"echo Found ${count} Verum sources".run_check().await?;
    let summary: ShellResult = cmd_res.ok()?;
    print(f"{summary.text()}\n");
    Result.Ok(())
}
```

## 모듈 구조 {#module-layout}

`mount core.shell.*;`는 모든 하위 모듈의 주요 API 표면을 다시 내보냅니다:

| 하위 모듈 | 주요 내보내기 |
| --- | --- |
| `core.shell.command` | `ShellCommand` (`sh#"..."` 리터럴의 값 타입) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (`core.shell.*`에서 재내보내기됨); `ExitStatus`와 `ShellLinesIter`는 `core.shell.result`에서 직접 마운트하십시오 |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (`core.base.iterator`의 `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` 포함) |
| `core.shell.jobs` | `JobHandle`, `JobWait`, `background`, `background_with_grace`, `wait_all`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout` |
| `core.shell.stream` | `OverflowPolicy`, `StreamConfig`, `LineStream`, `stream_lines`, `stream_lines_bounded` |
| `core.shell.resources` | `ShellFd`, `TempFile`, `FileLock`, `LockKind`, `SharedFd` |
| `core.shell.builtins` | `cp`, `mv`, `rm`, `rm_rf`, `mkdir`, `mkdir_p`, `cat`, `cat_bytes`, `write`, `write_str`, `append`, `path_exists`, `is_file`, `is_dir`, `which`, `command_exists`, `temp_dir`, `temp_file` |
| `core.shell.glob` | `glob`, `glob_with_hidden`, `glob_in`, `glob_files`, `glob_dirs` |
| `core.shell.watch` | `WatchEvent`, `WatchFilter`, `WatchHandle`, `watch`, `watch_with`, `watch_native` |
| `core.shell.interactive` | `input`, `input_opt`, `input_default`, `input_required`, `input_validated`, `password`, `confirm`, `confirm_default_yes`, `select`, `multi_select` |
| `core.shell.progress` | `Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop` |
| `core.shell.signal` | `SignalGuard`, `trap`, `on_interrupt`, `on_terminate`, `cleanup_on_exit`, `with_trap`, `with_interrupt_trap`, `with_signal_ignored` |
| `core.shell.text_utils` | `grep`, `grep_i`, `grep_v`, `grep_re`, `grep_capture`, `sed_replace`, `sed_replace_re`, `sed_each_line`, `awk_field`, `awk_field_sep`, `sort`, `uniq`, `sort_unique`, `Counts`, `wc`, `column_format`, `t_grep`, `t_sed` |
| `core.shell.verify` | `NonEmpty<T>`, `BoundedText`, `EnvName`, `EnvValue`, `SemVerRef`, `PortNumber`, `HostName`, `DeployConfig`, `S3Bucket` |
| `core.shell.script` | `args`, `arg`, `args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main` |
| `core.shell.dsl.git` | `GitCmd`, `GitUrl`, `GitRefspec`, `GitBranch`, `ForceMode`, `GitLogFormat`, `git` |
| `core.shell.dsl.docker` | `DockerCmd`, `DockerImage`, `DockerTag`, `PortMapping`, `VolumeMount`, `docker` |
| `core.shell.dsl.kubectl` | `KubectlCmd<R>`, `KubeResource`, `Pod`, `Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`, `KubeName`, `KubeNamespace`, `KubeOutput`, `kubectl` |

## 명령 실행 (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### 핵심 실행기 함수 {#core-executor-functions}

표준 디스패처는 스코프 지정 컨텍스트 스택(`current_shell_context()`)에서 활성 `ShellContext`를 해석하며, `*_in` 대응 함수들은 주변 상태를 변경하지 않고 명시적 `&ShellContext`를 받습니다:

| 함수 | 반환 타입 | 동작 |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | `<shell> -c`를 통해 명령 텍스트를 실행하고 stdout, stderr 및 종료 상태를 캡처합니다. 디스패치 오류는 종료 코드 `255`를 가진 합성된 결과를 산출합니다. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | `<shell> -c`를 통해 명령 텍스트를 실행하며 디스패치 오류를 `Result.Err`로 표면화합니다. 완료된 자식 프로세스는 자신의 종료 상태를 유지합니다(0이 아닌 종료를 거부하려면 `.ok()?` 호출). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | 셸 해석 없이 `args: List<Text>`를 전달하는 직접 exec 실행입니다. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | 취소 가능한 셸 실행입니다. `SIGTERM`을 전송하고 `grace: Duration` 이후(`Duration.zero()`이면 기본값 5초) `SIGKILL`을 전송합니다. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | 동일한 유예 시간(grace-window) 종료를 지원하는 취소 가능한 직접 exec 실행입니다. |

### `ShellResult` 및 `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult`는 원시 stdout 및 stderr 바이트를 보존합니다(UTF-8 디코딩은 선택적): `.stdout()`, `.text()`(공백 제거), `.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()`(0이 아닌 종료를 `ShellError.NonZeroExit`로 변환), 그리고 `ShellLinesIter`(그 자체로 `Iterator`와 `IntoIterator`를 모두 구현)를 통한 stdout 줄에 대한 `IntoIterator`를 제공합니다.

모든 `ShellError` 배리언트는 공개 `command: Text` 필드를 노출하며(`.command(&self) -> &Text`로도 읽기 가능) `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`, `Send`를 구현합니다(`NonZeroExit`는 `command`, `status.code()`, `stderr`를 비교합니다):

| `ShellError` 배리언트 | 추가 공개 필드 |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` 및 `sh#"..."` 태그 리터럴 (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."`는 즉시 실행하지 않고 값 시맨틱을 갖는 `ShellCommand`를 생성합니다. 모든 `${expr}` 보간은 `ShellEscape`를 통해 자동으로 이스케이프되므로 보간된 데이터는 하나의 안전한 셸 토큰이 됩니다. 따옴표 없는 원시 삽입(splicing)은 `unsafe` 블록 내부에서 `$unsafe{expr}`을 사용해야 합니다.

| `ShellCommand` 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | 이미 이스케이프된 명령 텍스트를 감쌉니다 |
| `as_text` | `fn(&self) -> &Text` | 진단을 위해 캡처된 명령 텍스트를 대여합니다 |
| `run` | `async fn(&self) -> ShellResult` | 활성 `ShellContext` 아래에서 `sh`를 통해 실행합니다 |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | 명시적 `ShellContext` 아래에서 `sh_in`을 통해 실행합니다 |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | 활성 `ShellContext` 아래에서 `sh_check`를 통해 실행합니다 |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | 명시적 `ShellContext` 아래에서 `sh_check_in`을 통해 실행합니다 |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | `sh_with_cancel`을 통해 실행합니다 |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | `after` 경과 후 5초 유예 시간과 함께 취소합니다 |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | stdout 줄을 산출하는 비동기 제너레이터입니다 |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | 역압력(backpressure)을 인식하는 `LineStream`입니다 |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | 단일 셸 호출 내에서 `self \| other`로 연결합니다 |
| `merge_stderr` | `fn(self) -> ShellCommand` | `2>&1`을 추가합니다 |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | `> path`를 추가합니다(호출자가 `path`를 이스케이프해야 함) |

### `Executor` 및 재시도 (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor`는 불변 빌더(`new`, `with_timeout`, `with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`)입니다. `with_context(ctx: ShellContext)`를 호출하면 명시적 `ShellContext` 재정의가 바인딩되어 `Executor.sh`와 `Executor.run`이 주변 스택을 조회하거나 변경하지 않고 `sh_with_cancel_in` / `run_with_cancel_in`을 통해 디스패치되며, 생략하면 `Executor`는 활성 `ShellContext` 스택을 읽습니다. 재시도 정책이 없으면 `Executor.sh`와 `Executor.run`은 0이 아닌 종료를 포함해 완료된 자식 프로세스의 상태를 반환합니다. `with_retry(policy)`를 사용하면 0이 아닌 종료가 `ShellError.NonZeroExit`로 변환되어 시도 횟수가 남아 있는 동안(`max_attempts`는 최초 시도 포함) `policy.retry_on`에 전달됩니다.

`ShellRetryPolicy` 생성자: `simple(max)`(1초–30초 지수 풀 지터(full-jitter), `PermissionDenied`를 제외한 모든 오류 재시도), `on_exit_codes(max, codes)`(500 ms–15초 지터), `custom(max, backoff, retry_on)`.

`with_timeout(duration)`은 여러 시도와 백오프 지연 전체에 걸쳐 하나의 총 마감 시한을 강제하며, `with_cancel(token)`은 외부 취소를 마감 시한과 합성합니다. 둘 중 하나라도 발동하면 재시도 대기를 중단하고 활성 자식 프로세스를 `ShellError.Cancelled`로 종료합니다.

## 셸 이스케이프 (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape`는 네 가지 셸 방언(dialect)에 걸쳐 셸 인젝션을 방지합니다:

| 타입 / 함수 | 표면 | 역할 |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (Linux/macOS에서는 `Posix`, Windows에서는 `Cmd`) | 대상 셸 따옴표 규칙을 선택합니다 |
| `ShellEscape` | `fn shell_quote(&self, flavour: ShellFlavour) -> Text`를 가진 프로토콜. 내장 구현: `Text`, `Int`, `Bool`, `&T`, `List<T>`(공백 연결), `Maybe<T>`(`None`일 때 `""`), `ShellRaw`. | `sh#"..."` 내 `${expr}`에 필요한 바운드입니다 |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | `$unsafe{...}`를 뒷받침하는 무따옴표 원문 허용 옵션입니다 |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | 방언별 단일 패스 순수 따옴표 처리입니다 |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | 따옴표로 감싼 토큰들을 공백으로 연결합니다 |
| `validate_sh` | `fn(s: &Text) -> Bool` | 짝이 맞는 작은/큰따옴표와 후행 백슬래시를 검사합니다 |

## 타입 지정 파이프라인 및 변환기 (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()`은 (`len(&self) -> Int`가 단계 수를 보고하는) `Pipeline<Text, Text>`를 반환하여 번갈아 나오는 `Command` 단계와 줄 단위 단계(`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`)를 정확한 선언 순서대로 실행합니다. 연속된 `Command` 단계는 셸 파이프로 연결되며, 줄 단위 단계는 선언된 위치에서 실행되어 논블로킹 배압(backpressure) 처리, 조기 종료(broken-pipe) 처리, 취소 지원을 갖추고 변환된 출력을 후속 명령의 stdin으로 스트리밍합니다. 명령으로만 구성된 파이프라인은 직접 실행되며 종료 상태, stderr 및 원시 바이트를 그대로 보존합니다.

파이프라인은 `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)` 또는 `run_with_cancel_in(&ctx, &token, grace)`로 실행하며, 모든 단계에 걸쳐 활성 상태이거나 명시적으로 전달된 `ShellContext` 권한 및 환경 경계를 유지합니다.

`core.shell.transducer`는 `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}` 위에 구축된 셸 지향 팩토리를 제공합니다:

| 범주 | 내보내기 |
| --- | --- |
| 상태 비저장 연산자 | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| 상태 보유 연산자 | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| 합성 | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| 싱크(Sink) | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| 드라이버 | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into`는 `xs`를 순서대로 소비하며, 단계나 싱크가 `ReduceResult.Reduced(acc)`를 반환하면 즉시 중지합니다. 상태 보유 폴드(fold)의 경우 `StatefulTransducer.new(initial_state, operation)`과 `let (mut state, operation) = stage.into_parts();`를 함께 사용하고 `operation`과 `&mut state`를 `transduce_stateful`에 전달하십시오.

## 타입 지정 명령 DSL (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

세 DSL 모두 명령을 검증된 정제 원자(`parse(Text) -> Result<T, ShellError>`), 따옴표 처리 렌더러(`.render() -> Text` / `.render_for(ShellFlavour) -> Text`), 그리고 `sh_check`를 통해 렌더링 및 디스패치하는 일급 비동기 실행기(`git`, `docker`, `kubectl`)를 갖춘 대수적 합 타입으로 모델링합니다.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **검증된 원자 및 열거형:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **`GitCmd` 배리언트:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **실행기:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{GitCmd, GitLogFormat, git};

let log = git(GitCmd.Log {
    format:    GitLogFormat.Oneline,
    max_count: Maybe.Some(20),
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
}).await?.ok()?;
```

### `core.shell.dsl.docker` {#core-shell-dsl-docker}

- **검증된 원자 및 도우미:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **`DockerCmd` 배리언트:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **실행기:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{DockerCmd, DockerImage, docker};
mount core.io.path.PathBuf;

let img = docker(DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],
}).await?.ok()?;
```

### `core.shell.dsl.kubectl` {#core-shell-dsl-kubectl}

`KubectlCmd<R: KubeResource>`는 `KubeResource`를 구현하는 마커 타입으로 명령을 매개변수화합니다:

| 마커 타입 | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **검증된 원자 및 열거형:** `KubeName.parse` (DNS-1123 레이블, ≤ 63자), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **`KubectlCmd<R>` 배리언트:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. `supports_logs()` / `supports_exec()`가 `false`인 리소스 마커에 대해 `Logs` 또는 `Exec`에서 `render`를 호출하면 패닉합니다.
- **실행기:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## 순수 내장 유틸리티 및 파일시스템 유틸리티 (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### 내장 파일 및 PATH 연산 (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

`core.io.fs` 및 `core.base.env` 위의 순수 Verum 구현으로, 서브프로세스를 스폰하지 않으며 균일한 `Result<..., ShellError>` 오류를 반환합니다:

| 그룹 | 함수 |
| --- | --- |
| 복사 / 이동 / 삭제 | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)`(볼륨 간 이동 시 복사+삭제로 폴백), `rm(path)`, `rm_rf(path)`(경로가 이미 없어도 성공) |
| 디렉터리 | `mkdir(path)`, `mkdir_p(path)` |
| 읽기 / 쓰기 | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| 질의 및 PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>`(Windows에서는 `.exe`/`.cmd`/`.bat` 확인), `command_exists(&program)` |
| 임시 파일 도우미 | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### 파일시스템 글로빙 (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)`은 명시된 기본 디렉터리 아래에서 사전순으로 정렬된 `PathBuf` 값들을 반환합니다. `glob`, `glob_files`, `glob_dirs`, `glob_with_hidden`은 프로세스 작업 디렉터리에서 동작합니다. `*`는 하나의 경로 구성 요소 내부에 머물고, `**`는 구분자를 넘나들며, `?`는 구분자가 아닌 한 바이트와 일치하고, `[abc]`/`[!abc]`는 문자 클래스와 일치합니다. 순회는 실제 디렉터리로 진입하며 심볼릭 링크를 통한 하강은 건너뜁니다. 유효하지 않은 패턴은 `ShellError.SpawnFailed`를 반환합니다.

### 경로 감시 (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)`은 200 ms마다 현재 디렉터리를 폴링합니다. `watch_with(pattern, interval, filter)`는 폴링 간격과 `WatchFilter`(`default()`는 100 ms 디바운스로 초기 일치를 건너뜀; `with_initial`, `with_debounce`, `with_pattern`)를 구성합니다. `WatchEvent`에는 네 가지 배리언트가 있습니다: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`, `Deleted { path }`, `Renamed { path }` (모두 `.path()`를 노출).

활성 `AsyncRuntime` 내부에서 감시자를 시작하고 `handle.receiver.recv_fut().await` 또는 `handle.for_each(f).await`로 이벤트를 읽으며 `handle.job.kill().await`로 중지하십시오. macOS에서 `watch_native(pattern)`은 `kqueue`를 사용합니다(초기에 일치하는 경로를 구독하며 `Modified`는 `Maybe.None` 타임스탬프를 전달). Linux에서는 네이티브 inotify 컴파일이 현재 실패하며, Windows에서는 `watch_native`가 폴링으로 폴백합니다.

## 순수 텍스트 유틸리티 (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

`grep`, `sed`, `awk`, `sort`, `uniq`, `wc`를 스폰하는 대신 사용하는 프로세스 내 순수 대안입니다:

| 함수 / 타입 | 시그니처 | 동작 |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | 정확한 부분 문자열, 대소문자 무시 또는 반전된 줄 필터 |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | 정규 표현식 줄 필터 / 일치하는 줄당 첫 번째 일치 항목 추출 |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | 리터럴 또는 정규 표현식 치환 (`$1`, `$2` 역참조 지원) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | 줄별 리터럴 치환 |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | 공백 또는 명시적 구분자로 0-인덱스 필드 추출 (없으면 `""`) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | 사전순 정렬 및 연속 중복 제거 |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; `Clone`, `PartialEq`, `Eq`, `Debug` 구현) | 줄, 단어 및 바이트 수 세기 |
| `column_format` | `(&List<List<Text>>) -> Text` | 자동 너비 공백 패딩 표 포매터 |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | 파이프라인 호환 변환기 래퍼 |

## CBGR 관리 리소스 (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile`, `FileLock`은 드롭 시 OS 핸들을 자동으로 해제하는 `affine` 타입이며, `SharedFd`는 비동기 태스크 간 참조 카운트 기반 공유를 제공합니다.

| 타입 | 주요 API | 드롭 동작 |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | 기반 `File` 디스크립터를 닫습니다 |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | 유지(`persist`)되지 않는 한 핸들을 닫고 파일 링크를 해제(unlink)합니다 |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | 권고적(advisory) 전체 파일 잠금을 해제하고 파일을 닫습니다 |
| `SharedFd` | `new(ShellFd)`, 고유 메서드 `clone(&self) -> SharedFd` (`Clone` 프로토콜 아님), `as_raw()`, `is_unique()` | 마지막 클론이 드롭될 때 디스크립터를 닫습니다 |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // 여기에서 권고적 잠금이 자동으로 해제됩니다
```

## 컨텍스트, 권한 및 `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, 스코프 지정 DI 스택 및 자유 도우미 (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext`는 작업 디렉터리, 추가 환경 변수 재정의, 셸 방언, 셸 바이너리, `PermissionSet`, 선택적 `MockLayer`, `verbose` 및 `dry_run`을 캡슐화합니다:

- **생성자:** `ShellContext.default()`, `ShellContext.for_tests()`(엄격한 빈 모의 객체 + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **체이닝 빌더:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **해석 도우미:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **자유 도우미:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — 각각 `current_shell_context()`를 통해 활성 `ShellContext`를 읽고 프로세스 전역 상태를 변경하지 않은 채 업데이트된 복사본을 파생합니다.

`core.shell.context`는 `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor`(`.with_context(...)`가 설정되지 않은 경우) 및 `cwd` / `cd` / `set_env`가 참조하는 스레드 안전 `Mutex` 보호 스코프 지정 `ShellContext` 스택을 유지합니다:

| 함수 / 타입 | 시그니처 | 동작 |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | 최상위 `ShellContext`의 스냅샷 복제본을 반환하며, 스택이 비어 있으면 `ShellContext.default()`로 폴백합니다 |
| `push_shell_context` | `fn(ctx: ShellContext)` | `ctx`를 활성 `ShellContext`로 푸시합니다 |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | 가장 최근에 푸시된 `ShellContext`를 팝하여 반환합니다(있는 경우) |
| `set_shell_context` | `fn(ctx: ShellContext)` | 활성 스택 최상위 `ShellContext`를 교체합니다(스택이 비어 있으면 푸시) |
| `reset_shell_context` | `fn()` | 설치된 모든 프레임을 지우고 `ShellContext.default()`를 복원합니다 |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | 진입 시 `ctx`를 푸시하고 `Drop` 시 자동으로 팝하는 RAII 가드입니다(또는 `release()`로 조기 해제) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | `ShellContextGuard.enter(ctx)` 내부에서 `body`를 실행하고, 반환 또는 언와인드 시 이전 컨텍스트를 복원합니다 |

프로세스 전역의 주변 스택을 건드리지 않고 태스크별 격리가 필요한 동시 비동기 태스크의 경우, `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}` 또는 `Executor.new().with_context(ctx)`를 사용해 `&ctx`를 명시적으로 전달하십시오.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // 활성 ShellContext 스택에 스코프 지정 RAII 설치:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // 여기에서 이전 ShellContext가 복원됨

    // 명시적 호출별 컨텍스트(태스크 격리, 주변 스택 변경 없음):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // 동기 스코프 지정 도우미:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### 셸 권한 (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet`은 `PermissionKind` 합 타입(`Run`, `FsRead`, `FsWrite`, `Net`, `Env`)과 함께 독립적인 선택적 허용 목록(`run`, `fs_read`, `fs_write`, `net`, `env`)을 보유합니다. `PermissionSet.deny_all()`에서 시작하여 `with_run`, `with_fs_read`, `with_fs_write`, `with_net`, `with_env`로 기능을 활성화하거나 `PermissionSet.unrestricted()`를 사용하십시오.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run`은 정확한 프로그램 경로 또는 그 베이스네임(basename)과 일치하는지 확인합니다.
- `check_fs_read` / `check_fs_write`는 어휘적으로 정규화된 절대 경로를 리터럴 디렉터리(하위 경로 포함) 또는 글롭 패턴과 비교합니다.
- `check_net(host, port)`는 정확한 호스트, 와일드카드 도메인(`*.example.invalid:443`) 및 IPv4/IPv6 CIDR(`[::1]:22`)과 일치하는지 확인하며, 포트 `0`은 호스트 전용 검사를 요청합니다.
- `check_env`는 완전한 변수 이름과 일치하는지 확인합니다.
- `parse_frontmatter(source)`는 `// !@permission(...)` 지시어를 `deny_all()` 기준선 위에 파싱합니다(지시어가 없으면 `unrestricted()` 반환).

### `MockLayer` — 테스트 가능한 셸 스크립트 {#8-mocklayer-testable-shell-scripts}

`MockResponse.success(pattern, stdout)`와 `MockResponse.failure(pattern, stderr, code)`를 사용하여 `MockResponse` 값 목록으로부터 모의 컨텍스트를 구성합니다:

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, MockResponse,
    sh_check, sh_check_in, ShellError,
};

async fn test_deploy_commands() -> Result<(), ShellError> {
    let ctx = ShellContext.mock([
        MockResponse.success("git status", "On branch main\nnothing to commit\n"),
        MockResponse.success("docker ps", ""),
    ]);

    // 명시적 컨텍스트 디스패치(서브프로세스를 스폰하지 않음):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // 또는 중첩된 도우미가 모의 객체를 상속하도록 스코프 지정 주변 스택에 설치:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)`는 엄격 모드(`strict_no_match = true`, 일치하지 않는 명령 시 `ShellError.SpawnFailed` 발생)이며, `MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)`는 일치 항목이 없을 때 통과(fall through)합니다. 매칭은 정확한 명령을 먼저 확인한 다음 부분 문자열 포함, 그다음 `"*"` 와일드카드를 확인합니다. 단위 테스트에서 `mock.dispatch(&cmd)`를 통해 `MockLayer`를 직접 구동할 때는 `mock.recorded_calls()`가 디스패치된 명령들의 로그를 반환합니다.

## 백그라운드 작업 및 스트리밍 (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### 백그라운드 작업 (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

활성 비동기 태스크 내부에서 `background(command)` 또는 `background_with_grace(command, grace)`를 호출하여 `JobHandle`(`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`)을 얻으십시오. `wait()`와 `kill()` 모두 핸들을 소비하며, `JobWait`를 await하면 `Result<ShellResult, ShellError>`가 반환됩니다.

| 오케스트레이터 | 시그니처 | 의미 |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | 입력 순서대로 모든 핸들을 await합니다 |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | 모든 명령을 동시에 실행하며, 오류가 형제 작업을 중단시키지 않습니다 |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | `max_in_flight > 0`일 때 동시 실행 명령 수를 제한합니다 |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | 첫 번째 오류 또는 0이 아닌 종료 시 동료 작업을 취소하며, 첫 번째 오류를 반환하기 전에 정리를 기다립니다 |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | 구조화된 너서리 실행; 0이 아닌 종료는 항목별 `NonZeroExit`로 매핑됩니다 |

### 유계 줄 스트리밍 (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await`는 `LineStream`(`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, 메서드 `collect()` 및 `for_each(f)`)을 반환합니다. `StreamConfig`는 필드를 비공개로 유지하며, `StreamConfig.default()`는 `buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`, `max_memory = 16 MiB`를 설정합니다. 프리셋 `StreamConfig.lossy(cap)`(`DropOldest`) 및 `StreamConfig.sampled(cap, interval)`(`Sample(interval)`)과 `OverflowPolicy.DropNewest` 및 `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)`가 역압력을 제어합니다. `stream_lines(&command)`는 이를 `max_memory = 0`인 비동기 제너레이터로 감쌉니다.

## 대화형 프롬프트, 진행률 및 시그널 (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### 대화형 프롬프트 (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | 프롬프트를 출력하고 한 줄을 읽습니다(`input_opt`는 EOF에서 `Maybe.None` 반환) |
| `input_default` | `(&Text, &Text) -> Text` | 빈 입력 시 `default`를 반환합니다 |
| `input_required` | `(&Text) -> Text` | 비어 있지 않을 때까지 다시 프롬프트합니다 |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | 검증기가 `Result.Ok`를 반환할 때까지 `× <msg>`를 출력하며 다시 프롬프트합니다 |
| `password` | `(&Text) -> Text` | 비밀번호 줄을 읽습니다(플랫폼 에코 비활성화 심이 현재 no-op이므로 터미널 에코 인트린직이 연결될 때까지 입력이 계속 표시됩니다) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]`(기본값 `false`) 또는 `[Y/n]`(기본값 `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | 번호가 매겨진 메뉴 선택(표시는 1부터 시작; `multi_select`는 0-기반 인덱스 반환) |

### 진행률 표시줄 및 스피너 (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, `Drop` 구현): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. 캐리지 리턴을 통해 경과 시간과 예상 남은 시간(ETA)을 렌더링합니다.
- `Spinner` (`@must_consume`, `Drop` 구현): `Spinner.start(label)`은 `SpinnerFrames.dots()`를 사용하여 현재 런타임에서 비동기 애니메이션을 스폰하며, `.stop(message) -> SpinnerStop`은 태스크를 취소하고 줄을 지운 뒤 최종 메시지를 출력하는 `Future`를 반환합니다.

### 시그널 트랩 (`core.shell.signal`) {#signal-traps-core-shell-signal}

| 항목 | 시그니처 | 동작 |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 환경 비포착 프로세스 시그널 핸들러를 설치합니다 |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | `Signal.Int` / `Signal.Term`에 대한 핸들러를 설치합니다 |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | `Int`, `Term`, `Hup`에 `handler`를 등록합니다 |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | `SignalGuard`를 통한 RAII 복원과 함께 스코프 지정 설치를 수행합니다 |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | `body` 실행 중 `sig`를 무시한 뒤 처리를 복원합니다 |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | `release()` 또는 `Drop` 시 이전 OS 처리를 복원합니다 |

포착할 수 없는 시그널(`Signal.Kill` 또는 `Signal.Stop`)을 `trap`이나 `SignalGuard.install`에 전달하면 프로세스 시그널 처리를 변경하지 않고 `Result.Err(SignalError.Uncatchable(sig))`를 반환합니다.

## 정제 타입 스크립트 구성 (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify`는 유효하지 않은 입력을 `ShellError.SpawnFailed`로 거부하는 파싱된 구성 원자를 제공합니다:

| 타입 | 검증 계약 | 접근자 |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — 최소 하나의 원소 필요 | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — `min <= len <= max` 검사; `ShellEscape` 구현 | `as_text()` |
| `EnvName` | `parse(s)` — `^[A-Za-z_][A-Za-z0-9_]*$` 일치 | `as_text()` |
| `EnvValue` | `parse(s)` — 내장 NUL(`\0`) 바이트 거부 | `as_text()` |
| `SemVerRef` | `parse(s)` — 시맨틱 버전 문자열 | `as_text()` |
| `PortNumber` | `parse(n)` — `1..=65535` 범위의 정수 | `as_int()` |
| `HostName` | `parse(s)` — RFC-1123 호스트 이름, ≤ 253자 | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63자 소문자/숫자/점/대시, `..` 금지 | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — `KubeName`, `SemVerRef`, `KubeNamespace`, `.yaml`/`.yml` 경로, `timeout: PortNumber` 결합 | 공개 필드 (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## 스크립트 도우미 (`core.shell.script`) {#script}

`#!/usr/bin/env verum` 독립 실행형 셸 스크립트를 위한 원스톱 유틸리티입니다:

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | 사용자가 제공한 CLI 인자를 반환합니다 (`argv[0]` 제외) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | `n`번째 사용자 인자를 반환합니다 (0-인덱스) |
| `args_count` | `fn() -> Int` | 사용자 인자 개수를 반환합니다 |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | `code`, `0` 또는 `1`로 즉시 종료합니다 |
| `die` | `fn(msg: &Text, code: Int) -> !` | `msg`를 stderr에 출력하고 `code`로 종료합니다 |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | `// !@permission(...)` 프론트매터를 `ShellContext`로 파싱합니다 |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | `path`를 읽고 `bootstrap`을 호출합니다 |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | `Result.Ok(())`면 `0`으로 종료하고, `Result.Err`면 stderr에 `error: ...`를 출력하고 `1`로 종료합니다 |

```verum
mount core.shell.script.{arg, die, script_main};
mount core.shell.{sh_check, ShellError};

async fn run_task() -> Result<(), ShellError> {
    let target = match arg(0) {
        Maybe.Some(t) => t,
        Maybe.None => die(&"usage: deploy.vr <environment>", 2),
    };
    let out = sh_check(&f"echo Deploying to {target}").await?;
    print(f"{out.stdout()}");
    Result.Ok(())
}

async fn main() {
    script_main(run_task().await).await;
}
```

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` 및 `default_flavour` 다룸; `Escaper` 문자 순회 메서드는 언어 수준에서 테스트됨) |
| `core.shell.command` | **partial** | [core-tests/shell/command](https://github.com/verum-lang/verum/tree/main/core-tests/shell/command) |
| `core.shell.context` | **partial** | [core-tests/shell/context](https://github.com/verum-lang/verum/tree/main/core-tests/shell/context) |
| `core.shell.permissions` | **partial** | [core-tests/shell/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/shell/permissions) |
| `core.shell.result` | **partial** | [core-tests/shell/result](https://github.com/verum-lang/verum/tree/main/core-tests/shell/result) |
| `core.shell.builtins` | **partial** | [core-tests/shell/builtins](https://github.com/verum-lang/verum/tree/main/core-tests/shell/builtins) |
| `core.shell.executor` | **unverified** | [core-tests/shell/executor](https://github.com/verum-lang/verum/tree/main/core-tests/shell/executor) |
| `core.shell.jobs` | **unverified** | [core-tests/shell/jobs](https://github.com/verum-lang/verum/tree/main/core-tests/shell/jobs) |
| `core.shell.pipeline` | **partial** | [core-tests/shell/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/shell/pipeline) |
| `core.shell.stream` | **unverified** | [core-tests/shell/stream](https://github.com/verum-lang/verum/tree/main/core-tests/shell/stream) |
| `core.shell.text_utils` | **partial** | [core-tests/shell/text_utils](https://github.com/verum-lang/verum/tree/main/core-tests/shell/text_utils) |
| `core.shell.verify` | **partial** | [core-tests/shell/verify](https://github.com/verum-lang/verum/tree/main/core-tests/shell/verify) |
| `core.shell.dsl.git` | **partial** | [core-tests/shell/dsl/git](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/git) |
| `core.shell.dsl.docker` | **partial** | [core-tests/shell/dsl/docker](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/docker) |
| `core.shell.dsl.kubectl` | **partial** | [core-tests/shell/dsl/kubectl](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/kubectl) |
| `core.shell.glob` | **partial** | [core-tests/shell/glob](https://github.com/verum-lang/verum/tree/main/core-tests/shell/glob) |
| `core.shell.progress` | **partial** | [core-tests/shell/progress](https://github.com/verum-lang/verum/tree/main/core-tests/shell/progress) |
| `core.shell.resources` | **partial** | [core-tests/shell/resources](https://github.com/verum-lang/verum/tree/main/core-tests/shell/resources) |
| `core.shell.script` | **partial** | [core-tests/shell/script](https://github.com/verum-lang/verum/tree/main/core-tests/shell/script) |
| `core.shell.signal` | **partial** | [core-tests/shell/signal](https://github.com/verum-lang/verum/tree/main/core-tests/shell/signal) |
| `core.shell.transducer` | **partial** | [core-tests/shell/transducer](https://github.com/verum-lang/verum/tree/main/core-tests/shell/transducer) |
| `core.shell.watch` | **partial** | [core-tests/shell/watch](https://github.com/verum-lang/verum/tree/main/core-tests/shell/watch) |
| `exec`, `interactive` | **unverified** | 아직 독립 스위트 디렉터리가 없음 |

## 함께 보기 {#see-also}

- [쿡북: 셸 스크립팅](../cookbook/shell-scripting.md) — 실용적인 `core.shell` 레시피.
- [쿡북: CLI 도구 만들기](../cookbook/cli-tool.md) — `core.cli`와 `core.shell` 결합하기.
- [스크립트 모드](../getting-started/script-mode.md) — 독립 실행형 스크립트, 셔뱅(shebang) 및 CLI `--allow` 샌드박싱.
- [`core.cli`](./cli.md) — 선언적 CLI 인자 파싱 및 검증.
- [`core.script`](./script.md) — 호스트 Verum 프로그램 내부에 Verum 스크립트 내장하기.
- [`core.io`](./io.md) — 기반 파일 및 프로세스 프리미티브.
- [`core.context`](./context.md) — `ShellContext`를 위한 의존성 주입 기반 계층.
