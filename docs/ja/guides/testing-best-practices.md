---
sidebar_position: 7
title: テストのベストプラクティス
description: "Verum ドキュメント: テストのベストプラクティス。"
locale: "ja"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/ja/docs/guides/testing-best-practices"
---

# テストのベストプラクティス {#testing-best-practices}

保守性が高く、高速で、*信頼できる* Verum テストスイートを書くための包括的なガイドです。ここでの推奨事項はすべてテストランナーに沿っており、コード例に含まれる属性・アサーション・CLI フラグはいずれも `verum test` および `verum bench` でサポートされています。

:::tip{title="verum テストランナーに準拠"}
以下に示すアサーション呼び出し、属性、および CLI フラグはすべて、`test.rs`、`property.rs`、`bench.rs` のランナー実装および `core/base/panic.vr` に対応しています。コンテキストに基づくモックでは、ユーザー定義のフェイク実装とともに標準の `provide` 束縛を使用します。
:::

ユーザー向けの機能面（コマンド、出力フォーマット、回帰 DB）については、**[ツールチェイン → テスト](/ja/docs/tooling/testing)** および **[ツールチェイン → プロパティテスト](/ja/docs/tooling/property-testing)** を参照してください。このページではそれらを*どう使いこなすか*を扱います。

## クイックスタート {#quick-start}

Verum 組み込みの `assert_eq` および `assert_ne` 関数を使い、ユニットチェックを決定的かつテーブル駆動に保ちます。

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## 要約（TL;DR） {#tl-dr}

1. 関数が型付きの入力を取る場合は、常に `@test` よりも `@property` をデフォルトにする — 篩に基づくジェネレータでカバレッジが無料で得られます。
2. 1 つのテストパスにつき 1 つのアサーションにする — ハーネスのテスト単位レポートでどのパスが失敗したか判別できます。
3. 遅いテストはコメントアウトするのではなく `@ignore("…")` で保留する — `--include-ignored` により実行可能な状態を保てます。
4. テーブル駆動テストには `@test_case` を使い、1 つのテスト内で `for` ループを回すのは避ける — `[N]` サフィックスで失敗行を正確に特定できます。
5. 浮動小数点数の比較には必ず `assert_approx_eq` を使う。例外はありません。
6. `target/test/pbt-regressions.json` をコミットする — 不安定な失敗（flake）を永続的な回帰テストに変え、CI が再発を防いでくれます。
7. デフォルトの実行ティアが AOT なのには理由があります。素早い開発ループには `--interp`、ユーザーに届けるビルドの検証には `--aot` を使い分けます。
8. CI では `--format junit`、人間が読むときは pretty/terse を使う。JSON は独自のダッシュボードを作りたいときに使います。

## 命名、レイアウト、スコープ {#naming-layout-scope}

### ファイルの配置 {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # プロダクションコード
├── tests/
│   ├── arith.vr         # 凝集した領域ごとに 1 つの .vr ファイル
│   ├── parser.vr
│   └── fixtures/        # ゴールデンファイル、スナップショット、JSON フィクスチャ
└── verum.toml
```

`verum test` は `tests/*.vr` を再帰的に探索します。各ファイルは独立してパース・コンパイルされます。ファイルのベース名がテスト出力のモジュールラベルになります: `tests/arith.vr` → `arith::test_name`。

### テストの命名 {#naming-tests}

テストランナーへの命令ではなく、*システムについての主張* として読める名前を付けます。

```verum
// 良い例 — 仕様の主張として読める
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// 避けるべき例 — 自明なことしか言っていない
@test fn test_list() { … }
@test fn check_thing() { … }
```

関連する主張は 1 つのファイルにまとめます。無関係なテストの海に埋もれた単一のテスト名は、後から見つけづらくなります。

### 1 ファイル 1 関心事 {#one-concern-per-file}

`tests/parser.vr` が 20 件前後を超え、互いに無関係な関心事（字句解析 + 構文解析 + AST 差分比較など）を含むようになったら分割してください。ランナーはファイル単位でコンパイルするため、ファイルが小さいほど編集時の反復が速くなります。

## アサーション — 適切なものを選ぶ {#assertions-pick-the-right-one}

| 状況 | アサーション |
|-----------|-----------|
| ブール述語 | `assert(cond, "msg")` |
| `Eq` 型同士の等価性 | `assert_eq(left, right)` |
| 非等価性 | `assert_ne(a, b)` |
| 浮動小数点数の比較 | `assert_approx_eq(a, b, tol)` |
| 範囲チェック | `assert_between(v, lo, hi)` |
| リストの昇順チェック | `assert_is_sorted(&xs)` |
| 要素の包含チェック | `assert_contains(&xs, &needle)` |
| パニックの期待 | `catch_unwind(\|\| risky())`（`core.base.panic` より） |
| Optional/Result の成功 | `assert_some(opt)`, `assert_ok(res)` |
| Optional/Result の失敗 | `assert_none`, `assert_err` |

`assert_eq` や `assert_ne` に第 3 引数として文字列リテラルを渡すと、そのテスト固有の失敗メッセージを出力できます。

### 浮動小数点数の比較 — 絶対に書いてはいけないバグ {#float-comparison-the-one-bug-to-never-write}

```verum
// 誤り。IEEE 754 では 0.1 + 0.2 != 0.3。実際の CPU 上でこのテストは失敗します。
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// 正解。
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

デフォルトの許容誤差は `1e-9` です。演算の期待誤差に応じてテストごとに厳しくしたり緩めたりしてください。

### カスタムメッセージ — 何が失敗したかではなく何が問題かを伝える {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// ノイズ — X != Y であることはアサーションマクロがすでに教えてくれる
assert_eq(a, b, "values not equal");

// シグナル — なぜ起きたのかの手がかりがわかる
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` と `@property` の使い分け — デシジョンツリー {#test-vs-property-a-decision-tree}

```
その関数は PBT ジェネレータに対応した型付きパラメータ
（Bool, Int, 篩付き Int, Float, Text, Maybe, Result, List, Ordering, タプル）を取るか？
├── はい
│   ├── 性質は「ドメイン X のすべての入力に対して P が成り立つ」か？ →  @property
│   ├── 特定の数ケースだけか？                                      →  @test_case（パラメータ化）
│   └── 手動で選んだ 1 ケースだけか？                               →  @test
└── いいえ（状態変更、IO 依存、非同期、PBT 未対応のカスタム型）
    └── @test
```

**例:**

```verum
// すべての整数に対する主張 — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// 手動で選んだコーナーケース — @test_case はスカラーリテラル（Int, Float, Bool, Text）を取る
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 は Int.MIN にラップする
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// 状態変更を伴い、引数なし — 通常の @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## プロパティテスト — シュリンクを意識した設計 {#property-tests-designing-for-shrinking}

ハーネスはすべての反例を最小形へとシュリンク（縮小）します。有益なシュリンク結果を得るには、**より小さな失敗入力もまた有効な入力になるように**プロパティを記述してください。

```verum
// 良い例 — すべての Int が有効な入力なので、自由にシュリンクできる。
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// 悪い例 — 非空リストに対してしか性質を検査しない。早期リターンのせいで
// シュリンカが xs を [] へ縮小できず、最小の失敗例ではなく
// 乱数生成器がたまたま引いた長さのリストで止まってしまう。
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// 良い例 — 先頭要素と残りのテールを別々に受け取って非空リストを構成する。
// こうすると生成されるすべての入力が有効になり、`tail` も [] へ自由にシュリンクできる。
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

迷ったときは `verum test --filter your_prop` を 2 回実行し、回帰 DB に記録されたシードを確認してください。何度失敗しても同じ最小値へシュリンクするなら、そのプロパティは適切に設計されています。

### `runs` と `seed` の選択 {#picking-runs-and-seed}

```verum
// デフォルト — `[test].proptest_cases` を実行します（デフォルトは 256）。
@property fn fast(x: Int) { … }
```

テストケース数と決定的なリプレイ用シードは `verum.toml`（`[test].proptest_cases` および `[test].property_seed = "0x..."`）で設定するか、CLI オプション（`-Z test.proptest_cases=10000`、`-Z test.property_seed=0xDEADBEEFCAFEBABE`）で上書きします。（`@property(runs = ...)` や `@property(seed = ...)` のようなテスト単位の名前付き引数は現在属性引数ハンドラによってパースされず、実行時に無視されます。）

## `@test_case` — 正しいテーブル駆動テストの書き方 {#testcase-table-driven-tests-done-right}

各 `@test_case` 指定はそれぞれ `name[N]` という 1 つのテストを生成します。ランナーは各ケースを独立して報告するため、失敗は正確な行を指し示します。

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // Unicode — バイト数ではなく文字数を数える
@test_case("a\u{0301}", 2)      // 合成文字: a + 結合アクセント記号
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

出力:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← 合成文字の行
```

**アンチパターン: 1 つのテスト内での `for` ループ:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

最初の失敗でループが止まるため、最初のケースを修正するまで後続の行が通るかどうかわかりません。`@test_case` を使えばすべての行が独立して実行され、失敗の全体像を一度に把握できます。

## テストのスキップ（ignore） — 経緯を残す {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

無視されたテストを含めてすべて実行:
```bash
verum test --include-ignored
```

無視されたテスト*のみ*を実行（不安定なテストの山をトリアージするときなど）:
```bash
verum test --ignored
```

`reason` 引数は任意の説明文ですが、スキップされたテストの意図が自己文書化されるよう必ず記載してください。

## フィルタリング、完全一致、`--skip` による除外 {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# 部分一致 — 手軽だが広めにマッチする
verum test --filter parser

# 完全一致 — フィルタが広すぎるときに使う
verum test --filter "parser::handles_empty_input" --exact

# 否定フィルタ — 部分一致で過剰に拾われたものを除外する。複数回指定可能。
verum test --filter parser --skip slow_parse --skip wip_parser
```

フィルタの適用順序:
1. `--filter` が指定文字列を含む（または `--exact` の場合は完全一致する）テスト名を残します。
2. `--skip <PAT>` が残った中から `PAT` を含むテスト名を除外します。
3. `--ignored` / `--include-ignored` が実行対象セットをさらに絞り込みます。

## 実行ティアの選択 — 使い分けの基準 {#tier-choice-when-to-use-which}

`verum test --interp`（Tier 0）:

| 適している用途 | 適していない用途 |
|------------|------------------|
| 開発中の高速な変更〜実行ループ | サブプロセスを起動する結合テスト |
| 詳細な診断情報付きでの `@property` 失敗の再現 | カバレッジ計装（`--coverage` は AOT ビルドを対象とします） |
| FFI プリミティブを多用するテスト | マージ前の最終健全性チェック |

`verum test --aot`（Tier 1、デフォルト）:

| 適している用途 | 適していない用途 |
|------------|------------------|
| CI ゲートおよびスタンドアロン SDK の検証 | 素早いローカルフィードバック（LLVM のウォームアップ時間がかかるため） |
| リリース同等のネイティブ検証 | デバッグ中の単一テスト再現 |
| 実際の性能アサーション | インタラクティブな変更〜実行ループ |

AOT とインタプリタの結果が食い違った場合、その食い違い*自体がバグです*。バグ報告を上げてください。

## テストの並列実行 {#test-parallelism}

`verum.toml` での設定:

```toml
[test]
parallel     = true        # デフォルト: true（直列実行にする場合は false を設定）
timeout_secs = 60          # デフォルト: 60; 0 = テストごとのタイムアウトなし
```

`parallel = true` の場合に CLI からスレッド数を上書きする方法（デフォルトでは、並列 LLVM メモリ使用量を抑えるため `--aot` は 2 ワーカー、`--interp` はホスト CPU 数を使用します）:

```bash
verum test --test-threads 4    # 最大 4 ワーカーに制限
verum test --test-threads 1    # [test].parallel の設定にかかわらず直列実行
```

並列実行はデフォルトで有効（`parallel = true`）になっているため、テスト間で可変なグローバル状態を共有してはなりません。スイートが共有の外部状態に依存している場合は、トリアージ時に並行性の影響を即座に除外できるよう、`verum.toml` に `parallel = false` を設定（または `--test-threads 1` を指定）し、その理由を明記してください。

### 非同期テスト {#async-tests}

`verum test` が生成するハーネスラッパーは各 `@test` 関数を同期的に呼び出す（`public fn {runner}() -> Int { {name}(); 0 }`）ため、`@test` が単体の `async fn` を自動でポーリングすることを期待するのではなく、同期テストラッパーやローカルのランタイムエグゼキュータを通じて非同期ロジックを明示的に駆動してください。また、`()` を返す `@test` は `?` でエラーを伝播できないため、`Result` 値は明示的にアサートしてください。

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

フェイククロックやテスト専用コンテキストが必要ですか？ フェイククロックのテストパターンについては **[クックブック → レジリエンスパターン](/ja/docs/cookbook/resilience)** を参照してください。

## CI 統合 {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

コードスキャン / SARIF 向け:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### 従来型 / TAP 対応 CI（Jenkins、BuildKite など） {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### カスタムダッシュボード（NDJSON） {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

JSON スキーマは安定しており、回帰 DB には `verum-pbt-regressions/v1`、ベンチマーク結果にはそれに準じたスキーマを採用しています。CI で実行間の差分を取ることで、マージ前に回帰を検知できます。

## カバレッジ {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` は AOT テストバイナリに関数ごとのエントリカウンタ配列を計装し、計装された関数数を報告します。これらのカウンタを外部プロファイル形式（`.profraw` / `llvm-cov` など）へエクスポートする機能はまだ実装されていません。正確な対応範囲については **[ツール → テスト（カバレッジ）](/ja/docs/tooling/testing#coverage)** を参照してください。

### 追跡すべき指標 {#what-to-track}

テストの網羅性を評価する際は、単純な行カバレッジではなく **分岐（branch）カバレッジ** を優先してください。単一の文を持つ `match` アームは 1 つの入力でカバー済みになっても、未テストの分岐を隠している場合があります。検証を意識するプロジェクトでは、分岐テストを篩契約や `@property` ジェネレータと組み合わせてください。

## ベンチマーク — いつ、何を、どう測るか {#benchmarking-when-what-how}

### `@bench` を書くべきとき {#when-to-write-a-bench}

- 関数がホットである — `--profile` のフレームグラフに現れるか、重視しているベンチマークの計測可能な割合を占めている場合。
- 既知の劣った代替実装よりも優れていることを示したい場合（例: 「文字列連結は Builder より 5 倍遅い」）。
- CI のベースラインチェックで特定のホットパスの性能回帰を防ぎたい場合。

### `@bench` を書くべきでないとき {#when-not-to-write-a-bench}

- 関数がホットスポットではない場合。ベンチマークの手間がノイズになるだけです。
- ばらつきが大きく、見かけの ±CI95 が検出したい回帰幅より広い場合。まずばらつきを下げてください。
- 関数が I/O やシステムコールを行っている場合 — それらが関数本体の計測対象をすべて覆い隠してしまいます。マイクロベンチマークは純粋な計算処理に絞ってください。

### 規約 {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // 反復ごとのオーバーヘッドを償却する

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

1 回の `@bench` 呼び出しが約 1〜10 ms で終わるように `ITERS` を選んでください。短すぎるとタイマーのノイズが支配的になり、長すぎると「編集→計測」のサイクルを素早く回せなくなります。

インタプリタモードのベンチマーク（`--interp`）では、ハーネスは 1 億 VBC 命令の上限を無効化します — **[ツールチェイン → プロパティテスト](/ja/docs/tooling/property-testing#gotchas)** を参照してください。

### ベースライン {#baselines}

```bash
# 全員が比較対象にできるベースラインをコミットする
verum bench --aot --save-baseline main

# 変更後に保存済みベースラインと比較する（人間が読める差分出力;
# `--format json` はベースライン比較出力を抑制し、`BenchResult` に
# `regressed` フィールドは含まれない点に注意）
verum bench --aot --baseline main --noise-threshold 5.0
```

有意性検定: 回帰が報告されるのは、(a) 中央値がノイズ閾値を超えて変化し、かつ (b) 現在値とベースラインの 95 % 信頼区間が重複しない場合のみです。両方の条件を満たす必要があります。

## 回帰 DB ワークフロー {#regression-db-workflow}

`target/test/pbt-regressions.json` をコミットしてください（小さく安定した JSON です）。新規クローン上の CI 実行では、新しいシードを引く**前に**過去の失敗シードがすべて再実行されます — テストスイート自体が過去のバグを*記憶*している状態になります。

（バグが修正されて）回帰 DB のシードがパスすると、そのエントリは自動的に削除されます。バグ修正 = DB 行が 1 つ減る、という仕組みで手動メンテナンスは不要です。

リファクタリング後に DB が肥大化して扱いづらくなった場合は、次のように削除して再生成できます。
```bash
rm target/test/pbt-regressions.json   # 一括削除し、次の失敗から再生成する
```

## モックとフェイク {#mocks-and-fakes}

Verum のコンテキストシステムは依存性注入（DI）を直接担います。コンテキストのフェイク実装を定義し、`provide` でテストのスコープ内に束縛してください。

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// 本番コード
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// テストコード
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

スコープ付きの `provide Database = fake { ... }` ブロックは、ブロック本体の間だけフェイクのコンテキストを束縛し、終了時に外側のプロバイダを復元します。`using [Logger]`、`using [Clock]`、`using [Random]` などのコンテキストを用いる決定的なテストにこのパターンを活用してください。

## よくあるアンチパターン {#common-anti-patterns}

### テスト = 本番コードに `assert` を散りばめたもの {#test-production-code-with-assert-sprinkled-in}

```verum
// 悪い例 — 密結合: 本番コードをそのまま書き直しただけのテストでは、
// 本番コード自身が持つ同種のバグを検出できない。
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

テストは本番実装から*独立*していなければなりません。**モデル** — 遅くても自明な参照実装、手計算した期待値、または数学的不変条件 — に対してテストしてください。テストの中で本番ロジックを再実装していることに気づいたら、それはテストになっていません。

### テスト内でのスリープ {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

`sleep` は、そのときマシンが何をしているかに依存した隠れた競合状態です。同期プリミティブ、タイムアウト付きポーリングループ、フェイククロックなどを使ってシステムを既知の状態まで駆動してから状態を検査してください。

### 不安定（flaky）なテストを削除して無効化する {#disabling-a-flaky-test-by-deletion}

テストは炭鉱のカナリアです。殺してはなりません。`@ignore("requires external platform fixture")` を使えば、CI を壊すことなく `--list` や `--include-ignored` 実行で失敗を可視化したまま保てます。そのうえで*バグを修正してください*。

### テストヘルパーにロジックを隠す {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 行のセットアップ */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

ヘルパーを使うこと自体は構いませんが、テスト本体から分岐ロジックを隠すヘルパーは問題です。`make_request` が独自の分岐ツリーを持っているなら、上のテストが検証しているのはシステムではなくヘルパーになってしまいます。

## テストスイート自体の高速化のコツ {#performance-tips-for-the-test-suite-itself}

- **各テストファイルは 1 回だけコンパイルされるようにする。** ランナーはこれを自動で行いますが、1 つのヘルパーを呼ぶためだけに巨大な推移的モジュールツリーを `mount` しないでください。
- **`--release` 専用のアサーション** はテスト内ではなく `@cfg(debug_assertions)` に置きます。開発中はテストを高速に保ちましょう。
- **大きなフィクスチャデータ** は `tests/fixtures/` に置き、`fs.read_to_string` で読み込みます。1 万行の JSON リテラルをテストファイルに直接貼り付けないでください — 再コンパイルのたびにパーサがコストを払うことになります。
- **関連するテストをグループ化し**、1 ファイルあたりのインポート数を少なく抑えます。1 つのモジュールをマウントして 20 個のテストで共有する方が、20 個のファイルがそれぞれ個別にマウントするより高速にコンパイルできます。
- **`[test].proptest_cases` を適切に設定する。** デフォルトの 256 ケースは開発ループでは十分に高速です。夜間 CI などでは `-Z test.proptest_cases=10000` で回数を引き上げてください。

## 関連項目 {#see-also}

- **[ツールチェイン → テスト](/ja/docs/tooling/testing)** — フラグレベルのリファレンス。
- **[ツールチェイン → プロパティテスト](/ja/docs/tooling/property-testing)** — PBT（プロパティベーステスト）の詳細解説。
- **[リファレンス → CLI コマンド](/ja/docs/reference/cli-commands#verum-test)** — 全フラグ一覧。
- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry#testing)** — 全属性一覧。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** — `[test]` スキーマ。
- **[Rust からの移行 → テスト](/ja/docs/migrating/from-rust#testing)** — `cargo test` ↔ `verum test` チートシート。
