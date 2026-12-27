---
title: 内部可变性
description: 通过不可变引用修改数据 — Cell、RefCell、OnceCell、LazyCell、原子类型、Mutex、RwLock 与 OnceLock。
locale: "zh"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/zh/docs/cookbook/interior-mutability"
---

# 内部可变性 {#interior-mutability}

有时你需要通过 `&T` 修改数据——例如缓存、惰性初始化、引用计数、记忆化（memoisation）以及偶尔出现的可变共享状态。Verum 为每种场景都提供了相应的 cell 类型。

经验法则是：**优先使用普通所有权；仅在无法做到时才使用 cell**。内部可变性是一种显式选择退出常规不可变规则的机制，每一次选择退出都会增加心智负担和运行期开销。

## 快速开始 {#quick-start}

结合用于无锁计数器的 `AtomicInt`、用于受保护更新的 `Mutex<T>` 以及用于单次写入配置的 `OnceLock<T>`，通过 `&self` 修改共享状态：

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};
mount core.sync.mutex.{Mutex};
mount core.sync.once.{OnceLock};

type MetricsState is {
    requests: AtomicInt,
    active: Mutex<Int>,
    env: OnceLock<Text>,
};

implement MetricsState {
    fn new() -> MetricsState {
        MetricsState {
            requests: AtomicInt.new(0),
            active: Mutex.new(0),
            env: OnceLock.new(),
        }
    }

    fn record_hit(&self) {
        self.requests.fetch_add(1, MemoryOrdering.SeqCst);
        let mut guard = self.active.lock().unwrap();
        *guard += 1;
    }
}

fn main() {
    let state = MetricsState.new();
    assert(state.env.set("production").is_ok());
    assert(state.env.set("staging").is_err());

    state.record_hit();
    state.record_hit();
    assert_eq(state.requests.load(MemoryOrdering.SeqCst), 2);
    assert_eq(*state.active.lock().unwrap(), 2);
    assert_eq(*state.env.get().unwrap(), "production");
    print(f"interior ok: env={*state.env.get().unwrap()}, reqs={state.requests.load(MemoryOrdering.SeqCst)}");
}
```

## 决策矩阵 {#decision-matrix}

| Cell | 线程安全（Sync）？ | 适用场景 |
|---|---|---|
| `Cell<T>` | 否 | `T: Clone`，单线程，值替换。 |
| `RefCell<T>` | 否 | 单线程，运行期检查借用。 |
| `OnceCell<T>` | 否 | 单线程，**单次写入**。 |
| `LazyCell<T>` | 否 | 单线程，首次访问时初始化。 |
| `AtomicInt`、`AtomicU64`、… | 是 | 多线程，基本类型标量或原始指针。 |
| `Mutex<T>` | 是 | 多线程，任意 `T: Send`；同一时刻仅一个持有者。 |
| `RwLock<T>` | 是 | 多线程，读多写少。 |
| `OnceLock<T>` | 是 | 多线程，单次写入。 |

## `Cell<T>` — 值替换 {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

注意 `inc(&self)`——接收的是共享引用，而非 `&mut`。`Cell` 的 `get`、`set`、`replace`、`update` 与 `swap` 均可直接通过 `&self` 工作，因为 cell 本身就是选择退出不可变性的封装。

**对 `Cell<T>` 操作而言，`T` 必须实现 `Clone`**（`.get()` 会返回一个克隆值）。如果你想移出一个 `Default` 值并在不克隆的情况下对其进行修改，可使用 `.take()`（用 `T.default()` 替换 cell 中的值），之后再用 `.set()` 写回：

```verum
let mut v: Text = cell.take();            // 移出值，留下 ""
process(&mut v);
cell.set(v);                              // 恢复写回
```

## `RefCell<T>` — 运行期借用检查 {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // 发生并发借用时 panic
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` 在运行期强制执行**单个 `borrow_mut` 或多个 `borrow`** 规则。违反该规则会触发 panic。请将借用作用域保持得尽可能小；必要时显式丢弃：

```verum
let mut r = cell.borrow_mut();
// ... 更新 r ...
drop(r);
// ... 此后下一次借用即为合法 ...
```

不会触发 panic 的替代方案：

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — 单次初始化 {#oncecell-initialise-once}

```verum
mount core.base.cell.OnceCell;
mount core.base.env;

type LogSettings is {
    level: OnceCell<LogLevel>,
};

implement LogSettings {
    public fn new() -> LogSettings {
        LogSettings { level: OnceCell.new() }
    }

    public fn level(&self) -> LogLevel {
        self.level.get_or_init(|| {
            env.var_opt(&"LOG_LEVEL")
                .and_then(|s| LogLevel.parse(&s).ok())
                .unwrap_or(LogLevel.Info)
        })
    }
}
```

`.get_or_init(|| ...)` 是幂等的——初始化闭包至多执行一次，结果会被缓存，并且该方法按值返回 `T`（要求 `T: Clone`）。对于线程安全的全局量或可失败的初始化，请使用 `OnceLock<T>`（`core.sync.once`）。

### `OnceCell` 操作 {#oncecell-operations}

- `.set(v)` —— 若尚未初始化则设置其值；成功返回 `Result.Ok(())`，若已设置则返回 `Result.Err(v)`。
- `.get()` —— 返回 `Maybe<T>`（已初始化时克隆其值；要求 `T: Clone`）。
- `.get_or_init(|| compute())` —— 若为空则执行初始化并按值返回 `T`（`T: Clone`）。
- `.take()` —— 提取 `Maybe<T>` 并将 cell 重置为空（`T: Clone`）。

`OnceCell` 不提供 `get_or_try_init`。当初始化可能失败且你需要 `Result<&T, E>` 时，请使用 `core.sync.once.OnceLock.get_or_try_init`。

## `LazyCell<T>` — 惰性求值 + 缓存 {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // 按值克隆（要求 Data: Clone）：
    public fn get(&self) -> Data { self.data.force() }

    // 通过 Deref 按引用借用（不要求 Clone）：
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

与 `OnceCell.get_or_init` 类似，但初始化器已直接内置于 cell 中。`force()` 按值返回 `T`（`T: Clone`）；解引用（`*cell` / `&*cell`）会在首次访问时触发求值，并原地借用 `&T` 而无需 `Clone`。

## 线程安全等价类型（`core.sync`） {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// 单线程 Cell<UInt64>  →  多线程 AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// 单线程 RefCell<T>    →  多线程 Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// 单线程 OnceCell<T>   →  多线程 OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// 读多写少的共享状态   →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

这些 API 形态是刻意对称设计的——只需将 `core.base.cell` 中的类型替换为 `core.sync` 中的对应类型，代码即可从单线程迁移到多线程。

## 原子类型 {#atomics}

基本类型大小的原子操作通过 `core.sync.atomic` 中的类型进行：

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64 位有符号 Int
    AtomicU8,      // 8 位无符号 Byte
    AtomicU16,     // 16 位无符号 UInt16
    AtomicU32,     // 32 位无符号 UInt32
    AtomicU64,     // 64 位无符号 UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // 原始指针 (&unsafe T)
    MemoryOrdering,
};
```

API：

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
let _ = counter.compare_exchange(
    old,
    new,
    MemoryOrdering.AcqRel,
    MemoryOrdering.Acquire,
);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

内存序——`Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst`——遵循 C++ 内存模型。如果你不确定需要哪种内存序，请使用 `SeqCst`；它是最保守安全的选择。

## `Mutex<T>` — 单持有者、多消费者 {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // guard 离开作用域并释放锁
```

`core.sync.Mutex` 是**由操作系统 futex 支撑的同步锁**。`lock()` 会阻塞调用线程直至锁可用，并返回 `LockResult<MutexGuard<T>>`（即 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`）。若需非阻塞尝试，请使用 `try_lock()`。请保持临界区简短，切勿跨越 `.await` 挂起点持有 `MutexGuard`；对于必须在异步工作期间保持加锁的状态，请使用基于通道的 Actor（参见[在任务间共享状态](/zh/docs/cookbook/shared-state)）。

### 锁中毒（Poisoning） {#poisoning}

`Mutex` 携带一个建议性的中毒标志。调用 `mutex.poison()` 会将锁标记为已中毒，使后续的 `lock()` 和 `try_lock()` 调用返回 `Result.Err(PoisonError)`（可通过 `.into_inner()`、`.get_ref()` 或 `.get_mut()` 获取守卫），直到调用 `mutex.clear_poison()` 为止。`MutexGuard.drop` 在 panic 展开期间不会自动使锁中毒；在触发 panic 或中止操作前检测到状态不一致的调用方，应当显式调用 `mutex.poison()`。

## `RwLock<T>` — 多读者、单写者 {#rwlock-many-readers-one-writer}

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

type SettingsStore is {
    entries: Shared<RwLock<Map<Text, Text>>>,
};

implement SettingsStore {
    public fn new() -> SettingsStore {
        SettingsStore { entries: Shared.new(RwLock.new(Map.new())) }
    }

    public fn get(&self, key: &Text) -> Maybe<Text> {
        let guard = self.entries.get().read().unwrap();
        guard.get(key.clone())
    }

    public fn set(&self, key: Text, value: Text) {
        let mut guard = self.entries.get().write().unwrap();
        guard.insert(key, value);
    }
}
```

与 `Mutex.lock()` 一样，`RwLock.read()` 和 `RwLock.write()` 是同步调用，分别返回 `LockResult<RwLockReadGuard<T>>` 与 `LockResult<RwLockWriteGuard<T>>`。多个读守卫可以共存，而写守卫是独占的。`core.sync.RwLock` 采用写者优先公平策略（writer-preference fairness），因此在有写者排队时新来的读者会让出执行权。

## 交换整个值 — 读多写少状态 {#swapping-whole-values-read-heavy-state}

:::caution{title="不存在 AtomicArc<T>"}
`core.sync.atomic` 提供了 `AtomicBool`、`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64` 与 `AtomicPtr<T>`——即标量 cell 和原始指针。不存在可原子交换的共享指针，因此对于完整值而言没有无等待（wait-free）的读取路径。
:::

标准库为你提供的是 `RwLock<Shared<T>>`：读者共享访问，写者替换句柄，而只要仍有任何读者持有其 `Shared<T>`，旧值就会继续存活。

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// 读者 — 共享且低开销，但并非无等待：
{
    let snapshot = config.read().unwrap().clone(); // 克隆的是 Shared 句柄，而非 Config
    process(&snapshot);
}

// 写者 — 极少发生，替换整个句柄：
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

在读守卫内部克隆 `Shared` 并立即释放守卫正是关键所在：随后 `process` 中的工作会在锁外执行，因此慢速读者不会阻塞写者。

## 常见陷阱 {#pitfalls}

### 对 `RefCell` 两次调用 `borrow_mut` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC — 第二次可变借用
```

请将借用作用域保持得尽可能小；在下一次 `borrow_mut` 之前结束它们（`drop(r);`）。或者重构代码以彻底避免嵌套可变借用。

### 跨越 `.await` 持有 `Mutex` 守卫 {#holding-a-mutex-guard-across-await}

```verum
// 切勿这样写 — 跨越异步挂起点持有同步操作系统锁
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

这会阻塞所有其他调用方直到 I/O 完成，并可能导致工作线程死锁。请重构代码，将计算移至锁外执行：

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### 将 `Cell` 用于大型或未实现 `Clone` 的类型 {#cell-for-large-or-non-clone-types}

`Cell<T>` 要求 `T: Clone`，且 `.get()` 会在每次读取时克隆所存储的值。对于大型结构体或未实现 `Clone` 的类型，请优先使用 `RefCell<T>`，以便读者能够原地借用 `&T` 而无需克隆。

### `OnceLock` 初始化器发生 panic 与返回 `Err` 的区别 {#oncelock-initialiser-panicking-vs-returning-err}

如果传给 `OnceLock.get_or_init` 的闭包发生 panic，底层的 `Once` 会转换到 `OnceState.Poisoned` 状态，且后续对 `get_or_init` 的调用都会以 `"Once initializer panicked"` 触发 panic。只有通过 `OnceLock.take(&mut self)` 获取独占访问权，才能将 cell 重置为未初始化状态。

如果初始化可能出现可恢复的失败，且你希望后续调用方能够重试，请使用 `OnceLock.get_or_try_init(|| ...)` 并返回 `Result.Err`：返回错误会将 cell 重置为未初始化状态，从而允许下一个调用方再次尝试。

## 另请参阅 {#see-also}

- **[`stdlib/base`](/zh/docs/stdlib/base)** —— `Cell`、`RefCell`、`OnceCell`、`LazyCell`。
- **[`stdlib/sync`](/zh/docs/stdlib/sync)** —— 线程安全原语。
- **[共享状态](/zh/docs/cookbook/shared-state)** —— 多任务共享策略。
- **[共享所有权](/zh/docs/cookbook/shared-ownership)** —— `Shared`、`Weak`、`Heap`。
- **[language/memory-model](/zh/docs/language/memory-model)** —— 内部可变性所选择退出的所有权基础模型。
