---
sidebar_position: 2
title: "API 参考 —— 应用框架"
description: "Model、Command、Subscription、run、run_async、交互式提示以及 OSC 133 无障碍标记。"
status: partial
status_detail: "在解释器下，core-tests/term/app/accessibility 为 complete 且 core-tests/term/app/command 为 stable；core-tests/term/app/{app, prompt, subscription} 具备解释器 partial 覆盖，而实时 TTY 事件循环执行与原生 AOT 对等性将单独跟踪。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/zh/docs/stdlib/term/reference/api-app"
---

# API 参考 —— 应用框架 {#api-reference-application-framework}

第 6 层的全部类型与函数均位于 `core.term.app`（实现分布于 `core.term.app.{app, command, subscription, prompt, accessibility}`）。

## 快速开始 {#quick-start}

使用 `none()`、`quit()`、`.and(...)`、`interval(...)` 和 `sub_batch(...)` 构建并组合带类型的 `Command<Msg>` 与 `Subscription<Msg>` 值：

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## `Model` 协议 {#model-protocol}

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

## `AppMessage<Msg>`

投递给运行时循环的内部消息信封（用户 `Model` 实现仅能观察到 `Self.Msg`）：

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// 自由构建函数（由 core.term.app 重导出）
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// 组合子
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // 扇出并发执行；吸收 Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // 串行执行；展平 Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// 由 `core.term.app` 重导出的自由构建函数：
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="core.term.app 中的订阅构建器别名"}
`core.term.app.subscription` 定义了 `none`、`from_stream` 和 `batch`。伞形模块 `core.term.app` 将它们重导出为 **`sub_none`**、**`sub_from_stream`** 和 **`sub_batch`**，以避免与 `core.term.app.command.{none, batch}` 发生命名冲突。
:::

## 入口函数 {#entry-points}

```verum
/// 同步入口 —— 运行协作式 `AppPlan` 轮询循环
/// （`noop_context()`）并配合同步 `EventStream` 输入。
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 异步入口 —— `async fn` 包装器，委托给同一同步轮询循环
/// （当前会阻塞调用线程而不会让出）。
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## 交互式提示 {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

交互式提示在从标准输入读取按键事件之前渲染一帧画面，并在退出时恢复终端状态。初始化、绘制、输入与终端恢复失败均通过 `IoResult` 向上传播。

- `select` 与 `multi_select` 返回从零开始的索引；空选项列表会立即返回 `Maybe.None` 或空列表，而不会打开终端。按下 Escape 会以相同的空结果取消操作。
- 在 `confirm` 中，Enter、Escape、`n` 和 `N` 回答 `false`；`y` 和 `Y` 回答 `true`。
- `input` 与 `password` 使用字素簇（grapheme-boundary）近似边界处理（移动和删除时将基础字符与其组合标记一并操作，且 `password` 中每个字素簇显示一个掩码字形）。Enter 确认输入；Escape 返回空文本。
- 由于 Escape、Alt 组合键以及方向键序列共享 `0x1B` 引导字节，提示读取器最多等待 30 ms 以接收后续字节，然后才将单独的 Escape 视作取消操作。

## 无障碍访问（`core.term.app.accessibility`） {#accessibility-core-term-app-accessibility}

`core.term.app` 重导出了 `SemanticZone`、`Politeness` 与 `write_semantic_zone`。四个便捷 `mark_*` 辅助函数需直接从 `core.term.app.accessibility` 挂载：

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

这些函数会发出 OSC 133 转义序列，供 Shell 与终端模拟器（iTerm2、WezTerm、Ghostty、Kitty）用于提示符跳转、命令输出选区以及屏幕阅读器导航。
