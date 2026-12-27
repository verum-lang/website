---
title: 坐标一致性与框架可靠性审计
sidebar_position: 19
description: "Verum 文档：坐标一致性与框架可靠性审计。"
locale: "zh"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/zh/docs/verification/coord-consistency-audit"
---

# 坐标一致性与框架可靠性审计 {#coord-consistency-framework-soundness-audits}

这些子命令用于检查声明语法与框架元数据。它们既不证明命题，也不确立一致性，更不能替代证明检查。

| 审计 | 输入 | 揭示的问题 |
|---|---|---|
| `verum audit --framework-soundness` | 公理的命题语法与契约诚实性 | 字面量 `true` 占位符、`requires == ensures` 或矛盾前置条件回响，以及解析错误 |
| `verum audit --coord-consistency` | 框架引用与验证注解 | 未记录框架谱系的验证注解，以及坐标分类结果 |

两个命令均支持向标准输出打印文本与 JSON 格式。当需要生成报告文件时，可将 JSON 重定向输出。坐标审计在遇到缺失框架的行时会失败退出；框架审计在遇到解析错误时会失败退出（绝不会静默跳过无法解析的 `.vr` 文件），并报告公理分类结果而不会因占位符而失败。

## 快速开始 {#quick-start}

验证一个代表 `verum audit --coord-consistency` 所检查一致性性质的传递性秩序（rank-ordering）不变量：

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

遍历项目中的每一个 `axiom` 声明，并通过 `check_axiom_honesty` 与 `expr_is_trivially_true` 对其命题与契约子句进行分类：

| 分类 | JSON `totals` 键 | 定义 | 含义 |
|---|---|---|---|
| `sound` | `sound` | 非平凡命题，且无假设回响或矛盾前置条件 | 仅表示语法分类；并未确立真值与一致性 |
| `trivial-placeholder` | `trivial_placeholder` | 命题为 `true`（或由 `true` 字面量构成的 `&&` 链），或被标记为平凡契约 | 该命题未承载超出 `true` 之外的任何断言；请复核其预期含义 |
| `tautological-echo` | `tautological_echo` | `requires == ensures`（假设回响）或互相矛盾的 `requires` 子句 | 该公理因契约形态而空洞成立；请加强或重述该公理 |

该功能在 `crates/verum_cli/src/commands/audit.rs`（`audit_framework_soundness_with_format` 与 `expr_is_trivially_true`）中实现，调用 `verum_verification::contract_honesty::check_axiom_honesty`。它不会调用内核的 `AxiomRegistry::register` 检查。甚至连字面量 `false` 也会被归类为 `sound`，因为它既不是平凡的 `true` 表达式，也不是假设回响；该标签并非证明结论。

### 示例输出 {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON 模式（v2） {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### 解释占位符行 {#interpreting-placeholder-rows}

占位符可能用来标记定义、出处引用或预期的信任边界。其名称或引用本身并不能确立对应的数学定律。命题为 `true` 的标记只能证明 `true`。在宣称该定律之前，必须陈述其实际命题，并提供经过检查的证据或经过审查的显式假设。

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

在 `verum audit --coord --format json` 的输出（模式版本 3）中，`frameworks[].origin` 表示每个标签的来源。若所有引用的来源均为 `catalogue`，`per_theorem[].dependency_max` 以字符串形式给出所引用的 ν 的最大值。`inferred_nu` 取最大值时还会考虑 `@verify`，`inferred_tau` 则是所引用的全部 τ 值的逻辑与。

只要有一个引用的来源是 `unregistered` 或 `meta_classifier`，即使标有 `@verify`，这三个字段也都是 `null`。`--coord-consistency` 将每行只计入一个类别。

| 分类 | 定义 | 含义 |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | 验证策略未改变最大值 |
| `verify_lift` | `inferred_nu > dependency_max` | 验证策略提高了最大值 |
| `unclassified` | `unregistered` / `meta_classifier` | 仅供参考。请检查引用的标签 |
| `missing_framework` | 定理带有 `@verify(...)`，但**没有** `@framework(...)` 引用 | **违规** —— 该定理的声明缺乏记录在案的框架谱系 |

元数据审计与证明检查相互独立。`crates/verum_kernel/src/infer.rs` 中的 `infer_with_full_context` 会沿着递归定型义务传递定理坐标，并在双方坐标均可用时检查每一处公理引用。透明定义（transparent definitions）会保留其类型与函数体中最强的引用要求，因此别名无法擦除该要求。未加注解的公理以及没有定理坐标的调用方不受此坐标策略检查约束；单凭审计分类结果本身并不能确立证明的有效性。

### 示例输出 {#coord-consistency-output}

两份报告的部分字段

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

若发现任何 `missing_framework` 行，遍历器将以退出码 1 退出。

### 解读分类结果 {#reading-the-classifications}

`per_theorem` 中的每行都包含 `minimum_depth: null` 和 `minimum_status: "unproven"`。要证明深度最小，既要给出该深度上的共同见证，也要证明在所有更小的深度上都不存在共同见证。

设 `k` 为任意自然数，`n` 为深度，`w` 为布尔值。定义 `P(n,w) = (w = false ∨ k ≤ n)` 和 `Q(n,w) = (w = true)`。深度为 0 时，`false` 满足 P，`true` 满足 Q。只有 `true` 可能同时满足两者，所以存在共同见证的最小深度为 `k`，包括 `k = 0` 的情况。

## CI 门禁模式 {#ci-gate-pattern}

两项审计均已集成到语料库侧的 `Makefile` 中：

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` 在发现任何违规时会返回非零退出码——从而使 `make audit-coord-consistency` 构建失败。`audit-framework-soundness` 仅生成报告而不触发构建失败（在包含此类标记的语料库中，存在非零数量的 `trivial-placeholder` 集合属于预期情况）。

## 相关文档 {#related-surfaces}

* **[证明诚实性审计](./proof-honesty.md)** —— 用于对证明体形态进行分类的 `verum audit --proof-honesty` 遍历器。
* **[`verum audit --coord`](./msfs-coord.md)** —— 逐定理的 `(Framework, ν, τ)` MSFS 坐标（本审计所验证的底层基础）。
* **[`verum audit --coherent`](./coherence.md)** —— 操作一致性（α-cert ⟺ ε-cert 对应关系）。
* **[可信内核](./trusted-kernel.md)** —— LCF 核心以及位于 `axiom` 模块的 `K-FwAx` 准入门禁。
