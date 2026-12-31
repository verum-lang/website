---
sidebar_position: 26
title: "core.shell — viết script shell định kiểu"
description: "Khung viết script shell định kiểu của Verum — chuỗi thẻ ShellCommand sh#\"...\", Executor với thử lại/hết hạn/hủy bỏ, kết hợp Pipeline và Transducer, các DSL GitCmd/DockerCmd/KubectlCmd, FD và khóa được quản lý bởi CBGR, hàm dựng sẵn thuần túy, tiện ích văn bản, lời nhắc, tiến trình, tín hiệu và hàm trợ giúp script."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua cho core.shell.escape (complete) và các bộ kiểm thử một phần trong core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker và dsl.kubectl). Executor, jobs, stream và các mô-đun con runtime/tương tác còn lại vẫn chưa được kiểm chứng; việc điều phối tiêm phụ thuộc ShellContext theo phạm vi đã được nối mạch vào core.shell.exec, ShellCommand và Executor."
slug: "/vi/docs/stdlib/shell"
locale: "vi"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — viết script shell định kiểu {#core-shell-typed-shell-scripting}

**Tầng:** Ring 5 (`domain`) · **Gắn kết:** `mount core.shell.*;`

`core.shell` là khung viết script shell của Verum. Nó kết hợp tính tiện dụng của shell (chuỗi literal có thẻ `sh#"..."`, đường ống, mẫu glob, trình theo dõi tệp, lời nhắc tương tác, tín hiệu và các hàm dựng sẵn xử lý tệp/văn bản nội tiến trình) với các bảo đảm của ngôn ngữ hệ thống: nội suy lệnh tự động thoát ký tự, giá trị `ShellResult` / `ShellError` định kiểu, tài nguyên hệ điều hành affine được quản lý bởi CBGR (`ShellFd`, `TempFile`, `FileLock`), chính sách năng lực (`PermissionSet`), và các DSL lệnh định kiểu cho `git`, `docker` và `kubectl`.

Hãy chọn `core.shell` cho các script tự động hóa, dựng phần mềm, triển khai và DevOps điều phối tiến trình và tệp. Chọn [`core.cli`](./cli.md) khi thiết kế giao diện tham số cờ/lệnh con phức tạp, và [`core.script`](./script.md) khi nhúng một trình thông dịch script thời gian chạy vào bên trong một ứng dụng chủ Verum.

### Chọn giao diện shell {#choosing-a-shell-interface}

| Giao diện | Ví dụ | Phù hợp nhất cho |
|---|---|---|
| **Literal gắn thẻ `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Câu lệnh ngắn gọn có tự động thoát ký tự chống chèn lệnh shell |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Thực thi tiến trình trực tiếp với hủy bỏ tường minh và kiểm tra mã thoát |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Các bước mạng/CI chập chờn cần thử lại, backoff và giới hạn thời gian |
| **`Pipeline` + bộ biến đổi (transducer)** | `pipeline(...).pipe(...).run()` | Xen kẽ lệnh nhiều giai đoạn và biến đổi theo dòng nội tiến trình |
| **DSL định kiểu (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Đầu vào được tinh chỉnh (`GitUrl`, `DockerImage`, `KubeName`) từ chối sớm tham số sai dạng |
| **Hàm dựng sẵn thuần túy** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Thao tác tệp/đường dẫn đa nền tảng không cần sinh tiến trình nhị phân ngoài |

## Bắt đầu nhanh {#quick-start}

### Thoát ký tự lệnh và tiện ích văn bản thuần túy (chạy được mà không cần sinh tiến trình) {#pure-shell-helpers}

Xây dựng các lệnh được trích dẫn an toàn và lọc/loại bỏ dòng trùng lặp hoàn toàn nội tiến trình mà không sinh bất kỳ tiến trình ngoài nào:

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

### Chạy lệnh ngoài và mẫu glob (`async`) {#async-shell-commands}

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

## Bố cục mô-đun {#module-layout}

`mount core.shell.*;` tái xuất bề mặt API chính từ toàn bộ các mô-đun con:

| Mô-đun con | Các thành phần xuất khẩu chính |
| --- | --- |
| `core.shell.command` | `ShellCommand` (kiểu giá trị của các chuỗi literal `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (được tái xuất bởi `core.shell.*`); hãy mount `ExitStatus` và `ShellLinesIter` trực tiếp từ `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (cùng `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` từ `core.base.iterator`) |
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

## Thực thi lệnh (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Các hàm thực thi cốt lõi {#core-executor-functions}

Các trình điều phối chuẩn phân giải `ShellContext` đang hoạt động từ ngăn xếp ngữ cảnh theo phạm vi (`current_shell_context()`); các hàm đối ứng `*_in` của chúng nhận một `&ShellContext` tường minh mà không làm thay đổi trạng thái môi trường xung quanh:

| Hàm | Kiểu trả về | Hành vi |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Chạy văn bản lệnh qua `<shell> -c`; thu giữ stdout, stderr và trạng thái thoát. Lỗi điều phối tạo ra kết quả tổng hợp với mã thoát `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Chạy văn bản lệnh qua `<shell> -c`; đưa lỗi điều phối lên dạng `Result.Err`. Tiến trình con hoàn tất giữ nguyên trạng thái thoát (gọi `.ok()?` để từ chối mã thoát khác 0). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Thực thi trực tiếp truyền `args: List<Text>` mà không qua diễn giải của shell. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Thực thi shell có thể hủy; gửi `SIGTERM` và sau `grace: Duration` (`Duration.zero()` dùng mặc định 5 giây) gửi `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Thực thi trực tiếp có thể hủy với cơ chế kết thúc theo cửa sổ ân hạn tương tự. |

### `ShellResult` và `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` bảo toàn các byte stdout và stderr thô (việc giải mã UTF-8 là tùy chọn): `.stdout()`, `.text()` (đã cắt khoảng trắng), `.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()` (chuyển mã thoát khác 0 thành `ShellError.NonZeroExit`), và `IntoIterator` trên các dòng stdout thông qua `ShellLinesIter` (bản thân nó triển khai cả `Iterator` lẫn `IntoIterator`).

Mọi biến thể của `ShellError` đều phơi bày một trường công khai `command: Text` (cũng có thể đọc qua `.command(&self) -> &Text`) và triển khai `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`, và `Send` (`NonZeroExit` so sánh `command`, `status.code()`, và `stderr`):

| Biến thể `ShellError` | Các trường công khai bổ sung |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` và chuỗi literal có thẻ `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` khởi tạo một `ShellCommand` theo ngữ nghĩa giá trị mà không thực thi ngay lập tức. Mọi phép nội suy `${expr}` đều được tự động thoát ký tự qua `ShellEscape` để dữ liệu nội suy trở thành một token shell đơn an toàn; việc ghép nối thô không trích dẫn đòi hỏi `$unsafe{expr}` bên trong một khối `unsafe`.

| Phương thức trên `ShellCommand` | Chữ ký | Hành vi |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Bọc văn bản lệnh đã được thoát ký tự sẵn |
| `as_text` | `fn(&self) -> &Text` | Mượn văn bản lệnh đã thu giữ cho mục đích chẩn đoán |
| `run` | `async fn(&self) -> ShellResult` | Thực thi qua `sh` dưới `ShellContext` đang hoạt động |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Thực thi qua `sh_in` dưới một `ShellContext` tường minh |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Thực thi qua `sh_check` dưới `ShellContext` đang hoạt động |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Thực thi qua `sh_check_in` dưới một `ShellContext` tường minh |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Thực thi qua `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Hủy sau `after` với thời gian ân hạn 5 giây |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Bộ sinh bất đồng bộ phát ra từng dòng stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` có nhận biết áp lực ngược |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Nối thành `self \| other` trong một lần gọi shell |
| `merge_stderr` | `fn(self) -> ShellCommand` | Nối thêm `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Nối thêm `> path` (bên gọi phải tự thoát ký tự `path`) |

### `Executor` và cơ chế thử lại (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` là một bộ dựng bất biến (`new`, `with_timeout`, `with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`). Gọi `with_context(ctx: ShellContext)` sẽ gắn một ghi đè `ShellContext` tường minh để `Executor.sh` và `Executor.run` điều phối qua `sh_with_cancel_in` / `run_with_cancel_in` mà không tham chiếu hoặc làm biến đổi ngăn xếp xung quanh; khi bỏ qua, `Executor` đọc ngăn xếp `ShellContext` đang hoạt động. Khi không có chính sách thử lại, `Executor.sh` và `Executor.run` trả về trạng thái của tiến trình con đã hoàn tất bao gồm cả các mã thoát khác 0. Với `with_retry(policy)`, các mã thoát khác 0 được chuyển thành `ShellError.NonZeroExit` và truyền tới `policy.retry_on` khi vẫn còn lượt thử (`max_attempts` bao gồm cả lần thử đầu tiên).

Các hàm tạo của `ShellRetryPolicy`: `simple(max)` (jitter toàn phần theo hàm mũ 1 giây–30 giây, thử lại mọi lỗi trừ `PermissionDenied`), `on_exit_codes(max, codes)` (jitter 500 ms–15 giây), và `custom(max, backoff, retry_on)`.

`with_timeout(duration)` áp đặt một hạn chót tổng duy nhất xuyên suốt các lần thử và độ trễ chờ thử lại; `with_cancel(token)` kết hợp việc hủy từ bên ngoài với hạn chót đó. Cả hai đều ngắt quãng giấc ngủ chờ thử lại và chấm dứt tiến trình con đang chạy với `ShellError.Cancelled`.

## Thoát ký tự shell (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` ngăn chặn tiêm nhiễm lệnh shell trên bốn phương ngữ shell:

| Kiểu / Hàm | Bề mặt | Vai trò |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` trên Linux/macOS, `Cmd` trên Windows) | Chọn quy tắc trích dẫn cho shell đích |
| `ShellEscape` | Giao thức với `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Các cài đặt sẵn có: `Text`, `Int`, `Bool`, `&T`, `List<T>` (nối bằng dấu cách), `Maybe<T>` (`""` khi `None`), `ShellRaw`. | Ràng buộc bắt buộc cho `${expr}` trong `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Cơ chế tùy chọn không trích dẫn nguyên văn làm nền cho `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Trích dẫn thuần túy một lượt theo từng phương ngữ |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Nối các token đã trích dẫn bằng dấu cách |
| `validate_sh` | `fn(s: &Text) -> Bool` | Kiểm tra cặp dấu nháy đơn/kép cân bằng và dấu gạch chéo ngược ở cuối |

## Đường ống định kiểu và bộ chuyển đổi (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` trả về một `Pipeline<Text, Text>` (`len(&self) -> Int` báo cáo số lượng tầng) thực thi xen kẽ các tầng `Command` và các tầng xử lý dòng (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) theo đúng thứ tự khai báo. Các tầng `Command` liền kề nhau nối với nhau bằng ống dẫn shell; các tầng xử lý dòng chạy tại vị trí đã khai báo và truyền luồng đầu ra đã biến đổi của chúng vào stdin của bất kỳ lệnh kế tiếp nào với cơ chế xử lý áp lực ngược (backpressure) không chặn, xử lý thoát sớm (broken-pipe) và hỗ trợ hủy bỏ. Các đường ống chỉ gồm lệnh được thực thi trực tiếp và bảo toàn nguyên vẹn mã thoát, stderr cùng các byte thô.

Thực thi đường ống bằng `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)` hoặc `run_with_cancel_in(&ctx, &token, grace)`—bảo toàn ranh giới quyền hạn và môi trường của `ShellContext` đang hoạt động hoặc tường minh xuyên suốt mọi tầng.

`core.shell.transducer` cung cấp các hàm nhà máy hướng shell trên nền `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Danh mục | Thành phần xuất khẩu |
| --- | --- |
| Toán tử không trạng thái | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Toán tử có trạng thái | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Hợp thành | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Bộ thu (Sinks) | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Trình điều khiển | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` tiêu thụ `xs` theo thứ tự và dừng ngay lập tức khi một tầng hoặc bộ thu trả về `ReduceResult.Reduced(acc)`. Đối với các phép gập có trạng thái, hãy ghép cặp `StatefulTransducer.new(initial_state, operation)` với `let (mut state, operation) = stage.into_parts();` rồi truyền `operation` và `&mut state` tới `transduce_stateful`.

## Các DSL lệnh định kiểu (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Cả ba DSL đều mô hình hóa lệnh dưới dạng kiểu tổng đại số với các nguyên tử tinh chỉnh đã xác thực (`parse(Text) -> Result<T, ShellError>`), bộ kết xuất trích dẫn `.render() -> Text` / `.render_for(ShellFlavour) -> Text`, và một hàm thực thi bất đồng bộ hạng nhất (`git`, `docker`, `kubectl`) thực hiện kết xuất và điều phối qua `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Các nguyên tử & enum đã xác thực:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Các biến thể của `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Hàm thực thi:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

- **Các nguyên tử & hàm trợ giúp đã xác thực:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **Các biến thể của `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Hàm thực thi:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

`KubectlCmd<R: KubeResource>` tham số hóa các lệnh bằng một kiểu đánh dấu triển khai `KubeResource`:

| Kiểu đánh dấu | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Các nguyên tử & enum đã xác thực:** `KubeName.parse` (nhãn DNS-1123, ≤ 63 ký tự), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **Các biến thể của `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Gọi `render` trên `Logs` hoặc `Exec` đối với một kiểu đánh dấu tài nguyên có `supports_logs()` / `supports_exec()` là `false` sẽ panic.
- **Hàm thực thi:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Hàm dựng sẵn thuần túy và tiện ích hệ thống tệp (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Các thao tác tệp và PATH dựng sẵn (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Các cài đặt thuần Verum trên nền `core.io.fs` và `core.base.env` tránh việc sinh tiến trình con và trả về các lỗi `Result<..., ShellError>` đồng nhất:

| Nhóm | Các hàm |
| --- | --- |
| Sao chép / di chuyển / xóa | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (dự phòng bằng sao chép+xóa khi khác phân vùng), `rm(path)`, `rm_rf(path)` (thành công ngay cả khi đường dẫn đã vắng mặt) |
| Thư mục | `mkdir(path)`, `mkdir_p(path)` |
| Đọc / ghi | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Truy vấn & PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (kiểm tra `.exe`/`.cmd`/`.bat` trên Windows), `command_exists(&program)` |
| Trợ giúp tạm thời | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Khớp mẫu đường dẫn hệ thống tệp (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` trả về các giá trị `PathBuf` đã sắp xếp theo thứ tự từ điển dưới một thư mục gốc tường minh. `glob`, `glob_files`, `glob_dirs`, và `glob_with_hidden` vận hành từ thư mục làm việc của tiến trình. `*` nằm trong một thành phần đường dẫn, `**` vượt qua các dấu phân tách, `?` khớp một byte không phải dấu phân tách, và `[abc]`/`[!abc]` khớp các lớp ký tự. Quá trình duyệt đi vào các thư mục thật và bỏ qua việc đi xuống qua liên kết tượng trưng; các mẫu không hợp lệ trả về `ShellError.SpawnFailed`.

### Theo dõi đường dẫn (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` thăm dò thư mục hiện tại mỗi 200 ms; `watch_with(pattern, interval, filter)` cấu hình chu kỳ và `WatchFilter` (`default()` bỏ qua các kết quả khớp ban đầu với độ trễ chống dội 100 ms; `with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` có bốn biến thể: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`, `Deleted { path }`, `Renamed { path }` (tất cả đều phơi bày `.path()`).

Hãy khởi động các trình theo dõi bên trong một `AsyncRuntime` đang hoạt động, đọc sự kiện qua `handle.receiver.recv_fut().await` hoặc `handle.for_each(f).await`, và dừng qua `handle.job.kill().await`. Trên macOS, `watch_native(pattern)` sử dụng `kqueue` (đăng ký theo dõi các đường dẫn khớp ban đầu; `Modified` mang dấu thời gian `Maybe.None`). Trên Linux, việc biên dịch inotify gốc hiện thất bại; trên Windows, `watch_native` dự phòng về chế độ thăm dò.

## Tiện ích văn bản thuần túy (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Các lựa chọn thay thế thuần túy chạy nội tiến trình cho việc gọi `grep`, `sed`, `awk`, `sort`, `uniq`, và `wc`:

| Hàm / Kiểu | Chữ ký | Hành vi |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Lọc dòng theo chuỗi con chính xác, không phân biệt hoa thường, hoặc đảo ngược |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Lọc dòng theo regex / trích xuất kết quả khớp đầu tiên trên mỗi dòng khớp |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Thay thế theo nghĩa đen hoặc regex (hỗ trợ tham chiếu ngược `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Thay thế theo nghĩa đen trên từng dòng |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Trích xuất trường đánh chỉ mục từ 0 theo khoảng trắng hoặc dấu phân tách tường minh (`""` nếu thiếu) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Sắp xếp từ điển và loại bỏ trùng lặp liên tiếp |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; triển khai `Clone`, `PartialEq`, `Eq`, `Debug`) | Đếm số dòng, số từ và số byte |
| `column_format` | `(&List<List<Text>>) -> Text` | Trình định dạng bảng tự động tính độ rộng và đệm dấu cách |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Các lớp bọc bộ chuyển đổi tương thích với đường ống |

## Tài nguyên được quản lý bởi CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile`, và `FileLock` là các kiểu `affine` tự động giải phóng các handle hệ điều hành khi bị hủy (`drop`); `SharedFd` cung cấp khả năng chia sẻ đếm tham chiếu giữa các tác vụ bất đồng bộ.

| Kiểu | API chính | Hành vi khi hủy (`drop`) |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Đóng bộ mô tả `File` nền tảng |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Đóng handle và hủy liên kết tệp trừ khi đã được lưu giữ bằng `persist` |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Giải phóng khóa tư vấn toàn tệp và đóng tệp |
| `SharedFd` | `new(ShellFd)`, phương thức nội tại `clone(&self) -> SharedFd` (không phải giao thức `Clone`), `as_raw()`, `is_unique()` | Đóng bộ mô tả khi bản sao cuối cùng bị hủy |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // khóa tư vấn tự động được giải phóng tại đây
```

## Ngữ cảnh, quyền và `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, ngăn xếp DI theo phạm vi và các hàm trợ giúp tự do (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` đóng gói thư mục làm việc, các ghi đè môi trường cộng thêm, phương ngữ shell, nhị phân shell, `PermissionSet`, `MockLayer` tùy chọn, `verbose`, và `dry_run`:

- **Hàm tạo:** `ShellContext.default()`, `ShellContext.for_tests()` (mock rỗng nghiêm ngặt + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Các bộ dựng nối chuỗi:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Các hàm trợ giúp phân giải:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Các hàm trợ giúp tự do:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — mỗi hàm đều đọc `ShellContext` đang hoạt động qua `current_shell_context()` và dẫn xuất một bản sao đã cập nhật mà không làm thay đổi trạng thái toàn tiến trình.

`core.shell.context` duy trì một ngăn xếp `ShellContext` theo phạm vi an toàn luồng được bảo vệ bởi `Mutex`, được tham chiếu bởi `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (khi không thiết lập `.with_context(...)`), và `cwd` / `cd` / `set_env`:

| Hàm / Kiểu | Chữ ký | Hành vi |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Trả về bản sao chụp nhanh của `ShellContext` ở đỉnh ngăn xếp, lùi về `ShellContext.default()` khi ngăn xếp rỗng |
| `push_shell_context` | `fn(ctx: ShellContext)` | Đẩy `ctx` lên làm `ShellContext` đang hoạt động |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Lấy ra và trả về `ShellContext` được đẩy vào gần nhất, nếu có |
| `set_shell_context` | `fn(ctx: ShellContext)` | Thay thế `ShellContext` đang hoạt động ở đỉnh ngăn xếp (hoặc đẩy nó vào khi ngăn xếp rỗng) |
| `reset_shell_context` | `fn()` | Xóa toàn bộ các khung đã cài đặt, khôi phục về `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Lớp bảo vệ RAII đẩy `ctx` khi đi vào và tự động lấy ra khi `Drop` (hoặc sớm hơn qua `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Chạy `body` bên trong `ShellContextGuard.enter(ctx)`, khôi phục ngữ cảnh trước đó khi trả về hoặc khi unwind |

Đối với các tác vụ bất đồng bộ đồng thời đòi hỏi cô lập theo từng tác vụ mà không chạm tới ngăn xếp xung quanh toàn tiến trình, hãy truyền `&ctx` tường minh bằng `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}`, hoặc `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Cài đặt RAII theo phạm vi trên ngăn xếp ShellContext đang hoạt động:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // ShellContext trước đó được khôi phục tại đây

    // Ngữ cảnh tường minh theo từng lời gọi (cô lập theo tác vụ, không làm thay đổi ngăn xếp xung quanh):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Hàm trợ giúp theo phạm vi đồng bộ:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Quyền shell (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` mang các danh sách cho phép tùy chọn độc lập (`run`, `fs_read`, `fs_write`, `net`, `env`) cùng kiểu tổng `PermissionKind` (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Hãy bắt đầu từ `PermissionSet.deny_all()` và bật năng lực qua `with_run`, `with_fs_read`, `with_fs_write`, `with_net`, và `with_env`, hoặc dùng `PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` khớp với một đường dẫn chương trình chính xác hoặc tên cơ sở của nó.
- `check_fs_read` / `check_fs_write` so sánh các đường dẫn tuyệt đối đã chuẩn hóa theo từ vựng với các thư mục nguyên văn (bao gồm cả thư mục con cháu) hoặc các mẫu glob.
- `check_net(host, port)` khớp chính xác tên máy chủ, tên miền ký tự đại diện (`*.example.invalid:443`), và các CIDR IPv4/IPv6 (`[::1]:22`); cổng `0` yêu cầu kiểm tra chỉ riêng máy chủ.
- `check_env` khớp tên biến đầy đủ.
- `parse_frontmatter(source)` phân tích các chỉ thị `// !@permission(...)` lên một đường cơ sở `deny_all()` (hoặc trả về `unrestricted()` khi không có chỉ thị nào).

### `MockLayer` — kiểm thử các script shell {#8-mocklayer-testable-shell-scripts}

Xây dựng một ngữ cảnh giả lập (mock) từ danh sách các giá trị `MockResponse` bằng `MockResponse.success(pattern, stdout)` và `MockResponse.failure(pattern, stderr, code)`:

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

    // Điều phối ngữ cảnh tường minh (không sinh tiến trình con):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Hoặc cài đặt trên ngăn xếp xung quanh theo phạm vi để các hàm trợ giúp lồng nhau kế thừa mock:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` là nghiêm ngặt (`strict_no_match = true`, phát sinh `ShellError.SpawnFailed` khi gặp lệnh không khớp); `MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` cho phép đi qua khi không khớp. Quá trình đối khớp kiểm tra lệnh chính xác trước, sau đó đến chuỗi con, rồi đến ký tự đại diện `"*"`. Khi điều khiển trực tiếp một `MockLayer` trong các bài kiểm thử đơn vị qua `mock.dispatch(&cmd)`, `mock.recorded_calls()` trả về nhật ký các lệnh đã điều phối.

## Tác vụ nền và truyền luồng (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Tác vụ nền (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Gọi `background(command)` hoặc `background_with_grace(command, grace)` bên trong một tác vụ bất đồng bộ đang hoạt động để nhận `JobHandle` (`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Cả `wait()` và `kill()` đều tiêu thụ handle; việc await `JobWait` trả về `Result<ShellResult, ShellError>`.

| Trình điều phối | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Await toàn bộ handle theo thứ tự đầu vào |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Chạy đồng thời mọi lệnh; lỗi không hủy bỏ các lệnh anh em |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Giới hạn số lệnh chạy đồng thời khi `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Hủy các tác vụ đồng cấp ngay khi gặp lỗi hoặc mã thoát khác 0 đầu tiên; chờ dọn dẹp xong trước khi trả về lỗi đầu tiên |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Thực thi nursery có cấu trúc; các mã thoát khác 0 ánh xạ thành `NonZeroExit` theo từng mục |

### Truyền luồng dòng có cận (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` trả về một `LineStream` (`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, các phương thức `collect()` và `for_each(f)`). `StreamConfig` giữ các trường ở trạng thái riêng tư; `StreamConfig.default()` đặt `buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`, `max_memory = 16 MiB`; các cấu hình đặt sẵn `StreamConfig.lossy(cap)` (`DropOldest`) và `StreamConfig.sampled(cap, interval)` (`Sample(interval)`) cùng `OverflowPolicy.DropNewest` và `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` kiểm soát áp lực ngược. `stream_lines(&command)` bọc cơ chế này thành một bộ sinh bất đồng bộ với `max_memory = 0`.

## Lời nhắc tương tác, tiến trình và tín hiệu (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Lời nhắc tương tác (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Hiển thị lời nhắc và đọc một dòng (`input_opt` trả về `Maybe.None` khi gặp EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Trả về `default` khi đầu vào rỗng |
| `input_required` | `(&Text) -> Text` | Nhắc lại cho đến khi khác rỗng |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Nhắc lại và in `× <msg>` cho đến khi trình xác thực trả về `Result.Ok` |
| `password` | `(&Text) -> Text` | Đọc một dòng mật khẩu (các lớp đệm tắt echo của nền tảng hiện chưa thực hiện thao tác gì, nên đầu vào vẫn hiển thị echo cho đến khi các hàm nội tại echo của terminal được nối mạch) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (mặc định `false`) hoặc `[Y/n]` (mặc định `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Chọn menu đánh số (hiển thị từ 1; `multi_select` trả về các chỉ số từ 0) |

### Thanh tiến trình và vòng quay chờ (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, triển khai `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Kết xuất thời gian đã trôi qua và ETA thông qua ký tự về đầu dòng (`\r`).
- `Spinner` (`@must_consume`, triển khai `Drop`): `Spinner.start(label)` sinh một hoạt ảnh bất đồng bộ trên thời gian chạy hiện tại sử dụng `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` trả về một `Future` hủy tác vụ, xóa dòng và in thông điệp cuối cùng.

### Bẫy tín hiệu (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Mục | Chữ ký | Hành vi |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Cài đặt một trình xử lý tín hiệu tiến trình không phụ thuộc môi trường |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Cài đặt trình xử lý cho `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Đăng ký `handler` trên `Int`, `Term`, và `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Cài đặt theo phạm vi với khôi phục RAII thông qua `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Bỏ qua `sig` trong suốt `body`, sau đó đặt lại trạng thái xử lý |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Khôi phục trạng thái xử lý tín hiệu trước đó của OS khi gọi `release()` hoặc `Drop` |

Truyền một tín hiệu không thể bắt (`Signal.Kill` hoặc `Signal.Stop`) tới `trap` hoặc `SignalGuard.install` sẽ trả về `Result.Err(SignalError.Uncatchable(sig))` mà không làm thay đổi trạng thái xử lý tín hiệu của tiến trình.

## Cấu hình script định kiểu tinh chỉnh (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` cung cấp các nguyên tử cấu hình đã phân tích cú pháp giúp từ chối đầu vào không hợp lệ với `ShellError.SpawnFailed`:

| Kiểu | Hợp đồng xác thực | Hàm truy cập |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — yêu cầu ít nhất một phần tử | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — kiểm tra `min <= len <= max`; triển khai `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — khớp `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — từ chối byte NUL (`\0`) nhúng bên trong | `as_text()` |
| `SemVerRef` | `parse(s)` — chuỗi phiên bản ngữ nghĩa | `as_text()` |
| `PortNumber` | `parse(n)` — số nguyên trong `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — tên máy chủ RFC-1123, ≤ 253 ký tự | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 ký tự chữ thường/chữ số/dấu chấm/dấu gạch ngang, không chứa `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — kết hợp `KubeName`, `SemVerRef`, `KubeNamespace`, đường dẫn `.yaml`/`.yml`, và `timeout: PortNumber` | Các trường công khai (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Hàm trợ giúp script (`core.shell.script`) {#script}

Các tiện ích tập trung cho các script shell độc lập `#!/usr/bin/env verum`:

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Trả về các đối số CLI do người dùng cung cấp (loại trừ `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Trả về đối số người dùng thứ `n` (đánh số từ 0) |
| `args_count` | `fn() -> Int` | Số lượng đối số người dùng |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Thoát ngay lập tức với mã `code`, `0`, hoặc `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | In `msg` ra stderr và thoát với mã `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Phân tích phần đầu `// !@permission(...)` thành một `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Đọc `path` và gọi `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Thoát `0` khi `Result.Ok(())`, hoặc in `error: ...` ra stderr và thoát `1` khi `Result.Err` |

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

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` & `default_flavour` đã được bao phủ; các phương thức duyệt ký tự của `Escaper` được kiểm thử ở cấp độ ngôn ngữ) |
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
| `exec`, `interactive` | **unverified** | Chưa có thư mục bộ kiểm thử độc lập |

## Xem thêm {#see-also}

- [Sổ tay: viết script shell](../cookbook/shell-scripting.md) — các công thức thực tế với `core.shell`.
- [Sổ tay: xây dựng công cụ CLI](../cookbook/cli-tool.md) — kết hợp `core.cli` và `core.shell`.
- [Chế độ script](../getting-started/script-mode.md) — script độc lập, shebang và hộp cát `--allow` của CLI.
- [`core.cli`](./cli.md) — phân tích cú pháp và xác minh tham số CLI khai báo.
- [`core.script`](./script.md) — nhúng script Verum bên trong một chương trình chủ Verum.
- [`core.io`](./io.md) — các nguyên thủy tệp và tiến trình nền tảng.
- [`core.context`](./context.md) — lớp nền tiêm phụ thuộc cho `ShellContext`.
