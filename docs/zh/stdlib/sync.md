---
sidebar_position: 2
title: "sync（同步）"
description: "原子类型、Mutex、RwLock、Once、Semaphore、Condvar、Barrier、WaitGroup —— 线程同步原语。"
status: partial
status_detail: "同步 API 的后端覆盖仍不完整。互斥锁守卫（Mutex guard）的生命周期在两个执行后端中均未完善。原生（Native）路径的 OnceLock 在 macOS 上支持多线程竞争发布与读取整数。泛型初始化器调用以及部分转发借用记录的包装器在原生后端中仅提供有限支持。"
status_defects:
  - area: "MutexGuard（互斥锁守卫）"
    summary: "当守卫仍在作用域内时，解释器可能会错误报告锁已释放。原生后端的作用域退出清理也尚未完善。"
  - area: "Condvar（条件变量）"
    summary: "调用 lock 或 notify_one 的 ThreadBuilder 工作线程可能在类型检查阶段被拒绝。原生守卫清理以及特定目标平台的 futex 支持限制了阻塞等待。"
  - area: "OnceLock（单次初始化锁）"
    summary: "原生编译可能会拒绝通过泛型初始化器发起的调用。当调用方读取字段时，转发指向已存储记录的引用的包装器可能会失败。"
locale: "zh"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/zh/docs/stdlib/sync"
---

# `core.sync` —— 同步原语 {#core-sync-synchronisation-primitives}

原子操作、锁类型、条件变量、屏障以及 `Send`/`Sync` 标记协议。

### 环分层与挂载路径 {#ring-layering-and-mount-paths}

`core.sync` 横跨标准库的两个环，因为原子原语位于硬件/系统调用边界，而锁容器位于数据层：

| 层级 | 模块 | 所属环 | 是否由 `core.sync` 重导出？ |
|---|---|---|---|
| **原子与底层锁** | `core.sync.atomic` | **Ring 1（`platform`，内聚）** | 重导出了 `AtomicInt`、`AtomicU8`..`AtomicU64`、`AtomicBool`、`AtomicPtr`、`MemoryOrdering`、`AtomicOrdering`、`fence`；`SpinLock` 与 `FutexLock` 需从 `core.sync.atomic` 显式挂载。 |
| **高层原语** | `core.sync`（`mutex`、`rwlock`、`once`、`semaphore`、`condvar`、`barrier`、`waitgroup`） | **Ring 2（`data`）** | 核心类型由 `core.sync` 重导出；`OnceLock` 需从 `core.sync.once` 显式挂载，`LockResult`、`TryLockResult`、`PoisonError`、`TryLockError` 需从 `core.sync.mutex` 显式挂载。 |

| 文件 | 所属环 | 包含内容 |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`、`AtomicU8`..`AtomicU64`、`AtomicBool`、`AtomicPtr<T>`、`MemoryOrdering`（`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`）、`AtomicOrdering` 别名、`fence(order)`、`SpinLock`、`FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`、`MutexGuard<T>`、`LockResult<T>`、`TryLockResult<T>`、`PoisonError<T>`、`TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`、`RwLockReadGuard<T>`、`RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`、`OnceState`（`New`/`InProgress`/`Done`/`Poisoned`）、`OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`、`SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`、`CondvarNotifyGuard`、`WaitTimeoutResult`、`producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`、`BarrierWaitResult`、`Phaser`、`CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | 顶层重导出 + `Send`/`Sync` 标记协议实现 + `prelude` |

本模块中的所有锁均**基于 futex 实现**：发生竞争时会挂起线程（或在异步运行时上挂起任务），而非忙等自旋。

## 快速开始 {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### 选择同步原语 {#choosing-a-primitive}

| 需求 | 原语 | 说明 |
|---|---|---|
| 单个无锁计数器、标志位或指针 | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | 开销最低；请显式选择 `MemoryOrdering`。 |
| 共享可变状态的互斥访问 | `Mutex<T>` | 独占访问；建议性中毒机制（`mutex.poison()`）。 |
| 读多写少的共享状态 | `RwLock<T>` | 支持并发读者，写者优先的独占写入。 |
| 一次性延迟初始化 | `Once` / `OnceLock<T>` | 仅运行一次初始化器；`OnceLock<T>` 存储初始化结果。 |
| 有界并发许可数控制 | `Semaphore` / `SemaphoreGuard` | 计数许可；`Semaphore.binary()` 等价于 `new(1)`。 |
| 等待直到某谓词为真 | `Condvar` + `Mutex<T>` | 通过 `wait_while` 在循环中重新检查谓词。 |
| 固定大小 N 线程汇合 / 阶段同步 | `Barrier` / `Phaser` / `CountDownLatch` | 每个 `Barrier` 代次恰好有一个线程满足 `is_leader()`。 |
| 等待一组动态数量的任务完成 | `WaitGroup` | 启动前调用 `add(n)`，每个工作线程结束调用 `done()`，主线程 `wait()` 汇合。 |
| 执行器上的非阻塞异步任务 | [`core.async`](/zh/docs/stdlib/async) | 优先使用异步通道、`AsyncSemaphore` 和 `Nursery`，避免阻塞 OS 线程。 |

## 模块状态 {#module-status}

每个 `core.sync.*` 模块都带有明确的一致性状态标识——其契约与 [`core.base`](./base.md#module-status)、[`core.collections`](./collections.md#module-status) 以及 [`core.time`](./time.md#module-status) 相同。状态行是由 `core-tests/sync/<module>/` 针对解释器（Tier 0）与原生 AOT（Tier 1）所测得的该模块公开 API 的真值表。请将每一行的覆盖范围与下方的后端限制结合阅读；解释器的测试结果并不构成原生后端对等性的保证。状态名称遵循[统一约定](./status-convention.md#status-keywords)。

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) —— `MemoryOrdering` 变体互斥性、`name()` 规范令牌单射性及 `Eq` 定律；单线程 `AtomicInt`/`AtomicBool` 的 load/store/fetch_add 往返测试。真实原子竞争测试位于语言级一致性测试套件中。 |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) —— 构造与中毒状态检查尚未验证守卫生命周期。请参阅下方的后端限制。 |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) —— 源码定义了写者优先策略、中毒恢复及独立等待队列；并发守卫交接仍需端到端运行时验证。 |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) —— 顺序 `try_acquire`/`release`/`try_acquire_many`/`release_many` 循环、`add_permits` 容量与可用计数更新、`forget_permit`，以及 `binary()` 与 `new(1)` 的等价性。真实竞争测试位于 L2 规范测试中。 |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) —— 公开 API 支持谓词等待、超时等待及守卫恢复。阻塞唤醒投递在解释器与原生后端中存在下文所述的限制。[条件变量](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) —— `Barrier.new`、访问器、`BarrierWaitResult`、`Default`、`Phaser.new`、原子访问器以及 `CountDownLatch.new` 零计数快速路径均已通过；依赖 futex 的等待路径由 L2 覆盖。 |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) —— 由 `crates/verum_vbc/src/interpreter/waitgroup.rs` 中的 Tier-0 解释器句柄表提供支持；真实并发 `wait()`/`done()` 覆盖位于 L2。 |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) —— `OnceState` 变体互斥性、`name()` 规范令牌（`New` / `InProgress` / `Done` / `Poisoned`）及 `Eq` 定律。多线程 `Once.call_once` / `call_once_force` 覆盖位于 L2。 |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) —— 顶层重导出解析、子模块直接引用等价性，以及精选预导入解析（`Mutex`、`MutexGuard`、`RwLock`、`AtomicInt`、`AtomicBool`、`Send`、`Sync`）。 |

上方状态表独立于各源文件中的 `@arch_module(..., lifecycle: Lifecycle.Definition)` 声明，记录当前的运行时一致性状态。在评估某一后端当前实际提供的能力时，请以上方表格及所链接的一致性测试套件为准。

---

## 原子操作 {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // 原子上下文的别名
```

`MemoryOrdering` 实现了 `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq` —— 非常适合用于状态机断言：

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### 原子整数类型 {#atomic-integer-types}

`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64` 与 `AtomicBool` 提供了标量值上的原子操作（全部实现了 `Default` 与 `Debug`；`AtomicPtr`、`SpinLock` 与 `FutexLock` 也实现了 `Default`）。`AtomicBool` 公开了 `new`、`load`、`store`、`swap`、`compare_exchange`、`compare_exchange_weak` 与 `get_mut`（没有 `fetch_*` 方法）；`AtomicInt` 还额外提供了 `increment(order)` 与 `decrement(order)`。

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // 按位运算（仅 AtomicU8 支持 fetch_xor）
a.fetch_max(value, order) / fetch_min                   // 单调极值（AtomicInt）
a.get_mut() -> &mut V                                   // 独占访问
```

在 `AtomicU16` 上，`swap`、`fetch_add`、`fetch_sub`、`fetch_and` 和 `fetch_or` 返回先前的 16 位值。加法和减法对 65,536 取模回绕。成功的 `compare_exchange` 在 `Ok` 中返回先前的值；失败的比较则在 `Err` 中返回观测到的当前值，并保持计数器不变。每次操作都会访问所寻址的计数器。

原子加载、存储、比较并交换以及读-改-写操作在 Tier 0 与 Tier 1 上均可跨调用边界统一作用于暴露的局部标量寄存器与记录字段，同时在发生内存访问前干净地拒绝不兼容的载体（托管堆对象头部、不匹配的标量位宽、已回收的暴露寄存器地址、非整数操作数以及通过只读借用发起的写入）。

### 内存屏障 {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // 独立硬件屏障（x86_64 上为 mfence/lfence/sfence；
                                       // aarch64 上为 dmb 变体）
compiler_fence(MemoryOrder.SeqCst);    // 仅阻止编译器重排（从 core.intrinsics 挂载）
```

`core.sync` 从 `core.sync.atomic` 重导出了 `fence(order: MemoryOrdering)`，而 `compiler_fence(order: MemoryOrder)` 未由 `core.sync` 重导出，必须从 `core.intrinsics`（或 `core.intrinsics.atomic`）显式挂载。

### 内存序指南 {#ordering-guide}

| 内存序 | 适用场景 |
|---|---|
| `Relaxed` | 计数器、统计信息 —— 不需要跨线程顺序保证 |
| `Acquire` | 必须观测到先前 `Release` 写入的读取操作（加锁的读端） |
| `Release` | 发布先前所有写入的存储操作（释放锁的写端） |
| `AcqRel`  | 同时具备获取与释放语义的读-改-写操作 |
| `SeqCst`  | 所有 `SeqCst` 操作之间的全序关系（最强保证；拿不准时使用） |

### 堆所有权与原子指针 {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` 创建一个空地址槽位。`Heap.new(value)` 为所分配的值创建一个所有者。

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` 接收一个期望地址与一个替换地址，两者类型均为 `&unsafe T`。成功的交换会发布新地址。调用方必须在所有读者完成访问前保持该内存分配存活，并对其通过 `Heap.into_raw()` 转出的每个分配，使用其原始元素类型恰好通过 `unsafe { Heap.from_raw(raw) }` 回收一次。

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // 建议性标记 — 需显式调用，不由 panic 触发
m.clear_poison()
m.is_locked() -> Bool                    // 尽力而为（best-effort）

m.get_mut() -> LockResult<&mut T>        // 独占借用，无需加锁
m.into_inner() -> LockResult<T>          // 消耗所有权
```

`MutexGuard<T>` 实现了 `Deref<Target=T>` + `DerefMut`。其契约是在守卫被丢弃前一直持有锁，并在析构时释放锁。

**已知限制：** 这一生命周期契约目前在两个后端中均尚未可靠实现。当守卫仍在作用域内时，解释器可能会报告互斥锁已解锁；原生守卫清理在退出作用域时也可能未能释放锁。请勿将以下预期的作用域退出模式视为已获验证的同步保证。

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // 预期的释放点；参见上方的生命周期限制说明
```

### 中毒状态在 Verum 中是建议性的 {#poisoning-is-advisory-in-verum}

与 Rust 不同，Verum 不会在守卫析构期间发生 panic 时自动标记中毒（auto-poison）—— 语言尚未暴露“当前正在栈展开（unwinding）”的谓词。在持有守卫期间检测到不一致状态的调用方，必须在抛出错误或 panic 之前显式调用 `mutex.poison()`。参见 `core/sync/mutex.vr` 与[回归测试套件](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr)。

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

多个读者可以同时持有该锁。写者需要独占访问权限。一旦读者观测到队列中已有等待的写者，它就会等待，直到能够在不延迟该写者的情况下获取守卫为止。最后一个读者会唤醒一个等待中的写者。写者释放锁时会同时通知两个队列，以便符合条件的读者能够一同继续执行。具体由调度器决定单个写者的等待时长。

成功获取锁会返回一个守卫。若锁处于中毒状态，获取操作将返回包含该守卫的错误。可以对中毒错误调用 `into_inner()`，以检查或修复受保护的值。在发生竞争时，`try_read()` 与 `try_write()` 会返回 `WouldBlock`。请参阅 [RwLock 实现](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)。

---

## `Once` —— 单次初始化 {#once-one-time-initialisation}

`Once.call_once(f)` 会执行一次同步初始化器。在初始化进行期间到达的调用方会等待其完成。观测到 `Once` 已完成初始化的调用方则会立即返回。`state()` 会返回 `OnceState.New`、`InProgress`、`Done` 或 `Poisoned`，而 `is_completed()` 会报告初始化是否已完成。

如果初始化器发生 panic，该调用方会收到此 panic，随后的 `call_once` 调用则会报告该单元格已中毒。`call_once_force` 可以接管已中毒的单元格并运行恢复初始化器。`try_call_once` 还支持返回 `Result` 的初始化器；若返回 `Err(e)`，则会将错误返还给调用方，并使该单元格保持可用状态以供再次尝试。

`OnceLock<T>` 用于存储胜出的初始化器所产生的值（`is_initialized()` 可在不借用的情况下检查值是否已存在）。`get()` 返回 `Maybe<&T>`。使用 `get_or_init(f)` 可借用已存储的值，或在尚未初始化时先进行初始化。必须在调用 `take(&mut self)` 之前结束该借用，以便将值移出并使槽位重新可用。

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

`set(value)` 在成功安装值时返回 `Ok(())`。`try_get_or_set(value)` 会向胜出的调用方返回 `Ok(&T)`。如果槽位已经初始化，两者都会在 `Err(value)` 中退回调用方所提供的值。当初始化器返回错误时，`get_or_try_init(f)` 会使槽位保持未初始化的可用状态。在初始化器发生 panic 之后，独占调用 `take()` 会清除中毒状态。

在 macOS 上，对 `set` 和 `try_get_or_set` 的竞争调用可以发布一个整数，随后每个线程都可以通过 `get()` 读取该整数。原生编译目前仍可能拒绝通过泛型初始化器发起的调用。通过包装器转发借用记录时，当调用方读取其字段，也可能会失败。请参阅[运行时覆盖情况](./runtime.md#submodule-status-overview)。

---

## `Semaphore` —— 计数信号量 {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // new(1) 的别名

sem.acquire()                            // 通过 futex 阻塞直到可用
sem.try_acquire() -> Bool                // 非阻塞
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII 守卫
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // 钳位为非负值
sem.max_permits() -> Int
sem.add_permits(n)                       // 同时增加容量与可用许可数
sem.forget_permit()                      // 永久缩减容量
```

`SemaphoreGuard` 在被丢弃时释放所持有的许可（调用 `guard.forget()` 可消耗守卫而不归还许可）。

### 避免丢失唤醒的内存序原理 {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` 在 `waiters.fetch_add` 上使用 `Release` 内存序，从而使等待者注册操作与 `release()` / `release_many()` / `add_permits()` 中的 `Acquire` 加载建立同步关系（synchronises-with）。如果改用 `Relaxed`，并发的释放方可能会在等待者的增量变得可见之前读到 `waiters == 0`，从而跳过 `futex_wake`。参见 `core/sync/semaphore.vr`。

---

## `Condvar` —— 条件变量 {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // 无条件唤醒 — 无 `if waiters > 0` 守卫
cv.notify_all()
cv.waiter_count() -> Int
```

等待方在持有互斥锁时拍摄一个 32 位序列号的快照，随后释放守卫，并在序列号仍然匹配时进入挂起。每次通知都会在唤醒等待方之前递增该序列号。这也同样覆盖了生产者在发出通知前先释放谓词互斥锁的情况。`wait_while` 会在每次唤醒后于重新获取的互斥锁保护下检查谓词。

`wait_timeout` 返回 `LockResult<(MutexGuard<T>, Bool)>`：重新获取的守卫与直接配对的布尔超时标志（超时为 `true`，被通知或虚假唤醒为 `false`）。非正数的超时时长会请求立即重新获取锁。如果互斥锁处于中毒状态，则会返回携带守卫与超时标志的 `PoisonError<(MutexGuard<T>, Bool)>`。`core.sync.condvar` 还导出了 `WaitTimeoutResult`（`WaitTimeoutResult.new(timed_out)`、`.timed_out() -> Bool`）与 `CondvarNotifyGuard`（在 drop 时调用 `notify_one()` 或 `notify_all()` 的 RAII 守卫）。

解释器会在同一个队列锁的保护下比较序列号并注册等待方。唤醒空地址会返回零。广播仅会触达已注册在该地址上的线程。调用 `Mutex.lock` 或 `Condvar.notify_one` 的 `ThreadBuilder.spawn` 回调可能会被拒绝，因为编译器缺乏所导入方法的同步计算属性证明。原生阻塞同样依赖于守卫清理以及目标平台的 futex 实现（通过目标三元组检查在 macOS 上选择 Darwin `__ulock_wait`/`__ulock_wake`，在 Linux 上选择直接 `SYS_futex` 系统调用）。请参阅[解释器挂起实现](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [原生 futex 实现](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)。

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` 接收
// 任意需要受保护的值。标准库中没有裸 `Queue` ——
// `Deque` 是双端队列。
let (mu, cv) = producer_consumer_pair(Deque.new());
// 生产者
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// 消费者
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO：从队头（front）而非队尾（back）取出
}
```

---

## `Barrier` —— N 线程汇合屏障 {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader：每次同步恰好有一个线程为 true
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // 近似值
barrier.generation() -> Int               // 每次通过时递增
```

`Barrier` 是可重用的 —— 每当所有 N 个线程都到达时，`generation` 就会递增，屏障随之重置以迎接下一批线程。

### `Phaser` —— 可重用、可扩展、可终止屏障 {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // 返回当前阶段编号
phaser.arrive_and_await() -> Int          // 返回刚刚完成的阶段编号
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**紧凑位状态编码**（参见 `core/sync/barrier.vr`）：

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase（30 位 ≈ 10.7 亿个阶段）
Bit  62:    terminated
Bit  63:    UNUSED（符号位 — 历史上曾存放 terminated，
            因算术右移曾静默破坏阶段解码；该标志现位于第 62 位）
```

在并发执行 `register` / `arrive_and_await` 时的阶段推进使用了一个 CAS 循环，该循环必须保留 `TERMINATED_BIT` —— 丢失该位会在下一次到达时静默解除 phaser 的终止状态。这与 `arrive_and_deregister` 修复的属于同一类数据丢失缺陷；两者均已固定在 [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr) 中。

### `CountDownLatch` —— 一次性倒计数门闩 {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // 实现了 Debug
```

`wait_for_zero_timeout` 在互斥锁保护下对谓词进行循环检查，每次迭代都会根据绝对单调截止时间重新计算 `remaining_ns`。发生虚假唤醒时必须重新检查谓词，而不能直接报告超时。参见 `core/sync/barrier.vr` 中的 `CountDownLatch.wait_for_zero_timeout`。

---

## `WaitGroup` —— Go 风格任务完成等待组 {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // 阻塞直到计数器归零
wg.try_wait() -> Bool                     // 非阻塞
wg.destroy();                             // 显式释放句柄表槽位
```

### Tier-0 解释器句柄表 {#tier-0-interpreter-handle-table}

解释器（`crates/verum_vbc/src/interpreter/waitgroup.rs`）为 `WaitGroup` 提供线程安全的句柄表（`__waitgroup_new_raw`、`__waitgroup_add_raw`、`__waitgroup_done_raw`、`__waitgroup_wait_raw`、`__waitgroup_try_wait_raw`、`__waitgroup_destroy_raw`）。该句柄表在每次 `new()` 时分配全新的单调递增句柄，在 `Mutex` 保护下跟踪每个等待组的计数器，并在计数器已归零时对 `done()` 进行钳位处理而不是下溢。

### 单字段 `WaitGroup` 的方法分派 {#single-field-record-add-intercept-removed}

即使在单字段记录拆箱优化下，`WaitGroup.add(delta)` 仍通过 `WaitGroup` 自身的方法体和 `__waitgroup_add_raw` 分派，而 `Duration` 的 `Add.add` 则单独通过其标准库方法体和 `time_duration_add` 分派。

---

## `Send` 与 `Sync` {#send-and-sync}

从 `core.base.protocols` 导入并由 `core.sync` 重导出的标记协议。`core/sync/mod.vr` 在满足相应 `T: Send` / `T: Send + Sync` 约束的前提下，为原生基本类型、`Text`、`Heap<T>`、`Shared<T>`、`List<T>`、`Map<K, V>`、`Set<T>`、`Mutex<T>`、`Maybe<T>`、`Result<T, E>`、`AtomicInt` 和 `AtomicBool` 提供了实现。
异步消息传递通道位于 [`core.async.channel`](/zh/docs/stdlib/async#channels)（`Sender<T>` 与 `Receiver<T>`），而非 `core.sync`。

```verum
type Send is protocol {};      // 值可以跨线程转移
type Sync is protocol {};      // &T 可以跨线程共享
```

### 自动派生表 {#auto-derivation-table}

| 类型 | 满足 `Send` 的条件 | 满足 `Sync` 的条件 |
|---|---|---|
| 基本类型（`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`） | 始终满足 | 始终满足 |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send`（锁本身保证了互斥访问） |
| `Maybe<T>` / `Result<T, E>` | 所有成员均满足 `Send` | 所有成员均满足 `Send + Sync` |
| `AtomicInt` / `AtomicBool` | 始终满足 | 始终满足 |

### 显式排除 {#opting-out}

```verum
// 在泛型约束或条件协议实现中排除 Sync：
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## 预导入模块（Prelude） {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

可按需导入精选预导入模块、`core.sync` 伞形重导出项，或特定的仅限子模块的类型：

```verum
mount core.sync.prelude.*;                              // 精选核心同步类型与 Send/Sync 标记
mount core.sync.*;                                      // 伞形模块重导出项
mount core.sync.once.OnceLock;                          // 仅限子模块（未包含在 core.sync 伞形重导出中）
mount core.sync.atomic.{SpinLock, FutexLock};           // 仅限子模块的底层锁
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## 交叉引用 {#cross-references}

- **[base → Cell/RefCell](/zh/docs/stdlib/base)** —— 非线程安全的等价类型（无需加锁即可进行内部可变性修改）。
- **[async](/zh/docs/stdlib/async)** —— 为异步感知锁提供支持的执行器。
- **[intrinsics](/zh/docs/stdlib/intrinsics)** —— `atomic_load_*`、`atomic_store_*`、`atomic_cas_*`、`atomic_fetch_*`、`fence`、`futex_wait`、`futex_wake`、`spinlock_*`。
- **[runtime](/zh/docs/stdlib/runtime)** —— 全局运行时上下文引导（使用 `Once`）。
