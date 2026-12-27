---
sidebar_position: 2
title: "sync — 執行緒同步原語"
description: "原子操作、Mutex、RwLock、Once、Semaphore、Condvar、Barrier、WaitGroup — 執行緒同步原語。"
status: partial
status_detail: "同步 API 的後端覆蓋率目前為部分支援。兩個執行後端中的 Mutex 守衛生命週期仍未完整。在 macOS 上，原生 OnceLock 支援從競爭執行緒發布並讀取整數。透過泛型初始化函式的呼叫，以及轉送借用記錄的部分包裝器，在原生編譯下仍有限制。"
status_defects:
  - area: "MutexGuard"
    summary: "直譯器可能會在守衛仍在作用域內時回報鎖已釋放。原生的作用域離開清理機制亦尚未完整。"
  - area: "Condvar"
    summary: "呼叫 lock 或 notify_one 的 ThreadBuilder 工作執行緒可能會在型別檢查階段遭到拒絕。原生守衛清理與特定目標的 futex 支援限制了阻塞等待。"
  - area: "OnceLock"
    summary: "原生編譯可能會拒絕透過泛型初始化函式的呼叫。轉送已儲存記錄參考的包裝器，在呼叫端讀取欄位時可能會失敗。"
locale: "zh-tw"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/zh-tw/docs/stdlib/sync"
---

# `core.sync` — 同步原語 {#core-sync-synchronisation-primitives}

原子操作、鎖定型別、條件變數、屏障，以及 `Send`/`Sync` 標記協定。

### Ring 分層與掛載路徑 {#ring-layering-and-mount-paths}

`core.sync` 橫跨兩個標準程式庫層級，因為原子原語位於硬體／系統呼叫邊界，而鎖定容器則位於資料層：

| 層級 | 模組 | Ring | 是否由 `core.sync` 重新匯出？ |
|---|---|---|---|
| **原子操作與低階鎖** | `core.sync.atomic` | **Ring 1（`platform`，內聚）** | `AtomicInt`、`AtomicU8`..`AtomicU64`、`AtomicBool`、`AtomicPtr`、`MemoryOrdering`、`AtomicOrdering`、`fence` 皆已重新匯出；`SpinLock` 與 `FutexLock` 請從 `core.sync.atomic` 明確掛載。 |
| **高階原語** | `core.sync`（`mutex`、`rwlock`、`once`、`semaphore`、`condvar`、`barrier`、`waitgroup`） | **Ring 2（`data`）** | 核心型別由 `core.sync` 重新匯出；`OnceLock` 請從 `core.sync.once` 明確掛載，而 `LockResult`、`TryLockResult`、`PoisonError`、`TryLockError` 則從 `core.sync.mutex` 掛載。 |

| 檔案 | Ring | 內容 |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`、`AtomicU8`..`AtomicU64`、`AtomicBool`、`AtomicPtr<T>`、`MemoryOrdering`（`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`）、`AtomicOrdering` 別名、`fence(order)`、`SpinLock`、`FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`、`MutexGuard<T>`、`LockResult<T>`、`TryLockResult<T>`、`PoisonError<T>`、`TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`、`RwLockReadGuard<T>`、`RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`、`OnceState`（`New`/`InProgress`/`Done`/`Poisoned`）、`OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`、`SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`、`CondvarNotifyGuard`、`WaitTimeoutResult`、`producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`、`BarrierWaitResult`、`Phaser`、`CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | 頂層重新匯出 + `Send`/`Sync` 標記協定實作 + `prelude` |

本模組中的所有鎖皆由 **futex 支援**：發生競爭時會暫停（park）執行緒（或在非同步執行階段上暫停任務），而非忙碌自旋（busy-spinning）。

## 快速入門 {#quick-start}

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

### 選擇同步原語 {#choosing-a-primitive}

| 需求 | 原語 | 備註 |
|---|---|---|
| 單一無鎖計數器、旗標或指標 | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | 負擔最低；請選擇明確的 `MemoryOrdering`。 |
| 對共享可變狀態進行互斥存取 | `Mutex<T>` | 獨占存取；建議性質毒化（`mutex.poison()`）。 |
| 以讀取為主、偶爾寫入的共享狀態 | `RwLock<T>` | 並行讀取者、寫入者優先的獨占寫入。 |
| 單次延遲初始化 | `Once` / `OnceLock<T>` | 僅執行一次初始化函式；`OnceLock<T>` 會儲存結果。 |
| 有界並行許可證 | `Semaphore` / `SemaphoreGuard` | 計數許可證；`Semaphore.binary()` 等同於 `new(1)`。 |
| 等待直到述詞變為真 | `Condvar` + `Mutex<T>` | 透過 `wait_while` 在迴圈中重新檢查述詞。 |
| 固定數量 N 個執行緒的會合點／階段 | `Barrier` / `Phaser` / `CountDownLatch` | 每個 `Barrier` 世代恰有一個 `is_leader()`。 |
| 等待動態數量的任務完成 | `WaitGroup` | 啟動前呼叫 `add(n)`，每個工作者呼叫 `done()`，並以 `wait()` 匯合。 |
| 在執行器上的非阻塞非同步任務 | [`core.async`](/zh-tw/docs/stdlib/async) | 請優先使用非同步通道、`AsyncSemaphore` 與 `Nursery`，而非阻塞 OS 執行緒。 |

## 模組狀態 {#module-status}

每個 `core.sync.*` 模組都附帶明確的一致性狀態 — 其契約與 [`core.base`](./base.md#module-status)、[`core.collections`](./collections.md#module-status) 及 [`core.time`](./time.md#module-status) 相同。狀態列是針對 `core-tests/sync/<module>/` 在直譯器（Tier 0）與原生 AOT（Tier 1）下實際執行模組公開 API 的真值表。請將每列的覆蓋範圍與下方的後端限制一併閱讀；直譯器的測試結果並不保證原生執行具有相同行為。狀態名稱遵循[共用慣例](./status-convention.md#status-keywords)。

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — `MemoryOrdering` 變體互斥性、`name()` 規範權杖單射性及 `Eq` 定律；單執行緒 `AtomicInt`/`AtomicBool` 的 load/store/fetch_add 來回測試。實際的原子競爭測試涵蓋於語言層級的一致性測試套件。 |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — 建構與毒化狀態檢查並未涵蓋守衛生命週期。請參閱下方的後端限制。 |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — 原始碼定義了寫入者優先、毒化復原與獨立等待佇列；並行守衛交接仍需端對端執行階段驗證。 |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 循序 `try_acquire`/`release`/`try_acquire_many`/`release_many` 循環、`add_permits` 容量與可用數更新、`forget_permit`，以及 `binary()` 與 `new(1)` 的等價性。實際競爭測試位於 L2 規格。 |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — 公開 API 支援述詞等待、逾時與守衛復原。阻塞傳遞在直譯器與原生後端皆有限制，詳見下方。[條件變數](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`、存取方法、`BarrierWaitResult`、`Default`、`Phaser.new`、原子存取方法與 `CountDownLatch.new` 零計數器快速路徑皆已通過；依賴 futex 的等待路徑涵蓋於 L2。 |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 由 `crates/verum_vbc/src/interpreter/waitgroup.rs` 中的 Tier-0 直譯器控制代碼表提供支援；實際並行的 `wait()`/`done()` 覆蓋範圍位於 L2。 |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — `OnceState` 變體互斥性、`name()` 規範權杖（`New` / `InProgress` / `Done` / `Poisoned`）及 `Eq` 定律。多執行緒 `Once.call_once` / `call_once_force` 覆蓋範圍位於 L2。 |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 頂層重新匯出解析、直接子模組等價性，以及精選前導模組解析（`Mutex`、`MutexGuard`、`RwLock`、`AtomicInt`、`AtomicBool`、`Send`、`Sync`）。 |

上方的狀態表獨立於每個檔案的 `@arch_module(..., lifecycle: Lifecycle.Definition)` 原始碼宣告，記錄了目前的執行階段一致性。評估目前後端實際提供的功能時，請以上表及連結的一致性測試套件為準。

---

## 原子操作 {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // 用於原子操作上下文的別名
```

`MemoryOrdering` 實作了 `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq` — 非常適合用於狀態機斷言：

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### 原子整數型別 {#atomic-integer-types}

`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64` 與 `AtomicBool` 公開了針對純量值的操作（皆實作 `Default` 與 `Debug`；`AtomicPtr`、`SpinLock` 與 `FutexLock` 亦實作 `Default`）。`AtomicBool` 公開了 `new`、`load`、`store`、`swap`、`compare_exchange`、`compare_exchange_weak` 與 `get_mut`（無 `fetch_*` 方法）；`AtomicInt` 另提供 `increment(order)` 與 `decrement(order)`。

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
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // 位元運算（fetch_xor 僅適用於 AtomicU8）
a.fetch_max(value, order) / fetch_min                   // 單調極值（AtomicInt）
a.get_mut() -> &mut V                                   // 獨占存取
```

在 `AtomicU16` 上，`swap`、`fetch_add`、`fetch_sub`、`fetch_and` 與 `fetch_or` 會回傳先前的 16 位元值。加法與減法會以模 65,536 進行迴繞（wrap）。成功的 `compare_exchange` 會在 `Ok` 中回傳先前的值；失敗的比較會在 `Err` 中回傳觀察到的值，並使計數器保持不變。每次操作都會存取所定址的計數器。

在 Tier 0 與 Tier 1 之間，原子載入、儲存、比較並交換（compare-exchange）以及讀取-修改-寫入操作，都能在跨呼叫邊界時一致地運作於暴露的區域純量暫存器與記錄欄位上，同時會在實際記憶體存取之前乾淨地拒絕不相容的載體（受管理的堆積物件標頭、不相符的純量寬度、已退役的暴露暫存器位址、非整數運算元，以及透過唯讀借用進行的寫入）。

### 記憶體屏障 {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // 獨立硬體屏障（在 x86_64 上為 mfence/lfence/sfence；
                                       // 在 aarch64 上為 dmb 變體）
compiler_fence(MemoryOrder.SeqCst);    // 僅防止編譯器重排序（從 core.intrinsics 掛載）
```

`core.sync` 會從 `core.sync.atomic` 重新匯出 `fence(order: MemoryOrdering)`，而 `compiler_fence(order: MemoryOrder)` 則不會由 `core.sync` 重新匯出，必須明確從 `core.intrinsics`（或 `core.intrinsics.atomic`）掛載。

### 記憶體序指南 {#ordering-guide}

| 記憶體序 | 適用時機 |
|---|---|
| `Relaxed` | 計數器、統計資訊 — 不需要跨執行緒順序保證 |
| `Acquire` | 必須看到先前 `Release` 寫入的載入（鎖的讀取端） |
| `Release` | 發布先前寫入的儲存（鎖的寫入端） |
| `AcqRel`  | 同時具有 acquire 與 release 語意的讀取-修改-寫入操作 |
| `SeqCst`  | 跨所有 `SeqCst` 操作的全序（最強；不確定時請用此項） |

### 堆積所有權與原子指標 {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` 會建立一個空的位址槽。`Heap.new(value)` 會為配置的數值建立一個擁有者。

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` 接受一個預期位址與一個替換位址，兩者的型別皆為 `&unsafe T`。成功的交換會發布該位址。呼叫端必須讓該配置保持存活，直到所有讀取者完成讀取，並透過 `unsafe { Heap.from_raw(raw) }` 以其原始元素型別將經由 `Heap.into_raw()` 交出的每個配置確切回收一次。

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // 建議性質 — 明確呼叫，並非由 panic 觸發
m.clear_poison()
m.is_locked() -> Bool                    // 盡力查詢（best-effort）

m.get_mut() -> LockResult<&mut T>        // 唯一借用，無需加鎖
m.into_inner() -> LockResult<T>          // 消耗所有權
```

`MutexGuard<T>` 實作了 `Deref<Target=T>` + `DerefMut`。其契約為在守衛卸除（drop）前持續持有鎖，並在銷毀時釋放鎖。

**已知限制：**此生命週期契約目前在兩個後端皆尚未可靠。直譯器可能會在守衛仍在作用域內時回報互斥鎖已解鎖；原生守衛清理機制在離開作用域時也可能無法釋放鎖。在該問題解決前，請勿將以下預期的離開作用域模式視為經過驗證的同步保證。

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // 預期的釋放點；請參閱上方的生命週期限制
```

### 毒化在 Verum 中屬於建議性質 {#poisoning-is-advisory-in-verum}

與 Rust 不同，Verum **不會**在守衛卸除期間發生 panic 時自動毒化（auto-poison）— 語言本身尚未公開「目前正在展開（unwinding）」的述詞。在持有守衛期間偵測到不一致狀態的呼叫端，**必須**在引發錯誤前明確呼叫 `mutex.poison()`。請參閱 `core/sync/mutex.vr` 與[迴歸測試套件](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr)。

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

多個讀取者可以同時持有鎖。寫入者則需要獨占存取。一旦讀取者觀察到有排隊中的寫入者，它就會等待直到能在不延遲該寫入者的情況下取得守衛。最後一個離開的讀取者會喚醒一個等待中的寫入者。寫入者釋放鎖時會同時通知兩個佇列，使符合條件的讀取者能一併繼續執行。個別寫入者等待多久由排程決定。

成功取得鎖會回傳守衛。取得已毒化的鎖則會回傳包含守衛的錯誤。對毒化錯誤使用 `into_inner()` 即可檢視或修復受保護的值。`try_read()` 與 `try_write()` 在發生競爭時會回傳 `WouldBlock`。[RwLock 實作](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — 單次初始化 {#once-one-time-initialisation}

`Once.call_once(f)` 會執行一次同步初始化函式。在初始化期間到達的呼叫端會等待其完成。看到已完成 `Once` 的呼叫端則會立即返回。`state()` 會回報 `OnceState.New`、`InProgress`、`Done` 或 `Poisoned`，而 `is_completed()` 會回報初始化是否已完成。

如果初始化函式發生 panic，呼叫端會收到該 panic，且之後的 `call_once` 會回報該單元已毒化。`call_once_force` 可以接管已毒化的單元並執行復原初始化函式。`try_call_once` 亦接受回傳 `Result` 的初始化函式。回傳 `Err(e)` 會將錯誤傳回給呼叫端，並使該單元保持可用以供再次嘗試。

`OnceLock<T>` 會儲存由勝出初始化函式所產生的值（`is_initialized()` 可在不借用的情況下檢查是否存在值）。`get()` 會回傳 `Maybe<&T>`。使用 `get_or_init(f)` 可借用已儲存的值或先將其初始化。此借用必須在 `take(&mut self)` 將值移出並使槽位再次可用之前結束。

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

`set(value)` 在成功安裝值時會回傳 `Ok(())`。`try_get_or_set(value)` 會向勝出的呼叫端回傳 `Ok(&T)`。若槽位已初始化，兩者皆會在 `Err(value)` 中回傳呼叫端提供的值。`get_or_try_init(f)` 會在初始化函式回傳錯誤時使槽位保持可用。在初始化函式發生 panic 後，獨占呼叫 `take()` 會清除毒化狀態。

在 macOS 上，競爭呼叫 `set` 與 `try_get_or_set` 可以發布一個整數，並讓每個執行緒隨後透過 `get()` 讀取。原生編譯仍可能會拒絕透過泛型初始化函式的呼叫。透過包裝器轉送借用記錄時，在呼叫端讀取欄位也可能會失敗。[執行階段覆蓋率](./runtime.md#submodule-status-overview)

---

## `Semaphore` — 計數許可證 {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // new(1) 的別名

sem.acquire()                            // 透過 futex 阻塞直到可用
sem.try_acquire() -> Bool                // 非阻塞
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // 限制為非負數
sem.max_permits() -> Int
sem.add_permits(n)                       // 同時增加容量與可用數
sem.forget_permit()                      // 永久縮減容量
```

`SemaphoreGuard` 會在卸除（drop）時釋放所持有的許可證（呼叫 `guard.forget()` 可消耗守衛而不歸還許可證）。

### 遺漏喚醒的記憶體序原理 {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` 在 `waiters.fetch_add` 上使用 `Release` 記憶體序，使等待者註冊與 `release()` / `release_many()` / `add_permits()` 中的 `Acquire` 載入形成同步（synchronises-with）。若使用 `Relaxed`，並行的釋放者可能會在等待者的遞增變為可見之前就讀到 `waiters == 0`，進而跳過 `futex_wake`。請參閱 `core/sync/semaphore.vr`。

---

## `Condvar` — 條件變數 {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // 無條件通知 — 沒有 `if waiters > 0` 閘門
cv.notify_all()
cv.waiter_count() -> Int
```

等待者在持有互斥鎖時會擷取一個 32 位元序號快照，接著釋放守衛，並在序號仍相符時進入暫停（park）。每次通知在喚醒等待者之前都會遞增該序號。這也涵蓋了生產者在通知前先釋放述詞互斥鎖的情況。`wait_while` 會在每次喚醒後於重新取得互斥鎖的狀態下檢查述詞。

`wait_timeout` 會回傳 `LockResult<(MutexGuard<T>, Bool)>`：重新取得的守衛直接與布林逾時旗標配對（逾時為 `true`，收到通知或虛假喚醒為 `false`）。非正數的持續時間會請求立即重新取得。已毒化的互斥鎖會回傳同時攜帶守衛與逾時旗標的 `PoisonError<(MutexGuard<T>, Bool)>`。`core.sync.condvar` 亦匯出 `WaitTimeoutResult`（`WaitTimeoutResult.new(timed_out)`、`.timed_out() -> Bool`）與 `CondvarNotifyGuard`（於卸除時呼叫 `notify_one()` 或 `notify_all()` 的 RAII 守衛）。

直譯器會在單一佇列鎖下比較序號並註冊等待者。喚醒空位址會回傳零。廣播僅會觸及註冊在該位址上的執行緒。呼叫 `Mutex.lock` 或 `Condvar.notify_one` 的 `ThreadBuilder.spawn` 回呼可能會遭到拒絕，因為編譯器缺乏該匯入方法的同步屬性證據。原生阻塞亦取決於守衛清理與目標平台的 futex 實作（透過目標三元組檢查在 macOS 上選擇 Darwin `__ulock_wait`/`__ulock_wake`，在 Linux 上則使用直接 `SYS_futex`）。[直譯器暫停實作](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [原生 futex 實作](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` 接受
// 任何你想受保護的容器。程式庫中沒有單純的 `Queue` —
// `Deque` 是雙端佇列。
let (mu, cv) = producer_consumer_pair(Deque.new());
// 生產者
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// 消費者
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO：從前端取出，而非後端
}
```

---

## `Barrier` — N 執行緒會合點 {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader：每次同步恰有一個為 true
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // 近似值
barrier.generation() -> Int               // 每次通過時遞增
```

`Barrier` 可重複使用 — 每當所有 N 個執行緒抵達時 `generation` 就會遞增，且屏障會重設以接收下一批次。

### `Phaser` — 可重用、可擴展且可終止的屏障 {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // 回傳目前階段（phase）
phaser.arrive_and_await() -> Int          // 回傳剛完成的階段
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**緊縮狀態編碼**（見 `core/sync/barrier.vr`）：

```
位元 0-15：  parties (≤ 0xFFFF)
位元 16-31： arrived (≤ 0xFFFF)
位元 32-61： phase（30 位元 = 約 10.7 億個階段）
位元 62：    terminated
位元 63：    未使用（符號位元 — 歷史上曾用來存放 terminated，
             但這會透過算術右移靜默損毀階段解碼；該旗標現已移至位元 62）
```

在並行執行 `register` / `arrive_and_await` 下的階段推進會使用 CAS 迴圈，該迴圈**必須**保留 `TERMINATED_BIT` — 遺失它會導致在下次抵達時靜默解除 phaser 的終止狀態。這與 `arrive_and_deregister` 修正屬於同一類資料遺失問題；兩者皆已固定於 [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr)。

### `CountDownLatch` — 單次倒數屏障 {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // 實作 Debug
```

`wait_for_zero_timeout` 會在互斥鎖下針對述詞迴圈檢查，並在每次疊代中根據絕對單調截止時間重新計算 `remaining_ns`。虛假喚醒（spurious wakes）必須重新檢查述詞，而非直接回報逾時。請參閱 `core/sync/barrier.vr` 中的 `CountDownLatch.wait_for_zero_timeout`。

---

## `WaitGroup` — Go 風格的任務完成屏障 {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // 阻塞直到計數器 == 0
wg.try_wait() -> Bool                     // 非阻塞
wg.destroy();                             // 明確釋放控制代碼表槽位
```

### Tier-0 直譯器控制代碼表 {#tier-0-interpreter-handle-table}

直譯器（`crates/verum_vbc/src/interpreter/waitgroup.rs`）提供了一個執行緒安全的控制代碼表來支援 `WaitGroup`（`__waitgroup_new_raw`、`__waitgroup_add_raw`、`__waitgroup_done_raw`、`__waitgroup_wait_raw`、`__waitgroup_try_wait_raw`、`__waitgroup_destroy_raw`）。此控制代碼表會為每次 `new()` 配置全新且單調遞增的控制代碼、在 `Mutex` 下追蹤每個群組的計數器，並在計數器已歸零時鉗制 `done()` 而不發生下溢。

### 單一欄位 `WaitGroup` 的方法分派 {#single-field-record-add-intercept-removed}

即使在單一欄位記錄拆箱（unboxing）的情況下，`WaitGroup.add(delta)` 仍會透過 `WaitGroup` 自身的方法主體與 `__waitgroup_add_raw` 進行分派，而 `Duration` 的 `Add.add` 則會分別透過其標準程式庫主體與 `time_duration_add` 進行分派。

---

## `Send` 與 `Sync` {#send-and-sync}

從 `core.base.protocols` 匯入並由 `core.sync` 重新匯出的標記協定。`core/sync/mod.vr` 針對基本型別、`Text`、`Heap<T>`、`Shared<T>`、`List<T>`、`Map<K, V>`、`Set<T>`、`Mutex<T>`、`Maybe<T>`、`Result<T, E>`、`AtomicInt` 與 `AtomicBool`，在適當的 `T: Send` / `T: Send + Sync` 約束下提供了實作。
非同步訊息傳遞通道位於
[`core.async.channel`](/zh-tw/docs/stdlib/async#channels)（`Sender<T>` 與 `Receiver<T>`），而非 `core.sync`。

```verum
type Send is protocol {};      // 值可以跨執行緒轉移
type Sync is protocol {};      // &T 可以跨執行緒共用
```

### 自動推導表 {#auto-derivation-table}

| 型別 | 滿足 `Send` 的條件 | 滿足 `Sync` 的條件 |
|---|---|---|
| 基本型別（`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`） | 永遠滿足 | 永遠滿足 |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send`（鎖保證了互斥存取） |
| `Maybe<T>` / `Result<T, E>` | 成員皆為 `Send` | 成員皆為 `Send + Sync` |
| `AtomicInt` / `AtomicBool` | 永遠滿足 | 永遠滿足 |

### 選擇退出 {#opting-out}

```verum
// 在泛型界限或條件式協定實作中排除 Sync：
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## 前導模組 {#prelude}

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

可匯入精選前導模組、完整的 `core.sync` 傘狀模組，或僅限子模組的特定型別：

```verum
mount core.sync.prelude.*;                              // 精選的核心同步型別與 Send/Sync 標記
mount core.sync.*;                                      // 傘狀模組重新匯出
mount core.sync.once.OnceLock;                          // 僅限子模組（不在 core.sync 傘狀模組中）
mount core.sync.atomic.{SpinLock, FutexLock};           // 僅限子模組的低階鎖
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## 交叉參考 {#cross-references}

- **[base → Cell/RefCell](/zh-tw/docs/stdlib/base)** — 非執行緒安全的等價型別（無需鎖定的可變性）。
- **[async](/zh-tw/docs/stdlib/async)** — 支援非同步感知鎖的執行器。
- **[intrinsics](/zh-tw/docs/stdlib/intrinsics)** — `atomic_load_*`、`atomic_store_*`、`atomic_cas_*`、`atomic_fetch_*`、`fence`、`futex_wait`、`futex_wake`、`spinlock_*`。
- **[runtime](/zh-tw/docs/stdlib/runtime)** — 全域執行階段上下文引導（使用 `Once`）。
