---
sidebar_position: 9
title: 内核信任边界
description: "证明项检查器、更广泛的 CoreTerm 基础设施，以及证书回放、求解器认证与审计注册表的精确保证。"
locale: "zh"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "0c211b3592854380"
slug: "/zh/docs/architecture/trusted-kernel"
---

# 内核信任边界 {#kernel-trust-boundaries}

Verum 将证明构造与证明检查分离。这一边界是一份可执行契约：特定的检查器在特定的类型下接受特定的项。仅凭 `verum_kernel` 这个名称并不足以标识该契约；该 crate 同时包含小型证明项演算以及更广泛的验证与审计机制。

其架构目标是打造一门系统编程语言，使证明、可执行程序与显式假设始终保持关联。建立可靠的关联需要区分以下界面。

| 界面 | 输入与权威性 | 接受所确立的结论 |
|---|---|---|
| `proof_checker::Certificate::verify` | 封闭 `Term` 与 `claimed_type` | 该对通过了已实现的依值函数、依值对、恒等类型与普通归纳规则 |
| `proof_checker_nbe::verify_certificate` | 同一套证书语言 | 第二种检查算法对同一对给出了判定结果 |
| `infer` / `verify_full` | 更广泛的 `CoreTerm`、上下文与注册表 | 在该 API 的规则及已注册假设下获得接受 |
| `replay_smt_cert_with_obligation` | SMT 信封与期望的义务哈希 | 完成信封检查与目标关联，并在受检重构可用之前予以显式拒绝 |
| 审计注册表 | 规则清单、引文与声明需求 | 已记录的依赖关系和策略检查，及其所声明的覆盖范围 |

源码：[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)、[`infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs)、[`support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs)。

## 内核所处的位置 {#where-the-kernel-sits}

```mermaid
flowchart LR
    P["证明构造"] --> C["封闭 .vproof 项 + 声明类型"]
    C --> A["直接证明项检查器"]
    C --> B["NbE 对比检查器"]
    A --> V["良类型项判定"]
    B --> D["差分审计"]
    A --> D
    S["求解器结果 + 信封"] --> R["信封与义务检查"]
    R --> W["拒绝：无受检证明重构"]
    F["框架声明"] --> T["假设与基础清点"]
```

对于最小证书路径，无需信任策略搜索和繁饰能够产生良类型的项：其结果会被再次检查。然而，检查一个项并不确立其声明类型就是用户所意图的命题。将源码陈述、导入的定义与证书绑定在一起，是生产者与消费者各自的单独义务。

AST 到最小目标的桥接会显式拒绝定理参数与 `requires` 子句、源码函数契约以及源码精化类型。这些路径在构造内核目标之前就会返回 `UnsupportedExpression`。显式的形式化 `VerificationGoal` 输入仍保留为独立的 API。关于可接受片段及拒绝结果，请参见[源码到目标边界](../verification/knowledge-systems.md#source-to-goal-boundary)。

## CoreTerm 演算 {#the-coreterm-calculus}

两种项语言各自承担不同角色：

- **`proof_checker::Term`** 使用 de Bruijn 索引、宇宙层级表达式、依值函数与依值对、恒等类型、自反性以及一个按端点索引的传输消去子。它还承载带依值字段与索引的完整一阶数据类型声明、自有构造子、带索引归纳以及受检局部定义。它不包含任意的 `Axiom`、SMT、精化或立方构造子。
- **`term::CoreTerm`** 是繁饰与验证基础设施所使用的更广泛的命名绑定器表示。它还表示精化、立方操作、商类型、归纳类型、模态与已注册公理。某个构造子的存在并不证明每一种表层语言用法都能降级到最小证书语言。

有关可接受的片段，请参见[证明项规则参考](../verification/trusted-kernel.md)。消费者必须指明所存储的产物使用哪一种演算；不能仅靠更改格式标签来互换两者。

## 类型规则 {#typing-rules}

最小证书检查器从空上下文开始。它校验声明类型，推断证明项的类型，然后检查转换等价。宇宙层级与依值替换均属于该检查的一部分。在开放上下文中被接受的判断以该上下文为条件；在其假设被消解或抽象之前，它不是一个封闭定理。

具名的 `verify_full` 接收一个公理注册表；`verify_with_inductives` 还会接收一个归纳类型注册表。它们的信任边界包含这些路径所使用的受检声明与显式假设。一次成功的注册表审计并不能替代针对完整陈述来检查某个具体证明。

对于具名的 `CoreTerm::Refine`，其形成规则要求某个宇宙中的一个基础类型，以及在由精化绑定器扩展后的上下文中类型为 `Prop` 的开放谓词。检查器会规范化所推断的谓词类型，并独立强制执行深度限制。普通的布尔值、数据值、类型或另一命题的证明均不能替代该命题本身。布尔源码谓词在到达此边界之前必须经过受检反射转换为命题。形成规则确立了该精化是一个类型；它不提供任何居留项，也不证明其谓词的任何实例。此规则不会为独立的便携式证书演算扩展精化构造子。

## substitute 函数 {#the-substitute-function}

最小检查器通过 de Bruijn 位移与替换实现捕获避免。更广泛的 `CoreTerm` 实现则使用命名绑定器与新名生成。两种算法运行在不同的载体上，并分别进行测试。

替换测试可以发现具体的实现缺陷。而完整的元理论保持性定理还需要关联所有可容许的输入、上下文与归约。这是两种不同形态的证据。

## 定义等价 {#definitional-equality}

转换等价取决于所选用的检查器及其可用的环境。当提供注册表时，更广泛的规范化器可以展开透明的注册表定义；不透明公理则保持不透明。因此，添加注册表可能会使原本在无注册表调用下无法确立的等式得以成立。共享规范化代码并不意味着各个入口点可以互换。

有界检查器可能无法完成一次转换检查。消费者必须保留这一资源结果，而不能据此推断命题为假。[知识系统规范](../verification/knowledge-systems.md)规定了如何在所存储的验证证据中保留这一区分。

## `AxiomRegistry` {#axiomregistry}

该注册表记录了具名声明、声明类型以及框架归属。透明定义与不透明假设承担不同角色：定义具有可供检查的函数体；公设则扩展了可假设的范围。文献引用描述的是某个假设的来源出处，而不是确立该假设的证明项。

基础框架画像分类可以暴露出已声明的不兼容性以及未解决的引文。它不能证明相对一致性，也不能在任意基础框架之间构造忠实解释。

## SMT 证书 {#the-smt-certificate}

`SmtCertificate` 携带信封版本、后端标识、轨迹字节、义务哈希和诊断元数据。可执行内核在报告 `UnsupportedSmtCertificate` 之前会先校验信封：不透明的求解器输出没有受检重构，无法产生公理见证或证明。格式错误的信封会保留其具体的校验错误。

`replay_smt_cert_with_obligation` 在拒绝不受支持的证据之前，还会比对传入的期望哈希。这能够检测出属于另一个义务的信封；哈希匹配既不是证明，也不构成允许采纳求解器结果的许可。期望哈希必须来自消费该结果的目标，而不能来自证书自身。

采纳要求对确切的义务执行逐规则受检重构或经验证的判定过程。求解器诊断信息与轨迹仍然是排查问题的有用证据，但并非最小 `.vproof` 推导。抽象规则清点将 `K_Smt` 记录为 `Unsupported`，并将其排除在导出的推理规则与定理聚合之外。

## TCB 枚举 {#tcb-enumeration}

对于封闭的最小证书，执行边界包括所选检查器、证书解码器、宿主工具链/运行时以及机器。语义边界还包括 `claimed_type` 与用户意图陈述之间的对应关系。

更广泛的路径会引入各自的假设：注册表、求解器认证、外部证明假设或编译语义。请将这些依赖附着在结果上。自举改变的是实现语言；它本身并不能消除编译器信任或确立一致性。

`KernelV0Kernel` 在检查其引导清单和声明的元理论需求之前，会先调用直接证书检查器。因此，它增加的是策略检查，而非独立的第三种项检查算法。参见[差分验证](../verification/two-kernel-architecture.md)。

## 测试覆盖 {#test-coverage}

在 Verum 语言源码检出目录中运行：

```bash
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

这些审计命令会使用所选路径上的 `verum` 二进制文件。请记录其身份，并将正向对照与拒绝对照与报告一并保留。套件通过仅代表已执行用例的证据；清单洁净或检查器之间的一致性并非整个实现可靠性的证明。

## 另见 {#see-also}

- [知识系统验证规范](../verification/knowledge-systems.md) — 可复现检查与 Noesis 集成契约。
- [可信证明项检查器](../verification/trusted-kernel.md) — 规则、证书语言与限制。
- [外部证明器验证](./external-prover-verification.md) — 外部工具接受所确立的结论。
- [验证流水线](./verification-pipeline.md) — 面向编译器的集成。
