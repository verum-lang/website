---
title: "タスク間での状態の共有"
description: "Mutex、RwLock、アクター、チャネル — 適切な手段の選び方。"
locale: "ja"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/ja/docs/cookbook/shared-state"
---

# タスク間での状態の共有 {#sharing-state-across-tasks}

論理的に 1 つの状態があり、複数のタスクからそれを読み書きする必要があるとします。どのプリミティブが適しているでしょうか。

:::caution{title="Mutex ガードのライフタイムは未完成です"}

`Shared` でラップされたアトミックレシーバは、インタープリタおよびネイティブ実行の両方で格納されたアトミック値を保持します。この確認はプリミティブなレシーバの同一性を対象としたものであり、以下のすべての並行合成パターンを網羅するものではありません。

Mutex ガードの所有権とクリーンアップは、インタープリタとネイティブ AOT の間で依然として挙動が異なります。ロックが早すぎるタイミングで解放されたり、スコープを抜けた後も保持されたままになったりする場合があります。完全なライフタイム挙動が検証されるまでは、Mutex ベースのコード例は API の指針として扱ってください。[同期の制限事項](/ja/docs/stdlib/sync)も参照してください。
:::

## クイックスタート {#quick-start}

読み取り専用の設定を `Shared<T>` で共有し、ロックフリーな可変カウンタを `Shared<AtomicInt>` でクローン間にわたって共有します：

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

fn main() {
    let frozen: Shared<Int> = Shared.new(8080);
    let frozen_copy = frozen.clone();
    assert_eq(*frozen_copy, 8080);

    let hits = Shared.new(AtomicInt.new(0));
    let worker = hits.clone();
    hits.fetch_add(1, MemoryOrdering.SeqCst);
    worker.fetch_add(4, MemoryOrdering.SeqCst);
    assert_eq(hits.load(MemoryOrdering.SeqCst), 5);
    assert_eq(worker.load(MemoryOrdering.SeqCst), 5);
    print(f"shared-state ok: port={*frozen}, hits={hits.load(MemoryOrdering.SeqCst)}");
}
```

## 判断マトリクス {#the-decision-matrix}

| 状態 | 競合 | 推奨手段 |
|---|---|---|
| 読み取り専用、開始時に凍結 | — | `Shared<T>`（ロックなし） |
| 読み取り中心、書き込みは稀 | 低 | `Shared<RwLock<T>>` |
| 読み書きあり、単純な CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| 読み書きあり、短いクリティカルセクション | 低〜中 | `Shared<Mutex<T>>` |
| 読み書きあり、長いクリティカルセクション | 任意 | `channel` 経由のアクター |
| 追記専用ログ | 高 | `channel` / `broadcast_channel`（読み手が複数の場合） |
| 複数ライターによるアキュムレータ | 高 | アトミック + ファンイン（fan-in） |

---

## `Shared<T>` — 開始時に凍結 {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // 不変。ロック不要
    };
}
```

最も低コストな選択肢です。作成後にデータが一切変更されない場合は常にこれを使用してください。

---

## `Shared<Mutex<T>>` — 短いクリティカルセクション {#shared-short-critical-sections}

```verum
mount core.sync.{Mutex};

let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async {
    for _ in 0..1000 {
        let mut g = c.get().lock().unwrap();
        g.value += 1;
    }
};
```

`Mutex.lock()` は同期メソッドであり、`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>` を返します。**ルール**：クリティカルセクションは `.await` ポイントをまたいではいけません。状態を保持したまま I/O や他の future を待機する必要がある場合は、代わりにアクターを使用してください。

---

## `Shared<RwLock<T>>` — 読み取り中心 {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // 高速パス: リーダーロック（同期）
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // 低速パス: ロックを保持せずに計算し、その後ライターロックを取得
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

複数の同時リーダーと、厳密に 1 つのライターを許容します。`core.sync.RwLock` はライター優先の公平性（writer-preference fairness）を採用しており、ライターが待機列にある間、後続のリーダーは譲ります。

---

## アトミック — ロックフリーのカウンタとフラグ {#atomics-lock-free-counters-flags}

```verum
mount core.sync.{AtomicU64, AtomicBool, MemoryOrdering};
mount core.async.timer.{sleep};

let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async {
    while !stopped.get().load(MemoryOrdering.Acquire) {
        counter.get().fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

スレッド間の順序制約が不要なカウンタには `MemoryOrdering.Relaxed` を、ハンドシェイクには `Acquire`/`Release` を使用します。迷った場合は `SeqCst` を使ってください。これは常に正しく動作し、メモリ順序を弱めるのはプロファイリング後のみで構いません。

---

## アクター — 長いクリティカルセクション {#actor-long-critical-sections}

ロックする代わりに、状態を専用タスクに所有させ、チャネル経由で通信します。

```verum
mount core.async.channel.{bounded, oneshot, Sender, Receiver, OneshotSender};

type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv_fut().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(key));
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// クライアント
fn start_actor() -> ActorHandle {
    let (tx, rx) = bounded<Req>(128);
    let _task = spawn actor_loop(rx);
    ActorHandle { tx }
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send_async(Req.Get { key: key.clone(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send_async(Req.Put { key, value }).await.unwrap();
    }
}
```

利点：

- ロック競合がない — リクエストはキューに並びます。
- アクター内で任意の非同期処理（DB 呼び出しなど）を実行できます。
- 状態の変更がアクター上で線形化されます。
- テスト用に実装を差し替えやすくなります。

トレードオフ：操作ごとに 1 回の往復レイテンシが発生します。

---

## 落とし穴 — Mutex 内での `await` {#pitfall-await-inside-a-mutex}

`core.sync.Mutex` は futex ベースの同期ロックであるため、`.await` をまたいでガードを保持すると呼び出し元が直列化され、エグゼキュータの停滞やデッドロックを招くことがあります。

```verum
// やってはいけない例
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // await をまたいで呼び出し元をブロックする!
guard.commit(response);
```

必要な値を取り出してガードをドロップしてから、`await` してください。

```verum
type ClientState is { url: Text, last: Maybe<Response> };

implement ClientState {
    fn build_request(&self) -> Request { Request { url: self.url.clone() } }
    fn commit(&mut self, resp: Response) { self.last = Maybe.Some(resp); }
}

let req = {
    let g = mu.lock().unwrap();
    g.build_request()
};
let response = fetch_remote(&req.url).await?;
{
    let mut g = mu.lock().unwrap();
    g.commit(response);
}
```

---

## 落とし穴 — ロック順序によるデッドロック {#pitfall-deadlock-from-lock-ordering}

2 つのロック + 2 つのタスク + 逆順の取得 = デッドロックです。次のように対策してください。

- **正規のロック順序** を定義し（文書化してください）、すべてのタスクが同じ順序でロックを取得するようにします。
- 複数のロックよりも **単一のロック**（またはアクター）を優先します。
- 複数を取得せざるを得ない場合は、リトライ付きの `try_lock` を使用します。

---

## 関連項目 {#see-also}

- **[sync](/ja/docs/stdlib/sync)** — アトミック、Mutex、RwLock、Condvar。
- **[async → チャネル](/ja/docs/stdlib/async#channels)** — アクターの通信プリミティブ。
- **[パフォーマンス](/ja/docs/guides/performance)** — ロックがボトルネックになる場合。
