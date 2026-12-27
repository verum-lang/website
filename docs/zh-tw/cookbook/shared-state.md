---
title: 跨任務共享狀態
description: Mutex、RwLock、Actor、通道 — 選擇合適的工具。
locale: "zh-tw"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/zh-tw/docs/cookbook/shared-state"
---

# 跨任務共享狀態 {#sharing-state-across-tasks}

當你有一份邏輯上的狀態，而多個任務需要讀取／寫入它時，哪一個原語最合適？

:::caution{title="Mutex 守衛的生命週期行為仍未完全一致"}

在直譯器與原生執行模式下，經 `Shared` 包裝的原子接收器（atomic receiver）能保留所儲存的原子值。該項檢查僅涵蓋基本接收器的識別性，並不涵蓋下方所有的並行組合情境。

Mutex 守衛的所有權與清理行為在直譯器與原生 AOT 之間仍有差異：鎖定可能會過早釋放，或在離開作用域後仍未釋放。在完整的生命週期行為獲得驗證前，請將基於 mutex 的範例視為 API 使用參考。請參閱 [同步限制](/zh-tw/docs/stdlib/sync)。
:::

## 快速入門 {#quick-start}

使用 `Shared<T>` 共享唯讀組態，並透過 `Shared<AtomicInt>` 在多個複本之間共享無鎖定（lock-free）的可變計數器：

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

## 決策矩陣 {#the-decision-matrix}

| 狀態特性 | 競爭程度 | 建議使用 |
|---|---|---|
| 唯讀、於啟動時凍結 | — | `Shared<T>`（無需鎖定） |
| 讀多寫少、極少寫入 | 低 | `Shared<RwLock<T>>` |
| 讀寫並行、簡單 CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| 讀寫並行、極短臨界區 | 低–中 | `Shared<Mutex<T>>` |
| 讀寫並行、較長臨界區 | 任意 | 透過 `channel` 實作的 Actor |
| 僅限附加的日誌（Append-only log） | 高 | `channel` / `broadcast_channel`（若有多個讀取者） |
| 多寫入者累加器 | 高 | 原子操作 + 扇入（fan-in）匯總 |

---

## `Shared<T>` — 於啟動時凍結 {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // 不可變；無需鎖定
    };
}
```

成本最低的選項。只要資料在建立後就不再變更，請一律採用此方式。

---

## `Shared<Mutex<T>>` — 短臨界區 {#shared-short-critical-sections}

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

`Mutex.lock()` 是同步操作，會回傳 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`。**原則**：臨界區（critical section）絕不可跨越 `.await` 點。如果在持有狀態期間需要等待 I/O 或其他 future，請改用 Actor。

---

## `Shared<RwLock<T>>` — 讀多寫少 {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // 快速路徑：讀取者鎖定（同步）
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // 慢速路徑：在不持有鎖定的情況下計算，之後再取得寫入者鎖定
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

允許多個並行的讀取者，以及恰好一個寫入者。`core.sync.RwLock` 採用寫入者優先的公平性策略 — 當有寫入者在排隊等候時，新進入的讀取者會禮讓。

---

## 原子型別 — 無鎖計數器／旗標 {#atomics-lock-free-counters-flags}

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

無跨執行緒順序約束的計數器可使用 `MemoryOrdering.Relaxed`；交握（handshake）同步則使用 `Acquire`/`Release`。若不確定該用哪一種，請選用 `SeqCst` — 它保證正確，僅在效能剖析確認有需求後才放寬記憶體序。

---

## Actor — 長臨界區 {#actor-long-critical-sections}

與其使用鎖定，不如將狀態交給一個專屬任務，並透過通道（channel）進行通訊：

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

// 用戶端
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

優點：

- 無鎖定競爭 — 請求會自動排隊。
- 可以在 Actor 內部進行任意的非同步操作（資料庫呼叫等）。
- 狀態變更會在 Actor 上線性化（linearise）。
- 在測試時很容易抽換實作。

權衡取捨：每次操作會增加一次來回延遲。

---

## 常見陷阱 — 在 mutex 內執行 `await` {#pitfall-await-inside-a-mutex}

由於 `core.sync.Mutex` 是基於 futex 的同步鎖定，若將其守衛橫跨 `.await` 持有，會導致呼叫端序列化，並可能使執行器停滯或發生死結（deadlock）：

```verum
// 切勿這樣寫
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // 在 await 期間阻塞所有呼叫端！
guard.commit(response);
```

請先取出所需資料、釋放守衛，然後再執行 `await`：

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

## 常見陷阱 — 因鎖定順序導致的死結 {#pitfall-deadlock-from-lock-ordering}

兩個鎖定 + 兩個任務 + 相反的取得順序 = 死結。緩解方式：

- 定義**標準鎖定順序**（並將其寫入文件！）。所有任務都必須以相同順序取得鎖定。
- 優先使用**單一鎖定**（或 Actor），勝過多個鎖定。
- 若必須取得多個鎖定，請搭配重試機制使用 `try_lock`。

---

## 延伸閱讀 {#see-also}

- **[sync](/zh-tw/docs/stdlib/sync)** — 原子型別、mutex、rwlock、condvar。
- **[async → 通道](/zh-tw/docs/stdlib/async#channels)** — Actor 的通訊原語。
- **[效能指南](/zh-tw/docs/guides/performance)** — 當鎖定成為效能瓶頸時。
