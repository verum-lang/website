---
sidebar_position: 3
title: "事件循环"
description: "事件如何从 termios 向上传递至 update，以及异步命令如何往返传回。"
locale: "zh"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/zh/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "core.term 事件循环的概念指南；core-tests/term/app/command 为 stable，core-tests/term/app/accessibility 为 complete，core-tests/term/event/{keys, types} 与 app/prompt 已在解释器下通过（partial），而完整的实时 TTY 循环执行需要单独验证。"
---

# 事件循环 {#the-event-loop}

理解运行时的事件循环是推理 TUI 应用性能、事件顺序与并发行为的关键。本页将端到端地带你走过单次循环 tick 的完整流程。

## 快速开始 {#quick-start}

构造 `Event.Key` 与 `Event.Resize` 输入，并检查它们的事件分类辅助方法：

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## 单次 tick 流程 {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户
    participant K as 内核 (tty)
    participant S as EventStream
    participant L as 主循环
    participant Q as AppPlan 队列
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: 步进活跃计划（每计划最多 64 步，noop_context）
    Q-->>L: 就绪的 Msg
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: 入队 AppPlan
    U->>K: 按键
    K->>S: 字节流
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: 入队 AppPlan
    L->>L: 下一次 tick
```

每次 tick 都按 **渲染 → 步进活跃计划 → 轮询** 的顺序执行。在无负载情况下，`run_loop` 会在 `events.poll_result(frame_budget)` 中阻塞最多一帧的时间（16 ms），然后在收到事件或超时时解除阻塞——即使在空闲状态下也能维持稳定的 ~60 FPS 节拍，从而确保 `Subscription.Interval` 与 `Once` 定时器按时触发。

## 帧预算 {#frame-budget}

在 `run` 与 `run_async` 中，帧预算固定为 16 ms（~60 FPS）。需要自定义轮询超时的应用可直接驱动 `Terminal` 与 `EventStream.poll_result`。

## 消息优先级 {#message-priority}

在单次 tick 内部，活跃的命令和订阅计划会在事件轮询**之前**步进。因此，由 `Command.Async`、定时器或流产生的消息会在处理下一次按键之前更新模型状态。每个计划每 tick 最多执行 64 步，确保高频生产者不会饿死终端输入。

## 异步命令——往返过程 {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["AppPlan 队列"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M["Model.update"]
    M -->|Command| P
```

* `Command.Async` 包装了一个 `Heap<dyn AppFuture<Msg>>`（由 `core.term.app.command` 中的 `task(fut)` 构造），在 `run_loop` 的每次 tick 中使用 `noop_context()` 协作式轮询。
* 当 `poll_msg` 返回 `Poll.Ready(msg)` 时，该消息直接送入 `model.update(msg)`，返回的任何命令都会进入活跃计划队列。
* 遇到 `Command.Quit` 或 `Ctrl+C` 时，`run_loop` 跳出 tick 循环，调用 `model.on_quit()`，并通过 `terminal.restore()` 恢复终端状态。

## 订阅——往返过程 {#subscriptions-round-trip}

`model.subscriptions()` 在启动时被注册为一个活跃的 `AppPlan`：

| 变体 | 运行时行为 |
|---|---|
| `Interval(d, f)` | 每次 tick 检查单调时钟 `Instant.now()`，每经过 `d` 便发出一次 `f()` |
| `Every(d, f)` | 与 `Interval` 相同，并将本次 tick 的 `Instant` 传给 `f(now)` |
| `Once(d, f)` | 经过 `d` 后触发一次 `f()` 并结束 |
| `StreamSub(s)` | 通过 `poll_msg_next` 轮询 `Heap<dyn AppStream<Msg>>`，持续产出元素直至 `Maybe.None` |
| `Batch([s…])` | 将子订阅展开为计划中的并发工作节点 |

当 `Command.Quit` 或 `Ctrl+C` 退出循环时，活跃计划会停止被轮询，随后执行 `model.on_quit()` 与 `terminal.restore()`，并在循环返回时释放剩余的计划。

## 顺序保证 {#ordering-guarantees}

* 单次 `update` 调用产出的命令，会按照你在 `Batch`/`Sequence` 中编写的顺序入队。
* `Sequence(a, b)` 保证 `a` 完成后才开始执行 `b`。
* `Batch(a, b)` 扇出子命令，不作严格的完成顺序保证。
* 在单次 tick 内部，就绪节点按 FIFO 顺序在每计划 64 步上限内依次处理。

## 全局热键 {#global-hotkeys}

无论 `handle_event` 如何实现，运行时都会拦截以下热键：

* `Ctrl+C` → 优雅退出（退出循环，调用 `model.on_quit()`，并恢复终端）。
* 配合 `SIGTSTP`/`SIGCONT` 的 `Ctrl+Z` 挂起 / 恢复未实现。

`Ctrl+C` 检查运行在 `handle_event` *之前* 且无条件生效，因此 `handle_event` 无法将其屏蔽。

## 背压 {#backpressure}

由于每个活跃计划每 tick 最多步进 64 次，高速流可能会占满其每 tick 预算。请使用 `core.async.stream.StreamExt` 中的 `throttle`/`debounce` 包装高频生产者：

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` 接收一个拥有所有权的 `Heap<dyn AppStream<Msg>>`。请传入本身已具备该 trait 对象类型的流。例如，对 `stream_once(7)` 经节流后的流应用 `Heap.new`，生成的是包含其具体类型的堆对象；若直接将该值传入 `sub_from_stream`，则会触发 `E400` 错误。
