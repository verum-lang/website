---
sidebar_position: 3
title: ベストプラクティス
description: 標準ライブラリと本番環境の Verum コードが収斂するパターン集。
locale: "ja"
canonicalId: "guides/best-practices"
canonicalSha256: "d214b10ea179bef4"
slug: "/ja/docs/guides/best-practices"
---

# ベストプラクティス {#best-practices}

経験豊富なユーザーが辿り着くイディオムと構成原則です。
簡潔で実践的な指針とその理由をまとめています。

## ドメインをモデル化し、次にデータをモデル化する {#model-your-domain-then-your-data}

Verum には篩型、直和型、レコード型、およびニュータイプ（newtype）があります。
新しいドメインを設計する際は、この順番で活用してください。

1. **篩型** で不変条件を表現します: `Port is Int { 1..=65535 }`、
   `NonEmpty<T> is List<T> { self.len() > 0 }`。
2. **直和型** で網羅的な処理が求められる選択肢を表現します:
   `type Outcome is Success(Data) | Failure(Reason)`。
3. **レコード型** で名前付きフィールドをまとめます: `type User is { id, name, email }`。
4. **ニュータイプ** で構造上同一のプリミティブ型を区別します:
   `type UserId is (Int) { self > 0 }`。

ニュータイプで済む場面で、生の `Int` や `Text` を安易に使わないでください。

## 不正な状態を表現不可能にする {#make-invalid-states-unrepresentable}

コンパイラが防げるのは、型として表現されたミスだけです。
実行時の防御的チェックを、型レベルの表現に置き換えてください。

```verum
// 弱い設計 — 呼び出し側が毎回チェックを覚えておかなければならない
fn process(user: User, is_authenticated: Bool) { ... }

// 強い設計 — 型そのものがチェック済みであることを保証する
fn process(user: AuthenticatedUser) { ... }
```

## 篩型を小さく保つ {#keep-refinements-small}

短く決定可能な述語なら SMT ソルバは数ミリ秒で処理できますが、
量化子や文字列操作、複数引数にまたがる参照を含む複雑な述語では数秒かかることがあります。
篩の条件が肥大化してきたら、名前付きの純粋なヘルパー述語を抽出してください。証明の断片が再利用され、ソルバが高速化します。

## `@verify(static)` から始め、効果のある箇所だけ引き上げる {#start-with-verify-static-upgrade-where-it-pays}

すべての関数には追加コストなしで静的検証が適用されます。
契約が実際の値について推論する必要がある関数には `@verify(formal)` を使ってください。
暗号処理、プロトコル不変条件、カーネルなど安全性が極めて重要な箇所には `@verify(thorough)` を使います。

## 構造化並行性を優先する {#prefer-structured-concurrency}

呼び出し元が返る前に完了すべき `spawn` はすべて `nursery` 内に配置します。
投げっぱなしのタスク（メトリクス送信や長時間稼働するループなど）は `Supervisor` の配下に置きます。
裸の `spawn` は、完了を気にする必要のないごく短命な処理に限定して使ってください。

## コンテキストを型シグネチャの一部にする {#make-contexts-part-of-the-type-signature}

関数が `Database` を使うなら、`using [Database]` と明記してください。
「グローバル設定」の背後に隠してはなりません。コンパイラは `spawn` や `.await` を跨いでこの宣言を伝播させます。テストではモックフレームワークを使わずに、モックを `provide` できます。

よく使うコンテキストの組は `using Name = [...]` でグループ化できます。

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## `&T` を優先し、次に `&checked T`、最後に `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **デフォルトは `&T` にします。** エスケープ解析によってほとんどの参照が昇格されます。
- **1.2〜1.7 ns のコストさえ問題になり**、チェックを省略できることをコンパイラに証明させたい場合にのみ、明示的に `&checked T` を指定します。
- **`&unsafe T` を使うのは** FFI やプリミティブ実装が必要な場合のみにし、必ず `// SAFETY: ...` コメントを添えてください。

## `Result<T, E>` を返し、`?` で伝播する {#return-result-propagate-with}

回復可能なエラーでパニックさせないでください。
不正な入力でパニックするライブラリは、`Result` を返すライブラリよりも合成が困難になります。

## ライブラリ境界には型付きエラーの直和型を使う {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

これにより呼び出し側は正確に `match` でき、下流のエラー変更によって呼び出し箇所の処理が壊れることも防げます。

## 番兵値の代わりに `Maybe` を活用する {#embrace-maybe-over-sentinel-values}

プレースホルダー値として `-1`、`""`、`List.new()` を使うよりも `Maybe.None` の方がはるかに明確です。
コンパイラが処理を強制するため、番兵値のように意味が風化することがありません。

## 関数を短く保ち、迷わず抽出する {#keep-functions-short-extract-ruthlessly}

Verum の情報量の多い型シグネチャは、長い関数を書きづらくします。
これは意図的な設計であり、小さく合成可能な単位へ分割する方向へ導きます。契約が自明な関数を目指し、その仕様を型システムに語らせてください。

## インデックスベースのループよりイテレータを優先する {#prefer-iterators-to-index-based-loops}

```verum
// 非推奨
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// 推奨
for x in xs.iter() {
    process(x);
}
```

イテレータは合成しやすく、境界チェックが安全で、リファクタリングなしに並列版や遅延評価版へ切り替えられます。

## `@test` はテスト対象のコードの近くに書く {#write-test-near-the-code-under-test}

`@test` を付けた単体テストは、テスト対象のコードと同じファイル（または同じ場所の `_test.vr`）に置きます。
結合テストは `tests/` に配置します。テスト専用コードを `@cfg(test)` ゲートなしでメインソースに溜め込まないでください。

```verum
public fn parse_date(s: &Text) -> Result<Date, ParseError> { ... }

@cfg(test)
module tests {
    @test fn parses_iso_8601() { ... }
    @test fn rejects_invalid() { ... }
}
```

## 代数的な性質にはプロパティテストを使う {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    assert_eq(xs.reversed().reversed(), xs);
}
```

Verum の VCS にはプロパティテストフレームワークが組み込まれています。
データ構造の不変条件、パーサの往復変換（ラウンドトリップ）、その他数学的恒等式が仕様となるあらゆる対象に活用してください。

## ベンチマークは計測対象のコードの隣に置く {#benchmarks-belong-next-to-the-code-they-measure}

```verum
@bench
fn bench_fibonacci_iter(b: &mut Bencher) {
    b.iter(|| fibonacci_iterative(30));
}
```

`verum bench` で実行します。ベンチマークは意味のある内容を保つようにし、計測対象がコンストラクタのコストそのものでない限り、コンストラクタ呼び出しだらけのコード同士を比較しないでください。

## ドキュメントは第一級の成果物 {#documentation-is-a-first-class-deliverable}

すべての `public` 要素に `///` コメントを記述してください。
シグネチャだけでは自明でない場合は、短い使用例を添えます。ドキュメント生成ツール（`verum doc`）がこれらを抽出し、参照しやすいサイトを生成します。

## cog の構成 {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # 公開 API の再エクスポート
│   ├── types.vr           # コア型定義
│   ├── parser.vr          # 1 ファイル 1 概念
│   ├── serde.vr
│   └── internal/          # 非公開ヘルパー
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## 命名の基準 — 優先順 {#naming-surface-in-order}

1. **名詞** — `User`、`Request`、`Connection`。
2. **形容詞** — `Sorted<T>`、`Validated`、`NonEmpty<T>`。
3. **動詞** — `process`、`validate`、`connect`。
4. **副詞**（まれ） — `eagerly_collect`、`lazily_map`。低コスト版と高コスト版の両方を残す価値がある場合にのみ使います。

## 過度なパラメータ化を避ける {#don-t-over-parameterise}

`Collection<Display + Hash + Ord>` を受け取るような関数は、おそらく責務が多すぎます。
多態性がコストに見合うようになるまでは具象型を優先してください。ジェネリクスは具体的な呼び出し元が 2 つ以上できてから導入します。

## プロファイリングしてから最適化する {#optimise-after-profiling}

`verum profile` と `verum bench` を判断の根拠にしてください。
計測前に手作業で最適化してはなりません。CBGR（ケイパビリティ付き世代参照）のエスケープ解析は非常に優秀であり、LLVM はさらに優秀です。両者の組み合わせは、手書きの「高速な」コードを凌駕することがよくあります。

## 関連項目 {#see-also}

- **[スタイルガイド](/ja/docs/guides/style-guide)** — より細かな記述規約。
- **[篩型パターン](/ja/docs/cookbook/refinements)**。
- **[Nursery](/ja/docs/cookbook/nursery)**。
