---
sidebar_position: 9
title: "コンテキストシステム (DI)"
description: "グローバル変数に依存した関数を、クリーンでテストしやすいコンテキスト駆動のコードへリファクタリングします。"
locale: "ja"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/ja/docs/tutorials/context-system"
---

# チュートリアル: コンテキストシステム {#tutorial-context-system}

Verum のコンテキストシステムは、暗黙的なグローバル状態、スレッドローカル変数、依存性注入 (DI) フレームワークを、**型付き・明示的・コンパイル時検査済み**の仕組みで置き換えます。

このチュートリアルでは、「暗黙のグローバル」スタイルで書かれた関数を段階的にリファクタリングします。最後には、必要な依存関係がすべてシグネチャに明記されたクリーンな関数と、モックフレームワークを一切使わないテストが手に入ります。

**所要時間: 30 分**

**前提条件:** [Hello, World](/ja/docs/getting-started/hello-world)。

## 出発点 — よくある煩雑なコード {#the-starting-point-a-familiar-mess}

```verum
// 悪い例 — 説明専用

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // 暗黙的なグローバル変数:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order = db.find_order(order_id).unwrap();
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    logger.info(f"order {order_id} total = {total}");
    total
}
```

問題点:

- **`static mut`** — 暗黙の状態であり、シグネチャから隠され、テストしにくい。
- **アクセスに `unsafe` が必要** — コンパイラは何が起きているか把握できない。
- **`.unwrap()`** — グローバルが初期化されていなければ実行時にパニックする。
- **テストにグローバルのリセットが必要** — 各テストが互いの状態を破壊しうる。

これを修正していきましょう。

## ステップ 1 — ドメイン型と依存関係を定義する {#step-1-define-the-domain-types-and-dependencies}

まず、アプリケーション全体で共有するドメインレコードとエラー型から始めます。

```verum
// src/lib.vr
@derive(Clone, Debug)
public type Item is {
    price:    Float,
    quantity: Int,
};

@derive(Clone, Debug)
public type Order is {
    id:    Int,
    items: List<Item>,
};

@derive(Debug)
public type DbError is ConnectionLost | WriteFailed(Text);

@derive(Debug)
public type Error is OrderNotFound(Int) | Database(DbError);
```

次に、アプリケーションから具体的な実装を供給できるよう、`Logger` と `Database` をコンテキストプロトコルとして宣言します（同等の構文である `context type Logger is protocol { ... };` も同一の意味を持ちます）。なお、`core.context.standard` には汎用的な `Logger` と `Database` コンテキストが用意されていますが、ここでは `Order` レコードに特化したドメイン固有のコンテキストプロトコルを定義します。

```verum
public context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

public context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

各宣言は、実装に対するメソッド契約を定めると同時に、呼び出し元が `using` で要求するための名前を与えます。`provide` 時点で、コンパイラは渡された値が対象のプロトコルを実装していることを検証します。

## ステップ 2 — シグネチャに依存関係を宣言する {#step-2-declare-the-dependencies-in-the-signature}

```verum
public fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

グローバル変数も、`unsafe` も、`.unwrap()` もありません。関数のシグネチャだけで、その関数が何を必要とするかのすべてがわかるようになりました。

## ステップ 3 — コンテキストを実装する {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` は同期的であり、`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>` を返します。内部の `Mutex` には `Shared.get()` を通じてアクセスします。

```verum
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

public type ConsoleLogger is { prefix: Text };

implement Logger for ConsoleLogger {
    fn info(&self, msg: Text) {
        print(f"[{self.prefix} INFO] {msg}");
    }
    fn warn(&self, msg: Text) {
        print(f"[{self.prefix} WARN] {msg}");
    }
    fn error(&self, msg: Text) {
        print(f"[{self.prefix} ERR] {msg}");
    }
}

public type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement MemoryDatabase {
    public fn seeded_with(orders: List<Order>) -> MemoryDatabase {
        let mut map: Map<Int, Order> = Map.new();
        for order in orders {
            map.insert(order.id, order);
        }
        MemoryDatabase { orders: Shared.new(Mutex.new(map)) }
    }
}

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        let guard = self.orders.get().lock().unwrap();
        match (*guard).get(&id) {
            Maybe.Some(order) => Maybe.Some(order.clone()),
            Maybe.None => Maybe.None,
        }
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        let mut guard = self.orders.get().lock().unwrap();
        (*guard).insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

コンソールへログ出力する実装と、メモリ上に注文を保持する実装の 2 つを用意しました。ファイルロガー、syslog ハンドラ、出力を破棄するシンクなどに対しても、まったく同じ要領で `Logger` を実装できます。

## ステップ 4 — エントリーポイントで提供する {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = logger,
            Database = db {
        match order_total(42) {
            Result.Ok(total) => print(f"total: {total}"),
            Result.Err(e)    => print(f"error: {e:?}"),
        }
    }
}
```

複数コンテキスト版の `provide A = x, B = y { ... }` は、カンマ区切りの束縛と必須のブロックを受け取ります。単一コンテキストであれば、`provide Logger = logger;`（囲んでいるブロックの末尾まで有効）、`provide Logger = logger { ... }`、または `provide Logger = logger in { ... }` のいずれでも記述できます。スコープ内では、`using [Context]` を宣言するすべての関数が、提供された値を解決します。

## ステップ 5 — モックフレームワーク不要のテスト {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Clone for TestLog {
    fn clone(&self) -> TestLog {
        TestLog { messages: self.messages.clone() }
    }
}

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        let mut guard = self.messages.get().lock().unwrap();
        (*guard).push(f"INFO: {msg}");
    }
    fn warn(&self, msg: Text) { }
    fn error(&self, msg: Text) { }
}

@test
fn test_order_total() {
    let log = TestLog { messages: Shared.new(Mutex.new(List.new())) };
    let db  = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = log.clone(),
            Database = db {
        let total = order_total(42).unwrap();
        assert_eq(total, 35.0);
    }

    let messages = (*log.messages.get().lock().unwrap()).clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains("computing total"));
}
```

`when(x).thenReturn(y)` も、`@MockBean` も、テストフィクスチャの継承階層も不要です。必要なのは普通の値と `provide` だけです。

## ステップ 6 — 応用: 純粋性証明のための否定コンテキスト {#step-6-advanced-negative-contexts-for-purity-proofs}

関数は `!` を使って、**宣言済みのどのコンテキストを使用しないか**を明示できます。

```verum
context IO {
    fn write(msg: Text);
}

fn sum(xs: &List<Int>) -> Int using [!IO] {
    let mut total = 0;
    let mut i = 0;
    while i < xs.len() {
        total = total + xs[i];
        i = i + 1;
    }
    total
}
```

もし `sum` が `using` 句に `IO` を含む関数を呼び出すと、コンパイラはそのコードを拒否します。除外する名前はすべてスコープ内で宣言されたコンテキストを参照している必要があり（未宣言の名前は `error<E605>: undefined context` で拒否されます）、タイプミスが黙って保証のように見えることはありません。なお、上記の `IO` はアプリケーション側で宣言されたコンテキストです。コンパイラが推論する計算プロパティ（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）は別個に追跡され、`using` には現れません。

## ステップ 7 — 応用: 条件付きコンテキスト {#step-7-advanced-conditional-contexts}

コンパイル時フラグによるオプトイン機能です。

```verum
type Data  is { key: Text };
type Value is { body: Text };

context protocol QueryStore {
    fn query(&self, x: &Data) -> Value;
}

context protocol Cache {
    fn get(&self, key: &Text) -> Maybe<Value>;
}

context protocol Metrics {
    fn increment(&self, name: &Text);
}

fn fast_path(x: &Data) -> Value
    using [QueryStore,
           Cache if cfg.cache,
           Metrics if cfg.metrics]
{
    if cfg.cache {
        if let Maybe.Some(v) = Cache.get(&x.key) { return v; }
    }
    let result = QueryStore.query(x);
    if cfg.metrics {
        Metrics.increment(&"db_hits");
    }
    result
}
```

`--features cache` なしでビルドすれば `Cache` の要件は消え、`--features cache` 付きでビルドすれば呼び出し元は `Cache` の提供を求められます。

## ステップ 8 — コンテキストの識別子を選ぶ {#step-8-choose-context-identities}

1 回の操作でプライマリデータベースとレプリカの両方に注文を書き込む必要があるとします。各ロールにそれぞれ独立したコンテキスト宣言を与え、操作のシグネチャで両方を要求してください。プロバイダ側は各ロールを別々のデータベースに接続できます。

依存関係のローカル名を選びたい場合は、`Database as db`（または `db: Database`）のようなエイリアスを使用します。同じ宣言に対する 2 つのエイリアスは 1 つのランタイムスロットを共有します。

## 学んだこと {#what-you-learned}

- **暗黙の状態を抽出し**、型付きコンテキストへ移行する方法。
- `using [...]` で依存関係をシグネチャの一部にする方法。
- `provide` で具体的な実装を注入する方法。
- 異なる値を提供するだけで**テストが簡潔になる**仕組み。
- 否定コンテキスト（`!IO`）で特定のコンテキストをコンパイル時に除外する方法。
- 条件付きコンテキスト（`X if cfg.flag`）でフィーチャーフラグ駆動の DI を実現する方法。
- 独立した依存関係に別々のコンテキスト宣言が必要となる場面。

## 次のステップ {#where-to-go-next}

- **[language/context-system](/ja/docs/language/context-system)** — 規範的リファレンス。
- **[language/capability-types](/ja/docs/language/capability-types)** — `Database with [Read]` による型レベルのケーパビリティ縮小。
- **[`stdlib/context`](/ja/docs/stdlib/context)** — `Provider`、`Scope`、`ContextError` の各型。
- **[tutorials/async-pipeline](/ja/docs/tutorials/async-pipeline)** — 非同期境界をまたぐコンテキスト伝播。
- **[tutorials/http-service](/ja/docs/tutorials/http-service)** — コンテキストファーストで構築する実践的なサービス。
