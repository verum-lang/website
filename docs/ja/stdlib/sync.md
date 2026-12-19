---
sidebar_position: 2
title: sync
description: "Atomics、Mutex、RwLock、Once、Semaphore、Condvar、Barrier、WaitGroup — スレッド同期プリミティブ。"
status: partial
status_detail: "同期 API のバックエンド対応は部分的です。Mutex ガードのライフタイムは両方の実行バックエンドで未完成のままです。ネイティブの OnceLock は macOS 上で競合スレッドからの整数の公開と読み取りに対応しています。ジェネリックな初期化関数の呼び出しや、借用レコードを転送する一部ラッパーのネイティブ対応は限定的です。"
status_defects:
  - area: "MutexGuard"
    summary: "インタープリタはガードがスコープ内にある間でもロックが解放されたと報告することがあります。ネイティブのスコープ終了時クリーンアップも未完成です。"
  - area: "Condvar"
    summary: "lock または notify_one を呼び出す ThreadBuilder ワーカーが型検査で拒否されることがあります。ネイティブのガードクリーンアップおよびターゲット固有の futex サポートによりブロッキング待機が制限されています。"
  - area: "OnceLock"
    summary: "ネイティブコンパイルがジェネリック初期化関数を通じた呼び出しを拒否することがあります。格納されたレコードへの参照を転送するラッパーでは、呼び出し側がフィールドを読み取る際に失敗することがあります。"
locale: "ja"
canonicalId: "stdlib/sync"
canonicalSha256: "cc2cd4dd03eb8a23"
slug: "/ja/docs/stdlib/sync"
---

# `core.sync` — 同期プリミティブ {#core-sync-synchronisation-primitives}

アトミック演算、ロック型、条件変数、バリア、および `Send`/`Sync` マーカープロトコルを提供します。

| ファイル | 内容 |
|---|---|
| `atomic.vr` | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (Relaxed/Acquire/Release/AcqRel/SeqCst), `AtomicOrdering` エイリアス, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | `Once`, `OnceState` (New/InProgress/Done/Poisoned), `OnceLock<T>` |
| `semaphore.vr` | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | `Condvar`, `WaitTimeoutResult`, `CondvarNotifyGuard`, `producer_consumer_pair<T>` |
| `barrier.vr` | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | `WaitGroup` |
| `mod.vr` | トップレベル再エクスポート + `Send`/`Sync` マーカープロトコル実装 + `prelude` |

このモジュール内のロックはすべて **futex ベース**です。競合時はビジースピンではなくスレッド（非同期ランタイム上ではタスク）をパークします。

## モジュールステータス {#module-status}

各 `core.sync.*` モジュールには明示的な適合性ステータスが付与されており、[`core.base`](./base.md#module-status)、[`core.collections`](./collections.md#module-status)、[`core.time`](./time.md#module-status) と同じ契約に従います。ステータス行は、インタープリタ（Tier 0）およびネイティブ AOT（Tier 1）に対して `core-tests/sync/<module>/` が検証するモジュールの公開 API についての真理値表です。各行の検証範囲は下記のバックエンド制限事項とあわせて確認してください。インタープリタでの結果はネイティブとの完全一致を保証するものではありません。ステータス名は[共通規約](./status-convention.md#status-keywords)に従います。

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — 8 ユニット + 14 プロパティ + 10 リグレッション。MemoryOrdering の 5 バリアント対ごとの互いに素性 + `name()` 正規トークン単射性 + Eq 法則。リグレッションスイートでの AtomicInt/AtomicBool シングルスレッド load/store/fetch_add ラウンドトリップ。実際のアトミック競合テストは vcs/specs/L2-standard/sync/atomic/ に委譲。 |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — 構築とポイズン状態チェックはガードのライフタイムを保証しません。下記のバックエンド制限事項を参照してください。 |
| `rwlock.vr` | **partial** | ソースコードではライター優先、ポイズン回復、分離された待機キューを定義しています。並行ガードハンドオフについてはエンドツーエンドのランタイム検証が引き続き必要です。[RwLock 監査](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 15 ユニット + 8 プロパティ + 4 リグレッション。try_acquire / release / try_acquire_many / release_many の完全な逐次サイクル。add_permits の二重加算（容量と利用可能数の両方）+ forget_permit の非対称縮小 + binary() ≡ new(1) をリグレッションで固定。実競合テストは L2。 |
| `condvar.vr` | **partial** | 公開 API は述語付き待機、タイムアウト、ガード回復をサポートしています。ブロッキング通知の配送には下記のインタープリタおよびネイティブ上の制限があります。[条件変数](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — 21 ユニット + 8 プロパティ + 8 リグレッション（うち 15 件は @ignore — 監査 § 3.1 副次項目、同一の Tier-0 futex FFI シンボル欠落によるもので、Phaser.register/terminate および CountDownLatch.count_down-to-zero が futex_wait/wake に触れる）。ライブパス（Barrier.new + アクセサ + BarrierWaitResult 形状 + Default + Phaser.new + アトミックアクセサ + CountDownLatch.new + ゼロカウンタ即座排出ファストパス）はすべて GREEN。実際のマルチスレッドランデブー + futex パスは L2。 |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — 9 ユニット + 7 プロパティ + 4 リグレッション。**今回のラウンドで §A を解消**: `crates/verum_vbc/src/interpreter/waitgroup.rs` の Tier-0 インタープリタハンドルテーブルにより不活性な no-op スタブを置換。**今回のラウンドで §B を解消**: `method_dispatch.rs:4059` の Int レシーバに対する Duration バイアスの `"add"` 横取り（単一フィールドレコードのアンボックス化レシーバすべてに発火していた）を削除。実際の並行 wait()+done() は L2。 |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — 6 ユニット + 11 プロパティ + 6 リグレッション。OnceState の 4 バリアント対ごとの互いに素性マトリックス + `name()` 正規トークン（"New" / "InProgress" / "Done" / "Poisoned"）+ Eq 反射性 / 非等価性。実際の Once.call_once / call_once_force マルチスレッドテストは L2。 |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 16 ユニット + 8 リグレッション。トップレベル再エクスポート解決 + サブモジュール直接指定の同値性（Mutex / RwLock / MemoryOrdering / OnceState はすべて `core.sync.X` と `core.sync.<sub>.X` の両パスで同一に解決）+ 厳選プレリュード（Mutex / MutexGuard / RwLock / AtomicInt / AtomicBool / Send / Sync）の解決。 |

ランタイムの真実はファイルの `lifecycle` アノテーションではなくこのステータス表です。`lifecycle: Lifecycle.Theorem("v0.1")` は*仕様上の*ライフサイクル（契約が約束するもの）であり、上の表は*実装上の*ライフサイクル（ランタイムが現在提供しているもの）です。両者が乖離する場合、呼び出し側にとっての信頼できる情報源はこの表です。

---

## アトミック演算 {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // アトミックコンテキスト用のエイリアス
```

`MemoryOrdering` は `name() -> Text` + `Display` + `Debug` + `Eq` を実装しており、ステートマシンのアサーションに便利です。

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### アトミック整数型 {#atomic-integer-types}

`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64`、および `AtomicBool` はスカラー値に対する演算を提供します。利用可能な演算は値の型によって異なります。

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // ビット演算
a.fetch_max(value, order) / fetch_min                   // 単調演算
a.get_mut() -> &mut V                                   // 排他アクセス
a.into_inner() -> V                                     // 消費する
```

`AtomicU16` では、`swap`、`fetch_add`、`fetch_sub`、`fetch_and`、`fetch_or` は変更前の 16 ビット値を返します。加算と減算は 65,536 を法としてラップします。`compare_exchange` が成功すると変更前の値を `Ok` で返します。比較に失敗すると観測された値を `Err` で返し、カウンタは変更されません。各演算は対象アドレスのカウンタへアクセスします。

### メモリフェンス {#memory-fence}

```verum
fence(order)              // スタンドアロンバリア（x86_64 では mfence/lfence/sfence、
                          // aarch64 では dmb バリアント）
compiler_fence(order)     // コンパイラによる並べ替えのみを防止
```

### メモリオーダリング指針 {#ordering-guide}

| オーダリング | 使用場面 |
|---|---|
| `Relaxed` | カウンタ、統計 — スレッド間順序付けが不要な場合 |
| `Acquire` | 先行する `Release` 書き込みを観測する必要があるロード（ロックの読み取り側） |
| `Release` | 先行する書き込みを公開するストア（ロックの書き込み側） |
| `AcqRel`  | acquire と release の両方を行う read-modify-write 演算 |
| `SeqCst`  | すべての `SeqCst` 演算にわたる全順序（最も強い保証。迷った場合に使用） |

### ヒープ所有権とアトミックポインタ {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` は空のアドレススロットを作成します。`Heap.new(value)` は割り当てられた値の所有者を作成します。

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` は期待アドレスと置換アドレスをどちらも `&unsafe T` 型で受け取ります。交換に成功するとそのアドレスが公開されます。呼び出し側はすべてのリーダーが完了するまでそのメモリ割り当てを生存させ続けなければなりません。`Heap.from_raw(raw)` を通じた割り当ての再回収は、`raw` が `Heap.new(42).into_raw()` から直接得られたものであっても、インタープリタ内で `AllocationHeader.load_generation` の null 参照外しにより失敗することがあります。

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // 助言的 — 明示的（パニック駆動ではない。監査 §3.2 参照）
m.clear_poison()
m.is_locked() -> Bool                    // ベストエフォート

m.get_mut() -> LockResult<&mut T>        // 排他借用、ロックなし
m.into_inner() -> LockResult<T>          // 消費する
```

`MutexGuard<T>` は `Deref<Target=T>` + `DerefMut` を実装します。その契約は、ガードがドロップされるまでロックを保持し、破棄時にロックを解放することです。

**既知の制限事項:** このライフタイム契約は、どちらのバックエンドでもまだ信頼できる状態ではありません。インタープリタはガードがスコープ内にある間でもロックが解放されたと報告することがあり、ネイティブのガードクリーンアップはスコープ終了時にロックを解放できないことがあります。次の意図されたスコープ終了パターンを、検証済みの同期保証として当てにしないでください。

```verum
{
    let mut g = config.lock().unwrap_or_else(|p| p.into_inner());
    g.apply(update);
}   // 意図された解放ポイント。上記のライフタイム制限を参照
```

### Verum におけるポイズニングは助言的 {#poisoning-is-advisory-in-verum}

Rust とは異なり、Verum はガードのドロップ中にパニックが起きても自動的にポイズン状態に**しません** — 言語はまだ「現在アンワインド中」であるかを示す述語を公開していません。ガード保持中に不整合な状態を検出した呼び出し側は、例外を送出する前に明示的に `mutex.poison()` を呼び出す**必要があります**。この仕様は `core/sync/mutex.vr:91-104` に記載されており、[リグレッションスイート](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr)で固定されています。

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

複数のリーダーが同時にロックを保持できます。ライターは排他アクセスを必要とします。キューに待機中のライターを観測したリーダーは、そのライターを遅延させずにガードを取得できるまで待機します。最後のリーダーが待機中のライターを 1 つ起床させます。ライターがロックを解放すると両方のキューにシグナルを送り、適格なリーダー群が同時に進行できるようにします。個々のライターがどの程度待機するかはスケジューリングによって決まります。

取得に成功するとガードが返ります。ポイズン状態での取得はガードを保持したエラーを返します。保護された値を検査または修復するには、ポイズンエラーに対して `into_inner()` を使用します。競合時、`try_read()` と `try_write()` は `WouldBlock` を返します。[RwLock 実装](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — 一度限りの初期化 {#once-one-time-initialisation}

`Once.call_once(f)` は 1 つの同期初期化関数を実行します。初期化の途中で到達した呼び出し側は、その完了を待機します。完了済みの `Once` を観測した呼び出し側は即座に戻ります。`state()` は `OnceState.New`、`InProgress`、`Done`、または `Poisoned` を報告します。

初期化関数がパニックした場合、呼び出し側はパニックを受け取り、後続の `call_once` はセルがポイズン状態であることを報告します。`call_once_force` はポイズン状態のセルを取得し、回復用初期化関数を実行できます。`try_call_once` は `Result` を返す初期化関数も受け取ります。`Err(e)` が返された場合、そのエラーが呼び出し側へ返され、セルは再試行可能な状態のまま維持されます。

`OnceLock<T>` は勝者となった初期化関数が生成した値を格納します。`get()` は `Maybe<&T>` を返します。格納された値を借用する、または未初期化なら先に初期化するには `get_or_init(f)` を使用します。`take(&mut self)` で値をムーブアウトしてスロットを再び利用可能にする前に、借用を終了させる必要があります。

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

`set(value)` は値のインストールに成功すると `Ok(())` を返します。`try_get_or_set(value)` は勝者となった呼び出し側に `Ok(&T)` を返します。すでにスロットが初期化済みの場合、どちらも呼び出し側が渡した値を `Err(value)` として返します。`get_or_try_init(f)` は初期化関数がエラーを返したときスロットを利用可能なままにします。初期化関数のパニック後は、排他的な `take()` がポイズンをクリアします。

macOS では、`set` と `try_get_or_set` の競合呼び出しによって整数を公開し、各スレッドがそれを `get()` で読み取ることができます。ネイティブコンパイルでは、ジェネリック初期化関数を通じた呼び出しを引き続き拒否することがあります。ラッパー経由で借用レコードを転送する場合も、呼び出し側がフィールドを読み取る際に失敗することがあります。[ランタイム対応状況](./runtime.md#submodule-status-overview)

---

## `Semaphore` — 計数パーミット {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // new(1) のエイリアス

sem.acquire()                            // 利用可能になるまで futex でブロック
sem.try_acquire() -> Bool                // ノンブロッキング
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII

sem.available_permits() -> Int           // 非負にクランプ
sem.max_permits() -> Int
sem.add_permits(n)                       // 容量と利用可能数の両方を増加
sem.forget_permit()                      // 容量を恒久的に縮小
```

`SemaphoreGuard` はドロップ時に保持しているパーミットを解放します。

### 起床取りこぼし防止のオーダリング根拠 {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` は `waiters.fetch_add` に `Release` オーダリングを使用し、待機者の登録が `release()` / `release_many()` / `add_permits()` 内の `Acquire` ロードと synchronises-with 関係を持つようにしています。もし `Relaxed` を使うと、並行する解放側が待機者のインクリメントが可視になる前に `waiters == 0` を読み取り、`futex_wake` をスキップしてしまう可能性があります。`core/sync/semaphore.vr:78-87` を参照してください。

---

## `Condvar` — 条件変数 {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // 無条件 — `if waiters > 0` ガードなし
cv.notify_all()
cv.waiter_count() -> Int
```

待機側はミューテックスを保持した状態で 32 ビットのシーケンス番号をスナップショットし、ガードを解放して、シーケンスがまだ一致していればパークします。各通知は待機者を起床させる前にシーケンスをインクリメントします。これにより、通知前に述語用のミューテックスを解放するプロデューサーのケースも保護されます。`wait_while` は各起床後に再取得したミューテックスの下で述語を再検査します。

`wait_timeout` は再取得したガードとタイムアウトフラグを返します。正でない継続時間を指定すると即時の再取得を要求します。ポイズン状態のミューテックスは、ガードとタイムアウトフラグを保持した `PoisonError` を返します。

インタープリタは 1 つのキューロックの下でシーケンス比較と待機者登録を行います。空のアドレスへの起床はゼロを返します。ブロードキャストはそのアドレスに登録されているスレッドにのみ到達します。`Mutex.lock` や `Condvar.notify_one` を呼び出す `ThreadBuilder.spawn` コールバックは、インポートされたメソッドに対する同期特性の根拠をコンパイラが欠いているため拒否されることがあります。ネイティブでのブロッキングも、ガードのクリーンアップおよびターゲットの futex 実装に依存します。ネイティブの futex エミッタはターゲット OS を選択せずに Darwin 演算を生成します。[インタープリタのパーク実装](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [ネイティブの futex 実装](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` は
// 保護したい任意の値を受け取ります。ライブラリに素の `Queue` はなく、
// 両端キューには `Deque` を使用します。
let (mu, cv) = producer_consumer_pair(Deque.new());
// プロデューサー
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q.push_back(msg);
    cv.notify_one();
}
// コンシューマー
{
    let mut q = mu.lock().unwrap_or_else(|p| p.into_inner());
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: back ではなく front
}
```

---

## `Barrier` — N スレッドのランデブー {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: 同期ごとに厳密に 1 つ
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // 近似値
barrier.generation() -> Int               // 通過ごとにインクリメント
```

`Barrier` は再利用可能です — N 個すべてのスレッドが到達するたびに `generation` がインクリメントされ、次のバッチを受け入れるためにバリアがリセットされます。

### `Phaser` — 再利用可能・拡張可能・終了可能なバリア {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // 現在のフェーズを返す
phaser.arrive_and_await() -> Int          // 完了したばかりのフェーズを返す
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**パック状態エンコーディング**（`core/sync/barrier.vr:262-298` を参照）:

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30 bits = 約 10.7 億フェーズ)
Bit  62:    terminated
Bit  63:    未使用（符号ビット — 以前はここに terminated を格納していたため、
            算術右シフトによりフェーズのデコードが静かに破損していた。
            現在はフラグをビット 62 に配置）
```

並行する `register` / `arrive_and_await` 下でのフェーズ進行では、CAS ループが `TERMINATED_BIT` を**必ず保持**する必要があります。これを失うと、次の到達時にフェイザーの終了状態が静かに解除されてしまいます。これは `arrive_and_deregister` の修正と同種のデータ損失バグであり、両方とも [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr) で固定されています。

### `CountDownLatch` — 一度限りのカウントダウンバリア {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
```

`wait_for_zero_timeout` はミューテックスの下で述語をループ検査し、各反復で絶対単調期限に対する `remaining_ns` を再計算します。スプリアスウェイクアップではタイムアウトを報告せず、述語を再検査しなければなりません。`core/sync/barrier.vr::CountDownLatch.wait_for_zero_timeout` を参照してください。

---

## `WaitGroup` — Go スタイルのタスク完了バリア {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // カウンタ == 0 までブロック
wg.try_wait() -> Bool                     // ノンブロッキング
```

### Tier-0 インタープリタのハンドルテーブル {#tier-0-interpreter-handle-table}

`crates/verum_vbc/src/interpreter/waitgroup.rs` にあるインタープリタは、`WaitGroup` 向けの実際のスレッドセーフなハンドルテーブルを提供します。修正前は、組込み関数（`__waitgroup_new_raw`、`__waitgroup_add_raw`、`__waitgroup_done_raw`、`__waitgroup_wait_raw`、`__waitgroup_try_wait_raw`、`__waitgroup_destroy_raw`）が常に 0/1 を返す不活性な no-op スタブであり、すべての適合性テストが誤ったカウンタ状態に対して静かに通過していました（未排出グループに対しても `try_wait` が true を返すなど）。ハンドルテーブルは `new()` ごとに単調増加する新しいハンドルを割り当て、`Mutex` 下で WaitGroup ごとのカウンタを追跡し、排出済みカウンタに対する `done()` を（アンダーフローさせずに）クランプします。

### 単一フィールドレコード `"add"` 横取りの削除 {#single-field-record-add-intercept-removed}

`crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs:4059` には、任意の `is_int()` レシーバに対して発火し `v + other` を計算する Duration バイアスの `"add"` 横取りが存在していました。Verum の単一フィールドレコードアンボックス化最適化と組み合わさることで、これにより `WaitGroup { handle: Int }.add(delta)` が背後の `__waitgroup_add_raw` 組込み関数への呼び出しを静かに破棄し、代わりに単なる `handle + delta` を返してしまい、カウンタの増加を期待するすべての適合性テストを破損させていました。この横取りは削除され、Duration の `Add.add` は引き続き Verum 側の本体 + `time_duration_add` 組込み関数を通じてディスパッチされます。これは [Duration レコードアンボックス化監査](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration/audit.md#section-g) と同じ欠陥サーフェスです。

---

## `Send` と `Sync` {#send-and-sync}

`core.base.protocols` からインポートされるマーカープロトコルです。プリミティブ、`Heap<T>`、`Shared<T>`、`List<T>`、`Map<K,V>`、`Set<T>`、`Channel<T>`、`Mutex<T>`、`Maybe<T>`、`Result<T,E>`、`AtomicInt`、`AtomicBool` に対して、適切な `T: Send` / `T: Send + Sync` 制約のもとで自動導出されます。

```verum
type Send is protocol {};      // 値をスレッド間で転送可能
type Sync is protocol {};      // &T をスレッド間で共有可能
```

### 自動導出表 {#auto-derivation-table}

| 型 | `Send` の条件 | `Sync` の条件 |
|---|---|---|
| プリミティブ (Int / Float / Bool / Byte / Char / Text) | 常に | 常に |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` / `Set<T>` | `T: Send` | `T: Send + Sync` |
| `Map<K, V>` | `K: Send, V: Send` | `K: Send + Sync, V: Send + Sync` |
| `Channel<T>` | `T: Send` | `T: Send` |
| `Mutex<T>` | `T: Send` | `T: Send`（ロックが排他制御を保証） |
| `Maybe<T>` / `Result<T, E>` | 構成要素がすべて Send | 構成要素がすべて Send + Sync |
| `AtomicInt` / `AtomicBool` | 常に | 常に |

### オプトアウト {#opting-out}

```verum
type MyType<T>: !Sync = ...;             // ジェネリック境界内で指定
fn requires_not_sync<T: !Sync>(x: T) { ... }
```

---

## プレリュード {#prelude}

```verum
public module prelude {
    public mount super.{Mutex, MutexGuard, RwLock, AtomicInt, AtomicBool, Send, Sync};
}
```

ファイルに追加するには次のようにします。

```verum
mount core.sync.*;              // `prelude` サブモジュールは不要 — `mod.vr` が
                                // 35 個の名前を直接再エクスポートします
```

---

## 相互参照 {#cross-references}

- **[base → Cell/RefCell](/ja/docs/stdlib/base)** — 非スレッドセーフな同等機能（ロックなしの変更）。
- **[async](/ja/docs/stdlib/async)** — 非同期対応ロックを支えるエグゼキュータ。
- **[intrinsics](/ja/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`。
- **[runtime](/ja/docs/stdlib/runtime)** — グローバルランタイムコンテキストのブートストラップ（`Once` を使用）。
