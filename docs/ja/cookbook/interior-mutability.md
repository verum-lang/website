---
title: 内部可変性
description: 不変参照を通じたミューテーション — Cell、RefCell、OnceCell、LazyCell、アトミック型、Mutex、RwLock、OnceLock。
locale: "ja"
canonicalId: "cookbook/interior-mutability"
canonicalSha256: "ce4c5acc7319096a"
slug: "/ja/docs/cookbook/interior-mutability"
---

# 内部可変性 {#interior-mutability}

キャッシュ、遅延初期化、参照カウント、メモ化、あるいは時折発生するミュータブルな共有状態など、`&T` を通じて値を変更したい場合があります。Verum にはあらゆるシナリオに対応するセルが用意されています。

基本方針は**「通常の所有権を優先し、不可能な場合にのみセルを使う」**ことです。内部可変性は通常の不変性ルールに対するオプトインの抜け道であり、使用するたびに認知的負荷と実行時コストが加わります。

## 判断マトリクス {#decision-matrix}

| セル型            | Sync? | 使いどころ                                                   |
|-------------------|-------|--------------------------------------------------------------|
| `Cell<T>`         | No    | `T: Copy`、シングルスレッド、単に値を入れ替えるだけの場合。  |
| `RefCell<T>`      | No    | シングルスレッド、実行時チェック付きの借用。                 |
| `OnceCell<T>`     | No    | シングルスレッド、**1 度だけ書き込み**。                     |
| `LazyCell<T>`     | No    | シングルスレッド、初回アクセス時に初期化。                   |
| `AtomicU64`, …    | Yes   | マルチスレッド、プリミティブ型。                             |
| `Mutex<T>`        | Yes   | マルチスレッド、任意の `T: Send`；同時に 1 つのライター。    |
| `RwLock<T>`       | Yes   | マルチスレッド、読み取り中心。                               |
| `OnceLock<T>`     | Yes   | マルチスレッド、1 度だけ書き込み。                           |
| `AtomicArc<T>`    | Yes   | マルチスレッド、値全体をアトミックにスワップ。               |

## `Cell<T>` — コピーによるスワップ {#cell-copy-swap}

```verum
type Counter is { n: Cell<Int> };

implement Counter {
    public fn new() -> Counter { Counter { n: Cell.new(0) } }

    public fn inc(&self) { self.n.set(self.n.get() + 1); }
    public fn get(&self) -> Int { self.n.get() }
}
```

`inc(&self)` が `&mut` ではなく共有参照を取っている点に注目してください。セル自身がオプトアウトの境界となるため、`Cell` の `set` / `get` は `&self` を通じて動作します。

`.get()` を使用するには **`T` が `Copy` を実装している必要があります**。`Clone` な型には、`.take()`（セルの値を `Default.default()` で置き換える）と書き戻しを組み合わせて使います：

```verum
let v: Text = cell.take();               // ムーブアウトし、"" を残す
process(&v);
cell.set(v);                              // 元に戻す
```

## `RefCell<T>` — 実行時借用チェック {#refcell-runtime-borrow-check}

```verum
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
let r = cell.borrow_mut();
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
static LOG_LEVEL: OnceCell<LogLevel> = OnceCell.new();

fn log_level() -> LogLevel {
    *LOG_LEVEL.get_or_init(|| {
        env.var("LOG_LEVEL")
            .and_then(|s| LogLevel.parse(&s).ok())
            .unwrap_or(LogLevel.Info)
    })
}
```

`.get_or_init(|| ...)` は冪等です。初期化クロージャは最大 1 回だけ実行され、結果がキャッシュされます。

### `.set()` と `.get_or_init()` {#set-vs-getorinit}

- `.set(v)` — 未初期化なら値を設定し、そうでなければ `Err(v)` を返します。
- `.get_or_init(|| compute())` — 必要なら初期化し、`&T` を返します。
- `.get_or_try_init(|| compute_result())` — 同上ですが、`Result<T, E>` を扱う版です。

## `LazyCell<T>` — 遅延評価 + キャッシュ {#lazycell-lazy-cached}

```verum
type Config is { data: LazyCell<Data> };

implement Config {
    public fn new() -> Config {
        Config { data: LazyCell.new(|| load_config_from_disk()) }
    }
    public fn get(&self) -> &Data { self.data.force() }
}
```

`OnceCell.get_or_init` と似ていますが、初期化ロジックがセル自体に組み込まれています。一度も使われない可能性のある高コストな計算に適しています。

## スレッドセーフな等価物（`core.sync`） {#thread-safe-equivalents-core-sync}

```verum
// シングルスレッド Cell<u64>   →   マルチスレッド AtomicU64
static HITS: AtomicU64 = AtomicU64.new(0);
HITS.fetch_add(1, MemoryOrdering.Relaxed);

// シングルスレッド RefCell<T>  →   マルチスレッド Mutex<T>
let state = Shared.new(Mutex.new(State.default()));

// シングルスレッド OnceCell<T> →   マルチスレッド OnceLock<T>
static CONFIG: OnceLock<Config> = OnceLock.new();
let cfg = CONFIG.get_or_init(|| load_config());

// 読み取り中心の共有状態       →   RwLock<T>
let cache = Shared.new(RwLock.new(Map.new()));
```

API の形状は意図的に揃えられており、型を置き換え（場合によっては `await` を追加する）だけでシングルスレッドからマルチスレッドへ移行できます。

## アトミック型 {#atomics}

プリミティブサイズのアトミック操作は `core.sync.atomic` の `AtomicT` 型群を通じて行います：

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

メモリオーダリング（`Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst`）は C++ モデルに従います。どのオーダリングが必要か判断に迷う場合は、保守的な選択である `SeqCst` を使用してください。

## `Mutex<T>` — 単一ライター、複数コンシューマ {#mutex-single-writer-multi-consumer}

```verum
let cache = Shared.new(Mutex.new(Map.new()));

async fn record(key: Text, value: Int, cache: &Shared<Mutex<Map<Text, Int>>>) {
    let mut guard = cache.lock().await;
    guard.insert(key, value);
}                                           // ガードがドロップされ、ロックが解放される
```

Verum では**ミューテックスはデフォルトで非同期**です。競合したロックを取得しようとすると、OS スレッドをブロックするのではなく現在のタスクを一時停止します。`.lock_blocking()` は非 async コード内でのみ（しかも慎重に検討した上で）使用してください。

### ポイズニング {#poisoning}

`Mutex` を保持したままタスクがパニックすると、そのミューテックスは**ポイズン状態（poisoned）**になります。以降の `lock()` 呼び出しは、依然としてアクセス可能（ただし破損している可能性がある）内部値を保持した `Err(PoisonError)` を返します。リカバリするかどうかはユーザー側で判断します。

## `RwLock<T>` — 複数リーダー、単一ライター {#rwlock-many-readers-one-writer}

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

具体的な値は `using` 句ではなく、コンテキストを供給する箇所（`provide Settings = Shared.new(RwLock.new(...));`）で指定します。`using` 句はコンテキストの名前（任意で `as` による別名指定）を列挙するだけで、その型を束縛しません。

`read()` は読み取り専用のガードを返し、複数同時に存在できます。`write()` は排他的なガードを返します。デフォルトのスケジューリングポリシーによってライターの飢餓状態（starvation）は防止されます。

## 値全体のスワップ — 読み取り中心の状態 {#swapping-whole-values-read-heavy-state}

:::caution{title="`AtomicArc<T>` は存在しません"}
`core/sync/atomic.vr` にあるのは `AtomicBool`、`AtomicInt`、`AtomicU8` … `AtomicU64`、および `AtomicPtr<T>` といったスカラーセルと生ポインタのみです。アトミックにスワップ可能な共有ポインタは存在しないため、値全体に対するウェイトフリーなリーダーパスはありません。
:::

ライブラリが提供しているのは `RwLock<Shared<T>>` です。リーダー同士は共有し、ライターはハンドルを置き換え、古い値はそれを指す `Shared<_>` を保持しているリーダーが存在する限り生存し続けます。

```verum
let config = RwLock.new(Shared.new(Config.default()));

// リーダー — 共有され低コストだが、ウェイトフリーではない：
{
    let snapshot = config.read().clone();     // Config ではなくハンドルをクローン
    process(&snapshot);
}

// ライター — 低頻度でハンドル全体を置き換える：
let fresh = Config.new();          // 上記のページで宣言したコンストラクタ
*config.write() = Shared.new(fresh);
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
let guard = cache.lock().await;
let resp = Http.get(&url).await?;     // IO を跨いで MUTEX を保持している
guard.insert(key, resp);
```

これは HTTP 通信が完了するまで他のすべての呼び出し元を停止させてしまいます。計算をロックの外側で行うように構成し直してください：

```verum
let resp = Http.get(&url).await?;
cache.lock().await.insert(key, resp);
```

### 非 `Copy`・非 `Clone` 型に対する `Cell` {#cell-for-non-copy-non-clone-types}

`Large: !Copy` な型に対する `Cell<Large>` は `.take() + 書き戻し` を強いるため扱いにくくなります。そのような型には `RefCell` を使う方が適切です。

### `OnceLock` 初期化処理のパニック {#oncelock-initialiser-panicking}

`OnceLock.get_or_init` に渡した初期化処理がパニックすると、セルは**未初期化のまま**になり、次の呼び出しで再試行されます。「永久に失敗した状態」にしたい場合は、`OnceLock.get_or_try_init(|| ...)` を使用して `Err` を処理してください。

## 関連項目 {#see-also}

- **[`stdlib/base`](/ja/docs/stdlib/base)** — `Cell`、`RefCell`、`OnceCell`、`LazyCell`。
- **[`stdlib/sync`](/ja/docs/stdlib/sync)** — スレッドセーフなプリミティブ。
- **[共有状態](/ja/docs/cookbook/shared-state)** — マルチタスク間での共有戦略。
- **[共有所有権](/ja/docs/cookbook/shared-ownership)** — `Shared`、`Rc`、`Weak`。
- **[language/memory-model](/ja/docs/language/memory-model)** — 内部可変性がオプトアウトする所有権モデルの基盤。
