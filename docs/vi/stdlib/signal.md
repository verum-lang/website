---
sidebar_position: 3
title: signal
description: "Luồng tín hiệu hợp nhất bất đồng bộ, cách xử lý tín hiệu tiến trình và bộ bảo vệ tín hiệu có phạm vi trên Linux và macOS."
status: partial
status_detail: "core-tests/signal có độ bao phủ trình thông dịch một phần trên các biến thể Signal và số hiệu tín hiệu POSIX; luồng tín hiệu bất đồng bộ và bộ bảo vệ tiến trình được kiểm tra trong bộ kiểm thử tuân thủ ngôn ngữ."
locale: "vi"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/vi/docs/stdlib/signal"
---

# `core.signal` — Xử lý tín hiệu hệ điều hành {#core-signal-os-signal-handling}

Xử lý tín hiệu tiến trình trong Verum được tổ chức thành ba tầng trải qua Vòng 3 (`core.sys.signal` và `core.signal`) và Vòng 5 (`core.shell.signal`). Trên Linux và macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`), `core.signal` cung cấp các đăng ký nhận tín hiệu bất đồng bộ có tính hợp nhất được hậu thuẫn bởi trình theo dõi nhân thuộc sở hữu tiến trình, trong khi `core.sys.signal` phơi bày các định danh tín hiệu, hàm gọi lại đồng bộ và cách xử lý thô.

| Tầng | Mô-đun | Vòng | Nền tảng | Trường hợp sử dụng chính |
|---|---|---|---|---|
| **Cách xử lý & hàm gọi lại** | `core.sys.signal` | Vòng 3 | Linux, macOS (số `Signal` cũng được ánh xạ trên Windows) | ADT `Signal`, `SignalFlag`, cách xử lý thô (`ignore_signal`, `reset_signal`, `raise_signal`), hàm gọi lại tự động không bắt giữ (`on_signal`), và đăng ký có phạm vi bắt giữ trạng thái (`SignalRegistration`). |
| **Luồng hợp nhất bất đồng bộ** | `core.signal` | Vòng 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | Bộ chờ bất đồng bộ một lần (`ctrl_c`, `terminate`, `hup`, `shutdown_signals`, `wait_for`) và `SignalStream` đa tín hiệu (`AsyncIterator`). |
| **Bộ bảo vệ RAII cho shell** | `core.shell.signal` | Vòng 5 | Linux, macOS | Lớp bọc CLI và tập lệnh: `SignalGuard` (`@must_consume` `affine`), `trap`, `with_trap`, `cleanup_on_exit`. |

```mermaid
flowchart LR
    K["Kernel watch<br/>Linux rt_sigaction / macOS kqueue EVFILT_SIGNAL"]
    SYS["core.sys.signal<br/>Signal · SignalFlag · SignalRegistration · on_signal"]
    SIG["core.signal<br/>signal_stream · SignalStream · shutdown_signals"]
    SH["core.shell.signal<br/>SignalGuard · trap · with_trap"]
    K --> SYS
    K --> SIG
    SYS --> SIG
    SYS --> SH
```

## Chọn API xử lý tín hiệu {#choosing-a-signal-api}

| Nhu cầu | API | Nền tảng / vòng đời |
| --- | --- | --- |
| Phối hợp tắt êm dịu hoặc tải lại trong các máy chủ bất đồng bộ (`select`, `CancellationToken`) | `core.signal` (`shutdown_signals`, `ctrl_c`, `signal_stream`, `SignalStream`) | Linux & macOS; luồng bất đồng bộ hợp nhất được nhân theo dõi |
| Bộ xử lý bắt giữ trạng thái được điều phối tất định trên một luồng đã chọn | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux & macOS; đăng ký có phạm vi với thăm dò tường minh |
| Cờ toàn tiến trình không bắt giữ trạng thái hoặc hàm gọi lại gọn nhẹ | `core.sys.signal.on_signal` + `SignalFlag` | Chi phí tối thiểu; cờ nguyên tử được thiết lập từ ngữ cảnh tín hiệu |
| Bỏ qua hoặc khôi phục cách xử lý tín hiệu mặc định của nhân (`SIGPIPE`, `SIGINT`) | `ignore_signal`, `reset_signal`, `raise_signal` (`core.sys.signal`) | Kiểm soát trực tiếp cách xử lý của tiến trình |
| Bẫy tín hiệu có phạm vi cho CLI / tập lệnh với khôi phục tự động khi thoát | `core.shell.signal` (`SignalGuard`, `trap`, `with_trap`, `cleanup_on_exit`) | Linux & macOS; bộ bảo vệ RAII `affine` `@must_consume` |

---

## Khởi động nhanh {#quick-start}

### Siêu dữ liệu tín hiệu thuần và trạng thái `SignalFlag` (chạy được không cần tín hiệu hệ điều hành) {#pure-signal-helpers}

```verum
mount core.sys.signal.{Signal, SignalFlag};

fn main() {
    let sig = Signal.Term;
    assert_eq(sig.name(), "SIGTERM");
    assert(sig.is_catchable());
    assert(!Signal.Kill.is_catchable());

    let flag = SignalFlag.new();
    assert(!flag.is_set());
    flag.set();
    assert(flag.take());
    assert(!flag.is_set());
    print(f"signal ok: {sig.name()} ({sig.to_raw()})\n");
}
```

### Tắt máy chủ êm dịu với `select` và `CancellationToken` {#graceful-server-shutdown-with-select-and-cancellationtoken}

Kết hợp `shutdown_signals()` với `CancellationTokenSource` từ `core.async.cancellation` để `SIGINT`, `SIGTERM`, hoặc `SIGHUP` khởi phát quá trình rút cạn có phối hợp trên toàn bộ worker đang hoạt động:

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // Chấp nhận kết nối hoặc xử lý các đơn vị công việc cho đến khi bị hủy.
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // Bỏ qua SIGPIPE để các socket ngắt kết nối trả về lỗi thay vì giết tiến trình.
    let _ = ignore_signal(Signal.Pipe);

    let shutdown = CancellationTokenSource.new();
    let worker_token = shutdown.token();

    select {
        result = serve(worker_token).await => {
            match result {
                Result.Ok(()) => print("Server exited normally"),
                Result.Err(msg) => print(f"Server error: {msg}"),
            }
        },
        sig = shutdown_signals().await => {
            let received: Signal = sig?;
            print(f"Received {received.name()}, starting graceful shutdown");
            shutdown.cancel();
        },
    }

    Result.Ok(())
}
```

### Tải lại cấu hình trực tiếp khi nhận `SIGHUP` {#live-configuration-reload-on-sighup}

Giữ một `SignalStream` mở liên tục qua nhiều lần phát tín hiệu để tải lại cấu hình mà không cần khởi động lại tiến trình:

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

async fn watch_reloads() -> Result<(), SignalStreamError> {
    let mut stream: SignalStream = signal_stream(&[Signal.Hup, Signal.Term])?;

    while let Maybe.Some(item) = stream.next().await {
        match item? {
            Signal.Hup => {
                print("Reloading configuration after SIGHUP");
                reload_config();
            },
            Signal.Term => {
                print("Stopping reload watcher after SIGTERM");
                break;
            },
            _ => {},
        }
    }

    Result.Ok(())
}
```

---

## Định danh `Signal` (`core.sys.signal`) {#signal-identifiers-core-sys-signal}

`Signal` biểu diễn các tín hiệu POSIX chuẩn (với ánh xạ sự kiện điều khiển console cho `to_raw` và `from_raw` trên Windows). Kiểu này cài đặt `Debug`, `Display`, `PartialEq`, `Eq`, `Clone`, và `Copy`.

### Các biến thể và số hiệu theo nền tảng {#variants-and-platform-numbers}

| Biến thể | Tên POSIX | Linux | macOS | `to_raw()` trên Windows | Bắt được | Ý nghĩa |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | Có | Ngắt kết nối terminal hoặc tải lại cấu hình |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0` (`CTRL_C_EVENT`) | Có | Ngắt tương tác (`Ctrl+C`) |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | Có | Thoát từ bàn phím (`Ctrl+\`) |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | Có | Lệnh máy không hợp lệ |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | Có | Hủy tiến trình |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | Có | Ngoại lệ dấu phẩy động |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **Không** | Kết thúc tiến trình vô điều kiện |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | Có | Tham chiếu bộ nhớ không hợp lệ |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | Có | Ghi vào đường ống hoặc socket không có bên đọc |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | Có | Bộ đếm báo thức hết hạn |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2` (`CTRL_CLOSE_EVENT`) | Có | Yêu cầu kết thúc êm dịu |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | Có | Tín hiệu người dùng định nghĩa 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | Có | Tín hiệu người dùng định nghĩa 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | Có | Tiến trình con dừng hoặc kết thúc |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | Có | Tiếp tục một tiến trình đang tạm dừng |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **Không** | Tạm dừng tiến trình vô điều kiện |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | Có | Dừng từ terminal (`Ctrl+Z`) |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | Có | Kích thước cửa sổ terminal thay đổi |

### Các phương thức của `Signal` {#signal-methods}

| Phương thức | Chữ ký | Hành vi |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | Trả về số hiệu tín hiệu thô trên nền tảng đích (`-1` cho các tín hiệu không được hỗ trợ trên Windows). |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | Chuyển số hiệu tín hiệu trên nền tảng đích sang `Signal`, hoặc `Maybe.None` nếu không nhận diện được (`0`, `2`, và `6` ánh xạ sang `Int`, `Term`, và `Abort` trên Windows). |
| `name` | `pure fn name(&self) -> Text` | Trả về tên POSIX chuẩn tắc (`"SIGHUP"`, `"SIGINT"`, …, `"SIGWINCH"`). Cũng được dùng bởi `Display` và `Debug`. |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | Trả về `false` đối với `Signal.Kill` và `Signal.Stop`, và `true` cho mọi biến thể khác. |

---

## Chờ bất đồng bộ và truyền luồng (`core.signal`) {#asynchronous-waiting-and-streaming-core-signal}

Mọi thành phần trong `core.signal` chỉ được biên dịch khi điều kiện `@cfg(any(target_os = "linux", target_os = "macos"))` đúng.

### Các hàm bất đồng bộ một lần {#one-shot-async-functions}

| Hàm | Chữ ký | Hoàn tất khi |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | Lần phát `Signal.Int` đầu tiên sau khi đăng ký |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | Lần phát `Signal.Term` đầu tiên sau khi đăng ký |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | Lần phát `Signal.Hup` đầu tiên sau khi đăng ký |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | Lần phát đầu tiên của `Signal.Int`, `Signal.Term`, hoặc `Signal.Hup` |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | Lần phát đầu tiên khớp bất kỳ tín hiệu nào trong `signals`; trả về `SignalStreamError.EmptySubscription` nếu lát cắt rỗng |

### Đăng ký liên tục (`SignalStream`) {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` xác thực mọi tín hiệu được yêu cầu trước khi cài đặt bất kỳ trình theo dõi nhân nào, loại bỏ các mục trùng lặp, làm mới từng trình theo dõi để ghi nhận kỷ nguyên bắt đầu của bên đăng ký, và trả về một `SignalStream`.

| Phương thức / Cài đặt | Chữ ký | Hành vi |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | Tạo một con trỏ đăng ký độc lập trên các trình theo dõi nhân thuộc sở hữu tiến trình. |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | Thăm dò không chặn. Chiếm mutex bảng đăng ký tiến trình, rút cạn các trình theo dõi nhân theo thứ tự con trỏ vòng tròn (round-robin), và trả về `Maybe.Some(signal)` hoặc `Maybe.None`. |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | Thăm dò bất đồng bộ. Trả về `Maybe.None` ngay lập tức cho một luồng rỗng; ngược lại thăm dò `try_next()` và ngủ bất đồng bộ 20 ms khi yên tĩnh. |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | Cài đặt `core.async.async_iterator.AsyncIterator`, ủy quyền cho `SignalStream.next()`. |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` cài đặt `Display` và `Debug`. Lỗi thăm dò và đăng ký không bao giờ tự tổng hợp một lần phát tín hiệu giả.

| Biến thể | Nguyên nhân |
|---|---|
| `Uncatchable(Signal)` | Yêu cầu đăng ký `Signal.Kill` hoặc `Signal.Stop`. Được xác thực trước khi cài đặt bất kỳ trình theo dõi nào. |
| `OperatingSystem(Signal, OSError)` | Cài đặt hoặc rút cạn `SignalWatch` của nền tảng thất bại với lỗi hệ điều hành. |
| `Poisoned` | Mutex bảng đăng ký tín hiệu toàn tiến trình bị nhiễm độc do panic trong khi đang giữ khóa. |
| `SequenceExhausted(Signal)` | Bộ đếm kỷ nguyên phát 64-bit của `Signal` bị tràn; các thông báo đang chờ vẫn được giao trước khi lỗi này nổi lên. |
| `EmptySubscription` | `wait_for(&[])` được gọi với lát cắt tín hiệu rỗng. |

### Ngữ nghĩa phát tín hiệu và quyền sở hữu {#delivery-and-ownership-semantics}

- **Thông báo hợp nhất:** Nhiều lần phát từ hệ điều hành giữa hai lần thăm dò chỉ làm tăng kỷ nguyên một lần cho mỗi lượt rút cạn nhân không rỗng. `SignalStream` là luồng thông báo, không phải bộ đếm không mất dữ liệu cho từng lời gọi `kill(2)` riêng lẻ.
- **Con trỏ độc lập:** Hai giá trị `SignalStream` chồng lấn cùng đăng ký một tín hiệu đều theo dõi kỷ nguyên quan sát riêng của mình. Thăm dò một luồng sẽ tăng kỷ nguyên dùng chung mà không tiêu thụ thông báo đang chờ của luồng kia.
- **Không phát lại các lần gửi trước đó:** Tạo một luồng sẽ thiết lập mốc nền tại kỷ nguyên hiện tại nên các tín hiệu phát ra trước `signal_stream(...)` sẽ không bị phát lại.
- **Công bằng vòng tròn (round-robin):** Mỗi lời gọi `try_next()` xoay con trỏ bắt đầu để một tín hiệu ồn ào không thể bỏ đói các tín hiệu khác trong cùng đăng ký.
- **Trình theo dõi suốt vòng đời tiến trình:** Các trình theo dõi được cài đặt qua `core.signal` sống trong một bảng đăng ký toàn tiến trình và tiếp tục tồn tại ngay cả sau khi các giá trị `SignalStream` riêng lẻ bị hủy. Nếu một yêu cầu đa tín hiệu thất bại giữa chừng trong lúc cài đặt ở nhân, các trình theo dõi đã cài đặt trước đó vẫn thuộc quyền sở hữu của bảng đăng ký. Hãy phối hợp mọi lời gọi trực tiếp tới `ignore_signal`, `reset_signal`, hoặc `SignalRegistration.install` với chủ sở hữu này.

---

## Cách xử lý và hàm gọi lại đồng bộ (`core.sys.signal`) {#dispositions-and-synchronous-callbacks-core-sys-signal}

Dùng trực tiếp `core.sys.signal` khi bạn cần điều khiển cách xử lý thô, một cờ nguyên tử an toàn tín hiệu, hàm gọi lại tự động cấp tiến trình, hoặc hàm gọi lại có phạm vi bắt giữ trạng thái cục bộ.

### Hàm tự do {#free-functions}

| Hàm | Chữ ký | Nền tảng & hành vi |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Cài đặt một hàm gọi lại tiến trình không môi trường trên Linux/macOS. Một worker bất đồng bộ nền (`dispatch_async_worker`) thăm dò các trình theo dõi mỗi 10 ms và chạy bộ xử lý một lần cho mỗi lô đã hợp nhất. Đăng ký lại sẽ thay thế hàm gọi lại. Closure bắt giữ biến trả về `SignalError.RequiresOwnedRegistration(sig)`. |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | Cài đặt `SIG_IGN` trên Linux/macOS (hoặc cập nhật trình theo dõi tự động đang hoạt động). Từ chối `Kill` và `Stop`. Thường dùng cho `Signal.Pipe`. |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | Khôi phục `SIG_DFL` trên Linux/macOS (hoặc cập nhật trình theo dõi tự động đang hoạt động). Từ chối `Kill` và `Stop`. |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | Gửi `sig` tới tiến trình hiện tại qua `kill(getpid(), signum)`. Có thể trả về trước khi worker tự động hoàn tất việc gọi hàm gọi lại. |

### `SignalFlag` — cờ nguyên tử an toàn tín hiệu {#signalflag-atomic-signal-safe-flag}

Vì `raise_signal` có thể trả về trước khi worker tín hiệu nền chạy hàm gọi lại `on_signal`, hãy truyền đạt trạng thái hoàn thành từ bộ xử lý về vòng lặp chính qua `SignalFlag` (hậu thuẫn bởi `AtomicBool` với thứ tự `Acquire`/`Release`/`AcqRel`; cài đặt `Debug` và `Display`):

| Phương thức | Chữ ký | Thứ tự & hành vi |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | Tạo một cờ chưa đặt (`false`). An toàn trong các ràng buộc `static`. |
| `set` | `fn set(&self)` | Đặt cờ (`Release`). |
| `clear` | `fn clear(&self)` | Xóa cờ (`Release`). |
| `take` | `fn take(&self) -> Bool` | Đọc nguyên tử giá trị trước đó và đặt lại về `false` (`AcqRel`). |
| `is_set` | `fn is_set(&self) -> Bool` | Đọc trạng thái cờ hiện tại (`Acquire`). |

```verum
mount core.sys.signal.{Signal, SignalFlag, on_signal};

static STOP_REQUESTED: SignalFlag = SignalFlag.new();

fn mark_stop() {
    STOP_REQUESTED.set();
}

fn run_loop() {
    let _ = on_signal(Signal.Int, mark_stop);
    while !STOP_REQUESTED.is_set() {
        do_unit_of_work();
    }
    print("Exiting after SIGINT");
}
```

### `SignalRegistration` — hàm gọi lại có phạm vi bắt giữ trạng thái {#signalregistration-scoped-capturing-callbacks}

Trên Linux và macOS, `SignalRegistration` là một tài nguyên `affine` sở hữu cả trình theo dõi cách xử lý của hệ điều hành lẫn một hàm gọi lại đồng bộ `fn()` **có thể bắt giữ dữ liệu cục bộ** còn hợp lệ trong suốt thời gian sống của đăng ký:

| Phương thức | Chữ ký | Hành vi |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | Giữ chỗ độc quyền cách xử lý hệ điều hành cho `sig` và gắn `handler`. |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | Tráo bằng một hàm gọi lại mới; mọi thông báo đang chờ sẵn sẽ gọi hàm thay thế. |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | Rút cạn trình theo dõi trên **chính luồng đang gọi**. Trả về `Result.Ok(true)` sau khi gọi `handler` một lần cho một lô không rỗng, hoặc `Result.Ok(false)` khi yên tĩnh. |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | Khôi phục tường minh cách xử lý hệ điều hành từng có hiệu lực trước khi cài đặt. |
| `Drop` | `fn drop(&mut self)` | Tự động khôi phục cách xử lý trước đó khi đăng ký bị hủy. |

Trong khi một `SignalRegistration` đang hoạt động, nó nắm quyền sở hữu độc quyền đối với cách xử lý hệ điều hành của tín hiệu đó: các trình theo dõi khác, `ignore_signal`, và `reset_signal` không thể ghi đè nó cho đến khi `close()` hoặc drop khôi phục lại cách xử lý.

### `SignalError` {#signalerror}

`SignalError` cài đặt `Debug`, `Display`, `Describable`, `PartialEq`, và `Eq`.

| Biến thể | Nguyên nhân |
|---|---|
| `Uncatchable(Signal)` | Cố gắng xử lý, bỏ qua hoặc đặt lại `Signal.Kill` hoặc `Signal.Stop`. |
| `InvalidSignal(Int)` | Số hiệu tín hiệu nền tảng không nhận diện được. |
| `RequiresOwnedRegistration(Signal)` | Đã truyền closure bắt giữ biến vào `on_signal` hoặc `SignalGuard.install`; hãy dùng `SignalRegistration.install` thay thế. |
| `RegistrationFailed(Int)` | Cài đặt/khôi phục trình theo dõi nhân hoặc `sigaction` thất bại, hoặc cách xử lý đã bị giữ chỗ độc quyền. |
| `RaiseFailed(Signal, Int)` | `kill(2)` thất bại kèm mã `errno` của hệ điều hành. |
| `Unsupported(Signal)` | Thao tác không có backend trên nền tảng đích (ví dụ: Windows). |

---

## Bộ bảo vệ RAII cho shell (`core.shell.signal`) {#shell-raii-guards-core-shell-signal}

Đối với tiện ích CLI và tập lệnh, `core.shell.signal` (Vòng 5) xếp chồng các bộ bảo vệ RAII có theo dõi thế hệ lên trên `core.sys.signal`:

| Thành phần | Chữ ký | Hành vi |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | Giữ một thế hệ đăng ký tín hiệu; `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(mut self)`, và `Drop`. Giải phóng bộ bảo vệ hiện tại sẽ khôi phục cách xử lý hệ điều hành trước đó; giải phóng một bộ bảo vệ đã bị thay thế sẽ giữ nguyên bộ xử lý mới hơn đang hoạt động. |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Cài đặt bộ xử lý tiến trình không bắt giữ biến (bí danh cho `on_signal`). |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | Cài đặt bộ xử lý cho `Signal.Int`. |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | Cài đặt bộ xử lý cho `Signal.Term`. |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | Cài đặt `handler` cho `Signal.Int`, `Signal.Term`, và `Signal.Hup`. |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | Cài đặt `handler` qua `SignalGuard` trong suốt thời gian chạy `body()`, rồi giải phóng bộ bảo vệ (panic nếu cài đặt thất bại). |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | `with_trap` chuyên biệt cho `Signal.Int`. |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | Bỏ qua `sig` trong suốt `body()` và khôi phục `SIG_DFL` sau đó. |

---

## Giới hạn hiện tại và trạng thái {#current-limitations-and-status}

:::warning{title="Bộ xử lý bắt giữ biến trên Linux AArch64 độc lập (freestanding)"}
Một tệp nhị phân gốc Linux AArch64 độc lập cài đặt bộ xử lý `SignalRegistration` có bắt giữ biến hiện thất bại ở bước liên kết vì các đường dẫn cấp phát closure và ngoại lệ của nó tham chiếu tới các ký hiệu bộ nhớ, I/O và lưu trữ cục bộ luồng POSIX. Các bộ xử lý không bắt giữ biến và các bản dựng có host không bị ảnh hưởng.
:::

- **Phạm vi Windows:** `Signal.to_raw` và `Signal.from_raw` ánh xạ `Int`, `Term`, và `Abort` trên Windows, nhưng `core.signal` và các API hàm gọi lại/cách xử lý trong `core.sys.signal` chỉ có backend trên Linux và macOS (`SignalError.Unsupported` trên các đích khác).
- **Quyền sở hữu cách xử lý độc quyền:** Tại một thời điểm chỉ có một trình theo dõi nhân (bảng đăng ký toàn cục của `core.signal`, `on_signal`, hoặc một `SignalRegistration`) được giữ chỗ cách xử lý hệ điều hành của một tín hiệu.

| Mô-đun | Trạng thái | Bộ kiểm thử |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## Xem thêm {#see-also}

- **[`core.sys`](/vi/docs/stdlib/sys)** — các tầng lời gọi hệ thống nền tảng, `OSError`, và nội bộ `SignalWatch`.
- **[`core.async`](/vi/docs/stdlib/async)** — `select`, `AsyncIterator`, `CancellationToken`, và bộ định thời.
- **[`core.shell`](/vi/docs/stdlib/shell)** — hàm trợ giúp viết tập lệnh và `core.shell.signal`.
- **[`core.sync`](/vi/docs/stdlib/sync)** — nguyên thủy nguyên tử hậu thuẫn `SignalFlag` và `DeliveryEpoch`.
- **[`core.runtime`](/vi/docs/stdlib/runtime)** — nhóm worker điều khiển các hàm gọi lại tín hiệu tự động.
