---
sidebar_position: 8
title: 差分内核验证
description: 直接证明检查与 NbE 证明检查、基于清单的策略包装器，以及跨实现验证的适用范围。
slug: "/zh/docs/verification/two-kernel-architecture"
locale: "zh"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# 差分内核验证 {#differential-kernel-verification}

Verum 的注册表会对同一份证书运行多种验证机制。直接检查器与 NbE 检查器采用不同的算法；`kernel_v0` 槽位则在直接检查器之上包装了额外的清单与元理论策略检查。这一区分决定了跨实现比对能够暴露哪些类型的共享缺陷。

## 快速开始 {#quick-start}

验证一个封闭算术恒等式，Verum 的替换检查器与 NbE 检查器会给出完全一致的验证结果：

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. 为什么需要多个内核？ {#1-why-multiple-kernels}

彼此独立的实现可能因替换、转换、类型推导或宇宙层级处理中的缺陷而产生分歧。在有效证书与无效证书上对它们进行比对，可以使这类分歧变得可复现。不过，结果一致并不能排除共享规范错误、共享辅助函数缺陷或尚未覆盖到的情况。

比对的单元是受支持片段内的证书，而非更广泛的 `verum_kernel` crate 所涵盖的全部特性。比对结果必须标明参与检查的实现，以及它们的检查是否在所选资源限制内完成。

## 2. 可信基础内核 —— 算法 A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` 用于检查一种基于 de Bruijn 索引的 `Term` 语言，该语言包含依赖函数、依赖对、宇宙层级表达式，以及带有已实现传输消去子的恒等类型。它执行显式的索引移位/替换以及转换检查。

一个封闭的 `Certificate` 包含证明项及其声明的类型。`Certificate::verify` 在空上下文中检查声明的类型和该证明项。任意 SMT、精化类型、立方（cubical）及框架公理节点均不属于此语言范畴。请参阅[规则参考](./trusted-kernel.md)。

## 3. NbE 内核 —— 算法 B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` 使用基于求值的范式化（Normalisation by Evaluation，NbE）来检查同一套项语言。项被求值为值与闭包，随后通过引用（quotation）重构范式以进行比较。

其求值与绑定器处理算法不同于直接检查器，但两者共享语法定义、层级表示和错误类型（包括层级辅助函数）。因此，共享的宇宙范式化中的缺陷可能同时影响两个检查器。“不同算法”是一项有用的工程属性，但并不等同于声明两者在实现上完全独立。

## 4. `kernel_v0` 清单验证器 —— 算法 C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` 执行以下操作：

1. 调用直接检查器 `Certificate::verify`。
2. 检查引导清单（bootstrap manifest）的消解状态策略。
3. 针对所配置的上限，检查声明的元理论需求。
4. 检查相应的严格内建函数分派（strict-intrinsic dispatch）结果。

该包装器能够发现清单或策略漂移，但无法独立推翻第一步已经产生的错误项判定，也不会将 Verum 语言引导语料库编译并运行为另一个独立的证明检查器。“算法 C”这一标签仅用于命名一个注册表槽位，而非第三个独立的转换检查实现。

其权威实现见 [`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs)。

## 5. 差分门控 {#5-the-differential-gate}

在选定目标二进制文件的 Verum 检出目录中运行：

```bash
verum audit --differential-kernel --format json
```

该审计使用来自 `verum_kernel::canonical_battery` 的规范测试集。注册表会报告一致接受、一致拒绝，或带有各参与检查器诊断信息的分歧结果。该测试集包含预期拒绝的用例：如果接受所有输入，则属于缺陷，而非通过审计。

`verum check-proof file.vproof` 使用直接检查器，不会隐式运行整个注册表。需要多项检查的使用方必须调用其选定的比对配置，并保留其输出结果。

单个检查器报错可能反映的是输入不受支持、达到资源上限或策略受限。在断言另一检查器接受了无效定理之前，应先排查具体结果。同样，格式错误的证书与虚假的数学命题也是两种不同的断言。

## 6. 变异模糊测试层 {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

变异审计会对种子证书探索各种变更，并保留违背一致性的反例。其覆盖度取决于种子语料库、变异操作以及计算预算。最小化后的分歧案例是有价值的回归证据；但未出现分歧并不构成对演算系统或其实现的穷尽验证。

如需进行跨语言比对，可运行：

```bash
verum audit --differential-lean-checker --format json
```

该命令会运行一个以 Lean 编写的可执行 Verum 参考检查器。这不同于在 Lean 中证明检查器自身的可靠性，也不同于将每一条 Verum 证明导出为 Lean 自身类型论中的推导。请参阅 [Lean 比对协议](../architecture/differential-lean-checker.md)。

## 7. 活性探针 —— 审计自身的校验 {#7-liveness-pin-the-audit-s-own-check}

一个刻意设为“始终接受”的检查器是有用的测试替身：它必须在拒绝控制用例上与真实检查器产生分歧，从而验证测试框架确实在比对实际结果。此外，正向控制用例还能防止一个损坏的“始终拒绝”实现被误判为成功。

这些控制用例必须与生产权威路径隔离。测试替身可用于演练审计流程，但绝不能参与任何授权定理通过的投票。

## 8. 为何这在实践中至关重要 {#8-why-this-matters-in-practice}

对于理论管理系统而言，比对凭证会记录被验证的构件、参与检查的机制、各自的检查结果以及任何分歧。这有助于生成精确的回归报告，并在检查器更新后重新执行校验。[Noesis 配置文件](./knowledge-systems.md)将这些证据与基础公理假设及转译声明分离开来。

这种技术早有先例。Lean 的官方文档也描述了独立的检查器实现；评估 Verum 的贡献应当依据其已实现的覆盖范围和实用集成效果，而不是声称其他系统缺乏独立检查机制。参见 [Lean 内核文档](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/)。

## 9. 信任委托关系 {#9-the-trust-delegation}

每一份被接受的证书仍然以所选检查器的正确性、解码器以及执行环境为前提条件。跨算法比对能够降低某些实现失误带来的风险，但无法消除共享代码、编译器或硬件层面的依赖，也不能证明形式化陈述与预期外部断言之间的一致性。

清单条目和框架引用用于记录额外的假设，但它们不能替代缺失的推导。应当将证明检查、假设清单以及编译保持性证据严格区分开来。

## 10. 自举契约 {#10-self-hosting-contract}

一个自举检查器需要拥有 Verum 编写的可执行实现、固定的引导/编译器路径，以及针对同一证书语言的比对测试。其自身的编译过程和元理论仍然需要显式的信任论证。现有的清单包装器并不会仅通过读取 Verum 编写的声明就确立这些性质。

## 11. 交叉引用 {#11-cross-references}

- [证明项规则](./trusted-kernel.md)
- [内核信任边界](../architecture/trusted-kernel.md)
- [进程内差分协议](../architecture/three-kernel-differential.md)
- [外部证明器回放](../architecture/external-prover-verification.md)
- [知识系统验证配置文件](./knowledge-systems.md)
