---
sidebar_position: 1
title: "异步命令与订阅"
description: "以 Verum 的方式处理副作用——具象化、可取消、全异步。"
locale: "zh"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/zh/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app 中 Command 与 Subscription 的使用指南；core-tests/term/app/command 为 stable，core-tests/term/app/subscription 具备解释器 partial 覆盖（工厂函数与 AppStream 轮询），而实时 TTY 事件循环执行与原生 AOT 对等性将单独跟踪。"
---

# 异步命令与订阅 {#async-commands-subscriptions}

`Command` / `Subscription` 的对偶设计使 TUI 应用既能保持 `update` 的纯函数特性，又能执行真实的外部任务——网络请求、磁盘读写、定时器、数据流。本页是一份实用操作指南；关于这些类型本身的详细定义，请参阅 [Elm 模式](../concepts/elm-pattern.md)。

## 快速开始 {#quick-start}

将并行命令（`batch`）、串行命令（`sequence`）以及定时器订阅（`interval`、`once`、`sub_batch`）组合在一起：

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## 速览 {#tl-dr}

| 如果你想…… | 请使用 |
|---|---|
| 运行同步 thunk 并将其返回值转为 `Msg` | `perform(thunk)` |
| 启动一个 `AppFuture<Msg>` 任务并将其结果投递为 `Msg` | `task(app_future)` |
| 并行执行多个命令 | `batch([c1, c2, c3])` |
| 按顺序依次执行多个命令 | `sequence([c1, c2, c3])` |
| 一次性定时器 → 在 `d` 后产生 Msg | `tick(d, \|\| Msg.Timeout)` |
| 周期性定时器 | `interval(d, \|\| Msg.Tick)` |
| 带时间戳的周期性定时器 | `every(d, \|t\| Msg.Clock(t))` |
| 从拥有所有权的 `Heap<dyn AppStream<Msg>>` 接收消息 | `sub_from_stream(stream)` |
| 退出应用 | `quit()` |

应用循环（`core.term.app` 中的 `run` 与 `run_async`）会在单个 `AppPlan` 队列中以协作方式执行命令与订阅，每帧使用 `noop_context()` 进行轮询（每个计划每次 tick 最多 64 步）。当模型发出 `Command.Quit` 或用户按下 `Ctrl+C` 时，循环退出并停止轮询活跃计划、调用 `model.on_quit()`、恢复终端状态，并在循环返回时释放剩余的 `AppPlan`。

## 示例：获取数据 {#example-fetch-data}

`task(fut)` 接受任何实现了 `AppFuture<Msg>`（`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`）的类型，而不接受裸 `async { ... }` 块（从 `Future` 到 `AppFuture` 没有覆盖式实现）：

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` 发起首次数据拉取。
* `update` 在收到 `Load` 时启动另一次拉取。
* `Loaded(Ok|Err)` 记录返回结果。`update` 中没有任何 `.await`——只有纯数据构造。

## 示例：时钟 {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* 显示 self.time */ }
}
```

## 示例：组合定时器与流 {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

两者都会在每帧的活跃 `AppPlan` 队列中被协作式步进。

## 取消与关闭 {#cancellation}

由于 `run` / `run_async` 直接在 UI 循环上拥有每个活跃的 `AppPlan`（无需派生分离的后台任务或 MPSC 通道），因此关闭过程是确定性的：

1. `Command.Quit`、`Ctrl+C`、输入 EOF 或终端 I/O 错误会跳出事件循环并停止轮询活跃的 `AppPlan`。
2. 运行 `model.on_quit()`。
3. `terminal.restore()` 退出原始模式并恢复屏幕。
4. 剩余的 `AppPlan`——包括挂起的 `AppFuture`、`Tick` 与 `Subscription` 节点——会在循环返回时被释放。

如果你需要非阻塞的后台 I/O（例如不能阻塞 UI tick 的网络请求），请使用 `core.async.spawn` 自行派生任务并通过有界通道通信，然后在 `AppFuture` 或 `AppStream` 适配器内部轮询 `try_recv()`。

## 背压 {#backpressure}

每个活跃的 `AppPlan` 每帧最多步进 **64 次**，因此高速产生消息的 `AppStream` 不会饿死渲染或键盘输入。尽管如此，仍请保持你的 `AppStream` 实现是有界的：

1. **在 `AppStream` 适配器内部进行节流或合并**（或从有界通道读取），以便在当前帧的预算耗尽后 `poll_msg_next` 返回 `Poll.Pending`。
   关于协作式轮询循环的详情，请参阅[背压](../concepts/event-loop.md#backpressure)。
2. **在 `update` 中丢弃重复消息。** 如果最新的 `Msg` 会覆盖旧消息，请直接覆盖待处理状态。

## 测试异步命令 {#testing-async-commands}

由于 `Command` 是一个*值*而非直接执行的副作用，你可以直接对其内容进行检查：

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

当需要验证完整的异步执行链路时，可在集成测试中启动真实运行时进行测试。
