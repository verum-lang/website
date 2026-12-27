---
sidebar_position: 15
title: 自动论文生成器
description: "Verum 文档：自动论文生成器。"
locale: "zh"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/zh/docs/tooling/auto-paper"
---

# `verum doc-render` — 自动论文文档生成器 {#verum-doc-render-auto-paper-documentation-generator}

Verum 语料库同时充当形式化证明与论文草稿。**`verum doc-render` 让 `.vr` 语料库成为唯一的事实来源**：它会遍历项目中的每一条 `theorem`、`lemma`、`corollary` 和 `axiom` 声明（使用 `--public` 时仅包含 `public` 声明），将每个条目投影为带类型的 `DocItem`，并直接从 `.vr` 文件生成 Markdown、LaTeX 或 HTML。

## 快速开始 {#quick-start}

这是一个包含自包含定理与可执行辅助函数的 `.vr` 文件，`verum doc-render` 可将其直接投影为 LaTeX、Markdown、HTML 或引用图：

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

## 生成内容 {#what-you-get}

- **LaTeX** —— 兼容 arXiv / Zenodo 模板的论文草稿。每个声明均使用标准的 `theorem` / `lemma` / `corollary` / `axiom` 环境，并附带可交叉引用的 `\label`。公理不输出 `\begin{proof}`。
- **Markdown** —— 对 CommonMark 友好的网页输出，包含页首目录、锚点 ID、带编号的证明步骤列表以及可选的闭包哈希标注。
- **HTML** —— 为每个声明生成语义化的 `<article class="verum-item verum-{kind}">`，附带锚点 ID 和顶层导航，可直接放入静态站点生成器中使用。
- **DOT / JSON 引用图** —— 以 Graphviz 有向图（或边列表 JSON）形式呈现每条声明的引用边。
- **断链交叉引用审计** —— 作为 CI 门禁，校验语料库中的引用关系，一旦发现任何悬空引用即返回非零退出码。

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

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

同一条目的 LaTeX 输出：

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

HTML 输出会生成对应的 `<article>` 块，其 `id` 属性由 `<kind>:<name>` 派生（Markdown 会将非字母数字字符归一化为 `-`，LaTeX 会在 `\label` 中转义下划线，HTML 则保留 `<kind>:<name>`）。

在当前的 CLI 投影（`crates/verum_cli/src/commands/doc_render.rs`）中，签名格式化为 `<kind> <name>(...)`，`requires` / `ensures` 子句以及最多 50 行证明体会从已解析的 AST 投影而来，`@framework(...)` 属性填充框架引用，而 `docstring`、`closure_hash` 与 `source_line` 默认为空字符串 / `None` / `1`，除非通过 `verum_verification::doc_render` 库 API 在 `DocItem` 上显式提供。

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

使用 `DocCorpus::validate_cross_refs` 校验整个语料库的交叉引用：任何无法匹配到其他语料库条目的引用目标都会被报告为断链并返回非零退出码。请注意，当 CLI 从 `.vr` 文件构建语料库时，其两阶段 AST 收集器会依据投影出的语料库白名单过滤证明引用；通过 `verum_verification::doc_render` 直接构造或反序列化 `DocCorpus` 的调用方也可以校验任意引用列表。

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

每个 `DocItem` 都附带一个可选的**闭包哈希（`closure_hash`）**——与 [`verum cache-closure`](/zh/docs/tooling/incremental-cache) 使用相同的哈希格式。当渲染条目填充了该字段时，论文读者可以运行：

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

以针对本地闭包缓存核验该陈述。目前 CLI 的 `verum doc-render render` 投影会将 `closure_hash` 保持未设置状态（`None`）；若需在渲染输出中嵌入闭包哈希，请通过 `verum_verification::doc_render` 填充 `DocItem.closure_hash`。

## 引用提取 {#citation-extraction}

引用提取在已解析的 AST 上分两趟执行：

1. **构建白名单**（`build_citation_allowlist`）—— 收集语料库中每一条被投影的 `theorem`、`lemma`、`corollary` 与 `axiom` 的裸名称（若启用 `--public` 则受其约束）。
2. **AST 证明遍历**（`collect_proof_citations`）—— 在策略位置（`apply`、`rewrite`、`exact`、`simp`、`auto with [...]`、`unfold`、结构化 `have`/`show`/`suffices`/`calc`/`cases` 步骤以及表达式）中遍历每个证明体，将限定路径投影到其末段，按语料库白名单过滤，并剔除自引用。

由于提取基于类型化 AST 而非标识符命名启发式规则，声明无需任何特殊前缀或后缀即可出现在引用图中。

## 可见性过滤 {#visibility-filtering}

`--public` 将输出限制为标记为 `public` 的声明。项目内部引理仍保留在语料库中（IDE 依然可见），但不会出现在公开发表的论文里。

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// 内部辅助引理，传入 --public 时会被排除。
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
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

发布工作流可以接入运行 `verum verify --closure-cache` 的同一 CI 任务中，从而让每次 CI 运行在重新生成渲染输出之前先校验语料库。

## 交叉参考 {#cross-references}

- **[策略目录](/zh/docs/tooling/tactic-catalogue)** —— 证明体中使用的策略组合子参考（默认渲染器将证明步骤输出为普通代码条目）。
- **[增量缓存](/zh/docs/tooling/incremental-cache)** —— 支撑可复现性信封的闭包哈希机制。
- **[验证 → 证明语料库](/zh/docs/verification/proof-corpora)** —— 语料库级规范（文件布局、框架归属、证明诚实性）。
- **[验证 → 证明导出](/zh/docs/verification/proof-export)** —— 导出状态与产物边界（`verum export` 当前启用 `typed-ir` 与 `owl2-fs`，并在写入前拒绝 Coq、Lean、Dedukti、Agda、Metamath 等外部证明目标；经检查的原生证明项请使用[原生证明回放](/zh/docs/tooling/native-proof-replay)）。
