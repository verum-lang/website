---
title: 셸 스크립팅
description: 타입 안전 이스케이프, 구조적 동시성, 타입 지정 명령 DSL 및 검증을 갖춘 프로덕션 품질 셸 스크립트.
locale: "ko"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "a3f074e93c2d0ec4"
slug: "/ko/docs/cookbook/shell-scripting"
---

# 셸 스크립팅 {#shell-scripting}

Verum의 셸 스크립팅 프레임워크(`core/shell/`)는 즉흥적인 `bash`나 `zx` 스타일 스크립트를 단발성 한 줄 명령부터 장기 실행 데몬까지 확장되는 완전한 타입 안전 및 검증 가능한 런타임으로 대체합니다. 아래의 모든 내용은 단일 임포트를 전제로 합니다:

```verum
mount core.shell.*;
```

이 임포트는 실행기(`run`, `sh`, `Executor`), 구조적 동시성 도우미(`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`), 스트리밍(`stream_lines`), 타입 지정 명령 DSL(`git`, `docker`, `kubectl`), 내장 함수(`cp`, `which`, `mkdir_p`), 대화형 프롬프트(`input`, `confirm`, `password`), 진행률 표시기(`Progress`, `Spinner`), 그리고 정제 타입이 적용된 구성 도우미를 스코프로 가져옵니다.

전체 API 레퍼런스는 [stdlib → shell](../stdlib/shell.md)을 참고하시기 바랍니다.

## 자동 이스케이프가 적용된 태그 리터럴 디스패치 {#tagged-literal-dispatch-with-auto-escape}

핵심 기본 요소는 `sh#"..."` 태그 리터럴입니다. 리터럴 내부의 모든 `${expr}`는 자동으로 `ShellEscape` 프로토콜을 거치므로 사용자 데이터가 따옴표로 묶인 형태를 벗어날 수 없습니다:

`sh#"..."`는 자동 이스케이프되었지만 아직 실행되지는 않은 `ShellCommand` 값을 만듭니다. 실행은 아래의 모든 예제와 동일하게 별도의 명시적 단계(`.run()` 또는 `.run_check()`, 둘 다 `async`)로 수행합니다:

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> using [ShellContext] {
    sh#"echo ${user_input}".run_check().await?;     // 안전함 — user_input이 "'; rm -rf /"여도 안전
    Result.Ok(())
}
```

드물지만 이스케이프되지 않은 셸 텍스트를 직접 삽입해야 하는(위험한) 경우에는 `unsafe` 블록 안에서 `$unsafe{...}`를 사용하십시오:

```verum
async fn tail_service_errors() -> Result<(), ShellError> using [ShellContext] {
    let raw_pipeline: Text = "grep error | head -10".into();
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## 빠른 레시피 {#quick-recipes}

### 명령 실행 및 출력 캡처 {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> using [ShellContext] {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // 공백이 제거된 stdout
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### 여러 명령을 파이프로 연결하기 {#pipe-through-several-commands}

`Text`에는 `parse` 메서드가 없으며, 변환은 원본 문자열에 체이닝하는 것이 아니라 **대상 타입에서 호출되는** `from_str` 프로토콜입니다:

```verum
async fn feature_commit_count() -> Result<Int, ShellError> using [ShellContext] {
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

async fn pod_count() -> Result<Int, ShellError> using [ShellContext] {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get(&"items".to_text()) {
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
async fn ci() using [ShellContext] {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### 장기 실행 출력 스트리밍 {#stream-long-running-output}

```verum
async fn tail_logs() using [ShellContext] {
    for await line in stream_lines(&"journalctl -u myservice -f".into()) {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
}
```

매우 빠른 생산자의 경우 명시적인 오버플로 정책을 갖춘 유계(bounded) 변형을 사용하십시오:

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1".into(),
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### 유예 기간을 둔 취소 {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(d#"30s");
match sh_with_cancel(&"./long-task.sh".into(), &token, d#"5s").await {
    Ok(r)  => print(r.text()),
    Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Err(e) => die(&f"{e}", 1),
}
```

실행기는 먼저 `SIGTERM`을 보내고 정상 종료를 위해 최대 `5s` 동안 기다린 뒤 `SIGKILL`로 격상합니다 — 이는 표준 Unix 종료 관례와 일치합니다.

### 지수 백오프 재시도 {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(d#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh".into(), []).await?;
```

## 타입 지정 명령 DSL {#typed-command-dsls}

자주 호출하는 도구의 경우 자유 형식 `sh#` 대신 대수적 명령 타입을 우선 사용하십시오. 각 DSL은 정제 타입이 적용된 인자 원자와 `render()` 메서드를 제공합니다.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git".into())?;
git(GitCmd.Clone {
    url, dest: Some(PathBuf.from("/tmp/work")),
    depth: Some(1), branch: Some(GitBranch.parse("main".into())?),
    recurse_submodules: false,
}).await?;
```

유효하지 않은 URL과 refspec은 생성 시점에 거부됩니다:

```verum
GitUrl.parse("'; rm -rf /".into())?;     // Err — 정제 위반
```

### Docker {#docker}

```verum
let image = DockerImage.parse("myorg/api:1.2.3".into())?;
docker(DockerCmd.Run {
    image, cmd: ["serve".into()],
    env: [("PORT".into(), "8080".into())],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Some("api".into()),
}).await?;
```

### Kubectl {#kubectl}

kubectl DSL은 리소스 종류에 대해 매개변수화되어 있으므로 의미상 맞지 않는 호출은 타입 검사를 통과하지 못합니다:

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz".into())?,
    namespace: Some(KubeNamespace.parse("default".into())?),
    container: None, follow: true, tail: Some(100), since: None,
};
kubectl(cmd).await?;

// KubectlCmd<ConfigMap>은 .Logs를 지원하지 않음 — 타입 오류가 됩니다.
```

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
let name = input_required(&"Project name: ".into());
let template = select(&"Template:".into(), &[
    ("CLI App".into(), "cli"),
    ("Web Service".into(), "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ".into());
```

## 진행률 표시기 {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> using [ShellContext] {
    let mut progress = Progress.new("Building".into(), 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released".into());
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

## 테스트 가능성 — 모의 컨텍스트 {#testability-mock-context}

실제 프로세스를 생성하지 않고 셸 로직을 테스트하기 위해 미리 준비된 `ShellContext.mock([...])` 응답을 구성할 수 있습니다:

```verum
@test
fn mock_context_records_responses() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply".into(), "created".into()),
        MockResponse.success("kubectl rollout".into(), "rolled out".into()),
    ]);
    // 테스트 대상 도우미에 `ctx`를 명시적으로 전달하십시오. `provide ShellContext = ctx`는
    // 아직 `core.shell.exec`의 `sh()` / `sh_check()` 디스패치에 연결되어 있지 않습니다.
}
```

현재 `ShellContext` 디스패치 제한 사항은 [stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)을 참고하시기 바랍니다.

## 함께 보기 {#see-also}

- [stdlib → shell](../stdlib/shell.md) — 전체 API 레퍼런스
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — 구현
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — 타입 검사 커버리지
