---
title: "內部可變性"
description: "透過不可變參考進行修改 — Cell、RefCell、OnceCell、LazyCell、原子型別、Mutex、RwLock、OnceLock。"
locale: "zh-tw"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/zh-tw/docs/cookbook/interior-mutability"
---

# 內部可變性 {#interior-mutability}

有時你需要透過 `&T` 來進行修改 — 例如快取、延遲初始化、參考計數、記憶化（memoisation），以及偶爾出現的可變共享狀態。Verum 為每種情境都提供了對應的 cell 容器。

經驗法則是：**優先使用一般所有權；僅在無法使用時才採用 cell**。內部可變性是一種選擇性跳脫常規不可變規則的機制，而每一次跳脫都會增加認知與執行期成本。

## 決策矩陣 {#decision-matrix}

| Cell              | 是否支援同步（Sync）？ | 適用時機                                                     |
|-------------------|------------------------|--------------------------------------------------------------|
| `Cell<T>`         | 否                     | `T: Copy`、單執行緒，僅需交換值。                            |
| `RefCell<T>`      | 否                     | 單執行緒，需於執行期檢查借用。                               |
| `OnceCell<T>`     | 否                     | 單執行緒，**單次寫入**。                                     |
| `LazyCell<T>`     | 否                     | 單執行緒，於首次存取時初始化。                               |
| `AtomicU64` 等    | 是                     | 多執行緒、基本型別。                                         |
| `Mutex<T>`        | 是                     | 多執行緒，任意 `T: Send`；同一時間僅允許一個寫入者。         |
| `RwLock<T>`       | 是                     | 多執行緒，以讀取為主的場景。                                 |
| `OnceLock<T>`     | 是                     | 多執行緒，單次寫入。                                         |
| `AtomicArc<T>`    | 是                     | 多執行緒，以原子方式交換整個值。                             |

## `Cell<T>` — 複製交換 {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

請注意 `inc(&self)` — 它接收的是共享參考，而非 `&mut`。`Cell` 的 `set` / `get` 之所以能透過 `&self` 運作，正是因為這個 cell 本身即為規則的例外出口。

**`T` 必須實作 `Copy`** 才能呼叫 `.get()`。若為 `Clone` 型別，請改用 `.take()`（會將 cell 內的值替換為 `Default.default()`）並隨後復原。

```verum
let v: Text = cell.take();               // 移出值，原位置留下 ""
process(&v);
cell.set(v);                             // 復原
```

## `RefCell<T>` — 執行期借用檢查 {#refcell-runtime-borrow-check}

```verum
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
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` 具備冪等性 — 初始化函式最多只會執行一次，並將結果快取起來。

### `.set()` 與 `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — 若尚未初始化則設定其值；否則回傳 `Err(v)`。
- `.get_or_init(|| compute())` — 若有需要則初始化，並回傳 `&T`。
- `.get_or_try_init(|| compute_result())` — 同上，但回傳 `Result<T, E>`。

## `LazyCell<T>` — 延遲與快取 {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

與 `OnceCell.get_or_init` 類似，但初始化函式已直接內建於 cell 之中，非常適合用來處理可能永遠不會用到的高成本計算。

## 執行緒安全對應型別（`core.sync`） {#thread-safe-equivalents-core-sync}

```verum
// 單執行緒 Cell<u64>     →   多執行緒 AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// 單執行緒 RefCell<T>    →   多執行緒 Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// 單執行緒 OnceCell<T>   →   多執行緒 OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// 讀取為主的共享狀態     →   RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

這些 API 的形式是刻意設計成彼此對應的 — 程式碼只需替換型別（並視情況加上 await），即可從單執行緒遷移至多執行緒。

## 原子型別 {#atomics}

基本型別大小的原子操作透過 `core.sync.atomic` 中的 `AtomicT` 系列型別進行：

```verum
type AtomicInt32  is core.sync.atomic.AtomicI32;
type AtomicInt64  is core.sync.atomic.AtomicI64;
type AtomicU64    is core.sync.atomic.AtomicU64;
type AtomicBool   is core.sync.atomic.AtomicBool;
type AtomicUsize  is core.sync.atomic.AtomicUsize;
```

API 用法：

```verum
counter.fetch_add(1, MemoryOrdering.Relaxed);
counter.compare_exchange(old, new, MemoryOrdering.AcqRel, MemoryOrdering.Acquire);
flag.store(true, MemoryOrdering.Release);
let v = flag.load(MemoryOrdering.Acquire);
```

記憶體序（Memory ordering）— `Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst` — 遵循 C++ 記憶體模型。如果你不確定該選用哪一種記憶體序，請使用 `SeqCst`；這是最保守且安全的選擇。

## `Mutex<T>` — 單一寫入者、多消費者 {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // 守衛釋放，鎖隨之解除
```

在 Verum 中，**互斥鎖預設為非同步（async）** — 嘗試取得受爭用的鎖會暫停當前任務，而非阻塞 OS 執行緒。僅在非 async 程式碼中才應考慮使用 `.lock_blocking()`（且使用前務必三思）。

### 中毒（Poisoning） {#poisoning}

若某個任務在持有 `Mutex` 期間發生 panic，該互斥鎖就會進入**中毒（poisoned）**狀態。後續的 `lock()` 呼叫將回傳 `Err(PoisonError)`，其中仍帶有可存取（但狀態可能已損毀）的內部值，由你決定是否要從中復原。

## `RwLock<T>` — 多讀取者、單一寫入者 {#rwlock-many-readers-one-writer}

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

具體值是在提供上下文的位置傳入，而非在 `using` 子句中 — 例如 `provide Settings = Shared.new(RwLock.new(...));`。`using` 子句僅指名所需的上下文（可選擇使用 `as` 取別名），並不會綁定其型別。

`read()` 會回傳唯讀守衛，可同時存在多個；`write()` 則回傳獨佔守衛。預設的排程策略會防止寫入者飢餓（writer starvation）。

## 交換整體值 — 讀取密集狀態 {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` 並不存在"}
`core/sync/atomic.vr` 提供 `AtomicBool`、`AtomicInt`、`AtomicU8` … `AtomicU64` 與 `AtomicPtr<T>` — 也就是純量 cell 與原始指標。目前並不存在可原子交換的共享指標，因此對整體值而言沒有無等待（wait-free）的讀取路徑。
:::

程式庫提供給你的是 `RwLock<Shared<T>>`：讀取者彼此共享，寫入者則替換控制代碼（handle），而只要仍有任何讀取者持有舊的 `Shared<_>`，舊值就會保持存活。

```verum
let config = RwLock.new(Shared.new(Config.default()));

// 讀取者 — 共享且低開銷，但非無等待（wait-free）：
{
    let snapshot = config.read().clone();     // 複製控制代碼，而非複製 Config
    process(&snapshot);
}

// 寫入者 — 極少發生，替換整個控制代碼：
let fresh = Config.new();          // 本頁上方所宣告的建構函式
*config.write() = Shared.new(fresh);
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
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // 在 I/O 期間持續持有 MUTEX
guard.insert(key, resp);
```

這會使所有其他呼叫者在 HTTP 請求完成前全面停滯。請重構程式碼，將計算與 I/O 移至鎖外執行：

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### 用於非 `Copy` 且非 `Clone` 型別的 Cell {#cell-for-non-copy-non-clone-types}

當 `Large: !Copy` 時，使用 `Cell<Large>` 會迫使你採用 `.take() + restore` 的寫法 — 相當繁瑣。這類數值型別建議優先使用 `RefCell`。

### `OnceLock` 初始化函式發生 panic {#oncelock-initialiser-panicking}

如果傳給 `OnceLock.get_or_init` 的初始化函式發生 panic，該 cell 會**維持未初始化狀態** — 下一次呼叫將重新嘗試初始化。如果你希望表達「永久失敗」的語意，請改用 `OnceLock.get_or_try_init(|| ...)` 並明確處理 `Err`。

## 延伸閱讀 {#see-also}

- **[`stdlib/base`](/zh-tw/docs/stdlib/base)** — `Cell`、`RefCell`、`OnceCell`、`LazyCell`。
- **[`stdlib/sync`](/zh-tw/docs/stdlib/sync)** — 執行緒安全原語。
- **[共享狀態](/zh-tw/docs/cookbook/shared-state)** — 多任務共享策略。
- **[共享所有權](/zh-tw/docs/cookbook/shared-ownership)** — `Shared`、`Rc`、`Weak`。
- **[language/memory-model](/zh-tw/docs/language/memory-model)** — 內部可變性所跳脫的所有權基礎模型。
