---
sidebar_position: 1
title: 简介
description: 探索 Verum 语言平台——涵盖语言、执行引擎、标准库、开发工具与验证体系——并选择您的起点。
slug: "/zh/docs/intro"
locale: "zh"
canonicalId: "intro"
canonicalSha256: "5381eb992a1f48c5"
---

# Verum 语言平台 {#the-verum-language-platform}

**Verum 将系统级编程语言、执行引擎、标准库、开发工具与验证基础设施集于同一平台。** 其核心设计问题在于，如何让类型、内存、依赖、契约与架构在程序的整个生命周期内协同工作。

您可以从普通函数、记录和模式匹配开始。精化类型表达对值的约束；上下文命名依赖项；契约与证明则让您能够陈述并检验更强的性质。该平台的目标在于将这些层次紧密衔接，使关于系统的主张都能追溯至其实现与验证依据。

## 选择起点 {#choose-a-starting-point}

| 您的目标 | 从这里开始 | 继续阅读 |
|----------|------------|----------|
| 运行程序 | [安装](/zh/docs/getting-started/installation) | [第一小时入门](/zh/docs/getting-started/first-hour) |
| 学习语法 | [语言导览](/zh/docs/getting-started/tour) | [语言参考](/zh/docs/language/overview) |
| 构建应用 | [项目结构](/zh/docs/getting-started/project-structure) | [标准库](/zh/docs/stdlib/overview) |
| 添加正确性检查 | [精化类型](/zh/docs/language/refinement-types) | [契约](/zh/docs/verification/contracts) |
| 了解执行机制 | [运行时层级](/zh/docs/architecture/runtime-tiers) | [编译流水线](/zh/docs/architecture/compilation-pipeline) |
| 排查诊断信息 | [诊断参考](/zh/docs/reference/diagnostics) | [CLI 参考](/zh/docs/reference/cli-commands) |

## 各层如何协同工作 {#how-the-layers-fit-together}

### 语言与数据 {#language-and-data}

记录、和类型与穷尽模式匹配用于对业务领域进行建模。协议与泛型表达可复用的行为。`List`、`Map`、`Set` 与 `Text` 提供通用的集合词汇，而 `Result` 与 `Maybe` 则分别表示可能失败的操作与可选值。

可先从[类型](/zh/docs/language/types)开始，再进一步了解[协议](/zh/docs/language/protocols)与[泛型](/zh/docs/language/generics)。限定类型名称用于标识拥有该声明的模块；两个字段完全相同的记录仍然可以是不同的类型。

### 执行与内存 {#execution-and-memory}

编译器将源码降级为 Verum 字节码。解释器直接执行该字节码，而 LLVM AOT 则将其编译为原生程序。对比不同模式的行为时，请显式指定执行模式：

```bash
verum run --tier interpret events.vr
verum run --tier aot events.vr
```

各模式共享同一套语言与中间表示，但您仍需针对具体工作负载评估其实现覆盖范围。[运行时指南](/zh/docs/architecture/runtime-tiers)详细说明了模式选择与相关限制。

引用限定符描述访问权限与检查策略。它们独立于执行模式，也独立于所有权或资源清理。在依赖引用限定符来表达生命周期保证之前，请先阅读[引用指南](/zh/docs/language/references)。

### 依赖、并发与标准库 {#dependencies-concurrency-and-libraries}

函数的 `using [...]` 子句声明其所需的上下文，从而使日志记录器、时钟等依赖成为函数接口的一部分。请参阅[上下文系统](/zh/docs/language/context-system)。

异步 API 同样具有执行契约。在当前实现中，调用异步函数会立即启动其函数体；切勿假定将已计算出的结果传入超时或取消包装器就能使原操作变为可中断。[异步与并发指南](/zh/docs/language/async-concurrency)阐明了操作边界。

[标准库](/zh/docs/stdlib/overview)涵盖基础集合、I/O、并发以及应用模块。请结合各模块的参考文档与已记录的实现状态，评估其 API 与受支持路径。

### 契约、证明与架构 {#contracts-proofs-and-architecture}

精化类型为类型附加谓词。契约表达前置要求与后置条件。验证设置决定了某项验证义务是在执行期检查、静态消除，还是附带证明证书。运行时检查会带来运行时开销；证明保证则取决于具体性质、受支持的语言构造以及所声明的假设。

应用级性质请参阅[契约](/zh/docs/verification/contracts)，显式证明工作请参阅[证明](/zh/docs/verification/proofs)，检验边界请参阅[可信内核](/zh/docs/architecture/trusted-kernel)。对某项性质的验证本身并不代表对编译器、标准库或部署环境的认证。

[架构即类型](/zh/docs/architecture-types)将同一理念延伸至能力、依赖关系与边界不变量。架构声明及其生命周期状态使预期的系统结构可被审查。

### 工具与开发闭环 {#tools-and-the-development-loop}

CLI 将编译与执行同格式化、测试及分析命令集成在一起。编辑器集成通过语言服务器实现。可先从 [CLI 工具](/zh/docs/tooling/cli)、[编辑器支持](/zh/docs/tooling/lsp)或[命令参考](/zh/docs/reference/cli-commands)入手。

## 当前实现 {#current-implementation}

**已知限制：** 解释器与原生 AOT 的支持范围尚不可互换。原生资源析构以及导入的泛型与可调用类型的部分组合仍存在尚未解决的正确性缺口。某个 API 的存在、类型检查通过，或解释器运行通过，均不足以证明同一程序已具备原生部署条件。受影响的契约细节请查阅[执行指南](/zh/docs/architecture/runtime-tiers)与[引用](/zh/docs/language/references)。

在进行具体评估时，请记录工具链版本、目标平台、执行模式及各项配置，并在该配置下演练程序的成功路径与失败路径。除进程退出状态外，还需核查可观测输出与资源行为。请将这些检查随应用程序一同保留，以便对照相同的要求评估工具链变更。

工业级可靠性是本平台的工程目标。就绪度取决于受支持的配置与经过验证的工作负载，且您所依赖的每项保证都应具备明确的边界条件与实证依据。
