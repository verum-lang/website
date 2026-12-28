---
sidebar_position: 35
title: "テストレシピ集"
description: "Verum ドキュメント: テストレシピ集。"
locale: "ja"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/ja/docs/cookbook/testing-recipes"
---

# テストレシピ集 {#testing-recipes}

最もよく登場するテストパターン向けの、コピー＆ペーストしてすぐ使える短いスニペット集です。より詳しい解説については **[ガイド → テストのベストプラクティス](/ja/docs/guides/testing-best-practices)** を参照してください。

## クイックスタート {#quick-start}

Verum 組み込みの `assert`、`assert_eq`、`assert_ne` 関数（`!` マクロ接尾辞なし）を使って、エンコード／デコードのラウンドトリップ不変条件を検証します：

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## 属性とアサーションのチートシート {#testing-cheat-sheet}

| 構文・属性 | 目的 |
|---|---|
| `@test` | `tests/*.vr` 配下で検出される単体テストまたは統合テスト |
| `@test_case(a, b, expected)` | パラメータ化されたテーブル駆動テストの 1 行 |
| `@property` | ランダム化プロパティテスト（デフォルト `256` ケース＋シュリンキング） |
| `@should_panic` / `@ignore("reason")` | パニック発生の検証 / 一時的にピン留めされたテスト |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | 組み込みアサーション（`!` 接尾辞なし） |
| `assert_approx_eq(left, right, eps)` | 位置引数による浮動小数点数の許容誤差アサーション |

## ラウンドトリップ特性（エンコード → デコード = 恒等） {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

JSON、BSON、Protobuf、独自のバイナリ形式など、あらゆるシリアライザに対して使用してください。テストハーネスが負数、MAX、MIN、各種エッジケースを自動的に投入してくれます。

## 代数法則 {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

代数的恒等式は世界で最も低コストなプロパティテストであり、リファクタリングによるリグレッションを即座に検出します。

## 参照モデルとの差分テスト {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // 標準ライブラリ — 信頼できる参照実装（インプレースソート）
    assert_eq(mine, expected);
}
```

低速だが明快な参照実装に対してコードをテストします。差異があればそれがバグであり、このプロパティは入力空間全体をカバーします。

## 有界な篩駆動入力 {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

ジェネレータは篩を読み取り、`[0, 8192]` の範囲内に収まる値を生成します。シュリンカ（shrinker）も同様にその境界を尊重します。`gen_len_in_range(...)` のようなヘルパーは不要です。

## 冪等性 {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

ケースフォールディング、URL 正規化、JSON 正規化、AST 簡約など、正規形に収束すべきあらゆる処理に有効です。

## 逆関数のペア {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — AST 経由のラウンドトリップ
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

`f` と `f_inv` があるときはいつでも、`f_inv(f(x)) == x`（または `f(f_inv(y)) == y`）という性質で手軽にカバレッジを得られます。

## タイムアウト付き非同期テスト {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

テストランナーは `async fn` を自動的に処理します。マニフェスト設定の `[test].timeout_secs` が外側のガードレールとして機能します。

## モック化されたコンテキスト（DI） {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

`provide Ctx = value { ... }` ブロックがモックのスコープを区切り、ブロックを抜けると本番用の配線が復元されます。本番コードで `using [X]` と宣言されているものはすべてテストで注入可能です。

## パニック経路のテスト {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // 同じテスト内で逆の極性も検証する: 合法的な引き出しは捕捉されてはならない。
    // 片側だけのチェックでは、常に `Err` を返す `catch_unwind` に対しても通ってしまう。
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` は `Result<T, PanicInfo>` を返します（`Result<T, Text>` ではありません）。これにより、捕捉された `PanicInfo` を検査して、パニックするパスとパニックしないパスの両方を検証できます。パニックが発生したことだけを確認すればよい単純な `Unit` を返すアサーションには、`core.base.panic.assert_panics(f)` が直接 `catch_unwind(f)` に委譲し、`f` が正常に戻った場合に失敗します。

:::caution{title="パニック捕捉における 2 つの落とし穴"}
**ランタイムトラップはパニックではありません。** `catch_unwind(|| { let _ = 10 / 0; })` は `Err` を返しません — ゼロ除算は巻き戻し（unwind）が始まる前に `Division by zero` でアボートします。捕捉可能なのは明示的な `panic(…)`（および `assert` や `unreachable` を含む、それを基盤に作られたアサーションヘルパー）だけです。

**文で終わるクロージャ本体。** ジェネリックな `catch_unwind<T, F: fn() -> T>` では、本体がセミコロンで終わるクロージャ（`|| { something_bad(); }`）は `T = Unit` の推論に失敗する場合があります。ブロックの末尾に明示的に `()` を置くか、`|| something_bad()` のように式として本体を書いてください。
:::

## パラメータ化リグレッションテスト {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // 過去の Unicode バグ
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

バグが見つかるたびに行を追加してください。`[6]` が過去の記録になります。

## 標準出力によるスナップショット {#snapshot-via-stdout}

レンダリングされた出力をキャプチャし、リポジトリにチェックインされたゴールデンファイルと差分比較します。エラーフォーマッタ、コード生成、プリティプリンタ、CLI ヘルプ画面など、「*この正確なテキストを生成する*」ことが契約であるコードに有用です。

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

出力を意図的に変更したときはゴールデンファイルを更新します：
`file.write(&"tests/fixtures/greeting.golden", &actual)`。

## 不安定なテストの隔離 {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* ネットワーク呼び出し */ }
```

```bash
verum test                          # スキップする
verum test --include-ignored        # 手動で実行する
verum test --ignored                # 不安定／スキップ対象のテストのみを実行する
```

不安定なテスト（flaky test）を削除してはいけません — 何かがおかしいことを知らせる唯一のシグナルだからです。マークを付けておき、あとで修正してください。

## CI でのベンチマーク回帰チェック {#bench-regression-check-in-ci}

```bash
# 変更前: 現在の数値を記録する（target/bench/main.json を書き出す）
verum bench --aot --save-baseline main

# 変更後: 有意性チェック付きの比較表を表示する
verum bench --aot --baseline main --noise-threshold 5.0

# target/bench/main.json に対する CI ゲート用の機械可読 JSON（verum-bench/v1）
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

性能回帰（Regression）＝ 中央値がしきい値を超えて遅くなり、かつ 95% 信頼区間（CI）が重ならない場合。両方の条件が同時に成り立つ必要があります。

## 関連項目 {#see-also}

- **[ガイド → テストのベストプラクティス](/ja/docs/guides/testing-best-practices)** — 設計ルールとアンチパターン。
- **[チュートリアル → テストウォークスルー](/ja/docs/tutorials/testing-walkthrough)** — 開発者向けの一連のワークフロー。
- **[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** — ジェネレータとシュリンカのリファレンス。
- **[クックブック → リフレクション対応の述語](/ja/docs/cookbook/logic-functions)** — PBT と不変条件に対する証明の使い分け。
