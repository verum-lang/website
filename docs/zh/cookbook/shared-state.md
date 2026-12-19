---
title: 在任务间共享状态
description: Mutex、RwLock、Actor 与通道——如何选择合适的原语。
locale: "zh"
canonicalId: "cookbook/shared-state"
canonicalSha256: "58ecaf52145b1d2f"
slug: "/zh/docs/cookbook/shared-state"
---

# 在任务间共享状态 {#sharing-state-across-tasks}

你有一份逻辑状态，需要由多个任务共同读写。应该选用哪一种原语？

:::caution{title="Mutex 守卫生命周期仍不完善"}

`Shared` 包装的原子接收者在解释器与原生执行中都能保留所存储的原子值。该验证仅覆盖原始接收者标识本身，并未覆盖下方所有的并发组合形式。

在解释器与原生 AOT 之间，Mutex 守卫的所有权与清理行为仍存在差异：锁可能会过早释放，或在离开作用域后仍保持持有状态。在完整的生命周期行为得到验证之前，请将基于 Mutex 的示例仅视作 API 指导。参见[同步机制限制](/zh/docs/stdlib/sync)。
:::

## 决策矩阵 {#the-decision-matrix}

| 状态特征 | 竞争程度 | 选用方案 |
|---|---|---|
| 只读，启动时即冻结 | — | `Shared<T>`（无需加锁） |
| 读多写少，极少写入 | 低 | `Shared<RwLock<T>>` |
| 读写，简单 CAS | — | `AtomicU64` / `AtomicBool` / `AtomicPtr<T>` |
| 读写，短临界区 | 低至中 | `Shared<Mutex<T>>` |
| 读写，长临界区 | 任意 | 基于 `channel` 的 Actor |
| 仅追加日志 | 高 | `channel`（多读者时使用 MPMC） |
| 多写者累加器 | 高 | 原子操作 + 扇入汇总 |

---

## `Shared<T>` — 启动时冻结 {#shared-frozen-at-start}

```verum
let cfg = Shared.new(load_config()?);
for _ in 0..num_workers {
    let c = cfg.clone();
    spawn async move {
        use_config(&c);          // 不可变；无需加锁
    };
}
```

开销最低的方案。只要数据在创建后不再变化，就应使用它。

---

## `Shared<Mutex<T>>` — 短临界区 {#shared-short-critical-sections}

```verum
let state = Shared.new(Mutex.new(Counter { value: 0 }));

let c = state.clone();
spawn async move {
    for _ in 0..1000 {
        let mut g = c.lock().await;
        g.value += 1;
    }
};
```

**原则**：临界区内不应包含针对无关 Future 的 `.await`。如果确实需要，请考虑改用 Actor。

---

## `Shared<RwLock<T>>` — 读多写少 {#shared-read-mostly}

```verum
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));

async fn get_or_compute(cache: &Shared<RwLock<Map<Text, Value>>>, key: &Text) -> Value {
    // 快速路径：读锁
    {
        let r = cache.read().await;
        if let Maybe.Some(v) = r.get(key) { return v.clone(); }
    }
    // 慢速路径：写锁
    let v = compute_slow(key).await;
    let mut w = cache.write().await;
    w.insert(key.clone(), v.clone());
    v
}
```

允许多个并发读者，同时仅允许一个写者。在读负载极高的工作场景下，需留意写者饥饿问题。

---

## 原子操作 — 无锁计数器/标志位 {#atomics-lock-free-counters-flags}

```verum
let counter = Shared.new(AtomicU64.new(0));
let stopped = Shared.new(AtomicBool.new(false));

spawn async move {
    while !stopped.load(MemoryOrdering.Acquire) {
        counter.fetch_add(1, MemoryOrdering.Relaxed);
        sleep(10.millis()).await;
    }
};
```

对于没有跨线程顺序约束的计数器使用 `MemoryOrdering.Relaxed`；对于同步握手使用 `Acquire`/`Release`。如有疑问，使用 `SeqCst`——它始终正确，仅在性能分析后再考虑放宽内存序。

---

## Actor — 长临界区 {#actor-long-critical-sections}

与其加锁，不如将状态交给专用任务持有，并通过通道通信：

```verum
type Req is
    | Get { key: Text, reply: OneshotSender<Maybe<Value>> }
    | Put { key: Text, value: Value }
    | Shutdown;

async fn actor_loop(mut rx: Receiver<Req>) {
    let mut store: Map<Text, Value> = Map.new();
    while let Maybe.Some(req) = rx.recv().await {
        match req {
            Req.Get { key, reply } => {
                let _ = reply.send(store.get(&key).cloned());
            }
            Req.Put { key, value } => {
                store.insert(key, value);
            }
            Req.Shutdown => break,
        }
    }
}

// 客户端
fn make_actor() -> (ActorHandle, JoinHandle<()>) {
    let (tx, rx) = bounded<Req>(128);
    let h = spawn actor_loop(rx);
    (ActorHandle { tx }, h)
}

type ActorHandle is { tx: Sender<Req> };

implement ActorHandle {
    async fn get(&self, key: &Text) -> Maybe<Value> {
        let (reply, wait) = oneshot<Maybe<Value>>();
        self.tx.send(Req.Get { key: key.to_string(), reply }).await.unwrap();
        wait.await.unwrap()
    }
    async fn put(&self, key: Text, value: Value) {
        self.tx.send(Req.Put { key, value }).await.unwrap();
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

```verum
// 切勿这样写
let mut guard = mu.lock().await;
let response = Http.get(url).await?;     // 会使所有调用方串行化！
guard.commit(response);
```

先获取所需数据、释放守卫，然后再执行 `await`：

```verum
let req = {
    let g = mu.lock().await;
    g.build_request()
};
let response = Http.get(req.url).await?;
{
    let mut g = mu.lock().await;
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
