---
sidebar_position: 3
title: "signal — 操作系统信号处理"
description: "在 Linux 与 macOS 上提供异步合并信号流、进程信号处置以及作用域信号守卫。"
status: partial
status_detail: "core-tests/signal 针对 Signal 变体与 POSIX 信号编号具备 partial 解释器覆盖；异步信号流与进程守卫在语言一致性测试套件中有所验证。"
locale: "zh"
canonicalId: "stdlib/signal"
canonicalSha256: "1d14fa15cc7f4df2"
slug: "/zh/docs/stdlib/signal"
---

# `core.signal` — 操作系统信号处理 {#core-signal-os-signal-handling}

Verum 中的进程信号处理划分为跨越 Ring 3（`core.sys.signal` 与 `core.signal`）和 Ring 5（`core.shell.signal`）的三层架构。在 Linux 与 macOS（`@cfg(any(target_os = "linux", target_os = "macos"))`）上，`core.signal` 提供由进程级内核监视器支持的异步合并信号订阅，而 `core.sys.signal` 暴露信号标识符、同步回调以及原始信号处置（disposition）。

| 层级 | 模块 | 所属环 | 平台 | 主要用途 |
|---|---|---|---|---|
| **处置与回调** | `core.sys.signal` | Ring 3 | Linux、macOS（`Signal` 编号在 Windows 上亦有映射） | `Signal` 代数数据类型、`SignalFlag`、原始处置（`ignore_signal`、`reset_signal`、`raise_signal`）、自动非捕获回调（`on_signal`）以及作用域捕获注册（`SignalRegistration`）。 |
| **异步合并流** | `core.signal` | Ring 3 | `@cfg(any(target_os = "linux", target_os = "macos"))` | 一次性异步等待器（`ctrl_c`、`terminate`、`hup`、`shutdown_signals`、`wait_for`）与多信号 `SignalStream`（`AsyncIterator`）。 |
| **Shell RAII 守卫** | `core.shell.signal` | Ring 5 | Linux、macOS | CLI 与脚本包装器：`SignalGuard`（`@must_consume` `affine`）、`trap`、`with_trap`、`cleanup_on_exit`。 |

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

## 选择信号处理 API {#choosing-a-signal-api}

| 需求 | API | 平台 / 生命周期 |
| --- | --- | --- |
| 在异步服务端中协调优雅停机或重载（`select`、`CancellationToken`） | `core.signal`（`shutdown_signals`、`ctrl_c`、`signal_stream`、`SignalStream`） | Linux 与 macOS；由内核监视支持的合并式异步流 |
| 在指定线程上确定性分发的捕获型处理函数 | `core.sys.signal.SignalRegistration` + `dispatch_pending()` | Linux 与 macOS；带显式轮询的作用域注册 |
| 进程级非捕获标志或轻量级回调 | `core.sys.signal.on_signal` + `SignalFlag` | 极低开销；在信号上下文中设置原子标志 |
| 忽略或恢复内核默认信号处置（`SIGPIPE`、`SIGINT`） | `ignore_signal`、`reset_signal`、`raise_signal`（`core.sys.signal`） | 直接控制进程信号处置 |
| 退出作用域时自动恢复的作用域化 CLI / 脚本 trap | `core.shell.signal`（`SignalGuard`、`trap`、`with_trap`、`cleanup_on_exit`） | Linux 与 macOS；`@must_consume` `affine` RAII 守卫 |

---

## 快速开始 {#quick-start}

### 纯信号元数据与 `SignalFlag` 状态（无需操作系统信号即可运行） {#pure-signal-helpers}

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

### 使用 `select` 与 `CancellationToken` 实现优雅停机 {#graceful-server-shutdown-with-select-and-cancellationtoken}

将 `shutdown_signals()` 与来自 `core.async.cancellation` 的 `CancellationTokenSource` 结合使用，使得 `SIGINT`、`SIGTERM` 或 `SIGHUP` 能够在活跃工作协程间发起协调排空：

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.{Signal, ignore_signal};
mount core.async.cancellation.{CancellationToken, CancellationTokenSource};

async fn serve(token: CancellationToken) -> Result<(), Text> {
    while !token.is_cancelled() {
        // 接受连接或处理工作单元，直到被取消。
        break;
    }
    Result.Ok(())
}

async fn run_service() -> Result<(), SignalStreamError> {
    // 忽略 SIGPIPE，使断开的套接字返回错误而不是终止进程。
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

### 在 `SIGHUP` 时实时重载配置 {#live-configuration-reload-on-sighup}

在多次信号投递期间保持持久的 `SignalStream` 开启，以在不重启进程的情况下重载配置：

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

## `Signal` 标识符（`core.sys.signal`） {#signal-identifiers-core-sys-signal}

`Signal` 表示标准 POSIX 信号（在 Windows 上为 `to_raw` 与 `from_raw` 提供控制台控制事件映射）。它实现了 `Debug`、`Display`、`PartialEq`、`Eq`、`Clone` 和 `Copy`。

### 变体与平台编号 {#variants-and-platform-numbers}

| 变体 | POSIX 名称 | Linux | macOS | Windows `to_raw()` | 可捕获 | 含义 |
|---|---|---:|---:|---:|---|---|
| `Signal.Hup` | `SIGHUP` | `1` | `1` | `-1` | 是 | 终端挂断或配置重载 |
| `Signal.Int` | `SIGINT` | `2` | `2` | `0`（`CTRL_C_EVENT`） | 是 | 交互式中断（`Ctrl+C`） |
| `Signal.Quit` | `SIGQUIT` | `3` | `3` | `-1` | 是 | 键盘退出（`Ctrl+\`） |
| `Signal.Ill` | `SIGILL` | `4` | `4` | `-1` | 是 | 非法指令 |
| `Signal.Abort` | `SIGABRT` | `6` | `6` | `6` | 是 | 进程中止 |
| `Signal.Fpe` | `SIGFPE` | `8` | `8` | `-1` | 是 | 浮点异常 |
| `Signal.Kill` | `SIGKILL` | `9` | `9` | `-1` | **否** | 无条件终止进程 |
| `Signal.Segv` | `SIGSEGV` | `11` | `11` | `-1` | 是 | 无效内存引用 |
| `Signal.Pipe` | `SIGPIPE` | `13` | `13` | `-1` | 是 | 向无读取者的管道或套接字写入 |
| `Signal.Alarm` | `SIGALRM` | `14` | `14` | `-1` | 是 | 闹钟定时器到期 |
| `Signal.Term` | `SIGTERM` | `15` | `15` | `2`（`CTRL_CLOSE_EVENT`） | 是 | 优雅终止请求 |
| `Signal.Usr1` | `SIGUSR1` | `10` | `30` | `-1` | 是 | 用户自定义信号 1 |
| `Signal.Usr2` | `SIGUSR2` | `12` | `31` | `-1` | 是 | 用户自定义信号 2 |
| `Signal.Child` | `SIGCHLD` | `17` | `20` | `-1` | 是 | 子进程停止或终止 |
| `Signal.Cont` | `SIGCONT` | `18` | `19` | `-1` | 是 | 继续已停止的进程 |
| `Signal.Stop` | `SIGSTOP` | `19` | `17` | `-1` | **否** | 无条件暂停进程 |
| `Signal.Tstp` | `SIGTSTP` | `20` | `18` | `-1` | 是 | 终端暂停（`Ctrl+Z`） |
| `Signal.Winch` | `SIGWINCH` | `28` | `28` | `-1` | 是 | 终端窗口大小改变 |

### `Signal` 方法 {#signal-methods}

| 方法 | 签名 | 行为 |
|---|---|---|
| `to_raw` | `pure fn to_raw(&self) -> Int` | 返回目标平台的原始信号编号（在 Windows 上不支持的信号返回 `-1`）。 |
| `from_raw` | `pure fn from_raw(signum: Int) -> Maybe<Signal>` | 将目标平台信号编号转换为 `Signal`，若无法识别则返回 `Maybe.None`（在 Windows 上 `0`、`2` 与 `6` 分别映射为 `Int`、`Term` 与 `Abort`）。 |
| `name` | `pure fn name(&self) -> Text` | 返回规范 POSIX 名称（`"SIGHUP"`、`"SIGINT"`、…、`"SIGWINCH"`）。同样被 `Display` 与 `Debug` 使用。 |
| `is_catchable` | `pure fn is_catchable(&self) -> Bool` | 对 `Signal.Kill` 与 `Signal.Stop` 返回 `false`，对其余所有变体返回 `true`。 |

---

## 异步等待与信号流（`core.signal`） {#asynchronous-waiting-and-streaming-core-signal}

`core.signal` 中的所有条目仅在 `@cfg(any(target_os = "linux", target_os = "macos"))` 成立时编译。

### 一次性异步函数 {#one-shot-async-functions}

| 函数 | 签名 | 完成条件 |
|---|---|---|
| `ctrl_c` | `async fn ctrl_c() -> Result<(), SignalStreamError>` | 订阅后首次收到 `Signal.Int` 投递 |
| `terminate` | `async fn terminate() -> Result<(), SignalStreamError>` | 订阅后首次收到 `Signal.Term` 投递 |
| `hup` | `async fn hup() -> Result<(), SignalStreamError>` | 订阅后首次收到 `Signal.Hup` 投递 |
| `shutdown_signals` | `async fn shutdown_signals() -> Result<Signal, SignalStreamError>` | 首次收到 `Signal.Int`、`Signal.Term` 或 `Signal.Hup` 投递 |
| `wait_for` | `async fn wait_for(signals: &[Signal]) -> Result<Signal, SignalStreamError>` | 首次收到匹配 `signals` 中任一信号的投递；若切片为空则返回 `SignalStreamError.EmptySubscription` |

### 持久订阅（`SignalStream`） {#persistent-subscriptions-signalstream}

`signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` 会在安装任何内核监视器之前校验每一个请求的信号，对重复条目去重，刷新每个监视器以记录订阅者的起始纪元（epoch），并返回一个 `SignalStream`。

| 方法 / 实现 | 签名 | 行为 |
|---|---|---|
| `signal_stream` | `fn signal_stream(signals: &[Signal]) -> Result<SignalStream, SignalStreamError>` | 基于进程拥有的内核监视器创建一个独立的订阅游标。 |
| `SignalStream.try_next` | `fn try_next(&mut self) -> Result<Maybe<Signal>, SignalStreamError>` | 非阻塞轮询。获取进程注册表互斥锁，按轮询游标顺序排空内核监视器，返回 `Maybe.Some(signal)` 或 `Maybe.None`。 |
| `SignalStream.next` | `async fn next(&mut self) -> Maybe<Result<Signal, SignalStreamError>>` | 异步轮询。若为空流则立即返回 `Maybe.None`；否则轮询 `try_next()`，并在静默期间异步休眠 20 ms。 |
| `AsyncIterator` | `type Item = Result<Signal, SignalStreamError>` | 实现 `core.async.async_iterator.AsyncIterator`，委托给 `SignalStream.next()`。 |

### `SignalStreamError` {#signalstreamerror}

`SignalStreamError` 实现了 `Display` 与 `Debug`。轮询与注册失败绝不会伪造信号投递。

| 变体 | 原因 |
|---|---|
| `Uncatchable(Signal)` | 订阅请求了 `Signal.Kill` 或 `Signal.Stop`。会在安装任何监视器之前提前校验。 |
| `OperatingSystem(Signal, OSError)` | 安装或排空平台 `SignalWatch` 时发生操作系统错误。 |
| `Poisoned` | 进程全局信号注册表互斥锁在锁定期间因 panic 而中毒。 |
| `SequenceExhausted(Signal)` | `Signal` 的 64 位投递纪元计数器发生溢出；待处理的通知仍会在该错误暴露前投递完毕。 |
| `EmptySubscription` | 使用空信号切片调用了 `wait_for(&[])`。 |

### 投递与所有权语义 {#delivery-and-ownership-semantics}

- **合并通知：** 在两次轮询之间的多次操作系统投递只会按每次非空内核排空推进一次纪元。`SignalStream` 是通知流，而不是逐次 `kill(2)` 调用的无损计数器。
- **独立游标：** 订阅同一信号的两个重叠 `SignalStream` 值各自追踪自己已观测到的纪元。轮询其中一个会推进共享状态，而不会消耗另一个的待处理通知。
- **不重放历史投递：** 创建流时会以当前纪元确立基线，因此调用 `signal_stream(...)` 之前投递的信号不会被重放。
- **轮询公平性：** 每次 `try_next()` 调用都会轮换其起始游标，使高频噪声信号无法饿死同一订阅中的其他信号。
- **进程生命周期监视器：** 通过 `core.signal` 安装的监视器存放在进程全局注册表中，即使单个 `SignalStream` 值被丢弃，这些监视器仍保持安装状态。如果多信号请求在内核安装中途失败，已安装的监视器仍归注册表所有。请将任何直接调用 `ignore_signal`、`reset_signal` 或 `SignalRegistration.install` 的操作与该所有者协调使用。

---

## 信号处置与同步回调（`core.sys.signal`） {#dispositions-and-synchronous-callbacks-core-sys-signal}

当你需要原始信号处置控制、信号安全的原子标志、自动进程回调或捕获局部状态的作用域回调时，请直接使用 `core.sys.signal`。

### 自由函数 {#free-functions}

| 函数 | 签名 | 平台与行为 |
|---|---|---|
| `on_signal` | `fn on_signal(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 在 Linux/macOS 上安装不捕获环境的进程回调。后台异步工作协程（`dispatch_async_worker`）每 10 ms 轮询一次监视器，并在每个合并批次上运行一次处理函数。重新注册会替换原有回调。捕获闭包会返回 `SignalError.RequiresOwnedRegistration(sig)`。 |
| `ignore_signal` | `fn ignore_signal(sig: Signal) -> Result<(), SignalError>` | 在 Linux/macOS 上安装 `SIG_IGN`（或更新活跃的自动监视器）。拒绝 `Kill` 与 `Stop`。常用于 `Signal.Pipe`。 |
| `reset_signal` | `fn reset_signal(sig: Signal) -> Result<(), SignalError>` | 在 Linux/macOS 上恢复 `SIG_DFL`（或更新活跃的自动监视器）。拒绝 `Kill` 与 `Stop`。 |
| `raise_signal` | `fn raise_signal(sig: Signal) -> Result<(), SignalError>` | 通过 `kill(getpid(), signum)` 向当前进程发送 `sig`。可能会在自动工作协程完成调用回调之前返回。 |

### `SignalFlag` — 原子信号安全标志 {#signalflag-atomic-signal-safe-flag}

由于 `raise_signal` 可能在后台信号工作协程运行 `on_signal` 回调之前返回，请通过 `SignalFlag`（底层基于采用 `Acquire`/`Release`/`AcqRel` 内存序的 `AtomicBool`；实现了 `Debug` 与 `Display`）将完成状态从处理函数传递给主循环：

| 方法 | 签名 | 内存序与行为 |
|---|---|---|
| `SignalFlag.new` | `fn new() -> SignalFlag` | 创建一个未置位标志（`false`）。可在 `static` 绑定中安全使用。 |
| `set` | `fn set(&self)` | 置位标志（`Release`）。 |
| `clear` | `fn clear(&self)` | 清除标志（`Release`）。 |
| `take` | `fn take(&self) -> Bool` | 原子地读取先前值并重置为 `false`（`AcqRel`）。 |
| `is_set` | `fn is_set(&self) -> Bool` | 读取当前标志状态（`Acquire`）。 |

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

### `SignalRegistration` — 作用域捕获回调 {#signalregistration-scoped-capturing-callbacks}

在 Linux 与 macOS 上，`SignalRegistration` 是一个 `affine` 资源，同时拥有操作系统处置监视器以及一个**可捕获**在注册期间有效局部数据的同步 `fn()` 回调：

| 方法 | 签名 | 行为 |
|---|---|---|
| `SignalRegistration.install` | `fn install(sig: Signal, handler: fn()) -> Result<SignalRegistration, SignalError>` | 独占保留 `sig` 的操作系统处置并绑定 `handler`。 |
| `replace` | `fn replace(mut self, handler: fn()) -> SignalRegistration` | 换入新的回调；任何已经待处理的通知都将调用替换后的新回调。 |
| `dispatch_pending` | `fn dispatch_pending(&self) -> Result<Bool, SignalError>` | 在**当前调用线程**上排空监视器。对非空批次调用一次 `handler` 后返回 `Result.Ok(true)`；无信号时返回 `Result.Ok(false)`。 |
| `close` | `fn close(&mut self) -> Result<(), SignalError>` | 显式恢复安装前处于活跃状态的操作系统处置。 |
| `Drop` | `fn drop(&mut self)` | 当注册对象被丢弃时自动恢复先前的操作系统处置。 |

在 `SignalRegistration` 处于活跃状态期间，它独占持有该信号操作系统处置的所有权：在 `close()` 或析构恢复原处置之前，其他监视器、`ignore_signal` 与 `reset_signal` 均无法覆写它。

### `SignalError` {#signalerror}

`SignalError` 实现了 `Debug`、`Display`、`Describable`、`PartialEq` 和 `Eq`。

| 变体 | 原因 |
|---|---|
| `Uncatchable(Signal)` | 试图处理、忽略或重置 `Signal.Kill` 或 `Signal.Stop`。 |
| `InvalidSignal(Int)` | 未识别的平台信号编号。 |
| `RequiresOwnedRegistration(Signal)` | 向 `on_signal` 或 `SignalGuard.install` 传入了捕获闭包；请改用 `SignalRegistration.install`。 |
| `RegistrationFailed(Int)` | 内核监视器或 `sigaction` 安装/恢复失败，或者该信号处置已被其他对象独占保留。 |
| `RaiseFailed(Signal, Int)` | `kill(2)` 失败，携带平台 `errno` 错误码。 |
| `Unsupported(Signal)` | 该操作在目标平台上没有后端支持（例如 Windows）。 |

---

## Shell RAII 守卫（`core.shell.signal`） {#shell-raii-guards-core-shell-signal}

面向 CLI 工具与脚本，`core.shell.signal`（Ring 5）在 `core.sys.signal` 之上叠加了带代际追踪的 RAII 守卫：

| 条目 | 签名 | 行为 |
|---|---|---|
| `SignalGuard` | `@must_consume public type affine SignalGuard` | 持有信号注册代际；提供 `SignalGuard.install(sig, handler) -> Result<SignalGuard, SignalError>`、`release(mut self)` 与 `Drop`。释放当前守卫会恢复先前的操作系统处置；释放已被取代的旧守卫则会保留较新的处理函数继续生效。 |
| `trap` | `fn trap(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 安装非捕获进程处理函数（`on_signal` 的别名）。 |
| `on_interrupt` | `fn on_interrupt(handler: fn()) -> Result<(), SignalError>` | 为 `Signal.Int` 安装处理函数。 |
| `on_terminate` | `fn on_terminate(handler: fn()) -> Result<(), SignalError>` | 为 `Signal.Term` 安装处理函数。 |
| `cleanup_on_exit` | `fn cleanup_on_exit(handler: fn()) -> Result<(), SignalError>` | 为 `Signal.Int`、`Signal.Term` 与 `Signal.Hup` 安装 `handler`。 |
| `with_trap` | `fn with_trap<T>(sig: Signal, handler: fn(), body: fn() -> T) -> T` | 在 `body()` 执行期间通过 `SignalGuard` 安装 `handler`，随后释放守卫（若安装失败则触发 panic）。 |
| `with_interrupt_trap` | `fn with_interrupt_trap<T>(handler: fn(), body: fn() -> T) -> T` | 专用于 `Signal.Int` 的 `with_trap`。 |
| `with_signal_ignored` | `fn with_signal_ignored<T>(sig: Signal, body: fn() -> T) -> T` | 在 `body()` 期间忽略 `sig`，之后恢复 `SIG_DFL`。 |

---

## 当前限制与状态 {#current-limitations-and-status}

:::warning{title="独立运行（Freestanding）Linux AArch64 捕获型处理函数"}
安装捕获型 `SignalRegistration` 处理函数的独立运行原生 Linux AArch64 二进制文件目前会在链接期失败，因为其闭包分配与异常路径引用了内存、I/O 与 POSIX 线程局部存储符号。非捕获型处理函数与宿主托管构建不受影响。
:::

- **Windows 覆盖范围：** `Signal.to_raw` 与 `Signal.from_raw` 在 Windows 上映射了 `Int`、`Term` 和 `Abort`，但 `core.signal` 与 `core.sys.signal` 中的回调/处置 API 仅在 Linux 和 macOS 上有后端支持（其他目标平台返回 `SignalError.Unsupported`）。
- **独占处置所有权：** 同一时间只能有一个内核监视器（`core.signal` 全局注册表、`on_signal` 或 `SignalRegistration`）保留给定信号的操作系统处置。

| 模块 | 状态 | 测试套件 |
|---|---|---|
| `core.signal` | `partial` | [`core-tests/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/signal) |
| `core.sys.signal` | `partial` | [`core-tests/sys/signal`](https://github.com/verum-lang/verum/tree/main/core-tests/sys/signal) |

---

## 另请参阅 {#see-also}

- **[`core.sys`](/zh/docs/stdlib/sys)** —— 平台系统调用层、`OSError` 与 `SignalWatch` 内部机制。
- **[`core.async`](/zh/docs/stdlib/async)** —— `select`、`AsyncIterator`、`CancellationToken` 与定时器。
- **[`core.shell`](/zh/docs/stdlib/shell)** —— 脚本辅助工具与 `core.shell.signal`。
- **[`core.sync`](/zh/docs/stdlib/sync)** —— 支撑 `SignalFlag` 与 `DeliveryEpoch` 的原子原语。
- **[`core.runtime`](/zh/docs/stdlib/runtime)** —— 驱动自动信号回调的工作线程池。
