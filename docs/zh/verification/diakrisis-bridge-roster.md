---
sidebar_position: 7
title: Diakrisis 桥接清单
description: 可信边界接口——将受预印本阻塞的类型论结果以显式、具名公认（admit）的形式引入 Verum 内核。
locale: "zh"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "fea6b06226f67b20"
slug: "/zh/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis 桥接清单 {#diakrisis-bridge-roster}

**Diakrisis 桥接（Diakrisis bridge）**机制使 Verum 内核中依赖预印本的部分**在内核接口处显式呈现**，而非静默隐藏在证明体内部。每一项桥接公认（bridge admit）都具名对应一条具体的 Diakrisis 结果（章节号与定理编号），并通过 [`BridgeAudit`](#bridgeaudit-api) 审计轨迹对外公开。

## 为何需要桥接？ {#why-bridges}

在 V2 之前，当内核遇到超出其可判定片段的类型论义务时，只有非此即彼的两个选择：**拒绝**（证明失败）或**静默公认**（任意用户的 `axiom` 隐式消解）。对于工业级证明助手而言，这两种选择都不可接受。

具名桥接支持引入了第三种选择：**具名桥接公认（named bridge admits）**——内核记录**哪一项**预印本结果被公认，生成结构化的审计轨迹，并通过 `verum audit --bridge-admits` 将该依赖项呈报给下游审计员。

## 清单 {#roster}

桥接公认的完整清单如下：

| `BridgeId` | 审计字符串 | Diakrisis 结果 | K-规则消费方 |
|------------|--------------|------------------|------------------|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | Theorem 16.10（模态重写的汇流性） | K-Round-Trip V2 |
| `QuotientCanonicalRepresentative` | `diakrisis-16.7` | Theorem 16.7（商类型典范代表元） | K-Round-Trip V2 |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | Theorem 14.3（凝聚三重伴随） | K-Round-Trip V2 |
| `EpsMuTauWitness` | `diakrisis-A-3` | Axiom A-3（σ_α / π_α τ-见证） | K-Eps-Mu V3-final |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | Lemma 131.L4（扩展 Drake 反射） | K-Universe-Ascent V2 |

### Diakrisis 16.10 — 模态重写的汇流性 {#diakrisis-16-10-confluence-of-modal-rewrite}

**陈述**（预印本，转述）：覆盖模态算子 `Box`、`Diamond`、`Shape`、`Flat`、`Sharp`（凝聚模态）的重写系统具有汇流性。一个含模态项的任意两次不同归约最终都会汇合至一个共同的后续归约项。

**为何受预印本阻塞**：该证明依赖于凝聚三重伴随 `(∫ ⊣ ♭ ⊣ ♯)` 与 `Box`/`Diamond` 必然性算子之间的交互，这一机制尚未作为结构化算法落地到 Verum 内核中。Diakrisis 预印本包含完整证明；在该结果完成机械化之前，由 V2 予以公认。

**调用位置**：`verum_kernel::round_trip::canonical_form` —— 当迭代预算（`CANONICALIZE_ITERATION_BUDGET = 64`）耗尽时，记录 `admit_confluence_of_modal_rewrite`。

**V3 提升路径**：将 `admit_confluence_of_modal_rewrite` 的函数体替换为结构化的共同归约项计算。所有此前被公认的调用点都将从 `audit = {16.10}` 转为 `audit = {}`，从而单调缩减可信边界。

### Diakrisis 16.7 — 商类型的典范代表元 {#diakrisis-16-7-quotient-canonical-representative}

**陈述**：对于 `Quotient(base, equiv)`，在等价关系模意义下，商类型代表元的相等性是可判定的。

**为何受预印本阻塞**：典范代表元选择器依赖于为投影映射选取一个截面（section），这对于非有限商类型而言是非平凡的。Diakrisis 16.7 在可定义性假设下确立了其存在性；算法层面的内容尚未完成机械化。

**调用位置**：尚未接入 `canonical_form`；预留给 V2.5 商类型重写扩展。

### Diakrisis 14.3 — 凝聚伴随的单位/余单位 {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**陈述**：`(∫ ⊣ ♭ ⊣ ♯)` 凝聚伴随三元组的单位（unit）/余单位（counit）自然性。

**为何受预印本阻塞**：需要在适当的伴随一侧对 `Flat(Sharp(x))` 与 `Sharp(Flat(x))` 进行坍缩消去。Diakrisis 14.3 包含该证明。

**调用位置**：尚未接入 `canonical_form` —— 预留给凝聚伴随重写扩展。

### Diakrisis A-3 — K-Eps-Mu τ-见证 {#diakrisis-a-3-k-eps-mu-τ-witness}

**陈述**：针对 K-Eps-Mu 自然性规则的 σ_α / π_α τ-见证构造。具体而言：给定一个 2-函子 `M` 与一个表述（articulation）`α`，构造自然等价 `τ : ε ∘ M ≃ A ∘ ε`。

**为何受预印本阻塞**：该见证即 Code_S 态射通过公理 A-3 与 Perform_{ε_math} 自然性的组合。预印本包含完整构造；机械化尚待完成。

**调用位置**：`verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` 在 V3-incremental 门禁接受后，对非恒等典范自然性方块记录 `EpsMuTauWitness`。

**V3-incremental 覆盖范围**：深度保持、自由变量保持以及 β-范式化不变性门禁均是可判定的，且不会触发该桥接——它们完全覆盖了 V0/V1 公认集以及 K-Adj-Unit/Counit 恒等子情形。

### Diakrisis 131.L4 — 扩展 Drake 反射 {#diakrisis-131-l4-extended-drake-reflection}

**陈述**：超出 Theorem 134.T 紧界 `κ_2` 的任意不可达层级 `n ≥ 3` 上的 `κ_n → κ_n` Drake 反射。

**为何受预印本阻塞**：Theorem 134.T 确立了 κ_2 宇宙对于 (∞,2)-栈模型已足够；Lemma 131.L4 将 Drake 反射闭包推广到了更高的 κ-塔层级，但需要一个尚未机械化的多步跃升论证。

**调用位置**：`verum_kernel::universe_ascent::check_universe_ascent_v2` 对任何涉及 `n ≥ 3` 的 `KappaN(n)` 跃升，或满足 `t > s + 1` 的多步跳跃 `κ_s → κ_t` 记录此公认。

## BridgeAudit API {#bridgeaudit-api}

审计轨迹对应 `verum_kernel::diakrisis_bridge::BridgeAudit`。其接口如下：

`BridgeAudit` 是一个不透明的审计收集器，提供以下操作：

| 操作            | 效果 |
|-----------------|------|
| `new()`         | 构造一个空的审计收集器。 |
| `record(bridge, context)` | 记录在 `context` 处公认了 `bridge`。对 `(bridge, context)` 二元组具有幂等性。 |
| `admits()`      | 按插入顺序返回已记录的公认条目。 |
| `is_decidable()`| 当且仅当每一条公认都落在可判定桥接语料库内部时返回 `true`。 |
| `bridges()`     | 枚举语料库已知的静态桥接标识符。 |

**幂等性不变量**：`record(bridge, ctx)` 对 `(bridge, context)` 二元组具有幂等性。同一调用点多次触发同一桥接仅记录一次。

**可判定性不变量**：`audit.is_decidable() == audit.admits().is_empty()`。完全在 V0/V1 可判定片段内完成的运行会使审计保持为空。

## 严格更强不变量 {#strict-stronger-invariant}

每一次 V2/V3 提升都**严格强于**其 V0/V1 前驱版本：

> ∀ 被 V0/V1 接纳的二元组 `p`，`p` 同样被 V2/V3 接纳，且审计为空（`audit.is_decidable() == true`）。

那些被 V2/V3 接纳但被 V0/V1 拒绝的二元组会产生**非空审计轨迹**。随着桥接被逐步提升为结构化算法，可信边界会单调缩减。

## 审计员工作流 {#auditor-workflow}

外部审计员使用 `verum audit --bridge-admits`（随附 schema_v=1 JSON 输出）枚举语料库中所有依赖桥接公认的定理。一次纯净运行会报告：

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within V0/V1 fragment)
```

非空足迹示例：

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## 跨格式影响 {#cross-format-implications}

五格式证明导出流水线（`verum_codegen::proof_export`）会为每个可导出定理生成 **Lean 4 / Coq / Agda / Dedukti / Metamath** 项。桥接公认在导出项中表现为：

| 格式 | 桥接公认降级为 |
|------|----------------|
| Lean 4 | `axiom diakrisis_16_10 : ...`（带有 `@axiom` 属性） |
| Coq | `Axiom diakrisis_16_10 : ...`（模块级 `Admitted.`） |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...`（无项体 —— Dedukti 符号） |
| Metamath | 对应标签处的 `$a`（公理步） |

下游验证器看到的可信边界表面与 Verum 审计员完全一致——每一次外部验证都会在相同的桥接公认模意义下重新校验该证明。

## V3 提升路线图 {#v3-promotion-roadmap}

当某项 Diakrisis 桥接变得可机械化时，向 V3 的提升只需一次**单次提交（single-commit）**变更：

1. 将 `admit_<bridge>` 的函数体替换为结构化算法。
2. `BridgeAudit` 机制保持不变——此前记录公认的每一个调用点现在都会静默完成（因为结构化算法成功执行，无需调用 `audit.record`）。
3. `verum audit --bridge-admits` 遍历器对新消解的桥接报告计数 `0`。
4. 通过 `proof_export` 生成的外部验证器文件不再引用对应的公理——Lean 的 `axiom` 变为 `theorem`，Coq 的 `Admitted` 变为 `Qed`，Agda 的 `postulate` 变为正式定义。

可信边界随之单调缩减。

## 审计报告 {#audit-reports}

使用 `--format json` 调用时，桥接公认审计会在 `audit-reports/bridge-admits.json` 生成机器可解析的 JSON（schema_v=1）。示例：

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

在 CI 中使用：

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # 与基线对比；若任何桥接计数增加则失败。
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## 另请参阅 {#see-also}

- [可信内核](trusted-kernel.md) —— V0/V1 K-规则参考
- [证明诚实性](proof-honesty.md) —— 全语料库定理体审计
- [证明导出](proof-export.md) —— 五格式跨验证器导出
- [框架公理](framework-axioms.md) —— `@framework(name, "citation")` 归属标注
