---
title: チャネル（MPSC、ブロードキャスト、ワンショット）
description: タスク間のメッセージパッシング — 有界、無界、ブロードキャスト、ワンショット、およびそれぞれに適したパターン。
locale: "ja"
canonicalId: "cookbook/channels"
canonicalSha256: "bea84069617bdc03"
slug: "/ja/docs/cookbook/channels"
---

# チャネル {#channels}

チャネルとは、タスク間でやり取りされる型付きのメッセージキューです。`core.async` には 4 種類のチャネルが用意されています。

| コンストラクタ                 | 送信側 | 受信側 | 保証内容                                |
|-----------------------------|---------|-----------|-------------------------------------------|
| `bounded<T>(n)`             | 複数    | 単一       | FIFO、容量上限 `n`、バックプレッシャーあり。 |
| `channel<T>()`              | 複数    | 単一       | FIFO、無界 — バックプレッシャーなし。       |
| `broadcast_channel<T>(n)`   | 複数    | 複数      | すべての受信側が全メッセージを受信。遅延時は最古から破棄。 |
| `oneshot<T>()`              | 単一     | 単一       | 単一の値。配信されるか破棄されるかのいずれか。 |

`bounded_channel<T>(n)` と `unbounded_channel<T>()` は最初の 2 行のエイリアスであり、他言語から来た読者が期待する名前で同じ関数ペアを提供するものです。いずれも容量は位置引数として受け取ります（Verum の呼び出し引数は式であり、`name: value` 形式ではありません）。

## クイックスタート {#quick-start}

`bounded<Int>(2)` で有界 MPSC チャネルを作成し、`try_send` によってバックプレッシャーが働くまで要素を送信してから、`try_recv` で FIFO 順にすべて取り出します：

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

## MPSC — 基本の主力チャネル {#mpsc-the-workhorse}

```verum
mount core.async.channel.{bounded, Receiver, Sender};

let (tx, mut rx) = bounded<Event>(100);

// 送信側 — 通常の関数からのブロッキング形式:
for i in 0..10 {
    tx.send(Event.Tick(i)).unwrap();     // 満杯の間はブロックする
}

// 受信側 — async 関数からの非同期形式:
async fn consume(mut rx: Receiver<Event>) {
    while let Maybe.Some(e) = rx.recv_fut().await {
        handle(e);
    }
}
```

送受信の各方向にはブロッキング形式とサスペンド形式があり、それらは別のメソッドとして分かれています。暗黙に非同期になるものはありません。

| 用途                        | 送信側                  | 受信側           |
|-----------------------------|-------------------------|--------------------|
| スレッドをブロックする            | `send(v)`               | `recv()`           |
| タスクをサスペンドする            | `send_async(v).await`   | `recv_fut().await` |
| 一切待機しない                  | `try_send(v)`           | `try_recv()`       |
| 期限付きでブロックする       | `send_timeout(v, d)`    | —                  |

- **`send`** は `Result<(), SendError<T>>` を返します。有界チャネルが満杯の場合は、受信側が要素を取り出すまで futex 上で待機します。
- **`send_async`** は同じ `Result` を出力とする `SendFut<T>` を返します。満杯の場合は `Pending` を返して waker を登録します。
- **`try_send`** は待機せず `Result.Err(TrySendError.Full(value))` を返し、値が失われないように呼び出し元へ値を返却します。
- **`send_timeout`** は有界チャネルに空きができるまで最大 `duration` 待機し、タイムアウトまたはクローズ時には `Result.Err(SendError(value))` を返します。
- **`recv`** は `Maybe<T>` を返します。**`try_recv`** は `Result<T, TryRecvError>` を返し、空であれば即座に `TryRecvError.Empty` を返します。また、`Receiver<T>` は `Future`、`Stream`、および `AsyncIterator` を実装しているため、`for await e in rx { ... }` がそのまま動作します。
- **`send_cancellable`** と **`recv_cancellable`** は協調的キャンセルのために `&CancellationToken` を受け取ります。
- **チャネルをクローズすると**、待機中の `recv` 呼び出しは `Maybe.None` を返し、`send` は `Result.Err(SendError(value))` を返します（エラーが値を保持して返します）。

### 有界 vs 無界 {#bounded-vs-unbounded}

送信側が受信側を追い越しうる場所では、必ず有界チャネルを使用してください。

```verum
let (tx, rx) = bounded<Event>(100);                 // 有界
let (tx, rx) = channel<Event>();                    // 無界
```

無界チャネルが適切なのは、構造上キューの深さが小さく抑えられる場合（例：ハートビートごとに 1 シグナルなど）に限られます。高速な送信側から流し込まれる無界チャネルは、特定の負荷条件下で**メモリ枯渇（OOM）バグ**を引き起こします。

### 複数プロデューサ {#multiple-producers}

`tx.clone()` は別の送信側ハンドルを生成し、すべての送信側が同じキューに送り込みます。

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
drop(tx);      // 元のハンドルを drop しておき、N 個のクローンがすべて終了した時点で送信側ゼロにする
```

`Sender<T>` は `Drop` を実装しており、`clone` は同じカウンタをインクリメントするため、最後の送信側を drop することが「これ以上データはない」という合図になります。キューが空になると、受信側の `recv` は `Maybe.None` を返します。

## ワンショット — 1 回限りの応答チャネル {#one-shot-single-use-reply-channel}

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

受信側がリクエストに対して**厳密に 1 回だけ**応答を期待する場合に使用します。`oneshot` チャネルは容量 1 の MPSC チャネルより軽量です。

## ブロードキャスト — ファンアウト {#broadcast-fan-out}

```verum
mount core.async.{broadcast_channel};

let (tx, rx_first) = broadcast_channel<ConfigChange>(64);

// `subscribe()` は送信側のメソッドで、追加の受信側を払い出します。
// ペアの元の受信側はすでに購読済みです。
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

// 全購読者へ配信します。ここでの `send` は同期的であり、
// `Result<Int, BroadcastSendError<T>>` を返します。`Int` はメッセージが届いた受信側数です。
let reached = tx.send(ConfigChange.Reload).unwrap();
```

`capacity` 件を超えて遅延した購読者は `Result.Err(BroadcastRecvError.Lagged(n))`（`Closed` と `Lagged(Int)` の 2 バリアントを持つ、MPSC とは別のエラー型）を受け取り、その後は保持されている最古のメッセージから再開します（代わりに `DropOldest` や `DropSlowReceiver` を使いたい場合は、`LagPolicy` とともに `broadcast_channel_with(capacity, policy)` を使用してください）。遅延への対処方針は次のとおりです。

- **許容する**: エラーを読み飛ばして処理を続行します。
- **中断する**: ループを抜けます（上流が追従を前提としている場合）。
- **送信側を減速させる**: 購読者の進捗を監視する別のレートリミッタを使用します。

## 複数チャネルに対する `select` {#select-over-multiple-channels}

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

`select` は各アームを並行してポーリングし、最初に準備完了になったものが選ばれます。[language/async-concurrency](/ja/docs/language/async-concurrency#select) を参照してください。

## バックプレッシャーパターン — 有界ワークキュー {#backpressure-pattern-bounded-work-queue}

MPSC チャネルの受信側は**1 つだけ**であり、`Receiver<T>` はクローン不可であることが宣言上も明示されています。そのためワーカープールではワーカーごとに 1 つずつチャネルを持たせ、投入側がラウンドロビンで配分します。あるワーカーのキューが満杯になれば共有キューと同様に投入側がサスペンドするため、バックプレッシャーの効果は同じです。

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
        // ワーカーごとに 1 つの有界キューを用意する。
        for _ in 0..workers {
            let (tx, rx) = bounded<T>(2);
            senders.push(tx);
            spawn async move {
                while let Maybe.Some(item) = rx.recv_fut().await {
                    f(item).await;
                }
            };
        }

        // 投入側 — 処理が遅れているワーカーに当たるとサスペンドする。
        let mut i = 0;
        for item in items {
            senders[i % workers].send_async(item).await.unwrap();
            i = i + 1;
        }

        // 最後の送信側が消滅 → すべてのワーカーのループが終了する。
        senders.clear();
    }
}
```

各キューの容量がそのワーカーに滞留する未処理作業量の上限となり、選ばれたワーカーが遅いときに `send_async` がサスペンドすることで自然なバックプレッシャーが働きます。代わりに 1 つの共有キューを使うには複数タスクから読み取れる受信側が必要になりますが、このチャネルは意図的にそれを提供していません。複数チャネルを 1 つのコンシューマへ統合する形については、上記の `select` レシピを参照してください。

## Pub/Sub — トピックフィルタ付きブロードキャスト {#pub-sub-broadcast-with-topic-filters}

```verum
type TopicMsg is {
    topic: Text,
    body:  List<Byte>,
};

let (tx, _rx) = broadcast_channel<TopicMsg>(1024);

// フィルタ付き購読者 — 送信側から購読者ごとに 1 つの受信側を作成:
let rx = tx.subscribe();
spawn async move {
    while let Result.Ok(msg) = rx.recv().await {
        if msg.topic.starts_with("alerts.") {
            handle_alert(msg);
        }
    }
};
```

大量のトラフィックに対する複雑なフィルタリングには専用の Pub/Sub システムを検討してください。Verum のブロードキャストはプロセス内の軽量なファンアウト向けです。

## チャネルのチャネル — リクエスト／リプライ {#channel-of-channels-request-reply}

```verum
type Request is {
    body:  List<Byte>,
    reply: OneshotSender<Response>,
};

let (tx, rx) = bounded<Request>(100);

// ワーカー:
spawn async move {
    while let Maybe.Some(req) = rx.recv_fut().await {
        let resp = process(req.body).await;
        // `OneshotSender.send` は送信側を消費し、誰も受信待機していなければ
        // `Result.Err` で値を返却する。
        let _ = req.reply.send(resp);
    }
};

// 呼び出し側:
async fn call(tx: &Sender<Request>, body: List<Byte>) -> Response {
    let (reply_tx, reply_rx) = oneshot<Response>();
    tx.send_async(Request { body, reply: reply_tx }).await.unwrap();
    reply_rx.await.unwrap()
}
```

各リクエストが独自のワンショット応答チャネルを持ち運びます。記述しやすく、利用可能な並列度に応じてスケールします。

## 落とし穴 {#pitfalls}

### 受信側をドレインせずにすべての送信側を drop する {#dropping-every-sender-without-draining-the-receiver}

```verum
let (tx, mut rx) = bounded<T>(10);
drop(tx);
// rx.recv() はキューが空になると Maybe.None を返す — エラーではなく単なる EOF
```

これは正しい挙動であり、コンシューマが「完了」を検知する仕組みそのものです。順序に注意してください。滞留分は破棄されず、コンシューマはすでにキューに入っていた要素をすべて読み終えてから `Maybe.None` を受け取ります。コンシューマ側から終了を伝えるための反対側のスイッチとしては `rx.close()` があります。

### メッセージごとの遅い処理中に受信側を占有し続ける {#holding-the-receiver-while-doing-slow-work-per-message}

`recv()` はスレッド全体をブロックし、`recv_fut().await` はタスクをパークします。いずれにせよ処理中はコンシューマが読み取りを行えません。その処理が*メッセージごとに*遅い場合、生産側が容量上限まで詰まってしまいます。受信ループの応答性を保つために、処理は `nursery` で監督される別タスクへ逃がしてください。

### チャネルを共有可変状態のために使わない {#channels-are-not-for-shared-mutable-state}

共有メモリへのハンドルとして `Shared<T>` をチャネルに流さないでください。共有状態には `Shared<Mutex<T>>` を直接使用します。チャネルは、あるタスクから別のタスクへ**値を引き渡す**（エイリアシングではなく所有権の移転）ための仕組みです。

### 遅いコンシューマを伴うブロードキャスト {#broadcast-with-a-slow-consumer}

ブロードキャストチャネルでは、最も遅い購読者がチャネル全体のメモリ使用量（最大 `capacity` まで）を押し上げます。遅いコンシューマは `BroadcastRecvError.Lagged(n)`（`n` は取りこぼしたメッセージ数）を受け取り、保持されている最古のメッセージから再開します。取りこぼしを許容できない場合は、各コンシューマに専用の MPSC チャネルを与えてください。

### ワーカー内での `drop(tx)` 忘れ {#forgotten-drop-tx-in-workers}

```verum
for _ in 0..4 {
    let tx = tx.clone();
    spawn async move {
        produce(tx).await;
        // 記述漏れ: drop(tx); — ただしタスク終了時にはどのみち drop される
    };
}
drop(tx);    // メインのハンドルを drop する
```

タスク終了時にキャプチャされた値は drop されますが、投入側の末尾で明示的に `drop(tx)` を呼ぶのが、コンシューマに入力終了を知らせる定型手法です。

## 関連項目 {#see-also}

- **[`stdlib/async`](/ja/docs/stdlib/async)** — 完全なチャネル API。
- **[ナーサリー](/ja/docs/cookbook/nursery)** — 有界並列パターンを伴う監督付きファンアウト。
- **[スケジューラ](/ja/docs/cookbook/scheduler)** — 優先度を考慮したタスクディスパッチ。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — チャネルパターン上に構築するリトライ／サーキットブレーカー。
- **[非同期パイプラインチュートリアル](/ja/docs/tutorials/async-pipeline)** — 4 種類のチャネルすべてを使った実用的な例。
