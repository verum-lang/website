---
title: 在任务间共享状态
description: Mutex、RwLock、Actor 与通道——如何选择合适的原语。
locale: "zh"
canonicalId: "cookbook/shared-state"
canonicalSha256: "c8491e457eaa496e"
slug: "/zh/docs/cookbook/shared-state"
---

# 在任务间共享状态 {#sharing-state-across-tasks}

你有一份逻辑状态，需要由多个任务共同读写。应该选用哪一种原语？

:::caution{title="Mutex 守卫生命周期仍不完善"}

`Shared` 包装的原子接收者在解释器与原生执行中都能保留所存储的原子值。该验证仅覆盖原始接收者标识本身，并未覆盖下方所有的并发组合形式。

在解释器与原生 AOT 之间，Mutex 守卫的所有权与清理行为仍存在差异：锁可能会过早释放，或在离开作用域后仍保持持有状态。在完整的生命周期行为得到验证之前，请将基于 Mutex 的示例仅视作 API 指导。参见[同步机制限制](/zh/docs/stdlib/sync)。
:::

## 快速开始 {#quick-start}

使用 `Shared<T>` 共享只读配置，并使用 `Shared<AtomicInt>` 在多个克隆之间共享无锁可变计数器：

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

## 决策矩阵 {#the-decision-matrix}

| 状态特征 | 竞争程度 | 选用方案 |
|---|---|---|
| 只读，启动时即冻结 | — | `Shared<T>`（无需加锁） |
| 读多写少，极少写入 | 低 | `Shared<RwLock<T>>` |
| 读写，简单 CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| 读写，短临界区 | 低至中 | `Shared<Mutex<T>>` |
| 读写，长临界区 | 任意 | 基于 `channel` 的 Actor |
| 仅追加日志 | 高 | `channel` / `broadcast_channel`（多读者时） |
| 多写者累加器 | 高 | 原子操作 + 扇入汇总 |

---

## `Shared<T>` — 启动时冻结 {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async {
        use_config(&c);          // 不可变；无需加锁
    };
}
```

开销最低的方案。只要数据在创建后不再变化，就应使用它。

---

## `Shared<Mutex<T>>` — 短临界区 {#shared-short-critical-sections}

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

`Mutex.lock()` 是同步调用，返回 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`。**原则**：临界区不得跨越任何 `.await` 挂起点。如果持有状态期间需要等待 I/O 或其他 Future，请改用 Actor。

---

## `Shared<RwLock<T>>` — 读多写少 {#shared-read-mostly}

```verum
mount core.sync.{RwLock};

let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // 快速路径：读锁（同步）
    {
        let r = cache.get().read().unwrap();
        if let Maybe.Some(v) = r.get(key.clone()) { return v; }
    }
    // 慢速路径：不持锁完成计算，再获取写锁
    let v = compute_slow(key).await;
    let mut w = cache.get().write().unwrap();
    w.insert(key.clone(), v.clone());
    v
}
```

允许多个并发读者，同时仅允许一个写者。`core.sync.RwLock` 采用写者优先公平策略（writer-preference fairness）——当有写者在排队等待时，新到达的读者会让出执行机会。

---

## 原子操作 — 无锁计数器/标志位 {#atomics-lock-free-counters-flags}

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

对于没有跨线程顺序约束的计数器使用 `MemoryOrdering.Relaxed`；对于同步握手使用 `Acquire`/`Release`。如有疑问，使用 `SeqCst`——它始终正确，仅在性能分析后再考虑放宽内存序。

---

## Actor — 长临界区 {#actor-long-critical-sections}

与其加锁，不如将状态交给专用任务持有，并通过通道通信：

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

// 客户端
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

优势：

- 无锁竞争——请求在通道中排队。
- Actor 内部可以执行任意异步操作（如数据库调用等）。
- 状态变更在 Actor 上线性化执行。
- 易于在测试中替换实现。

权衡：每次操作都有一次往返延迟。

---

## 常见陷阱——在 Mutex 内使用 `await` {#pitfall-await-inside-a-mutex}

由于 `core.sync.Mutex` 是基于 futex 的同步锁，跨越 `.await` 持有其守卫会使调用方串行化，并可能导致执行器卡顿或死锁：

```verum
// 切勿这样写
let mut guard = mu.lock().unwrap();
let response = fetch_remote(&url).await?;     // 跨越 await 阻塞其他调用方！
guard.commit(response);
```

先获取所需数据、释放守卫，然后再执行 `await`：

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

## 常见陷阱——加锁顺序导致的死锁 {#pitfall-deadlock-from-lock-ordering}

两把锁 + 两个任务 + 相反的获取顺序 = 死锁。缓解方法：

- 定义**规范的加锁顺序**（并写入文档！）。所有任务按相同顺序获取锁。
- 优先使用**单把锁**（或 Actor），而非多把锁。
- 若必须同时获取多把锁，请使用带重试的 `try_lock`。

---

## 延伸阅读 {#see-also}

- **[sync](/zh/docs/stdlib/sync)** — 原子类型、Mutex、RwLock、Condvar。
- **[async → 通道](/zh/docs/stdlib/async#channels)** — Actor 的通信原语。
- **[性能](/zh/docs/guides/performance)** — 当锁成为性能瓶颈时如何应对。
