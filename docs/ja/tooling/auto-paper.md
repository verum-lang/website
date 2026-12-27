---
sidebar_position: 15
title: 自動論文生成ツール
description: "Verum ドキュメント：自動論文生成ツール。"
locale: "ja"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/ja/docs/tooling/auto-paper"
---

# `verum doc-render` — 自動論文ドキュメント生成ツール {#verum-doc-render-auto-paper-documentation-generator}

Verum コーパスは、形式証明であると同時に論文草稿としても機能します。
**`verum doc-render` は `.vr` コーパスを信頼できる唯一の情報源（Single Source of Truth）にします**。
プロジェクト内のすべての `theorem`、`lemma`、`corollary`、`axiom` 宣言
（`--public` 指定時は `public` 宣言のみ）を走査し、各項目を型付きの `DocItem` へ射影して、
`.vr` ファイルから直接 Markdown、LaTeX、または HTML を出力します。

## クイックスタート {#quick-start}

`verum doc-render` が LaTeX、Markdown、HTML、または引用グラフへ直接射影できる、自己完結した定理と実行可能ヘルパーを含む `.vr` ファイルの例です。

```verum
/// Additivity of nonnegative sums — a theorem declaration projected by `verum doc-render`.
theorem add_zero_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn sum_range(limit: Int) -> Int {
    let mut acc = 0;
    let mut i = 1;
    while i <= limit {
        acc = acc + i;
        i = i + 1;
    }
    acc
}

fn main() {
    let total = sum_range(5);
    assert_eq(total, 15);
    print(f"auto-paper corpus item verified: sum(1..=5) = {total}");
}
```

## 出力される成果物 {#what-you-get}

- **LaTeX** — arXiv / Zenodo テンプレート互換の論文草稿です。
  各宣言は標準的な `theorem` / `lemma` / `corollary` / `axiom` 環境と、
  相互参照可能な `\label` を使用します。公理（axiom）には `\begin{proof}` を出力しません。
- **Markdown** — CommonMark 準拠の Web 向け出力です。ページ上部の目次（TOC）、
  アンカー ID、番号付きの証明ステップ一覧、およびオプションのクロージャハッシュ注記を含みます。
- **HTML** — 宣言ごとにセマンティックな `<article class="verum-item verum-{kind}">` を生成し、
  アンカー ID とトップレベルナビゲーションを備えます。
  静的サイトジェネレーターへそのまま組み込めます。
- **DOT / JSON 引用グラフ** — 各宣言の引用エッジを Graphviz の有向グラフ
  （またはエッジリスト JSON）として出力します。
- **壊れた相互参照の監査** — コーパス内の引用を検証し、未解決参照が 1 つでもあると
  非ゼロの終了コードで終了する CI ゲートです。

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

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

同じ項目に対する LaTeX 出力：

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda\_full\_faithful}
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

HTML 出力では、`<kind>:<name>` から導出された `id` 属性を持つ対応する
`<article>` ブロックが出力されます（Markdown は非英数字を `-` に正規化し、
LaTeX は `\label` 内のアンダースコアをエスケープし、HTML は `<kind>:<name>` を
そのまま保持します）。

現在の CLI 射影（`crates/verum_cli/src/commands/doc_render.rs`）では、
シグネチャは `<kind> <name>(...)` として整形され、パース済み AST から
`requires` / `ensures` 節と最大 50 行の証明本体が射影され、`@framework(...)`
属性がフレームワーク引用に反映されます。また、`docstring`、`closure_hash`、
および `source_line` は、`verum_verification::doc_render` ライブラリ API を
通じて `DocItem` に設定されない限り、空文字列 / `None` / `1` が既定値となります。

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

`DocCorpus::validate_cross_refs` を用いてコーパス全体の相互参照を検証します。
他のコーパス項目と一致しない引用先はすべて壊れた参照として報告され、非ゼロ終了コードで
終了します。CLI が `.vr` ファイルからコーパスを構築する際、2 パス AST コレクタが
射影済みコーパスの許可リストに対して証明引用をフィルタリングする点に注意してください。
`verum_verification::doc_render` を介して `DocCorpus` を直接構築またはデシリアライズする
呼び出し元は、任意の引用リストを検証することもできます。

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

各 `DocItem` にはオプションの**クロージャハッシュ**（`closure_hash`）を付与できます。
これは [`verum cache-closure`](/ja/docs/tooling/incremental-cache) が使用するのと同じハッシュ形式です。
レンダリング項目にこれが設定されている場合、レンダリングされた論文の読者は次のコマンドを実行できます：

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<論文からコピー>" \
    --body "<論文からコピー>" \
    --cite framework_lurie_htt
```

これにより、ローカルのクロージャキャッシュに対して命題を確認できます。現在の
CLI による `verum doc-render render` 射影では `closure_hash` は未設定（`None`）のままとなるため、
レンダリング出力にクロージャハッシュを埋め込む場合は `verum_verification::doc_render` 経由で
`DocItem.closure_hash` を設定してください。

## 引用抽出 {#citation-extraction}

引用抽出は、パース済み AST に対する 2 パス処理で実行されます：

1. **許可リストの構築**（`build_citation_allowlist`）— コーパス内のすべての射影済み
   `theorem`、`lemma`、`corollary`、`axiom` の裸の名前を収集します（`--public` が有効な場合はその対象に限定されます）。
2. **AST 証明走査**（`collect_proof_citations`）— タクティック位置（`apply`、`rewrite`、
   `exact`、`simp`、`auto with [...]`、`unfold`、構造化された `have`/`show`/`suffices`/`calc`/`cases`
   ステップ、および式）にわたって各証明本体を訪問し、修飾パスを末尾セグメントに射影して、
   コーパス許可リストでフィルタリングし、自己引用を除外します。

抽出は識別子の命名ヒューリスティックではなく型付き AST 上で動作するため、
引用グラフに含めるために宣言へ特別な接頭辞や接尾辞を付ける必要はありません。

## 可視性フィルタリング {#visibility-filtering}

`--public` は `public` とマークされた宣言のみに出力を制限します。
プロジェクト内部の補題はコーパス内に留まり（IDE 上では引き続き参照可能）、
公開される論文には含まれません。

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// 内部ヘルパー。--public 指定時は除外されます。
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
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
組み込むことができ、レンダリング出力を再生成する前に毎回 CI 実行でコーパスを検証できます。

## 相互参照 {#cross-references}

- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — 証明本体内で使用される
  タクティックコンビネータのリファレンスです（デフォルトのレンダラーは証明ステップを
  プレーンなコード項目として出力します）。
- **[インクリメンタルキャッシュ](/ja/docs/tooling/incremental-cache)** — 再現性エンベロープを支える
  クロージャハッシュの仕組みです。
- **[検証 → 証明コーパス](/ja/docs/verification/proof-corpora)**
  — コーパスレベルの規約（ファイル配置、フレームワーク帰属、証明の誠実性）です。
- **[検証 → 証明エクスポート](/ja/docs/verification/proof-export)**
  — エクスポートの現状と成果物の境界（`verum export` は現在 `typed-ir` と `owl2-fs` を有効化しており、Coq、Lean、Dedukti、Agda、Metamath などの外部証明ターゲットは書き込み前に拒否します。検査済みネイティブ証明項には[ネイティブ証明リプレイ](/ja/docs/tooling/native-proof-replay)を使用してください）。
