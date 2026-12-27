---
sidebar_position: 12
title: "テスト実践ガイド"
description: "Verum ドキュメント: テスト実践ガイド。"
locale: "ja"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/ja/docs/tutorials/testing-walkthrough"
---

# テスト実践ガイド — ゼロから成熟したスイートへ {#testing-walkthrough-from-zero-to-a-mature-suite}

これは実践的なチュートリアルです。小さなテキストユーティリティの cog を作成し、1 つの単純なアサーションから始めて、プロパティベーステスト、パラメーター化テスト、リグレッション固定、ベンチマーク、そして CI 出力へとテストスイートを段階的に育てていきます。すべてのスニペットは出荷されている `verum` バイナリでそのままコンパイル可能であり、架空の構文は含みません。

流れではなくリファレンスが必要な場合は、**[ツール → テスト](/ja/docs/tooling/testing)** へ進んでください。

## クイックスタート {#quick-start}

本格的な `verum test` プロジェクトを作成する前に、具体的なアサーションとべき等性の性質の両方を示す自己完結型のテキストユーティリティチェックを実行します。

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## セットアップ {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

ここでは `reverse`、`is_palindrome`、`title_case` を持つ小さなテキスト操作ライブラリを構築します。`src/lib.vr` を次の内容で置き換えます。

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

`title_case` に潜んでいる微妙なバグに注目してください。すでに大文字の文字については大文字化をスキップしようとした結果、それらの文字が `else` 分岐に入り、かえって小文字化されてしまいます。ステップ 4 では、プロパティベーステストを使ってこのバグを自動的に発見し、最小入力へ縮小します。

テストファイルを追加する前に、ひな形として生成された `tests/lib_test.vr` を削除しておきます。

## ステップ 1 — 最初の `@test` {#step-1-the-first-test}

`tests/reverse.vr` を作成します。

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

実行します。

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

知っておくべきことが 2 点あります。

- テストランナーは `@test` 属性から `reverse_hello` を検出し、`reverse::reverse_hello`（`ファイル名::関数名`）と命名しました。
- デフォルトの AOT Tier はテストファイルごとにネイティブバイナリをコンパイルします。開発中の高速なイテレーションには `--interp` を使用してください。

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## ステップ 2 — `@test_case` による多数のケース {#step-2-many-cases-with-testcase}

`reverse_world` や `reverse_empty` などを別々の関数として書くこともできますが、1 つの関数に `@test_case` を重ねてランナーに展開させる方がスマートです。

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

各ケースが独立したテスト名になります。

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

3 番目の行が失敗すれば `reverse::reverse_table[3] ... FAILED` と表示されるため、どの行が壊れているのか失敗内容を読まなくても一目で分かります。1 つの大きな `for` ループを書くアンチパターンとは対照的です（ループでは最初の失敗で停止し、後続のすべての行が隠れてしまいます）。

特定の 1 行だけを絞り込んで実行するには、完全一致の文字列比較を使用します。

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## ステップ 3 — 最初のプロパティテスト {#step-3-the-first-property-test}

*あらゆる `Text`* について `reverse(reverse(x)) == x` が成り立つことに注目しましょう。これは性質（プロパティ）なので、テストハーネスにランダム入力を生成させて検証します（デフォルトでは 256 件、`verum.toml` の `[test].proptest_cases` で設定可能）。

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

ハーネスは `Text` ジェネレーターからランダムな文字列（印字可能な ASCII 文字だけでなくマルチバイトの Unicode コードポイントも含む）を生成します。

より徹底的に探索したい場合は次のように指定します。

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## ステップ 4 — PBT でバグを見つける {#step-4-find-a-bug-with-pbt}

次は `is_palindrome` と `title_case` をテストします。`tests/props.vr` を作成します。

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

実行します。

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

ハーネスは次の処理を行いました。

1. プロパティを破る入力が見つかるまでランダムな文字列を生成した（4 回目の反復で発見）。
2. 16 文字の失敗入力を 1 文字の `("c")` まで縮小（shrink）した。
3. シード値を `target/test/pbt-regressions.json` に保存した。
4. 1 行で再実行できるリプレイコマンドを出力した。

保存されたシードを確認してみます。

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

このファイルをコミットしてください。今後すべての CI 実行では**このシードが最初にリプレイされます**。もし同じバグが再発しても、テストスイートが即座に捕捉します。

## ステップ 5 — バグを修正し、DB の自動整理を確認する {#step-5-fix-the-bug-watch-the-db-prune}

縮小された入力 `("c")` によって不具合が即座に明らかになります。1 回目のパスで `"c"` が `"C"` になり、2 回目のパスでは `start_of_word && !c.is_uppercase()` が `false` になるため、`else` 分岐で `"C"` が再び `"c"` へ小文字化されてしまいます。`src/lib.vr` の `title_case` を修正しましょう。

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

再実行します。

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

リグレッション DB のシードが最初にリプレイされ（失敗を引き起こしたシードに固定されたまま）、修正後のコードがそれをパスしたため、エントリは**自動的に刈り込まれます（auto-pruned）**。

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

DB は*現在失敗している*シードのみを保持します。バグ修正に伴う手動のメンテナンスは一切不要です。

## ステップ 6 — 有界な篩駆動ジェネレーター {#step-6-bounded-refinement-driven-generators}

長さを保つテストを追加します。

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

これだけでも十分簡潔ですが、小さな入力を*要求する*関数をテストしたい場合を考えてみましょう。篩型はその制約をジェネレーターにそのまま渡すことができます。

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // 小さな n 向けに手作業で最適化。型によって境界チェック済み。
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

ジェネレーターは `Int{ it >= 1 && it <= 64 }` を読み取ってその範囲内の値を生成し、シュリンカーもその範囲内に留まります。定型コードは一切不要です。

## ステップ 7 — `seed` でリグレッションを固定する {#step-7-locking-down-a-regression-with-seed}

リファクタリング中に `title_case` のバグが再発したとします。修正後、その*厳密な*過去のシードをスイートに永続的に組み込んでおきたい場合は次のようにします。

```verum
// リグレッションテスト — title_case における単語先頭の大文字
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

`seed` を指定すると、ハーネスはそのシードで*ちょうど 1 回だけ*反復を実行します。実質的に、歴史的な入力が記録された `@test` として機能します。

## ステップ 8 — 目的に応じて Tier を選ぶ {#step-8-pick-a-tier-on-purpose}

デフォルトの Tier は AOT です。開発中の高速なフィードバックには `--interp` を、CI が実行するビルドには `--aot` を使用します。

```bash
verum test --interp                       # 開発サイクル
verum test --interp --filter title_case   # 1 つの領域に集中
verum test --aot                          # マージ前の健全性チェック
verum test --aot --coverage               # 関数単位のエントリカウンタを計装
```

`--coverage` は AOT テストバイナリに関数単位のエントリカウンタを計装し、計装された関数数を報告します（`.profraw` や `llvm-cov` などの外部形式へのエクスポートはまだ実装されていません）。プロパティテストは `--tier` の指定にかかわらず**常に**インタプリタ経由で実行されます。詳細は **[ツール → プロパティテスト](/ja/docs/tooling/property-testing#how-a-property-is-run)** を参照してください。

## ステップ 9 — CI に組み込む {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Code Scanning（PR の差分上にインラインで失敗を表示する）向けには次のようにします。

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

TAP 対応のインフラ向けには次のようにします。

```bash
verum test --aot --format tap | prove -e cat -
```

`target/test/pbt-regressions.json` のコミットを忘れないでください。過去のすべての PBT 失敗をスイートに永久に固定する小さな JSON ファイルです。

## ステップ 10 — ベンチマークを書く {#step-10-write-a-benchmark}

`reverse` のコストを測定するには、同じ入力に対して繰り返し実行し、変更前後で結果を比較します。`verum bench` は引数なしの `@bench` 関数をウォームアップフェーズと計測フェーズにわたって繰り返し呼び出します。

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

最適化の前にベースラインを保存します。

```bash
verum bench --aot --save-baseline pre-opt
```

変更後にベースラインとの差分を確認します。

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

ハーネスが性能劣化（リグレッション）としてフラグを立てるのは、変化が 5 % を超え、**かつ**現在値とベースラインの 95 % 信頼区間が重ならない場合のみです。両方の条件が満たされなければならないため、単発のノイズを含んだ実行で誤検知が発生することはありません。

## ステップ 11 — 特定の失敗をデバッグする {#step-11-debugging-a-specific-failure}

失敗ごとに出力されるシードにより、デバッグは 1 行のコマンドで済みます。

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

さらに対話的インタプリタで一歩踏み込み、中間値を出力して原因を絞り込みます。

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // 1 回限りの反復なので出力しても安全
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` を指定すると、標準出力へのプリントがターミナルに表示されます。

## ステップ 12 — よく使うコマンドのまとめ {#step-12-summary-of-muscle-memory}

| タスク | コマンド |
|---|---|
| 手元での素早いフィードバック | `verum test --interp` |
| 1 つのテストだけ実行 | `verum test --interp --filter foo` |
| 失敗したプロパティテスト 1 件のリプレイ | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| マージ前チェック | `verum test --aot` |
| 検出されたテストの一覧表示 | `verum test --list` |
| 無視されたテストのみ実行 | `verum test --ignored` |
| 無視されたテストも含めすべて実行 | `verum test --include-ignored` |
| CI: JUnit 出力 | `verum test --aot --format junit > results.xml` |
| CI: SARIF 出力 | `verum test --aot --format sarif > results.sarif` |
| カバレッジ計測 | `verum test --aot --coverage` |
| ベンチマークのベースライン保存 | `verum bench --aot --save-baseline main` |
| ベースラインとの比較 | `verum bench --aot --baseline main` |

## 次のステップ {#what-next}

- **[ツール → テスト](/ja/docs/tooling/testing)** — 完全なリファレンス。
- **[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** — ジェネレーターとシュリンカーの詳細解説。
- **[ガイド → テストのベストプラクティス](/ja/docs/guides/testing-best-practices)** — 設計の規約とアンチパターン。
- **[リファレンス → CLI コマンド](/ja/docs/reference/cli-commands#verum-test)** — すべてのフラグ一覧。
- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry#testing)** — すべての属性一覧。
