---
sidebar_position: 2
title: "API 参考 —— 应用框架"
description: "应用框架接口：Model / Command / Subscription / run / run_async。"
locale: "zh"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "1e5f02e46a6ccad6"
slug: "/zh/docs/stdlib/term/reference/api-app"
---

# API 参考 —— 应用框架 {#api-reference-application-framework}

所有符号均位于 `core.term.app`；其中绝大多数已通过 `core.term.app.*` 重新导出。

## `Model` 协议 {#model-protocol}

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

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn Future<Output = Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// 构造器
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: Future<Output = Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// 组合器
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // 并行扇出；吸收 Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // 串行执行；展平 Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn Stream<Item = Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn Stream<Item = Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## 入口函数 {#entry-points}

```verum
/// 同步入口 —— 内部阻塞于异步运行时之上。
public fn run<M: Model>(model: M) -> IoResult<()>;

/// 异步入口 —— 通过 select / join 与用户的 future 协同调度。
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

交互式提示在从标准输入读取下一个按键事件之前会先渲染一帧画面。退出时，它会尝试恢复终端状态。初始化、绘制或输入读取过程中发生的故障均通过 `IoResult` 向上传播。如果回答已被接受或已取消，终端恢复失败仍会作为错误返回给调用方。

两个选择函数均返回从零开始的索引。若选项列表为空，会立即返回 `Maybe.None` 或空列表；按 Escape 键也会返回相同结果。在 `confirm` 中，按 Enter、Escape 和 `n` 会返回 `false`，而按 `y` 会返回 `true`，且这两个字母均支持大写输入。

`input` 和 `password` 使用文本组件的字素边界（grapheme-boundary）近似算法。例如，它们在移动光标或删除字符时会将字母及其组合重音符号视为一个整体处理，而 `password` 会为这一组合显示一个掩码字符。按 Enter 返回编辑后的文本，按 Escape 事件返回空文本。

终端对 Escape、Alt 组合键和方向键可能发送相同的起始字节。事件读取器会等待最多 30 毫秒以接收后续字节；若在此期间单独按下 Escape，将在超时后取消当前提示。

## 无障碍支持 {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

这些函数会发出 OSC 133 序列；支持该协议的终端（`iTerm`、`WezTerm`、`Ghostty`、`Kitty`）可利用它们实现回滚语义标注和屏幕阅读器集成。
