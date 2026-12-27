---
sidebar_position: 15
title: 自動論文產生器
description: "Verum 文件：自動論文產生器。"
locale: "zh-tw"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/zh-tw/docs/tooling/auto-paper"
---

# `verum doc-render` — 自動論文文件產生器 {#verum-doc-render-auto-paper-documentation-generator}

Verum 語料庫同時扮演形式化證明與論文草稿的雙重角色。
**`verum doc-render` 讓 `.vr` 語料庫成為單一事實來源**：
它會走訪專案中的每一個 `theorem`、`lemma`、`corollary` 與 `axiom` 宣告
（或透過 `--public` 僅處理 `public` 宣告），將每個項目投影為具備型別的 `DocItem`，
並直接從您的 `.vr` 檔案輸出 Markdown、LaTeX 或 HTML。

## 快速開始 {#quick-start}

在單一 `.vr` 檔案中結合獨立定理與可執行輔助函式，讓 `verum doc-render` 直接將其投影為 LaTeX、Markdown、HTML 或引用圖：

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

## 產出內容 {#what-you-get}

- **LaTeX** — 與 arXiv / Zenodo 範本相容的論文草稿主體。
  每個宣告都使用標準的 `theorem` / `lemma` / `corollary` / `axiom` 環境，
  並帶有可交叉參考的 `\label`。公理不會輸出 `\begin{proof}`。
- **Markdown** — 相容 CommonMark 的網頁輸出，包含頁首目錄（TOC）、
  錨點 ID、帶編號的證明步驟清單，以及選用的閉包雜湊標註。
- **HTML** — 每個宣告對應一個語意化的 `<article class="verum-item verum-{kind}">`，
  附帶錨點 ID 與頂層導覽，可直接放入靜態網站產生器中使用。
- **DOT / JSON 引用圖** — 以 Graphviz 有向圖（或邊清單 JSON）呈現每個宣告的引用邊。
- **無效交叉參考稽核** — 作為 CI 閘門驗證語料庫的引用完整性，
  若發現任何懸空參考則以非零狀態碼結束。

## 子命令參考 {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

格式別名：

- `md` → `markdown`
- `tex` → `latex`

`--public` 會將語料庫限制為僅包含公開可見性（public-visibility）的宣告
（預設會輸出所有可達宣告，包含專案內部的引理）。

`--out <PATH>` 會將算繪後的語料庫寫入磁碟；未指定時則輸出至標準輸出（stdout）。

### `render` {#render}

將整個語料庫算繪為單一文件。Markdown 輸出範例：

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

同一項目的 LaTeX 輸出：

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

HTML 輸出會產生對應的 `<article>` 區塊，其 `id` 屬性衍生自 `<kind>:<name>`
（Markdown 會將非英數字元正規化為 `-`，LaTeX 會在 `\label` 中跳脫底線，
而 HTML 則保留 `<kind>:<name>`）。

在目前的 CLI 投影實作（`crates/verum_cli/src/commands/doc_render.rs`）中，
簽章會格式化為 `<kind> <name>(...)`，`requires` / `ensures` 子句與最多 50 行證明主體
會從剖析後的 AST 投影而出，`@framework(...)` 屬性會填入框架引用，
而 `docstring`、`closure_hash` 與 `source_line` 則預設為空字串 / `None` / `1`，
除非透過 `verum_verification::doc_render` 程式庫 API 在 `DocItem` 上明確提供。

### `graph` {#graph}

引用關係圖：`引用者 → 被引用者`。節點依項目種類著色：

- theorem → 淺藍色（light blue）
- lemma → 淺綠色（light green）
- corollary → 淺黃色（light yellow）
- axiom → 淺灰色（light grey）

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

透過管線傳給 Graphviz 即可產生 SVG / PNG：

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

JSON 輸出為邊清單——適合用於自訂視覺化工具：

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

使用 `DocCorpus::validate_cross_refs` 驗證整個語料庫的交叉參考：
任何未對應到另一個語料庫項目的引用目標都會被回報為無效，並以非零狀態碼結束。
請注意，當 CLI 從 `.vr` 檔案建置語料庫時，其雙趟（two-pass）AST 收集器會根據
投影出的語料庫允許清單過濾證明引用；透過 `verum_verification::doc_render`
直接建構或反序列化 `DocCorpus` 的呼叫端，也可以驗證任意的引用清單。

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

JSON 輸出：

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

## 可重現性封套 {#reproducibility-envelope}

每個 `DocItem` 都可以攜帶一個選用的**閉包雜湊**（`closure_hash`）——
其雜湊格式與 [`verum cache-closure`](/zh-tw/docs/tooling/incremental-cache) 所使用的相同。
當算繪項目中填有此雜湊值時，已算繪論文的讀者可以執行：

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

以對照本機閉包快取來檢查該陳述。CLI 的 `verum doc-render render` 投影目前
會將 `closure_hash` 保持為未設定（`None`）；若要在算繪輸出中嵌入閉包雜湊，
請透過 `verum_verification::doc_render` 填入 `DocItem.closure_hash`。

## 引用擷取 {#citation-extraction}

引用擷取會對剖析後的 AST 執行兩趟走訪：

1. **建立允許清單**（`build_citation_allowlist`）——收集語料庫中每個已投影的
   `theorem`、`lemma`、`corollary` 與 `axiom` 的裸名稱（若啟用 `--public` 則受其限制）。
2. **AST 證明走訪**（`collect_proof_citations`）——走訪每個證明主體中的策略位置
   （`apply`、`rewrite`、`exact`、`simp`、`auto with [...]`、`unfold`、
   結構化的 `have`/`show`/`suffices`/`calc`/`cases` 步驟以及運算式），
   將限定路徑投影為其最終區段，依語料庫允許清單進行過濾，並捨棄自我引用。

由於擷取作業是在具備型別的 AST 上執行，而非依賴識別字命名啟發式規則，
因此宣告不需要任何特殊前綴或後綴即可出現在引用圖中。

## 可見性篩選 {#visibility-filtering}

`--public` 會將輸出限制為標記為 `public` 的宣告。
專案內部的引理仍保留在語料庫中（您的 IDE 依然能看見它們），
但不會出現在發表的論文中。

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Internal helper, excluded when --public is passed.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## 典型 CI 工作流程 {#typical-ci-workflow}

```bash
# Pre-merge gate: broken citations fail the build.
verum doc-render check-refs

# On release: regenerate paper artefacts.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

釋出工作流程可以接入與執行 `verum verify --closure-cache` 相同的作業中，
確保每次 CI 執行都在重新產生算繪輸出之前先驗證整個語料庫。

## 交叉參考 {#cross-references}

- **[策略目錄](/zh-tw/docs/tooling/tactic-catalogue)** — 證明主體內使用的
  策略組合子參考（預設算繪器會將證明步驟輸出為純程式碼項目）。
- **[增量快取](/zh-tw/docs/tooling/incremental-cache)** — 驅動可重現性封套的
  閉包雜湊機制。
- **[驗證 → 證明語料庫](/zh-tw/docs/verification/proof-corpora)**
  — 語料庫層級的慣例（檔案配置、框架歸屬、證明誠實性）。
- **[驗證 → 證明匯出](/zh-tw/docs/verification/proof-export)**
  — 匯出狀態與產出邊界（`verum export` 目前僅啟用 `typed-ir` 與 `owl2-fs`，並在寫入前拒絕 Coq、Lean、Dedukti、Agda 與 Metamath 等外部證明目標；若需經檢查的原生證明項，請使用[原生證明重播](/zh-tw/docs/tooling/native-proof-replay)）。
