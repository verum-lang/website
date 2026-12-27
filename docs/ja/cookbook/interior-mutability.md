---
title: 内部可変性
description: 不変参照を通じたミューテーション — Cell、RefCell、OnceCell、LazyCell、アトミック型、Mutex、RwLock、OnceLock。
locale: "ja"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "9e990ef99d57eeb6"
slug: "/ja/docs/cookbook/interior-mutability"
---

# 内部可変性 {#interior-mutability}

キャッシュ、遅延初期化、参照カウント、メモ化、あるいは時折発生するミュータブルな共有状態など、`&T` を通じて値を変更したい場合があります。Verum にはあらゆるシナリオに対応するセルが用意されています。

経験則は**「通常の所有権を優先し、不可能な場合にのみセルを使う」**ことです。内部可変性は通常の不変性ルールに対するオプトインの抜け道であり、使用するたびに認知的コストと実行時コストが加わります。

## クイックスタート {#quick-start}

ロックフリーなカウンタ用の `AtomicInt`、排他制御された更新用の `Mutex<T>`、および 1 度だけ書き込まれる設定用の `OnceLock<T>` を組み合わせて、`&self` を通じて共有状態を変更します：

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

## 判断マトリクス {#decision-matrix}

| セル型                       | Sync? | 使いどころ                                                       |
|------------------------------|-------|------------------------------------------------------------------|
| `Cell<T>`                    | No    | `T: Clone`、シングルスレッド、値の置き換え。                     |
| `RefCell<T>`                 | No    | シングルスレッド、実行時チェック付きの借用。                     |
| `OnceCell<T>`                | No    | シングルスレッド、**1 度だけ書き込み**。                         |
| `LazyCell<T>`                | No    | シングルスレッド、初回アクセス時に初期化。                       |
| `AtomicInt`、`AtomicU64`、…  | Yes   | マルチスレッド、プリミティブ型のスカラーまたは生ポインタ。       |
| `Mutex<T>`                   | Yes   | マルチスレッド、任意の `T: Send`；同時に 1 つの保持者。          |
| `RwLock<T>`                  | Yes   | マルチスレッド、読み取り中心。                                   |
| `OnceLock<T>`                | Yes   | マルチスレッド、1 度だけ書き込み。                               |

## `Cell<T>` — 値の置き換え {#cell-value-replacement}

```verum
mount core.base.cell.Cell;

type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

`inc(&self)` が `&mut` ではなく共有参照を取っている点に注目してください。セル自身がオプトアウトの対象であるため、`Cell` の `get`、`set`、`replace`、`update`、および `swap` は `&self` を通じて動作します。

`Cell<T>` の操作では **`T` が `Clone` を実装している必要があります**（`.get()` はクローンされた値を返します）。`Default` 値をクローンせずにムーブアウトして変更したい場合は、`.take()`（セルの値を `T.default()` で置き換える）を使用し、`.set()` で元に戻してください：

```verum
let mut v: Text = cell.take();            // ムーブアウトし、"" を残す
process(&mut v);
cell.set(v);                              // 元に戻す
```

## `RefCell<T>` — 実行時借用チェック {#refcell-runtime-borrow-check}

```verum
mount core.base.cell.RefCell;

type Notes is { entries: RefCell<List<Text>> };

implement Notes {
    public fn new() -> Notes { Notes { entries: RefCell.new(List.new()) } }

    public fn add(&self, note: Text) {
        self.entries.borrow_mut().push(note);     // 同時借用でパニック
    }
    public fn count(&self) -> Int {
        self.entries.borrow().len()
    }
    public fn snapshot(&self) -> List<Text> {
        self.entries.borrow().clone()
    }
}
```

`RefCell` は実行時に**「1 つの `borrow_mut` または複数の `borrow`」**というルールを強制します。違反するとパニックします。借用のスコープは小さく保ち、必要に応じて明示的にドロップしてください：

```verum
let mut r = cell.borrow_mut();
// ... r を更新 ...
drop(r);
// ... 次の借用が合法になる ...
```

パニックしない代替手段もあります：

```verum
match notes.entries.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(note); }
    Result.Err(_)    => log("contended"),
}
```

## `OnceCell<T>` — 1 度だけの初期化 {#oncecell-initialise-once}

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

`.get_or_init(|| ...)` は冪等です。初期化クロージャは最大 1 回だけ実行され、結果がキャッシュされ、メソッドは値渡しで `T` を返します（`T: Clone` が必要です）。スレッドセーフなグローバル変数や失敗し得る初期化には `OnceLock<T>`（`core.sync.once`）を使用してください。

### `OnceCell` の操作 {#oncecell-operations}

- `.set(v)` — 未初期化なら値を設定し、`Result.Ok(())` を返します。すでに設定済みの場合は `Result.Err(v)` を返します。
- `.get()` — `Maybe<T>` を返します（初期化済みの場合はクローンします；`T: Clone`）。
- `.get_or_init(|| compute())` — 空なら初期化し、値渡しで `T` を返します（`T: Clone`）。
- `.take()` — `Maybe<T>` を取り出し、セルを空の状態にリセットします（`T: Clone`）。

`OnceCell` は `get_or_try_init` を提供しません。初期化が失敗し得る場合で `Result<&T, E>` が必要なときは、`core.sync.once.OnceLock.get_or_try_init` を使用してください。

## `LazyCell<T>` — 遅延評価 + キャッシュ {#lazycell-lazy-cached}

```verum
mount core.base.cell.LazyCell;

type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }

    // 値渡しのクローン（Data: Clone が必要）:
    public fn get(&self) -> Data { self.data.force() }

    // Deref を介した参照借用（Clone 不要）:
    public fn as_ref(&self) -> &Data { &*self.data }
}
```

`OnceCell.get_or_init` と似ていますが、初期化処理がセル自体に組み込まれています。`force()` は値渡しで `T` を返します（`T: Clone`）。参照外し（`*cell` / `&*cell`）は初回アクセス時に評価を強制し、`Clone` を必要とせずにその場で `&T` を借用します。

## スレッドセーフな等価物（`core.sync`） {#thread-safe-equivalents-core-sync}

```verum
mount core.base.memory.Shared;
mount core.sync.{AtomicU64, MemoryOrdering, Mutex, RwLock};
mount core.sync.once.OnceLock;

// シングルスレッド Cell<UInt64>  →  マルチスレッド AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// シングルスレッド RefCell<T>    →  マルチスレッド Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// シングルスレッド OnceCell<T>   →  マルチスレッド OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg: &Config = CONFIG.get_or_init(|| load_config());

// 読み取り中心の共有状態         →  RwLock<T>
let cache = Shared.new(RwLock.new(Map<Text, Value>.new()));
```

API の形状は意図的に揃えられており、`core.base.cell` の型を対応する `core.sync` の型に置き換えることで、シングルスレッドからマルチスレッドへ移行できます。

## アトミック型 {#atomics}

プリミティブサイズのアトミック操作は `core.sync.atomic` の型群を通じて行います：

```verum
mount core.sync.atomic.{
    AtomicInt,     // 64 ビット符号付き Int
    AtomicU8,      // 8 ビット符号なし Byte
    AtomicU16,     // 16 ビット符号なし UInt16
    AtomicU32,     // 32 ビット符号なし UInt32
    AtomicU64,     // 64 ビット符号なし UInt64
    AtomicBool,    // Bool
    AtomicPtr,     // 生ポインタ (&unsafe T)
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

メモリオーダリング（`Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst`）は C++ モデルに従います。どのオーダリングが必要か判断に迷う場合は、保守的な選択である `SeqCst` を使用してください。

## `Mutex<T>` — 単一保持者、複数コンシューマ {#mutex-single-holder-multi-consumer}

```verum
mount core.base.memory.Shared;
mount core.sync.Mutex;

let cache = Shared.new(Mutex.new(Map<Text, Int>.new()));

fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.get().lock().unwrap();
    guard.insert(key, value);
}                                           // ガードがドロップされ、ロックが解放される
```

`core.sync.Mutex` は**同期的で OS futex に裏付けられたロック**です。`lock()` はロックが利用可能になるまで呼び出しスレッドをブロックし、`LockResult<MutexGuard<T>>`（`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`）を返します。ノンブロッキングで試行するには `try_lock()` を使用してください。クリティカルセクションは短く保ち、`.await` ポイントを跨いで `MutexGuard` を決して保持しないでください。非同期処理を跨いでロック状態を維持する必要がある状態については、チャネル上のアクターを使用してください（[タスク間での状態の共有](/ja/docs/cookbook/shared-state)を参照）。

### ポイズニング {#poisoning}

`Mutex` は助言的なポイズンフラグを保持しています。`mutex.poison()` を呼び出すとロックがポイズン状態としてマークされ、`mutex.clear_poison()` が呼ばれるまで以降の `lock()` および `try_lock()` 呼び出しは `Result.Err(PoisonError)`（`.into_inner()`、`.get_ref()`、または `.get_mut()` 経由でガードを保持）を返します。`MutexGuard.drop` はパニック巻き戻し時に自動的にポイズン状態にはしません。パニックや操作の中断を行う前に不整合な状態を検出した呼び出し元は、明示的に `mutex.poison()` を呼び出す必要があります。

## `RwLock<T>` — 複数リーダー、単一ライター {#rwlock-many-readers-one-writer}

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

`Mutex.lock()` と同様に、`RwLock.read()` と `RwLock.write()` は同期メソッドであり、それぞれ `LockResult<RwLockReadGuard<T>>` と `LockResult<RwLockWriteGuard<T>>` を返します。複数の読み取りガードは共存できますが、書き込みガードは排他的です。`core.sync.RwLock` はライター優先の公平性（writer-preference fairness）を採用しているため、ライターが待機列にある間、後続のリーダーは譲ります。

## 値全体のスワップ — 読み取り中心の状態 {#swapping-whole-values-read-heavy-state}

:::caution{title="AtomicArc<T> は存在しません"}
`core.sync.atomic` が提供しているのは `AtomicBool`、`AtomicInt`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64`、および `AtomicPtr<T>` といったスカラーセルと生ポインタのみです。アトミックにスワップ可能な共有ポインタは存在しないため、値全体に対するウェイトフリーなリーダーパスはありません。
:::

ライブラリが提供しているのは `RwLock<Shared<T>>` です。リーダー同士は共有し、ライターはハンドルを置き換え、古い値はそれを指す `Shared<T>` を保持しているリーダーが存在する限り生存し続けます。

```verum
mount core.base.memory.Shared;
mount core.sync.RwLock;

let config = RwLock.new(Shared.new(Config.default()));

// リーダー — 共有され低コストだが、ウェイトフリーではない:
{
    let snapshot = config.read().unwrap().clone(); // Config ではなく Shared ハンドルをクローン
    process(&snapshot);
}

// ライター — 低頻度でハンドル全体を置き換える:
let fresh = load_config();
*config.write().unwrap() = Shared.new(fresh);
```

読み取りガードの内側で `Shared` をクローンし、即座にガードをドロップするのがポイントです。そうすることで `process` 内の処理がロックの外側で実行され、遅いリーダーがライターをブロックしなくなります。

## 落とし穴 {#pitfalls}

### `RefCell` での 2 重の `borrow_mut` {#two-borrowmut-on-refcell}

```verum
let r = cell.borrow_mut();
let q = cell.borrow_mut();       // パニック — 2 つ目の可変借用
```

借用のスコープを小さく保ち、次の `borrow_mut` の前に終了させてください（`drop(r);`）。あるいは、ネストしたミューテーション自体をなくすように構造を見直してください。

### `.await` を跨いだ `Mutex` ガードの保持 {#holding-a-mutex-guard-across-await}

```verum
// やってはいけない例 — 非同期サスペンドポイントを跨いで同期 OS ロックを保持している
let mut guard = cache.get().lock().unwrap();
let value = fetch_value(&url).await?;
guard.insert(key, value);
```

これは I/O が完了するまで他のすべての呼び出し元を停止させてしまい、ワーカースレッドをデッドロックさせる恐れがあります。計算をロックの外側で行うように構成し直してください：

```verum
let value = fetch_value(&url).await?;
cache.get().lock().unwrap().insert(key, value);
```

### 大きな型や非 `Clone` 型に対する `Cell` {#cell-for-large-or-non-clone-types}

`Cell<T>` には `T: Clone` が必要であり、`.get()` は読み取りのたびに格納された値をクローンします。大きな構造体や `Clone` を実装しない型には、リーダーがクローンせずにその場で `&T` を借用できる `RefCell<T>` を優先して使用してください。

### `OnceLock` 初期化処理のパニックと `Err` 返却 {#oncelock-initialiser-panicking-vs-returning-err}

`OnceLock.get_or_init` に渡したクロージャがパニックすると、基盤の `Once` は `OnceState.Poisoned` に遷移し、以降の `get_or_init` 呼び出しは `"Once initializer panicked"` でパニックします。`OnceLock.take(&mut self)` を通じた排他的アクセスのみがセルを未初期化状態にリセットします。

初期化が回復可能な形で失敗し、後続の呼び出し元に再試行させたい場合は、`OnceLock.get_or_try_init(|| ...)` を使用して `Result.Err` を返してください。エラーを返すとセルは未初期化状態にリセットされるため、後続の呼び出し元が再試行できます。

## 関連項目 {#see-also}

- **[`stdlib/base`](/ja/docs/stdlib/base)** — `Cell`、`RefCell`、`OnceCell`、`LazyCell`。
- **[`stdlib/sync`](/ja/docs/stdlib/sync)** — スレッドセーフなプリミティブ。
- **[共有状態](/ja/docs/cookbook/shared-state)** — マルチタスク間での共有戦略。
- **[共有所有権](/ja/docs/cookbook/shared-ownership)** — `Shared`、`Weak`、`Heap`。
- **[language/memory-model](/ja/docs/language/memory-model)** — 内部可変性がオプトアウトする所有権モデルの基盤。
