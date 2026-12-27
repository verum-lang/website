---
sidebar_position: 8
title: "反例"
description: "Verum ドキュメント: 反例。"
locale: "ja"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/ja/docs/verification/counterexamples"
---

# 反例 {#counterexamples}

> ソルバーが証明義務を証明できない場合、否定されたゴールに対して `sat` を返します — すなわち主張に反する具体的な値の割り当てです。Verum はこれらの生のモデルを、ユーザーコード内の実際の値を指し示す**実用的な反例**へと変換します。

反例は、証明システムにおける「記録された入力付きのテスト失敗」に相当します。反例に何が含まれ、どのように抽出され、どのように最小化されるかを理解することは、問題を素早く修正できるか、生のソルバーモデルダンプを睨み続けて午前中を費やすかの分かれ目となります。

---

## クイックスタート {#quick-start}

`@verify(formal)` を用いて全域な非負差分関数（`non_negative_diff`）を検証し、`ensures result >= 0` に対する反例が存在しないことを確認します。

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. 反例が出力されるタイミング {#1-when-a-counterexample-is-emitted}

| 戦略 | 失敗時にソルバー反例を出力するか？ |
|---|---|
| `runtime` | いいえ — 実行時アサーションが違反値を伴って実行中にパニックします。 |
| `static` | SMT モデルなし — ソルバーを呼び出すことなく構文/データフロー診断が報告されます。 |
| `fast` / `complexity_typed` / `formal` | はい — 否定されたゴールに対してソルバーが `sat` を返すと、`verum verify` が抽出された反例を報告します。 |
| `proof` | タクティクが SMT に委譲しない限り SMT モデルはありません。タクティクの失敗では、失敗したタクティクと残余ゴールが報告されます。 |
| `thorough` / `reliable` / `certified` | はい — `sat` 時に抽出された反例を報告します（交差検証での不一致がある場合はフラグも立てます）。 |
| `coherent_static` / `coherent_runtime` / `coherent` | SMT で解消される α-証明義務では出力します。ε-モニター / コヒーレンス失敗では独自のコヒーレンス診断を報告します。 |
| `synthesize` | 反例モデルはありません。合成では、仕様を満たす候補本体が存在しない場合にその旨を報告します。 |

`unknown` を返した証明義務（ソルバーがタイムアウトしたかリソース上限に達した場合）は反例を**生成しません** — ソルバーが決定できなかったため、反証インスタンスは構築されていません。`unknown` の結果は、`sat` と区別する診断情報とともに別途報告されます。

---

## 2. 反例の構造 {#2-anatomy-of-a-counterexample}

`verum verify` が反証可能な契約または安全性義務に遭遇すると、抽出されたモデルを `CounterExample::format_with_suggestions` 経由でレンダリングします。

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

レンダリングされる各反例は、最大 3 つのブロックで構成されます。

1. **変数の割り当て** (`Counterexample:`) — ソルバーモデルから抽出された、ソート済みの `name = value` ペア（違反した義務に定数のみが含まれる場合は省略されます）。
2. **違反した制約** (`Violates:`) — モデルが反証する証明義務のテキスト。
3. **提案** (`Suggestions:`) — 違反した制約と割り当てから導出された、平易な言語による任意の修正案。

---

## 3. CLI および JSON レポート {#3-cli-and-json-reporting}

`verum verify` は失敗時にターミナルレポートへ直接反例を出力します（終了コード `105` で終了）。CI ダッシュボードやエディタ統合向けに同じ結果を機械可読な JSON として取得するには、ファイル検証時に `--export <PATH>` を指定します。

```bash
verum verify src/arith.vr --function quotient --export report.json
```

`results[]` 内の失敗した各エントリは、`counterexample` テキストフィールドにレンダリング済みモデルを保持します。

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

`inconclusive` または `timeout` エントリではソルバーが反証モデルを生成していないため、反例は含まれません。`--export` レポートの完全なスキーマについては [CLI ワークフロー](./cli-workflow.md) を参照してください。

Rust ライブラリ層（`verum_smt::counterexample`）では、呼び出し側は `CounterExample` 上の構造化フィールド（`assignments: Map<Text, CounterExampleValue>`、`description: Text`、`violated_constraint: Text`）を直接検査し、`FailureCategory::meta()` を通じて実行時安全性違反を分類できます。

---

## 4. 抽出パイプライン {#4-extraction-pipeline}

反例は `verum_smt::counterexample` 内部の 5 つのステージで構築されます。

### 4.1 モデルの抽出と命名 {#4-1-model-extraction-and-naming}

SMT 層が `sat` を返すと、`CounterExampleExtractor::new` がソルバーのモデルを受け取り、`extract(var_names, constraint)` がモデルを 1 回走査して、宣言名が要求された変数のいずれかと一致する定数を保持し、各解釈を `CounterExampleValue`（`Int`、`Bool`、`Float`、`Text`、`Array`、`Record`、または `Unknown`）へと変換します。

抽出と命名は 2 つの別ステージではなく**同一のパス**です。`extract_value` はモデルの宣言から **Verum の名前によって**定数を検索するため、生の表現から後から変換し直す独立したステージは存在しません。

実装: `verum_smt::counterexample::CounterExampleExtractor` — `new(&model)` の後に `extract(&var_names, constraint)`。

### 4.2 説明のフォーマット {#4-2-description-formatting}

`CounterExample::new` は割り当てと違反した制約から `description` を導出します。割り当てマップが空の場合は `Constraint '<c>' is always false` となり、それ以外の場合は制約とともに `name = value` の組をソート順で列挙します。

これはモデルに対するフォーマット処理であり、ゴールの抽象解釈ではありません。

実装: `CounterExample::new`（非公開メソッド `generate_description`）。ユーザー向けには `CounterExample::format_with_suggestions` でレンダリングされます。

### 4.3 最小化 {#4-3-minimization}

Verum は 2 つのフェーズで最小化を適用します — 1 つは純粋な処理、もう 1 つはソルバーを伴う処理です。

**フェーズ 1: 構文的最小化**（常に適用）。違反した制約文字列に変数名が現れない割り当てをすべて除外する、コールバックなしの純粋なパス（`CounterExample::minimize_syntactic`）です。SMT ソルバーはユーザーが記述していないヘルパー述語定数を頻繁に報告するため、構文パスがこれらを除去し、反例が実際に違反に関与する変数のみに言及するようにします。

単語境界マッチング: `x` は制約内に完全な識別子トークンとして `x` が含まれる場合にのみ保持されます — `xyz` 内の部分文字列一致はカウントされません。これにより、プルーナーは偽陰性（false negative）に対して保守的になります（偽陽性は未使用変数を 1 つ残すだけなので安価ですが、偽陰性は関連変数を隠してしまうバグになるためです）。

**フェーズ 2: デルタデバッグ最小化**（`CounterExampleAnalyzer::minimize` 経由で到達する `CounterExampleMinimizer::minimize`）。呼び出し元が提供する `is_failing` 述語を受け取り、割り当てを 1 つずつ除外して、除外すると義務が失敗しなくなる変数だけを保持します。この述語の中で再解決が行われるため、コストとクエリごとのタイムアウトはいずれも `CounterExampleMinimizer` 自体ではなく呼び出し元側に属します。

パイプライン構成: `extract → minimize_syntactic → minimize`。構文パスはデルタデバッグパスの入力領域を縮小します。述語を提供しない呼び出し元は構文パスのみを実行します（再解決のコストはかかりません）。

削減は**割り当て単位**（変数を 1 つ落として再テストする）で行われます。変数内部の値の狭小化 — 整数を 0 に向かって二分探索したり、`List<T>` を要素ごとに縮小したりする処理 — は実装されておらず、最小化パスに対する独立した組み込みタイムアウトもありません。

### 4.4 提案 {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample, constraint)` は**制約テキスト**と割り当てを読み取り、平易な言語でアドバイスを出力します。現在備えているルールは次のとおりです。

- 証人が違反している数値比較 — 制約から取り出した変数と境界を名指しし、`"Add precondition: require x > 0"` を出力する
- `/` を含む制約 — ゼロ除算をチェックする
- `length` または `size` に言及する制約 — インデックスが範囲内にあるか検証する
- それ以外の場合は単一のフォールバック: `"Add stronger preconditions to rule out this case"`

出力は `CounterExample::format_with_suggestions` によってレンダリングされます。

ルールベースは制約文字列に対する固定の `if`-チェーンであり、プラグインサーフェスでも AST 駆動でもありません。拡張するためのルールモジュールはありません。

### 4.5 失敗カテゴリの分類 {#4-5-failure-category-classification}

すべての反例には、実行時安全性失敗モードを分類する構造化された `FailureCategory` タグが付与されます。このカテゴリは IDE のクイックフィックス・ディスパッチ、テレメトリカウンタ、およびドキュメントリンクを駆動します — コンシューマーは人間可読な矛盾文字列をパースするのではなく、このカテゴリに基づいて分岐します。

この分類体系は**閉じており**（6 つのタグがあり、追加は言語バージョンレベルのイベントになります）、分類子フラグによって 3 つの直交する軸へ分割されます。完全な表は次のとおりです。

| カテゴリ              | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

2 つの横断的不変条件が `verum_smt::counterexample` の `meta_pin_failure_category_round_trip_and_partitions` ドリフトテストによって固定されており、乖離した場合にはテスト失敗として検出されます。

* **算術 ⊕ メモリ** — カテゴリは算術、メモリ、またはそのどちらでもない（キャッチオール）のいずれかであり、両方になることは決してありません。将来的なハイブリッドカテゴリ（例: 「ポインタ算術オーバーフロー」）が導入された場合に明示的な再分類を強制するため固定されています。
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — 厳密な等価性です。名前付きの各カテゴリには IDE が提示できる構造化ガード（`DivisionByZero` には `x != 0`、`IndexOutOfBounds` には境界チェックなど）があり、キャッチオールの `Other` のみがそれを持ちません。クイックフィックスパターンを欠く新しい名前付きカテゴリを追加すると、ここで検出されます。

各バリアントは `display_name` フィールド（例: `"Division by Zero"`、`"Index Out of Bounds"`）を持ち、JSON ワイヤ形式と人間向け出力の両方で共有されます — 人間可読なカテゴリラベルの単一信頼源（single source of truth）です。以前は 6 つの表示文字列をインラインでハードコードしていたレガシーな `Display` 実装は、現在 `FailureCategory::meta()` テーブルから読み取る 1 行に集約されています。

カテゴリはバリアントごとのフラグセットとともに `category` フィールドとして JSON ワイヤ形式に公開されます。

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

「メモリ安全性の失敗のみを表示する」フィルタをレンダリングしたい IDE プラグインや、算術ドメインのリグレッションを個別に集計したい CI ダッシュボードは、バリアント名を列挙するのではなく分類子フラグで分岐します。新しいカテゴリは `core_metadata` スタイルのファクトパックテーブル内で分類子フラグの回答が事前決定された状態で出荷されるため、コンシューマーは「未知のカテゴリ」フォールバックパスを処理する必要がありません — ランタイムが出力するすべての `FailureCategory` 値には完全なファクトパックが付属します。

---

## 5. 限量子を含む証明義務の反例 {#5-counterexamples-for-quantified-obligations}

全称主張（`forall x in domain. P(x)`）には特別な配慮が必要です。ソルバーは `P` を反証する単一の `x` を返し、反例フレームワークがそれを詳細化します。

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

存在主張（`exists x. P(x)`）では、使用した探索深さとともに「探索深さ内で証人が見つかりませんでした」と報告します。その深さを超えた先で主張が真である可能性は残っており、レポートはその旨を明示します。

---

## 6. 反例とフレームワーク公理 {#6-counterexamples-and-framework-axioms}

証明が `@framework(id, "citation")` 公理を使用しており、かつ証明が失敗した場合、診断情報はフレームワーク依存関係を列挙します。

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

これにより、ユーザーは「ステップが抜けている」のか「誤った公理を引用した」のかを区別できます。

[フレームワーク公理](./framework-axioms.md)を参照してください。

---

## 7. ソルバーが `unknown` を返した場合 {#7-when-the-solver-returns-unknown}

反例ではありません。ソルバーが決定できなかったことを意味します。典型的な原因と緩和策は次のとおりです。

| 原因                               | 緩和策                                                            |
|------------------------------------|-------------------------------------------------------------------|
| タイムアウト                       | `--timeout 120`（または `Thorough` 戦略）。                       |
| 非線形算術の爆発                   | `--solver portfolio` または `--mode thorough` に切り替えるか、手動で分解する。 |
| 非有界限量子のインスタンス化       | 限量子の領域を有界化（`forall i in 0..n`）する、自動パターン抽出が非解釈先頭記号を生成するよう式を純粋なリフレクション済みヘルパー関数でラップする、または `have` ステップで手動分解する。 |
| 述語がリフレクションされていない   | リフレクション警告を確認する — スキップされた項目がリーフを名指しする。 |
| 困難な境界における理論の組み合わせ | `Certified` 戦略を使用して両バックエンドを競争させる。            |

`unknown` の診断は反例とは明確に区別されます — 主張が偽であると主張するものではなく、ソルバーが真偽のどちらも結論付けられなかったことのみを示します。

---

## 8. 対話的な反例の探索 {#8-interactive-counterexample-exploration}

`verum verify --interactive` はプロジェクトをスキャンし、検証に問題のあるファイルを一覧表示して、それらに対する小さなプロンプトを提供します。

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

つまり、このループはタイムアウト予算を増やした**ファイル単位**の再検証とタクティクのリマインダーで構成されています。反例に対する証明義務単位の対話的サブコマンド（`show failed`、`explain <n>`、`reduce <var>`、`trace`）は実装されていません。

実装: `verum_cli::commands::verify::execute_interactive`。

---

## 9. 反例ではないもの {#9-what-counterexamples-are-not}

- **テストではありません。** 反例の値で関数を実行してもクラッシュするとは限りません。反例は必ずしも実行時クラッシュではなく、*仕様*に対する論理的反例です。
- **最小であることは保証されません。** 構文的最小化は参照されていない変数のみを除外し、割り当て単位のデルタデバッグは個々のスカラー値やリスト値をゼロに向かって縮小しません（再解決はすべて呼び出し側の `--timeout` に従います）。大規模な証明義務では、報告された値がさらに縮小可能である場合があります。
- **他のすべての `x` に対する `P(x)` の証明ではありません。** 反例は `¬∀ P`、すなわち反証例が 1 つ存在することを証明するものであり、「ほぼすべての入力が反証する」という意味ではありません。
- **ソルバーのバージョン間で安定ではありません。** 異なるソルバーアダプタは同じ反証可能な（`sat`）クエリに対して異なるモデルを選ぶことがあり、報告される反例はポートフォリオ競争で最初に返されたものです。

---

## 10. 拡張 {#10-extensions}

- **AST レベルでのデルタデバッグ**: 入力だけでなくプログラム自体を最小化し、矛盾を分離します。
- **反例の差分比較（diffing）**: 証明が失敗し始めたとき、新しい反例を最後に成功が知られていたものと差分比較します。
- **反例のリプレイ**: 反例をプロパティテストのシードとして扱い、`verum run` に渡して実機で実行します。
- **限量子を多用するゴールの反例**: スコーレム化（Skolemization）レポートを改善し、「exists x」の失敗が合成された Skolem 定数ではなく限量子に束縛された変数名を指すようにします。
- **IDE 統合**: VS Code 上でのインラインホバーツールチップとしての反例表示（[LSP](../tooling/lsp.md) を参照）。

---

## 関連項目 {#see-also}

- [SMT ルーティング](./smt-routing.md) — どのバックエンドが `sat` 判定を生成したか。
- [証明](./proofs.md) — 証明を記述した際には、代わりに失敗したタクティクとその残余ゴールが表示されます。
- [パフォーマンスチューニング](./performance.md) — 検証のプロファイリングと高速化の方法。
- [CLI ワークフロー](./cli-workflow.md) — 文脈に応じた反例フラグの使い方。
