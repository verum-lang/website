---
sidebar_position: 5
title: 测试 TUI 应用
description: "针对 `update` 的单元测试、针对 `view` 的快照测试以及基于虚拟终端的集成测试。"
locale: "zh"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "1ca0ea433fcdc824"
slug: "/zh/docs/stdlib/term/guides/testing-tui"
---

# 测试 TUI 应用 {#testing-tui-applications}

由于 Elm 架构将所有副作用具象化为 `Command` 值，且 `view` 是纯函数，Verum TUI 应用非常便于测试。以下三层测试覆盖了整个技术栈：

## 1. 对 `update` 进行单元测试 {#1-unit-test-update}

下面的两个模型属于**你自己的代码**，而非标准库——TUI 模型可以是任何你在其上实现了 `update` 的记录类型。`CounterModel` 已在模型页面中介绍；`DataModel` 是本文件使用的第二个模型，此处将其完整写出以便代码块独立运行：

```verum
type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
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
    assert_eq(lines[0], "╭─ Counter: 7 ──────────────╮");
    assert_eq(lines[2], "│ ↑ increment · ↓ decrement │");
}
```

`Buffer` 还提供 `from_rect`、`get`、`set_string`、`set_style`、`fill`、`merge` 和 `reset`。

:::caution{title="无内置快照辅助工具"}
`snapshot_assert` 和 `core.test.snapshot` 并不存在——`core/test/` 目录也不存在。请如上所示直接与字面量比对，或自行实现文件读写；标准库中不包含先写入再比对（write-then-diff）的机制。
:::

## 3. 使用虚拟终端进行集成测试 {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="尚未发布"}
本节所述内容目前均未实现。`VirtualTerminal`、`ManualRuntime`、`type_keys`、`expect_row`、`run_one_frame` 和 `block_on_with_fake_clock` 在 `core/` 中均不存在。针对该拟议测试接口的源码搜索结果如下：

```
grep -rlE 'VirtualTerminal|ManualRuntime|type_keys|expect_row|\
run_one_frame|block_on_with_fake_clock' core/ --include='*.vr' | wc -l   # 0
```

下方展示的是此类测试框架的预期形态；目前第 1 层与第 2 层即为全部可用能力，而且由于 `update` 是纯函数且 `view` 渲染到你所拥有的 `Buffer` 中，这两层实际覆盖的范围比表面上看起来要大得多。
:::

对于需要完整“事件 → Msg → 渲染”往返的测试，可以驱动一个模拟终端：

```verum
// 仅展示形态 —— 这些名称均不存在；请参见上方注意事项。
let mut vt = VirtualTerminal.new(80, 24);
let mut app = MyModel.new();

vt.type_keys("hello\n");
vt.run_one_frame(&mut app);
vt.expect_row(0).contains("Hello, hello!");

vt.paste("pasted text");
vt.run_one_frame(&mut app);
vt.expect_row(1).contains("pasted text");
```

这样的 `VirtualTerminal` **将会**拥有一个内存中的 `EscapeWriter`、一个模拟的 `EventStream` 以及一个 `Buffer`，从而通过向其输入事件并运行帧周期来确定性地复现真实终端循环。目前并不存在 `core.term.testing` 模块——整个 `core/term` 仅包含 `app`、`event`、`layout`、`raw`、`render`、`style` 和 `widget`。

### 确定性异步测试 {#deterministic-async}

为了测试 `Command.Async`，可以将运行时的执行器替换为手动执行器：

```verum
// 仅展示形态 —— `ManualRuntime` 和 `block_on_with_fake_clock` 同样不存在。
let mut rt = ManualRuntime.new();
let (done_rx, result) = rt.block_on_with_fake_clock(
    run_async(my_model),
    |events| {
        events.push(Msg.Tick(Instant.from_nanos(0)));
        events.push(Msg.Tick(Instant.from_nanos(0) + Duration.from_secs(1)));
    },
);
```

这样的 `ManualRuntime` **绝不会**调度真实定时器，且 `sleep(d)` **会**立即返回并将模拟时钟推进 `d`。这里的时态非常重要：目前 `core/` 中尚未实现这些功能。

## 该测什么，该跳过什么 {#what-to-test-what-to-skip}

应该测试：

* `update` 中每一条 `Msg` → 状态转移（正常路径 + 边界情况）。
* 每种关键模型形态（空状态、加载中、错误、已填充数据）下的 `view`。
* 命令路由：确保正确的 `Msg` 携带着正确的输入返回 `Command.task`。
* 按键分发器：将组合键映射到对应的 `Msg`。

不要测试：

* 运行时自身的事件循环（信任框架即可）。
* 精确的转义序列字节输出（差异算法未来可能会调整）。
* 依赖真实时钟的计时行为。目前没有可用的虚拟时钟——`ManualRuntime` 只是上文勾勒的设计形态，而非当前可引用的类型——因此请直接针对你的 `update` **返回的** `Command`（`Command.Async`、`Command.Tick`）做断言，将实际等待交给运行时处理。该检查是纯函数级别的，恰好能捕获错误的状态转移；而真正执行休眠（sleep）的测试并不会额外捕获更多问题。

## CI 快照 {#ci-snapshots}

将缓冲区快照提交到 Git 中。当渲染结果发生预期内的变更时，请手动重新生成保存的缓冲区——目前没有自动更新快照的标志——PR 中的 diff 将使变更能够逐行审查。
