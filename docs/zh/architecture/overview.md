---
sidebar_position: 1
title: 架构概览
description: "Verum 编译器的分层架构 —— VBC 优先、基于能力路由的 SMT，以及严格区分“层级（tier）”的两种含义。"
locale: "zh"
canonicalId: "architecture/overview"
canonicalSha256: "c847fcc92a982bea"
slug: "/zh/docs/architecture/overview"
---

# 架构概览 {#architecture-overview}

Verum 是一个 **VBC（Verum 字节码）优先**的编译器：每个程序都会先降级为 Verum 字节码，随后 VBC 要么被解释执行，要么通过 LLVM 编译为原生代码。另一条独立的 MLIR 路径用于为 `@device(gpu)` 代码发射 GPU 二进制文件，同时 LLVM 与 MLIR 也都具备 JIT 入口点（`verum_compiler::pipeline` 中的 `execute_llvm_jit`、`run_mlir_jit`）。

**“层级（Tier）”在本代码库中有两种截然不同的含义，将两者混为一谈是阅读本页时最常见的误解。** 执行层级（Execution tiers）指的是解释器与 AOT 编译器。CBGR（基于能力与代际的引用）层级指的是三种引用种类——`&T`（运行时检查）、`&checked T` 与 `&unsafe T`（两者均零开销）——它们正是 `verum_vbc` 中 `CbgrTier::Tier0/1/2` 所命名的对象。整个编译器是一个由五个层次构成的 Rust 工作区，外加一个薄薄的 Layer 1.5 共享协议类型定义层，用以打破类型系统与 SMT 后端之间原本会出现的循环依赖。

## 阅读路径 {#reading-paths}

根据你访问本节的目的：

- **只想使用 Verum？** 跳过本节，直接前往[语言概览](/zh/docs/language/overview)。
- **对内部原理感兴趣？** 先阅读本页，然后阅读[编译流水线](/zh/docs/architecture/compilation-pipeline)，接着阅读 [VBC 字节码](/zh/docs/architecture/vbc-bytecode)。
- **准备为编译器做贡献？** 先阅读本页，然后查阅 [Crate 索引](/zh/docs/architecture/crate-map)，再深入你所涉及领域对应的 crate。
- **调试编译器问题？** 在 [Crate 索引](/zh/docs/architecture/crate-map)中找到最可能的 crate，并沿其 `Key files` 列追踪。
- **编写工具（模糊测试器、Linter、转换器）？** 阅读 [VBC 字节码](/zh/docs/architecture/vbc-bytecode)——VBC 是稳定的中间表示。

## 全局视图 {#the-big-picture}

```mermaid
flowchart TD
    SRC[["源码 (.vr)"]]

    subgraph L0["Layer 0 — 基础设施"]
        L0A[verum_common · verum_error]
    end

    subgraph L1["Layer 1 — 解析"]
        L1A["verum_lexer (logos) → verum_fast_parser"]
        L1B["verum_ast · verum_syntax<br/>无损红绿树"]
    end

    subgraph L15["Layer 1.5 — 共享协议类型"]
        L15A["verum_protocol_types<br/>共享类型定义（无逻辑）"]
    end

    subgraph L2["Layer 2 — 类型系统 + 验证"]
        L2A["verum_types<br/>推导 · 合一 · 精化 · 立方类型"]
        L2B["verum_cbgr<br/>引用分析套件（逃逸 · NLL · Polonius · …）"]
        L2C["verum_smt<br/>基于能力路由的 SMT 层"]
        L2D["verum_verification<br/>VCGen · Hoare · 策略"]
        L2E["verum_modules<br/>解析器 · 一致性 · 并行加载器"]
        L2F["verum_kernel<br/>LCF 风格可信检查器"]
        L2G["verum_core<br/>带类型流水线 IR"]
    end

    subgraph L3["Layer 3 — 执行（VBC 优先）"]
        L3A["verum_vbc<br/>字节码 · 解释器 · 代码生成"]
        L3B["verum_codegen<br/>LLVM (CPU) · MLIR (GPU)"]
    end

    subgraph L4["Layer 4 — 编排与工具"]
        L4A["verum_compiler<br/>流水线 · 派生 · 卫生性"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio 工作区 · 智能体工具"]
        L4D["verum_stdlib_precompiler<br/>构建期标准库归档"]
    end

    OUT[["可执行文件 / 解释执行结果"]]

    SRC --> L0 --> L1 --> L15 --> L2
    L2 -- "带类型 IR" --> L3
    L3 --> L4 --> OUT
```

## 核心 crate 一览 {#key-crates-at-a-glance}

| Crate | 职责 |
|-------|------|
| `verum_common`         | 语义类型原语（`List`、`Text`、`Map` 等）与共享布局常量。 |
| `verum_fast_parser`    | 主递归下降解析器——直接生成 AST。 |
| `verum_ast`            | AST 节点定义。 |
| `verum_syntax`         | 面向格式化器与 IDE 的无损红绿树。 |
| `verum_protocol_types` | 共享协议 / GAT / CBGR 谓词类型定义（无逻辑）。 |
| `verum_types`          | 类型推导、合一、精化、立方类型、依赖类型、穷尽性检查。 |
| `verum_cbgr`           | 引用层级分析套件（逃逸分析、NLL、Polonius、指向分析、SMT 别名分析等）。 |
| `verum_smt`            | 基于能力路由的 SMT 层——带有求解器适配器交叉验证的组合执行器。 |
| `verum_verification`   | Hoare 逻辑、VCGen（验证条件生成）、策略求值器、依赖类型验证器、证书回放。 |
| `verum_kernel`         | LCF 风格可信内核——可信计算基（TCB）的唯一成员。 |
| `verum_core`           | 带类型流水线 IR——AST 与内核之间的稳定契约。 |
| `verum_modules`        | 模块解析、一致性检查、并行加载器、cog 解析器。 |
| `verum_vbc`            | 字节码、解释器（Tier 0）、VBC 代码生成、单态化、归档格式。 |
| `verum_codegen`        | LLVM (CPU) + MLIR (GPU) 后端。 |
| `verum_compiler`       | 阶段编排、派生、宏卫生性、嵌入式标准库、增量编译器。 |
| `verum_lsp`            | LSP 3.17 服务器。 |
| `verum_dap`            | Debug Adapter Protocol（调试适配器协议）服务器。 |
| `verum_workbench`      | Studio 宿主环境、共享项目分析与经评审的智能体操作。 |
| `verum_cli`            | 命令行前端（二进制文件 `verum`）。 |

上表重点列出了主要组件。支撑性 crate 包括：

- `verum_lexer`（见上图，未列入表）以及 `verum_stdlib_precompiler`（同理）；
- `verum_error` 与 `verum_diagnostics` —— 错误与诊断类型；
- `verum_parser` —— IDE 解析器，无损且支持增量更新。它**不在**编译路径上（编译路径走 `verum_fast_parser`）；`verum_lsp` 是它的消费者；
- `verum_test_support`、`verum_integration_tests`、`cvc5-sys`；
- `crates/llvm/` 下的七个树内 LLVM / MLIR 绑定 crate（`verum_llvm{,_sys,_derive}`、`verum_mlir{,_sys,_macro}`、`verum_tblgen`）——本项目不使用 `inkwell`；
- `vcs/` 下的五个运行器 crate：`vtest`、`vbench`、`vfuzz`、`isabelle_graph_import`、`meta_engines`。

每个 crate 的关键文件与入口点请参见 **[Crate 索引](/zh/docs/architecture/crate-map)**。

## 流水线摘要 {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · 标准库"]
    P1["1 · 解析"]
    P2["2 · 元函数注册表"]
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

MIR **不在**主流水线中——它仅用于服务 SMT 验证器与高级优化遍。完整阶段细节请参阅**[编译流水线](/zh/docs/architecture/compilation-pipeline)**。

## 当前已实现的功能 {#what-s-implemented-today}

### 生产就绪 {#production-ready}

- 带有数据流敏感窄化的双向类型推导。
- 带有 SMT 消解的精化类型。`@verify(...)` 接受 27 种写法，它们都会投影到三个级别——`runtime`、`static` 与 `proof`。`formal`、`thorough`、`certified`、`fast`、`synthesize`、`complexity_typed` 以及三种 `coherent_*` 变体全部折叠为 `proof`；它们所指代的更精细策略由下游的 `VerifyStrategy` 分派，而非由级别本身区分。（`verum_verification::level`、`VerificationLevel::from_annotation`。）
- 依赖类型 —— Π 类型、Σ 类型、路径类型、计算性单价性（computational univalence）。
- 带有 HoTT 原语与高阶归纳类型（HITs）的立方正规化器（Cubical normaliser）。
- 基于能力路由的 SMT 层：按理论签名对验证义务进行分类，并挑选最合适的求解器适配器；标记为高保证的义务可以通过并行运行多个适配器来进行交叉验证。
- 带有主操作码表与扩展操作码表的 VBC 字节码，以及分派表解释器。
- 支持层级感知 CBGR 降级的 LLVM AOT 代码生成（`Ref` / `RefChecked` / `RefUnsafe`）。
- CBGR 内存安全 —— 一个多模块分析套件（逃逸分析、NLL、Polonius、指向分析、SMT 别名分析、所有权、生命周期、并发分析等），为每个引用提供层级判定输入。
- 模块系统：七种可见性——`public`、`public(cog)`、`public(super)`、`public(in path)`、`internal`、`protected` 以及默认私有（`verum_ast::decl::Visibility`）——外加一致性检查（孤儿规则 + 重叠 + 特化）、破环策略排序与并行加载。
- 结构化并发：`async`、`await`、`spawn`、`nursery`、工作窃取执行器。
- 编译器会严格计数的资源类型：`type affine T`（至多使用一次）与 `type linear T`（恰好使用一次）。“恰好一次”的义务会在每个 `return` 处以及函数体末尾进行检查；函数自身的参数是豁免的，因为参数是通过移入到达的，其作用域结束处正是它被销毁的位置。
- 作为类型的能力衰减：`T with [Read, Write]` 可以传入要求 `T with [Read]` 的位置，反之则不行（`error<E411>`）。未受限的 `T` 满足任何限制——它未声明任何限制，因此传入它本身就是一种能力衰减。注意本页中“能力”一词存在重载：下文的“基于能力路由的 SMT”关乎求解器选择，与此处的能力衰减无关。
- LSP 3.17 服务器、DAP 调试服务器、Verum Studio 工作区、REPL。
- 覆盖完整项目生命周期的 CLI（build、run、test、check、lint、fmt、audit、bench、doc、doctor、publish 等）。

### 较新但已验证 {#newer-but-validated}

- 由 `@device(gpu)` 触发的 MLIR GPU 路径（verum.tensor → linalg → gpu → PTX / HSACO / SPIR-V / Metal）。
- 支持 Coq / Lean / Dedukti / Metamath 导出的携带证明的 VBC 归档。
- 面向 `@differentiable` 函数的自动微分（VJP）代码生成。
- 带有生产率分析（productivity analysis）的余归纳类型（Coinductive types）。

### 实验性 {#experimental}

- 经由 MLIR 的 CPU 路径（LLVM 仍是 CPU 的默认后端）。
- 带有量词实例化提示的高级精化反射。
- `verum_verification` 中的分离逻辑扩展。

## 系统不变量 {#invariants-of-the-system}

这些不变量在每条代码路径与每个编译阶段中都成立。如果你发现了例外，那几乎可以确定是一个 bug：

### 1. VBC 是唯一的中间表示 {#1-vbc-is-the-single-intermediate}

每个源程序都会编译为 VBC。没有任何组件——无论是解释器、LLVM 还是验证器——会直接查看 AST 来生成输出。绕过 VBC 会导致语义分裂，这是明令禁止的设计方向。

### 2. 验证沿阶梯单调增强 {#2-verification-is-monotone-up-the-ladder}

如果一个函数通过了 `@verify(proof)`，它就一定会通过所有更宽松的级别（`static`、`runtime`）。提升验证级别绝不会让一个原本非法的函数突然变成合法——只会让它变成非法——因此调用方可以依赖其被调用方的更强保证。

这是一项**设计性质**，而非编译器会检查的性质。`VerificationLevel`（`Runtime`、`Static`、`Proof`）并未派生 `Ord`，且流水线中没有任何步骤会在更宽松的级别下重新运行同一个函数来验证这一蕴涵关系。它之所以成立，是因为各级别在构造上是嵌套的——更宽松的分析是对同一组验证条件（VC）提出的严格更弱的义务——而如果某个名称上更宽松的分析却提出了一个不同的问题，这一性质就会被破坏。请将其视为实现必须遵守的不变量，而不是编译器替它们强制执行的不变量。

### 3. CBGR 降级必须显式进行 {#3-cbgr-demotions-are-explicit}

编译器可以静默地将 `&T` **提升**为 `&checked T`（逃逸分析成功）。但它绝不能静默**降级**——Tier 2 的 `&unsafe T` 在源码级始终需要 `unsafe` 块。

通过编译 `fn read(r: &unsafe Box) -> Int { r.n }` 并以 `read(&unsafe b)` 调用它可验证该行为，调用会被拒绝：

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

——如上所示，这条拒绝信息不带错误码，因此按 `error<E…>` 过滤的门禁对该不变量得分为零。

### 4. 上下文显式传播，绝非环境隐式存在 {#4-contexts-propagate-they-are-never-ambient}

函数的 `using [...]` 子句具有权威性。被调用方无法获取调用方未提供的上下文。派生（spawn）出的任务默认继承父任务的上下文栈，但显式转发（`spawn using [...]`）会丢弃其余所有上下文。

### 5. 无隐藏内存分配 {#5-no-hidden-allocation}

对唯一所有者使用 `Heap.new(value)`，对引用计数所有者使用 `Shared.new(value)`。集合类型可以使用 `with_capacity(n)` 预留存储空间。Arena 内存池暴露其自身的分配 API。

### 6. 在可判定的位置检查穷尽性 {#6-exhaustiveness-is-checked-where-it-can-be-decided}

对某个变体（VARIANT）或 `Bool` 进行且没有任何分支带守卫（guard）的 `match`，必须覆盖所有情况；遗漏任何一个分支都会报 `error<E0601>`，而非运行时 panic。主动模式（Active patterns）是不透明的——当它们是仅有的备选项时，必须提供一个兜底分支 `_ => …`。

**不检查的情况**（这是有意为之而非缺失）：

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // 接受 —— 有分支带守卫，
}                            // 且 Shade.Blue 完全未被覆盖

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // 接受 —— Int 没有有限的
}                            // 构造器集合可供穷尽性检查
```

守卫会使分析失去精确性（检查器无法判定 `Red if n > 0` 是否覆盖了 `Red`），而 `Int`、`Float` 与 `Text` 没有有限的构造器集合可供覆盖。这两种情况都会在运行时没有任何分支匹配时落入 `match` 的默认后续处理，因此本不变量针对的是**变体**，而非每一个 `match`。已通过编译上述三段程序加以验证。

### 7. 副作用在类型中可见 {#7-effects-are-visible-in-the-type}

`async fn`、`throws(E)`、`using [Logger, Database, ...]` —— 所有副作用都会出现在函数类型中。调用点无需打开函数体就能确切知道函数做了什么。类型系统拒绝隐藏它们。（`print` / `assert` / `panic` 等内置副作用不需要 `using` 子句；来自 `core/context/standard.vr` 的用户定义上下文——Logger、Database、Clock、Metrics、RateLimiter——则需要。）

### 8. 资源义务是严格计数的，而非建议性的 {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` 表示至多使用一次，`type linear T` 表示恰好使用一次，两者均由编译器直接裁决而非仅仅作为 lint 提示。丢弃一个 `linear` 值——即到达函数末尾或某个 `return` 时仍持有它——会报 `error<E303>`。函数自身的参数是豁免的：参数是通过移入到达的，其作用域结束处正是它被销毁的位置，因此若要求它必须再次被移出，就会使 `fn close(h: Handle) { }` 这一规范消费者成为 `type linear` 唯一无法拥有的东西。

在 `match` 的**每一个**分支中各自消耗一个值是正确且被接受的，因为每次只会执行其中一个分支。在一个分支中消耗它并在 `match` 之后继续使用它则会被拒绝，因为存在一条执行路径同时经过这两处。

已通过编译三段程序加以验证：被丢弃的 `linear` 局部变量会给出 `error<E303>: linear value 'h' must be consumed exactly once`；对 `affine` 值执行提交或回滚的 `match` 可干净通过编译；能力衰减以及传入未受限实参（见下文）均可干净通过编译。

### 9. 能力只能让渡，绝不可凭空获取 {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` 可以传入要求 `T with [Read]` 的位置。反之则会报 `error<E411>`，指出值携带的能力以及所要求的能力。未受限的 `T` 满足任何限制——它未声明限制，即代表拥有完整权利，因此传入它本身就是一种能力衰减。

能力限制的是可以对一个值**做什么**，而不会改变该值**是什么**，因此受限的记录类型依然是记录类型，其字段仍可访问——`fn narrow(s: Store with [Read]) -> Int { s.n }` 可正常编译，而 `wide`（传入 `[Read, Write]`）和 `plain`（传入未受限的 `Store`）均可无报错地调用它。

## 跨层数据流 {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr 源码"]
    RG["红绿树<br/>无损语法"]
    AST["抽象语法树"]
    NR["名称解析后的 AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["展开后的 AST"]
    VBC["VBC 模块"]
    OUT["可执行文件 / .cog 归档"]
    LSP[["LSP · 重命名 · 格式化 ·<br/>结构化编辑"]]
    CBGR[["CBGR 分析<br/>（并行）"]]
    MONO[["单态化<br/>（并行）"]]
    T0[["解释器：VBC 解释执行"]]
    T1[["AOT：LLVM IR → 原生 · MLIR → GPU"]]

    SRC -- "词法 + 解析 (L1)" --> RG
    RG -- "AST 提取" --> AST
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

每个箭头都是由对应 crate 实现的编译阶段。虚线箭头表示馈入主降级流程的**并行遍（parallel passes）**。

## 关键设计决策（及其原因） {#key-design-decisions-and-why}

### 为什么以 VBC 作为稳定 IR？ {#why-vbc-as-the-stable-ir}

稳定的字节码带来了以下优势：
- 从源码到执行的**单一降级路径**；解释执行与编译执行路径之间没有分叉。
- 面向检查器、反汇编器、模糊测试器以及跨 cog 缓存的**统一工具表面**。
- **携带证明的分发** —— cog 以 `.cog` 归档的形式分发，其中包含 VBC 以及可选的证明证书；验证者无需重新解析 Verum 源码即可重新核验。

### 为什么采用基于能力路由的 SMT？ {#why-capability-routed-smt}

不同的求解器实现各有擅长——有的更擅长线性算术和无量词片段，有的更擅长字符串、带解释的位向量、有限模型查找或特定的理论组合。能力路由器根据每个验证义务的理论签名对其进行分类，并分派给最适合它的适配器。对于高保证义务，组合执行器还可以并行运行多个适配器进行交叉验证。该接口与具体求解器解耦，因此无需改动验证流水线即可替换适配器。

### 为什么设计三层 CBGR？ {#why-three-cbgr-tiers}

单一层级会迫使设计陷入两难：要么始终为每次解引用付出检查代价（Rust 风格生命周期 + 运行时检查），要么完全依赖程序员（裸指针）。三层设计让编译器能够在证明安全的地方自动提升，在无法证明安全的地方询问程序员，并仅在真正需要的地方为安全性付费。

### 为什么使用统一的 `verum_compiler` 阶段编排器？ {#why-unified-verumcompiler-phase-orchestrator}

各个阶段之间存在非平凡的依赖关系——CBGR 需要类型信息，同时也需要来自守卫的窄化类型；宏展开可能会生成新类型，从而重启类型推导。使用一个具备声明式阶段 DAG 的单一编排器，比分散在各个 crate 中的阶段实现更容易推理与维护。

## 本节文档目录 {#documents-in-this-section}

- **[编译流水线](/zh/docs/architecture/compilation-pipeline)** —— 详述阶段 0 至 阶段 7.5。
- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— 操作码映射、模块格式、解释器。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— Tier 0 解释器 vs Tier 1 AOT、GPU 双路径、异步调度器。
- **[CBGR 内部机制](/zh/docs/architecture/cbgr-internals)** —— 头部布局、能力位、VBC 层级操作码、MLIR 方言。
- **[代码生成](/zh/docs/architecture/codegen)** —— LLVM (CPU) 与 MLIR (GPU) 后端。
- **[SMT 集成](/zh/docs/architecture/smt-integration)** —— 求解器适配器如何接入。
- **[验证流水线](/zh/docs/architecture/verification-pipeline)** —— 阶段 3a + 阶段 4 求解器内部机制。
- **[增量编译](/zh/docs/architecture/incremental-compilation)** —— 指纹计算与缓存策略。
- **[执行环境 (θ+)](/zh/docs/architecture/execution-environment)** —— 按任务的统一内存 / 能力 / 恢复 / 并发机制。
- **[Crate 索引](/zh/docs/architecture/crate-map)** —— 每个 crate 的一句话摘要。
