---
sidebar_position: 1
title: "异步命令与订阅"
description: "以 Verum 的方式处理副作用——具象化、可取消、全异步。"
locale: "zh"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/zh/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "core.term.app 中 Command 与 Subscription 的使用指南；core-tests/term/app/command 为 stable，而订阅与完整事件循环执行在 INVENTORY.md 中仍处于 unverified 状态。"
---

# 异步命令与订阅 {#async-commands-subscriptions}

`Command` / `Subscription` 的对偶设计使 TUI 应用既能保持 `update` 的纯函数特性，又能执行真实的外部任务——网络请求、磁盘读写、定时器、数据流。本页是一份实用操作指南；关于这些类型本身的详细定义，请参阅 [Elm 模式](../concepts/elm-pattern.md)。

## 速览 {#tl-dr}

| 如果你想…… | 请使用 |
|---|---|
| 运行同步 thunk 并将其返回值转为 `Msg` | `perform(thunk)` |
| 启动异步 future 并将其结果投递为 `Msg` | `task(future)` |
| 并行执行多个命令 | `batch([c1, c2, c3])` |
| 按顺序依次执行多个命令 | `sequence([c1, c2, c3])` |
| 一次性定时器 → 在 `d` 后产生 Msg | `tick(d, \|\| Msg.Timeout)` |
| 周期性定时器 | `interval(d, \|\| Msg.Tick)` |
| 带时间戳的周期性定时器 | `every(d, \|t\| Msg.Clock(t))` |
| 从拥有所有权的 `Heap<dyn Stream<Item = Msg>>` 接收消息 | `sub_from_stream(stream)` |
| 退出应用 | `quit()` |

所有异步任务都会监听应用的全局 `CancellationToken`——当用户退出时，每一个运行中的 future 都会收到通知并干净地退出。

## 示例：获取数据 {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

两者会并发运行；事件循环按轮询顺序依次排空消息。

## 取消机制 {#cancellation}

由 `Command.Async`、`Command.Tick` 以及任意 `Subscription` 变体派生的所有任务都会监听应用的 `CancellationToken`。退出时：

1. 事件循环跳出（返回 `Ok(())` 或相应错误）。
2. `cancel_src.cancel()` 翻转令牌状态。
3. 每个运行中的任务检查 `token.is_cancelled()` 并提前返回。
4. 它们持有的 `Sender<Msg>` 克隆被销毁，从而关闭通道。
5. 运行 `model.on_quit()`；随后恢复终端状态。

你几乎不需要手写显式的取消处理逻辑；一切均已自动接好。如果你确实在做非常规操作（例如在 UI 退出后仍需保持某个 TCP 连接打开），请在 Command 系统之外使用 `core.async.spawn` 自行派生任务。

## 背压 {#backpressure}

消息通道是无界的。若某个流产生消息的速度快于事件循环调用 `update` 的速度，通道缓冲区就会不断增长直到触发内存压力。有两种应对方法：

1. **在源头进行节流 / 防抖。**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   关于订阅所接收的流类型，请参阅[背压](../concepts/event-loop.md#backpressure)。
2. **在 `update` 中丢弃重复消息。** 如果最新的 `Msg` 会覆盖旧消息的状态，直接丢弃陈旧的状态转换即可。

## 测试异步命令 {#testing-async-commands}

由于 `Command` 是一个*值*而非直接执行的副作用，你可以直接对其内容进行检查：

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

当需要验证完整的异步执行链路时，可在集成测试中启动真实运行时进行测试。
