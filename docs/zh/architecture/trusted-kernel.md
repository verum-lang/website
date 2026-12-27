---
sidebar_position: 9
title: 内核信任边界
description: 独立的 verum_proof 双重检查器（verum-native/1）、verum_source_proof 进程外边界、更广泛的 verum_kernel CoreTerm 基础设施，以及证书回放、求解器证明声明和审计注册表的确切保证。
locale: "zh"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/zh/docs/architecture/trusted-kernel"
---

# 内核信任边界 {#kernel-trust-boundaries}

Verum 将证明构造与证明检查分离开来。该边界是一份可执行契约：特定检查器在特定类型下接受特定项。三个不同的
crate 构成了检查栈——`verum_proof`、`verum_source_proof` 和 `verum_kernel`——仅说出某个
crate 的名称并不足以指明实际执行了哪份信任契约。

其架构目标是构建一种系统级语言，使证明、可执行程序与显式假设始终保持关联。建立可靠的关联需要区分以下表面：

| 表面 | Crate | 输入与权威性 | 接受后确立的事实 |
|---|---|---|---|
| `admission::replay`（`verum-native/1`） | `verum_proof` | 严格的 JSON `Judgment`（`profile`、`statement`、`certificate`），由 `proof_checker`（代换 + WHNF）与 `proof_checker_nbe`（NbE）**双方**共同检查 | 在选定的基础理论（`Intensional` 或可选启用的 `FunctionExtensionality`）下，两种算法均在 `statement == claimed_type` 处接受该封闭 `Term` |
| `process::worker_with_limits`（`verum-proof`） | `verum_proof` | 在带有操作系统 `setrlimit` 上限与挂钟时间监督的隔离子进程中检查同一 `verum-native/1` 判断 | 与双重检查器相同的裁决，外加一份经过校验的 `WorkerReceipt`，将不受信任的输入与宿主进程隔离开来 |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | 严格的 `SourceRequest`（`verum-source-pi-id/1` 或 `verum-source-finite/1`），经由 `verum_fast_parser` 解析并在隔离工作进程中繁饰为 `verum-native/1` 判断 | 精确的 UTF-8 源码字节与跨度匹配 SHA-256 绑定，有界解码强制执行 JSON 信封与 `AdmissionLimits` 预算，且繁饰后的判断通过 `verum_proof`；**不**认证编译器降级或原生执行 |
| `proof_checker::Certificate::verify` 与 `proof_checker_nbe::verify_certificate` | `verum_proof`（由 `verum_kernel` 重新导出） | 封闭 `Term` 与 `claimed_type` | 针对依值函数、序对、恒等类型、一阶/索引数据类型以及局部定义的直接单算法检查 |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | 更广泛的命名 `CoreTerm`、上下文以及公理/归纳类型注册表 | 在该 API 的规则及已注册假设下的接受 |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | `SmtCertificate` 信封与预期证明义务哈希 | 信封检查与目标关联，随后在具备逐规则受检重构之前显式拒绝（`KernelError::UnsupportedSmtCertificate`） |
| 审计注册表与 `VerificationVerdict::StructuralOnly` | `verum_kernel` | 规则清单、文献引用与声明的需求 | 结构审查与溯源记录（`StructuralOnly`），区别于 `Discharged` 定理回放 |

源码位置：
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs)、
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs)、
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs)、
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs)、
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs)、
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs)、
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs)。

## 快速上手 {#quick-start}

运行一个无需外部公理即可完成验证的封闭算术定理及其可执行 `main` 函数：

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## 内核所处的位置 {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Verum 源码声明"] --> SP["verum_source_proof<br/>（隔离工作进程：pi-id/1 或 finite/1）"]
    SP --> C["封闭 verum-native/1 Judgment"]
    P["直接证书生成方"] --> C
    C --> ADM["verum_proof::admission<br/>（严格解码 + 结构边界）"]
    ADM --> A["proof_checker（代换 + WHNF）"]
    ADM --> B["proof_checker_nbe（NbE）"]
    A --> V["ReplayOutcome::Accepted<br/>（双方必须一致）"]
    B --> V
    S["SMT 求解器结果 + SmtCertificate"] --> R["verum_kernel 信封 + 哈希检查"]
    R --> W["拒绝：UnsupportedSmtCertificate"]
    F["框架声明与清单"] --> T["VerificationVerdict::StructuralOnly"]
```

对于极简证书路径，无需信任策略搜索与繁饰过程能够产出良类型的项：结果会被重新检查。
然而，检查一个项并不能确立其声明类型正是用户意图的命题陈述。将源码陈述、导入的定义与证书绑定在一起，是生成方与消费方各自承担的独立义务。

AST 到极简目标的桥接会显式拒绝定理参数和 `requires` 子句、源码函数契约以及源码精化类型。
这些路径在构造内核目标之前就会返回 `UnsupportedExpression`。显式形式化的 `VerificationGoal` 输入仍是单独的
API。关于被接受的片段及拒绝结果，参见[源码到目标的边界](../verification/knowledge-systems.md#source-to-goal-boundary)。

## `verum_proof` 与 `verum-native/1` 双重检查器 {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof`（`#![forbid(unsafe_code)]`）是独立的可移植证明项检查器
crate；`verum_kernel::proof_checker` 和 `verum_kernel::proof_checker_nbe` 只是其模块的薄层重导出。

准入入口点 `verum_proof::admission::replay` 为配置文件
**`verum-native/1`**（内涵型；验证器也可以显式选择启用 `verum-native-funext/1`
以获得函数外延性，且提交的产物无法静默加强所选配置文件）强制执行一套严格的多阶段流水线：

1. **严格解码与结构边界（`AdmissionLimits`）**：在不发生递归反序列化溢出的前提下强制限制最大输入字节数、迭代
   JSON 容器嵌套深度、节点数与项深度；拒绝未知或重复的 JSON 字段。
2. **作用域与陈述绑定**：检查所有 de Bruijn 变量均在其绑定器内封闭，且满足
   `judgment.statement == judgment.certificate.claimed_type`。
3. **双重独立项检查**：**同时**运行代换/WHNF 检查器（`Certificate::verify_with_foundation`）和求值规范化检查器（`proof_checker_nbe::verify_certificate_with_foundation`）。
   两者都必须成功才能返回 `ReplayOutcome::Accepted`。
4. **带类型的操作结果与检查器身份**：每次失败都映射到显式的 `ReplayOutcome`（`Accepted`、`Rejected`、`Unsupported`、`ResourceExhausted`、`Inconclusive`），从而使规范化燃料耗尽或结构上限绝不会伪装成语义拒绝。
   每份 `Report` 都携带一个覆盖准入策略、配置文件和检查器源码的 BLAKE3
   `checker_identity()` 摘要。

对于不受信任的输入，`verum_proof::process`（及 `verum-proof` 二进制文件）会在带有操作系统
`setrlimit` 上限（`RLIMIT_CPU`、`RLIMIT_STACK`、`RLIMIT_FSIZE`、`RLIMIT_CORE = 0`，以及非 macOS
Unix 上的 `RLIMIT_AS`）与父进程挂钟监督的隔离子进程中执行证明回放，并在接受裁决前校验返回的 `WorkerReceipt`。

## `verum_source_proof` 进程外源码边界 {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` 在生产解析器（`verum_fast_parser`）和
`verum_proof` 之上提供可选启用的精确源码繁饰：

- **两个显式配置文件**：`verum-source-pi-id/1` 繁饰选定的顶层
  `theorem`、`lemma` 或 `corollary` 声明（包括以 `forall` 书写的依值积或通过
  显式项应用 `law(j)` 实例化的纯元参数二阶依值定律假设
  `fn<i: meta X>() -> E(...)`，同时拒绝带有需要显式语义之属性的声明）；
  `verum-source-finite/1` 检查全有限源码片段的契约。
- **精确源码绑定**：每份 `SourceReport` 都绑定完整源码字节的 SHA-256 摘要、精确的
  UTF-8 声明跨度、繁饰器身份，以及嵌入的 `verum-native/1` `Report` 与
  `Judgment`（`SourceOutcome`：`Verified`、`Rejected`、`Unsupported`、`Inconclusive`、`Unavailable`）。
- **进程外隔离与有界报告解码**：不受信任的源码请求在有界工作进程
  （`WORKER_LIMITS`，`verum-source-replay` 二进制文件）中运行，而非在服务器或
  IDE 进程内直接运行。调用方通过 `SourceReport::decode_for(&bytes, &request)`
  （或 `SourceReport::decode_bounded` + `validate_for`）解码并校验工作进程输出，
  在核验配置文件、声明、源码/跨度哈希、繁饰器身份及原生检查器一致性之前，先执行
  `O(1)` 栈空间的迭代式 JSON 信封检查（`REPORT_JSON_NESTING_LIMIT`）并强制执行
  `AdmissionLimits` 结构边界——从而在普通栈上处理超过 128 层 JSON 容器的有效证明报告。
- **作用域限制**：两种源码配置文件均不认证编译器降级、字节码执行或原生代码生成。

对于 Pi/Id 证明图，`verum-source-replay --modules-review` 会提出一个待审核的目标。请将已批准的目标与输入分开保存。`verum-source-replay --modules-replay approved.json` 会依据该目标核对完整的导入图，并将每个封闭判断交给同一目录下的 `verum-proof` 检查。仅有目标提案不能证明定理成立。

## CoreTerm 演算 {#the-coreterm-calculus}

两种项语言各自承担不同角色：

- **`proof_checker::Term`** 使用 de Bruijn
  索引、宇宙层级表达式、依值函数与序对、恒等类型、自反性以及一个端点索引传输消去器。
  它还携带完整的一阶数据类型声明（含依值字段与索引）、自有构造器、索引归纳以及受检局部定义。
  它不包含任何任意 `Axiom`、SMT、精化或立方（cubical）构造器。
- **`term::CoreTerm`** 是繁饰与验证基础设施使用的更广泛的命名绑定器表示。
  它还表示精化、立方操作、商类型、归纳类型、模态以及已注册公理。某构造器的存在并不证明每一种表层语言用法都能降级到极简证书语言。

关于被接受的片段，参见[证明项规则参考](../verification/trusted-kernel.md)。
消费方必须指明所存储产物使用的是哪一种演算；两者绝不能通过仅仅更改格式标签而互换。

## 定型规则 {#typing-rules}

极简证书检查器从空上下文开始。它校验声明类型，推导证明项的类型，然后检查转换等价性（conversion）。
宇宙层级与依值代换都是该检查的一部分。在开放上下文中被接受的判断以该上下文为条件；在其中的假设被消除（discharged）或抽象掉之前，它不是一个封闭定理。

命名版本的 `verify_full` 接收一个公理注册表；`verify_with_inductives`
还会接收一个归纳类型注册表。它们的信任边界包含这些路径所使用的受检声明与显式假设。注册表审计成功并不能替代针对特定证明与其完整陈述的逐一检查。

对于命名的 `CoreTerm::Refine`，其构造要求基类型位于某个宇宙中，且在由精化绑定器扩展后的上下文中存在一个类型为
`Prop` 的开放谓词。检查器会规范化所推导出的谓词类型并独立强制执行深度限制。普通布尔值、数据值、类型或另一个命题的证明都不能替代该命题本身。
布尔源码谓词在跨越此边界之前需要受检地反射（reflection）为一个命题。构造成功确立了该精化是一个类型；它既不提供任何栖居者（inhabitant），也不证明其谓词的任何实例。此规则不会为单独的可移植证书演算扩展精化构造器。

## substitute 函数 {#the-substitute-function}

极简检查器通过 de Bruijn 移位与代换实现捕获避免（capture avoidance）。
更广泛的 `CoreTerm` 实现则使用命名绑定器与新名称生成。这两种算法作用于不同的载体，并且分别接受测试。

代换测试能够检测出具体的实现缺陷。而完整的元理论保持性定理（preservation
theorem）还必须把所有可容许的输入、上下文与归约关联起来。这是两种不同形式的证据。

## 定义相等性 {#definitional-equality}

转换等价取决于所选用的检查器及其可用的环境。当向更广泛的规范化器提供注册表时，它可以展开透明的注册表定义；而不透明公理仍保持不透明。因此，添加注册表可能会启用无注册表调用无法确立的等式。共享规范化代码并不意味着各入口点可以互换。

有界检查器可能会因资源限制而未能完成一次转换检查。消费方必须保留该资源结果，而不能据此推断命题为假。
[知识系统配置文件](../verification/knowledge-systems.md)规定了如何在存储的验证证据中保留这一区分。

## `AxiomRegistry` {#axiomregistry}

该注册表记录命名声明、声明类型以及框架归属。透明定义与不透明假设扮演不同的角色：定义有需要检查的主体；公设（postulate）则扩展了可以假定的前提。参考文献说明了某项假设的出处，而非确立该假设的证明项。

基础理论配置文件分类能够暴露已声明的不兼容性以及未解析的引用。它并不证明相对一致性，也不在任意基础理论之间构造忠实解释。

## SMT 证书 {#the-smt-certificate}

`SmtCertificate` 携带信封版本、后端身份、轨迹字节、证明义务哈希以及诊断元数据。
可执行内核在报告 `UnsupportedSmtCertificate`
之前会先校验信封：不透明的求解器输出没有经过检查的重构过程，既不能产生公理见证，也不能产生证明。格式错误的信封会保留其具体的校验错误。

`replay_smt_cert_with_obligation`
会在拒绝不受支持证据之前额外比对传入的预期哈希。这能检测出属于另一个证明义务的信封；哈希匹配既不是证明，也不是采纳求解器结果的许可。预期哈希必须来自消费该结果的验证目标，而不能来自证书本身。

准入需要经过检查的逐规则重构，或者应用于确切证明义务的已验证决策过程。求解器诊断信息与轨迹对于调查研究仍有价值，但它们不是极简的
`.vproof` 推导。抽象规则清单将 `K_Smt` 记录为 `Unsupported`，并将其排除在已导出推理规则与定理聚合之外。
在 `verum_kernel::verdict` 中，结构审查、清单审计和引用检查报告
`VerificationVerdict::StructuralOnly`——显式区别于 `VerificationVerdict::Discharged`——从而使诊断性观察绝不会授予定理消除权威。

## 可信计算基枚举 {#tcb-enumeration}

对于封闭的极简证书，执行边界包括所选检查器、证书解码器、宿主工具链/运行时以及运行机器。
语义边界还包括 `claimed_type` 与用户意图陈述之间的对应关系。

更广泛的路径会各自引入自身假设：注册表、求解器证明声明、外部证明假设或编译语义。请将这些依赖项附着在结果上。
自举（Self-hosting）改变的是实现语言；它本身并不能消除对编译器的信任，也不能确立一致性。

`KernelV0Kernel` 在检查其自举清单和已声明的元理论需求之前会先调用直接证书检查器。
因此它增加的是策略检查，而非第三个独立的项检查算法。参见[差分验证](../verification/two-kernel-architecture.md)。

## 测试覆盖 {#test-coverage}

在 Verum 语言源码检出目录中运行：

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

审计命令使用所选路径上的 `verum` 二进制文件。请记录其身份，并将正向对照与拒绝对照随报告一同保存。
一套通过的测试集为所演练的用例提供证据；洁净的清单或检查器之间的一致性并非整个实现可靠性的证明。

## 另请参阅 {#see-also}

- [知识系统验证配置文件](../verification/knowledge-systems.md)
  — 可复现检查与 Noesis 集成契约。
- [可信证明项检查器](../verification/trusted-kernel.md)
  — 规则、证书语言与边界限制。
- [外部证明器验证](./external-prover-verification.md)
  — 外部工具接受所确立的事实。
- [验证流水线](./verification-pipeline.md)
  — 面向编译器的集成。
