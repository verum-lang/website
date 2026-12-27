---
sidebar_position: 2
title: sync
description: アトミック操作、Mutex、RwLock、Once、Semaphore、Condvar、Barrier、WaitGroup — スレッド同期プリミティブ。
status: partial
status_detail: "同期 API のバックエンド対応は部分的です。両方の実行バックエンドで Mutex ガードのライフタイムがまだ不完全です。ネイティブの OnceLock は、macOS 上で競合スレッドからの整数の公開および読み取りをサポートしています。ジェネリック初期化子の呼び出しや、借用レコードを転送する一部のラッパーにはネイティブ実装上の制約があります。"
status_defects:
  - area: "MutexGuard"
    summary: "ガードがまだスコープ内にあるにもかかわらず、インタープリタがロック解放済みと報告する場合があります。ネイティブ側のスコープ終了時クリーンアップも不完全です。"
  - area: "Condvar"
    summary: "lock または notify_one を呼び出す ThreadBuilder ワーカーが、型チェック時に拒否される場合があります。ネイティブのガードクリーンアップおよびターゲット固有の futex サポートにより、ブロッキング待機が制限されています。"
  - area: "OnceLock"
    summary: "ネイティブコンパイルがジェネリック初期化子を介した呼び出しを拒否する場合があります。格納されたレコードへの参照を転送するラッパーでは、呼び出し元がフィールドを読み取る際に失敗することがあります。"
locale: "ja"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/ja/docs/stdlib/sync"
---

# `core.sync` — 同期プリミティブ {#core-sync-synchronisation-primitives}

アトミック操作、ロック型、条件変数、バリア、および `Send`/`Sync` マーカープロトコルを提供します。

### リング階層とマウントパス {#ring-layering-and-mount-paths}

`core.sync` は 2 つの標準ライブラリリングにまたがっています。これは、アトミックプリミティブがハードウェア／システムコール境界に位置する一方で、ロックコンテナがデータ層に位置するためです。

| 層 | モジュール | リング | `core.sync` による再エクスポート |
|---|---|---|---|
| **アトミック操作と低レベルロック** | `core.sync.atomic` | **Ring 1（`platform`、結束モジュール）** | `AtomicInt`、`AtomicU8`..`AtomicU64`、`AtomicBool`、`AtomicPtr`、`MemoryOrdering`、`AtomicOrdering`、`fence` は再エクスポートされます。`SpinLock` と `FutexLock` は `core.sync.atomic` から明示的にマウントしてください。 |
| **高レベルプリミティブ** | `core.sync`（`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`） | **Ring 2（`data`）** | 主要な型は `core.sync` で再エクスポートされます。`OnceLock` は `core.sync.once` から、`LockResult`、`TryLockResult`、`PoisonError`、`TryLockError` は `core.sync.mutex` から明示的にマウントしてください。 |

| ファイル | リング | 内容 |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`、`AtomicU8`..`AtomicU64`、`AtomicBool`、`AtomicPtr<T>`、`MemoryOrdering`（`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`）、`AtomicOrdering` エイリアス、`fence(order)`、`SpinLock`、`FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`、`MutexGuard<T>`、`LockResult<T>`、`TryLockResult<T>`、`PoisonError<T>`、`TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`、`RwLockReadGuard<T>`、`RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`、`OnceState`（`New`/`InProgress`/`Done`/`Poisoned`）、`OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`、`SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`、`CondvarNotifyGuard`、`WaitTimeoutResult`、`producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`、`BarrierWaitResult`、`Phaser`、`CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | トップレベル再エクスポート + `Send`/`Sync` マーカープロトコル実装 + `prelude` |

このモジュールのすべてのロックは **futex ベース** です。競合時にはビジーウェイトを行わず、スレッド（または非同期ランタイム上のタスク）をパーク（待機）させます。

## クイックスタート {#quick-start}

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

### 同期プリミティブの選択 {#choosing-a-primitive}

| 用途 | プリミティブ | 備考 |
|---|---|---|
| 単一のロックフリーカウンタ、フラグ、またはポインタ | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | 最小のオーバーヘッド。明示的に `MemoryOrdering` を選択。 |
| 共有された可変状態に対する相互排他 | `Mutex<T>` | 排他的アクセス。推奨的（advisory）ポイズニング（`mutex.poison()`）。 |
| 読み取りが多く書き込みが少ない共有状態 | `RwLock<T>` | 並行リーダー、排他的なライター優先の書き込み。 |
| 1 回限りの遅延初期化 | `Once` / `OnceLock<T>` | 初期化子を 1 回実行。`OnceLock<T>` は結果を格納。 |
| 有界の並行許可数（パーミット） | `Semaphore` / `SemaphoreGuard` | 計数パーミット。`Semaphore.binary()` は `new(1)` と等価。 |
| 述語が真になるまで待機 | `Condvar` + `Mutex<T>` | `wait_while` を介してループ内で述語を再確認。 |
| 固定サイズ N スレッドのランデブー / フェーズ | `Barrier` / `Phaser` / `CountDownLatch` | `Barrier` の世代ごとに `is_leader()` は 1 つ。 |
| 動的なタスク群の完了待機 | `WaitGroup` | 起動前に `add(n)`、ワーカーごとに `done()`、`wait()` で合流。 |
| エグゼキュータ上のノンブロッキング非同期タスク | [`core.async`](/ja/docs/stdlib/async) | OS スレッドをブロックする代わりに非同期チャネル、`AsyncSemaphore`、`Nursery` を優先使用。 |

## モジュールステータス {#module-status}

各 `core.sync.*` モジュールは明示的な適合性ステータスを持ちます。これは [`core.base`](./base.md#module-status)、[`core.collections`](./collections.md#module-status)、および [`core.time`](./time.md#module-status) と同じ契約です。ステータス行は、インタープリタ（Tier 0）およびネイティブ AOT（Tier 1）に対して `core-tests/sync/<module>/` で検証されたモジュールの公開 API の真理値表です。各行のカバレッジは後述のバックエンド制限とあわせて確認してください。インタープリタでの成功はネイティブでの同等性を保証するものではありません。ステータス名は [共通規約](./status-convention.md#status-keywords) に従います。

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — `MemoryOrdering` バリアントの排他性、`name()` 正規トークンの単射性、および `Eq` 法則。シングルスレッドの `AtomicInt`/`AtomicBool` による load/store/fetch_add ラウンドトリップ。実際の並列アトミック競合は言語レベルの適合性スイートで検証されています。 |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — 構築およびポイズン状態のチェックはガードのライフタイムを保証しません。後述のバックエンド制限を参照してください。 |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — ソースコードではライター優先、ポイズン回復、および分離された待機キューが定義されています。並行ガードのハンドオフについては、エンドツーエンドのランタイム検証が引き続き必要です。 |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 逐次的な `try_acquire`/`release`/`try_acquire_many`/`release_many` サイクル、`add_permits` による容量と利用可能数の更新、`forget_permit`、および `binary()` と `new(1)` の等価性。実際の競合は L2 仕様で検証されています。 |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — 公開 API は述語待機、タイムアウト、およびガード回復をサポートしています。ブロッキング通知の配信には後述のインタープリタおよびネイティブ側の制限があります。[条件変数](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`、アクセサ、`BarrierWaitResult`、`Default`、`Phaser.new`、アトミックアクセサ、および `CountDownLatch.new` のゼロカウンタ高速パスが合格しています。futex に依存する待機パスは L2 で検証されています。 |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — `crates/verum_vbc/src/interpreter/waitgroup.rs` の Tier 0 インタープリタ・ハンドルテーブルによって実装されています。実際の並行 `wait()`/`done()` のカバレッジは L2 にあります。 |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — `OnceState` バリアントの排他性、`name()` 正規トークン（`New` / `InProgress` / `Done` / `Poisoned`）、および `Eq` 法則。マルチスレッドの `Once.call_once` / `call_once_force` のカバレッジは L2 にあります。 |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — トップレベル再エクスポート解決、サブモジュール直接参照との等価性、および厳選プレリュード解決（`Mutex`、`MutexGuard`、`RwLock`、`AtomicInt`、`AtomicBool`、`Send`、`Sync`）。 |

上記のステータス表は、各ファイルのソース宣言 `@arch_module(..., lifecycle: Lifecycle.Definition)` とは独立に現在のランタイム適合状況を記録しています。各バックエンドが現在提供する機能を評価する際は、上記の表とリンクされた適合性スイートを参照してください。

---

## アトミック操作 {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // アトミックコンテキスト向けのエイリアス
```

`MemoryOrdering` は `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq` を実装しており、ステートマシンのアサーションに便利です。

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### アトミック整数型 {#atomic-integer-types}

`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64` および `AtomicBool` はスカラー値に対する操作を公開しています（すべて `Default` と `Debug` を実装し、`AtomicPtr`、`SpinLock`、および `FutexLock` も `Default` を実装します）。`AtomicBool` は `new`、`load`、`store`、`swap`、`compare_exchange`、`compare_exchange_weak`、および `get_mut` を公開します（`fetch_*` メソッドはありません）。`AtomicInt` はさらに `increment(order)` および `decrement(order)` を提供します。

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
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // ビット演算（AtomicU8 のみ fetch_xor）
a.fetch_max(value, order) / fetch_min                   // 単調演算（AtomicInt）
a.get_mut() -> &mut V                                   // 一意アクセス
```

`AtomicU16` では、`swap`、`fetch_add`、`fetch_sub`、`fetch_and`、`fetch_or` は変更前の 16 ビット値を返します。加算と減算は 65,536 を法としてラップアラウンドします。`compare_exchange` が成功すると変更前の値を `Ok` で返します。比較に失敗すると観測された値を `Err` で返し、カウンタは変更されません。各操作は対象アドレスのカウンタにアクセスします。

アトミックなロード、ストア、コンペア・アンド・エクスチェンジ、リード・モディファイ・ライト演算は、Tier 0 と Tier 1 の双方で呼び出し境界をまたいで露出したローカルスカラーレジスタとレコードフィールドのどちらに対しても一貫して動作し、互換性のないキャリア（マネージドヒープオブジェクトヘッダ、一致しないスカラー幅、回収済みの露出レジスタアドレス、非整数オペランド、読み取り専用借用を通じた書き込み）はメモリアクセス前に確実に拒否されます。

### メモリフェンス {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // スタンドアロンハードウェアバリア（x86_64 では mfence/lfence/sfence、
                                       // aarch64 では dmb バリアント）
compiler_fence(MemoryOrder.SeqCst);    // コンパイラによる並べ替えのみを防止（core.intrinsics からマウント）
```

`core.sync` は `core.sync.atomic` から `fence(order: MemoryOrdering)` を再エクスポートしますが、`compiler_fence(order: MemoryOrder)` は `core.sync` では再エクスポートされないため、`core.intrinsics`（または `core.intrinsics.atomic`）から明示的にマウントする必要があります。

### メモリオーダリングの指針 {#ordering-guide}

| オーダリング | 使用する場面 |
|---|---|
| `Relaxed` | カウンタや統計情報 — スレッド間の順序付けが不要な場合 |
| `Acquire` | 先行する `Release` 書き込みを参照する必要がある読み取り（ロック取得側） |
| `Release` | 先行する書き込みを公開する格納（ロック解放側） |
| `AcqRel`  | acquire と release の両方を行う read-modify-write 操作 |
| `SeqCst`  | すべての `SeqCst` 操作にわたる全順序（最も強い制約。迷った場合に使用） |

### ヒープ所有権とアトミックポインタ {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` は空のアドレススロットを作成します。`Heap.new(value)` は割り当てられた値の所有者を作成します。

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` は期待されるアドレスと置換用アドレスを受け取り、どちらも型は `&unsafe T` です。交換に成功するとそのアドレスが公開されます。呼び出し元はすべてのリーダーが読み取りを終えるまでその割り当てを生存させ続け、`Heap.into_raw()` で渡された各割り当てを元の要素型のまま `unsafe { Heap.from_raw(raw) }` によってちょうど 1 回だけ回収する必要があります。

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // 推奨的（advisory） — 明示的、パニック駆動ではない
m.clear_poison()
m.is_locked() -> Bool                    // ベストエフォート

m.get_mut() -> LockResult<&mut T>        // 一意借用、ロックなし
m.into_inner() -> LockResult<T>          // 消費
```

`MutexGuard<T>` は `Deref<Target=T>` + `DerefMut` を実装しています。その契約は、ガードがドロップされるまでロックを保持し、破棄時にロックを解放することです。

**既知の制限事項:** このライフタイム契約は、どちらのバックエンドでもまだ信頼できる状態ではありません。インタープリタでは、ガードがまだスコープ内にある間にミューテックスがアンロックされたと報告する場合があります。ネイティブのガードクリーンアップでは、スコープ終了時のロック解放に失敗することがあります。以下の意図されたスコープ終了パターンを、検証済みの同期保証として依存しないでください。

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // 意図された解放ポイント。上記のライフタイム制限を参照
```

### Verum におけるポイズニングは推奨的（advisory） {#poisoning-is-advisory-in-verum}

Rust とは異なり、Verum はガードのドロップ中のパニックによって自動的にポイズン状態にはなりません — 言語がまだ「現在アンワインド中」述語を公開していないためです。ガード保持中に不整合な状態を検出した呼び出し元は、例外を送出する前に明示的に `mutex.poison()` を呼び出す必要があります（`core/sync/mutex.vr` を参照、[回帰スイート](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr) で固定）。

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

複数のリーダーが同時にロックを保持できます。ライターには排他的アクセスが必要です。リーダーが待機中のライターを観測すると、そのライターを遅延させることなくガードを取得できるようになるまで待機します。最後のリーダーは待機中のライターを 1 つ起床させます。ライターがロックを解放すると両方のキューにシグナルを送り、条件を満たすリーダーが一斉に進めるようにします。個々のライターがどの程度待機するかはスケジューリングに依存します。

取得に成功するとガードが返されます。ポイズン状態のロックを取得した場合はガードを含むエラーが返されます。保護された値を検査または修復するには、ポイズンエラーに対して `into_inner()` を使用してください。競合時、`try_read()` および `try_write()` は `WouldBlock` を返します。[RwLock 実装](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — 1回限りの初期化 {#once-one-time-initialisation}

`Once.call_once(f)` は 1 つの同期初期化子を実行します。初期化中に到達した呼び出し元は、その完了を待機します。完了済みの `Once` を観測した呼び出し元は即座に戻ります。`state()` は `OnceState.New`、`InProgress`、`Done` または `Poisoned` を返し、`is_completed()` は初期化が完了したかどうかを報告します。

初期化子がパニックを起こすと、呼び出し元はそのパニックを受け取り、その後の `call_once` はセルがポイズン状態であることを報告します。`call_once_force` を使用すると、ポイズン状態のセルを取得して回復用の初期化子を実行できます。`try_call_once` は `Result` を返す初期化子も受け付けます。`Err(e)` を返すと、そのエラーが呼び出し元に返され、セルは再試行可能な状態になります。

`OnceLock<T>` は最初に完了した初期化子が生成した値を格納します（`is_initialized()` は借用せずに存在を確認します）。`get()` は `Maybe<&T>` を返します。格納された値を借用するか、未初期化であれば先に初期化するために `get_or_init(f)` を使用してください。`take(&mut self)` で値を取り出してスロットを再利用可能にする前に、借用を終了させる必要があります。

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

`set(value)` は値の格納に成功すると `Ok(())` を返します。`try_get_or_set(value)` は最初に成功した呼び出し元に `Ok(&T)` を返します。スロットがすでに初期化されている場合、どちらも呼び出し元が渡した値を `Err(value)` として返します。`get_or_try_init(f)` は、初期化子がエラーを返したときにスロットを未初期化のまま残します。初期化子がパニックを起こした後は、排他的な `take()` によってポイズン状態がクリアされます。

macOS では、`set` および `try_get_or_set` への競合呼び出しによって整数を公開し、各スレッドがそれを `get()` で読み取ることができます。ネイティブコンパイルでは、ジェネリック初期化子を介した呼び出しを依然として拒否する場合があります。また、ラッパー経由で借用レコードを転送すると、呼び出し元がフィールドを読み取る際に失敗する場合があります。[ランタイムカバレッジ](./runtime.md#submodule-status-overview)

---

## `Semaphore` — 計数許可（パーミット） {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // new(1) のエイリアス

sem.acquire()                            // 利用可能になるまで futex でブロック
sem.try_acquire() -> Bool                // ノンブロッキング
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // 非負値にクランプ
sem.max_permits() -> Int
sem.add_permits(n)                       // 容量と利用可能数の両方を増加
sem.forget_permit()                      // 容量を恒久的に縮小
```

`SemaphoreGuard` はドロップ時に保持しているパーミットを解放します（パーミットを返却せずにガードを消費するには `guard.forget()` を呼び出します）。

### ウェイクアップ見落とし防止のオーダリング根拠 {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` は `waiters.fetch_add` に `Release` オーダリングを使用しており、待機側の登録が `release()` / `release_many()` / `add_permits()` 内の `Acquire` ロードと synchronizes-with（同期関係）を形成するようにしています。`Relaxed` を使用すると、並行する解放側のスレッドが待機側のインクリメントが可視になる前に `waiters == 0` を読み取ってしまい、`futex_wake` をスキップしてしまう可能性があります。詳細は `core/sync/semaphore.vr` を参照してください。

---

## `Condvar` — 条件変数 {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // 無条件 — `if waiters > 0` ゲートなし
cv.notify_all()
cv.waiter_count() -> Int
```

待機側はミューテックスを保持した状態で 32 ビットのシーケンス番号をスナップショット取得し、ガードを解放して、シーケンス番号がまだ一致していればパークします。各通知は待機側を起床させる前にシーケンス番号をインクリメントします。これにより、通知前に述語用ミューテックスを解放するプロデューサーのパターンもカバーされます。`wait_while` は各ウェイクアップ後に再取得されたミューテックスの下で述語を確認します。

`wait_timeout` は `LockResult<(MutexGuard<T>, Bool)>` を返します。これは再取得されたガードとブール値のタイムアウトフラグ（タイムアウト時は `true`、通知またはスプリアスウェイクアップ時は `false`）を直接ペアにしたものです。0 以下の期間を指定すると即時の再取得が要求されます。ポイズン状態のミューテックスの場合は、ガードとタイムアウトフラグの両方を保持した `PoisonError<(MutexGuard<T>, Bool)>` を返します。`core.sync.condvar` は `WaitTimeoutResult`（`WaitTimeoutResult.new(timed_out)`、`.timed_out() -> Bool`）および `CondvarNotifyGuard`（ドロップ時に `notify_one()` または `notify_all()` を呼び出す RAII ガード）もエクスポートします。

インタープリタは 1 つのキューロックの下でシーケンス番号を比較し、待機側を登録します。空のアドレスへの起床は 0 を返します。ブロードキャストはそのアドレスに登録されたスレッドにのみ到達します。`Mutex.lock` または `Condvar.notify_one` を呼び出す `ThreadBuilder.spawn` コールバックは、インポートされたメソッドに対する同期プロパティの証拠をコンパイラが欠いているため拒否される場合があります。ネイティブ側のブロッキングも、ガードのクリーンアップおよびターゲットの futex 実装に依存します（ターゲットトリプル検査により macOS では Darwin の `__ulock_wait`/`__ulock_wake`、Linux では直接 `SYS_futex` を選択します）。[インタープリタのパーク実装](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [ネイティブ futex 実装](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` は
// 保護対象としたい任意の値を受け取ります。ライブラリに素の `Queue` はありません —
// 両端キューには `Deque` を使用します。
let (mu, cv) = producer_consumer_pair(Deque.new());
// プロデューサー
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// コンシューマー
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: 末尾ではなく先頭から取得
}
```

---

## `Barrier` — N スレッドのランデブー {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: 同期ごとに厳密に 1 つだけ true
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // 近似値
barrier.generation() -> Int               // 通過ごとにインクリメント
```

`Barrier` は再利用可能です — N 個すべてのスレッドが到達するたびに `generation` がインクリメントされ、バリアは次のバッチを受け入れるためにリセットされます。

### `Phaser` — 再利用・拡張・終了可能なバリア {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // 現在のフェーズを返す
phaser.arrive_and_await() -> Int          // 完了したばかりのフェーズを返す
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**パック状態エンコーディング**（`core/sync/barrier.vr` を参照）:

```
Bits 0-15:  parties（≤ 0xFFFF）
Bits 16-31: arrived（≤ 0xFFFF）
Bits 32-61: phase（30 ビット = 約 10.7 億フェーズ）
Bit  62:    terminated
Bit  63:    未使用（符号ビット — 以前はここに terminated を保持していたため、
            算術右シフトによってフェーズのデコードがサイレントに破壊されていた。
            現在このフラグはビット 62 に配置されている）
```

並行する `register` / `arrive_and_await` 下でのフェーズ進行では、`TERMINATED_BIT` を保持しなければならない CAS ループを使用します。これを失うと、次の到達時にフェイザーの終了状態がサイレントに解除されてしまいます。これは `arrive_and_deregister` の修正と同じデータ損失クラスの問題であり、どちらも [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr) で固定されています。

### `CountDownLatch` — 1回限りのカウントダウンバリア {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // Debug を実装
```

`wait_for_zero_timeout` はミューテックスの下で述語をループし、各反復で絶対単調デッドラインに対する残余時間 `remaining_ns` を再計算します。スプリアスウェイクアップではタイムアウトを報告するのではなく、述語を再チェックする必要があります。詳細は `core/sync/barrier.vr` の `CountDownLatch.wait_for_zero_timeout` を参照してください。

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
wg.destroy();                             // ハンドルテーブルスロットを明示的に解放
```

### Tier 0 インタープリタのハンドルテーブル {#tier-0-interpreter-handle-table}

インタープリタ（`crates/verum_vbc/src/interpreter/waitgroup.rs`）は `WaitGroup` を支えるスレッドセーフなハンドルテーブル（`__waitgroup_new_raw`、`__waitgroup_add_raw`、`__waitgroup_done_raw`、`__waitgroup_wait_raw`、`__waitgroup_try_wait_raw`、`__waitgroup_destroy_raw`）を提供します。ハンドルテーブルは `new()` ごとに単調増加する新しいハンドルを割り当て、`Mutex` 配下で各グループのカウンタを追跡し、すでに 0 になったカウンタに対する `done()` をアンダーフローさせる代わりにクランプします。

### 単一フィールド `WaitGroup` のメソッドディスパッチ {#single-field-record-add-intercept-removed}

単一フィールドレコードのアンボクシング下でも、`WaitGroup.add(delta)` は `WaitGroup` 自身のメソッド本体および `__waitgroup_add_raw` を通じてディスパッチされ、`Duration` の `Add.add` は標準ライブラリ本体と `time_duration_add` を通じて個別にディスパッチされます。

---

## `Send` と `Sync` {#send-and-sync}

`core.base.protocols` からインポートされ、`core.sync` によって再エクスポートされるマーカープロトコルです。`core/sync/mod.vr` は、プリミティブ型、`Text`、`Heap<T>`、`Shared<T>`、`List<T>`、`Map<K, V>`、`Set<T>`、`Mutex<T>`、`Maybe<T>`、`Result<T, E>`、`AtomicInt`、および `AtomicBool` に対して、適切な `T: Send` / `T: Send + Sync` 制約の下で実装を提供しています。非同期メッセージパッシングチャネルは `core.sync` ではなく [`core.async.channel`](/ja/docs/stdlib/async#channels)（`Sender<T>` および `Receiver<T>`）に配置されています。

```verum
type Send is protocol {};      // 値をスレッド間で転送可能
type Sync is protocol {};      // &T をスレッド間で共有可能
```

### 自動導出表 {#auto-derivation-table}

| 型 | `Send` の条件 | `Sync` の条件 |
|---|---|---|
| プリミティブ（`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`） | 常に | 常に |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send`（ロックが排他制御を保証） |
| `Maybe<T>` / `Result<T, E>` | メンバーがすべて `Send` | メンバーがすべて `Send + Sync` |
| `AtomicInt` / `AtomicBool` | 常に | 常に |

### オプトアウト {#opting-out}

```verum
// ジェネリック境界や条件付きプロトコル実装で Sync を除外する:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## プレリュード（Prelude） {#prelude}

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

厳選されたプレリュード、`core.sync` アンブレラ全体、またはサブモジュール専用の特定の型をインポートできます。

```verum
mount core.sync.prelude.*;                              // 主要な同期型と Send/Sync マーカー
mount core.sync.*;                                      // アンブレラの再エクスポート
mount core.sync.once.OnceLock;                          // サブモジュール専用（core.sync アンブレラには含まれない）
mount core.sync.atomic.{SpinLock, FutexLock};           // サブモジュール専用の低レベルロック
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## 相互参照 {#cross-references}

- **[base → Cell/RefCell](/ja/docs/stdlib/base)** — スレッドセーフではない等価型（ロックなしでの可変操作）。
- **[async](/ja/docs/stdlib/async)** — 非同期対応ロックを支えるエグゼキュータ。
- **[intrinsics](/ja/docs/stdlib/intrinsics)** — `atomic_load_*`、`atomic_store_*`、`atomic_cas_*`、`atomic_fetch_*`、`fence`、`futex_wait`、`futex_wake`、`spinlock_*`。
- **[runtime](/ja/docs/stdlib/runtime)** — グローバルランタイムコンテキストのブートストラップ（`Once` を使用）。
