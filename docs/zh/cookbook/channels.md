---
title: 通道（MPSC、广播、一次性）
description: 任务间的消息传递——有界、无界、广播、一次性通道，以及各自适用的模式。
locale: "zh"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/zh/docs/cookbook/channels"
---

# 通道 {#channels}

通道是任务之间带有类型的消息队列。`core.async` 提供四种通道类型：

| 构造函数 | 发送端 | 接收端 | 语义保证 |
|---|---|---|---|
| `bounded<T>(n)` | 多个 | 单个 | 先进先出（FIFO），容量上限为 `n`，具备背压（backpressure）。 |
| `channel<T>()` | 多个 | 单个 | 先进先出（FIFO），无界——无背压。 |
| `broadcast_channel<T>(n)` | 多个 | 多个 | 每个接收端都能收到每条消息；落后时丢弃最旧消息。 |
| `oneshot<T>()` | 单个 | 单个 | 单个值；要么被送达，要么被丢弃。 |

`bounded_channel<T>(n)` 与 `unbounded_channel<T>()` 分别是前两行的别名——同一对函数，只是采用了来自其他语言的读者更熟悉的命名。它们均按位置参数接收容量：Verum 中的调用实参始终是表达式，从不使用 `name: value` 的形式。

## 快速开始 {#quick-start}

使用 `bounded<Int>(2)` 创建有界 MPSC 通道，通过 `try_send` 推送元素直至触发背压，再使用 `try_recv` 按 FIFO 顺序取出：

```verum
mount core.async.channel.{bounded};

fn main() {
    let (tx, mut rx) = bounded<Int>(2);
    assert(tx.try_send(10).is_ok());
    assert(tx.try_send(20).is_ok());
    assert(tx.try_send(30).is_err());

    assert_eq(rx.try_recv().unwrap(), 10);
    assert_eq(rx.try_recv().unwrap(), 20);
    assert(rx.try_recv().is_err());
    print("channels ok");
}
```

## MPSC — 主力通道 {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// 生产者 — 阻塞形式，在普通函数中调用：
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // 队列满时阻塞
}

// 消费者 — 异步形式，在 async 函数中调用：
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

每个方向都提供阻塞式和挂起式两种形式，它们是不同的方法——不存在隐式的异步行为：

| 需求 | 发送端 | 接收端 |
|---|---|---|
| 阻塞线程 | `send(v)` | `recv()` |
| 挂起任务 | `send_async(v).await` | `recv_fut().await` |
| 永不等待 | `try_send(v)` | `try_recv()` |
| 带超时的阻塞 | `send_timeout(v, d)` | — |

- **`send`** 返回 `Result<(), SendError<T>>`；当有界通道已满时，它会在 futex 上休眠等待，直到接收端取出一条消息。
- **`send_async`** 返回一个 `SendFut<T>`，其输出同样是该 `Result`——通道满时返回 `Pending` 并注册唤醒器（waker）。
- **`try_send`** 不会等待，而是直接返回 `Result.Err(TrySendError.Full(value))`，将原值退回以确保不丢失数据。
- **`send_timeout`** 在有界通道上最多等待 `duration` 以腾出空间，若超时或通道已关闭则返回 `Result.Err(SendError(value))`。
- **`recv`** 返回 `Maybe<T>`；**`try_recv`** 返回 `Result<T, TryRecvError>`，队列为空时立即返回 `TryRecvError.Empty`。`Receiver<T>` 还实现了 `Future`、`Stream` 和 `AsyncIterator`，因此可以直接使用 `for await e in rx { ... }`。
- **`send_cancellable`** 和 **`recv_cancellable`** 接受 `&CancellationToken` 以支持协作式取消。
- **关闭通道**会使挂起中的 `recv` 调用返回 `Maybe.None`，并使 `send` 返回 `Result.Err(SendError(value))`——错误值中会带回未发送的数据。

### 有界 vs 无界 {#bounded-vs-unbounded}

只要生产者的速度有可能超过消费者，就应当使用有界通道：

```verum
let (tx, rx) = bounded<Event>(100);                 // 有界
let (tx, rx) = channel<Event>();                    // 无界
```

无界通道仅适用于队列深度在设计上必然很小的场景（例如每个心跳周期发送一次信号）。由高速生产者喂入数据的无界通道，本质上就是一颗随时会在高负载下引爆的**内存溢出（OOM）缺陷**。

### 多生产者 {#multiple-producers}

调用 `tx.clone()` 会创建另一个发送端；所有发送端都向同一个队列写入数据。

```verum
let (tx, mut rx) = bounded<Event>(100);

for worker_id in 0..N {
    let tx = tx.clone();
    spawn async move {
        let events = produce(worker_id).await;
        for ev in events {
            tx.send_async(ev).await.unwrap();
        }
    };
}
drop(tx);      // 丢弃原始发送端，这样 N 个克隆全部结束时即代表所有发送端均已关闭
```

`Sender<T>` 实现了 `Drop`，而 `clone` 会递增同一个引用计数，因此当最后一个发送端被丢弃时，即向消费端发出“无更多数据”的信号：一旦队列中的存量数据被消费完，消费者的 `recv` 就会返回 `Maybe.None`。

## 一次性通道 — 单次应答通道 {#one-shot-single-use-reply-channel}

```verum
mount core.async.channel.{oneshot, OneshotSender, Sender};

type Job<T> is {
    req:   Request,
    reply: OneshotSender<Result<T, Error>>,
};

async fn with_reply<T>(jobs: &Sender<Job<T>>, req: Request) -> Result<T, Error> {
    let (tx, rx) = oneshot<Result<T, Error>>();
    jobs.send_async(Job { req, reply: tx }).await
        .map_err(|_| Error.new("worker queue closed"))?;
    rx.await.map_err(|_| Error.new("worker dropped"))?
}
```

当接收端对于一次请求只期望**恰好一个**响应时使用。`oneshot` 通道比容量为 1 的 MPSC 通道开销更低。

## 广播通道 — 扇出 {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` 定义在发送端上，用于分发出一个新的接收端。
// 最初返回的配对中的接收端本身已经处于订阅状态。
let rx_audit = tx.subscribe();

spawn async move {
    let rx = rx_first;
    while let Result.Ok(change) = rx.recv().await {
        apply_config(change);
    }
};

spawn async move {
    let rx = rx_audit;
    while let Result.Ok(change) = rx.recv().await {
        audit(change);
    }
};

// 向所有订阅者发布消息。此处的 `send` 是同步的：它返回
// `Result<Int, BroadcastSendError<T>>`，其中的 `Int` 表示消息送达了多少个接收端。
let reached = tx.send(ConfigChange.Reload).unwrap();
```

如果订阅者落后超过 `capacity` 条消息，将会收到 `Result.Err(BroadcastRecvError.Lagged(n))`——这是不同于 MPSC 侧的另一套错误类型，仅包含 `Closed` 和 `Lagged(Int)` 两个变体——随后会从队列中仍保留的最旧消息处继续读取（如果你希望改用 `DropOldest` 或 `DropSlowReceiver` 策略，请搭配 `LagPolicy` 使用 `broadcast_channel_with(capacity, policy)`）。应对滞后的常见策略有：

- **容忍**：读取错误后跳过，继续处理后续消息。
- **退出**：跳出循环——上游原本期望你能跟上节奏。
- **减缓生产者**：使用独立的限流器来观测订阅者的消费进度。

## 在多个通道上执行 `select` {#select-over-multiple-channels}

```verum
mount core.async.{Receiver, sleep};

async fn merge(mut a: Receiver<Msg>, mut b: Receiver<Msg>) {
    loop {
        select {
            m = a.recv_fut().await => match m {
                Maybe.Some(msg) => handle_a(msg),
                Maybe.None      => break,
            },
            m = b.recv_fut().await => match m {
                Maybe.Some(msg) => handle_b(msg),
                Maybe.None      => break,
            },
            _ = sleep(5.secs()).await => {
                print("idle");
            }
        }
    }
}
```

`select` 会并发轮询每个分支；最先就绪的分支胜出。请参阅 [language/async-concurrency](/zh/docs/language/async-concurrency#select)。

## 背压模式 — 有界工作队列 {#backpressure-pattern-bounded-work-queue}

MPSC 通道只有**一个**接收端——`Receiver<T>` 不可克隆，其声明已经明确了这一点。因此，工作池（worker pool）会为每个工作协程分配一条通道，并由投递方进行轮询分发；其背压效果完全等价，因为当某个工作队列满时，投递方同样会被挂起，就像共享队列一样。

```verum
mount core.async.{Future};
mount core.async.channel.{bounded, Sender};

async fn process<T, Fut: Future<Output = ()>>(
    items: List<T>,
    workers: Int { self > 0 },
    f: fn(T) -> Fut,
) {
    let mut senders: List<Sender<T>> = List.new();

    nursery {
        // 每个工作协程拥有一个有界队列。
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // 投递器 — 当任意一个工作协程落后时便会挂起。
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // 最后一个发送端销毁 → 所有工作协程的循环结束。
        senders.clear();
    }
}
```

每个队列的容量限制了对应工作协程上的待处理工作量，而当选中的工作协程较慢时，`send_async` 会自动挂起——形成自然的背压。若改用单个共享队列，则需要一个可供多个任务同时读取的接收端，而这正是该通道刻意不提供的能力；若需要将多个通道合并到单个消费者，请参阅上方的 `select` 示例。

## 发布/订阅 — 带主题过滤的广播 {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// 带过滤器的订阅者 — 通过发送端为每个订阅者创建一个接收端：
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

如果需要在高吞吐量下执行复杂的主题过滤，请考虑使用专门的 pub-sub 系统；Verum 的广播通道适用于进程内的轻量级扇出。

## 通道的通道 — 请求/应答 {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// 工作协程：
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` 会消费掉发送端；若已无人监听，
        // 则通过 `Result.Err` 将值退回。
        let _ = req.reply.send(resp);
    }
};

// 调用方：
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

每个请求都携带各自的一次性应答通道。写法简洁，且能够扩展到极高的并发度。

## 常见陷阱 {#pitfalls}

### 在未排空接收端的情况下丢弃所有发送端 {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// 队列排空后 rx.recv() 返回 Maybe.None —— 这不是错误，只是 EOF
```

这是符合预期的行为——消费者正是借此判断“全部完成”。注意其顺序：队列中积压的数据不会被丢弃，消费者会先把已入队的所有消息读完，之后才会收到 `Maybe.None`。当消费者这一侧先结束时，对应的另一端开关是 `rx.close()`。

### 在处理耗时较长的消息期间一直占用接收端 {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` 会阻塞整个线程，而 `recv_fut().await` 会挂起当前任务；无论哪种方式，消费者在处理消息期间都无法继续读取通道。如果针对*每条消息*的处理本身就很慢，生产者很快就会把队列塞满并阻塞。请将这些耗时工作拆分到由 nursery 监督的独立任务中，使接收循环保持响应。

### 通道不应用于共享可变状态 {#channels-are-not-for-shared-mutable-state}

不要把 `Shared<T>` 当作共享内存句柄放进通道里传递。如果需要共享状态，请直接使用 `Shared<Mutex<T>>`。通道的职责是将一个值从某个任务**移交**给另一个任务——也就是所有权转移，而不是制造别名。

### 广播通道遇上慢消费者 {#broadcast-with-a-slow-consumer}

广播通道中最慢的那个订阅者决定了整条通道的内存占用上限（最高可达 `capacity`）。慢消费者会收到 `BroadcastRecvError.Lagged(n)`——其中 `n` 是错过的消息数——并从当前仍保留的最旧消息处恢复读取。如果业务不能容忍丢消息，请为每个消费者分配单独的 MPSC 通道。

### 在工作任务中遗漏 `drop(tx)` {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // 遗漏了 drop(tx)；不过任务退出时反正也会自动析构
    };
}
drop(tx);    // 丢弃主句柄
```

任务退出时会自动销毁其捕获的值；但在投递方末尾显式调用 `drop(tx)` 才是向消费者发出输入结束信号的标准做法。

## 另见 {#see-also}

- **[`stdlib/async`](/zh/docs/stdlib/async)** — 完整的通道 API。
- **[Nursery](/zh/docs/cookbook/nursery)** — 带有限制并发度模式的受监督扇出。
- **[调度器](/zh/docs/cookbook/scheduler)** — 感知优先级的任务分发。
- **[弹性模式](/zh/docs/cookbook/resilience)** — 构建在通道模式之上的重试与断路器。
- **[异步流水线教程](/zh/docs/tutorials/async-pipeline)** — 综合使用全部四种通道类型的生产级示例。
