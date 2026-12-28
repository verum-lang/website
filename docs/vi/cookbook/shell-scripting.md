---
title: "Viết kịch bản shell"
description: "Kịch bản shell chuẩn sản xuất với cơ chế thoát chuỗi an toàn kiểu, đồng thời có cấu trúc, DSL lệnh định kiểu và kiểm chứng."
locale: "vi"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/vi/docs/cookbook/shell-scripting"
---

# Viết kịch bản shell {#shell-scripting}

Khung viết kịch bản shell của Verum (`core/shell/`) thay thế các kịch bản
kiểu `bash` hay `zx` rời rạc bằng một môi trường chạy định kiểu đầy đủ,
có thể kiểm chứng và mở rộng mượt mà từ các lệnh một dòng nhanh chóng đến
các dịch vụ nền chạy dài. Mọi ví dụ dưới đây đều chỉ cần một câu lệnh nhập
duy nhất:

```verum
mount core.shell.*;
```

Câu lệnh này đưa vào phạm vi sử dụng trình thực thi (`run`, `sh`, `Executor`),
các hàm trợ giúp đồng thời có cấu trúc (`background`, `parallel`,
`parallel_bounded`, `fail_fast`, `fanout`), truyền luồng (`stream_lines`),
các DSL lệnh định kiểu (`git`, `docker`, `kubectl`), các lệnh tích hợp sẵn
(`cp`, `which`, `mkdir_p`), nhắc nhập tương tác (`input`, `confirm`, `password`),
chỉ báo tiến trình (`Progress`, `Spinner`), và các hàm trợ giúp cấu hình
kiểu tinh chỉnh.

Để xem đầy đủ tài liệu tham khảo API, hãy xem
[stdlib → shell](../stdlib/shell.md).

## Bắt đầu nhanh {#quick-start}

Thoát chuỗi an toàn cho các đối số chưa được tin cậy trong shell POSIX bằng `Escaper.posix` và
kiểm tra cú pháp lệnh bằng `validate_sh`:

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

## Chọn API thực thi shell {#choosing-a-shell-api}

| Nhu cầu | API | Tự động thoát chuỗi? | Ghi chú |
|---|---|---|---|
| Lệnh nhanh có nội suy biến | `sh#"cmd ${arg}".run_check().await?` | Có (`ShellEscape`) | Lựa chọn mặc định; báo lỗi khi mã thoát khác 0 |
| Kiểm tra mã thoát mà không thất bại khi khác 0 | `sh#"cmd ${arg}".run().await` | Có (`ShellEscape`) | Trả về trực tiếp `ShellResult` với `code()`, `success()`, `text()`, `stderr()` |
| Truyền luồng stdout lớn theo từng dòng | `stream_lines(cmd)` | Có | Bộ nhớ hằng số khi theo dõi log hoặc đường ống dữ liệu lớn |
| Đối số lập trình, biến môi trường, thời gian chờ, thử lại | `Executor` / `Pipeline` | Có (danh sách argv) | Tốt nhất cho thư viện tái sử dụng và pipeline có cấu trúc |
| Trình dựng lệnh con định kiểu | `core.shell.dsl.{git, docker, kubectl}` | Có | Cờ lệnh định kiểu và đầu ra có cấu trúc cho các công cụ CLI phổ biến |

## Điều phối hằng có nhãn với tự động thoát chuỗi {#tagged-literal-dispatch-with-auto-escape}

Thành phần nguyên thủy cốt lõi là hằng có nhãn `sh#"..."`. Mọi biểu thức
`${expr}` bên trong hằng đều tự động đi qua giao thức `ShellEscape`, nhờ
vậy dữ liệu người dùng không thể thoát ra khỏi dạng trích dẫn của nó:

`sh#"..."` tạo ra một giá trị `ShellCommand` — đã được tự động thoát chuỗi,
nhưng chưa chạy. Việc thực thi nó là một bước riêng biệt, tường minh
(`.run()` hoặc `.run_check()`, cả hai đều là `async`), đọc `ShellContext`
cục bộ theo luồng hiện hành (`core.shell.context.current_shell_context()`,
hoặc truyền một ngữ cảnh tường minh bằng `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // an toàn — ngay cả khi user_input là "'; rm -rf /"
    Result.Ok(())
}
```

Khi bạn thực sự muốn chèn văn bản shell thô chưa thoát chuỗi (hiếm gặp,
nguy hiểm), hãy dùng `$unsafe{...}` bên trong một khối `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Các công thức nhanh {#quick-recipes}

### Chạy lệnh và thu giữ đầu ra {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, đã cắt khoảng trắng hai đầu
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Dẫn ống (pipe) qua nhiều lệnh {#pipe-through-several-commands}

`Text` không có phương thức `parse` — việc chuyển đổi là một giao thức
`from_str` được gọi **trên kiểu đích**, chứ không gọi nối tiếp từ chuỗi nguồn:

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

### Phân tích đầu ra JSON thành giá trị định kiểu {#parse-json-output-into-a-typed-value}

Không có cơ chế tổng quát nào để "phân tích văn bản JSON thành kiểu `T`".
Giao thức chuyển đổi JSON sang giá trị định kiểu duy nhất trong thư viện
chuẩn (`JsonDeserialize<T>`) thuộc về bộ trích xuất thân yêu cầu HTTP của
Weft — nó gắn liền với các kiểm tra `Content-Type` và mã trạng thái HTTP,
không dùng cho văn bản tùy ý. Công cụ có sẵn chung là `core.encoding.json.parse`,
trả về một cây `JsonValue` chưa định kiểu để bạn tự duyệt thủ công:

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

Nếu chương trình của bạn cần đầy đủ các bản ghi `Pod` thay vì chỉ số lượng,
hãy mở rộng nhánh `match` ở trên theo từng trường (`JsonValue.JsonString` cho
`name`, `JsonValue.JsonBool` cho `ready`); hiện tại chưa có derive tự động
thực hiện điều đó bên ngoài luồng xử lý Weft.

### Chạy lệnh song song {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Truyền luồng đầu ra chạy dài {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Đối với các nguồn phát quá nhanh, hãy dùng biến thể có giới hạn kèm chính
sách tràn tường minh:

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

### Hủy bỏ kèm khoảng thời gian ân hạn {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

Bộ thực thi gửi `SIGTERM` trước, chờ tối đa `5s` để tiến trình thoát êm
đẹp, rồi mới leo thang lên `SIGKILL` — tuân thủ đúng quy ước tắt tiến
trình chuẩn của Unix.

### Thử lại với thời gian chờ tăng theo hàm mũ {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## Các DSL lệnh định kiểu {#typed-command-dsls}

Đối với các công cụ thường xuyên được gọi, hãy ưu tiên các kiểu lệnh đại
số thay vì `sh#` tự do. Mỗi DSL cung cấp các nguyên tử đối số kiểu tinh chỉnh
và một phương thức `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Các URL và refspec không hợp lệ bị từ chối ngay khi khởi tạo:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — vi phạm tinh chỉnh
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

DSL kubectl được tham số hóa theo một kiểu đánh dấu `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), cung cấp
danh từ tài nguyên và các cờ năng lực (`supports_logs()`, `supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Khi kết xuất `KubectlCmd.Logs` hoặc `KubectlCmd.Exec`, `render()` kiểm tra
`R.supports_logs()` và `R.supports_exec()` tại thời điểm chạy và panic nếu được
gọi trên một tài nguyên không hỗ trợ thao tác đó (ví dụ,
`KubectlCmd<ConfigMap>.Logs`).

## Lệnh tích hợp sẵn (không tạo tiến trình con) {#built-ins-no-spawning}

Các bản cài đặt thuần Verum cho các thao tác tệp phổ biến. Nhanh hơn việc
tạo tiến trình con `cp`/`rm`/`which` ở mỗi lần gọi, và khả chuyển đồng nhất
trên mọi nền tảng:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Cấu hình dùng kiểu tinh chỉnh {#refinement-typed-configurations}

`core/shell/verify.vr` cung cấp các nguyên tử tinh chỉnh tái sử dụng được.
Các hàm khởi tạo trả về `Err` khi đầu vào không hợp lệ. `NonEmpty.from_list`
nhận một danh sách thuộc quyền sở hữu và báo `ShellError.SpawnFailed` cho
đầu vào rỗng. Với đầu vào không rỗng, `first()` mượn phần tử đầu tiên của
nó và `into_list()` trả về các phần tử theo đúng thứ tự ban đầu.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` cũng kiểm tra tên dịch vụ, phiên bản, không gian tên
(namespace), phần mở rộng tệp kê khai và thời gian chờ.

## Nhắc nhập tương tác {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Chỉ báo tiến trình {#progress-indicators}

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

Khởi chạy con quay (spinner) từ một tác vụ trên môi trường chạy đang hoạt
động. Một lượt tải xuống có thể giữ tay nắm trả về cho đến khi có sự kiện
hoàn tất. Trả về future dừng cho bộ lập lịch để in ra tổng số byte cuối cùng
sau khi hoạt ảnh đã dừng. Việc hủy (drop) tay nắm sẽ hủy bỏ hoạt ảnh và xóa
trắng dòng hiện tại.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Quyền hạn (frontmatter) {#permissions-frontmatter}

Đối với các kịch bản Verum độc lập thực thi qua `verum` hoặc `verum run`,
hãy khai báo các cấp quyền được thực thi trong một khối siêu dữ liệu TOML
`// /// script` (và ghi đè hoặc mở rộng chúng bằng `--allow`, `--allow-all`,
hoặc `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Xem [Chế độ kịch bản — Cô lập kịch bản bằng quyền hạn](../getting-started/script-mode.md#frontmatter)
để biết đầy đủ văn phạm quyền hạn CLI trên Tầng 0 và Tầng 1 AOT.

Ở cấp thư viện, `core.shell.permissions.parse_frontmatter` và
`bootstrap_from_file` cũng phân tích các chỉ thị `// !@permission(...)`
thành một `PermissionSet` / `ShellContext` mà bạn có thể kiểm tra trực tiếp
(`check_run`, `check_fs_read`, `check_fs_write`, `check_net`, `check_env`):

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## `ShellContext` theo phạm vi và kiểm thử với đối tượng giả lập {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` quản lý một ngăn xếp an toàn luồng các giá trị `ShellContext`
(thư mục làm việc, ghi đè môi trường cộng thêm, phương ngữ shell, quyền hạn,
và `MockLayer`) được đọc tự động bởi `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel`, và các literal `sh#"..."`:

- **Phạm vi đồng bộ**: `with_shell_context(ctx, || { ... })` đẩy `ctx`,
  chạy closure, và khôi phục ngữ cảnh trước đó khi trả về hoặc khi unwind.
- **Lớp bảo vệ RAII (lý tưởng cho `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  đẩy `ctx` và tự động lấy ra khi `_guard` bị hủy (hoặc sớm hơn qua
  `guard.release()`). Đọc ảnh chụp nhanh đang hoạt động bất cứ lúc nào bằng
  `current_shell_context()`.
- **Trình điều phối tường minh theo từng lời gọi**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in`, và `ShellCommand.{run_in, run_check_in}` thực thi dưới
  một `&ShellContext` tường minh mà không chạm tới ngăn xếp xung quanh — lý
  tưởng cho các tác vụ đồng thời trong một `nursery`.
- **`Executor` gắn kết**: `Executor.new().with_context(ctx)` gắn trực tiếp một
  `ShellContext` vào đường ống thời gian chờ, thử lại và hủy bỏ của bộ thực thi.

Khởi tạo các phản hồi dựng sẵn `ShellContext.mock([...])` để kiểm thử logic
shell một cách cô lập mà không cần tạo tiến trình thật:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Ngữ cảnh xung quanh theo phạm vi qua lớp bảo vệ RAII (chặn sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Điều phối tường minh theo từng lời gọi (không làm thay đổi môi trường xung quanh):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor gắn kết với ngữ cảnh giả lập:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Hãy dùng `ShellContext.for_tests()` cho một tầng mock rỗng nghiêm ngặt kết hợp
với `PermissionSet.deny_all()`, và `cd(&path)` / `set_env(&key, &val)` để dẫn
xuất các ngữ cảnh đã sửa đổi từ `current_shell_context()`. Xem
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
để biết thứ tự ưu tiên đối khớp (chính xác → chuỗi con → ký tự đại diện `"*"`)
và `recorded_calls()`.

## Xem thêm {#see-also}

- [stdlib → shell](../stdlib/shell.md) — tài liệu tham khảo API đầy đủ
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — mã nguồn cài đặt
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — phạm vi kiểm tra kiểu
