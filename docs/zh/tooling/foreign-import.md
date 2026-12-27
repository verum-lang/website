---
sidebar_position: 16
title: 外部系统导入
description: "Verum 文档：外部系统导入。"
locale: "zh"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/zh/docs/tooling/foreign-import"
---

# `verum foreign-import` — 读取 Coq / Lean 4 / Mizar / Isabelle 定理 {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` 读取 Coq、Lean 4、Mizar 或 Isabelle 源文件，并为每条提取出的命题生成一份 Verum `.vr` 声明骨架，通过 `@framework(<tag>, "<source>:<line>")` 溯源至原始文件与行号。

定理（`theorem`）、引理（`lemma`）与推论（`corollary`）骨架会附带占位符 `proof by axiom;` 证明体。随后你可以将每条外部命题（已作为注释保留）翻译为 Verum 命题，并将 `proof by axiom;` 替换为 Verum 证明——或者保留该声明处于接纳状态，并将外部系统作为信任边界。无论采用哪种方式，**引用链都会完整保留**：`verum audit --framework-axioms` 会列出语料库中所有归属于外部框架的声明。

## 快速开始 {#quick-start}

使用定宽无符号字段（`UInt32`）定义一个兼容 C ABI 的 `@repr(C)` 头部结构体，并直接在 Verum 中校验其布局字段值：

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

## 心智模型 {#mental-model}

Verum 语料库与外部语料库是从不同的基础理论视角描述相同的定理。导入操作使外部定理清单**可从 Verum 源码触及**：一个 Lean 4 的 `Mathlib.Algebra.Group.Basic` 文件会被转换为一个 `.vr` 文件，其中每条提取出的 Lean 定理对应一条 Verum 声明骨架，既可以 (a) 翻译并用 Verum 证明完成卸除，也可以 (b) 保留为归属于外部框架的接纳声明，并以 Lean 作为显式信任边界。

## 子命令 {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` 系统标签 {#from-system-tag}

规范名称、可接受别名以及生成的 `@framework` 标签：

| 规范名称 | 别名 | 源文件扩展名 | 生成的 `@framework` 标签 |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

目前仅这四个系统提供命题导入器（`verum foreign-import` 不导入 Agda、Dedukti 或 Metamath 源文件）。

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
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
// each citation.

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
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="编辑导入的公理声明"}
在 Verum 文法（`axiom_decl`）中，`axiom` 声明直接以 `;` 结尾，**不能**带有 `proof by` 子句（仅 `theorem`、`lemma` 和 `corollary` 声明带有证明体）。当前的骨架生成器会统一向所有生成的声明追加 `proof by axiom;`——包括 `public axiom` 骨架——并在其生成的头部注释中提及 `@axiom`（Verum 并没有 `@axiom` 属性；`axiom` 是裸声明关键字）。编译包含 `public axiom` 条目的导入文件时，请移除末尾的 `proof by axiom;` 子句，使每条 `axiom` 以 `;` 结尾。
:::

随后你可以将原始的 Coq 命题（已作为注释保留）翻译为 Verum 命题，并将定理与引理上的 `proof by axiom;` 替换为 Verum 策略体。

### 导入 Lean 4 / Mathlib 文件 {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr 现在包含对应每个已提取 Mathlib 条目的
# Verum 声明骨架，并通过 @framework(lean_mathlib4, "<source>:<line>") 进行归属标注。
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

导入器提取**命题陈述**（声明类型、名称、作用域路径、源码行号以及逐字保留的外部命题文本）；证明体不会被翻译，而是作为 `proof by axiom;` 占位符发出（其中 `Definition` / `def` 条目映射为不透明的 `axiom` 骨架）。命题级提取可用外部定理清单填充 Verum 语料库；完整的证明项翻译尚未实现。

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

## 与 `verum export` 的关系 {#relationship-to-verum-export}

`verum foreign-import` 是一个将外部 Coq、Lean 4、Mizar 与 Isabelle 文件导入为 Verum `.vr` 骨架的**单向命题导入工作流**：

```text
   外部源码                       Verum 语料库                    Verum 原生检查
   (Coq / Lean 4 /                (带 @framework 归属的           (verum verify /
    Mizar / Isabelle)              .vr 骨架)                       原生证明回放)
       │                              │                                │
       │  verum foreign-import        │  翻译命题并替换                 │
       └────────────────────────────► │  `proof by axiom;` ──────────► │
```

目前它**尚未**与 `verum export` 构成双向往返闭环。`verum export` 仅启用了 `typed-ir` 和 `owl2-fs`，并在创建输出文件之前**拒绝**外部证明目标（`coq`、`lean`、`dedukti`、`agda` 和 `metamath`），因为针对这些目标的精确语义保持证明翻译尚未实现。请参阅**[验证 → 证明导出](/zh/docs/verification/proof-export)**了解导出边界，以及**[原生证明回放](/zh/docs/tooling/native-proof-replay)**了解如何在 Verum 中以原生方式重新检查翻译后的证明。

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

- **[验证 → 证明导出](/zh/docs/verification/proof-export)** — 当前的导出边界（`verum export` 仅启用 `typed-ir` 和 `owl2-fs`，并在写入前拒绝 `coq`、`lean`、`dedukti`、`agda` 和 `metamath` 等外部证明目标）。
- **[验证 → 框架公理](/zh/docs/verification/framework-axioms)** — `@framework(...)` 归属的含义以及审计接口如何使用它。
- **[自动论文生成器](/zh/docs/tooling/auto-paper)** — 每条导入的定理都会附带其源系统归属标注出现在生成的论文中。
- **[验证 → 证明语料库](/zh/docs/verification/proof-corpora)** — 语料库级约定（文件布局、归属、卫生规范）。
