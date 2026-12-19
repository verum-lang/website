---
sidebar_position: 3
title: "事件循环"
description: "事件如何从 termios 向上传递至 `update`，以及异步命令如何往返传回。"
locale: "zh"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "dc0932bb5ec5c7fd"
slug: "/zh/docs/stdlib/term/concepts/event-loop"
---

# 事件循环 {#the-event-loop}

理解运行时的事件循环是推理 TUI 应用性能、事件顺序与并发行为的关键。本页将端到端地带你走过单次循环 tick 的完整流程。

## 单次 tick 流程 {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Main loop
    participant M as Model
    participant D as Dispatcher
    participant C as channel&lt;Msg&gt;

    L->>+L: draw(frame) { model.view(frame) }
    L->>C: try_recv (drain up to 64 msgs)
    C-->>L: msgs
    L->>M: update(msg) per drained msg
    M-->>L: Command
    L->>D: dispatch(Cmd)
    D->>C: send(msg) from spawned async
    U->>K: keypress
    K->>S: byte stream
    L->>S: poll(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>D: dispatch(Cmd)
    L->>L: next tick
```

每次 tick 都按 **渲染 → 排空 → 轮询（render → drain → poll）** 的顺序执行。在无负载情况下，循环会在 `poll` 中阻塞最多一帧的时间（默认为 16 ms），然后在收到事件或超时时解除阻塞——即使在空闲状态下也能维持稳定的 ~60 FPS 节拍，从而确保 `Subscription.interval` 按时触发。

## 帧预算 {#frame-budget}

默认帧预算为 16 ms（~60 FPS）。若需选择其他帧率，目前只能通过包装应用并替换轮询超时时间来调整；下一版本将通过传给 `run` 的 `AppOptions` 公开该配置。

## 消息优先级 {#message-priority}

在单次 tick 内部，排空操作运行在事件轮询**之前**。这意味着由 `Command.Async` 或订阅产生的消息会率先到达，并能在处理用户的下一次按键之前更新模型状态。排空数量具有上限（默认 64 条），因此即使出现行为异常的流也不会饿死用户输入。

## 异步命令——往返过程 {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|Command.Async(fut)| D[dispatch]
    D -->|spawn_detached| Task
    Task -->|fut.await| Msg2[Msg value]
    Msg2 -->|try_send| C["channel&lt;Msg&gt;"]
    C --> Loop
    Loop -->|update| NewCmd
```

* 来自 `core.async.task` 的 **`spawn_detached`** 会将该 future 放入执行器；该任务受与应用循环相同的 `CancellationToken` 控制。
* **`try_send`** 在热路径上是无锁的（单次推入 MPSC 队列并唤醒）。
* 如果应用正在退出，令牌会翻转为已取消状态，任务提前返回——不会向已拆除的通道投递任何消息。

## 订阅——往返过程 {#subscriptions-round-trip}

每个 `Subscription` 变体在启动时都会被提升为一个独立任务：

| 变体 | 任务主体 |
|---|---|
| `Interval(d, f)` | `loop { sleep(d).await; tx.try_send(f()) }` |
| `Every(d, f)` | `loop { sleep(d).await; tx.try_send(f(Instant.now())) }` |
| `Once(d, f)` | `sleep(d).await; tx.try_send(f())` |
| `StreamSub(s)` | `for await x in s { tx.try_send(x) }` |
| `Batch([s…])` | 为每个嵌套订阅各派生一个独立任务 |

所有任务在每次 `try_send` 前后都会检查 `cancel.is_cancelled()`，因此 `Quit` 或 `Ctrl+C` 能够干净地拆除所有任务。

## 顺序保证 {#ordering-guarantees}

* 单次 `update` 调用产出的命令，会严格按照你在 `Batch`/`Sequence` 中编写的顺序进行分发。
* `Sequence(a, b)` 保证 `a` 完成后才开始执行 `b`。
* `Batch(a, b)` 不作顺序保证；两者的交错执行顺序是任意的。
* 在单次 tick 内部，消息按 FIFO（先进先出）顺序从通道排空。

## 全局热键 {#global-hotkeys}

无论 `handle_event` 如何实现，运行时都会拦截以下热键：

* `Ctrl+C` → 优雅退出（类似于发送 SIGINT）。
* （计划中）`Ctrl+Z` → 配合 SIGTSTP/SIGCONT 挂起 / 恢复。

你无法通过重写 `handle_event` 先匹配 `Ctrl+C` 并吞掉它来禁用该行为——运行时的检查发生在 `handle_event` *之前*，因此仅靠 `handle_event` **无法**阻止 `Ctrl+C` 退出应用。未来的 `AppOptions { intercept_ctrl_c: false }` 选项将公开此控制能力。

## 背压 {#backpressure}

默认通道是无界的——高速异步生产者可能会超过事件循环的排空速度。如果存在此类顾虑，请使用 `core.async.stream.StreamExt` 中的 `throttle`/`debounce` 方法对生产者进行包装：

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` 接收一个拥有所有权的 `Heap<dyn Stream<Item = Msg>>`。请传入本身已具备该类型的流。例如，对 `stream_once(7)` 经节流后的流应用 `Heap.new`，生成的是包含其具体类型的堆对象；若直接将该值传入 `sub_from_stream`，则会触发 `E400` 错误。
