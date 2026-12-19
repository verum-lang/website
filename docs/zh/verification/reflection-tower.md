---
sidebar_position: 9
title: "反射塔 —— 结构化诊断"
description: "检查已声明的宇宙足迹与有限反射样本，而不将其误认为经过检查的数学证明。"
slug: "/zh/docs/verification/reflection-tower"
locale: "zh"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# 反射塔 {#reflection-tower}

`verum audit --reflection-tower` 检查已声明的规则足迹和有限反射样本。它不会回放一致性证明、元分类稳定性（meta-classification stabilisation）、基数界（cardinal bound）或空绝对层（empty absolute stratum）。即使所有观测到的结构条件均成立，其证明状态仍为 `structural_only`。

这一区分决定了如何使用该报告：它可以暴露元数据及采样计算中的漂移，但无法从有限个索引确立全称定理，无法将文献引用变为证明，也无法绕过哥德尔不完备定理。

## 各阶段所描述的内容 {#what-the-stages-describe}

该报告保留了反射模型中的四个具名阶段：

| 构造子 | 检查的数据 | 未确立的内容 |
|---|---|---|
| `Base` | 声明的逐规则公理以及不可达基数（inaccessible-cardinal）足迹。 | 该规则可由这些假设推导得出。 |
| `StableUnderUniverseAscent` | 选定宇宙索引处采样的见证标志。 | 在所有索引处的稳定性，或底层理论之间的等价性。 |
| `BoundedByOneInaccessible` | 声明的基数索引与配置上限的比较结果。 | 整座反射塔的相对一致性定理。 |
| `AbsoluteBoundaryEmpty` | 模型记录的边界条件与文献引用。 | 满足源语句的数学对象不存在。 |

诸如 `ConstructiveMetaStabilisationWitness` 等名称以及包含 `discharge` 的历史字段属于模型自身的 API。它们的布尔值是观测记录，而非模型所命名命题的居留证明项（inhabitants）。权威的证明状态会显式伴随其旁。

## 运行诊断 {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

该命令会写入 `target/audit-reports/reflection-tower.json`。由于报告中包含未验证的证明义务，它会以非零状态退出。正面的结构化观测不会使该证明门控通过。

报告使用 `schema_version: 4`，并将以下字段分开报告：

| 字段 | 含义 |
|---|---|
| `proof_status` | `structural_only`：此审计未回放任何数学证明。 |
| `load_bearing` | `false`：结构化诊断不能消解所陈述的义务。 |
| `structurally_consistent` | 所检查的结构条件是否一致。 |
| `structurally_positive_stage_count` | 诊断呈正面的阶段数量。 |
| `structurally_positive_sample_count` | 诊断呈正面的采样索引数量。 |
| `discharged_stage_count` | 零；不是正面阶段数的别名。 |
| `constructive_discharged_count` | 零；不是正面采样数的别名。 |
| `base_footprint.declared_footprint_within_ceiling` | 声明的足迹是否位于配置的上限之内。 |

`stages` 中的每一项都包含 `diagnostic_holds`、`proof_status: "structural_only"` 以及 `discharges: false`。历史数组 `constructive_discharges_at_sampled_indices` 中的条目也保持同样分离。参考文献与源码路径用于标识预期对应的数学内容，并不认证其翻译或证明。

## 信任边界 {#trust-boundary}

`VerificationVerdict::StructuralOnly` 可防止聚合过程把正面诊断误当作证明。针对其他语句已通过的证书，无法消解这里剩余的义务。

要确立其中某一项数学命题，必须提供其精确的形式化语句、全部假设，以及对照该语句检查通过的证明项。原生证明路径使用 `verum_proof` 中的替换与正规化检查器来回放判断。源码级认证还需要对选定的源声明进行忠实繁饰。两条路径都不会从反射模型的标志中推导出外部定理。

实现位于 `crates/verum_kernel/src/reflection_tower.rs`；CLI 序列化与退出行为位于 `crates/verum_cli/src/commands/audit.rs`。

## 相关文档 {#related-documentation}

- [证明诚实性审计](./proof-honesty.md)：证明体形态与证据清单。
- [证明导出](./proof-export.md)：源码对应关系与证书边界。
- [内核模块映射](./kernel-module-map.md)：各类验证与审计接口的区分。
- [审计协议](../architecture-types/audit-protocol.md)：各门控报告的解释方式。
