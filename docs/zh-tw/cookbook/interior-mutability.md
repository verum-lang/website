---
title: "內部可變性"
description: "透過不可變參考進行修改 — Cell、RefCell、OnceCell、LazyCell、原子型別、Mutex、RwLock、OnceLock。"
locale: "zh-tw"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/zh-tw/docs/cookbook/interior-mutability"
---

# 內部可變性 {#interior-mutability}

有時你需要透過 `&T` 來進行修改 — 例如快取、延遲初始化、參考計數、記憶化（memoisation），以及偶爾出現的可變共享狀態。Verum 為每種情境都提供了對應的 cell 容器。

經驗法則是：**優先使用一般所有權；僅在無法使用時才採用 cell**。內部可變性是一種選擇性跳脫常規不可變規則的機制，而每一次跳脫都會增加認知與執行期成本。

## 快速入門 {#quick-start}

結合用於無鎖計數器的 `AtomicInt`、用於受保護更新的 `Mutex<T>`，以及用於單次寫入組態的 `OnceLock<T>`，透過 `&self` 修改共享狀態：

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

## 決策矩陣 {#decision-matrix}

| Cell              | 是否支援同步（Sync）？ | 適用時機                                                     |
|-------------------|------------------------|--------------------------------------------------------------|
| `Cell<T>`         | 否                     | `T: Clone`、單執行緒，僅需替換值。                           |
| `RefCell<T>`      | 否                     | 單執行緒，需於執行期檢查借用。                               |
| `OnceCell<T>`     | 否                     | 單執行緒，**單次寫入**。                                     |
| `LazyCell<T>`     | 否                     | 單執行緒，於首次存取時初始化。                               |
| `AtomicInt`、`AtomicU64` … | 是            | 多執行緒、基本型別純量或原始指標。                           |
| `Mutex<T>`        | 是                     | 多執行緒，任意 `T: Send`；同一時間僅允許一個持有者。         |
| `RwLock<T>`       | 是                     | 多執行緒，以讀取為主的場景。                                 |
| `OnceLock<T>`     | 是                     | 多執行緒，單次寫入。                                         |

## `Cell<T>` — 值替換 {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

請注意 `inc(&self)` — 它接收的是共享參考，而非 `&mut`。`Cell` 的 `get`、`set`、`replace`、`update` 與 `swap` 之所以能透過 `&self` 運作，正是因為這個 cell 本身即為規則的例外出口。

**`T` 必須實作 `Clone`** 才能進行 `Cell<T>` 操作（`.get()` 會回傳複製後的值）。當你想在不複製的情況下將 `Default` 值移出並進行修改時，請使用 `.take()`（會將 cell 內的值替換為 `T.default()`），並在之後使用 `.set()` 復原：

```verum
let mut v: Text = cell.take();            // 移出值，原位置留下 ""
process(&mut v);
cell.set(v);                              // 復原
```

## `RefCell<T>` — 執行期借用檢查 {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // 同時存在衝突借用時會觸發 panic
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` 在執行期強制執行**單一 `borrow_mut` 或多個 `borrow`** 的規則，違規時會觸發 panic。請將借用作用域保持精簡；必要時明確釋放（drop）：

```verum
let mut r = cell.borrow_mut();
// ... 更新 r ...
drop(r);
// ... 此時下一次借用即為合法 ...
```

不會觸發 panic 的替代方案：

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — 單次初始化 {#oncecell-initialise-once}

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

`.get_or_init(|| ...)` 具備冪等性 — 初始化函式最多只會執行一次，結果會被快取，且該方法會以傳值方式回傳 `T`（要求 `T: Clone`）。若需執行緒安全的全域變數或可能失敗的初始化，請使用 `OnceLock<T>`（`core.sync.once`）。

### `OnceCell` 操作 {#oncecell-operations}

- `.set(v)` — 若尚未初始化則設定其值；回傳 `Result.Ok(())`，若已設定則回傳 `Result.Err(v)`。
- `.get()` — 回傳 `Maybe<T>`（當已初始化時進行複製；需 `T: Clone`）。
- `.get_or_init(|| compute())` — 若為空則初始化，並以傳值方式回傳 `T`（`T: Clone`）。
- `.take()` — 擷取 `Maybe<T>` 並將 cell 重設為空（`T: Clone`）。

`OnceCell` 未提供 `get_or_try_init`。當初始化可能失敗且你需要 `Result<&T, E>` 時，請使用 `core.sync.once.OnceLock.get_or_try_init`。

## `LazyCell<T>` — 延遲與快取 {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // 傳值複製（要求 Data: Clone）：
    public fn get(&self) -> Data { self.data.force() }

    // 透過 Deref 就地借用參考（不要求 Clone）：
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

與 `OnceCell.get_or_init` 類似，但初始化函式已直接內建於 cell 之中。`force()` 以傳值方式回傳 `T`（`T: Clone`）；解除參考（`*cell` / `&*cell`）則會在首次存取時強制求值，並在不要求 `Clone` 的情況下就地借用 `&T`。

## 執行緒安全對應型別（`core.sync`） {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// 單執行緒 Cell<UInt64>  →  多執行緒 AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// 單執行緒 RefCell<T>    →  多執行緒 Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// 單執行緒 OnceCell<T>   →  多執行緒 OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// 讀取為主的共享狀態      →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

這些 API 的形式是刻意設計成彼此對應的 — 程式碼只需將 `core.base.cell` 中的型別替換為 `core.sync` 中的對應型別，即可從單執行緒遷移至多執行緒。

## 原子型別 {#atomics}

基本型別大小的原子操作透過 `core.sync.atomic` 中的型別進行：

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64 位元有號 Int
    AtomicU8,      // 8 位元無號 Byte
    AtomicU16,     // 16 位元無號 UInt16
    AtomicU32,     // 32 位元無號 UInt32
    AtomicU64,     // 64 位元無號 UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // 原始指標（&unsafe T）
    MemoryOrdering,
};
```

API 用法：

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

記憶體序（Memory ordering）— `Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst` — 遵循 C++ 記憶體模型。如果你不確定該選用哪一種記憶體序，請使用 `SeqCst`；這是最保守且安全的選擇。

## `Mutex<T>` — 單一持有者、多消費者 {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // 守衛釋放，鎖隨之解除
```

`core.sync.Mutex` 是一種**同步、由作業系統 futex 支援的鎖**。`lock()` 會阻塞呼叫執行緒直到鎖可用為止，並回傳 `LockResult<MutexGuard<T>>`（`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`）。若需非阻塞嘗試，請使用 `try_lock()`。請將臨界區保持精簡，絕不可橫跨 `.await` 點持有 `MutexGuard`；對於必須在非同步作業期間維持鎖定的狀態，請改用透過通道（channel）運作的 Actor（參閱[跨任務共享狀態](/zh-tw/docs/cookbook/shared-state)）。

### 中毒（Poisoning） {#poisoning}

`Mutex` 帶有一個建議性的中毒旗標。呼叫 `mutex.poison()` 會將鎖標記為已中毒，使後續的 `lock()` 與 `try_lock()` 呼叫回傳 `Result.Err(PoisonError)`（可透過 `.into_inner()`、`.get_ref()` 或 `.get_mut()` 取得守衛），直到呼叫 `mutex.clear_poison()` 為止。`MutexGuard.drop` 在 panic 展開（unwind）時不會自動標記中毒；若呼叫端在觸發 panic 或中止操作前偵測到不一致的狀態，應明確呼叫 `mutex.poison()`。

## `RwLock<T>` — 多讀取者、單一寫入者 {#rwlock-many-readers-one-writer}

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

與 `Mutex.lock()` 相同，`RwLock.read()` 與 `RwLock.write()` 皆為同步操作，分別回傳 `LockResult<RwLockReadGuard<T>>` 與 `LockResult<RwLockWriteGuard<T>>`。多個讀取守衛可以共存，而寫入守衛則是獨佔的。`core.sync.RwLock` 採用寫入者優先的公平性策略，因此當有寫入者排隊等候時，新進入的讀取者會禮讓。

## 交換整體值 — 讀取密集狀態 {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> 並不存在"}
`core.sync.atomic` 提供 `AtomicBool`、`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64` 與 `AtomicPtr<T>` — 也就是純量 cell 與原始指標。目前並不存在可原子交換的共享指標，因此對整體值而言沒有無等待（wait-free）的讀取路徑。
:::

程式庫提供給你的是 `RwLock<Shared<T>>`：讀取者彼此共享，寫入者則替換控制代碼（handle），而只要仍有任何讀取者持有舊的 `Shared<T>`，舊值就會保持存活。

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// 讀取者 — 共享且低開銷，但非無等待（wait-free）：
{
    let snapshot = config.read().unwrap().clone(); // 複製 Shared 控制代碼，而非 Config
    process(&snapshot);
}

// 寫入者 — 極少發生，替換整個控制代碼：
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

在讀取守衛內複製 `Shared` 後立即釋放守衛正是關鍵所在：`process` 的工作會於鎖外執行，因此緩慢的讀取者不會阻塞寫入者。

## 常見陷阱 {#pitfalls}

### 對 `RefCell` 進行兩次 `borrow_mut` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // PANIC — 第二次可變借用
```

請將借用作用域保持精簡；在下一次 `borrow_mut` 之前先結束前一個借用（`drop(r);`），或者重構程式碼以徹底避免巢狀修改。

### 在 `.await` 期間持有 `Mutex` 守衛 {#holding-a-mutex-guard-across-await}

```verum
// 切勿這樣寫 — 橫跨非同步暫停點持有同步作業系統鎖
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

這會使所有其他呼叫者在 I/O 完成前全面停滯，並可能導致工作執行緒發生死結。請重構程式碼，在鎖外進行計算：

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### 用於大型或非 `Clone` 型別的 `Cell` {#cell-for-large-or-non-clone-types}

`Cell<T>` 要求 `T: Clone`，且 `.get()` 會在每次讀取時複製儲存的值。對於大型結構或非 `Clone` 型別，建議優先使用 `RefCell<T>`，讓讀取者能就地借用 `&T` 而無需複製。

### `OnceLock` 初始化函式發生 panic 與回傳 `Err` 的差異 {#oncelock-initialiser-panicking-vs-returning-err}

如果傳給 `OnceLock.get_or_init` 的閉包發生 panic，底層的 `Once` 會轉換為 `OnceState.Poisoned`，而後續的 `get_or_init` 呼叫皆會以 `"Once initializer panicked"` 觸發 panic。唯有透過 `OnceLock.take(&mut self)` 取得獨佔存取權，才能將 cell 重設為未初始化狀態。

如果初始化可能發生可復原的失敗且你希望後續呼叫者能重試，請改用 `OnceLock.get_or_try_init(|| ...)` 並回傳 `Result.Err`：回傳錯誤會將 cell 重設為未初始化狀態，使後續呼叫者得以再次嘗試。

## 延伸閱讀 {#see-also}

- **[`stdlib/base`](/zh-tw/docs/stdlib/base)** — `Cell`、`RefCell`、`OnceCell`、`LazyCell`。
- **[`stdlib/sync`](/zh-tw/docs/stdlib/sync)** — 執行緒安全原語。
- **[共享狀態](/zh-tw/docs/cookbook/shared-state)** — 多任務共享策略。
- **[共享所有權](/zh-tw/docs/cookbook/shared-ownership)** — `Shared`、`Weak`、`Heap`。
- **[language/memory-model](/zh-tw/docs/language/memory-model)** — 內部可變性所跳脫的所有權基礎模型。
