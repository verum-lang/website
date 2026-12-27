---
sidebar_position: 9
title: プロパティテスト
description: "Verum ドキュメント: プロパティテスト。"
locale: "ja"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/ja/docs/tooling/property-testing"
---

# プロパティベーステスト {#property-based-testing}

Verum はファーストクラスのプロパティベーステストを標準で備えています。関数に `@property` を付け、型付きパラメータを与えるだけで、テストハーネスがランダムな入力（デフォルトで 256 回、`[test].proptest_cases = 256`）を供給し、失敗時には統合シュリンク（integrated shrinking）を実行します。外部クレートも、`Arbitrary` のボイラープレートも不要です。さらに篩型がそのままジェネレータ仕様として機能するため、`Int{ it > 0 && it <= 100 }` は追加記述なしで範囲内の値として生成されます。

:::tip{title="このページのすべてのスニペットは verum check を通過します"}
このページの例は、`verum check` および `verum test` でサポートされている属性、ジェネレータ、アサーション（`@property`、`@property(runs = N, seed = 0x…)`、組み込みジェネレータ、篩駆動の `Int{…}` 境界、`core.base.panic` のアサーション）を使用しています。いずれの例も `tests/*.vr` にコピーしてそのまま実行できます。
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## クイックスタート {#quick-start}

`verum test` 配下のランダム化 `@property` テストへ昇格させる前に、
対合（involution）プロパティ（`reverse(reverse(xs)) == xs`）を `fn main()` 内で直接検証します：

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## 動作する例 {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

これらを実行すると次のようになります。

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

`ok (N.NNms)` の時間は N 回の反復すべてにわたる累積ウォールクロック時間（1 回あたりではありません）であり、通常の `@test` の表示と一致しています。

## プロパティの実行方法 {#how-a-property-is-run}

ハーネスは関数のパラメータ AST 型をリフレクションで調べ、パラメータごとにジェネレータを選択して、インプロセスで VBC（Verum バイトコード）インタプリタを駆動します。

```
@property discovered   →   read param types from AST
                       →   pick Generator per parameter
                       →   loop N times (default 256):
                             ├─  fresh SplitMix64 seed per iteration
                             ├─  sample each parameter independently
                             ├─  encode → VBC Value, call function
                             └─  catch Panic / AssertionFailed
                       →   on failure:
                             ├─  shrink (greedy, bounds-respecting)
                             ├─  print replay seed + minimal args
                             └─  record seed in target/test/pbt-regressions.json
```

プロパティテストは、`--aot` を指定した場合でも常に Tier 0 インタプリタ経由で実行されます。反復ごとの引数注入にはインプロセスでの `Value` 構築が必要であり、ネイティブバイナリでは反復ごとにプロセス全体を再起動しない限りこれを提供できないためです（そのようなオーバーヘッドは PBT に必要なベンチマーク品質の試行速度を損ないます）。

## サポートされる型（ジェネレータレジストリ） {#supported-types-generator-registry}

| 型 | ジェネレータ | エッジケースへのバイアス |
|------|-----------|----------------|
| `Bool` | 公正なコイントス | — |
| `Int`, `Int64`, `ISize` | 小さい絶対値に偏らせつつ指数的に外側へ広げる | 15% の確率で `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` |
| `Int8`, `Int16`, `Int32`（および `I8`, `I16`, `I32`） | 符号付きビット幅の正確な範囲にわたる一様分布 | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32`（および `U8`, `U16`, `U32`） | 符号なしビット幅の正確な範囲にわたる一様分布 | — |
| `UInt64`, `U64`, `USize`, `Nat` | 非負の符号付き 64 ビット範囲 `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }`（または `> 0`、`< N` など） | 境界内の一様分布 | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | 15% の確率で `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` |
| `Text` | 長さ ∈ `[0..32]`、80% ASCII 印字可能文字、20% 特殊文字（NUL、DEL、結合文字、CJK、絵文字、補助平面文字） | 空文字列が安価なシュリンク先になる |
| `Ordering` | `Less`、`Equal`、`Greater` の一様分布 | `Equal` 方向へシュリンク |
| `Unit` / `()` | ユニット値 `()` | — |
| `Maybe<T>` | `None` または `Some(gen(T))` | `Some(v)` を `None` 方向および内部値へシュリンク |
| `Result<T, E>` | `Ok(gen(T))` または `Err(gen(E))` | 内部ペイロードをシュリンク |
| `List<T>` | 長さ ∈ `[0..8]`、各要素は `gen(T)` から生成 | 要素の削除、長さの半減、要素のシュリンク |
| `(T1, T2, …)` | 各要素のジェネレータから構成されるタプル | 各位置を独立してシュリンク |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | `gen(T)` を包む透過ラッパー | 内部のシュリンク挙動を継承 |

このレジストリに含まれない型（ユーザー定義レコードやカスタム直和型など）は、構造フィールドを合成するのではなく警告をログ出力してユニット値 `()` にフォールバックします。

## 篩駆動ジェネレータ {#refinement-driven-generators}

Verum の篩型は、有効な値域を型レベルで記述します。PBT ハーネスはその述語を読み取り、追加のストラテジを記述することなく境界内の値のみを生成します。

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // すべての呼び出しで 1 ≤ x ≤ 100 が保証されます。例外はありません。
    assert(x * x >= 1);
}
```

内部では、`extract_bounds` が述語 AST を走査し、暗黙の `it` バインダに対する単純な整数比較をすべて収集します。認識される形式は次のとおりです。

| 形式 | 解釈 |
|------|----------------|
| `it == N` | 厳密等価 — ジェネレータは毎回 `N` を生成 |
| `it < N`, `it <= N` | 上界 |
| `it > N`, `it >= N` | 下界 |
| `N < it`, `N <= it`, `N > it`, `N >= it` | 上記の逆向き表現 |
| `P1 && P2 && …` | 上記の共通部分（積集合） |

これより複雑な形式（`it` 以外の束縛、関数呼び出し、シグマ型）は、その基底型に対する非有界ジェネレータへフォールバックします。これは意図された設計です。Verum の篩サーフェスは PBT ハーネスが有用に離散化できる範囲のスーパーセットであり、フォールバックによって予測可能な挙動が保たれます。

## 統合シュリンク（Hedgehog スタイル） {#integrated-shrinking-hedgehog-style}

プロパティが失敗すると、ハーネスは貪欲（greedy）なシュリンクを実行して最小の反例を探索します。生成された各値は自身のシュリンクレシピ（生成時に使われた境界を**含む**）を保持しているため、シュリンクが篩の定義域から逸脱することはありません。

- `Int { value, lo, hi }` は半減および近傍値によって `0` 方向へシュリンクしますが、`[lo, hi]` 外の候補はスキップします。
- `Text { value, max_len }` は `max_len` を尊重しつつ文字削除と長さ半減でシュリンクします。
- `Float(x)` は `0` 方向、`trunc(x)`、`x/2` の順にシュリンクします。
- `Bool(true)` は `false` へシュリンクし、`false` が最小値となります。
- `Ordering` は `Less` および `Greater` を `Equal` へシュリンクします。
- `Maybe<T>`、`Result<T, E>`、`List<T>`、およびタプルは構造的にシュリンクし（`None` やより短いリストを優先）、内部の値も再帰的にシュリンクします。

シュリンカは各入力位置を独立して走査し、候補を順に試して、依然として失敗する最初の候補を採用します。ある位置がそれ以上シュリンクできなくなったら、失敗したプロパティごとに固定された 500 回のシュリンク試行予算の範囲内で次の位置へ進みます。

病的な例 — 意図的に誤った恒等式を見てみましょう。

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // x != ∞ に対して常に偽
}
```

初回実行では次のように出力されます。

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

ハーネスは巨大な任意整数を、わずか 1 ステップのシュリンクでプロパティを破る最小値 `0` にまで縮小しました。

## 決定論的リプレイと回帰 DB {#deterministic-replay-the-regression-db}

失敗したすべてのシードは `target/test/pbt-regressions.json` に記録されます。

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

以降のすべての `verum test` 実行では、これらのシードが `pinned_seed = true, runs = 1` として**最初にリプレイ**されます。これにより 3 つの効果が得られます。

1. **百万回に一度の失敗が永続化される。** ランナーが不良シードを踏んだ最初の時点で、バグを修正するまでそのケースが永続的に組み込まれます。
2. **修正時に自動削除される。** リプレイされたシードが合格するようになったとき、それが捉えていたバグは解消されたことになります。該当エントリはその場で DB から削除されます。
3. **DB はそのままコミット可能。** ファイルは小さく人間が読める形式であり、リリース間でも安定したスキーマ（`schema: verum-pbt-regressions/v1`）を持ちます。

DB をコミットしておけば、新規クローン後の CI でもランダム生成の前に過去のすべての失敗シードが再実行されます — テストスイートが過去のバグを*記憶*している状態になります。

## `@property` 属性 {#the-property-attribute}

この属性は名前付き引数を受け取ります。

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| キー | 型 | デフォルト | 意味 |
|-----|------|---------|---------|
| `runs` | `Int` | `256` | 正の反復回数。その特定のプロパティに対する個別の上書き設定です（デフォルトは `[test].proptest_cases`）。 |
| `seed` | `Int` | ランダム | 実行を単一のシードに固定します。これを設定するとハーネスは 1 回だけ反復を実行するため、実質的にハードコードされた入力を持つ `@test` として動作します。CI での回帰固定に使用します。 |

通常の `@test` と同様にスキップするには、`@property` に `@ignore` を付けます。

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## レシピ集 {#recipes}

### エンコーダ・デコーダのラウンドトリップ {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### 可換性・結合性・単位元 {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### リファレンスモデルとの比較 {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // 標準ライブラリ — 信頼できる参照実装
    assert_eq(mine, ref_);
}
```

*「自分のコードをモデルに対してテストする」*スタイルは、単体テストが見逃すバグを捉えます — モデルが仕様を覆い、ジェネレータが入力空間を覆い、両者の乖離がバグとして検出されます。

### 有界データ {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

篩による境界付きジェネレータにより、有効なサイズ範囲のみを実行することが保証されます — 専用の `gen_len_in_range(0, 8192)` ヘルパーを用意する必要はありません。

## 設計根拠 {#design-rationale}

Verum の PBT 実装は、数十年にわたる先行研究から知見を取り入れています。

| フレームワーク | 取り入れた設計 |
|-----------|------------------|
| **QuickCheck** (Haskell, 2000) | 中核となる発想: プロパティ + ランダム入力 + シュリンク。 |
| **Hypothesis** (Python) | 回帰データベース、リプレイ優先セマンティクス、エッジケースバイアス、修正時の自動削除。 |
| **Hedgehog** (Haskell/F#) | 統合シュリンク — シュリンクを独立した `Shrink` 型クラスではなく生成値の一部とすることで、「シュリンカがジェネレータから乖離する」バグを根絶。 |
| **PropTest** (Rust) | ファイルベースの回帰 DB の規約、ノイズ閾値による回帰検出。 |
| **FastCheck** (JS) | 短い文字列によるリプレイ — `-Z test.property_seed=0x…` リプレイフラグ。 |

上記の各行は Verum ユーザーが*追加コストなしで*享受できる機能です。ジェネレータサブシステム、回帰 DB、および失敗リプレイの使い勝手は、後付けのライブラリではなく `verum test` に組み込まれています。

## 注意点 {#gotchas}

- **PBT ランナー内部ではインタプリタの 1 億命令上限が無効化されます。** 密な内部ループを実行するベンチマークやプロパティは、通常であれば Tier 0 の安全上限に引っかかります。CLI ランナーは `verum bench` と `@property` の実行の両方でこの上限を解除します。
- **`@property` は常にインタプリタを使用します。** CLI で `--aot` を指定しても変わりません。ネイティブバイナリは再起動なしでは反復ごとの引数注入を受け付けられないためです。同じファイル内に `@property` と `@test` を混在させても問題ありません — `@test` は通常どおり `--tier` に従います。
- **AST 上で可視な境界のみが有効です。** 名前付き定数 `N` を用いた `Int{ it > 0 && it <= N }` は、その定数がパース時にインライン化される場合に動作し、そうでない場合ハーネスは非有界にフォールバックします。`@property` で使用する篩にはインラインリテラルを推奨します。
- **シュリンクは貪欲法であり最適ではありません。** 非常に大きな入力木に対しては、貪欲探索が真の最小ケースより 2 ステップ手前の局所最適解で停止する場合があります。シュリンク予算は失敗したプロパティごとに 500 回の試行に固定されており、`verum test` はこれを上書きする CLI フラグを受け付けません。

## 関連項目 {#related}

- **[ツール → テスト](/ja/docs/tooling/testing)** — テスト全般のガイド。
- **[言語 → 篩型](/ja/docs/language/refinement-types)** — ジェネレータが読み取る型。
- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry)** — `@property` を含む全属性のセマンティクス。
- **[リファレンス → CLI コマンド](/ja/docs/reference/cli-commands)** — `verum test` の全フラグ。
