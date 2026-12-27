---
title: "証明の誠実性監査"
sidebar_position: 18
description: "verum audit --proof-honesty を用いて、トップレベルの公理、定理、補題、および系を証明本体の形状ごとに分類します。"
locale: "ja"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/ja/docs/verification/proof-honesty"
---

# 証明の誠実性監査 {#proof-honesty-audit}

`verum audit --proof-honesty` は、トップレベルの公理（axiom）、定理（theorem）、補題（lemma）、および系（corollary）を証明本体の形状によって分類します。本体の欠落、浅いラッパー、および集中した依存関係を特定するのに役立ちます。報告された証明項の型検査を行ったり、形式的な言明が元の定理を忠実に表現していることを確立したりするものではありません。

長い本体が誤った命題を証明していることもあれば、1 行の項が正しい命題を証明していることもあります。ステップ数はレビューの整理に使用してください。証明書のリプレイは別の検査です。

## 関連監査 {#companion-audits-v2--v3-trusted-boundary-surfaces}

| フラグ | 観測される証拠 |
|---|---|
| `--proof-honesty` | 宣言の種類と構文的な証明本体の形状。 |
| `--kernel-discharged-axioms` | 組み込みアノテーション、診断計算、および出典参照。 |
| `--apply-graph` | 名前付き依存関係とその解決状況。 |
| `--reflection-tower` | 宣言された宇宙フットプリントと有限リフレクションサンプル。 |
| `--bridge-admits` | 登録されたブリッジ仮定とそのプロベナンス。 |
| `--framework-soundness` | フレームワーク出典メタデータとその分類。 |
| `--coord-consistency` | 宣言とその依存関係に割り当てられた座標。 |

### 証明の権威ではなく証拠 {#evidence-not-just-a-count}

`--kernel-discharged-axioms` はスキーマバージョン 3 を使用します。これは `proof_status: "structural_only"`、`discharge_count: 0`、および独立した `citation_count` を報告します。`evidence_breakdown` は証拠の出所を保持します。

- `computed`: 診断計算が実行されました。これだけではアノテーションされた定理に対する証明項は供給されません。
- `cited`: 参照が記録されました。参照を記載しただけでは、その内容や形式的翻訳は検査されません。
- `needs_structural_args`: ディスパッチャに診断に必要な構造的入力が不足しています。

このコマンドは、これらの未検証の組み込み義務または不正なアノテーションに遭遇すると非ゼロで終了します。歴史的なコマンド名によってこの契約が変わることはありません。

同様に `--apply-graph` も、`dependencies_resolved` を `proof_status` とは別に報告し、`unverified_theorems` をカウントし、それらの義務が存在する場合は証明ゲートを失敗させます。名前が解決されても、適用、その引数、またはその前提が検査されたことにはなりません。

共通のカーネル判定 `StructuralOnly` は、集約中もこの境界を保持します。正のサンプルと証明の解消（discharge）の同様の分離については、[リフレクションタワー](./reflection-tower.md)を参照してください。

## 標準ライブラリの証明カバレッジ {#standard-library-proof-coverage}

`theorem` 宣言を数えたり `axiom` 宣言を差し引いたりして得られる健全なカバレッジ推定値は存在しません。主張された各結果を、その数学的言明、量化された対象、仮定、および実際の証明と照らし合わせてレビューしてください。キャリアアクセサ、数値境界、出典年、または宣言マーカーは、名前付き定理を証明することなく有用なメタデータを表現する場合があります。

ソースレベルのカバレッジ一覧では、未検査の言明、仮定された言明、明示的な仮定の下で検査された判断、および元の言明との対応関係が検証された検査済み判断を区別する必要があります。受理された各結果について、仮定とチェッカーの識別子を保持してください。

## クイックスタート {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

この結果を使用して、検査対象の宣言を選択してください。実際の証明の認証は別途実行してください。このコマンドは認証を暗黙的に実行しません。

### 実行可能な実質的契約の例 {#runnable-substantive-contract}

証明の誠実性チェッカーがトートロジーの診断を出さずに定理を受理するよう、出力と入力を関連付ける非空虚（non-vacuous）な事後条件を記述します。

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## 分類の意味論 {#classification-semantics}

| 種類 | 監査が検出した内容 |
|---|---|
| `axiom-placeholder` | プライベートなものを含む公理宣言。 |
| `theorem-admitted` | 本体内（ネストされたタクティク内を含む）の `admit` または `sorry`。 |
| `theorem-vacuous` | 例えば結論が前提を繰り返しているなど、契約検査が言明にフラグを立てた場合。 |
| `theorem-no-proof-body` | 宣言に証明本体がない。 |
| `theorem-trivial-true` | 本体内にカウントされるステップがない。このラベルは命題の真偽について何も述べない。 |
| `theorem-axiom-only` | 唯一の証明ヘッドが同じファイル内の公理宣言と一致する。同じ名前の定理パラメータが優先される。 |
| `theorem-single-application` | 未解決の名前を含む、別のターゲットへの単一の適用。 |
| `theorem-single-step` | ソルバータクティクや裸の仮説など、その他の単一ステップ。 |
| `theorem-multi-step` | 複数のカウントされたステップ。 |

ウォーカーは、証明項および `exact` 式内のネストされた呼び出しやクロージャをカウントします。`apply` はその引数を含めて 1 つのタクティクとしてカウントします。特定の実行でスキップされる可能性のある分岐もすべて走査します。Admit（`admit` / `sorry`）は他のすべての本体分類よりも優先されます。

ヘッドは構文的な手がかりにすぎません。この監査では、呼び出しがどのインポートされた宣言に解決されるか、または証明書が推移的にどの公理を使用しているかを確立することはできません。パラメータが証拠を供給したり、`requires` 句が結果を条件付きにしたりすることはありますが、どちらも証人（witness）の存在を確立するものではありません。

## JSON スキーマ (v3) {#json-schema-v3}

| フィールド | 内容 |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`、`"syntax-only"`、`false`。 |
| `scanned_files`, `parsed_files` | 検査されたファイル数と、使用可能な構文木を持つファイル数。 |
| `parse_errors`, `parse_error_details` | 一覧作成時に読み取りまたは構文解析できなかったファイル数、およびそのパスと理由。 |
| `rejected_files`, `source_errors`, `source_error_details` | ブロッキング診断エラーを持つ構文解析済みファイル数、診断数、およびその詳細。それらのファイルの行も表示されたままになる。 |
| `totals`, `by_lineage` | 種類別のカウント。パスコンポーネント `msfs` と `diakrisis` が 2 つの系統グループを定義する。 |
| `rows` | ファイル、宣言名、種類、ステップ数、`parameter_count`、および `requires_count`。 |

単一の名前付きステップの場合、`head` は名前を示し、`head_origin` は一致する宣言またはパラメータを示します。一致しない名前の出所は `unresolved` になります。単一の裸の名前がない場合、これら 2 つのフィールドは null になります。`review_required` フラグは、浅い本体や欠落した本体、admit、契約の指摘事項、および公理宣言を強調します。この値が false であっても、証明が検証されたことにはなりません。

JSON 一覧に行が含まれている場合でも、ファイル検査が失敗すると終了ステータスは非ゼロになります。カウントを使用する前に、終了ステータスと診断配列の両方を確認してください。

## CI ゲートパターン {#ci-gate-pattern}

プロジェクトでは、この一覧を使用して、証明本体の欠落や予期しない公理宣言を拒否することができます。このような検査はソースの健全性を強制するものです。正しさの代理指標としてより多くの証明ステップを要求してはなりません。それは無関係な中間束縛へと項を分割することを助長してしまいます。

証明を受理するには、一致する形式的な言明、明示的な仮定、および証明書のリプレイの成功を要求してください。結論、前提、または束縛変数を変更して拒否を要求するネガティブコントロールを追加してください。構文一覧と証明書ゲートは異なる目的を果たします。

## `axiom` から `theorem` への昇格 {#promoting-axiom-to-theorem}

1. 元の数学的主張を、その完全なスコープおよび仮定とともに述べます。
2. それらの語に形式的な意味を与えるキャリアおよび関係を定義します。
3. その正確な言明の証明項を構築します。残った前提はすべて、結果として得られる条件付き定理の一部となり、可視のまま残さなければなりません。
4. 項を検査し、元の言明との対応関係を保持し、実質的に変更された結論が拒否されることを検証します。

アサーションを `true` を返すアクセサに置き換えたり、結論を仮定したり、`apply` ステップを追加したりしても、このプロセスは完了しません。有用な抽象定理はインターフェースに対して量化を行うことがありますが、それを具体的なモデルに適用するには、やはりそのインターフェースの条件を確立する必要があります。

## `core.math` に同梱されているキャリアプロトコル {#carrier-protocols-shipped-in-core-math}

`core.math.s_definable.class_s_s`、`core.math.absolute_layer`、`core.math.strata`、`core.math.diakrisis_primitive` などのモジュールは、キャリアインターフェースを提供します。それらの名前や真偽値アクセサは、対応する数学的結果を認証するものではありません。例えば、非負の閉包深度フィールドがあっても、表現と閉包の証明がなければ、意味論的閉包クラスに属することを確立したことにはなりません。

## 集約 `theorem` 宣言 {#aggregator-theorem-declarations}

名前付きの結果を組み合わせるには、それらの適用の正確な型と前提を検査する必要があります。`apply` グラフ内のすべての依存関係を解決することは有用ですが、集約された結論を証明するものではありません。一部の依存関係がすでに有効なネイティブ証明書を持っている場合でも同じ規則が適用されます。それらの判断は、集約証明で使用される言明と一致しなければなりません。

## 関連サーフェス {#related-surfaces}

- [証明のエクスポート](./proof-export.md): 受理される形式とソースに紐付いた認証。
- [フレームワーク公理](./framework-axioms.md): 明示的な信頼インベントリ。
- [カーネルモジュールマップ](./kernel-module-map.md): チェッカーと診断モジュール。
- [監査プロトコル](../architecture-types/audit-protocol.md): ゲートごとの証拠と終了動作。
