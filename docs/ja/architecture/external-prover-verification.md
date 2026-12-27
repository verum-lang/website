---
sidebar_position: 10
title: "外部証明器による検証"
description: "エクスポートされたカーネル規則スキーマの適用範囲、前提条件、およびバックエンドのカバレッジ。"
locale: "ja"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/ja/docs/architecture/external-prover-verification"
---

# 外部証明器による検証 {#external-prover-verification}

Verum は外部レビュー用に抽象型付け判断（abstract typing judgment）をエクスポートします。Lean と Coq は、その判断に対応するコンストラクタを適用することで、規則の結論が明示された前提から導かれることを検査できます。たとえば適用規則（application rule）は、関数が依存関数型を持つことと、引数が定義域型を持つことの証拠を受け取ります。そして、適用結果が束縛変数に引数を代入した余域型を持つことを結論づけます。

この結果は、エクスポートされたファイルにおける型付けの定義に関するものです。Rust がそれらの前提を検査していることを示すには、実行可能チェッカーに対する対応証明（correspondence proof）が必要です。また、この判断を Verum ソースコードと関連付けるには、構文解析とエラボレーションの正当化も必要です。[検証パイプライン](./verification-pipeline.md)

## クイックスタート {#quick-start}

外部証明器の監査バッテリーを実行する前に、健全な単調性の主張を Verum の SMT パイプラインでローカルに検証します。

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## 規則のカバレッジ {#rule-coverage}

Rust の規則レジストリと `core/verify/kernel_soundness/` にある Verum インベントリは 38個の規則識別子を記述しています。

| インベントリステータス | 規則数 | 意味 |
|---|---:|---|
| `Proved` | 21 | Lean および Coq モデルが、前提から宣言された規則のローカル導出を持つ。 |
| `UnverifiedFrameworkReference` | 7 | 構造規則がローカルなスキーマ導出と個別の文献引用を持つ。引用結果の適用可能性は未検証のまま。 |
| `Unsupported` | 5 | 実行可能カーネルがその操作を拒否するか、明示された推論を認可する規則を持たない。エクスポートでは推論規則を省略する。 |
| `ModelUnavailable` | 5 | ネイティブ検査がモデルに存在しない情報を必要とする。エクスポートでは推論規則を省略する。 |
| `Admitted` | 0 | エクスポータは未解決義務の理由を記録し、その定理を省略する。 |

7つの参照は、依存関数形成、ラムダ導入、関数適用、依存ペア型形成、ペア構成、および 2つの射影に付随しています。関連する Lean および Coq の規則補題はローカルコンストラクタを使用します。それらの補題の依存関係を一覧表示する証明チェッカーは、補題が使用する宣言を確認できます。フレームワーク識別子と書誌引用は信頼レポートで確認できます。[フレームワーク公理](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

5つの `Unsupported` エントリは、それぞれ異なる拒否理由をカバーしています。

| 規則 | 省略の理由 |
|---|---|
| `K_HComp`, `K_Glue` | 境界検査とコヒーレンス検査が利用できないため、ネイティブチェッカーは合成と接着（gluing）を拒否します。 |
| `K_Smt` | 不透明なソルバーエンベロープは検査済みの再構成を提供しません。カーネルはソルバータグを認識した場合でもこれを拒否します。 |
| `K_Eps_Mu`, `K_Round_Trip` | エナクトメント（enactment）からアーティキュレーション（articulation）へ任意の型を転送すること、あるいは往復（round-trip）の主張のみに基づいて復元された型を割り当てることを認可するネイティブ規則はありません。 |

`ModelUnavailable` については、その区別はネイティブエントリポイントで確認できます。公理参照は公理レジストリから型を取得します。帰納型形成（inductive formation）は宣言レジストリとパラメータ検査を必要とします。正値性（positivity）はコンストラクタ引数の解析を必要とし、除去（elimination）は登録された宣言に対して分岐を検査します。ω 篩形成は様相深さ（modal depth）に対する順序数境界を検査します。モデルには `K_FwAx`、`K_Inductive`、`K_Pos`、`K_Elim`、および `K_Refine_Omega` に対するこれらの判断が欠けています。推論規則を省略しても、エクスポートがその操作の項構文を記述することは可能です。

## 各バックエンドが検査する内容 {#what-each-backend-checks}

| バックエンド | 適用範囲 |
|---|---|
| Lean 4 | サポートされるスキーマを帰納的 `Typing` 関係としてエンコードします。規則ごとの補題はそのコンストラクタを適用します。 |
| Coq / Rocq | サポートされるスキーマを帰納的 `Typing` 関係としてエンコードし、対応する補題のコンストラクタ証明を検査します。 |
| Isabelle/HOL | 変数、宇宙、依存関数、および依存ペアに関する 9つの構造規則を検査します。証明カバレッジはそのフラグメントまでで終了します。 |
| Cubical Agda | 規則インベントリを表現し、引用と省略を記録します。規則ごとの型付け証明は提供しません。 |

篩導入については、宣言された前提に、提案された値でインスタンス化された述語の証拠が含まれます。商型除去（quotient elimination）については、ケース関数がその関係を尊重することの証拠が含まれます。様相連言（modal conjunction）については、すべての構成要素が型付け前提を持ち、結論がソート `Prop` を持ちます。代入の健全性、これらの前提と Rust 実装との対応関係、および計算体系全体の無矛盾性は、それぞれ独立したメタ理論的義務です。

## 監査の実行 {#running-the-audits}

Verum のチェックアウト環境で、PATH に Verum CLI を通した状態で `core/` プロジェクトディレクトリから次のコマンドを実行してください。最初のコマンドは宣言されたカバレッジを報告し、Lean および Coq ファイルを `target/audit-reports/kernel-soundness/` 配下に出力します。その JSON の `backend_models` エントリは、38個のカタログ規則すべてに対する型付けスキーマ導出数を集計します。Lean と Coq はそれぞれ 28個、Isabelle は 9個、Agda は 0個をカバーしています。権威フィールドは `external_replay: "not_run"` および `implementation_correspondence: "not_established"` となります。2番目のコマンドは分類、引用、および省略理由の一覧を出力します。

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` は `target/audit-reports/kernel-soundness/` 配下に Lean（`KernelSoundness.lean`）、Coq（`kernel_soundness.v`）、および Isabelle（`KernelSoundness.thy`）のファイルを再生成したうえで、Lean を `lake build`、Coq を `coqc`、Isabelle を `isabelle build` 経由で呼び出します。`--backend` は `lean`、`coq`、`isabelle`、または `all` を受け付け、デフォルトではリプレイ可能な 3つすべてのバックエンドが選択されます。`--format json` を指定すると、ドライバは `target/audit-reports/kernel-soundness/external-prover-replay.json` も出力します。`verification/external/lean/lean-toolchain` に記載された Lean バージョンをインストールしてください。`verification/external/agda/KernelSoundness.agda` にある Agda インベントリは、この CLI リプレイの対象外です。

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| JSON リプレイ判定 | 解釈 |
|---|---|
| `SchemaElaborated` | 対象ツールの定義および仮定の下で、生成されたスキーマがツールによって受理されました。 |
| `IouOnly` | リプレイドライバが明示的な認容（admission）マーカーを報告しました。 |
| `HardError` | リプレイが失敗しました。レポートに診断出力が含まれます。 |
| `NotAvailable` | 選択されたツールまたはそのプロジェクトが見つかりませんでした。`--strict` を指定するとコマンドが失敗します。 |

JSON サマリでは `execution_passes` と `schema_elaboration_complete` が区別されます。たとえば、見つからない証明器があっても警告扱い（advisory）で通過し、一方でエラボレーションは未完了のままになることがあります。プロセス結果とあわせてスコープフィールドを確認してください。ドライバは `axiom_dependencies: "not_inspected"` および `implementation_correspondence: "not_established"` を報告します。

証明書のセットに対して実行可能な判定を比較するには、差分チェッカーを使用してください。差分チェッカーはバッテリー内の各入力について Rust と Lean の受理または拒否を比較します。その結果は実行された証明書に適用されます。[Lean 差分チェッカー](./differential-lean-checker.md)
