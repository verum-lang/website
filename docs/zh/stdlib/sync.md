---
sidebar_position: 2
title: sync
description: "原子操作、Mutex、RwLock、Once、Semaphore、Condvar、Barrier、WaitGroup —— 线程同步原语。"
status: partial
status_detail: "同步 API 在各后端上的支持尚不完整。Mutex 守卫生命周期在两个执行后端中均未完善。原生 OnceLock 在 macOS 上支持从竞争线程发布并读取整数。通过泛型初始化器调用以及转发借用记录的某些包装器在原生后端上的支持仍有限。"
status_defects:
  - area: "MutexGuard"
    summary: "当守卫仍在作用域内时，解释器可能报告锁已释放。原生后端的作用域退出清理也尚不完整。"
  - area: "Condvar"
    summary: "调用 lock 或 notify_one 的 ThreadBuilder 工作线程可能在类型检查阶段被拒绝。原生守卫清理以及特定目标平台的 futex 支持限制了阻塞等待。"
  - area: "OnceLock"
    summary: "原生编译可能会拒绝通过泛型初始化器进行的调用。转发已存储记录引用的包装器在调用方读取字段时可能会失败。"
locale: "zh"
canonicalId: "stdlib/sync"
canonicalSha256: "cc2cd4dd03eb8a23"
slug: "/zh/docs/stdlib/sync"
---

# `core.sync` — 同步原语 {#core-sync-synchronisation-primitives}

原子操作、锁类型、条件变量、屏障以及 `Send`/`Sync` 标记协议。

| 文件 | 内容 |
|---|---|
| `atomic.vr` | `AtomicInt`、`AtomicU8`..`AtomicU64`、`AtomicBool`、`AtomicPtr<T>`、`MemoryOrdering`（Relaxed/Acquire/Release/AcqRel/SeqCst）、`AtomicOrdering` 别名、`fence(order)`、`SpinLock`、`FutexLock` |
| `mutex.vr` | `Mutex<T>`、`MutexGuard<T>`、`LockResult<T>`、`TryLockResult<T>`、`PoisonError<T>`、`TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`、`RwLockReadGuard<T>`、`RwLockWriteGuard<T>` |
| `once.vr` | `Once`、`OnceState`（New/InProgress/Done/Poisoned）、`OnceLock<T>` |
| `semaphore.vr` | `Semaphore`、`SemaphoreGuard` |
| `condvar.vr` | `Condvar`、`WaitTimeoutResult`、`CondvarNotifyGuard`、`producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`、`BarrierWaitResult`、`Phaser`、`CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | 顶层重导出 + `Send`/`Sync` 标记协议实现 + `prelude` |

本模块中的所有锁均**基于 futex 实现**：发生竞争时会挂起线程（或在异步运行时上挂起任务），而不是忙等自旋。

## 模块状态 {#module-status}

每个 `core.sync.*` 模块都带有明确的一致性状态——与 [`core.base`](./base.md#module-status)、[`core.collections`](./collections.md#module-status) 和 [`core.time`](./time.md#module-status) 采用相同的契约。状态行是针对 `core-tests/sync/<module>/` 在解释器（Tier 0）和原生 AOT（Tier 1）下所覆盖的公共 API 的真值表。请结合下文的后端限制阅读每行的覆盖范围；解释器的结果并不保证原生后端具有同等表现。状态名称遵循[共享约定](./status-convention.md#status-keywords)。

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `atomic.vr` | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 项单元测试 + 14 项属性测试 + 10 项回归测试。包括 `MemoryOrdering` 5 变体两两互斥性 + `name()` 规范令牌单射性 + `Eq` 定律。回归套件中包含 `AtomicInt`/`AtomicBool` 单线程 `load`/`store`/`fetch_add` 往返测试。实时原子竞争测试延后至 `vcs/specs/L2-standard/sync/atomic/`。 |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — 构造与中毒状态检查并不能保证守卫生命周期的正确性。参见下文的后端限制。 |
| `rwlock.vr` | **partial** | 源码定义了写者优先、中毒恢复及分离的等待队列。并发守卫移交仍需端到端运行时验证。[RwLock 审计](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 项单元测试 + 8 项属性测试 + 4 项回归测试。`try_acquire` / `release` / `try_acquire_many` / `release_many` 完整顺序周期。回归测试中固化了 `add_permits` 双重增长（同时增加容量和可用数）+ `forget_permit` 非对称缩减 + `binary() ≡ new(1)`。实时竞争测试位于 L2。 |
| `condvar.vr` | **partial** | 公共 API 支持谓词等待、超时和守卫恢复。阻塞投递存在下文所述的解释器与原生后端限制。[条件变量](#condvar-condition-variable) |
| `barrier.vr` | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 项单元测试 + 8 项属性测试 + 8 项回归测试，其中 15 项标为 `@ignore`（审计 § 3.1 次要项——相同的 Tier-0 futex FFI 符号缺失；`Phaser.register`/`terminate` 以及 `CountDownLatch.count_down` 归零会触及 `futex_wait`/`wake`）。当前活跃路径（`Barrier.new` + 访问器 + `BarrierWaitResult` 形状 + `Default` + `Phaser.new` + 原子访问器 + `CountDownLatch.new` + 零计数器立即放行快速路径）全部通过（GREEN）。实时多线程会合与 futex 路径位于 L2。 |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 项单元测试 + 7 项属性测试 + 4 项回归测试。**§A 本轮已关闭**：位于 `crates/verum_vbc/src/interpreter/waitgroup.rs` 的 Tier-0 解释器句柄表取代了惰性空操作桩。**§B 本轮已关闭**：已移除 `method_dispatch.rs:4059` 处针对 `Int` 接收者的 Duration 偏好 `"add"` 拦截——该拦截曾对任何单字段记录拆箱接收者生效。实时并发 `wait()`+`done()` 位于 L2。 |
| `once.vr` | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 项单元测试 + 11 项属性测试 + 6 项回归测试。`OnceState` 4 变体两两互斥矩阵 + `name()` 规范令牌（"New" / "InProgress" / "Done" / "Poisoned"）+ `Eq` 自反性/不等性。实时多线程 `Once.call_once` / `call_once_force` 位于 L2。 |
| `mod.vr` | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 项单元测试 + 8 项回归测试。顶层重导出解析 + 子模块直接路径等价性（`Mutex` / `RwLock` / `MemoryOrdering` / `OnceState` 通过 `core.sync.X` 和 `core.sync.<sub>.X` 路径均解析为同一实体）+ 精选 prelude（`Mutex` / `MutexGuard` / `RwLock` / `AtomicInt` / `AtomicBool` / `Send` / `Sync`）解析。 |

该状态表才是运行时的真实情况，而非文件中的 `lifecycle` 注解：`lifecycle: Lifecycle.Theorem("v0.1")` 是*规范*生命周期（契约所承诺的内容）；上表则是*实现*生命周期（运行时当前实际提供的能力）。当二者出现分歧时，调用方应以该表作为真实依据。

---

## 原子操作 {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // 原子上下文使用的别名
```

`MemoryOrdering` 实现了 `name() -> Text` + `Display` + `Debug` + `Eq`——在编写状态机断言时非常实用：

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### 原子整数类型 {#atomic-integer-types}

`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64` 和 `AtomicBool` 提供了针对标量值的原子操作。可用操作取决于具体的值类型。

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // 按位操作
a.fetch_max(value, order) / fetch_min                   // 单调操作
a.get_mut() -> &mut V                                   // 独占访问
a.into_inner() -> V                                     // 消耗所有权
```

在 `AtomicU16` 上，`swap`、`fetch_add`、`fetch_sub`、`fetch_and` 和 `fetch_or` 会返回操作前的 16 位值。加法与减法按模 65,536 回绕。成功的 `compare_exchange` 会在 `Ok` 中返回先前的值；失败的比较会在 `Err` 中返回观测到的值，并保持计数器不变。每次操作都会访问所寻址的计数器。

### 内存屏障 {#memory-fence}

```verum
fence(order)              // 独立内存屏障（x86_64 上为 mfence/lfence/sfence；
                          // aarch64 上为 dmb 变体）
compiler_fence(order)     // 仅阻止编译器重排
```

### 内存序指南 {#ordering-guide}

| 内存序 | 适用场景 |
|---|---|
| `Relaxed` | 计数器、统计数据——无需跨线程顺序保证 |
| `Acquire` | 必须看到此前 `Release` 写入的加载操作（加锁侧） |
| `Release` | 发布此前所有写入的存储操作（解锁侧） |
| `AcqRel`  | 同时具备获取与释放语义的读-改-写操作 |
| `SeqCst`  | 所有 `SeqCst` 操作间的全序（最强保证；拿不准时使用此项） |

### 堆所有权与原子指针 {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` 创建一个空的地址槽。`Heap.new(value)` 为已分配的值创建所有者。

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` 接收一个期望地址和一个替换地址，二者类型均为 `&unsafe T`。交换成功会发布新地址。调用方必须在所有读端完成之前保持该内存分配存活。在解释器中通过 `Heap.from_raw(raw)` 回收内存分配可能会在 `AllocationHeader.load_generation` 中引发空指针解引用失败，即便该 `raw` 直接来自 `Heap.new(42).into_raw()` 也是如此。

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // 建议性的 —— 显式调用（非 panic 驱动；见审计 §3.2）
m.clear_poison()
m.is_locked() -> Bool                    // 尽力而为（best-effort）

m.get_mut() -> LockResult<&mut T>        // 独占借用，无需加锁
m.into_inner() -> LockResult<T>          // 消耗所有权
```

`MutexGuard<T>` 实现了 `Deref<Target=T>` + `DerefMut`。其契约是在守卫被销毁前持有锁，并在销毁时释放锁。

**已知限制：** 这一生命周期契约在两个后端中均尚未可靠生效。当守卫仍在作用域内时，解释器可能会报告互斥锁已解锁；原生守卫清理在退出作用域时也可能未能释放锁。请勿将下面这种预期中的作用域退出模式当作已验证的同步保证来依赖。

```verum
{
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // 预期的释放点；参见上文的生命周期限制
```

### Verum 中的中毒是建议性的 {#poisoning-is-advisory-in-verum}

与 Rust 不同，Verum **不会**在守卫析构期间发生 panic 时自动触发中毒——语言尚未暴露“当前正在栈展开”的谓词。在持有守卫期间检测到状态不一致的调用方，**必须**在抛出错误或 panic 之前显式调用 `mutex.poison()`。相关说明记录于 `core/sync/mutex.vr:91-104`，并在[回归测试套件](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr)中固化。

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

多个读者可以同时持有锁。写者需要独占访问。一旦读者观测到有写者正在排队，它就会等待，直到能够在不延迟该写者的前提下获取守卫。最后一个读者会唤醒一个等待中的写者。写者释放锁时会同时通知两个队列，以便符合条件的读者可以共同继续执行。具体调度决定单个写者的等待时长。

获取成功会返回一个守卫。获取已中毒的锁会返回包含守卫的错误。可以对中毒错误调用 `into_inner()` 来检查或修复受保护的值。发生竞争时，`try_read()` 和 `try_write()` 会返回 `WouldBlock`。[RwLock 实现](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — 单次初始化 {#once-one-time-initialisation}

`Once.call_once(f)` 会执行一次同步初始化器。在初始化过程中到达的调用方会等待其完成。看到已完成的 `Once` 的调用方则会立即返回。`state()` 报告 `OnceState.New`、`InProgress`、`Done` 或 `Poisoned`。

如果初始化器发生 panic，调用方会收到该 panic，随后的 `call_once` 将报告该单元已中毒。`call_once_force` 可以认领已中毒的单元并运行恢复初始化器。`try_call_once` 还接受返回 `Result` 的初始化器。返回 `Err(e)` 会将错误传回给调用方，并使该单元保持可用以供再次尝试。

`OnceLock<T>` 存储胜出初始化器产生的值。`get()` 返回 `Maybe<&T>`。使用 `get_or_init(f)` 可借用已存储的值，或在尚未初始化时先执行初始化。在调用 `take(&mut self)` 将值移出并使槽位重新可用之前，必须先结束该借用。

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` 在成功安装值时返回 `Ok(())`。`try_get_or_set(value)` 向胜出的调用方返回 `Ok(&T)`。若槽位已初始化，二者均会在 `Err(value)` 中退回调用方提供的值。当初始化器返回错误时，`get_or_try_init(f)` 会使槽位保持可用状态。在初始化器发生 panic 后，独占调用 `take()` 会清除中毒状态。

在 macOS 上，对 `set` 和 `try_get_or_set` 的竞争调用可以发布一个整数，随后每个线程都可通过 `get()` 读取该整数。原生编译仍可能拒绝通过泛型初始化器进行的调用。通过包装器转发借用记录在调用方读取字段时也可能会失败。[运行时覆盖范围](./runtime.md#submodule-status-overview)

---

## `Semaphore` — 计数许可 {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // new(1) 的别名

sem.acquire()                            // 通过 futex 阻塞直到许可可用
sem.try_acquire() -> Bool                // 非阻塞
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII

sem.available_permits() -> Int           // 钳位为非负值
sem.max_permits() -> Int
sem.add_permits(n)                       // 同时增加容量与可用许可数
sem.forget_permit()                      // 永久缩减容量
```

`SemaphoreGuard` 在被销毁时释放持有的许可。

### 避免唤醒丢失的内存序依据 {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` 在 `waiters.fetch_add` 上使用 `Release` 内存序，从而使等待者注册与 `release()` / `release_many()` / `add_permits()` 中的 `Acquire` 加载建立同步关系（synchronises-with）。如果使用 `Relaxed`，并发的释放方可能会在等待者的递增操作可见之前读到 `waiters == 0`，从而跳过 `futex_wake`。参见 `core/sync/semaphore.vr:78-87`。

---

## `Condvar` — 条件变量 {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // 无条件通知 —— 无 `if waiters > 0` 守卫条件
cv.notify_all()
cv.waiter_count() -> Int
```

等待者在持有互斥锁时捕获一个 32 位序列号的快照，释放守卫，并在序列号仍匹配时挂起线程。每次通知都会在唤醒等待者之前递增该序列号。这也涵盖了生产者在通知前先释放谓词互斥锁的情况。`wait_while` 在每次唤醒后都会在重新获取的互斥锁保护下检查谓词。

`wait_timeout` 返回重新获取的守卫和一个超时标志。非正的超时时间会请求立即重新获取锁。已中毒的互斥锁会返回携带该守卫和超时标志的 `PoisonError`。

解释器会在单个队列锁下比较序列号并注册等待者。唤醒空地址返回零。广播仅能到达注册在该地址上的线程。调用 `Mutex.lock` 或 `Condvar.notify_one` 的 `ThreadBuilder.spawn` 回调可能会被拒绝，因为编译器缺乏所导入方法的同步属性证据。原生阻塞还取决于守卫清理以及目标平台的 futex 实现。原生 futex 生成器目前未根据目标操作系统进行选择，而是直接生成 Darwin 操作。[解释器挂起实现](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [原生 futex 实现](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` 接收
// 你想要保护的任意状态。标准库中没有裸 `Queue` ——
// `Deque` 是双端队列。
let (mu, cv) = producer_consumer_pair(Deque.new());
// 生产者
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// 消费者
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // 先进先出：从队头取出，而非队尾
}
```

---

## `Barrier` — N 线程会合点 {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: 每次同步中恰好有一个为 true
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // 近似值
barrier.generation() -> Int               // 每次通过后递增
```

`Barrier` 是可复用的——每当所有 N 个线程都到达后，`generation` 就会递增，屏障随之重置以接收下一批线程。

### `Phaser` — 可复用、可动态增减、可终止的屏障 {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // 返回当前阶段编号
phaser.arrive_and_await() -> Int          // 返回刚刚完成的阶段编号
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**紧凑状态编码**（参见 `core/sync/barrier.vr:262-298`）：

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 位 = 约 10.7 亿个阶段)
Bit  62:    terminated
Bit  63:    UNUSED（符号位 —— 历史上曾用于存放 terminated，导致通过算术右移解码 phase 时发生静默损坏；该标志位现位于 bit 62）
```

在并发 `register` / `arrive_and_await` 下推进阶段时使用的 CAS 循环**必须**保留 `TERMINATED_BIT`——丢失该位会在下一次到达时静默解除 phaser 的终止状态。这与 `arrive_and_deregister` 修复的属于同一类数据丢失问题；二者均已固化在 [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr) 中。

### `CountDownLatch` — 一次性倒计时门栓 {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
```

`wait_for_zero_timeout` 在互斥锁保护下针对谓词循环等待，并在每次迭代时根据绝对单调截止时间重新计算 `remaining_ns`。发生虚假唤醒时必须重新检查谓词，而不能直接报告超时。参见 `core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout`。

---

## `WaitGroup` — Go 风格的任务完成屏障 {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // 阻塞直到计数器 == 0
wg.try_wait() -> Bool                     // 非阻塞
```

### Tier-0 解释器句柄表 {#tier-0-interpreter-handle-table}

位于 `crates/verum_vbc/src/interpreter/waitgroup.rs` 的解释器为 `WaitGroup` 提供了真实且线程安全的句柄表。修复之前，这些内建函数（`__waitgroup_new_raw`、`__waitgroup_add_raw`、`__waitgroup_done_raw`、`__waitgroup_wait_raw`、`__waitgroup_try_wait_raw`、`__waitgroup_destroy_raw`）都是始终返回 0/1 的惰性空操作桩——所有一致性测试都在错误计数器状态下静默通过（甚至在未归零的组上 `try_wait` 也返回 true）。现在的句柄表会在每次 `new()` 时分配单调递增的新句柄，在 `Mutex` 保护下跟踪每个 WG 的计数器，并在计数器已归零时对 `done()` 进行钳位处理（而非向下溢出）。

### 已移除单字段记录的 `"add"` 拦截 {#single-field-record-add-intercept-removed}

`crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059` 曾包含一个偏向 Duration 的 `"add"` 拦截逻辑，会对任意 `is_int()` 接收者触发并计算 `v + other`。结合 Verum 的单字段记录拆箱优化，这导致 `WaitGroup { handle: Int }.add(delta)` 静默丢弃了对底层 `__waitgroup_add_raw` 内建函数的调用，直接返回裸的 `handle + delta`——从而破坏了所有期望计数器递增的一致性测试。该拦截现已移除；Duration 的 `Add.add` 继续通过其 Verum 侧函数体与 `time_duration_add` 内建函数进行分发。这与 [Duration 记录拆箱审计](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g)属于同一缺陷面。

---

## `Send` 与 `Sync` {#send-and-sync}

从 `core.base.protocols` 导入的标记协议。在满足相应的 `T: Send` / `T: Send + Sync` 约束时，会自动为基本类型、`Heap<T>`、`Shared<T>`、`List<T>`、`Map<K,V>`、`Set<T>`、`Channel<T>`、`Mutex<T>`、`Maybe<T>`、`Result<T,E>`、`AtomicInt`、`AtomicBool` 派生。

```verum
type Send is protocol {};      // 值可以跨线程转移
type Sync is protocol {};      // &T 可以跨线程共享
```

### 自动派生表 {#auto-derivation-table}

| 类型 | 满足 `Send` 的条件 | 满足 `Sync` 的条件 |
|---|---|---|
| 基本类型（Int / Float / Bool / Byte / Char / Text） | 总是 | 总是 |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send`（锁本身保证互斥） |
| `Maybe<T>` / `Result<T, E>` | 成员全部为 Send | 成员全部为 Send + Sync |
| `AtomicInt` / `AtomicBool` | 总是 | 总是 |

### 显式退出（Opting out） {#opting-out}

```verum
type MyType<T>: !Sync = ...;             // 在泛型约束中
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## Prelude {#prelude}

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

使用以下语句引入你的文件：

```verum
mount core.sync.*;              // 无 `prelude` 子模块 —— `mod.vr`
                                // 直接重导出了 35 个名称
```

---

## 交叉引用 {#cross-references}

- **[base → Cell/RefCell](/zh/docs/stdlib/base)** — 非线程安全等价物（无需加锁的可变性）。
- **[async](/zh/docs/stdlib/async)** — 支撑异步感知锁的执行器。
- **[intrinsics](/zh/docs/stdlib/intrinsics)** — `atomic_load_*`、`atomic_store_*`、`atomic_cas_*`、`atomic_fetch_*`、`fence`、`futex_wait`、`futex_wake`、`spinlock_*`。
- **[runtime](/zh/docs/stdlib/runtime)** — 全局运行时上下文引导（内部使用 `Once`）。
