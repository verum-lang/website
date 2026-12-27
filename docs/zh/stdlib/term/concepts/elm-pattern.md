---
sidebar_position: 2
title: "Elm 模式"
description: "Verum 中的 Model / update / view / subscriptions，具备完整的异步集成。"
locale: "zh"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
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
      Sub["订阅<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["渲染"]
    end
```

## 快速开始 {#quick-start}

直接在 `main()` 中驱动一个纯 TEA `update` 状态机，并验证返回的 `Command` 值：

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## `Model` 协议 {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

只有 `update` 和 `view` 是必须实现的，其余方法均提供合理的默认实现。

### `init` {#init}

返回启动时要分发的第一个 `Command`。可用于加载持久化状态、预热缓存或注册一次性问候定时器。

### `update` {#update}

必须是**纯函数**。给定一个 `Msg`，更新 `self` 并返回一个描述*运行时接下来应执行什么操作*的 `Command`。不要在此处直接执行 I/O；请将其具象化为 `Command.Async(future)` 或 `Command.Tick(duration, thunk)`。

### `view` {#view}

关于 `self` 必须是**纯函数**且**确定性的**。每帧最多调用一次；不得在传入的 `Frame` 之外产生任何可变状态修改。

### `handle_event` {#handleevent}

将底层的 `Event` 映射为高层的 `Msg`。返回 `None` 表示忽略该事件。该方法也是过滤不关心事件的合适位置——例如当你的应用仅支持键盘操作时，对 `Event.Mouse(_)` 返回 `None`。

### `subscriptions` {#subscriptions}

声明式地描述运行时在每一帧应轮询的消息源：定时器（`interval`、`every`、`once`）以及自定义的 `AppStream<Msg>` 适配器（`sub_from_stream`）。事件循环会在其协作式 `AppPlan` 队列中跟踪活跃订阅，并在退出时自动释放它们。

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
| `task(fut)` | `task(FetchUsersTask.new(url))`（`fut: F where F: AppFuture<Msg>`） |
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
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## 执行模型 {#execution-model}

`run(model)` 与 `run_async(model)` 均驱动同一个协作式 `run_loop(model)`（`core/term/app/app.vr`）。该循环使用 `model.init()` 与 `model.subscriptions()` 初始化一个活跃的 `List<AppPlan<M.Msg>>` 队列，然后重复执行：

```mermaid
flowchart LR
    R["渲染帧"] --> S["步进 AppPlans<br/>≤64 步 / 计划"]
    S --> U["model.update → 入队 AppPlan"]
    U --> P["事件轮询<br/>16ms 预算"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

每个活跃的 `AppPlan` 都会使用 `noop_context()` 在每次 tick 中最多轮询 64 步（防止消息洪峰饿死渲染），终端输入则按 16 ms 的帧预算（≈ 60 FPS）进行轮询。

在退出时——无论是通过 `Command.Quit`、`Ctrl+C`、输入 EOF 还是终端 I/O 错误——运行时会执行以下步骤：

1. 退出 tick 循环并停止轮询活跃的 `AppPlan` 节点；
2. 调用 `model.on_quit()`；
3. 恢复终端状态（离开备用屏幕、关闭原始模式、显示光标）；
4. 在循环返回时释放剩余的 `AppPlan` 节点，并将 `IoResult<()>` 返回给调用方。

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
