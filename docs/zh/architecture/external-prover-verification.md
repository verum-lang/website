---
sidebar_position: 10
title: "外部证明器验证"
description: "导出内核规则模式的适用范围、假设前提与后端覆盖度。"
locale: "zh"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/zh/docs/architecture/external-prover-verification"
---

# 外部证明器验证 {#external-prover-verification}

Verum 会导出一套抽象类型判定以供外部审查。Lean 和 Coq 可以通过应用该判定的对应构造器，检查某条规则的结论是否由其声明的前提推出。例如，应用规则（application rule）接受如下证据：函数具有依赖函数类型，且实参具有对应的定义域类型；其结论为应用表达式具有将绑定变量替换为该实参后的陪域类型。

这一结果针对的是导出文件中所定义的类型判定。要证明 Rust 确实检查了这些前提，还需要为可执行检查器提供对应性证明；而要将该判定与 Verum 源码关联起来，则还需要对解析与繁饰（elaboration）过程给出合理性论证。[验证流水线](./verification-pipeline.md)

## 快速上手 {#quick-start}

在运行外部证明器审计测试组之前，先在本地通过 Verum 的 SMT 流水线验证一条可靠的单调性命题：

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## 规则覆盖度 {#rule-coverage}

位于 `core/verify/kernel_soundness/` 的 Rust 规则注册表与 Verum 清单共描述了 38 个规则标识符。

| 清单状态 | 规则数 | 含义 |
|---|---:|---|
| `Proved` | 21 | Lean 与 Coq 模型均拥有从声明前提出发对规则进行的局部推导。 |
| `UnverifiedFrameworkReference` | 7 | 结构规则拥有局部模式推导及一份独立的文献引用；所引用结果的适用性尚未经过机器验证。 |
| `Unsupported` | 5 | 可执行内核拒绝该操作，或没有规则授权所声称的推理。导出结果会省略该推理规则。 |
| `ModelUnavailable` | 5 | 原生检查需要模型中缺失的信息。导出结果会省略该推理规则。 |
| `Admitted` | 0 | 导出器会记录未解决义务的原因，并省略其定理。 |

上述七条引用分别伴随依赖函数形成、lambda 引入、函数应用、依赖对类型形成、配对以及两个投影规则。相关的 Lean 与 Coq 规则引理使用局部构造器；列出这些引理依赖项的证明检查器可以看到它们所依赖的声明。框架标识符与文献引用可在信任报告中查阅。[框架公理](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

五条 `Unsupported` 条目对应着互不相同的拒绝情形。

| 规则 | 省略原因 |
|---|---|
| `K_HComp`、`K_Glue` | 原生检查器由于缺少边界与相干性检查，拒绝执行复合（composition）与粘合（gluing）操作。 |
| `K_Smt` | 不透明的求解器信封（envelope）未提供受检的证明重建；即便内核识别该求解器标签，也会拒绝接受。 |
| `K_Eps_Mu`、`K_Round_Trip` | 没有原生规则授权将任意类型从实现层（enactment）传递至表述层（articulation），或仅凭往返声明（round-trip claim）指派恢复后的类型。 |

对于 `ModelUnavailable`，这种差异在原生入口处清晰可见。公理引用需要从公理注册表获取其类型；归纳类型形成需要声明注册表与参数检查；正性（positivity）检查需要分析构造器参数；消除器则需要对照已注册声明检查各个分支；而 Omega 精化形成需要检查模态深度的序数上界。模型对 `K_FwAx`、`K_Inductive`、`K_Pos`、`K_Elim` 和 `K_Refine_Omega` 缺少这些判定。省略推理规则并不妨碍导出器描述该操作的项语法。

## 各后端的检查范围 {#what-each-backend-checks}

| 后端 | 范围 |
|---|---|
| Lean 4 | 将受支持的模式编码为一个归纳的 `Typing` 关系；各规则引理通过应用其构造器完成证明。 |
| Coq / Rocq | 将受支持的模式编码为一个归纳的 `Typing` 关系，并检验对应引理的构造器证明。 |
| Isabelle/HOL | 检查针对变量、宇宙、依赖函数与依赖对的九条结构规则；其证明覆盖度止步于该片段。 |
| Cubical Agda | 表达规则清单并记录引用与省略项，不提供逐规则的类型证明。 |

对于精化引入，声明的前提包含谓词在候选值处实例化后的见证（witness）。对于商类型消除，前提包含分支函数遵守等价关系的证据。对于模态合取，每个分量都具有类型前提，且结论的种类（sort）为 `Prop`。替换的可靠性、这些前提与 Rust 实现之间的对应关系，以及完整演算的一致性，属于独立的元理论义务。

## 运行审计 {#running-the-audits}

在 Verum 源码检出目录中，确保 `verum` CLI 位于 `PATH` 后，从 `core/` 项目目录运行以下命令。第一条命令报告已声明的覆盖度，并在 `target/audit-reports/kernel-soundness/` 下生成 Lean 与 Coq 文件。其 JSON 中的 `backend_models` 条目对照全部 38 条目录规则统计类型模式推导数量：Lean 和 Coq 各覆盖 28 条，Isabelle 覆盖 9 条，Agda 覆盖 0 条。其中的权威性字段显示为 `external_replay: "not_run"` 与 `implementation_correspondence: "not_established"`。第二条命令列出各类别分类、引用及省略原因。

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` 会在 `target/audit-reports/kernel-soundness/` 下重新生成 Lean（`KernelSoundness.lean`）、Coq（`kernel_soundness.v`）和 Isabelle（`KernelSoundness.thy`）文件，随后分别通过 `lake build` 调用 Lean、通过 `coqc` 调用 Coq，以及通过 `isabelle build` 调用 Isabelle。`--backend` 接受 `lean`、`coq`、`isabelle` 或 `all`，默认选中全部三个可回放后端。配合 `--format json` 使用时，驱动还会写入 `target/audit-reports/kernel-soundness/external-prover-replay.json`。请安装 `verification/external/lean/lean-toolchain` 中指定的 Lean 版本。位于 `verification/external/agda/KernelSoundness.agda` 的 Agda 清单不在该 CLI 回放覆盖范围内。

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| JSON 回放判定 | 解释 |
|---|---|
| `SchemaElaborated` | 工具在目标定义与假设前提下接受了所生成的模式。 |
| `IouOnly` | 回放驱动报告了显式的承认（admission）标记。 |
| `HardError` | 回放失败。报告中包含诊断输出。 |
| `NotAvailable` | 未找到所选工具或其项目。使用 `--strict` 时会导致命令失败。 |

JSON 摘要会区分 `execution_passes` 与 `schema_elaboration_complete`。例如，缺失某个证明器时可能仅作提示，而此时模式繁饰并未完成。请结合进程执行结果一并读取范围字段；该驱动会报告 `axiom_dependencies: "not_inspected"` 与 `implementation_correspondence: "not_established"`。

若要在一组证书上比对可执行判定结果，请使用差分检查器。它会针对测试集中的每一项输入比对 Rust 与 Lean 的接受或拒绝判定，其结论适用于所测试的证书集合。[差分 Lean 检查器](./differential-lean-checker.md)
