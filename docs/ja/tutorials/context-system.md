---
sidebar_position: 9
title: コンテキストシステム (DI)
description: グローバル変数が絡み合った関数を、クリーンでテスト可能なコンテキスト駆動コードへリファクタリングします。
locale: "ja"
canonicalId: "tutorials/context-system"
canonicalSha256: "66f9366e1378a5fc"
slug: "/ja/docs/tutorials/context-system"
---

# チュートリアル: コンテキストシステム {#tutorial-context-system}

Verum のコンテキストシステムは、従来のグローバル状態、スレッドローカル変数、依存性注入フレームワークの寄せ集めを、**型付きで明示的、かつコンパイル時に検査される**仕組みに置き換えます。

このチュートリアルでは、「暗黙のグローバル変数」スタイルで書かれた関数を取り上げ、段階的にリファクタリングします。最後には、すべての依存関係がシグネチャに明記されたクリーンな関数と、モックフレームワークを一切必要としないテストを手に入れることができます。

**所要時間: 30 分。**

**前提条件:** [Hello, World](/ja/docs/getting-started/hello-world)。

## 出発点 — よくある混乱したコード {#the-starting-point-a-familiar-mess}

```verum
// 悪いコード — 説明用の例

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // 暗黙のグローバル変数:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order  = db.find_order(order_id).unwrap();
    let total  = order.items.iter().map(|i| i.price * i.quantity).sum();
    logger.info(f"order {order_id} total = {total}");
    total
}
```

問題点:

- **`static mut`** — 暗黙の状態であり、シグネチャから隠されており、テストを困難にします。
- **アクセスに `unsafe` が必要** — コンパイラは何が起きているのか把握できません。
- **`.unwrap()`** — グローバル変数が初期化されていなければ、実行時にパニックを起こします。
- **テストごとにグローバル状態のリセットが必要** — 各テストが状態を上書きして壊す恐れがあります。

これを修正しましょう。

## ステップ 1 — 依存関係を特定する {#step-1-identify-the-dependencies}

アプリケーションがそれぞれの具象実装を供給できるよう、`Logger` と `Database` をコンテキストプロトコルとして宣言します。

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

それぞれの宣言により、実装側にはメソッドの契約が与えられ、呼び出し側には `using` で要求するための名前が与えられます。`provide` の箇所では、渡された値が指定されたプロトコルを実装していることをコンパイラが検査します。

## ステップ 2 — シグネチャで依存関係を宣言する {#step-2-declare-the-dependencies-in-the-signature}

```verum
fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order  = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let total  = order.items.iter()
        .map(|i| i.price * i.quantity)
        .sum();
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

グローバル変数はありません。`unsafe` もありません。`.unwrap()` もありません。関数のシグネチャが、その関数が必要とするものをすべて正確に表すようになりました。

## ステップ 3 — コンテキストを実装する {#step-3-implement-the-contexts}

```verum
type ConsoleLogger is { prefix: Text };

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

type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        self.orders.lock().await.get(&id).cloned()
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        self.orders.lock().await.insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

2 つの具象実装です。一方はコンソールにログを出力し、もう一方は注文をメモリ上に保存します。ファイルロガー、syslog ハンドラ、あるいは `/dev/null` 向けに `Logger` を実装するのも同じように簡単です。

## ステップ 4 — エントリポイントで提供する {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase {
        orders: Shared.new(Mutex.new(Map.new())),
    };

    provide Logger = logger,
            Database = db {
        seed_test_data();
        match order_total(42) {
            Result.Ok(total)  => print(f"total: {total}"),
            Result.Err(e)     => print(f"error: {e}"),
        }
    }
}
```

`provide Context = value in { ... }` は、そのブロックのスコープ内にコンテキストを注入します。ブロック内部では、`using [Context]` を宣言するあらゆる関数が、提供された値を参照できます。

## ステップ 5 — モックフレームワーク不要のテスト {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        self.messages.lock().await.push(f"INFO: {msg}");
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

    let messages = log.messages.lock().await.clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains(&Text.from("computing total")));
}
```

`when(x).thenReturn(y)` も、`@MockBean` も、テストフィクスチャの継承地獄もありません。あるのは通常の値と `provide` だけです。

## ステップ 6 — 応用: 純粋性証明のための否定コンテキスト {#step-6-advanced-negative-contexts-for-purity-proofs}

純粋関数は、**使用を拒否するもの**を宣言できます。

```verum
using Pure = [!IO, !State<_>, !Random];

fn sum(xs: &List<Int>) -> Int using Pure {
    xs.iter().sum()
}
```

`sum` に対して `IO` を提供する呼び出し側はコンパイル時に拒否されます。これが、純粋性を独立した第 2 の型システムにすることなく Verum で「純粋なコード」を表現する方法です。つまり、純粋性とは単に「IO、State、Random が不在であること」を意味します。

## ステップ 7 — 応用: 条件付きコンテキスト {#step-7-advanced-conditional-contexts}

コンパイル時フラグによるオプトイン機能を実現できます。

```verum
fn fast_path(x: &Data)
    using [Database,
           Cache if cfg.enable_cache,
           Metrics if cfg.metrics]
{
    if cfg.enable_cache {
        if let Maybe.Some(v) = Cache.get(x.key) { return v; }
    }
    let result = Database.query(x);
    if cfg.metrics {
        Metrics.increment("db_hits");
    }
    result
}
```

`--features cache` を付けずにビルドすれば `Cache` の要件は消え、付けてビルドすれば呼び出し側が `Cache` を提供しなければならなくなります。

## ステップ 8 — コンテキストの識別性を選ぶ {#step-8-choose-context-identities}

1 回の操作で注文をプライマリデータベースとレプリカの両方に書き込む必要がある場合を考えてみましょう。それぞれの役割に独自のコンテキスト宣言を与え、操作のシグネチャでその両方を要求します。プロバイダ側は、各役割を異なるデータベースに接続できます。

依存関係のローカル名を選ぶには `Database as db` のようなエイリアスを使用します。同じ宣言に対する 2 つのエイリアスは、1 つのランタイムスロットを共有します。

## 学んだこと {#what-you-learned}

- **暗黙の状態を抽出**して型付きコンテキストにする方法。
- `using [...]` によって依存関係をシグネチャの一部にする方法。
- `provide` によって具象実装を注入する方法。
- 異なる値を渡すだけで**テストを極めて簡単にできる**コンテキストシステムの仕組み。
- 否定コンテキスト（`!IO`）による純粋性の表現方法。
- 条件付きコンテキスト（`X if cfg.flag`）によるフィーチャーフラグ連動 DI の実現方法。
- 独立した依存関係ごとに別々のコンテキスト宣言が必要になるケース。

## 次のステップ {#where-to-go-next}

- **[language/context-system](/ja/docs/language/context-system)** — 規範的リファレンス。
- **[language/capability-types](/ja/docs/language/capability-types)** — `Database with [Read]` による型レベルのケイパビリティ縮減。
- **[`stdlib/context`](/ja/docs/stdlib/context)** — `Provider`、`Scope`、`ContextError` 型。
- **[tutorials/async-pipeline](/ja/docs/tutorials/async-pipeline)** — 非同期境界を越えたコンテキスト伝播。
- **[tutorials/http-service](/ja/docs/tutorials/http-service)** — コンテキストファーストで構築された実践的なサービス。
