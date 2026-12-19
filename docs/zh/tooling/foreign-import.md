---
sidebar_position: 16
title: 外部系统导入
description: "Verum 文档：外部系统导入。"
locale: "zh"
canonicalId: "tooling/foreign-import"
canonicalSha256: "f0fa73c56dc9f6be"
slug: "/zh/docs/tooling/foreign-import"
---

# `verum foreign-import` — 读取 Coq / Lean4 / Mizar / Isabelle 定理 {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` 是**跨格式导出的逆操作**。它会读取 Coq / Lean4 / Mizar / Isabelle 源文件，并生成一份 Verum `.vr` 骨架文件：为每个导入的定理生成一条带有 `@axiom` 证明体的声明，并通过 `@framework(<system>, "<source>:<line>")` 溯源至原始来源。

随后，用户或 LLM 策略可以使用 Verum 策略填充证明体，或者保留 `@axiom` 并将外部系统作为信任边界。无论采用哪种方式，**引用链都会完整保留**：`verum audit --framework-axioms` 会列出语料库中所有归属于外部框架的定理。

## 心智模型 {#mental-model}

Verum 语料库与外部语料库是从不同的基础理论视角描述相同的定理。导入操作使外部语料库**可从 Verum 源码触及**：一个 Lean4 的 `Mathlib.Algebra.Group.Basic` 文件会被转换为一个 `.vr` 文件，其中每个 Lean 定理对应一条 Verum 定理骨架，既可以 (a) 使用 Verum 策略完成证明卸除，也可以 (b) 通过 `@axiom` 接纳，同时保持 Lean 作为信任边界。

## 子命令 {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` 系统标签 {#from-system-tag}

规范名称与别名：

| 规范名称 | 别名 | 源文件扩展名 |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| 格式 | 输出 |
|---|---|
| `skeleton`（默认） | 可直接复制到项目中的完整 `.vr` 源码。 |
| `json` | 面向工具链的结构化载荷 — 列出每条导入定理的 `name`、`kind`、`line`、`statement`、`framework_citation`。 |
| `summary` | 人类可读的计数与名称列表。 |

### `--out` {#out}

未指定 `--out` 时输出到标准输出（stdout）。指定 `--out <PATH>` 时写入磁盘。

## 示例 {#examples}

### 导入 Coq 文件 {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// 从 coq 源码自动导入：algebra.v
// 已提取 3 条声明。证明体以 `@axiom` 接纳；
// 请替换为 Verum 证明以卸除每条引用。

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: 翻译上方的外部命题 */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: 翻译上方的外部命题 */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: 翻译上方的外部命题 */ true
    proof by axiom;
```

随后你可以将原始的 Coq 命题（已作为注释保留）翻译为 Verum 命题，并将 `proof by axiom` 替换为 Verum 策略体。

### 导入 Lean4 / Mathlib 文件 {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr 现在包含对应每个 Mathlib 定理的
# 带有 `@axiom` 证明体的 Verum 声明，并带有回溯到原始行号的归属标注。
```

### 面向工具链的 JSON 输出 {#json-output-for-tooling}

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

### 摘要输出 {#summary-output}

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

## 各系统提取契约 {#per-system-extraction-contract}

V0 导入器仅提取**命题陈述**（签名 + 命题）；证明体以 `@axiom` 接纳。命题级提取已足以使用外部定理清单填充 Verum 语料库；完整的证明项翻译是后续工作。

### Coq {#coq}

识别顶层关键字 `Theorem` / `Lemma` / `Corollary` / `Axiom` / `Definition`。命题陈述从名称后的 `:` 开始，一直延伸到终止符 `.`（Coq 的语句终止符）。提取前会剥离 `(* ... *)` 注释。

### Lean 4 {#lean-4}

识别 `theorem` / `lemma` / `axiom` / `def`。命题陈述从名称后的 `:` 开始，一直延伸到 `:=`（证明分隔符）。如果没有 `:=`（如公理），则在行尾停止。提取前会剥离 `-- ...` 行注释。

### Mizar {#mizar}

识别 `theorem` / `definition`。命题陈述延伸到下一个 `;`（Mizar 的语句终止符）。提取前会剥离 `:: ...` 行注释。

### Isabelle/HOL {#isabelle-hol}

识别 `theorem` / `lemma` / `axiomatization`。命题陈述延伸到下一个 `proof` / `by` / `apply` 关键字（即证明体开始的位置）。提取前会剥离 `(* ... *)` 块注释。

## 验证契约 — `verum foreign-import` {#validation-contract}

| 规则 | 错误 |
|---|---|
| `--from` 不在规范名 / 别名列表中 | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` 不是 `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| 源文件不存在 | 向 stderr 报告 I/O 错误，返回非零退出码。 |

## 可复现性包络 {#reproducibility-envelope}

`@framework(<system>, "<source>:<line>")` 归属标注会一直保留到 Verum 的审计流水线中：`verum audit --framework-axioms` 会按源系统分组列出每条导入的定理，从而使评审人员能够清楚看到 Verum 将哪些定理委托给了哪一个外部基础系统。结合自动论文生成器，你发布的产出物可以将外部系统来源作为一等信任边界进行引用。

## 双向可复现性 {#bidirectional-reproducibility}

与 `verum export` 配合使用时，该命令构成了一个基础理论中立的闭环：

```text
   外部源码                       Verum 语料库                     外部目标
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Verum 侧证明体
                                      │  （或保留为 @axiom）
```

在 Verum 中证明的定理可以导出至 Lean；在 Lean 中证明的定理也可以导入至 Verum 并由 Verum 的内核（重新）证明。在任意步骤出现不一致都意味着链路某处存在缺陷——**跨系统一致性检查**正是利用这种往返恒等性来排查任一系统内核中的问题。

## CI 用法 {#ci-usage}

```bash
# 每日 Mathlib 导入：拉取最新的 Mathlib，重新生成 Verum 公理骨架，
# 运行 `verum audit --framework-axioms` 查看与昨日导入的差异。
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## 交叉引用 {#cross-references}

- **[验证 → 证明导出](/zh/docs/verification/proof-export)** — 逆向路径（Verum → 外部系统）。
- **[验证 → 框架公理](/zh/docs/verification/framework-axioms)** — `@framework(...)` 归属的含义以及审计接口如何使用它。
- **[自动论文生成器](/zh/docs/tooling/auto-paper)** — 每条导入的定理都会附带其源系统归属标注出现在生成的论文中。
- **[验证 → 证明语料库](/zh/docs/verification/proof-corpora)** — 语料库级约定（文件布局、归属、卫生规范）。
