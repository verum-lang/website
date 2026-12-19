---
sidebar_position: 2
title: 编译流水线
description: "Verum 文档：编译流水线。"
locale: "zh"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "c4024abc35d269df"
slug: "/zh/docs/architecture/compilation-pipeline"
---

# 编译流水线 {#compilation-pipeline}

编译器采用 **VBC 优先架构**：每个程序都会降级为 VBC（Verum 字节码），随后 VBC 要么由解释器执行（Tier 0），要么通过 LLVM 编译为原生代码（Tier 1）。整体编排逻辑位于 `verum_compiler::pipeline::Pipeline`。

## 高层结构 {#high-level-shape}

```mermaid
flowchart TD
    SRC[["源码 (.vr)"]]

    subgraph FE["前端 · 阶段 0–4"]
        direction TB
        F0["0 · 标准库准备<br/><i>嵌入式 VBC，跨构建缓存</i>"]
        F1["1 · 词法分析 → 语法解析<br/><i>verum_fast_parser</i>"]
        F2["2 · 元注册表 + AST 注册"]
        F29["2.9 · 安全门控<br/><i>[safety] unsafe/ffi/能力</i>"]
        F3["3 · 宏展开 + 字面量处理"]
        F3A["3a · 契约验证 (SMT)"]
        F3B["3b · 安全门控复检"]
        F4["4 · 语义分析<br/><i>类型推导 · CBGR</i>"]
        F4A["4a · 自动微分编译"]
        F4B["4b · 上下文系统验证"]
        F4C["4c · Send/Sync 验证"]
        F4D["4d · 依赖分析"]
        F4E["4e · FFI 边界验证"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC 后端 · 阶段 5–7"]
        direction TB
        B5["5 · VBC 代码生成<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC 单态化"]
        B7{{"7 · 执行（双模式）"}}
        B7A["解释器<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → 原生代码<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · 最终链接（仅 AOT）"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["可执行文件 (AOT) / 解释执行结果"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## 阶段映射表 {#phase-map}

| # | 阶段 | 是否并行？ | 关键文件 |
|---|---|---|---|
| 0   | 标准库准备                             | 每次构建执行一次       | `phases/phase0_stdlib.rs` |
| 1   | 词法分析与语法解析                     | 按文件并行             | `verum_lexer`, `verum_fast_parser` |
| 2   | 元注册表与 AST 注册                    | 串行                   | `phases/meta_registry_phase.rs` |
| 2.9 | 安全门控                               | 按模块并行             | `phases/safety_gate.rs` — 依据 `[safety]` 配置拒绝 `unsafe` / `@ffi` |
| 3   | 宏展开与字面量处理                     | 串行                   | `phases/macro_expansion.rs` |
| 3a  | 契约验证（SMT）                        | 按证明义务并行         | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | 安全门控复检                           | 按模块并行             | 与 2.9 相同的门控，在 `phase_type_check` 内部再次运行以实现纵深防御 |
| 4   | 语义分析（类型 + CBGR）                | 按模块并行             | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4a  | 自动微分编译                           | 按 `@differentiable` 并行 | `phases/autodiff_compilation.rs` |
| 4b  | 上下文系统验证                         | 按函数并行             | `phases/context_validation.rs` — 由 `[context].enabled` 控制开关 |
| 4c  | Send/Sync 验证                         | 按模块并行             | `phases/send_sync_validation.rs` |
| 4d  | 依赖分析                               | 按模块并行             | `phases/dependency_analysis.rs` — 强制执行目标配置档（`no_std` / `no_alloc`） |
| 4e  | FFI 边界验证                           | 按模块并行             | `phases/ffi_boundary.rs` — 由 `[safety].ffi` 控制开关 |
| 4f  | 入口点检测                             | 每次构建执行一次       | `phases/entry_detection.rs` — 选择 `fn main` 或脚本包装器 |
| 4g  | 已验证契约注册                         | 每次构建执行一次       | `phases/verified_contract.rs`（证明侧配套 `phases/proof_verification.rs` / `proof_erasure.rs`） |
| 4h  | 桥接解除检查（Bridge-discharge check） | 按桥接并行             | `phases/bridge_discharge_check.rs` — 解除 Diakrisis IOU 公理 |
| 5   | VBC 代码生成                           | 按函数并行             | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG 构建                               | 按函数并行             | `phases/cfg_constructor.rs`（仅限验证轨道） |
| 5b  | 委托展开（Delegate expansion）         | 按函数并行             | `phases/delegate_expansion.rs`（编译轨道） |
| 6   | VBC 单态化                             | 按特化实例并行         | `phases/vbc_mono.rs` |
| 6a  | 优化（验证轨道）                       | 按函数并行             | 基于 `phases/mir_lowering.rs` MIR 的 `phases/optimization.rs` — 边界消除 / CBGR 消除 / SMT-VC 证明义务位于此处，**不在**主路径上 |
| 6b  | 验证阶段                               | 按证明义务并行         | `phases/verification_phase.rs` — 驱动渐进式验证梯度与能力路由器分派 |
| 7   | 执行 —— Tier 0（解释执行）             | 按目标并行             | `pipeline::phase_interpret` |
| 7   | 执行 —— Tier 1（AOT）                  | 按目标并行             | `pipeline::run_native_compilation`, `phases/codegen_tiers.rs` |
| 7.5 | 最终链接                               | 串行                   | `phases/linking.rs` + 内嵌 LLD |

:::note{title="MIR 并*不*在主流水线中"}
编译器内部包含 MIR 基础设施，但它仅用于**验证**与**高级优化**子系统（SMT 证明义务生成、精化感知的边界检查消除）。主编译路径遵循 **TypedAST → VBC → 执行**，从不经过 MIR。
:::

## 阶段 0 — 标准库准备 {#phase-0-stdlib-preparation}

正常编译使用嵌入式标准库元数据进行类型检查，并使用预编译的 VBC 归档进行代码生成。完整的基于归档的模块注册表可在编译器进程内复用；而受限于单一导入闭包的注册表不会被缓存为完整注册表。

当显式指定标准库源码树时，会在当前编译会话中对其进行解析与注册，并保留其源文件身份信息。`verum check` 会加载标准库声明并执行类型检查，但不会生成或执行 VBC。

## 阶段 1 — 词法分析与语法解析 {#phase-1-lexical-parsing}

- 通过 `verum_lexer`（基于 `logos` 生成的 DFA）进行词法切分。
- 通过 `verum_fast_parser` 进行递归下降解析 → 生成保留注释与空白符的无损绿树（green-tree）AST。
- 发现入口点（`main`、`@test`、`@bench`）。

文件级解析可在多核间并行执行。

## 阶段 2 — 元注册表与 AST 注册 {#phase-2-meta-registry-ast-registration}

将每一个 `@derive`、标签字面量处理器、`@verify` 属性以及用户自定义的 `meta fn` 注册到全局 `MetaRegistry` 中。
这使得阶段 3 与声明顺序无关——宏可以引用同一文件中位于其后方定义的类型。

## 阶段 3 — 宏展开与字面量处理 {#phase-3-macro-expansion-literal-processing}

- 过程宏（`@derive`、通过 `@meta_macro` 注册的函数）。
- 标签字面量解析（`json#`、`sql#`、`rx#`、`url#` 等）。每个标签都会在编译期校验其内容；无效内容将导致**编译错误**，而非运行时失败。
- `quote` / splice / `lift` 卫生性强制检查（参阅
  **[元编程](/zh/docs/language/meta/quote-and-hygiene)**）。

契约字面量（`contract#"..."`）在此处完成解析，并在阶段 3a 中验证。

## 阶段 3a — 契约验证 {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB 证明义务  →  求解器  →  已验证
```

- 从 `contract#` 字面量收集契约证明义务。
- 通过 `verum_smt::expr_to_smtlib` 翻译为 SMT-LIB。
- 根据函数的 `@verify(...)` 模式分派给单一求解器或组合执行器。
- 若存在违例，则附带反例信息中止构建。

该阶段之所以运行在阶段 3 与阶段 4 之间，是因为契约证明可能需要引用阶段 2 中注册的反射谓词，同时又必须在类型检查器处理带注解函数之前解除（discharge）这些义务。

## 阶段 4 — 语义分析 {#phase-4-semantic-analysis}

标准库准入检查与通用编译器 API 共用一套有序的源码检查工作器运行器。在检查开始前，完整的声明图会先行注册。每个源码所有者都会获得独立的推导与求解器状态；各工作器共享声明图，而不共享推导出的绑定。即使使用多个工作器进行检查，独立模块的失败结果仍按源码顺序收集。

嵌入方调用者通过设置非零的 `CommonPipelineConfig.source_threads` 来限制工作线程数。其默认值为 1，以便宿主应用程序协调并发编译请求。标准库产物构建使用 `verum stdlib precompile --threads N`。这些控制项仅并行化源码检查；VBC 降级与归档发布仍保持串行。工作器追踪记录会保留调用方的 tracing 订阅器，并标注源码模块名称。

- **双向类型推导**（`verum_types::infer`）。
- **精化类型** —— 在可能的情况下通过数据流分析收窄；未解决的谓词在此阶段转化为 SMT 证明义务。`DependentVerifier` 作为语义分析的一个子步骤在此处运行，而非作为后续独立阶段。
- **上下文子句** —— 解析 `using [...]`；检查能力子类型关系。
- **CBGR 分析** —— 通过 **[CBGR 内部机制](/zh/docs/architecture/cbgr-internals#compile-time-analysis-suite)** 中记录的多模块引用分析套件，为每个 `&T` 赋予层级标注（managed / checked / unsafe）。
- **立方桥接（Cubical bridge）** —— 在合一之前，通过 `verum_types::cubical_bridge` 将 `Type.Eq` 值翻译为立方项（cubical terms）。

向后续阶段传递的验证结果在此处作为 **阶段 4 精化 / DependentVerifier 子步骤** 产出；它与阶段 3a 契约子步骤共同构成了提交给 SMT 层解除的全部内容。求解器侧内部机制请参阅
**[验证流水线](/zh/docs/architecture/verification-pipeline)**。

## 阶段 4a — 自动微分编译 {#phase-4a-autodiff-compilation}

[自动微分阶段](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
读取源码 AST 模块，为受支持的 `@differentiable` 函数构建计算图，并将导数函数作为 AST 声明发射出来。这一编译器变换独立于解释器对标量算术的运行时记录，也独立于 MLIR GPU 降级。

有关 API 请参阅 [自动微分](/zh/docs/stdlib/math#layer-6-automatic-differentiation)，有关有界调用行为请参阅 [标量解释器梯度](/zh/docs/stdlib/math#scalar-gradients-in-the-interpreter)。解释器梯度结果并不等同于对生成伴随导数函数或原生微分的验证。

## 阶段 4b — 上下文系统验证 {#phase-4b-context-system-validation}

验证每条调用路径上的每一个 `using [...]` 子句都具有匹配的 `provide`，强制执行能力衰减规则，并拒绝违反诸如 `!IO` 等否定约束的禁用上下文。

同时对跨越 `spawn` 边界的值执行 `Send`/`Sync` 强制检查。

`extern "C"` / `ffi { ... }` 契约在此处验证——边界契约（`memory_effects`、`errors_via`、`@ownership`）必须与所声明的签名保持一致。

阶段 4a 与阶段 4b 在阶段 4 的核心类型检查完成之后并行运行。

## 阶段 5 — VBC 代码生成 {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` 将 TypedAST 逐函数降级为 VBC（Verum 字节码）。程序中的每一个函数——包括标准库在内——最终都会变为 VBC。

- **操作码**：VBC 指令集 —— 250 个主操作码（包含扩展子操作码表共 1113 个）
  （参阅 [VBC 字节码](/zh/docs/architecture/vbc-bytecode)）。
- **CBGR 操作码**：层级感知降级为 Tier 0 引用生成 `Ref` / `RefMut`，为 Tier 1（编译器已证明安全）生成 `RefChecked`，为 Tier 2 生成 `RefUnsafe`。
- **立方擦除（Cubical erasure）**：路径（path）、传输（transport）与单价（univalence）项均降级为恒等操作 / 空操作（通过 `[codegen] proof_erasure = true` 默认启用证明擦除）。

## 阶段 6 — VBC 单态化 {#phase-6-vbc-monomorphization}

泛型函数按具体实参类型进行特化。重复的实例化通过结构哈希去重，单态化缓存（`[codegen] monomorphization_cache = true`）则在增量构建之间复用特化结果。

## 阶段 7 — 执行（双层模型 v2.1） {#phase-7-execution-two-tier-model-v2-1}

### Tier 0 — 解释执行 {#tier-0-interpretation}

`phase_interpret` 带着完整的安全检查直接运行 VBC。该模式用于 `verum run`（默认）、`verum test`、`verum bench`、Verum Studio 执行环境，以及阶段 2–4 期间的 `meta fn` 求值。

### Tier 1 — AOT {#tier-1-aot}

`run_native_compilation` 通过 `verum_codegen::llvm::VbcToLlvmLowering` 将 VBC 降级为 LLVM IR，运行 LLVM 优化流水线，生成目标文件，并移交至下方的**阶段 7.5 链接**。由 `verum build`、`verum run --aot` 或 `[profile.release] tier = "1"` 触发。

:::note{title="LLVM 之前的工作器屏障"}
LLVM 通过函数局部静态变量延迟初始化其后端遍注册表。为确保并行阶段池在初始化时无数据竞争，流水线会在派生任何工作线程之前先在主线程上初始化目标，随后在进入代码生成之前发出一个扇出/扇入屏障（fan-out / fan-in barrier），确保在触及 LLVM 时每个工作线程均已完成其前一阶段。这保证了在所有受支持宿主机上重复进行 AOT 构建时结果具有确定性。
:::

### 双路径：经由 MLIR 的 GPU 执行 {#dual-path-gpu-via-mlir}

带有 `@device(GPU)` 注解的函数（或在张量操作超过代价阈值时自动选中的函数）会转而通过 `verum_codegen::mlir::VbcToMlirGpuLowering` 处理：VBC → `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal。
**MLIR 仅用于 GPU** —— CPU 代码始终经由 LLVM 编译。

## 阶段 7.5 — 最终链接（仅 AOT） {#phase-7-5-final-linking-aot-only}

Verum 内置**嵌入式 LLD**，同时也保留了编译器驱动链接路径。最终依赖关系取决于所选路径及目标输入。

- **AOT 无 libc 契约**：生成的运行时内建原语必须在 Linux/FreeBSD 上使用直接系统调用，在 macOS 上使用 libSystem，在 Windows 上使用 kernel32/ntdll，而不依赖 glibc、musl 或 Windows CRT。当前的运行时与链接器路径尚未全部满足此要求；请审计实际产出。请参阅 **[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**。
- **LLD 格式风格**：ELF（Linux、FreeBSD）、Mach-O（macOS）、COFF（Windows）。
- **LTO**：默认使用 thin LTO（可在 `[linker]` / `[lto]` 中配置）。
- **目标平台**：x86_64、aarch64、riscv64、wasm32，以及诸如 `thumbv7em` 和 `riscv32imac` 等嵌入式配置档。

## 并行化策略 {#parallelisation-strategy}

| 阶段 | 工作内容 | 并行粒度 |
|------|----------|----------|
| 0      | 标准库                       | 每次构建一次                         |
| 1      | 语法解析                     | 按文件                               |
| 2      | 元注册表                     | 串行                                 |
| 3      | 宏展开                       | 串行                                 |
| 3a     | 契约验证                     | 按证明义务（SMT 池）                 |
| 4      | 语义 + CBGR                  | 按模块                               |
| 4a     | 自动微分                     | 按 `@differentiable` 函数            |
| 4b     | 上下文 / FFI / Send-Sync     | 按函数                               |
| 5      | VBC 代码生成                 | 按函数                               |
| 6      | 单态化                       | 按特化实例                           |
| 7      | 执行（解释执行或 AOT）       | 按目标                               |
| 7.5    | 链接                         | 串行（LTO 需要全程序视图）           |

```mermaid
flowchart TD
    P0["阶段 0 · 标准库<br/><i>每次构建一次</i>"]
    P1["阶段 1 · 解析<br/><i>按文件</i>"]
    P2["阶段 2 · 元注册表<br/><i>串行</i>"]
    P3["阶段 3 · 宏展开<br/><i>串行</i>"]
    P3A["阶段 3a · 契约验证<br/><i>按证明义务，SMT 池</i>"]
    P4["阶段 4 · 语义 + CBGR<br/><i>按模块</i>"]
    P4A["4a · 自动微分"]
    P4B["4b · 上下文 / ffi / Send-Sync"]
    P5["阶段 5 · VBC 代码生成<br/><i>按函数</i>"]
    P6["阶段 6 · 单态化<br/><i>按特化实例</i>"]
    P7["阶段 7 · 执行<br/><i>按目标</i>"]
    P75["阶段 7.5 · 链接<br/><i>串行，全程序</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## 增量编译 {#incremental-compilation}

完整策略请参阅 **[增量编译](/zh/docs/architecture/incremental-compilation)**。核心要点：

- **指纹计算**：针对每个函数计算 源码 + 类型 + 依赖 + 配置 的哈希。
- **缓存位置**：`target/.verum-cache/{functions,stdlib,smt}/`。
- **命中加速**：在 50 K-LOC 规模的项目中修改单个函数后，重建速度提升 10–15 倍。

## 流水线诊断 {#pipeline-diagnostics}

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, smt-backend)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### 冷启动 —— 与你的程序无关的固定开销 {#cold-start-the-part-that-is-not-your-program}

上方的分阶段耗时反映的是*你的代码*所消耗的时间。除此之外，每次调用编译器都需支付一笔固定开销以使标准库可用：编译器附带一份预编译字节码归档及其类型检查元数据和调用图索引，这些内容会在查看你的源码之前先行加载。

这一固定下限解释了为何一个四行代码的小程序无法在四行代码的线性时间内完成编译，也解释了为何吞吐量指标（大模块上的 LOC/秒）与小程序的实际挂钟时间（wall-clock）是两项截然不同的度量。请将两者分别报告与测量：在大输入上测吞吐量，在空 `main` 上测冷启动耗时。

按影响程度排序，能够改变这一固定下限的因素包括：

* **程序引用的名称。** 加载器从你的模块所引用的名称出发遍历调用图，仅解码其可达的归档条目。一个几乎不触及任何符号的程序只加载寥寥数个条目；构造 `List` 的程序会加载更多；而 `mount core.*` 则会加载大量条目（参阅[模块系统](/zh/docs/language/modules)）。
* **调用图索引在构建期预计算完成**，加载时直接作为字节流读取，因此不会在每次调用时重新构建。
* **类型检查元数据在首次使用时解码**，而非按文件全量解码。

如果你正在排查构建缓慢的问题，请在优化前先将两部分开销拆分开：先编译一个空 `main` 查看冷启动下限，再编译你的真实模块。如果空程序就占用了大部分时间，那么瓶颈并不在你的代码中。

### 失败时的面包屑追踪 {#breadcrumbs-on-failure}

每个阶段都会压入一个 RAII 面包屑（`verum_error::breadcrumb`），因此一旦流水线发生 panic 或因致命信号崩溃，写入 `~/.verum/crashes/` 的诊断报告会指出崩溃前最后正在运行的阶段及其阶段上下文（正在编译的文件、模块名称等）。报告格式与 `verum diagnose` 工作流请参阅 **[工具链 → 崩溃诊断](/zh/docs/tooling/diagnostics)**。

## 另请参阅 {#see-also}

- **[验证流水线](/zh/docs/architecture/verification-pipeline)** —— 阶段 3a / 阶段 4 的 SMT 内部机制。
- **[增量编译](/zh/docs/architecture/incremental-compilation)** —— 指纹计算、缓存策略与性能。
- **[执行环境 (θ+)](/zh/docs/architecture/execution-environment)** —— 内存 / 能力 / 恢复 / 并发如何在运行时统一起来。
- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— 阶段 5 的输出格式。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— 阶段 7 所执行的 Tier 0 / Tier 1 模型。
- **[代码生成](/zh/docs/architecture/codegen)** —— 阶段 7 AOT 背后的 LLVM / MLIR 细节。
