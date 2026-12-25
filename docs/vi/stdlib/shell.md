---
sidebar_position: 26
title: "core.shell — viết script shell định kiểu"
description: "Khung viết script shell của Verum — chuỗi thẻ sh#\"...\", Pipeline / Transducer định kiểu, các DSL GitCmd / DockerCmd, bộ mô tả tệp được quản lý bởi CBGR, ngữ cảnh shell định kiểu theo quyền."
status: regression-only
slug: "/vi/docs/stdlib/shell"
locale: "vi"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — viết script shell định kiểu {#core-shell-typed-shell-scripting}

`core.shell` là khung viết script shell của Verum. Nó tương đương về mặt thực
tiễn với `bash` / `zsh` / `fish` cộng thêm kỷ luật định kiểu mà Verum mang lại
cho các tác vụ hệ thống: mọi lệnh đều là một `ShellResult` định kiểu, mọi bộ mô
tả tệp (file descriptor) đều là tài nguyên được quản lý bởi CBGR (tham chiếu thế
hệ dựa trên quyền năng), mọi quyền đều là một năng lực định kiểu, và mọi lệnh
ngoài đều chấp nhận một `MockLayer` cho kiểm thử.

Khung này nhắm tới các script cấp shell (công việc thay thế `bash`) mà không
đánh đổi những bảo đảm kiểm chứng làm nên bản sắc của Verum như một ngôn ngữ
hệ thống. Một script `core.shell` dài 20 dòng có được các kiểu tinh chỉnh, kỷ
luật năng lực và khả năng bật kiểm chứng hình thức song song với tính tiện dụng
quen thuộc của shell.

## 1. Bề mặt nhập một dòng {#1-single-import-surface}

```verum
mount core.shell.*;
```

Sau dòng `mount` duy nhất này, bên gọi có thể truy cập:

- `sh#"..."` — điều phối shell bằng chuỗi thẻ (cấp bộ phân tích cú pháp)
- `sh()` / `sh_check()` / `run()` — các hàm thực thi cấp hàm
- `Executor` — trình chạy lệnh có nhận biết hết hạn / thử lại / hủy bỏ
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — xử lý đồng thời
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — truyền luồng
- `Pipeline<A,B>` — bộ dựng định kiểu cho các đường ống nối tiếp mạch lạc
- `Transducer<A,B>` — các toán tử luồng có thể ghép hợp
- `GitCmd` / `DockerCmd` — các DSL lệnh định kiểu
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — các lệnh dựng sẵn
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — tài nguyên được quản lý bởi CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — các nguyên thủy DI
- `Escaper` / `ShellEscape` / `ShellRaw` — giao thức thoát ký tự
- `ShellResult` / `ShellError` — các kiểu trả về / lỗi

## 2. Ba hàm thực thi {#2-the-three-executor-functions}

| Hàm | Kiểu trả về | Hành vi |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Chạy văn bản shell và thu thập stdout, stderr cùng mã thoát. Lỗi điều phối tạo ra kết quả với mã thoát 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Chạy văn bản shell và trả các lỗi điều phối về cho bên gọi. Tiến trình con đã hoàn tất vẫn giữ mã thoát của nó. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Truyền trực tiếp một `List<Text>` các đối số cho chương trình và thu thập đầu ra. |

Dùng `result.code()`, `result.stdout()` và `result.stderr()` để kiểm tra một
tiến trình đã hoàn tất. Gọi `result.ok()` chuyển một lần thoát không thành công
thành `ShellError.NonZeroExit` kèm lệnh, trạng thái và stderr.

### Thử lại một lệnh {#retrying-a-command}

`Executor.new().sh(&command).await` và `Executor.new().run(&program, args).await`
trả về trạng thái của tiến trình con đã hoàn tất, bao gồm cả mã thoát khác
không. Cấu hình `with_retry(policy)` để coi mã thoát đó là `ShellError.NonZeroExit`.
Vị từ nhận lỗi khi vẫn còn lượt thử khác. Lần điều phối đầu tiên cũng được tính
vào giới hạn. Một lần thử thành công sau đó trả về đầu ra của chính nó. Nếu
việc thử lại bị từ chối hoặc cạn lượt, lỗi cuối cùng được trả về.

`with_timeout(duration)` áp dụng một hạn chót duy nhất xuyên suốt các lần thử
và khoảng lùi (backoff). `with_cancel(token)` cũng chấp nhận việc hủy từ bên
gọi. Cả hai đều có thể ngắt quãng thời gian chờ thử lại. Khi một lệnh đang chạy
bị hủy, trình thực thi dừng tiến trình con và trả về `ShellError.Cancelled`.

Một bên gọi ở mô-đun khác có thể khởi tạo một biến thể `ShellError` hoặc gắn
kết các trường có tên của nó trong `match`. Mọi biến thể đều xác định lệnh
liên quan trong một trường công khai `command: Text`.

| Biến thể | Các trường công khai khác |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Khớp mẫu hệ thống tệp (globbing) {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` trả về các giá trị
`PathBuf` đã sắp xếp cho các kết quả khớp bên dưới một thư mục gốc tường minh.
`glob`, `glob_files` và `glob_dirs` dùng thư mục làm việc của tiến trình và
loại trừ các tên bắt đầu bằng dấu chấm. `glob_with_hidden` cho phép bên gọi bao
gồm chúng. `glob_files` chọn các tệp thông thường và `glob_dirs` chọn các thư
mục. Một liên kết có thể khớp theo loại của đích trỏ tới. Phép duyệt đi vào các
thư mục thực và bỏ qua việc đi xuống qua các liên kết, bao gồm cả liên kết trỏ
về tổ tiên. Một mẫu không hợp lệ trả về `ShellError.SpawnFailed`.

`*` chỉ nằm trong một thành phần đường dẫn. Một `**` ở cuối có thể tiêu thụ
toàn bộ phần đường dẫn còn lại, bao gồm các dấu phân cách. Trong `**/file`, tiền
tố khớp không hoặc nhiều thành phần thư mục đầy đủ. Mẫu này khớp `file` và
`src/file` và loại trừ `profile`. Ký tự đại diện `?` khớp đúng một byte.

## 3. Điều phối shell bằng chuỗi thẻ {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` khởi tạo một giá trị `ShellCommand` mà không chạy nó ngay lập tức;
gọi `.run().await` hoặc `.run_check().await?` để thực thi. Mọi phép nội suy
`${expr}` đều được thoát ký tự tự động qua `Escaper` / `ShellEscape` để các giá
trị nhúng luôn là một token shell an toàn duy nhất. Chỉ dùng `$unsafe{expr}`
bên trong khối `unsafe` khi cố ý ghép nối cú pháp shell đã tin cậy.

## 4. Đường ống định kiểu + bộ biến đổi (transducer) {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` trả về một `Pipeline<Text, Text>` mà các chặng lệnh của nó nối với
nhau bằng ống dẫn shell (`|`) và các chặng dòng (`with_filter`, `with_map`,
`with_take`, `with_drop`, `with_transducer`) chạy theo thứ tự đã khai báo trên
stdout thu được. Một `core.base.iterator.Transducer<A, B>` biến đổi một bộ rút
gọn (reducer) trên `B` thành một bộ rút gọn trên `A`. Mỗi lời gọi tự chọn kiểu
bộ tích lũy của nó.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` tiêu thụ
danh sách theo thứ tự đầu vào. Phép biến đổi đồng nhất truyền từng phần tử tới
đích (sink). Trả về `ReduceResult.Reduced(acc)` sẽ dừng trước phần tử tiếp theo.
Một danh sách rỗng trả về bộ tích lũy ban đầu mà không gọi đích.

Truyền `counter` làm đích để đếm số phần tử từ một số nguyên ban đầu.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` giải phóng phần tử và trả về `ReduceResult.Continue(())`.
Một bộ rút gọn đồng bộ đòi hỏi việc dọn dẹp đồng bộ cho kiểu đầu vào của nó.

Đối với phép gập có trạng thái (stateful fold), truyền riêng phép toán và trạng
thái của bên gọi vào `transduce_stateful(inputs, operation, &mut state, initial, sink)`.
Phép toán nhận đích và tham chiếu khả biến tới trạng thái đúng một lần, trước
phần tử đầu tiên. Bộ rút gọn trả về xử lý các phần tử theo thứ tự và dừng khi
gặp `Reduced`. `StatefulTransducer.new(initial_state, operation)` ghép cặp
chúng để lưu trữ. Dùng `let (mut state, operation) = stage.into_parts();` để thu
hồi cả hai theo giá trị và kiểm tra trạng thái sau phép gập. Nếu bộ tích lũy giữ
một tham chiếu, đối tượng được tham chiếu của nó phải còn sống trong khi kết quả
đang được sử dụng.

## 5. Các DSL lệnh định kiểu — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` và `DockerCmd` là các KIỂU TỔNG với các biến thể kiểu bản ghi, không
phải các builder nối chuỗi: bạn chỉ tên lệnh con và điền các trường của nó.
Chúng cũng không tự thực thi — `render()` tạo ra văn bản lệnh đã được trích dẫn
an toàn, và `sh` chạy nó. Không có `.run()` trên cả hai kiểu, và không có hàm
tạo `GitCmd.log()` / `DockerCmd.build(..)`.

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
    build_args: [("VERSION", "1.2.3")],   // một TRƯỜNG, không phải bước `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

Giá trị của DSL nằm ở khâu KẾT XUẤT: mọi trường đều đi qua quy tắc trích dẫn
của máy chủ (`render_for(flav)` chọn một `ShellFlavour` khác), nên một tên nhánh
hoặc thẻ chứa khoảng trắng hay dấu ngoặc kép không thể thoát khỏi đối số của nó.
Mỗi trường của biến thể ánh xạ tới một cờ hoặc toán hạng định kiểu, nên tên viết
sai chính tả sẽ lộ ra ngay dưới dạng lỗi biên dịch.

## 6. Tài nguyên được quản lý bởi CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` và `SharedFd` sở hữu các handle của hệ điều
hành và tự động giải phóng chúng khi bị hủy (`close`, `unlink`, mở khóa tư vấn)
mà không cần nghi thức `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // khóa độc quyền được giữ trong suốt vòng đời của `lock`
    do_critical_work();
}  // khóa được giải phóng tự động tại đây
```

## 7. Quyền shell {#7-shell-permissions}

Một `PermissionSet` giữ các quy tắc riêng cho việc khởi chạy chương trình, đọc
và ghi đường dẫn, liên hệ máy chủ và truy cập biến môi trường. Xây dựng chính
sách bằng `PermissionSet.deny_all()` và bật từng năng lực mà nó cần. Mỗi phương
thức `with_*` thay thế danh sách cho phép của năng lực đó. Một danh sách rỗng
từ chối mọi yêu cầu cho năng lực đó.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Truyền chính sách tới `ShellContext.with_permissions`. Trình chạy lệnh kiểm tra
chương trình trước khi sinh tiến trình (spawn) và trả về
`ShellError.PermissionDenied` khi kiểm tra thất bại. Quy tắc chương trình chấp
nhận lệnh chính xác hoặc tên gốc (basename) của nó. Quy tắc môi trường khớp
tên biến đầy đủ.

Dùng `with_fs_read` và `with_fs_write` cho quy tắc đường dẫn. Hai phép kiểm tra
so sánh một đường dẫn tuyệt đối sau khi chuẩn hóa từ vựng. Một thư mục nguyên
văn bao phủ các thành phần con cháu của nó. Các mẫu glob như
`/project/out/*.log` chọn các đường dẫn khớp. Liên kết tượng trưng (symlink)
được hệ thống tệp phân giải khi bên gọi sử dụng đường dẫn.

Dùng `with_net` cho máy chủ chính xác, miền đại diện (wildcard) và mạng IPv4
hoặc IPv6. Nối thêm cổng để giới hạn một quy tắc, ví dụ `*.example.invalid:443`
hoặc `[::1]:22`. Bên gọi truyền cổng bằng không yêu cầu phép kiểm tra chỉ theo
máy chủ.

`core.shell.permissions.parse_frontmatter` đọc các chỉ thị `// !@permission(...)`,
bắt đầu với chính sách từ chối tất cả và thu thập các quyền được liệt kê. Một
script không có chỉ thị nào nhận `PermissionSet.unrestricted()`. Đối với quyền
script được CLI cưỡng chế trên cả Tầng 0 và Tầng 1 AOT, hãy dùng frontmatter
`// /// script` TOML `permissions = [...]` và `verum run --allow` / `--deny-all`
(xem [Chế độ script](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — các script shell có thể kiểm thử {#8-mocklayer-testable-shell-scripts}

Lớp giả lập (mock layer) được dựng từ một danh sách các `MockResponse` và trao
cho `ShellContext` bằng một hàm tạo tĩnh — không có builder nối chuỗi
`.mock(pattern, output)`:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` và
`MockResponse.failure(pattern, stderr, code)` là hai hàm tạo. Một mẫu khớp chính
xác trước, sau đó theo chuỗi con; `"*"` là mẫu hứng tất cả.
`ShellContext.lenient_mock([..])` làm điều tương tự nhưng tắt `strict_no_match`,
nên một lệnh không khớp sẽ rơi xuống shell thật thay vì báo lỗi.

:::caution{title="Chưa nối vào hệ thống ngữ cảnh"}
`provide ShellContext = ctx;` hiện chưa tới được `sh()` / `sh_check()`. Cả hai
tự giải quyết ngữ cảnh của chúng bằng cách gọi `ShellContext.default()` Ở BÊN
TRONG (`core/shell/exec.vr`), nên một ngữ cảnh giả lập được cung cấp sẽ được
khởi tạo rồi bị bỏ qua — lệnh vẫn sinh tiến trình thật.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` cũng nói điều tương
tự trong phần chú thích của nó và là một đặc tả `typecheck-pass` chính vì lý do
đó: nó ghim chặt bề mặt khởi tạo — thứ ĐÃ được phát hành — chứ không khẳng
định phần điều phối — thứ chưa hoàn thiện.

Cho đến khi phần nối mạch đó hoàn tất, hãy dùng lớp giả lập qua một
`ShellContext` mà bạn truyền tường minh, và đọc kết quả từ `ShellResult` —
`.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Tác vụ nền {#9-background-jobs}

Gọi `background(command)` hoặc `background_with_grace(command, grace)` bên
trong một tác vụ bất đồng bộ đang chạy. Tác vụ nhận quyền sở hữu văn bản lệnh
và trả về ngay một `JobHandle`. Dùng `command()` để kiểm tra lệnh đã gửi và
`is_finished()` để kiểm tra trạng thái của nó.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Cả `wait()` và `kill()` đều tiêu thụ handle và trả về một future `JobWait`.
Await nó để nhận `Result<ShellResult, ShellError>`. Một lần thoát bình thường
bảo toàn mã thoát của tiến trình, bao gồm cả mã khác không, cùng với stdout và
stderr. Việc hủy có hiệu lực khi được yêu cầu. Một tiến trình đang chạy có
khoảng thời gian ân hạn (grace period) đã chỉ định để kết thúc trước khi thời
gian chạy cưỡng chế kết thúc và thu hồi nó.

`parallel(commands).await` trả về kết quả của từng lệnh theo thứ tự đầu vào.
`parallel_bounded(commands, limit).await` giữ tối đa `limit` lệnh chạy đồng thời
khi giới hạn dương. Cả hai đều bảo toàn trạng thái thoát của từng tiến trình đã
hoàn tất.

`fail_fast(commands).await` trả về các kết quả thành công theo thứ tự đầu vào.
Nếu một lệnh thất bại trong khi một lệnh trước đó vẫn đang chạy, nhóm sẽ hủy
các lệnh ngang hàng và chờ dọn dẹp chúng trước khi trả về lỗi quan sát được đầu
tiên. Một lần thoát khác không cho ra `ShellError.NonZeroExit` với trạng thái
và stderr gốc.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` chạy các lệnh trong một
nursery và trả về một kết quả cho mỗi đầu vào. Một lệnh thoát không thành công
đóng góp một `ShellError.NonZeroExit` tại vị trí của nó. Nursery tự báo cáo các
lỗi tác vụ của riêng nó thông qua `Result` bên ngoài.

## 10. Truyền luồng — bộ đọc dòng có giới hạn {#10-streaming-bounded-line-readers}

Gọi `core.shell.stream.stream_lines_bounded(&command, config).await` từ một
`AsyncRuntime` đang hoạt động. Nó khởi chạy lệnh shell và trả về
`Result<LineStream, ShellError>`. Đầu nhận xuất ra các dòng stdout dạng UTF-8.
Ký tự kết thúc dòng được loại bỏ, và dòng cuối cùng có thể kết thúc tại EOF.
UTF-8 không hợp lệ tạo ra `ShellError.SpawnFailed` mang theo lệnh.

`StreamConfig.default()` đệm tối đa 256 dòng, đọc tối đa 8192 byte mỗi lần và
giới hạn tổng stdout ở mức 16 MiB bao gồm cả ký tự kết thúc dòng. Bộ đệm đầy
khiến bên sản xuất phải chờ. `StreamConfig.lossy(capacity)` hủy bỏ dòng cũ nhất
trong bộ đệm khi đầy. `StreamConfig.sampled(capacity, interval)` giữ dòng đầu
tiên và sau đó một dòng sau mỗi `interval` vị trí. Dung lượng và khoảng cách
phải dương.

`stream.collect().await` rút cạn một `LineStream` thành
`Result<List<Text>, ShellError>`. Await `stream.job.wait()` để lấy trạng thái
thoát của lệnh. Bộ sinh bất đồng bộ `stream_lines(&command)` sử dụng nạp trước
có giới hạn và không có giới hạn tổng số byte.

### Theo dõi đường dẫn {#watching-paths}

`core.shell.watch.watch(pattern)` thăm dò thư mục hiện tại mỗi 200 ms. Dùng
`watch_with(pattern, interval, filter)` để đổi chu kỳ hoặc cấu hình một
`WatchFilter`. Glob chính và mọi mẫu lọc đều khớp các đường dẫn tương đối với
thư mục được theo dõi. Dùng `/` giữa các thành phần trong một glob.

`WatchFilter.default()` bỏ qua các đường dẫn hiện có và dùng cửa sổ chống dội
(debounce) 100 ms. `with_initial(true)` báo cáo các kết quả khớp hiện có dưới
dạng `Created`. `with_pattern(pattern)` thu hẹp thêm các kết quả khớp.
`with_debounce(window)` công bố các thay đổi ròng tại lần quét đầu tiên bằng
hoặc sau khi cửa sổ hết hạn. Một thay đổi quay về trạng thái cũ trước lần quét
đó sẽ không phát sinh sự kiện. Cửa sổ bằng không công bố thay đổi ngay tại lần
quét quan sát thấy chúng. Việc thăm dò so sánh thời gian sửa đổi ở độ phân giải
một giây.

Khởi chạy trình theo dõi bên trong một `AsyncRuntime` đang hoạt động. Trên
macOS, `watch_native(pattern)` dùng kqueue để đăng ký các đường dẫn khớp lúc
khởi động. Một lần đổi tên gốc mang đường dẫn do hệ điều hành báo cáo. Các sửa
đổi gốc mang `Maybe.None` cho cả hai dấu thời gian. Các sửa đổi do thăm dò mang
`Maybe.Some` với dấu thời gian Unix trước đó và hiện tại.

Đọc sự kiện bằng `handle.receiver.recv_fut().await`. Await `handle.job.kill()`
yêu cầu hủy và trả về `ShellError.Cancelled` sau khi worker dừng. Đầu nhận sự
kiện đóng lại khi worker thoát. Await `handle.job.wait()` để quan sát lỗi đăng
ký hoặc lỗi hệ thống tệp.

Backend gốc trên Linux chọn inotify và hiện biên dịch thất bại. Trên Windows,
`watch_native` lùi về trình theo dõi thăm dò, sử dụng `core.io.fs.read_dir` và
`core.io.fs.metadata` được hậu thuẫn bởi các handle tìm kiếm thư mục và truy vấn
thông tin tệp gốc của Windows.

## 11. Tham chiếu chéo {#11-cross-references}

- [Sổ tay → Công cụ CLI](../cookbook/cli-tool.md) — xây dựng
  một ứng dụng CLI hoàn chỉnh với `core.shell`.
- [Sổ tay → Viết script shell](../cookbook/shell-scripting.md) —
  các công thức với `core.shell`.
- [Hướng dẫn thực hành → Công cụ CLI](../tutorials/cli-tool.md) — hướng dẫn
  từng bước.
- [Thư viện chuẩn → io](./io.md) — nền tảng tệp I/O.
- [Thư viện chuẩn → context](./context.md) — cơ chế DI cho
  `ShellContext`.
- [Ngôn ngữ → hệ thống ngữ cảnh](../language/context-system.md) —
  bề mặt ngôn ngữ nền tảng.
- [Kiểu kiến trúc → Capability](../architecture-types/primitives/capability.md)
  — thành phần kiến trúc tương ứng với `PermissionSet`.
