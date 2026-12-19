---
sidebar_position: 9
title: 证明导出
description: "Verum 文档：证明导出。"
locale: "zh"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/zh/docs/verification/proof-export"
---

# 证明导出 {#proof-export}

`verum export` 目前会在创建输出文件之前**拒绝** Lean、Coq、Dedukti、Metamath 和 Agda
证明目标。项目导出器尚未将精确的带类型源语句传递到这些渲染器中。输出
`axiom name : Prop`、`sorry`、`Admitted` 或未知的证明体并不能确立该语句。
源码引用或溯源附属文件（provenance sidecar）也无法修补这种缺失的翻译。

该拒绝行为会保留现有的用户选定输出，并给出明确的“不支持”诊断信息。重复执行该命令不会覆盖旧工件，也不会静默地用脚手架替代它。历史脚手架仍保留在原先存储的位置，作为未完成的迁移输入。

## 不同类型的工件 {#distinct-artifacts}

| 工件 | 含义 |
|---|---|
| `verum-native/1` 判断 | 由可移植检查器回放的精确原生语句与证书 |
| `verum-native-funext/1` 判断 | 在显式选择依赖函数外延性（dependent function extensionality）下的原生回放 |
| `verum-source-pi-id/1` 载体 | 实际源码加上选定声明，在显式逻辑配置文件下繁饰（elaborated）而成 |
| `verum-source-finite/1` 载体 | 实际有限函数体与契约，繁饰为全输入原生判断 |
| `.vproof` | 在其自身输入契约下被 `check-proof` 接受的最小封闭证书 |
| `SmtCertificate` | 带有独立回放信任边界的求解器信封；结构化回放并非证明权威 |
| 带类型 IR | 程序表示，而非外部定理证明 |
| OWL 2 输出 | 本体表示，不会自动成为源码契约的证明 |
| 历史溯源附属文件 | 源码归属信息，而非定理证书 |

保留下来的外部渲染器属于实现组件，而非已启用的项目证明准入路径。受支持的应用会保留每一个显式参数。渲染器会拒绝无法忠实翻译的中间命题、作用域绑定或泛型实例化；它不能丢弃这些步骤而只证明最终结论。仅靠格式化测试无法确立目标检查器的接受性。一项有针对性的独立 Lean 对照检查会校验实际渲染出的应用，并拒绝带有错误参数的同一应用。但这并不确立一般性的翻译可靠性。对于当前的源码/原生检查，请使用[知识系统配置文件](./knowledge-systems.md)或显式的[有限源函数配置文件](../tooling/native-proof-replay.md#finite-source-function-contracts)。

## 启用证明目标的条件 {#conditions-for-enabling-a-proof-target}

完整的翻译必须保留完整的源语句：绑定器（binders）、宇宙层级（universes）、依赖类型（dependent types）、前提、定义以及被承认的公理（admitted axioms）。证明项必须居留（inhabit）于其翻译后的语句；命题本身并不是它的证明。目标检查器必须在不引入未声明假设或被承认空洞的情况下回放该证明项。源码/目标标识以及检查器结果都必须保留。

证明保留弱于基础系统的保守性（conservativity）、忠实性（faithfulness）或等价性（equivalence）。这些性质各自需要独立的证明。单一框架标签无法确立其中任何一项。

项目准入门控位于 [`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)。
独立的源码繁饰器位于 [`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)。
