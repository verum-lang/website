---
sidebar_position: 7
title: Diakrisis 桥接清单
description: 可信边界接口——将受预印本阻塞的类型论结果以显式、具名公认（admit）的形式引入 Verum 内核。
locale: "zh"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/zh/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis 桥接清单 {#diakrisis-bridge-roster}

**Diakrisis 桥接（Diakrisis bridge）**机制使 Verum 内核中依赖预印本的部分**在内核接口处显式呈现**，而非静默隐藏在证明体内部。每一项桥接公认（bridge admit）都具名对应一条具体的 Diakrisis 结果（章节号与定理编号），并通过 [`BridgeAudit`](#bridgeaudit-api) 审计轨迹对外公开。

## 快速开始 {#quick-start}

对将每项桥接标识符与其解除裁定配对的桥接清单记录进行建模：

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## 为何需要桥接？ {#why-bridges}

当证明内核遇到超出其可判定片段的类型论证明义务时，在**拒绝**（证明失败）与**静默公认**（由隐式假设直接放行目标）之间二选一，对于可审计的证明助手而言均不可接受。

具名桥接公认提供了第三种方案：内核记录**具体哪一条** Diakrisis 结果被公认，标明其算法可判定性类别，生成结构化审计轨迹，并通过 `verum audit --bridge-admits` 将依赖关系公开给下游审计人员。

## 清单 {#roster}

`verum_kernel::diakrisis_bridge::BridgeId` 中完整的桥接公认清单遵循 Diakrisis §16 的可判定性三分法（`DecidableOnDConv`、`UndecidableRequiresWitness` 与 `ConditionalAxiom`）：

| `BridgeId` | 审计字符串 | 可判定性类别 | Diakrisis 结果 | 内核消费方 |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | 定理 16.5 与 16.10（`D_conv` 上的模态重写合流性） | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | 定理 16.5 与 16.10（限定于 `D_conv` 的商规范代表元选择器） | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | 定理 16.7（一般 `~_gauge` 不可判定性）+ 定理 16.6（`Σ₁` 见证检验） | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | 定理 14.3（凝聚三重伴随 `(∫ ⊣ ♭ ⊣ ♯)`） | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | 命题 5.1 [C] / MSFS `(O-AC2)` / 公理 A-3（`σ_α / π_α` 的 `τ`-见证） | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | 引理 131.L4（超越 `κ_2` 的扩展 Drake 反射） | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 —— 模态重写的合流性 {#diakrisis-16-10-confluence-of-modal-rewrite}

**陈述**（预印本意译）：模态算子 `Box`、`Diamond`、`Shape`、`Flat`、`Sharp`（凝聚模态）上的重写系统在收敛片段 `D_conv`（定义 16.3a、定理 16.5 与 16.10）上满足合流性且可规范化。`D_conv` 中同一含模态项的任意两条归约路径必汇合于共同的进一步归约结果。

**受预印本阻塞的原因**：证明依赖于凝聚三重伴随 `(∫ ⊣ ♭ ⊣ ♯)` 与 `Box`/`Diamond` 必然化规则的交互，而内核中缺乏计算共同归约结果的结构化算法。Diakrisis 预印本包含该证明；在结构化算法仍位于内核之外期间，内核记录显式的桥接公认。

**调用位置**：`verum_kernel::round_trip::canonical_form` —— 当迭代预算（`CANONICALIZE_ITERATION_BUDGET = 64`）耗尽时，`admit_confluence_of_modal_rewrite` 记录 `BridgeId::ConfluenceOfModalRewrite`（`diakrisis-16.10`）。

**升级路径**：用结构化的共同归约计算替换 `admit_confluence_of_modal_rewrite` 的函数体，即可使此前产生公认的调用点从 `audit = {diakrisis-16.10}` 转为 `audit = {}`，从而单调缩小可信边界。

### Diakrisis 16.10（`D_conv`）—— 商规范代表元 {#diakrisis-16-10-dconv-quotient-canonical-representative}

**陈述**：针对 `Quotient(base, equiv)` 的可判定规范代表元选择，**严格限定于收敛片段 `D_conv`**（定义 16.3a、定理 16.5 与 16.10）。

**关键边界**：此桥接**不得**引用定理 16.7。定理 16.7 证明的恰恰相反——一般 `~_gauge` 等价性即使对于有限公理化理论也是算法不可判定的（经由 Novikov–Boone / Adian–Rabin 归约）。一般有限公理化表示与递归可枚举表示会被 `QuotientSelectionError::UndecidableOutsideDConv` 直接拒绝，且不会修改 `BridgeAudit`。

**前置条件（`ConvergentFragmentCert`）**：`check_d_conv_membership` 与 `admit_quotient_canonical_representative` 在记录 `diakrisis-16.10-dconv` 之前验证定义 16.3a 的全部三项要求：

1. `presentation` 为 `EquationalPresentation::GroundCongruenceClosure` 或经认证的 `EquationalPresentation::ConvergentTrs`（定向规则、非空合流证书及良基终止度量），绝不能为 `GeneralFinitelyAxiomatized` 或 `RecursivelyEnumerable`。
2. `finite_skeleton_objects` 为 `Syn_fin(α)` 的非空有限对象骨架。
3. `gauge_orbit_bound` 为 `|Orb_D(α)|` 的正有限上界。

**调用位置**：`admit_quotient_canonical_representative` 以及 `QuotientSelectionGate::ConvergentDConv` 下的统一入口 `select_quotient_representative`。

### Diakrisis 16.7 / 16.6 —— 一般规范等价见证 {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**陈述**：在 `D_conv` 之外，一般 `~_gauge` 等价性算法不可判定（定理 16.7），至多可通过检验显式有限等价证书实现 `Σ₁` 半可判定（定理 16.6）。

**校验（`GaugeEquivalenceWitness`）**：`D_conv` 之外的调用方必须提供 `GaugeEquivalenceWitness`，携带端点 `(lhs, rhs)`、非空的 `forward_morphism` / `inverse_morphism` 以及可逆 2-胞腔见证 `left_round_trip_cell` / `right_round_trip_cell`（未证明的 `CoreTerm::PathTy` 构造及端点不匹配的 `Refl(_)` 会通过 `QuotientSelectionError::InvalidGaugeWitness` 拒绝，且不修改 `BridgeAudit`）。

**调用位置**：`admit_general_gauge_equivalence_with_witness` 以及 `QuotientSelectionGate::ExplicitGaugeWitness` 下的 `select_quotient_representative`，记录 `BridgeId::GeneralGaugeEquivalenceWitness`（`diakrisis-16.7-witness`）。

### Diakrisis 14.3 —— 凝聚伴随的单位与余单位 {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**陈述**：凝聚三重伴随 `(∫ ⊣ ♭ ⊣ ♯)` 的单位/余单位自然性。

**受预印本阻塞的原因**：用于在对应伴随侧化简 `Flat(Sharp(x))` 与 `Sharp(Flat(x))`。Diakrisis 14.3 包含该证明。

**调用位置**：`admit_cohesive_adjunction_unit_counit`（尚未接入 `canonical_form`，为凝聚伴随重写预留）。

### Diakrisis A-3 —— K-Eps-Mu τ-见证 {#diakrisis-a-3-k-eps-mu-τ-witness}

**陈述**：`K-Eps-Mu` 自然性规则的 `σ_α / π_α` `τ`-见证构造（命题 5.1 [C] / MSFS `(O-AC2)` / 公理 A-3）。具体而言：给定 2-函子 `M` 与关节 `α`，构造自然等价 `τ : ε ∘ M ≃ A ∘ ε`。

**受预印本阻塞的原因**：该见证通过公理 A-3 将 `Code_S` 态射与 `Perform_{ε_math}` 自然性结合。预印本包含完整构造，内核内的机械化尚待完成。

**调用位置**：`verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` 在可判定结构闸门通过后，对非恒等规范自然性方块记录 `EpsMuTauWitness`（`diakrisis-A-3`）。

**可判定闸门覆盖范围**：深度保持、自由变量保持以及 β-规范化不变性闸门均为可判定检查且不触发桥接，它们覆盖了核心可判定片段以及 `K-Adj-Unit/Counit` 的恒等子情况。

### Diakrisis 131.L4 —— 扩展 Drake 反射 {#diakrisis-131-l4-extended-drake-reflection}

**陈述**：超越定理 134.T 的紧致 `κ_2` 上界，在任意不可达层级 `n ≥ 3` 上的 `κ_n → κ_n` Drake 反射。

**受预印本阻塞的原因**：定理 134.T 确立了 `κ_2` 宇宙足以支撑 `(∞,2)`-叠模型；引理 131.L4 借助多步上升论证将 Drake 反射封闭性推广到更高 `κ`-塔层级，但该论证在内核中尚未机械化。

**调用位置**：`verum_kernel::universe_ascent::check_universe_ascent_v2` 对任何涉及 `n ≥ 3` 的 `KappaN(n)` 上升或 `t > s + 1` 的多步跳跃 `κ_s → κ_t` 记录该公认。

## BridgeAudit API {#bridgeaudit-api}

审计轨迹类型为 `verum_kernel::diakrisis_bridge::BridgeAudit`，其接口如下：

`BridgeAudit` 是一个不透明的审计收集器，提供以下操作：

| 操作 | 效果 |
|---|---|
| `new()` | 构造空审计轨迹。 |
| `record(bridge, context)` | 记录在 `context` 处公认了 `bridge`。对 `(bridge, context)` 对幂等。 |
| `admits()` | 按插入顺序返回已记录的 `BridgeAdmit` 条目。 |
| `is_decidable()` | 当且仅当审计轨迹为空（未记录任何桥接公认）时返回 `true`。 |
| `bridges()` | 返回本审计轨迹中已记录的排序、去重后的 `as_audit_str()` 标识符列表。 |

**幂等性不变式**：`record(bridge, ctx)` 对 `(bridge, context)` 对幂等。同一调用点多次触发同一桥接仅记录一次。

**可判定性不变式**：`audit.is_decidable() == audit.admits().is_empty()`。在可判定片段内完成的运行将保持审计为空。

## 严格更强不变式 {#strict-stronger-invariant}

每个带桥接扩展的检查器都**严格强于**核心可判定片段：

> ∀ 被核心可判定检查器接受的项对 `p`，`p` 也会被带桥接扩展的检查器接受，且审计为空（`audit.is_decidable() == true`）。

需要桥接公认的项对会产生**非空审计轨迹**。随着桥接逐步由内核内的结构化算法替代，可信边界单调缩小。

## 审计工作流 {#auditor-workflow}

外部审计人员使用 `verum audit --bridge-admits`（模式版本 1 的 JSON）枚举语料库中所有依赖桥接公认的定理。干净运行的输出如下：

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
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

## 外部证明导出边界 {#foreign-proof-export-boundary}

`verum export` 目前会在创建或修改输出文件之前**拒绝**外部证明目标（`lean`、`coq`、`agda`、`dedukti` 与 `metamath`，退出码 `106`），因为精确保持原命题语义的项目级翻译尚未启用。有关准入要求与当前启用的目标（`typed-ir` 与 `owl2-fs`），请参阅[证明导出](proof-export.md)。

在内部的 `verum_codegen::proof_export` 渲染组件中，桥接公认被表示为显式的目标级假设，而非隐藏推导：

| 目标渲染器 | 桥接公认的表示形式 |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...`（无定义体符号） |
| Metamath | 对应标签处的 `$a` 公理语句 |

在外部证明导出满足完整命题语义保持与目标检查器回放之前，`verum audit --bridge-admits` 是记录桥接假设的权威审计轨迹。

## 将桥接升级为结构化算法 {#v3-promotion-roadmap}

当某项 Diakrisis 桥接可机械化时，将其升级为内核内算法是一项局部改动：

1. 将 `admit_<bridge>` 的函数体替换为结构化算法。
2. `BridgeAudit` 机制保持不变——此前记录公认的每个调用点现在无需调用 `audit.record` 即可完成。
3. `verum audit --bridge-admits` 遍历器对该已消解桥接报告 `0`。
4. 下游审计轨迹及任何未来的外部证明导出器均不再为该规则携带桥接假设。

可信边界单调缩小。

## 审计报告 {#audit-reports}

使用 `--format json` 调用时，桥接公认审计会在标准输出上发射机器可解析的 JSON（`schema_version: 1`），可重定向至文件（例如 `audit-reports/bridge-admits.json`）。示例：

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

- [可信内核](trusted-kernel.md) —— 核心 K-规则参考
- [证明诚实性](proof-honesty.md) —— 全语料库定理体审计
- [证明导出](proof-export.md) —— 已启用的导出目标、外部证明目标拒绝策略与证书边界
- [框架公理](framework-axioms.md) —— `@framework(name, "citation")` 归属标注
