---
sidebar_position: 1
title: 简介
description: 探索 Verum 语言平台——语言、执行、标准库、工具链与验证——并选择你的起点。
slug: "/zh/docs/intro"
locale: "zh"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Verum 语言平台 {#the-verum-language-platform}

**Verum 将系统编程语言、执行引擎、标准库、开发工具以及验证基础设施整合进同一平台。** 其核心设计问题是：如何让类型、内存、依赖、契约与架构在程序的整个生命周期中协同工作。

你可以从普通的函数、记录和模式匹配入手。精化类型用于表达对值的约束；上下文用于显式声明依赖；契约与证明则让你能够陈述并检查更强的性质。该平台的目标是将这些层级紧密连接起来，使关于系统的每一项主张都能同时追溯到其实现与其验证依据。

## 30 秒初识 Verum {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

将其保存为 `order.vr` 并运行 `verum run --interp order.vr`（`--interp` 是 `--tier interpret` 的简写，输出 `Order 1 paid: 42`），或运行 `verum verify order.vr` 以静态消解 `Positive` 精化类型约束。统一的 `type ... is` 语法同时覆盖精化类型、记录和和类型；`implement` 用于附加方法；`match` 检查穷尽性；`print(f"...")` 无需宏语法即可格式化并输出文本。

## 选择起点 {#choose-a-starting-point}

| 你的目标 | 从这里开始 | 进阶阅读 |
|-----------|------------|---------------|
| 来自 Rust、TypeScript、Go 或 C++ | [心智模型与术语对照](/zh/docs/getting-started/mental-model) | [迁移指南](/zh/docs/migrating/from-rust) |
| 运行一个程序 | [安装](/zh/docs/getting-started/installation) | [上手第一小时](/zh/docs/getting-started/first-hour) |
| 学习语法 | [语言导览](/zh/docs/getting-started/tour) | [语言参考](/zh/docs/language/overview) |
| 构建应用程序 | [项目结构](/zh/docs/getting-started/project-structure) | [标准库](/zh/docs/stdlib/overview) |
| 添加正确性检查 | [精化类型](/zh/docs/language/refinement-types) | [契约](/zh/docs/verification/contracts) |
| 了解执行机制 | [运行时层级](/zh/docs/architecture/runtime-tiers) | [编译管线](/zh/docs/architecture/compilation-pipeline) |
| 排查诊断信息 | [诊断信息](/zh/docs/reference/diagnostics) | [CLI 参考](/zh/docs/reference/cli-commands) |

## 各层如何协同工作 {#how-the-layers-fit-together}

### 语言与数据 {#language-and-data}

记录、和类型与穷尽式匹配用于对你的业务领域建模。协议与泛型用于表达可复用的行为。`List`、`Map`、`Set` 和 `Text` 提供了通用的集合词汇表，而 `Result` 与 `Maybe` 则分别表示可失败的操作和可选值。

请从[类型](/zh/docs/language/types)开始，接着探索[协议](/zh/docs/language/protocols)与[泛型](/zh/docs/language/generics)。限定类型名称用于标识声明所属的模块；即使两个记录拥有完全相同的字段，它们依然可以是不同的类型。

### 执行与内存 {#execution-and-memory}

编译器将源码降级为 Verum 字节码（VBC）。解释器直接执行该字节码，而 LLVM AOT 则将其编译为原生程序。在对比不同模式的行为时，请显式指定运行模式：

```bash
verum run --tier interpret events.vr   # 简写：verum run --interp events.vr
verum run --tier aot events.vr         # 简写：verum run --aot events.vr
```

`--interp` 和 `--aot` 分别是 `--tier interpret` 和 `--tier aot` 的简写。这些模式共享同一套语言和中间表示，但它们的实现覆盖范围仍需结合你的具体工作负载进行评估。[运行时指南](/zh/docs/architecture/runtime-tiers)解释了模式选择与相关限制。

引用限定符用于描述访问权限与检查策略，它们独立于执行模式，也独立于所有权或资源清理。在依赖引用限定符来表达生命周期保证之前，请先阅读[引用指南](/zh/docs/language/references)。

### 依赖、并发与标准库 {#dependencies-concurrency-and-libraries}

函数的 `using [...]` 子句用于声明其所需的上下文，从而将日志记录、时钟等依赖纳入函数接口的一部分。参见[上下文系统](/zh/docs/language/context-system)。

异步 API 同样具有执行契约。在当前实现中，调用异步函数会立即开始执行其函数体；请勿假定将已计算的结果传入超时或取消包装器即可使原操作变为可中断。[异步指南](/zh/docs/language/async-concurrency)说明了操作边界。

[标准库](/zh/docs/stdlib/overview)涵盖了基础集合、I/O、并发以及各类应用模块。请结合各模块的参考文档及其记录在案的状态，评估其 API 与受支持路径。

### 契约、证明与架构 {#contracts-proofs-and-architecture}

精化类型将谓词附加到类型之上；契约用于表达前置要求与后置条件。验证设置决定了某项义务是在执行期间检查、静态消解，还是附带生成证书。运行时检查会带来运行时开销；证明保证则取决于具体性质、受支持的语言构造以及所陈述的假设。

阅读[契约](/zh/docs/verification/contracts)以了解应用级性质，阅读[证明](/zh/docs/verification/proofs)以开展显式证明工作，阅读[可信内核](/zh/docs/architecture/trusted-kernel)以了解检查边界。某项性质通过验证，本身并不代表对编译器、标准库或部署环境的整体认证。

[将架构作为类型](/zh/docs/architecture-types)将同一理念延伸至能力、依赖以及边界不变量。架构声明及其生命周期状态使预期结构具备可检视性。

### 工具与开发闭环 {#tools-and-the-development-loop}

CLI 将编译和执行与格式化、测试及分析命令整合在一起。如果需要包含编辑器、源码架构视图以及绑定到源码的运行结果的一体化本地工作区，可通过 `verum studio .` 启动 **Verum Studio**（参见 [Studio 概览](/zh/studio)与 [Studio 手册](/zh/docs/tooling/studio)）。编辑器集成通过语言服务器实现。请从 [CLI 工具](/zh/docs/tooling/cli)、[编辑器支持](/zh/docs/tooling/lsp)或[命令参考](/zh/docs/reference/cli-commands)开始了解。

## 当前实现 {#current-implementation}

**已知限制：** 解释器与原生 AOT 的覆盖范围并非完全可互换。原生资源析构以及部分导入的泛型类型与可调用类型的组合仍存在尚未解决的正确性缺口。API 的存在、类型检查通过，或解释器运行通过，均不代表同一程序已满足原生部署就绪要求。请参阅[执行指南](/zh/docs/architecture/runtime-tiers)和[引用](/zh/docs/language/references)以了解受影响的契约。

在进行具体评估时，请记录工具链版本、目标平台、执行模式与相关设置，并在该配置下同时演练程序的成功路径与失败路径。除进程退出状态外，还应检查可观测输出与资源行为，并将这些检查随应用程序一并保留，以便在工具链变更时依据相同要求进行重新评估。

工业级可靠性是该平台的工程目标。就绪度是受支持配置与经过验证的工作负载所共同决定的属性，你所依赖的每一项保证背后都有明确的边界与证据支撑。
