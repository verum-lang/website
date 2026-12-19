---
sidebar_position: 16
title: 外部システムからのインポート
description: "Verum ドキュメント：外部システムからのインポート。"
locale: "ja"
canonicalId: "tooling/foreign-import"
canonicalSha256: "f0fa73c56dc9f6be"
slug: "/ja/docs/tooling/foreign-import"
---

# `verum foreign-import` — Coq / Lean4 / Mizar / Isabelle 定理の読み込み {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` は**クロスフォーマットエクスポートの逆操作**です。Coq / Lean4 / Mizar / Isabelle のソースファイルを読み込み、インポートされた定理ごとに `@axiom` 本体の宣言を 1 つ持つ Verum の `.vr` スケルトンを出力し、`@framework(<system>, "<source>:<line>")` を通じて元のソースへの帰属を付与します。

その後、ユーザーまたは LLM タクティックが Verum のタクティックで証明本体を埋めるか、あるいは `@axiom` を残して外部システムを信頼境界として扱います。いずれの場合も**引用チェーンは保持され**、`verum audit --framework-axioms` によってコーパス内の外部システム帰属定理をすべて抽出できます。

## メンタルモデル {#mental-model}

Verum のコーパスと外部コーパスは、同じ定理を異なる基礎論的視点から記述しています。インポートにより外部コーパスが **Verum ソースから到達可能**になります。Lean4 の `Mathlib.Algebra.Group.Basic` ファイルは、Lean の定理ごとに 1 つの Verum 定理スケルトンを持つ `.vr` ファイルに変換され、（a）Verum のタクティックで証明を完了する、または（b）Lean を信頼境界として維持しつつ `@axiom` 経由で公理として認める準備が整います。

## サブコマンド {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` システムタグ {#from-system-tag}

正規名とエイリアスは次のとおりです。

| 正規名 | エイリアス | ソース拡張子 |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| フォーマット | 出力 |
|---|---|
| `skeleton`（デフォルト） | プロジェクトにそのままコピーできる完全な `.vr` ソース。 |
| `json` | ツール向けの構造化ペイロード。インポートされた各定理について `name`、`kind`、`line`、`statement`、`framework_citation` を列挙します。 |
| `summary` | 人間が読める形式の件数と名前の一覧。 |

### `--out` {#out}

`--out` を指定しない場合、出力は標準出力に送られます。`--out <PATH>` を指定するとディスクに書き込まれます。

## 使用例 {#examples}

### Coq ファイルのインポート {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

次に、（コメントとして保持されている）元の Coq の命題文を Verum の命題へと翻訳し、`proof by axiom` を Verum のタクティック本体で置き換えます。

### Lean4 / Mathlib ファイルのインポート {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr には Mathlib の各定理に対応する
# `@axiom` 本体の Verum 宣言が 1 つずつ格納され、元の行番号への
# 帰属情報が保持されます。
```

### ツール向けの JSON 出力 {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### サマリー出力 {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## システムごとの抽出コントラクト {#per-system-extraction-contract}

V0 のインポーターは**命題文（statement）**（シグネチャ + 命題）を抽出します。証明本体は `@axiom` として扱われます。命題文レベルの抽出は外部の定理インベントリを Verum コーパスに取り込むには十分であり、完全な証明項の変換は今後の課題です。

### Coq {#coq}

トップレベルキーワード `Theorem` / `Lemma` / `Corollary` / `Axiom` / `Definition` を認識します。命題文は名前の後の `:` から終端の `.`（Coq の文終端記号）まで続きます。`(* ... *)` コメントは抽出前に取り除かれます。

### Lean 4 {#lean-4}

`theorem` / `lemma` / `axiom` / `def` を認識します。命題文は名前の後の `:` から `:=`（証明区切り記号）まで続きます。`:=` がない場合（公理）は行末で停止します。`-- ...` 行コメントは抽出前に取り除かれます。

### Mizar {#mizar}

`theorem` / `definition` を認識します。命題文は次の `;`（Mizar の文終端記号）まで続きます。`:: ...` 行コメントは抽出前に取り除かれます。

### Isabelle/HOL {#isabelle-hol}

`theorem` / `lemma` / `axiomatization` を認識します。命題文は次の `proof` / `by` / `apply` キーワード（証明本体の開始位置）まで続きます。`(* ... *)` ブロックコメントは抽出前に取り除かれます。

## 検証コントラクト — `verum foreign-import` {#validation-contract}

| ルール | エラー |
|---|---|
| `--from` が正規名 / エイリアス一覧にない | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` が `skeleton`/`json`/`summary` でない | `--format must be 'skeleton', 'json', or 'summary'` |
| ソースファイルが存在しない | I/O エラーが標準エラーに出力され、非ゼロの終了コードで終了します。 |

## 再現性エンベロープ {#reproducibility-envelope}

`@framework(<system>, "<source>:<line>")` による帰属情報は Verum の監査パイプラインまで引き継がれます。`verum audit --framework-axioms` はインポートされたすべての定理をソースシステム別にグループ化して一覧表示するため、査読者は Verum がどの定理をどの外部基礎体系に委譲しているかを正確に把握できます。自動論文ジェネレーターと組み合わせることで、公開される成果物は外部システムのソースを第一級の信頼境界として引用します。

## 双方向の再現性 {#bidirectional-reproducibility}

`verum export` と組み合わせることで、このコマンドは基礎体系に中立なループを閉じます。

```text
   外部ソース                     Verum コーパス                 外部ターゲット
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Verum 側の証明本体
                                      │  （または @axiom として保持）
```

Verum で証明された定理は Lean にエクスポートでき、Lean で証明された定理は Verum にインポートして Verum のカーネルで（再）証明できます。どの段階であれ不一致が生じればチェーンのどこかにバグがあることを意味するため、**クロスシステム整合性チェック**ではこのラウンドトリップ恒等性を利用して、どちらかのシステムのカーネルに潜むバグを炙り出します。

## CI での利用 {#ci-usage}

```bash
# 日次の Mathlib インポート：最新の Mathlib を取得し、Verum の
# 公理スケルトンを再生成し、`verum audit --framework-axioms` を実行して
# 昨日のインポートからの差分を確認します。
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## 相互参照 {#cross-references}

- **[検証 → 証明のエクスポート](/ja/docs/verification/proof-export)** — 逆方向（Verum → 外部）の処理です。
- **[検証 → フレームワーク公理](/ja/docs/verification/framework-axioms)** — `@framework(...)` による帰属の意味と、監査機能がそれをどのように利用するかを説明します。
- **[自動論文ジェネレーター](/ja/docs/tooling/auto-paper)** — インポートされたすべての定理は、ソースシステムの帰属情報付きでレンダリングされた論文に掲載されます。
- **[検証 → 証明コーパス](/ja/docs/verification/proof-corpora)** — コーパスレベルの規約（ファイルレイアウト、帰属、ハイジーン）です。
