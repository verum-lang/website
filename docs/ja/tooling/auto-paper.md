---
sidebar_position: 15
title: 自動論文生成ツール
description: "Verum ドキュメント：自動論文生成ツール。"
locale: "ja"
canonicalId: "tooling/auto-paper"
canonicalSha256: "c25171b75b70b0e1"
slug: "/ja/docs/tooling/auto-paper"
---

# `verum doc-render` — 自動論文ドキュメント生成ツール {#verum-doc-render-auto-paper-documentation-generator}

Verum コーパスは、形式証明であると同時に論文草稿でもあります。このツールが登場する以前は、
プロジェクト側で `.vr` コーパスとは別に `paper.tex` を管理する必要がありました。
つまり信頼できる唯一の情報源（Single Source of Truth）が 2 つに分裂し、形式証明と人間向けの文章を手動で同期するリスクを抱えていたのです。
**`verum doc-render` はコーパスを信頼できる唯一の情報源にします**。公開されているすべての
`@theorem` / `@lemma` / `@corollary` / `@axiom` 宣言を走査し、型付きレコードへ射影して、
`.vr` ファイルから直接 Markdown / LaTeX / HTML を出力します。

## 出力される成果物 {#what-you-get}

- **LaTeX** — arXiv / Zenodo テンプレート互換の論文草稿です。
  各宣言は標準的な `theorem` / `lemma` / `corollary` / `axiom` 環境と、
  相互参照可能な `\label` を使用します。公理（axiom）には `\begin{proof}` を出力しません。
- **Markdown** — CommonMark 準拠の Web 向け出力です。ページ上部の目次（TOC）、
  アンカー ID、番号付きの証明ステップ一覧、およびインラインのクロージャハッシュ注記を含みます。
- **HTML** — 宣言ごとにセマンティックな `<article class="verum-item verum-{kind}">` を生成し、
  アンカー ID とトップレベルナビゲーションを備えます。
  静的サイトジェネレーターへそのまま組み込めます。
- **DOT / JSON 引用グラフ** — 各定理の推移的な引用閉包を Graphviz の有向グラフ
  （またはエッジリスト JSON）として出力します。
- **壊れた相互参照の監査** — 未解決の `apply X;` / `\ref{X}` 参照が 1 つでもあると
  非ゼロの終了コードで失敗する CI ゲートです。

## サブコマンドリファレンス {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

フォーマットのエイリアス：

- `md` → `markdown`
- `tex` → `latex`

`--public` は対象コーパスを `public` 可視性の宣言のみに制限します
（デフォルトではプロジェクト内部の補題を含め、到達可能なすべてを出力します）。

`--out <PATH>` はレンダリングされたコーパスをディスクへ書き出します。指定しない場合は
標準出力（stdout）へ出力されます。

### `render` {#render}

コーパス全体を単一のドキュメントとしてレンダリングします。Markdown の出力例：

````markdown
# Verum corpus — formal statements

Auto-generated from 142 declaration(s).  Each statement carries a
kernel-cert hash; readers can re-check via `verum cache-closure decide`.

## Table of contents

- [theorem — yoneda_full_faithful](#theorem-yoneda-full-faithful)
- [lemma — succ_pos_lemma](#lemma-succ-pos-lemma)
- ...

---

## <a id="theorem-yoneda-full-faithful"></a>Theorem `yoneda_full_faithful`

The Yoneda embedding `Y : C -> [C^op, Set]` is fully faithful.

**Signature:**

```verum
theorem yoneda_full_faithful(...)
```

**Statement (ensures):**

- `forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))`

**Proof:**

1. `intro`
2. `apply yoneda_lemma`
3. `auto`

**Cites:** [`yoneda_lemma`](#ref:yoneda_lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

同じ項目に対する LaTeX 出力：

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda_full_faithful}
The Yoneda embedding ...

\(\text{forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))}\)
\end{theorem}
\begin{proof}
\begin{enumerate}
\item \texttt{intro}
\item \texttt{apply yoneda\_lemma}
\item \texttt{auto}
\end{enumerate}
\end{proof}
\textbf{Framework citations:} \emph{lurie\_htt}: HTT 6.2.2.7
\textit{Closure hash:} \texttt{7b2a90c4...}
```

HTML 出力では、LaTeX の `\label` や Markdown のアンカーと一致するアンカー ID を持つ
`<article>` ブロックが出力されます。
これにより、**3 つのフォーマットすべてで安定した相互参照が機能します**。

### `graph` {#graph}

引用グラフ（`引用元 → 引用先`）を出力します。ノードは項目の種類に応じて色分けされます：

- theorem → ライトブルー（`lightblue`）
- lemma → ライトグリーン（`lightgreen`）
- corollary → ライトイエロー（`lightyellow`）
- axiom → ライトグレー（`lightgrey`）

```bash
$ verum doc-render graph --format dot
digraph corpus_citations {
  rankdir=LR;
  node [shape=box, style=filled];
  "yoneda_full_faithful" [fillcolor=lightblue, label="yoneda_full_faithful (theorem)"];
  "yoneda_lemma" [fillcolor=lightgreen, label="yoneda_lemma (lemma)"];
  "yoneda_full_faithful" -> "yoneda_lemma";
}
```

Graphviz へパイプして SVG / PNG を生成できます：

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

JSON 出力はエッジリスト形式であり、独自の可視化ツールで活用できます：

```json
{
  "schema_version": 1,
  "item_count": 142,
  "edges": [
    { "from": "yoneda_full_faithful", "to": "yoneda_lemma" },
    { "from": "yoneda_full_faithful", "to": "presheaf_completeness_lemma" }
  ]
}
```

### `check-refs` {#check-refs}

壊れた引用を監査します。証明本体内の `apply X;` のうち、その `X` がコーパス内の
他の項目へ解決されないものはすべて未解決参照（ダングリング参照）とみなされます。
CI での利用に適しており、壊れた引用が 1 つでもあれば非ゼロの終了コードを返します。

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

JSON 出力：

```json
{
  "schema_version": 1,
  "item_count": 142,
  "broken_count": 2,
  "broken": [
    { "citing_item": "yoneda_full_faithful",
      "broken_target": "presheaf_completeness_lemma" },
    { "citing_item": "msfs_theorem_10_4",
      "broken_target": "ac_oc_lemma" }
  ]
}
```

## 再現性エンベロープ {#reproducibility-envelope}

レンダリングされた各命題には、オプションで**クロージャハッシュ**が付与されます。
これは [`cache-closure`](/ja/docs/tooling/incremental-cache) キャッシュで使用されるものと同一のハッシュです。
レンダリングされた論文の読者は、次のコマンドを実行できます：

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<論文からコピー>" \
    --body "<論文からコピー>" \
    --cite framework_lurie_htt
```

これにより、読んでいる命題がカーネル検証済みの命題そのものであることを確認できます。
レンダリングされた主張とカーネル成果物の双方が同一のフィンガープリントから生成されるため、
乖離が生じる可能性がなくなり、LaTeX と Verum の二重管理リスクが解消されます。

## 引用抽出 {#citation-extraction}

レンダラーは、証明本体から名前の形状マッチングによって引用を抽出します：

- `_lemma`、`_thm`、`_theorem`、`_axiom` で終わる識別子。
- `lemma_`、`thm_` で始まる識別子。

偽陰性（取りこぼし）は許容されます（引用グラフは過大評価ではなく過小評価の側に倒れます）。
偽陽性（誤検出）はバリデータ上で（解決不能な名前として）壊れた参照として検出されます。
つまり、*認識しやすい接尾辞や接頭辞を補題の名前に付ける*という規約に従うことで、
証明が自動的にドキュメント化されるというメリットがあります。

## 可視性フィルタリング {#visibility-filtering}

`--public` は本番環境で最もよく使われるオプションであり、`public` とマークされた宣言のみに
出力を制限します。プロジェクト内部の補題はコーパス内に留まり（IDE 上では引き続き参照可能）、
公開される論文には含まれません。

```verum
public theorem yoneda_full_faithful(...)
    ensures /* ... */
    proof by /* ... */;

// 内部ヘルパーであり、論文草稿には出力されません。
lemma yoneda_internal_step(...)
    ensures /* ... */
    proof by /* ... */;
```

## 典型的な CI ワークフロー {#typical-ci-workflow}

```bash
# マージ前ゲート：壊れた引用があるとビルドが失敗します。
verum doc-render check-refs

# リリース時：論文成果物を再生成します。
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

このリリースワークフローは `verum verify --closure-cache` を実行する同じジョブに
組み込むことができ、CI 実行のたびに再検証済みの論文草稿を生成できます。

## 相互参照 {#cross-references}

- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — すべてのコンビネータは安定した
  `doc_anchor` を持っており、証明ステップを埋め込む際にレンダラーがフォーマット横断で安定した
  ハイパーリンクを生成するために使用します。
- **[インクリメンタルキャッシュ](/ja/docs/tooling/incremental-cache)** — 再現性エンベロープを支える
  クロージャハッシュの仕組みです。
- **[検証 → 証明コーパス](/ja/docs/verification/proof-corpora)**
  — コーパスレベルの規約（ファイル配置、フレームワーク帰属、証明の誠実性）です。
- **[検証 → 証明エクスポート](/ja/docs/verification/proof-export)**
  — 直交するエクスポートパイプライン（Coq / Lean / Dedukti / Metamath 向けの命題のみの証明書）です。
