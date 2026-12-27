---
sidebar_position: 1
title: 教程
description: 多步骤引导式实战构建。从零开始打造可运行的程序。
slug: "/zh/docs/tutorials"
locale: "zh"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# 教程 {#tutorials}

篇幅较长、循序渐进的实战构建指南。每篇教程都会产出一个可运行的程序，并系统讲解语言的一个连贯切面。它们在设计上支持**按任意顺序**阅读——每篇都列出了前置知识，并深入覆盖一个核心概念切片。

**所有教程的前置条件**：
[安装](/zh/docs/getting-started/installation) 与
[语言导览](/zh/docs/getting-started/tour)。

想找简短的面向特定任务的代码片段？
请参阅 **[实战手册](/zh/docs/cookbook)**。

## 快速开始 {#quick-start}

在开始下方任何学习路径之前，先用一段 15 行的小程序验证你的工具链：

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## 选择学习路径 {#picking-a-track}

| 如果你想学习……                                            | 请从这里开始                                                            |
|----------------------------------------------------------|-----------------------------------------------------------------------|
| 通过一个小项目端到端体验这门语言                          | **[带类型的 CLI 工具](/zh/docs/tutorials/cli-tool)**                   |
| 单元测试、`@test_case`、属性测试与基准测试                 | **[测试实战演练](/zh/docs/tutorials/testing-walkthrough)**             |
| 精化类型与形式化验证                                       | **[精化类型](/zh/docs/tutorials/refinement-types)**                    |
| 模式匹配、`match`、活跃模式                               | **[模式匹配](/zh/docs/tutorials/pattern-matching)**                    |
| 协议与类 trait 的泛型编程                                 | **[协议](/zh/docs/tutorials/protocols)**                               |
| 上下文注入（依赖注入）                                    | **[上下文系统](/zh/docs/tutorials/context-system)**                    |
| 异步运行时、`nursery`、`select`                           | **[异步流水线](/zh/docs/tutorials/async-pipeline)**                    |
| 内存模型与三层引用系统                                    | **[内存安全](/zh/docs/tutorials/memory-safety)**                       |
| 构建非平凡程序（解析器、机器学习）                        | **[解析器](/zh/docs/tutorials/parser)** / **[小型神经网络](/zh/docs/tutorials/small-nn)** |

## 入门篇 {#for-beginners}

### [构建一个带类型的 CLI 工具](/zh/docs/tutorials/cli-tool) — 30 分钟 {#build-a-typed-cli-tool-30-min}

构建 `wordcount`——一个命令行行数、单词数与字节数统计工具，支持命令行标志、文本/JSON/CSV 输出格式、单元测试以及基准测试。

- **学到什么**：`Result`、`?` 错误传播、命令行参数（`core.base.env`）、文件 I/O（`core.io.fs`、`Path`）、格式化字符串、`tests/` 中的单元测试以及 `@bench`。
- **前置要求**：无。
- **另请参阅**：[cookbook/cli-tool](/zh/docs/cookbook/cli-tool)、
  [cookbook/file-io](/zh/docs/cookbook/file-io)、
  [language/error-handling](/zh/docs/language/error-handling)。

### [测试实战演练](/zh/docs/tutorials/testing-walkthrough) — 30 分钟 {#testing-walkthrough-30-min}

构建一个小型文本工具库，并将其测试套件从单个 `@test` 逐步扩展到 `@test_case` 表格用例、`@property` 收缩与回归锁定、CI 输出格式以及 `@bench` 基线。

- **学到什么**：`@test`、`@test_case`、`@property`、集成收缩（integrated shrinking）、`pbt-regressions.json`、`--interp` 与 `--aot`、JUnit / SARIF / TAP 输出以及 `verum bench` 基线。
- **前置要求**：无。
- **另请参阅**：[tooling/testing](/zh/docs/tooling/testing)、
  [tooling/property-testing](/zh/docs/tooling/property-testing)、
  [guides/testing-best-practices](/zh/docs/guides/testing-best-practices)。

### [模式匹配](/zh/docs/tutorials/pattern-matching) — 30 分钟 {#pattern-matching-30-min}

通过编写一个微型 Scheme 解释器（词法分析、语法解析、求值）遍历模式匹配的每一种形式。

- **学到什么**：`match`、记录模式、变体解构、守卫条件（`if` / `where`）、`or` 与 `and` 模式、`is` 类型测试。
- **前置要求**：无。
- **另请参阅**：[language/patterns](/zh/docs/language/patterns)、
  [language/active-patterns](/zh/docs/language/active-patterns)、
  [language/destructuring](/zh/docs/language/destructuring)。

## 类型理论篇 {#for-type-theory}

### [精化类型](/zh/docs/tutorials/refinement-types) — 45 分钟 {#refinement-types-45-min}

实现一个环形缓冲区，使其不变式——非空、有界、有序——在编译期由 SMT 求解器检查，而非在运行时检查。

- **学到什么**：`Int { self > 0 }`、`ensures`、`old(x)`、`@verify(formal)`、循环上的 `invariant` / `decreases`。
- **前置要求**：基本熟悉 `match`。
- **另请参阅**：[language/refinement-types](/zh/docs/language/refinement-types)、
  [verification/smt-routing](/zh/docs/verification/smt-routing)、
  [cookbook/refinements](/zh/docs/cookbook/refinements)。

### [协议](/zh/docs/tutorials/protocols) — 45 分钟 {#protocols-45-min}

构建一个小型序列化框架：定义 `Serialize` 协议，为核心类型实现它，并为用户类型派生它。

- **学到什么**：`type X is protocol { ... }`、`implement ... for ...`、关联类型、泛型约束、通过 `extends` 扩展协议、`@derive`。
- **前置要求**：泛型。
- **另请参阅**：[language/protocols](/zh/docs/language/protocols)、
  [language/generics](/zh/docs/language/generics)、
  [cookbook/write-a-derive](/zh/docs/cookbook/write-a-derive)。

## 应用开发篇 {#for-applications}

### [构建一个经验证的 HTTP 服务](/zh/docs/tutorials/http-service) — 60 分钟 {#build-a-verified-http-service-60-min}

一个微型短链接服务，具有精化类型路由、上下文注入的存储以及结构化并发。

- **学到什么**：路由、精化类型、`nursery`、`Semaphore` 有界工作池、使用注入的 mock 进行测试、结合循环不变式的 `@verify(formal)`。
- **前置要求**：CLI 教程（了解项目结构）。
- **另请参阅**：[cookbook/http-server](/zh/docs/cookbook/http-server)、
  [language/async-concurrency](/zh/docs/language/async-concurrency)。

### [构建一个经验证的 HTTP/3 服务](/zh/docs/tutorials/h3-service) — 75 分钟 {#build-a-verified-http-3-service-75-min}

构建 `tickr`——一个基于 QUIC 与 TLS 1.3 的事件流 HTTP/3 服务，具备精化类型主题与由 `nursery` 限定边界的扇出机制。

- **学到什么**：TLS 1.3 证书配置、`H3Server`、QUIC 监听器、精化类型订阅主题、Server-Sent Events 流式传输与可观测性。
- **前置要求**：HTTP 服务教程或 HTTP/3 服务器配方。
- **另请参阅**：[cookbook/h3-server](/zh/docs/cookbook/h3-server)、
  [cookbook/refinements](/zh/docs/cookbook/refinements)。

### [上下文系统](/zh/docs/tutorials/context-system) — 30 分钟 {#context-system-30-min}

从一个现有函数出发，将其从隐式全局状态逐步重构为完全显式的 `using [...]`。

- **学到什么**：`context`、`provide`、条件上下文（`if cfg.feature`）、命名/别名上下文、用于纯度证明的否定上下文。
- **前置要求**：CLI 教程。
- **另请参阅**：[language/context-system](/zh/docs/language/context-system)、
  [`stdlib/context`](/zh/docs/stdlib/context)。

## 库开发篇 {#for-libraries}

### [从零编写一个解析器](/zh/docs/tutorials/parser) — 45 分钟 {#write-a-parser-from-scratch-45-min}

为一个小型算术 DSL 编写组合子风格的解析器。

- **学到什么**：函数类型、基于 `Maybe` 的成功/失败、组合子组合、使用 `Heap<T>` 的递归 AST、属性测试。
- **前置要求**：泛型、模式匹配。
- **另请参阅**：[cookbook/regex](/zh/docs/cookbook/regex)、
  [language/functions](/zh/docs/language/functions)。

## 系统编程篇 {#for-systems}

### [一个经验证的数据结构](/zh/docs/tutorials/verified-data-structure) — 60 分钟 {#a-verified-data-structure-60-min}

实现一个有序列表，并使用 `@verify(formal)` 证明其排序不变式。

- **学到什么**：精化反射、不变式、反射谓词、循环不变式、用于终止性证明的 `decreases`。
- **前置要求**：精化类型教程。
- **另请参阅**：[language/refinement-types](/zh/docs/language/refinement-types)、
  [language/proof-dsl](/zh/docs/language/proof-dsl)、
  [cookbook/calc-proofs](/zh/docs/cookbook/calc-proofs)。

### [内存安全](/zh/docs/tutorials/memory-safety) — 45 分钟 {#memory-safety-45-min}

用三种方式构建一个自引用数据结构（双向链表）：使用 `&T`（Tier 0 默认值）、在逃逸分析允许处使用 `&checked T`，以及由你自行承担证明义务的 `&unsafe T`。

- **学到什么**：三层引用模型、CBGR（基于能力与代际的引用）、代际标签、`ThinRef` / `FatRef`、通过 `Cell` / `RefCell` 实现安全内部可变性、逃逸分析、何时自动提升为 Tier 1。
- **前置要求**：无（但所有权相关内容较为密集）。
- **另请参阅**：[language/memory-model](/zh/docs/language/memory-model)、
  [language/references](/zh/docs/language/references)、
  [language/cbgr](/zh/docs/language/cbgr)、
  [cookbook/arenas](/zh/docs/cookbook/arenas)。

## 并发编程篇 {#for-concurrency}

### [带背压的异步流水线](/zh/docs/tutorials/async-pipeline) — 55 分钟 {#an-async-pipeline-with-backpressure-55-min}

基于有界通道的扇出/扇入、重试逻辑以及收到终止信号时的优雅关闭。

- **学到什么**：通道、`select`、`Semaphore`、监督者模式、信号处理、精化类型阶段契约、结构化取消、`nursery` 上的超时处理。
- **前置要求**：上下文系统教程。
- **另请参阅**：[language/async-concurrency](/zh/docs/language/async-concurrency)、
  [cookbook/channels](/zh/docs/cookbook/channels)、
  [cookbook/scheduler](/zh/docs/cookbook/scheduler)、
  [cookbook/resilience](/zh/docs/cookbook/resilience)。

## 机器学习 / 数值计算篇 {#for-ml-numerics}

### [训练一个小型神经网络](/zh/docs/tutorials/small-nn) — 45 分钟 {#train-a-small-neural-net-45-min}

使用 `math.nn` 与自动微分构建 MNIST 分类器。

- **学到什么**：张量、静态形状、`autodiff.value_and_grad`、`nn.Linear`、`AdamW`、训练循环、通过依赖类型进行的形状验证。
- **前置要求**：了解精化类型会有帮助，但非必需。
- **另请参阅**：[`stdlib/math`](/zh/docs/stdlib/math)、
  [cookbook/shape-safe](/zh/docs/cookbook/shape-safe)。

## 教程之后下一步学什么？ {#what-s-next-after-tutorials}

- **[实战手册](/zh/docs/cookbook)** — 针对常见任务的简短专题指南。
- **[语言参考](/zh/docs/language/overview)** — 每个特性的规范性说明。
- **[标准库](/zh/docs/stdlib/overview)** — 完整的 API 目录。
- **[架构](/zh/docs/architecture/overview)** — 编译器、VBC（Verum 字节码）、运行时层级与 SMT 后端如何协同工作。
