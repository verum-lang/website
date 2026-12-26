---
sidebar_position: 2
title: "Elm 模式"
description: "Verum 中的 Model / update / view / subscriptions，具备完整的异步集成。"
locale: "zh"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
slug: "/zh/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "core.term.app 中 Model / Command / Subscription 架构的概念指南；core-tests/term/app/command 为 stable 且 core-tests/term/app/accessibility 为 complete，而完整事件循环与提示框在 INVENTORY.md 中仍处于 unverified 状态。"
---

# Verum 中的 Elm 模式 {#the-elm-pattern-in-verum}

Verum 的 TUI 框架围绕 Elm 架构（TEA）构建：一个纯状态转换函数、一个纯视图函数，以及对运行时应执行的具有副作用的运行时操作（命令）的具象化描述——这与 Verum 的编译期计算属性不同。选择 TEA 不仅出于风格考量——它还让框架能够为你开箱即得地提供结构化并发、确定性测试以及安全取消能力。

```mermaid
flowchart LR
    subgraph Runtime
      E["事件<br/>键盘 / 鼠标 / 调整大小"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[("新状态")]
      Cmd --> Disp["分发<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["订阅<br/>Interval · Stream · Signal"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["渲染"]
    end
```

## `Model` 协议 {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

只有 `update` 和 `view` 是必须实现的，其余方法均提供合理的默认实现。

### `init` {#init}

返回启动时要分发的第一个 `Command`。可用于加载持久化状态、预热缓存或注册一次性问候定时器。

### `update` {#update}

必须是**纯函数**。给定一个 `Msg`，更新 `self` 并返回一个描述*运行时接下来应执行什么操作*的 `Command`。不要在此处直接执行 I/O；请将其具象化为 `Command.Async(future)` 或 `Command.Tick(duration, msg)`。

### `view` {#view}

关于 `self` 必须是**纯函数**且**确定性的**。每帧最多调用一次；不得在传入的 `Frame` 之外产生任何可变状态修改。

### `handle_event` {#handleevent}

将底层的 `Event` 映射为高层的 `Msg`。返回 `None` 表示忽略该事件。该方法也是过滤不关心事件的合适位置——例如当你的应用仅支持键盘操作时，对 `Event.Mouse(_)` 返回 `None`。

### `subscriptions` {#subscriptions}

声明式地描述运行时应为你持续维护的消息源：定时器、流、信号处理器。每个返回的 `Subscription` 都会被提升为一个独立任务，并监听全局的 `CancellationToken`。

### `on_quit` {#onquit}

在事件循环退出之后、终端状态恢复之前调用。可用于刷新持久化状态、记录最终摘要等。

## 命令——对外的运行时操作 {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // 同步 thunk
    | Async(Heap<dyn AppFuture<Msg>>)         // 异步 future
    | Batch(List<Command<Msg>>)                     // 并行扇出
    | Sequence(List<Command<Msg>>)                  // 串行链
    | Tick(Duration, fn() -> Msg)                   // 延迟 thunk
    | Quit;                                         // 退出运行时
```

### 构建器 {#builders}

| 工厂函数 | 示例 |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(async { fetch(url).await })` |
| `batch([a, b])` | 并行触发两者 |
| `sequence([a, b])` | `a` 完成后再启动 `b` |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | 一次性定时器 |
| `quit()` | 优雅关闭 |

### 组合子 {#combinators}

`Command` 提供了一种应用函子（applicative）风格的 DSL：

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // 扇出（并行）
    .then(perform(|| Msg.Ready));       // 串行
```

`and` 会吸收 `Noop` 并展平嵌套的 `Batch`；`then` 会展平嵌套的 `Sequence`。两者均保留原有的顺序语义。

## 订阅——传入的事件流 {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

若需每 60 ms 触发一次动画 tick，请将类型为 `fn() -> Msg` 的回调传给 `interval(Duration.from_millis(60), on_tick)`。
若需将时钟与文件系统监听器组合，请将该监听器拥有的流传递给订阅。

```verum
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## 执行模型 {#execution-model}

在内部，`run(model)` 会执行 `block_on(run_async(model))`。异步版本会创建一个 `CancellationTokenSource` 以及一个无界的 `Msg` 多生产者单消费者（MPSC）通道，在运行时上派生初始命令，然后进入事件循环：

```mermaid
flowchart LR
    R["渲染"] --> D["排空<br/>try_recv ×N"]
    D --> P["事件轮询<br/>16ms 预算"]
    P --> R
    P --> U["对 Event→Msg 执行 update"]
    U --> Disp["分发 Cmd"]
    Disp --> D
```

每次 tick 的排空（drain）数量存在上限（默认为 64 条消息），以防止消息洪峰饿死渲染。每帧预算默认为 16 ms（≈ 60 FPS）。

在退出时——无论是通过 `Command.Quit`、`Ctrl+C` 还是 `view` 引发异常——运行时会执行以下步骤：

1. 取消 `CancellationToken`（所有订阅和异步命令都会被唤醒，并在下一次检查时感知到取消状态）；
2. 调用 `model.on_quit()`；
3. 恢复终端状态（离开备用屏幕、关闭原始模式、显示光标）；
4. 将事件循环的 `IoResult<()>` 返回给调用方。

## 测试 `update` {#testing-update}

由于 `update` 是纯函数，单元测试非常简单：

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

`view` 函数同样可以通过模拟的 `Frame`/`Buffer` 进行测试。快照测试会将生成的 `Buffer.to_lines()` 与版本库中保存的预期输出进行比对——详见[测试指南](../guides/testing-tui.md)。
