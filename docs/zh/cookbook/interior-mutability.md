---
title: 内部可变性
description: 通过不可变引用修改数据 — Cell、RefCell、OnceCell、LazyCell、原子类型、Mutex、RwLock 与 OnceLock。
locale: "zh"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/zh/docs/cookbook/interior-mutability"
---

# 内部可变性 {#interior-mutability}

有时你需要通过 `&T` 修改数据——例如缓存、惰性初始化、引用计数、记忆化（memoisation）以及偶尔出现的可变共享状态。Verum 为每种场景都提供了相应的 cell 类型。

经验法则是：**优先使用普通所有权；仅在无法做到时才使用 cell**。内部可变性是一种显式选择退出常规不可变规则的机制，每一次选择退出都会增加心智负担和运行期开销。

## 决策矩阵 {#decision-matrix}

| Cell | 线程安全（Sync）？ | 适用场景 |
|---|---|---|
| `Cell<T>` | 否 | `T: Copy`，单线程，仅做值交换。 |
| `RefCell<T>` | 否 | 单线程，运行期检查借用。 |
| `OnceCell<T>` | 否 | 单线程，**单次写入**。 |
| `LazyCell<T>` | 否 | 单线程，首次访问时初始化。 |
| `AtomicU64`, … | 是 | 多线程，基本类型。 |
| `Mutex<T>` | 是 | 多线程，任意 `T: Send`；同一时刻仅一个写入者。 |
| `RwLock<T>` | 是 | 多线程，读多写少。 |
| `OnceLock<T>` | 是 | 多线程，单次写入。 |
| `AtomicArc<T>` | 是 | 多线程，原子地交换整个值。 |

## `Cell<T>` — 复制交换 {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

注意 `inc(&self)`——它接收的是共享引用，而非 `&mut`。`Cell` 的 `set` / `get` 通过 `&self` 工作，因为 cell 本身就是那个显式的豁免点。

调用 `.get()` 时，**`T` 必须实现 `Copy`**。对于 `Clone` 类型，请使用 `.take()`（用 `Default.default()` 替换 cell 中的值）+ 恢复值。

```verum
let v: Text = cell.take();               // 移出值，原处留下 ""
process(&v);
cell.set(v);                              // 恢复
```

## `RefCell<T>` — 运行期借用检查 {#refcell-runtime-borrow-check}

```verum
type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // 并发借用时会 panic
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` 在运行期强制执行**一个 `borrow_mut` 或多个 `borrow`**。违反规则会触发 panic。请保持借用作用域尽量小；如有需要可显式 drop：

```verum
let r = cell.borrow_mut();
// ... 更新 r ...
drop(r);
// ... 此后下一次借用即为合法 ...
```

不会触发 panic 的替代写法：

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — 单次初始化 {#oncecell-initialise-once}

```verum
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` 是幂等的——初始化器最多运行一次，结果会被缓存。

### `.set()` 与 `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — 若未初始化则设置值；否则返回 `Err(v)`。
- `.get_or_init(|| compute())` — 若需要则初始化，返回 `&T`。
- `.get_or_try_init(|| compute_result())` — 同上，但处理返回 `Result<T, E>` 的情况。

## `LazyCell<T>` — 惰性求值与缓存 {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

与 `OnceCell.get_or_init` 类似，但初始化器已预先封装在 cell 内部。适合可能永远不会被用到、但计算代价高昂的数据。

## 线程安全的等价类型（`core.sync`） {#thread-safe-equivalents-core-sync}

```verum
// 单线程 Cell<u64>   →   多线程 AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// 单线程 RefCell<T>  →   多线程 Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// 单线程 OnceCell<T> →   多线程 OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// 读多写少的共享状态  →   RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

这些 API 形态是刻意设计成彼此镜像的——代码只需替换类型以及（偶尔）加上 `.await`，就能从单线程迁移到多线程。

## 原子类型 {#atomics}

基本类型大小的原子操作通过 `core.sync.atomic` 中的 `AtomicT` 系列类型完成：

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API：

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

内存序——`Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst`——遵循 C++ 内存模型。如果你不确定需要哪种内存序，请使用 `SeqCst`；它是最保守稳妥的选择。

## `Mutex<T>` — 单写入者、多消费者 {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // 守卫析构，释放锁
```

在 Verum 中，**互斥锁默认是异步的**——获取发生竞争的锁会挂起当前任务，而不是阻塞操作系统线程。仅在非异步代码中才使用 `.lock_blocking()`（且务必三思）。

### 中毒（Poisoning） {#poisoning}

如果某个任务在持有 `Mutex` 期间发生 panic，该互斥锁就会处于**中毒（poisoned）**状态。后续调用 `lock()` 将返回包含仍可访问（但可能已损坏）内部值的 `Err(PoisonError)`，由你决定是否恢复。

## `RwLock<T>` — 多读者、单写入者 {#rwlock-many-readers-one-writer}

```verum
context Settings {
    fn read() -> Shared<RwLock<SettingsData>>;
    fn write() -> Shared<RwLock<SettingsData>>;
}

async fn read_setting(key: &Text) -> Maybe<Value>
    using [Settings]
{
    Settings.read().await.get(key).cloned()
}

async fn write_setting(key: Text, value: Value)
    using [Settings]
{
    Settings.write().await.set(key, value);
}
```

具体的值是在提供上下文的位置传入的，而不是写在 `using` 子句中——即 `provide Settings = Shared.new(RwLock.new(...));`。`using` 子句只列出上下文名称（可选地通过 `as` 起别名），并不绑定它们的类型。

`read()` 返回只读守卫，多个读者可以共存。`write()` 返回独占守卫。默认调度策略会防止写入者饥饿。

## 整体替换值 — 读多写少的状态 {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` 并不存在"}
`core/sync/atomic.vr` 提供了 `AtomicBool`、`AtomicInt`、`AtomicU8` … `AtomicU64` 以及 `AtomicPtr<T>` —— 即标量单元和裸指针。目前没有可原子交换的共享指针，因此不存在针对整个值的无等待（wait-free）读取路径。
:::

标准库为你提供的是 `RwLock<Shared<T>>`：读者共享访问，写入者替换句柄，而只要仍有任何读者持有对应的 `Shared<_>`，旧值就会继续存活。

```verum
let config = RwLock.new(Shared.new(Config.default()));

// 读者 —— 共享且廉价，但不是无等待的：
{
    let snapshot = config.read().clone();     // 克隆句柄，而不是克隆 Config
    process(&snapshot);
}

// 写入者 —— 很少发生，替换整个句柄：
let fresh = Config.new();          // 本页上方声明的构造器
*config.write() = Shared.new(fresh);
```

关键在于在读守卫内部克隆 `Shared` 并立即释放守卫：这样 `process` 中的工作就可以在锁外运行，慢速读者就不会阻塞写入者。

## 常见陷阱 {#pitfalls}

### 对 `RefCell` 进行两次 `borrow_mut` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC —— 第二次可变借用
```

保持借用作用域简短；在下一次 `borrow_mut` 之前先结束上一次借用（`drop(r);`），或者重构代码以彻底避免嵌套修改。

### 跨 `.await` 持有 `Mutex` 守卫 {#holding-a-mutex-guard-across-await}

```verum
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // 跨越 IO 持有互斥锁
guard.insert(key, resp);
```

这会阻塞所有其他调用者，直到 HTTP 请求完成。请重构为在锁外进行计算：

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### 为非 `Copy` 非 `Clone` 类型使用 Cell {#cell-for-non-copy-non-clone-types}

在 `Large: !Copy` 时使用 `Cell<Large>` 会迫使你采用 `.take() + restore` 模式——相当别扭。此类类型应优先使用 `RefCell`。

### `OnceLock` 初始化器发生 panic {#oncelock-initialiser-panicking}

如果传给 `OnceLock.get_or_init` 的初始化器发生 panic，该 cell 将**保持未初始化状态**——下一次调用会重试。如果你需要“永久失败”语义，请使用 `OnceLock.get_or_try_init(|| ...)` 并自行处理 `Err`。

## 延伸阅读 {#see-also}

- **[`stdlib/base`](/zh/docs/stdlib/base)** — `Cell`、`RefCell`、`OnceCell`、`LazyCell`。
- **[`stdlib/sync`](/zh/docs/stdlib/sync)** — 线程安全原语。
- **[共享状态](/zh/docs/cookbook/shared-state)** — 多任务状态共享策略。
- **[共享所有权](/zh/docs/cookbook/shared-ownership)** — `Shared`、`Rc`、`Weak`。
- **[language/memory-model](/zh/docs/language/memory-model)** — 内部可变性所选择退出的所有权基础。
