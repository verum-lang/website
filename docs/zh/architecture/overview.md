---
sidebar_position: 1
title: "架构概览"
description: "Verum 编译器的分层架构——以 VBC（Verum 字节码）为核心、基于能力路由的 SMT，以及对“层级”两种含义的严格区分。"
locale: "zh"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/zh/docs/architecture/overview"
---

# 架构概览 {#architecture-overview}

Verum 是一个**以 VBC（Verum 字节码）为核心（VBC-first）**的编译器：每个程序都会降级为 Verum 字节码（VBC），并通过**两个生产级执行层级**来运行——**Tier 0 VBC 解释器**或 **Tier 1 LLVM AOT 原生代码**。配套的 **MLIR AOT** 路径会将 `@device(gpu)` 内核提前编译为 GPU 二进制代码，并嵌入最终的可执行文件中。此外，还存在用于交互式开发与热重载的实验性 JIT 入口点（位于 `verum_compiler::pipeline` 中的 `execute_llvm_jit` 和 `run_mlir_jit`，受 `CompilationMode::Jit` 与 `CompilationMode::MlirJit` 控制），但 JIT 并非生产级执行层级。

**“层级”（Tier）在本代码库中有两种不同的含义，将两者混淆是阅读本页时最常见的误解。** 执行层级是指 Tier 0（VBC 解释器）与 Tier 1（LLVM AOT 原生编译器）。CBGR（基于能力与代际的引用）层级则指三种引用类型——`&T`（运行时检查）、`&checked T` 和 `&unsafe T`（在 AOT 下解引用检查开销为零）——这正是 `verum_vbc` 中 `CbgrTier::Tier0/1/2` 所命名的内容。该编译器是一个包含 43 个成员的 Rust 工作区，按五层结构组织，外加一个轻量的第 1.5 层（共享协议类型定义），用于打破类型系统与 SMT 后端之间原本会出现的循环依赖。

## 快速开始 {#quick-start}

运行一个简短的自包含程序，遍历完整的编译器栈——词法分析器、语法解析器、精化类型检查器、CBGR 借用检查以及 VBC 执行：

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## 阅读路径 {#reading-paths}

根据你访问本页的目的选择阅读路径：

- **只想使用 Verum？** 跳过本节，直接前往
  [语言概览](/zh/docs/language/overview)。
- **想了解内部原理？** 阅读本页，然后阅读
  [编译流水线](/zh/docs/architecture/compilation-pipeline)，
  再阅读 [VBC 字节码](/zh/docs/architecture/vbc-bytecode)。
- **想为编译器做贡献？** 阅读本页，然后阅读
  [Crate 分布图](/zh/docs/architecture/crate-map)，
  再深入你所涉及领域的具体 crate。
- **想调试编译器问题？** 在
  [Crate 分布图](/zh/docs/architecture/crate-map) 中找到最可能相关的 crate，并顺着其中的 `Key files` 列查找。
- **想编写工具（模糊测试器、静态检查器、转换器）？** 阅读
  [VBC 字节码](/zh/docs/architecture/vbc-bytecode)——VBC 是稳定的中间表示。

## 整体架构 {#the-big-picture}

```mermaid
flowchart TD
    SRC[["源码 (.vr)"]]

    subgraph L0["第 0 层 — 基础层"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["第 1 层 — 语法解析"]
        L1A["编译路径：verum_lexer (原生扫描器) → verum_fast_parser → verum_ast"]
        L1B["IDE 路径：verum_parser · verum_syntax（无损红绿树）"]
    end

    subgraph L15["第 1.5 层 — 共享协议类型"]
        L15A["verum_protocol_types<br/>共享类型定义（无逻辑）"]
    end

    subgraph L2["第 2 层 — 类型系统 + 验证"]
        L2A["verum_types<br/>推导 · 合一 · 精化 · 立方类型"]
        L2B["verum_cbgr<br/>引用分析套件（逃逸 · NLL · Polonius · …）"]
        L2C["verum_smt<br/>基于能力路由的 SMT 层"]
        L2D["verum_verification<br/>VCGen · 霍尔逻辑 · 策略"]
        L2E["verum_modules<br/>解析器 · 一致性 · 并行加载器"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>可移植 verum-native/1 检查器 · LCF 可信核心"]
        L2G["verum_core<br/>带类型流水线 IR"]
    end

    subgraph L3["第 3 层 — 执行（VBC 优先）"]
        L3A["verum_vbc<br/>字节码 · Tier 0 解释器 · 代码生成"]
        L3B["verum_codegen<br/>Tier 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["第 4 层 — 编排与工具"]
        L4A["verum_compiler<br/>流水线 · 派生宏 · 卫生性"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio 工作区 · 智能体工具"]
        L4D["verum_stdlib_precompiler<br/>构建时标准库归档"]
    end

    OUT[["可执行文件 / 解释执行结果"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "带类型 IR" --> L3
    L3 --> L4 --> OUT
```

## 核心 crate 一览 {#key-crates-at-a-glance}

| Crate | 职责 |
|-------|------|
| `verum_common`         | 语义类型原语（`List`、`Text`、`Map` 等）与共享布局常量。 |
| `verum_fast_parser`    | 主递归下降解析器——在编译路径上直接生成 AST。 |
| `verum_ast`            | AST 节点定义与元函数注册表。 |
| `verum_syntax`         | 供格式化工具与 IDE 使用的无损红绿树（不在编译路径上）。 |
| `verum_protocol_types` | 共享协议 / GAT / CBGR 谓词类型定义（不含逻辑）。 |
| `verum_types`          | 类型推导、合一、精化类型、立方类型、依赖类型、穷尽性检查、计算属性。 |
| `verum_cbgr`           | 引用层级分析套件（逃逸分析、NLL、Polonius、指向分析、SMT 别名分析等）。 |
| `verum_smt`            | 基于能力路由的 SMT 层——在求解器适配器之间进行交叉验证的组合执行器。 |
| `verum_verification`   | 霍尔逻辑、VCGen（验证条件生成）、策略求值器、依赖验证器、证书回放。 |
| `verum_proof`          | 独立的 `#![forbid(unsafe_code)]` 可移植 `verum-native/1` 双重替换 + NbE 证书检查器。 |
| `verum_kernel`         | 封装 `verum_proof` 的 LCF 风格可信证明内核核心，包含元检查器、公理与证明器导出器。 |
| `verum_source_proof`   | 进程外源码证明细化与有界回放工作进程（`verum-source-replay`）。 |
| `verum_core`           | 带类型流水线 IR——AST 与内核之间的稳定契约。 |
| `verum_modules`        | 模块解析、一致性检查、并行加载器、cog 解析器。 |
| `verum_vbc`            | 字节码、解释器（Tier 0）、VBC 代码生成、单态化、归档格式。 |
| `verum_codegen`        | LLVM AOT（CPU，Tier 1）+ MLIR AOT（GPU）后端。 |
| `verum_compiler`       | 阶段编排、派生宏、卫生性、嵌入式标准库、增量编译器。 |
| `verum_lsp`            | LSP 3.17 服务器。 |
| `verum_dap`            | Debug Adapter Protocol（调试适配器协议）服务器。 |
| `verum_workbench`      | Studio 宿主、共享项目分析以及经审查的智能体操作。 |
| `verum_cli`            | 命令行前端（二进制程序 `verum`）。 |

上表列出了核心组件。其余支持性 crate 包括：

- `verum_lexer`、`verum_ast_derive` 与 `verum_stdlib_precompiler`；
- `verum_error` 与 `verum_diagnostics`——错误与诊断类型；
- `verum_parser`——供 `verum_lsp`、`vtest` 和集成测试使用的无损增量 IDE 解析器（不在编译路径上，编译路径直接经过 `verum_fast_parser`）；
- `verum_test_support`、`verum_integration_tests`；
- 位于 `crates/llvm/` 下的七个树内 LLVM / MLIR 绑定 crate（`verum_llvm{,_sys,_derive}`、`verum_mlir{,_sys,_macro}`、`verum_tblgen`）——本项目不使用 `inkwell` 或 `melior`；
- 位于 `verum_smt` 之后的两个内部 SMT 求解器绑定 crate（`cvc5-sys`、`z3-src`）；
- 位于 `vcs/` 下的五个运行器 crate：`vtest`、`vbench`、`verum_vfuzz`（`vfuzz`）、`isabelle_graph_import`、`meta_engines`。

有关完整的工作区 crate 分布图及其关键文件和入口点，请参阅 **[Crate 分布图](/zh/docs/architecture/crate-map)**。

## 流水线摘要 {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · 标准库"]
    P1["1 · 解析 (verum_fast_parser)"]
    P2["2 · 元注册表"]
    P3["3 · 展开"]
    P3A["3a · 契约 (SMT)"]
    P4["4 · 语义 + CBGR"]
    P4A["4a · 自动微分"]
    P4B["4b · 上下文"]
    P5["5 · VBC 代码生成"]
    P6["6 · 单态化"]
    P7["7 · 执行<br/>Tier 0 解释 · Tier 1 AOT"]
    P75["7.5 · 链接（仅 AOT）"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR **不在**主流水线中——它仅用于服务 SMT 验证器及高级优化 Pass。完整阶段细节请参阅：**[编译流水线](/zh/docs/architecture/compilation-pipeline)**。

## 能力成熟度 {#capability-maturity}

### 生产级 {#production}

- 带有数据流敏感窄化的双向类型推导。
- 带 SMT 消解的精化类型。`@verify(...)` 接受 27 种写法，它们会映射到三个级别——`runtime`、`static` 与 `proof`。`formal`、`thorough`、`certified`、`fast`、`synthesize`、`complexity_typed` 以及三种 `coherent_*` 变体都会折叠为 `proof`；它们所指代的更细粒度策略由下游的 `VerifyStrategy` 分派，而非由级别本身决定（`verum_verification::level`、`VerificationLevel::from_annotation`）。
- 依赖类型——Π、Σ、路径类型、计算单价性。
- 带有 HoTT 原语与 HIT 的立方规范化器。
- 基于能力路由的 SMT 层，按理论签名对验证义务分类并选择最佳求解器适配器；标记为高保证的义务可通过并行运行多个适配器进行交叉验证。
- VBC 字节码及基于分派表的 Tier 0 解释器。
- Tier 1 LLVM AOT 代码生成，支持层级感知的 CBGR 降级（`Ref` / `RefChecked` / `RefUnsafe`）以及直接 LLVM IR / `.ll` 内建模块，零项目自研 C/C++ 垫片。
- CBGR 内存安全——多模块分析套件（逃逸分析、NLL、Polonius、指向分析、SMT 别名、所有权、生命周期、并发等），为每个引用提供层级决策依据。
- 模块系统：七种可见性——`public`、`public(cog)`、`public(super)`、`public(in path)`、`internal`、`protected` 以及默认的私有可见性（`verum_ast::decl::Visibility`）——外加一致性检查（孤儿规则 + 重叠 + 特化）、破环策略排序与并行加载。
- 结构化并发：`async`、`await`、`spawn`、`nursery`、工作窃取执行器。
- 由编译器计数的资源类型：`type affine T`（至多一次）与 `type linear T`（恰好一次）。恰好一次的义务会在每个 `return` 以及函数体末尾检查；函数自身的参数可豁免，因为参数是通过移入到达的，其作用域结束处即为销毁点。
- 作为类型的能力衰减：`T with [Read, Write]` 可以传入要求 `T with [Read]` 的位置，反之则不行（`error<E411>`）。未受限的 `T` 满足任何限制——它未声明限制，因此传入它本身就是一种衰减。注意此处的“能力”（capability）一词与“基于能力路由的 SMT”不同，后者指代 SMT 求解器的理论路由。
- LSP 3.17 服务器、DAP 调试服务器、Studio 工作区、REPL。
- 覆盖完整项目生命周期的 CLI（build、run、test、check、lint、fmt、audit、bench、doc、doctor、publish 等）。

### 已验证 {#validated}

- 由 `@device(gpu)` 触发的 MLIR GPU AOT 路径（`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal）。
- 带有 `verum-native/1` 双重替换 + NbE 证明回放（`verum_proof`）的携证明 VBC 归档。`verum export` 支持 `typed-ir` 和 `owl2-fs`，并以失败关闭策略拒绝外部证明助手定理导出（退出码 `106`），而 `verum audit --kernel-soundness` 与 `--external-prover-replay` 则会为 Lean、Coq、Isabelle（结构片段）和 Agda（清单）导出抽象的 38 条内核可靠性模式目录。
- 针对 `@differentiable` 函数的自动微分（VJP）生成。
- 带有生产力分析的余归纳类型。

### 实验性 {#experimental}

- 实验性 JIT 执行模式（通过 LLVM `ExecutionEngine` 实现的 `CompilationMode::Jit` 与通过 MLIR `ExecutionEngine` 实现的 `CompilationMode::MlirJit`），用于交互式热重载工作流——并非生产级执行层级。
- 经过 MLIR 的 CPU 路径（LLVM 仍是生产级 CPU 后端）。
- 带有量词实例化提示的高级精化反射。
- `verum_verification` 中的分离逻辑扩展。

## 系统不变量 {#invariants-of-the-system}

这些不变量在每条代码路径和每个阶段都成立。如果你发现了例外，那几乎可以肯定是一个缺陷：

### 1. VBC 是唯一的中间表示 {#1-vbc-is-the-single-intermediate}

每个源码程序都会编译为 VBC。无论是 Tier 0 解释器还是 Tier 1 LLVM AOT 后端，都不会直接消费原始 AST 来执行程序。绕过 VBC 会导致不同执行层级的语义分裂，这是被禁止的设计方向。

### 2. 验证沿阶梯单调增强 {#2-verification-is-monotone-up-the-ladder}

如果一个函数通过了 `@verify(proof)`，它就一定能通过所有更宽松的级别（`static`、`runtime`）。提升验证级别绝不会使原本无效的函数突然变得有效——只会让它变得无效——因此调用方可以放心依赖被调用方提供的更严格保证。

这是一项设计属性，而非运行时重新检查。`VerificationLevel`（`Runtime`、`Static`、`Proof`）并未派生 `Ord`，流水线中也不会在更宽松的级别下重新运行函数以确认该蕴含关系。这一性质之所以成立，是因为各级别在构造上是嵌套的——更宽松的分析是对同一组验证条件施加严格更弱的义务——并且每个验证 Pass 都保持这种单调性。

### 3. CBGR 降级必须显式声明 {#3-cbgr-demotions-are-explicit}

当逃逸分析成功时，编译器可以静默地将 `&T` **提升**为 `&checked T`。但它绝不能静默**降级**——Tier 2 的 `&unsafe T` 在源码层面始终需要 `unsafe` 块。

编译 `fn read(r: &unsafe Cell) -> Int { r.n }` 并在 `unsafe` 块之外以 `read(&unsafe c)` 调用它将被拒绝：

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. 上下文显式传播，绝非隐式环境 {#4-contexts-propagate-they-are-never-ambient}

函数的 `using [...]` 子句具有权威性。被调用方无法获取调用方未提供的上下文。默认情况下，派生任务（spawned task）会继承父任务的上下文栈，而显式转发（`spawn using [...]`）则会丢弃其余所有上下文。

### 5. 无隐藏内存分配 {#5-no-hidden-allocation}

使用 `Heap.new(value)` 创建唯一所有者，使用 `Shared.new(value)` 创建引用计数所有者。集合类型可使用 `with_capacity(n)` 预留存储空间。Arena 内存池暴露其自身的分配 API。

### 6. 在可判定的位置检查穷尽性 {#6-exhaustiveness-is-checked-where-it-can-be-decided}

针对变体类型或 `Bool` 的 `match` 表达式，如果所有分支均不带守卫条件，则必须覆盖每一种情况；遗漏情况会产生 `error<E0601>`，而非运行时 panic。主动模式（active patterns）是不透明的——当它们是唯一的备选项时，必须提供一个兜底分支 `_ => …`。

有意不进行穷尽性检查的情况如下：

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // 已接受 —— 某个分支带有守卫条件，
}                            // 且 Shade.Blue 完全未被覆盖

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // 已接受 —— Int 没有有限的
}                            // 构造子集合可用于穷尽性检查
```

守卫条件会使静态覆盖判定变得不精确（检查器通常无法判定 `Red if n > 0` 是否覆盖了 `Red`），而 `Int`、`Float` 和 `Text` 没有可枚举的有限构造子集合。穷尽性检查专门适用于针对有限和类型与 `Bool` 的无守卫匹配。

### 7. 计算属性与上下文均在类型中显式可见 {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum 将两种正交机制区分开来，并在每个函数签名中同时显式暴露：

- **上下文系统（运行时依赖注入）**——通过 `context` 声明，使用 `provide` 安装，并通过 `using [Logger, Database, ...]` 请求。位于 `core/context/standard.vr` 中的标准库上下文（`Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`，加上从 `core/context/random.vr` 重新导出的 `Random`）以及用户自定义上下文绝非隐式环境；调用点可在签名中看到每一个所需的运行时依赖。
- **计算属性（编译期副作用跟踪）**——`Pure`、`IO`、`Async`、`Fallible` 与 `Mutates` 在编译期以零运行时开销进行跟踪（`verum_types/src/computational_properties.rs`），并体现在诸如 `async fn` 和 `throws(E)` 等签名中。

诸如 `print`、`assert` 和 `panic` 等内置原语不需要 `using [...]` 子句，而用户自定义上下文与标准库上下文则始终需要。

### 8. 资源义务是严格计数的，而非建议性的 {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` 表示至多使用一次，`type linear T` 表示恰好使用一次，两者均由编译器强制执行而非仅作 lint 提示。丢弃一个 `linear` 值——即在仍持有该值时到达函数末尾或执行 `return`——会产生 `error<E303>: linear value '...' must be consumed exactly once`。函数自身的参数可豁免：参数是通过移入到达的，其作用域结束处即为销毁点，这使得诸如 `fn close(h: Handle) { }` 等规范消费者得以成立。

在 `match` 的每个分支中消费一个值是被接受的，因为恰好会执行一个分支；若仅在其中一个分支消费，并在 `match` 之后再次使用该值，则会被拒绝。

### 9. 能力只能让渡，绝不可凭空获取 {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` 可以传入要求 `T with [Read]` 的位置。反向传递会触发 `error<E411>`，并在报错中指明值所携带的能力与所要求的能力。未受限的 `T` 满足任何限制——它未声明限制，即拥有完整权限，因此传入它本身就是一种衰减。

能力限制的是可以对值执行哪些操作，它不会改变值本身是什么，因此受限的记录类型仍然是记录类型，其字段依然可以访问——`fn narrow(s: Store with [Read]) -> Int { s.n }` 能够正常编译，传入 `Store with [Read, Write]` 或未受限 `Store` 的调用方都能干净地满足该约束。

## 跨层数据流 {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr 源码"]
    RG["红绿树<br/>无损语法（verum_parser · verum_syntax）"]
    AST["抽象语法树<br/>(verum_lexer · verum_fast_parser)"]
    NR["名称解析后的 AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["展开后的 AST"]
    VBC["VBC 模块"]
    OUT["可执行文件 / .cog 归档"]
    LSP[["verum_lsp · 重命名 · 格式化 ·<br/>结构化编辑"]]
    CBGR[["CBGR 分析<br/>（并行）"]]
    MONO[["单态化<br/>（并行）"]]
    T0[["Tier 0：VBC 解释器"]]
    T1[["Tier 1 AOT：LLVM IR → 原生代码 · MLIR → GPU"]]

    SRC -- "直接到 AST 解析（编译路径）" --> AST
    SRC -. "无损增量解析（IDE 路径）" .-> RG
    RG -.-> LSP
    AST -- "解析 + 模块" --> NR
    NR -- "类型推导" --> TA
    TA -.-> CBGR
    TA -- "精化 + SMT" --> VA
    VA -- "宏展开<br/>+ 卫生性" --> EA
    EA -.-> MONO
    EA -- "VBC 降级" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

编译路径通过 `verum_lexer` 和 `verum_fast_parser` 将 `.vr` 源码直接解析为 AST，不分配红绿树。无损红绿树（`verum_parser` / `verum_syntax`）运行在一条专用于 `verum_lsp`、格式化以及增量编辑器操作的独立 IDE 分支上。编译流水线内部的虚线箭头表示向降级阶段输入数据的并行 Pass。

## 关键设计决策（及其原因） {#key-design-decisions-and-why}

### 为何选择 VBC 作为稳定 IR？ {#why-vbc-as-the-stable-ir}

稳定的字节码带来了以下优势：
- 从源码到执行的**单一降级路径**；解释路径与编译路径之间不存在分叉。
- 为检查器、反汇编器、模糊测试器以及跨 cog 缓存提供统一的**工具接口面**。
- **携证明分发**——cog 以 `.cog` 归档形式分发，其中包含 VBC 以及可选的证明证书；验证器无需重新解析 Verum 源码即可重新核验。

### 为何采用基于能力路由的 SMT？ {#why-capability-routed-smt}

不同的求解器实现各有专长——有的更擅长线性算术和无量词片段，有的则在字符串、带解释的位向量、有限模型查找或特定理论组合上表现更佳。能力路由器会按理论签名对每个验证义务进行分类，并将其分派给最适合的适配器。对于高保证义务，组合执行器还可以并行运行多个适配器进行交叉验证。该接口与具体求解器无关，因此无需触及验证流水线即可替换适配器。

### 为何采用三级 CBGR 层级？ {#why-three-cbgr-tiers}

单一层级会迫使设计陷入两难：要么在每处解引用都付出检查代价，要么将手动生命周期安全推给裸指针。三级划分让编译器能够在逃逸分析证明安全时自动提升，在引用发生逃逸时默认保留运行时基于代际的检查，从而仅在必要之处为安全性付出成本。

### 为何采用统一的 `verum_compiler` 阶段编排器？ {#why-unified-verumcompiler-phase-orchestrator}

各阶段之间存在非平凡的依赖关系——CBGR 既需要类型信息，也需要来自守卫条件的窄化类型；宏展开又可能生成新的类型，从而重启类型推导。相比分散在各个 crate 中的阶段实现，使用具备声明式阶段 DAG 的单一编排器更容易推理和维护。

## 本节文档 {#documents-in-this-section}

- **[编译流水线](/zh/docs/architecture/compilation-pipeline)**——第 0 到第 7.5 阶段的详细说明。
- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)**——操作码映射、模块格式、解释器。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)**——Tier 0 解释器与 Tier 1 AOT、GPU 双路径、异步调度器。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)**——头部布局、能力位、VBC 层级操作码、MLIR 方言。
- **[代码生成](/zh/docs/architecture/codegen)**——LLVM AOT (CPU) 与 MLIR AOT (GPU) 后端。
- **[内建与 ABI 契约](/zh/docs/architecture/intrinsic-and-abi-contracts)**——VBC 内建分派权威、零 C 垫片降级、返回引用与 FFI 字节缓冲区契约。
- **[标准库环状架构](/zh/docs/architecture/stdlib-ring-architecture)**——分层的 `core/` 标准库环与依赖边界。
- **[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**——Tier 1 AOT 操作系统边界与链接审计规则。
- **[可信内核](/zh/docs/architecture/trusted-kernel)**——`verum_proof`、`verum_kernel` 与 TCB 边界。
- **[SMT 集成](/zh/docs/architecture/smt-integration)**——求解器适配器如何接入系统。
- **[验证流水线](/zh/docs/architecture/verification-pipeline)**——第 3a 阶段 + 第 4 阶段求解器内部机制。
- **[增量编译](/zh/docs/architecture/incremental-compilation)**——指纹识别与缓存策略。
- **[执行环境 (θ+)](/zh/docs/architecture/execution-environment)**——每任务统一内存 / 能力 / 恢复 / 并发模型。
- **[Crate 分布图](/zh/docs/architecture/crate-map)**——全部 43 个工作区 crate 及其关键文件与构建顺序。
