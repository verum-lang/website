---
sidebar_position: 1
title: チュートリアル
description: ゼロから動くプログラムを作る、複数ステップのガイド付きビルド集。
slug: "/ja/docs/tutorials"
locale: "ja"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# チュートリアル {#tutorials}

ステップごとに進める長編のガイド付きビルド集です。各チュートリアルでは実行可能なプログラムを作成しながら、言語の一貫した側面を学びます。どのチュートリアルも前提条件を明記しており、1 つの概念的テーマをしっかりと解説しているため、**どの順番からでも**読み進められます。

**すべてのチュートリアルの前提知識**:
[インストール](/ja/docs/getting-started/installation) と
[言語ツアー](/ja/docs/getting-started/tour)。

タスク指向の短いコードスニペットをお探しですか？
**[クックブック](/ja/docs/cookbook)** をご覧ください。

## クイックスタート {#quick-start}

以下のいずれかのトラックを始める前に、15 行のプログラムでツールチェーンの動作を確認しましょう。

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## トラックを選ぶ {#picking-a-track}

| 学びたい内容                                             | 最初に読むべきページ                                                  |
|----------------------------------------------------------|-----------------------------------------------------------------------|
| 小さなプロジェクトを通じて言語を端から端まで学ぶ         | **[型安全な CLI ツール](/ja/docs/tutorials/cli-tool)**                |
| ユニットテスト、`@test_case`、プロパティテスト、ベンチマーク | **[テスト実践ガイド](/ja/docs/tutorials/testing-walkthrough)**        |
| 篩型と形式検証                                           | **[篩型](/ja/docs/tutorials/refinement-types)**                       |
| パターンマッチング、`match`、アクティブパターン          | **[パターンマッチング](/ja/docs/tutorials/pattern-matching)**         |
| プロトコルとトレイト風のジェネリックプログラミング       | **[プロトコル](/ja/docs/tutorials/protocols)**                        |
| コンテキスト注入 (DI)                                    | **[コンテキストシステム](/ja/docs/tutorials/context-system)**         |
| 非同期ランタイム、`nursery`、`select`                    | **[非同期パイプライン](/ja/docs/tutorials/async-pipeline)**           |
| メモリモデルと 3 階層参照システム                        | **[メモリ安全性](/ja/docs/tutorials/memory-safety)**                  |
| 本格的なプログラムの構築（パーサー、機械学習）           | **[パーサー](/ja/docs/tutorials/parser)** / **[小規模 NN](/ja/docs/tutorials/small-nn)** |

## 初心者向け {#for-beginners}

### [型安全な CLI ツールを作る](/ja/docs/tutorials/cli-tool) — 30 分 {#build-a-typed-cli-tool-30-min}

フラグ、テキスト／JSON／CSV 出力形式、ユニットテスト、ベンチマークを備えたコマンドラインの行数・単語数・バイト数カウンター `wordcount` を作成します。

- **学べること**: `Result`、`?` によるエラー伝播、コマンドライン引数（`core.base.env`）、ファイル I/O（`core.io.fs`、`Path`）、フォーマット文字列、`tests/` 内のユニットテスト、`@bench`。
- **前提条件**: なし。
- **関連ページ**: [cookbook/cli-tool](/ja/docs/cookbook/cli-tool)、
  [cookbook/file-io](/ja/docs/cookbook/file-io)、
  [language/error-handling](/ja/docs/language/error-handling)。

### [テスト実践ガイド](/ja/docs/tutorials/testing-walkthrough) — 30 分 {#testing-walkthrough-30-min}

小さなテキストユーティリティライブラリを構築し、1 つの `@test` から `@test_case` テーブル、`@property` による縮小とリグレッション固定、CI 向け出力形式、`@bench` ベースラインへとテストスイートを育てていきます。

- **学べること**: `@test`、`@test_case`、`@property`、統合シュリンキング、`pbt-regressions.json`、`--interp` と `--aot` の使い分け、JUnit / SARIF / TAP 出力、`verum bench` のベースライン比較。
- **前提条件**: なし。
- **関連ページ**: [tooling/testing](/ja/docs/tooling/testing)、
  [tooling/property-testing](/ja/docs/tooling/property-testing)、
  [guides/testing-best-practices](/ja/docs/guides/testing-best-practices)。

### [パターンマッチング](/ja/docs/tutorials/pattern-matching) — 30 分 {#pattern-matching-30-min}

小さな Scheme インタプリタ（字句解析、構文解析、評価）を書きながら、あらゆる形式のパターンマッチングをひととおり学びます。

- **学べること**: `match`、レコードパターン、バリアントの分解、ガード（`if` / `where`）、`or` パターンと `and` パターン、`is` 型テスト。
- **前提条件**: なし。
- **関連ページ**: [language/patterns](/ja/docs/language/patterns)、
  [language/active-patterns](/ja/docs/language/active-patterns)、
  [language/destructuring](/ja/docs/language/destructuring)。

## 型理論向け {#for-type-theory}

### [篩型](/ja/docs/tutorials/refinement-types) — 45 分 {#refinement-types-45-min}

実行時ではなくコンパイル時に SMT ソルバーによって不変条件（非空、境界付き、ソート済み）が検証されるリングバッファを実装します。

- **学べること**: `Int { self > 0 }`、`ensures`、`old(x)`、`@verify(formal)`、ループの `invariant` / `decreases`。
- **前提条件**: `match` の基本的な知識。
- **関連ページ**: [language/refinement-types](/ja/docs/language/refinement-types)、
  [verification/smt-routing](/ja/docs/verification/smt-routing)、
  [cookbook/refinements](/ja/docs/cookbook/refinements)。

### [プロトコル](/ja/docs/tutorials/protocols) — 45 分 {#protocols-45-min}

小さなシリアライズフレームワークを構築します。`Serialize` プロトコルを定義し、コア型に対して実装し、ユーザー定義型向けに自動導出します。

- **学べること**: `type X is protocol { ... }`、`implement ... for ...`、関連型、ジェネリック境界、`extends` によるプロトコル拡張、`@derive`。
- **前提条件**: ジェネリクス。
- **関連ページ**: [language/protocols](/ja/docs/language/protocols)、
  [language/generics](/ja/docs/language/generics)、
  [cookbook/write-a-derive](/ja/docs/cookbook/write-a-derive)。

## アプリケーション向け {#for-applications}

### [検証済み HTTP サービスを作る](/ja/docs/tutorials/http-service) — 60 分 {#build-a-verified-http-service-60-min}

篩型付きのルート、コンテキスト注入されたストレージ、構造化並行性を備えた小さな URL 短縮サービスを構築します。

- **学べること**: ルーティング、篩型、`nursery`、`Semaphore` で境界付けられたワーカー、提供されたモックを使ったテスト、ループ不変条件付き `@verify(formal)`。
- **前提条件**: CLI ツールチュートリアル（プロジェクト構成の理解のため）。
- **関連ページ**: [cookbook/http-server](/ja/docs/cookbook/http-server)、
  [language/async-concurrency](/ja/docs/language/async-concurrency)。

### [検証済み HTTP/3 サービスを作る](/ja/docs/tutorials/h3-service) — 75 分 {#build-a-verified-http-3-service-75-min}

篩型付きのトピックと `nursery` で境界付けられたファンアウトを備え、QUIC と TLS 1.3 上でイベントをストリーミングする HTTP/3 サービス `tickr` を構築します。

- **学べること**: TLS 1.3 証明書の設定、`H3Server`、QUIC リスナー、篩型によるサブスクリプショントピック、Server-Sent Events ストリーミング、可観測性。
- **前提条件**: HTTP サービスチュートリアルまたは HTTP/3 サーバーレシピ。
- **関連ページ**: [cookbook/h3-server](/ja/docs/cookbook/h3-server)、
  [cookbook/refinements](/ja/docs/cookbook/refinements)。

### [コンテキストシステム](/ja/docs/tutorials/context-system) — 30 分 {#context-system-30-min}

既存の関数を取り上げ、暗黙のグローバル状態から完全に明示的な `using [...]` へと段階的にリファクタリングします。

- **学べること**: `context`、`provide`、条件付きコンテキスト（`if cfg.feature`）、名前付き／エイリアス付きコンテキスト、純粋性証明のための否定コンテキスト。
- **前提条件**: CLI ツールチュートリアル。
- **関連ページ**: [language/context-system](/ja/docs/language/context-system)、
  [`stdlib/context`](/ja/docs/stdlib/context)。

## ライブラリ向け {#for-libraries}

### [パーサーをゼロから書く](/ja/docs/tutorials/parser) — 45 分 {#write-a-parser-from-scratch-45-min}

小さな算術 DSL 向けのコンビネータスタイルパーサーを構築します。

- **学べること**: 関数型、`Maybe` ベースの成功／失敗、コンビネータの合成、`Heap<T>` を用いた再帰的 AST、プロパティテスト。
- **前提条件**: ジェネリクス、パターン。
- **関連ページ**: [cookbook/regex](/ja/docs/cookbook/regex)、
  [language/functions](/ja/docs/language/functions)。

## システム開発向け {#for-systems}

### [検証済みデータ構造](/ja/docs/tutorials/verified-data-structure) — 60 分 {#a-verified-data-structure-60-min}

ソート済みリストを実装し、`@verify(formal)` を使ってソート不変条件を証明します。

- **学べること**: 篩型リフレクション（refinement reflection）、不変条件、リフレクトされた述語、ループ不変条件、停止性のための `decreases`。
- **前提条件**: 篩型チュートリアル。
- **関連ページ**: [language/refinement-types](/ja/docs/language/refinement-types)、
  [language/proof-dsl](/ja/docs/language/proof-dsl)、
  [cookbook/calc-proofs](/ja/docs/cookbook/calc-proofs)。

### [メモリ安全性](/ja/docs/tutorials/memory-safety) — 45 分 {#memory-safety-45-min}

自己参照データ構造（双方向連結リスト）を 3 通りの方法で実装します。`&T`（デフォルトの Tier 0）、エスケープ解析が許可する `&checked T`、そして自分で安全性証明の責務を負う `&unsafe T` です。

- **学べること**: 3 階層参照モデル、CBGR（ケイパビリティ付き世代参照）、世代タグ、`ThinRef` / `FatRef`、`Cell` / `RefCell` による安全な内部可変性、エスケープ解析、Tier 1 への自動昇格条件。
- **前提条件**: なし（ただし所有権の解説は濃密です）。
- **関連ページ**: [language/memory-model](/ja/docs/language/memory-model)、
  [language/references](/ja/docs/language/references)、
  [language/cbgr](/ja/docs/language/cbgr)、
  [cookbook/arenas](/ja/docs/cookbook/arenas)。

## 並行処理向け {#for-concurrency}

### [バックプレッシャー付き非同期パイプライン](/ja/docs/tutorials/async-pipeline) — 55 分 {#an-async-pipeline-with-backpressure-55-min}

境界付きチャネル、リトライロジック、kill シグナルによるグレースフルシャットダウンを備えたファンアウト・ファンインを実装します。

- **学べること**: チャネル、`select`、`Semaphore`、スーパーバイザパターン、シグナル処理、篩型によるステージ契約、構造化キャンセル、`nursery` のタイムアウトハンドラ。
- **前提条件**: コンテキストシステムチュートリアル。
- **関連ページ**: [language/async-concurrency](/ja/docs/language/async-concurrency)、
  [cookbook/channels](/ja/docs/cookbook/channels)、
  [cookbook/scheduler](/ja/docs/cookbook/scheduler)、
  [cookbook/resilience](/ja/docs/cookbook/resilience)。

## 機械学習 / 数値計算向け {#for-ml-numerics}

### [小規模ニューラルネットワークを訓練する](/ja/docs/tutorials/small-nn) — 45 分 {#train-a-small-neural-net-45-min}

自動微分を備えた `math.nn` を使った MNIST 分類器を構築します。

- **学べること**: テンソル、静的シェイプ、`autodiff.value_and_grad`、`nn.Linear`、`AdamW`、訓練ループ、依存型によるシェイプ検証。
- **前提条件**: 篩型の知識があると役立ちますが必須ではありません。
- **関連ページ**: [`stdlib/math`](/ja/docs/stdlib/math)、
  [cookbook/shape-safe](/ja/docs/cookbook/shape-safe)。

## チュートリアルの次は？ {#what-s-next-after-tutorials}

- **[クックブック](/ja/docs/cookbook)** — よくあるタスク向けの短く焦点の絞られたレシピ集。
- **[言語リファレンス](/ja/docs/language/overview)** — 各機能の規範的仕様。
- **[標準ライブラリ](/ja/docs/stdlib/overview)** — 完全な API カタログ。
- **[アーキテクチャ](/ja/docs/architecture/overview)** — コンパイラ、VBC（Verum バイトコード）、ランタイム階層、SMT バックエンドがどのように連携するかの解説。
