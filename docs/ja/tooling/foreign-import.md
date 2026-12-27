---
sidebar_position: 16
title: 外部システムからのインポート
description: "Verum ドキュメント：外部システムからのインポート。"
locale: "ja"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/ja/docs/tooling/foreign-import"
---

# `verum foreign-import` — Coq / Lean 4 / Mizar / Isabelle 定理の読み込み {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` は Coq、Lean 4、Mizar、または Isabelle のソースファイルを読み込み、抽出された各命題文に対して Verum の `.vr` 宣言スケルトンを出力し、`@framework(<tag>, "<source>:<line>")` を通じて元のソースファイルおよび行番号への帰属を付与します。

theorem、lemma、および corollary のスケルトンは、プレースホルダーの `proof by axiom;` 本体付きで出力されます。その後、（コメントとして保持されている）元の外部命題文を Verum の命題へと翻訳し、`proof by axiom;` を Verum の証明で置き換えるか、あるいは宣言を公理として認めたまま残し、外部システムを信頼境界として扱います。いずれの場合も**引用チェーンは保持され**、`verum audit --framework-axioms` によってコーパス内の外部システム帰属宣言をすべて抽出できます。

## クイックスタート {#quick-start}

固定長符号なしフィールド（`UInt32`）を持つ C-ABI 互換の `@repr(C)` ヘッダ構造体を定義し、
Verum 内でレイアウト値を直接検証します：

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## メンタルモデル {#mental-model}

Verum のコーパスと外部コーパスは、同じ定理を異なる基礎論的視点から記述しています。インポートにより外部の定理インベントリが **Verum ソースから到達可能**になります。Lean 4 の `Mathlib.Algebra.Group.Basic` ファイルは、抽出された Lean の定理ごとに 1 つの Verum 宣言スケルトンを持つ `.vr` ファイルに変換され、（a）翻訳して Verum の証明で解消する、または（b）Lean を明示的な信頼境界としつつ外部帰属の認容（admission）として保持する準備が整います。

## サブコマンド {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` システムタグ {#from-system-tag}

正規名、受け入れられるエイリアス、および出力される `@framework` タグは次のとおりです：

| 正規名 | エイリアス | ソース拡張子 | 出力される `@framework` タグ |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

命題文インポーターを備えているのはこれら 4 つのシステムのみです（`verum foreign-import` は Agda、Dedukti、Metamath のソースファイルはインポートしません）。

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
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="インポートされた axiom 宣言の編集"}
Verum 文法（`axiom_decl`）では、`axiom` 宣言は `;` で直接終端し、`proof by` 節を取りません（証明本体を取るのは `theorem`、`lemma`、および `corollary` 宣言のみです）。現在のスケルトン出力器は、`public axiom` スケルトンを含むすべての出力宣言に一律に `proof by axiom;` を付加し、生成されるヘッダーコメント内で `@axiom` に言及します（Verum には `@axiom` 属性はなく、`axiom` は単独の宣言キーワードです）。`public axiom` エントリを含むインポート済みファイルをコンパイルする際は、各 `axiom` が `;` で終わるように末尾の `proof by axiom;` 節を取り除いてください。
:::

次に、（コメントとして保持されている）元の Coq の命題文を Verum の命題へと翻訳し、theorem や lemma 上の `proof by axiom;` を Verum のタクティック本体で置き換えます。

### Lean 4 / Mathlib ファイルのインポート {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr には抽出された Mathlib 項目ごとに
# 1 つのスケルトン Verum 宣言が格納され、
# @framework(lean_mathlib4, "<source>:<line>") を通じて帰属が付与されます。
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

インポーターは**命題文（statement）**（宣言種別、名前、スコープパス、ソース行、およびそのままの外部命題文テキスト）を抽出します。証明本体は変換されず、`proof by axiom;` プレースホルダーとして出力されます（`Definition` / `def` 項目は不透明な `axiom` スケルトンへマッピングされます）。命題文レベルの抽出により外部の定理インベントリを Verum コーパスに取り込めますが、完全な証明項の変換は未実装です。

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

## `verum export` との関係 {#relationship-to-verum-export}

`verum foreign-import` は、外部の Coq、Lean 4、Mizar、および Isabelle ファイルから Verum `.vr` スケルトンへの**単方向の命題文インポートワークフロー**です：

```text
   外部ソース                     Verum コーパス                   Verum ネイティブ検査
   (Coq / Lean 4 /                (@framework 帰属付きの            (verum verify /
    Mizar / Isabelle)              .vr スケルトン)                  ネイティブ証明リプレイ)
       │                              │                                │
       │  verum foreign-import        │  命題文を翻訳し、               │
       └────────────────────────────► │  `proof by axiom;` を置換 ───► │
```

これは現在、`verum export` との双方向ラウンドトリップループを形成して**いません**。厳密に命題文を保存する証明変換がまだ実装されていないため、`verum export` は `typed-ir` と `owl2-fs` を有効にし、出力ファイルを作成する前に外部証明ターゲット（`coq`、`lean`、`dedukti`、`agda`、および `metamath`）を**拒否**します。エクスポートの境界については **[検証 → 証明のエクスポート](/ja/docs/verification/proof-export)** を、翻訳した証明を Verum でネイティブに再検査する方法については **[ネイティブ証明リプレイ](/ja/docs/tooling/native-proof-replay)** を参照してください。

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

- **[検証 → 証明のエクスポート](/ja/docs/verification/proof-export)** — 現在のエクスポート境界（`verum export` は `typed-ir` と `owl2-fs` を有効にし、書き込み前に外部証明ターゲット `coq`、`lean`、`dedukti`、`agda`、`metamath` を拒否します）。
- **[検証 → フレームワーク公理](/ja/docs/verification/framework-axioms)** — `@framework(...)` による帰属の意味と、監査機能がそれをどのように利用するかを説明します。
- **[自動論文ジェネレーター](/ja/docs/tooling/auto-paper)** — インポートされたすべての定理は、ソースシステムの帰属情報付きでレンダリングされた論文に掲載されます。
- **[検証 → 証明コーパス](/ja/docs/verification/proof-corpora)** — コーパスレベルの規約（ファイルレイアウト、帰属、ハイジーン）です。
