---
sidebar_position: 5
title: 测试 TUI 应用
description: "针对 update 的单元测试、针对 view 的快照测试以及基于虚拟终端的集成测试。"
locale: "zh"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/zh/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "core.term 模型与 Buffer 快照测试指南；core-tests/term/app/command 为 stable 且 core-tests/term/app/accessibility 为 complete，而 Layer 3 渲染与完整应用循环测试套件在 INVENTORY.md 中仍处于 unverified 状态。"
---

# 测试 TUI 应用 {#testing-tui-applications}

由于 Elm 架构将具有副作用的运行时操作具象化为 `Command` 值，且 `view` 是纯函数，Verum TUI 应用非常便于测试。以下三层测试覆盖了整个技术栈：

## 快速开始 {#quick-start}

无需启动终端后端，直接在 `main()` 中运行确定性的模型状态转移：

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. 对 `update` 进行单元测试 {#1-unit-test-update}

下面的两个模型属于**你自己的代码**，而非标准库——TUI 模型可以是任何你在其上实现了 `update` 的记录类型。`CounterModel` 与 `DataModel` 均在此完整写出，以便本页中的每个测试代码块都能独立运行：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // 正确 —— 我们请求了一个任务
        _ => panic("expected Async"),
    }
}
```

因为 `update` 是纯函数，你可以用一系列 `Msg` 驱动完整的用户交互流程，并直接对最终模型状态进行断言——无需任何模拟（mock）。

## 2. 对 `view` 进行快照测试 {#2-snapshot-test-view}

将其渲染到固定大小的缓冲区中，并比对其字符串投影：

`Frame` 没有公开构造函数——测试无法直接构建它——因此快照测试需要向下一层，进入组件所渲染的目标 `Buffer`。`Widget.render(area, buf)` 即为测试接缝：

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` 还提供 `from_rect`、`get`、`set_string`、`set_style`、`fill`、`merge` 和 `reset`。

:::caution{title="无内置快照辅助工具"}
`snapshot_assert` 和 `core.test.snapshot` 并不存在——`core/test/` 目录也不存在。请如上所示直接与字面量比对，或自行实现文件读写；标准库中不包含先写入再比对（write-then-diff）的机制。
:::

## 3. 使用虚拟终端进行集成测试 {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="无虚拟终端测试框架"}
`core.term` 提供七个子模块（`raw`、`event`、`style`、`render`、`layout`、`widget` 和 `app`）。它不提供 `core.term.testing` 模块、虚拟终端测试框架或带虚拟时钟的异步执行器。
:::

若要在内存中测试多步“事件 → `Msg` → 渲染”往返流程，可以直接用 `KeyEvent.press` 构造 `Event` 值（或通过 `core.term.event` 中的 `InputParser` 解码原始字节序列），将其传给 `handle_event` 和 `update`，再将结果模型渲染到 `Buffer` 中：

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### 确定性异步测试 {#deterministic-async}

由于 `core.term.app` 不提供手动执行器或虚拟时钟执行器，请通过对 `update` 返回的 `Command` 值（`Command.Async`、`Command.Tick`、`Command.Batch`、`Command.Sequence`）进行断言，并直接测试底层的 `AppFuture<Msg>` 或辅助函数来验证异步与定时行为。

## 该测什么，该跳过什么 {#what-to-test-what-to-skip}

应该测试：

* `update` 中每一条 `Msg` → 状态转移（正常路径 + 边界情况）。
* 每种关键模型形态（空状态、加载中、错误、已填充数据）下的 `view`。
* 命令路由：确保正确的 `Msg` 返回 `task(...)`（`Command.Async`）以及 `core.term.app.command` 中的其他命令构造器。
* 按键分发器：通过 `handle_event` 将 `Event` / `KeyEvent` 输入映射到对应的 `Msg`。

不要测试：

* 运行时自身的事件循环（信任框架即可）。
* 精确的转义序列字节输出（差异算法未来可能会调整）。
* 依赖真实时钟的计时行为。请针对你的 `update` 返回的 `Command`（`Command.Async`、`Command.Tick`）做断言，将实际等待交给运行时处理。该检查是纯函数级别的，无需休眠即可捕获错误的状态转移。

## CI 快照 {#ci-snapshots}

将缓冲区快照提交到 Git 中。当渲染结果发生预期内的变更时，请手动重新生成保存的缓冲区——目前没有自动更新快照的标志——PR 中的 diff 将使变更能够逐行审查。
