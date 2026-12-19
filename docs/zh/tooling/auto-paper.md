---
sidebar_position: 15
title: 自动论文生成器
description: "Verum 文档：自动论文生成器。"
locale: "zh"
canonicalId: "tooling/auto-paper"
canonicalSha256: "c25171b75b70b0e1"
slug: "/zh/docs/tooling/auto-paper"
---

# `verum doc-render` — 自动论文文档生成器 {#verum-doc-render-auto-paper-documentation-generator}

Verum 语料库**既是形式化证明，也是论文草稿**。在引入该工具之前，项目不得不在 `.vr` 语料库之外单独维护 `paper.tex`——两份事实来源导致形式化证明与人类自然语言叙述之间存在手动同步风险。**`verum doc-render` 让语料库成为唯一的事实来源**：它会遍历所有公开的 `@theorem` / `@lemma` / `@corollary` / `@axiom` 声明，将其投影为带类型的记录，并直接从 `.vr` 文件生成 Markdown / LaTeX / HTML 文档。

## 生成内容 {#what-you-get}

- **LaTeX** —— 兼容 arXiv / Zenodo 模板的论文草稿。每个声明均使用标准的 `theorem` / `lemma` / `corollary` / `axiom` 环境，并附带可交叉引用的 `\label`。公理不输出 `\begin{proof}`。
- **Markdown** —— 对 CommonMark 友好的网页输出，包含页首目录、锚点 ID、带编号的证明步骤列表以及内联闭包哈希标注。
- **HTML** —— 为每个声明生成语义化的 `<article class="verum-item verum-{kind}">`，附带锚点 ID 和顶层导航，可直接放入静态站点生成器中使用。
- **DOT / JSON 引用图** —— 以 Graphviz 有向图（或边列表 JSON）形式呈现每条定理的传递引用闭包。
- **断链交叉引用审计** —— 作为 CI 门禁，一旦发现任何悬空的 `apply X;` / `\ref{X}` 目标即返回非零退出码。

## 子命令参考 {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

格式别名：

- `md` → `markdown`
- `tex` → `latex`

`--public` 将语料库范围限制为仅公开可见的声明（默认会输出所有可达声明，包括项目内部引理）。

`--out <PATH>` 将渲染后的语料库写入磁盘；若省略则输出至标准输出（stdout）。

### `render` {#render}

将整个语料库渲染为单个文档。Markdown 输出示例：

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

同一条目的 LaTeX 输出：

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

HTML 输出会生成对应的 `<article>` 块，其锚点 ID 与 LaTeX 的 `\label` 及 Markdown 锚点保持一致——**三种格式之间的稳定交叉引用均可正常工作**。

### `graph` {#graph}

引用关系图：`citing → cited`。节点按条目类型着色：

- theorem → 浅蓝色
- lemma → 浅绿色
- corollary → 浅黄色
- axiom → 浅灰色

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

通过管道传给 Graphviz 即可生成 SVG / PNG：

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

JSON 输出为边列表格式——适用于自定义可视化工具：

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

审计断链引用：证明体中任何无法解析到其他语料库条目的 `apply X;` 都属于悬空引用。对 CI 友好：只要存在任何断链引用即返回非零退出码。

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

JSON 输出：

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

## 可复现性信封 {#reproducibility-envelope}

每个渲染后的陈述都附带一个可选的**闭包哈希（closure hash）**——与 [`cache-closure`](/zh/docs/tooling/incremental-cache) 缓存所使用的哈希相同。渲染论文的读者可以运行：

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

……从而确认他们所阅读的陈述正是经过内核检查的陈述。这消除了 LaTeX 与 Verum 双源不一致的风险：渲染出的断言与内核产物之间不可能出现漂移，因为二者来自同一个指纹。

## 引用提取 {#citation-extraction}

渲染器通过名称形态匹配从证明体中提取引用：

- 以 `_lemma`、`_thm`、`_theorem`、`_axiom` 结尾的标识符。
- 以 `lemma_`、`thm_` 开头的标识符。

漏报是可以接受的（引用图宁可少计也不会多计）。误报会在校验器中表现为断链引用（无法解析的名称）。这意味着遵循*为引理使用可识别后缀或前缀命名*的约定非常值得——你的证明将自动生成引用文档。

## 可见性过滤 {#visibility-filtering}

`--public` 是最常用的生产选项：它将输出限制为标记为 `public` 的声明。项目内部引理仍保留在语料库中（IDE 依然可见），但不会出现在公开发表的论文里。

```verum
public theorem yoneda_full_faithful(...)
    ensures /* ... */
    proof by /* ... */;

// 内部辅助引理，不导出到论文草稿。
lemma yoneda_internal_step(...)
    ensures /* ... */
    proof by /* ... */;
```

## 典型 CI 工作流 {#typical-ci-workflow}

```bash
# 合并前门禁：存在断链引用时构建失败。
verum doc-render check-refs

# 发布时：重新生成论文产物。
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

发布工作流可以接入运行 `verum verify --closure-cache` 的同一 CI 任务中，从而让每次 CI 运行都能生成一份重新检查过的论文草稿。

## 交叉参考 {#cross-references}

- **[策略目录](/zh/docs/tooling/tactic-catalogue)** —— 每个组合子都带有稳定的 `doc_anchor`；嵌入证明步骤时，渲染器会使用它们生成跨格式稳定的超链接。
- **[增量缓存](/zh/docs/tooling/incremental-cache)** —— 支撑可复现性信封的闭包哈希机制。
- **[验证 → 证明语料库](/zh/docs/verification/proof-corpora)** —— 语料库级规范（文件布局、框架归属、证明诚实性）。
- **[验证 → 证明导出](/zh/docs/verification/proof-export)** —— 正交的导出流水线（面向 Coq / Lean / Dedukti / Metamath 的仅陈述证书）。
