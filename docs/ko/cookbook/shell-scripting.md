---
title: 셸 스크립팅
description: 타입 안전 이스케이프, 구조적 동시성, 타입 지정 명령 DSL 및 검증을 갖춘 프로덕션 품질 셸 스크립트.
locale: "ko"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/ko/docs/cookbook/shell-scripting"
---

# 셸 스크립팅 {#shell-scripting}

Verum의 셸 스크립팅 프레임워크(`core/shell/`)는 즉흥적인 `bash`나 `zx` 스타일 스크립트를 단발성 한 줄 명령부터 장기 실행 데몬까지 확장되는 완전한 타입 안전 및 검증 가능한 런타임으로 대체합니다. 아래의 모든 내용은 단일 임포트를 전제로 합니다:

```verum
mount core.shell.*;
```

이 임포트는 실행기(`run`, `sh`, `Executor`), 구조적 동시성 도우미(`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`), 스트리밍(`stream_lines`), 타입 지정 명령 DSL(`git`, `docker`, `kubectl`), 내장 함수(`cp`, `which`, `mkdir_p`), 대화형 프롬프트(`input`, `confirm`, `password`), 진행률 표시기(`Progress`, `Spinner`), 그리고 정제 타입이 적용된 구성 도우미를 스코프로 가져옵니다.

전체 API 레퍼런스는 [stdlib → shell](../stdlib/shell.md)을 참고하시기 바랍니다.

## 빠른 시작 {#quick-start}

`Escaper.posix`로 신뢰할 수 없는 인자를 POSIX 셸에 맞게 안전하게 이스케이프하고 `validate_sh`로 명령 구문을 검증합니다:

```verum
mount core.shell.escape.{Escaper, validate_sh};

fn main() {
    assert(Escaper.posix_safe_unquoted(&"plain-arg"));
    assert(!Escaper.posix_safe_unquoted(&"hello world"));

    let escaped = Escaper.posix(&"'; rm -rf /");
    assert(escaped.starts_with(&"'"));
    assert(escaped.ends_with(&"'"));
    assert(validate_sh(&"echo hello"));
    print(f"shell ok: {escaped}");
}
```

## 셸 실행 API 선택하기 {#choosing-a-shell-api}

| 요구사항 | API | 자동 이스케이프 여부 | 비고 |
|---|---|---|---|
| 보간 변수를 포함한 빠른 명령 실행 | `sh#"cmd ${arg}".run_check().await?` | 예 (`ShellEscape`) | 기본 선택; 0이 아닌 종료 코드에서 실패 |
| 0이 아닌 종료 시 실패하지 않고 종료 코드 검사 | `sh#"cmd ${arg}".run().await` | 예 (`ShellEscape`) | `code()`, `success()`, `text()`, `stderr()`와 함께 `ShellResult`를 직접 반환 |
| 대용량 stdout을 한 줄씩 스트리밍 | `stream_lines(cmd)` | 예 | 로그 테일링이나 대규모 파이프에서 상수 메모리 사용 |
| 프로그래밍 방식 인자, 환경 변수, 타임아웃, 재시도 | `Executor` / `Pipeline` | 예 (argv 리스트) | 재사용 가능한 라이브러리와 구조화된 파이프라인에 최적 |
| 타입 지정 하위 명령 빌더 | `core.shell.dsl.{git, docker, kubectl}` | 예 | 주요 CLI 도구를 위한 타입 지정 플래그 및 구조화된 출력 |

## 자동 이스케이프가 적용된 태그 리터럴 디스패치 {#tagged-literal-dispatch-with-auto-escape}

핵심 기본 요소는 `sh#"..."` 태그 리터럴입니다. 리터럴 내부의 모든 `${expr}`는 자동으로 `ShellEscape` 프로토콜을 거치므로 사용자 데이터가 따옴표로 묶인 형태를 벗어날 수 없습니다:

`sh#"..."`는 자동 이스케이프되었지만 아직 실행되지는 않은 `ShellCommand` 값을 만듭니다. 실행은 별도의 명시적 단계(`.run()` 또는 `.run_check()`, 둘 다 `async`)로 수행하며, 현재 활성화된 스레드 로컬 `ShellContext`(`core.shell.context.current_shell_context()`)를 읽거나 `.run_in(&ctx)` / `.run_check_in(&ctx)`로 명시적 컨텍스트를 전달할 수 있습니다:

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // 안전함 — user_input이 "'; rm -rf /"여도 안전
    Result.Ok(())
}
```

드물지만 이스케이프되지 않은 셸 텍스트를 직접 삽입해야 하는(위험한) 경우에는 `unsafe` 블록 안에서 `$unsafe{...}`를 사용하십시오:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## 빠른 레시피 {#quick-recipes}

### 명령 실행 및 출력 캡처 {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // 공백이 제거된 stdout
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### 여러 명령을 파이프로 연결하기 {#pipe-through-several-commands}

`Text`에는 `parse` 메서드가 없으며, 변환은 원본 문자열에 체이닝하는 것이 아니라 **대상 타입에서 호출되는** `from_str` 프로토콜입니다:

```verum
async fn feature_commit_count() -> Result<Int, ShellError> {
    let result = sh#"git log --oneline | grep feat: | wc -l".run_check().await?;
    let count: Int = Int.from_str(&result.text()).map_err(|e| ShellError.ParseError {
        command: "git log --oneline | grep feat: | wc -l".to_text(),
        format:  "int".to_text(),
        cause:   e.message,
    })?;
    Result.Ok(count)
}
```

### JSON 출력을 타입 지정 값으로 파싱하기 {#parse-json-output-into-a-typed-value}

범용적인 "JSON 텍스트를 타입 `T`로 파싱"하는 기능은 없습니다. 표준 라이브러리에서 유일한 타입 지정 JSON-값 변환 프로토콜(`JsonDeserialize<T>`)은 Weft의 HTTP 요청 본문 추출기에 속해 있으며, `Content-Type` 검사 및 HTTP 상태 코드에 연결되어 있어 임의의 텍스트에는 사용할 수 없습니다. 일반적으로 사용할 수 있는 것은 `core.encoding.json.parse`이며, 이는 직접 순회해야 하는 비정형 `JsonValue` 트리를 반환합니다:

```verum
mount core.encoding.json.{parse, JsonValue, JsonError};

type Pod is { name: Text, ready: Bool };

async fn pod_count() -> Result<Int, ShellError> {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get("items") {
            Maybe.Some(JsonValue.JsonArray(items)) => items.len(),
            _ => 0,
        },
        _ => 0,
    };
    Result.Ok(count)
}
```

프로그램에 개수가 아니라 완전한 `Pod` 레코드가 필요하다면 위의 match 분기를 필드별로 확장하십시오(`name`에는 `JsonValue.JsonString`, `ready`에는 `JsonValue.JsonBool`). 현재 Weft 핸들러 경로 외부에서 이를 자동으로 처리해 주는 derive는 없습니다.

### 명령 병렬 실행 {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### 장기 실행 출력 스트리밍 {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

매우 빠른 생산자의 경우 명시적인 오버플로 정책을 갖춘 유계(bounded) 변형을 사용하십시오:

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1",
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### 유예 기간을 둔 취소 {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

실행기는 먼저 `SIGTERM`을 보내고 정상 종료를 위해 최대 `5s` 동안 기다린 뒤 `SIGKILL`로 격상합니다 — 이는 표준 Unix 종료 관례와 일치합니다.

### 지수 백오프 재시도 {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## 타입 지정 명령 DSL {#typed-command-dsls}

자주 호출하는 도구의 경우 자유 형식 `sh#` 대신 대수적 명령 타입을 우선 사용하십시오. 각 DSL은 정제 타입이 적용된 인자 원자와 `render()` 메서드를 제공합니다.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

유효하지 않은 URL과 refspec은 생성 시점에 거부됩니다:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — 정제 위반
```

### Docker {#docker}

```verum
let image = DockerImage.parse("myorg/api:1.2.3")?;
docker(DockerCmd.Run {
    image, cmd: ["serve"],
    env: [("PORT", "8080")],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Maybe.Some("api"),
}).await?;
```

### Kubectl {#kubectl}

kubectl DSL은 리소스 종류 이름과 기능 플래그(`supports_logs()`, `supports_exec()`)를 제공하는 `KubeResource` 마커 타입(`Pod`, `Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`)에 대해 매개변수화되어 있습니다:

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

`KubectlCmd.Logs` 또는 `KubectlCmd.Exec`를 렌더링할 때 `render()`는 런타임에 `R.supports_logs()`와 `R.supports_exec()`를 확인하며, 해당 작업을 지원하지 않는 리소스(예: `KubectlCmd<ConfigMap>.Logs`)에서 호출되면 패닉합니다.

## 내장 함수(프로세스 생성 없음) {#built-ins-no-spawning}

일반적인 파일 연산의 순수 Verum 구현입니다. 호출마다 `cp`/`rm`/`which`를 스폰하는 것보다 빠르며 플랫폼 전반에서 동일하게 이식됩니다:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## 정제 타입이 적용된 구성 {#refinement-typed-configurations}

`core/shell/verify.vr`은 재사용 가능한 정제 원자를 제공합니다. 생성자는 유효하지 않은 입력에 대해 `Err`를 반환합니다. `NonEmpty.from_list`는 소유된 리스트를 받아 빈 입력에 대해 `ShellError.SpawnFailed`를 보고합니다. 비어 있지 않은 입력의 경우 `first()`는 첫 번째 원소를 빌려 오고 `into_list()`는 원래 순서대로 원소들을 반환합니다.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse`는 서비스 이름, 버전, 네임스페이스, 매니페스트 확장자 및 타임아웃도 검사합니다.

## 대화형 프롬프트 {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## 진행률 표시기 {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> {
    let mut progress = Progress.new("Building", 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released");
    Result.Ok(())
}
```

활성 런타임의 태스크에서 스피너를 시작하십시오. 다운로드는 완료 이벤트가 발생할 때까지 반환된 핸들을 보관할 수 있습니다. 애니메이션이 중지된 후 최종 바이트 수를 출력하려면 중지 퓨처를 스케줄러에 반환하십시오. 핸들을 drop하면 애니메이션이 취소되고 해당 줄이 지워집니다.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## 권한(프론트매터) {#permissions-frontmatter}

`verum` 또는 `verum run`을 통해 실행되는 독립 실행형 Verum 스크립트의 경우, `// /// script` TOML 메타데이터 블록에 강제되는 역량(capability) 부여를 선언하십시오(`--allow`, `--allow-all`, `--deny-all`로 재정의하거나 확장할 수 있습니다):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Tier 0 및 Tier 1 AOT 전반의 전체 CLI 권한 문법은 [스크립트 모드 — 권한으로 스크립트 샌드박싱하기](../getting-started/script-mode.md#frontmatter)를 참고하시기 바랍니다.

라이브러리 수준에서 `core.shell.permissions.parse_frontmatter`와 `bootstrap_from_file`은 `// !@permission(...)` 지시자도 직접 검사할 수 있는(`check_run`, `check_fs_read`, `check_fs_write`, `check_net`, `check_env`) `PermissionSet` / `ShellContext`로 파싱합니다:

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## 스코프 지정 `ShellContext`와 모의 객체 테스트 {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context`는 `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel` 및 `sh#"..."` 리터럴이 자동으로 읽는 스레드 안전 `ShellContext` 스택(작업 디렉터리, 추가 환경 변수 재정의, 셸 방언, 권한, `MockLayer`)을 관리합니다:

- **동기 스코프**: `with_shell_context(ctx, || { ... })`는 `ctx`를 푸시하고 클로저를 실행한 뒤 반환 또는 언와인드 시 이전 컨텍스트를 복원합니다.
- **RAII 가드(`async fn`에 적합)**: `let _guard = ShellContextGuard.enter(ctx);`는 `ctx`를 푸시하고 `_guard`가 drop될 때(또는 `guard.release()`로 더 일찍) 자동으로 팝합니다. 언제든 `current_shell_context()`로 활성 스냅샷을 읽을 수 있습니다.
- **명시적 호출별 디스패처**: `run_in(&ctx, program, args)`, `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`, `sh_with_cancel_in`, 그리고 `ShellCommand.{run_in, run_check_in}`은 주변 스택을 건드리지 않고 명시적 `&ShellContext` 아래에서 실행되므로 `nursery` 내부의 동시 태스크에 이상적입니다.
- **바인딩된 `Executor`**: `Executor.new().with_context(ctx)`는 실행기의 타임아웃, 재시도, 취소 파이프라인에 `ShellContext`를 직접 연결합니다.

실제 프로세스를 생성하지 않고 셸 로직을 완전히 격리(hermetically) 테스트하려면 미리 준비된 `ShellContext.mock([...])` 응답을 구성하십시오:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. RAII 가드를 통한 스코프 지정 주변 컨텍스트(sh#"..." / sh_check 가로채기):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. 명시적 호출별 디스패치(주변 스택 변경 없음):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. 모의 컨텍스트에 바인딩된 Executor:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

엄격한 빈 모의 계층과 `PermissionSet.deny_all()`의 조합에는 `ShellContext.for_tests()`를, `current_shell_context()`에서 수정된 컨텍스트를 파생하려면 `cd(&path)` / `set_env(&key, &val)`을 사용하십시오. 매칭 우선순위(정확한 일치 → 부분 문자열 → `"*"` 와일드카드) 및 `recorded_calls()`에 대해서는 [stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)을 참고하십시오.

## 함께 보기 {#see-also}

- [stdlib → shell](../stdlib/shell.md) — 전체 API 레퍼런스
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — 구현
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — 타입 검사 커버리지
