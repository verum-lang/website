---
title: "通道（MPSC、廣播、單次）"
description: "工作之間的訊息傳遞 —— 有界、無界、廣播、單次通道，以及各自對應的使用模式。"
locale: "zh-tw"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/zh-tw/docs/cookbook/channels"
---

# 通道 {#channels}

通道（channel）是工作（task）之間具型別的訊息佇列。`core.async` 提供四種形式：

| 建構函式                    | 傳送端 | 接收端 | 保證特性                                  |
|-----------------------------|--------|--------|-------------------------------------------|
| `bounded<T>(n)`             | 多對   | 一     | FIFO、上限為 `n`、具備背壓（backpressure）。 |
| `channel<T>()`              | 多對   | 一     | FIFO、無界 —— 無背壓機制。                 |
| `broadcast_channel<T>(n)`   | 多對   | 多     | 每個接收端都會收到每則訊息；落後時會捨棄最舊訊息。 |
| `oneshot<T>()`              | 一對   | 一     | 單一值；要嘛成功送達，要嘛被捨棄。         |

`bounded_channel<T>(n)` 與 `unbounded_channel<T>()` 是前兩列的別名 —— 為來自其他語言的開發者提供熟悉名稱的同一對函式。它們全都以位置參數接收容量：在 Verum 中，呼叫引數永遠是運算式，絕不會寫成 `name: value`。

## 快速入門 {#quick-start}

使用 `bounded<Int>(2)` 建立有界 MPSC 通道，透過 `try_send` 推入項目直到觸發背壓（backpressure），再以 `try_recv` 依 FIFO 順序取出所有項目：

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

## MPSC —— 主力通道 {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// 生產者 —— 在一般函式中使用阻塞形式：
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // 佇列滿時會阻塞
}

// 消費者 —— 在非同步函式中使用非同步形式：
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

每個方向都有「阻塞」與「暫停」兩種形式，且它們是各自獨立的方法 —— 不會有隱式的非同步行為：

| 需求                        | 傳送端                  | 接收端             |
|-----------------------------|-------------------------|--------------------|
| 阻塞執行緒                  | `send(v)`               | `recv()`           |
| 暫停工作                    | `send_async(v).await`   | `recv_fut().await` |
| 絕不等待                    | `try_send(v)`           | `try_recv()`       |
| 附帶截止時間的阻塞          | `send_timeout(v, d)`    | —                  |

- **`send`** 傳回 `Result<(), SendError<T>>`；在已滿的有界通道上會透過 futex 停駐，直到有接收端取出元素。
- **`send_async`** 傳回一個 `SendFut<T>`，其輸出為相同的 `Result` —— 通道已滿時會傳回 `Pending` 並註冊喚醒器（waker）。
- **`try_send`** 會直接傳回 `Result.Err(TrySendError.Full(value))` 而不會等待，並將原本的值交還，因此不會遺失資料。
- **`send_timeout`** 會在有界通道上最多等待 `duration` 以取得空間，逾時或通道關閉時則傳回 `Result.Err(SendError(value))`。
- **`recv`** 傳回 `Maybe<T>`；**`try_recv`** 傳回 `Result<T, TryRecvError>`，並在通道為空時立即回覆 `TryRecvError.Empty`。`Receiver<T>` 同時實作了 `Future`、`Stream` 與 `AsyncIterator`，因此可以直接使用 `for await e in rx { ... }`。
- **`send_cancellable`** 與 **`recv_cancellable`** 接受 `&CancellationToken` 以支援協作式取消。
- **關閉通道**會讓待處理的 `recv` 呼叫傳回 `Maybe.None`，並使 `send` 傳回 `Result.Err(SendError(value))` —— 該錯誤會把原始值帶回給呼叫端。

### 有界 vs 無界 {#bounded-vs-unbounded}

只要生產者的速度有可能超過消費者，就應使用有界通道：

```verum
let (tx, rx) = bounded<Event>(100);                 // 有界
let (tx, rx) = channel<Event>();                    // 無界
```

只有在設計上就能保證佇列深度很小時（例如每次心跳只發送一個訊號），才適合使用無界通道。由高速生產者餵入資料的無界通道，只是在等待適當負載觸發的**記憶體耗盡（out-of-memory）臭蟲**。

### 多重生產者 {#multiple-producers}

`tx.clone()` 會產生另一個傳送端；所有傳送端都會寫入同一個佇列。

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
drop(tx);      // 捨棄原始傳送端，使 N 個複本結束時等於所有傳送端皆已關閉
```

`Sender<T>` 實作了 `Drop`，且 `clone` 會遞增同一個計數器，因此捨棄最後一個傳送端即代表「沒有更多資料」：當佇列排空後，消費者的 `recv` 便會回覆 `Maybe.None`。

## One-shot —— 單次回覆通道 {#one-shot-single-use-reply-channel}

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

當接收端對單一請求**只期待唯一一次**回應時使用。`oneshot` 通道的成本比容量為 1 的 MPSC 通道更低。

## 廣播 —— 扇出（Fan-out） {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` 位於傳送端上，會再發放一個新的接收端。
// 最初建立配對時附帶的接收端已經處於訂閱狀態。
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

// 向所有訂閱者發佈訊息。這裡的 `send` 是同步的：它會傳回
// `Result<Int, BroadcastSendError<T>>`，其中的 `Int` 代表
// 該訊息送達的接收端數量。
let reached = tx.send(ConfigChange.Reload).unwrap();
```

落後超過 `capacity` 則訊息的訂閱者會收到 `Result.Err(BroadcastRecvError.Lagged(n))` —— 這與 MPSC 端是不同的錯誤型別，包含 `Closed` 與 `Lagged(Int)` 兩個變體 —— 接著會從目前仍保留的最舊訊息繼續接收（若想改用 `DropOldest` 或 `DropSlowReceiver` 原則，請搭配 `LagPolicy` 使用 `broadcast_channel_with(capacity, policy)`）。處理落後的策略包括：

- **容忍**：讀取該錯誤、略過並繼續處理。
- **中止**：跳出迴圈 —— 上游原本就要求你必須跟上進度。
- **放慢生產者**：使用額外的速率限制器來觀測訂閱者的進度。

## 在多個通道上使用 `select` {#select-over-multiple-channels}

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

`select` 會並行輪詢每個分支；最先就緒者勝出。請參閱[語言／非同步與並行](/zh-tw/docs/language/async-concurrency#select)。

## 背壓模式 —— 有界工作佇列 {#backpressure-pattern-bounded-work-queue}

MPSC 通道只有**一個**接收端 —— `Receiver<T>` 不可複製（clone），其宣告即明確體現了這一點。因此，工作執行緒池會為每個工作者配置一條通道，並由餵入端輪流派送；其背壓效果完全相同，因為只要目標工作者的佇列滿了，就會如同共用佇列般將餵入端暫停。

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
        // 每個工作者各有一條有界佇列。
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // 餵入端 —— 只要選到的工作者落後就會暫停等待。
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // 最後一個傳送端消失 → 每個工作者的迴圈隨之結束。
        senders.clear();
    }
}
```

每條佇列的容量都會限制該工作者身上待處理的工作量，而當選中的工作者變慢時，`send_async` 就會暫停 —— 形成自然的背壓機制。若改用單一共用佇列，則會需要一個能讓多個工作同時讀取的接收端，而這正是本通道刻意不提供的設計；若要將多條通道合併至單一消費者，請參考上方 `select` 的寫法。

## 發佈／訂閱 —— 附帶主題篩選的廣播 {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// 附帶篩選條件的訂閱者 —— 每個訂閱者皆從傳送端取得一個接收端：
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

若需要高吞吐量下的複雜篩選功能，請考慮使用真正的發佈／訂閱（pub-sub）系統；Verum 的廣播通道是針對單一程序內的輕量級扇出所設計。

## 通道中的通道 —— 請求／回覆 {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// 工作者：
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` 會消耗傳送端，若已無人聆聽，
        // 則會透過 `Result.Err` 將值交還。
        let _ = req.reply.send(resp);
    }
};

// 呼叫端：
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

每個請求都夾帶自己的單次回覆通道。介面簡潔自然，並能隨可用的並行度良好擴展。

## 常見陷阱 {#pitfalls}

### 在未排空接收端的情況下捨棄所有傳送端 {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// 一旦排空，rx.recv() 就會回覆 Maybe.None —— 這不是錯誤，而是 EOF
```

這是正確的行為 —— 消費者正是藉此偵測「已完成」。請注意順序：積壓在佇列中的訊息不會被丟棄，因此消費者仍會先讀完已排隊的所有項目，之後才會看到 `Maybe.None`。當換成消費者這端決定結束時，對應的開關則是 `rx.close()`。

### 在針對每則訊息進行耗時工作的同時佔住接收端 {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` 會阻塞整個執行緒，而 `recv_fut().await` 則會停駐工作；無論哪一種，消費者在處理工作期間都無法繼續讀取。如果這項處理工作*對每則訊息而言都很緩慢*，生產者就會被塞滿的容量卡住。請將耗時工作移至由 `nursery` 監管的獨立工作中，讓接收迴圈維持高回應性。

### 通道不適合用於共享可變狀態 {#channels-are-not-for-shared-mutable-state}

切勿把 `Shared<T>` 當作共享記憶體的控制代碼放進通道裡。若需要共享狀態，請直接使用 `Shared<Mutex<T>>`。通道的用途是**將值從一個工作移交給另一個工作** —— 也就是所有權轉移，而非別名共享（aliasing）。

### 帶有慢速消費者的廣播通道 {#broadcast-with-a-slow-consumer}

廣播通道中最慢的訂閱者會決定整條通道的記憶體使用上限（最高可達 `capacity`）。慢速消費者會收到 `BroadcastRecvError.Lagged(n)` —— `n` 代表漏掉的訊息數量 —— 並從目前仍保留的最舊訊息重新接上。若你的場景無法容忍訊息遺漏，請為每個消費者各配置一條專屬的 MPSC 通道。

### 在工作者中忘記呼叫 `drop(tx)` {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // 缺少：drop(tx);  —— 但無論如何它都會在工作結束時自動捨棄
    };
}
drop(tx);    // 捨棄主控制代碼
```

工作結束時會自動捨棄所擷取的值；在餵入端結尾明確呼叫 `drop(tx)`，則是向消費者發出輸入結束訊號的標準做法。

## 延伸閱讀 {#see-also}

- **[`stdlib/async`](/zh-tw/docs/stdlib/async)** —— 完整的通道 API。
- **[Nursery](/zh-tw/docs/cookbook/nursery)** —— 具備有界並行度模式的受監管扇出。
- **[排程器](/zh-tw/docs/cookbook/scheduler)** —— 具備優先權感知的工作分派。
- **[韌性設計](/zh-tw/docs/cookbook/resilience)** —— 疊加於通道模式上的重試／斷路器機制。
- **[非同步管線教學](/zh-tw/docs/tutorials/async-pipeline)** —— 同時運用所有四種通道的實戰級範例。
