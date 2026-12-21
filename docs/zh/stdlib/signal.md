---
title: signal
description: 在 Linux 与 macOS 上订阅进程信号
status: partial
locale: "zh"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/zh/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

在 Linux 与 macOS 上，使用 `core.signal` 等待某个进程信号，或在多次信号投递期间保持订阅开启。信号名称来自 `core.sys.signal.Signal`。

## 等待单个信号 {#wait-for-one-signal}

| 函数 | 成功结果 |
| --- | --- |
| `ctrl_c()` | 收到 `Signal.Int` 后返回 `()` |
| `terminate()` | 收到 `Signal.Term` 后返回 `()` |
| `hup()` | 收到 `Signal.Hup` 后返回 `()` |
| `shutdown_signals()` | 首个观测到的 `Signal.Int`、`Signal.Term` 或 `Signal.Hup` |
| `wait_for(signals)` | 所提供切片中的任意一个信号 |

每个函数均为异步函数，并返回错误类型为 `SignalStreamError` 的 `Result`（`ctrl_c`、`terminate` 和 `hup` 返回 `Result<(), SignalStreamError>`；`shutdown_signals` 和 `wait_for` 返回 `Result<Signal, SignalStreamError>`）。传入空切片时，`wait_for` 返回 `SignalStreamError.EmptySubscription`。

## 保持订阅开启 {#keep-a-subscription-open}

`signal_stream(signals)` 会注册所请求的信号并返回 `Result<SignalStream, SignalStreamError>`。终端应用可以一次性订阅窗口大小变化信号，并将该流与其他输入一并保持。

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- 当有待处理的通知时，`stream.try_next()` 返回 `Result.Ok(Maybe.Some(signal))`；若没有则返回 `Result.Ok(Maybe.None)`。它会获取注册表锁并立即返回，不会阻塞等待信号投递。
- `stream.next().await` 在收到投递时返回 `Maybe.Some(Result.Ok(signal))`，在轮询失败时返回 `Maybe.Some(Result.Err(error))`。空流会立即返回 `Maybe.None`。当没有待处理信号时，活跃流会在异步休眠 20 ms 后再次轮询。
- `SignalStream` 实现了项类型为 `Result<Signal, SignalStreamError>` 的 `AsyncIterator`。

每个订阅均从当前的投递状态开始。两个重叠的订阅都可以观测到后续的投递，且轮询其中一个不会消耗另一个的通知。在输入中重复同一个信号只会为该信号创建一个订阅。多次信号投递可能会合并为一次通知。

## 注册与错误 {#registration-and-errors}

进程会在其整个生命周期内保留每一个内核监听（watch），即便单个流已被析构亦然。若直接修改同一信号的处置方式（disposition），请与该所有权持有者做好协调。如果注册一组信号时中途失败，已经成功注册的信号仍归进程所有。

`SignalStreamError.Uncatchable(signal)` 用于标识 `Signal.Kill` 或 `Signal.Stop`。`SignalStreamError.OperatingSystem(signal, error)` 保留了在注册或轮询监听时产生的平台错误。`SignalStreamError.Poisoned` 表示注册表锁已中毒（poisoned）。`SignalStreamError.SequenceExhausted(signal)` 表示该信号的通知序列已耗尽。

## 自动回调 {#automatic-callbacks}

在 macOS 与 Linux 上，`core.sys.signal.on_signal(signal, handler)` 会注册一个无捕获的同步 `fn()`。运行时工作线程接收操作系统通知并调用当前回调。在工作线程运行之前，进程可能已收到同一信号的多次实例；回调对该批次仅执行一次。后续注册会替换未来投递所用的回调。

`raise_signal` 可能在工作线程调用回调之前就已返回。需要观测回调完成的调用方可以等待由处理函数更新的原子计数器或 `core.sys.signal.SignalFlag`（`set()`、`clear()`、`take()`、`is_set()`）。

`core.shell.signal.SignalGuard.install(signal, handler)` 会将回调与一个守卫（guard）关联起来。释放当前守卫会恢复先前的操作系统信号处置方式。释放较旧的守卫则会让其替代回调继续保持激活。若传入捕获了数据的回调，`on_signal` 会返回 `SignalError.RequiresOwnedRegistration(signal)`。如需控制此类回调在何时何地运行，请使用作用域注册（scoped registration）。

## 作用域回调投递 {#scoped-callback-delivery}

在 macOS 与 Linux 上，`core.sys.signal.SignalRegistration.install(signal, handler)` 会获取一个监听并在 `affine` 注册对象中保存同步的 `fn()`。只要所捕获的数据在注册期间保持有效，处理函数即可捕获数据。在需要运行该处理函数的线程上调用 `dispatch_pending()`。针对非空批次信号执行一次回调后它会返回 `Result.Ok(true)`；当监听静默时返回 `Result.Ok(false)`。

`registration.replace(handler)` 返回带有新回调的注册对象。新回调会接收任何尚未处理的通知。`close()`（或丢弃该注册对象）会恢复先前的信号处置方式。作用域注册会阻止其他监听以及底层的 `ignore_signal` 和 `reset_signal` 操作更改其处置方式。在没有活跃监听时，`ignore_signal` 会安装操作系统的忽略动作，而 `reset_signal` 会恢复其默认动作。两者均会拒绝 `Signal.Kill` 和 `Signal.Stop`。

目前，安装了捕获型处理函数的独立（freestanding）原生 Linux AArch64 应用会在链接阶段停止。其内存分配与异常路径引用了内存与 I/O 函数以及 POSIX 线程局部存储（TLS）API。