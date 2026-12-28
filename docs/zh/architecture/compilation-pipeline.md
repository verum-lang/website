---
sidebar_position: 2
title: 编译管线
description: Verum 以 VBC 为核心的编译器端到端阶段——直达 AST 解析、元编程注册、验证、语义分析、VBC 降级、单态化、执行与链接。
locale: "zh"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/zh/docs/architecture/compilation-pipeline"
---

# 编译管线 {#compilation-pipeline}

该编译器采用 **以 VBC（Verum 字节码）为核心的架构**：每个程序都会降级为 VBC 字节码，而 VBC 既可以被解释执行（Tier 0），也可以通过 LLVM 编译为原生代码（Tier 1）。整体编排位于 `verum_compiler::pipeline::CompilationPipeline` 中。

## 快速开始 {#quick-start}

编译并执行一个带有精化类型的单文件模块，使每个管线阶段——解析、名称解析、类型检查、验证、VBC 降级与执行——端到端运行：

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## 按阶段排查 {#debugging-by-phase}

| 失败症状 | 管线阶段 | 所属 crate | 诊断命令 / 标志 |
|---|---|---|---|
| 语法错误 / 意外标记 / 保留关键字（`E071`） | 阶段 1（词法分析与解析） | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| 未知 `@macro`、元编程求值或带标签字面量错误 | 阶段 2–3（元编程） | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| 精化类型 / `requires` / `ensures` 验证失败（`E500`） | 阶段 3a（验证） | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| 类型不匹配（`E400`）、协议错误（`E405`）或借用错误（`E312`） | 阶段 4（语义分析） | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| `&checked T` 逃逸错误（`E310`）或意外的 CBGR 检查 | 阶段 4（CBGR 逃逸分析） | `verum_cbgr` | `verum analyze --escape` |
| 未定义上下文（`E605`）或 `Send`/`Sync` 拒绝 | 阶段 4b–4c | `verum_types` | `verum check` |
| VBC 降级 / 解释器陷阱或 AOT LLVM 代码生成错误 | 阶段 5–7（后端） | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## 高层结构 {#high-level-shape}

```mermaid
flowchart TD
    SRC[["源码 (.vr)"]]

    subgraph FE["前端 · 阶段 0–4"]
        direction TB
        F0["0 · 标准库准备<br/><i>内嵌 VBC，跨构建缓存</i>"]
        F1["1 · 词法分析 → 解析<br/><i>verum_fast_parser</i>"]
        F2["2 · 元编程注册表 + AST 注册"]
        F29["2.9 · 安全门禁<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · 宏展开 + 字面量处理"]
        F3A["3a · 契约验证 (SMT)"]
        F3B["3b · 安全门禁复检"]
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
        B7{{"7 · 执行（两种模式）"}}
        B7A["解释器<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → 原生代码<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · 最终链接（仅限 AOT）"]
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

## 阶段总览 {#phase-map}

| # | 阶段 | 是否并行？ | 关键文件 |
|---|---|---|---|
| 0   | 标准库准备                             | 每次构建一次           | `phases/phase0_stdlib.rs` |
| 1   | 词法分析与解析                         | 按文件                 | `verum_lexer`, `verum_fast_parser` |
| 2   | 元编程注册表与 AST 注册                | 顺序执行               | `phases/meta_registry_phase.rs` |
| 2.9 | 安全门禁                               | 按模块                 | `phases/safety_gate.rs` — 根据 `[safety]` 配置拒绝 `unsafe` / `@ffi` |
| 3   | 宏展开与字面量处理                     | 顺序执行               | `phases/macro_expansion.rs` |
| 3a  | 契约验证 (SMT)                         | 按验证义务             | `phases/contract_verification.rs`（及 `contract_verification_diagnostics.rs`） |
| 3b  | 安全门禁复检                           | 按模块                 | 与阶段 2.9 相同的门禁，在 `phase_type_check` 内再次运行以实现纵深防御 |
| 4   | 语义分析（类型 + CBGR）                | 按模块                 | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | 架构类型检查                     | 按模块                 | `pipeline/ats_v_phase.rs`（`CompilationPipeline::phase_ats_v`）— 通过 `verum_kernel::arch_phase` 检查 `@arch_module(...)` 声明 |
| 4a  | 自动微分编译                           | 按 `@differentiable`   | `phases/autodiff_compilation.rs` |
| 4b  | 上下文系统验证                         | 按函数                 | `phases/context_validation.rs` — 受 `[context].enabled` 控制 |
| 4c  | Send/Sync 验证                         | 按模块                 | `phases/send_sync_validation.rs` |
| 4d  | 依赖分析                               | 按模块                 | `phases/dependency_analysis.rs` — 目标配置文件约束检查（`no_std` / `no_alloc`） |
| 4e  | FFI 边界验证                           | 按模块                 | `phases/ffi_boundary.rs` — 受 `[safety].ffi` 控制 |
| 4f  | 入口点检测                             | 每次构建一次           | `phases/entry_detection.rs` — 选择 `fn main` 或脚本包装器 |
| 4g  | 已验证契约注册                         | 每次构建一次           | `phases/verified_contract.rs`（以及证明侧的 `phases/proof_verification.rs` / `proof_erasure.rs`） |
| 4h  | 桥接消解检查                           | 按桥接项               | `phases/bridge_discharge_check.rs` — 消解 Diakrisis IOU 公理 |
| 5   | VBC 代码生成                           | 按函数                 | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG 构建                               | 按函数                 | `phases/cfg_constructor.rs`（仅限验证路径） |
| 5b  | 委托展开                               | 按函数                 | `phases/delegate_expansion.rs`（编译路径） |
| 6   | VBC 单态化                             | 按特化实例             | `phases/vbc_mono.rs` |
| 6a  | 优化（验证路径）                       | 按函数                 | 基于 `phases/mir_lowering.rs` MIR 的 `phases/optimization.rs` — 越界消除 / CBGR 消除 / SMT-VC 义务位于此处，**不在**主路径上 |
| 6b  | 验证阶段                               | 按验证义务             | `phases/verification_phase.rs` — 驱动渐进式验证梯度与能力路由器分发 |
| 7   | 执行 — Tier 0（解释执行）              | 按目标                 | `CompilationPipeline::phase_interpret`（`pipeline/interpreter.rs`） |
| 7   | 执行 — Tier 1（AOT）                   | 按目标                 | `CompilationPipeline::run_native_compilation`（`pipeline/interpreter.rs`）, `phases/codegen_tiers.rs` |
| 7.5 | 最终链接                               | 顺序执行               | `phases/linking.rs` + 内嵌 LLD |

:::note{title="MIR *并不*位于主管线中"}
编译器包含 MIR 基础设施，但它仅用于**验证**与**高级优化**子系统（SMT 义务生成、精化感知的边界消除）。主编译路径始终为 **TypedAST → VBC → 执行**，从不经过 MIR。
:::

## 阶段 0 — 标准库准备 {#phase-0-stdlib-preparation}

常规编译使用内嵌的标准库元数据进行类型检查，并使用预编译的 VBC 归档进行代码生成。完整的基于归档的模块注册表可以在编译器进程内复用；而仅限于单个导入闭包的注册表不会被缓存为完整注册表。

显式指定的标准库源码树会在当前编译会话中被解析并注册，同时保留其源码文件标识。`verum check` 会加载标准库声明并执行类型检查，而不生成或执行 VBC。

## 阶段 1 — 词法分析与解析 {#phase-1-lexical-parsing}

- 通过 `verum_lexer`（零外部依赖、O(1) 有界栈帧的原生手写扫描器）进行词法切分。
- 通过 `verum_fast_parser` 进行预测性递归下降解析，直接生成编译器 AST（`verum_ast::Module`）。
- 入口点发现（`main`、`@test`、`@bench`）。

文件级解析可在多核之间并行执行。

:::note{title="编译路径 AST 与 IDE 无损语法树的区别"}
`verum_fast_parser` 直接解析为编译器 AST，**不会**构建无损的红绿语法树（red-green syntax tree）。无损增量红绿树（`verum_parser` / `verum_syntax`，通过 `LosslessParser` 与 `IncrementalDocument` 实现）仅用于 IDE/LSP（`verum_lsp`），不属于编译管线的一部分。
:::

## 阶段 2 — 元编程注册表与 AST 注册 {#phase-2-meta-registry-ast-registration}

将每一个 `@derive`、带标签字面量处理器、`@verify` 属性以及用户定义的 `meta fn` 注册到全局 `MetaRegistry` 中。这使得阶段 3 与声明顺序无关——宏可以引用同一文件中稍后定义的类型。

内建的表达式位置 `@name(...)` 元函数会依据唯一权威的 `verum_ast::meta_fn` 注册表进行校验，该注册表记录了每个名称的元数、按位置划分的参数预期以及实现状态。解析器（`verum_fast_parser`）、类型检查器（`verum_types`）和 VBC 代码生成器（`verum_vbc`）都查询同一张表；声明属性则单独校验。状态为 `Unimplemented` 的保留元函数会在调用点被直接拒绝，而不会被赋予类型或静默降级。

## 阶段 3 — 宏展开与字面量处理 {#phase-3-macro-expansion-literal-processing}

- 过程宏（`@derive`、`meta fn` / `meta name(...)`、`@derive_macro`、`@tagged_literal` 以及 `@interpolation_handler`）。
- 带标签字面量解析（`json#`、`sh#`、`sql#`、`rx#`、`url#` 等）。在默认 CLI 管线上，`json#` 和 `sh#` 会进行解析期结构检查，且 `sh#` 在降级时会自动进行 Shell 参数转义；其他标签需要显式的编译期处理器或库级解析器，而非由管线自动拒绝（参见**[带标签字面量](/zh/docs/language/tagged-literals)**）。
- `quote` / splice / `lift` 卫生性强制执行（参见**[元编程](/zh/docs/language/meta/quote-and-hygiene)**）。

契约字面量（`contract#"..."`）在此处解析，并在阶段 3a 中进行验证。

## 阶段 3a — 契约验证 {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB 义务  →  求解器  →  已验证
```

- 从 `contract#` 字面量收集契约验证义务。
- 通过 `verum_smt::expr_to_smtlib` 翻译为 SMT-LIB。
- 根据函数的 `@verify(...)` 模式分发给单个求解器或组合执行器（portfolio executor）。
- 若违反契约，则附带反例使构建失败。

该阶段在阶段 3 与阶段 4 之间运行，因为契约的证明可能会引用阶段 2 中注册的反射谓词，但又必须在类型检查器处理带注解函数之前完成消解。

## 阶段 4 — 语义分析 {#phase-4-semantic-analysis}

标准库准入与通用编译器 API 共用一个有序的源码检查工作线程运行器。在检查开始前会先注册完整的声明图。每个源码所有者都会获得各自独立的推导状态与求解器状态；工作线程共享声明图，而不共享推导出的绑定。即使检查使用多个工作线程，各模块的独立失败信息也会按源码顺序收集。

嵌入式调用方可通过 `CommonPipelineConfig.source_threads` 配置非零的工作线程上限。其默认值为 1，以便宿主应用协调并发编译请求。标准库生产构建使用 `verum stdlib precompile --threads N`。这些选项用于并行化源码检查；VBC 降级与归档发布仍保持顺序执行。工作线程的追踪记录会保留调用方的 tracing subscriber，并标明源模块名称。

- **双向类型推导**（`verum_types::infer`）。
- **精化类型** —— 在可能的情况下通过流分析缩窄；未解决的谓词在此阶段成为 SMT 验证义务。`DependentVerifier` 作为语义分析的一个子步骤在此运行，而非独立的后续阶段。
- **上下文子句** —— 解析 `using [...]`；检查能力子类型关系。
- **CBGR（基于能力与代际的引用）分析** —— 每个 `&T` 都会通过**[CBGR 内部原理](/zh/docs/architecture/cbgr-internals#compile-time-analysis-suite)**中记录的多模块引用分析套件获得层级注解（managed / checked / unsafe）。
- **立方体桥接（Cubical bridge）** —— `Type.Eq` 值在合一之前通过 `verum_types::cubical_bridge` 转换为立方体项。

提供给后续阶段的验证结果作为**阶段 4 精化 / DependentVerifier 子步骤**在此生成，它与阶段 3a 的契约子步骤共同覆盖了要求 SMT 层消解的所有义务。求解器侧的内部机制请参见**[验证管线](/zh/docs/architecture/verification-pipeline)**。

## 阶段 4a — 自动微分编译 {#phase-4a-autodiff-compilation}

[自动微分阶段](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)会读取源码 AST 模块，为受支持的 `@differentiable` 函数构建计算图，并将导数函数作为 AST 声明发射出来。这一编译器变换独立于解释器对标量算术的运行时记录，也独立于 MLIR GPU 降级。

API 请参见[自动微分](/zh/docs/stdlib/math#layer-6-automatic-differentiation)，有界调用行为请参见[标量解释器梯度](/zh/docs/stdlib/math#scalar-gradients-in-the-interpreter)。解释器梯度结果并不能用于验证生成的伴随导数函数或原生微分实现。

## 阶段 4b — 上下文系统验证 {#phase-4b-context-system-validation}

验证每条调用路径上的每个 `using [...]` 子句都有与之匹配的 `provide`，强制执行能力衰减，并拒绝通过 `!Context` 负向约束声明的禁用运行时上下文（例如 `!Network` 或 `!Database`；编译期纯度则通过 `pure fn` 计算属性单独检查）。

同时对跨越 `spawn` 边界的值执行 `Send`/`Sync` 强制检查。

`extern "C"` / `ffi { ... }` 契约也会在此处验证——边界契约（`memory_effects`、`errors_via`、`@ownership`）必须与声明的函数签名保持一致。

阶段 4a 与阶段 4b 在阶段 4 的核心类型检查完成后并行运行。

## 阶段 5 — VBC 代码生成 {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` 按函数将 TypedAST 降级为 VBC 字节码。程序中的每个函数——包括标准库——最终都会成为 VBC。

- **操作码**：VBC 指令集（参见 [VBC 字节码](/zh/docs/architecture/vbc-bytecode)）。
- **CBGR 操作码**：层级感知的降级会为 Tier 0 引用发射 `Ref` / `RefMut`，为 Tier 1（编译器证明安全）发射 `RefChecked`，为 Tier 2 发射 `RefUnsafe`。
- **立方体擦除**：路径、传输（transport）和单值性（univalence）项会降级为恒等操作 / 空操作（默认通过 `[codegen] proof_erasure = true` 启用证明擦除）。

## 阶段 6 — VBC 单态化 {#phase-6-vbc-monomorphization}

泛型函数会按具体实参类型进行特化。重复的实例化通过结构哈希去重，且单态化缓存（`[codegen] monomorphization_cache = true`）会在增量构建之间复用特化结果。

## 阶段 7 — 执行（两层模型） {#phase-7-execution-two-tier-model}

### Tier 0 — 解释执行 {#tier-0-interpretation}

`phase_interpret` 直接运行 VBC，并执行完整的安全检查。用于单文件 `verum run app.vr`、`verum run --interp`、`verum test --interp`、`verum bench --interp`、默认 `@property` 测试、Verum Studio 执行，以及在阶段 2–4 中对 `meta fn` 的求值。

### Tier 1 — AOT {#tier-1-aot}

`run_native_compilation` 通过 `verum_codegen::llvm::VbcToLlvmLowering` 将 VBC 降级为 LLVM IR，运行 LLVM 优化管线，发射目标文件，然后移交给下文的 **阶段 7.5 链接**。由 `verum build`、`verum run --aot`、默认 `verum test` 与 `verum bench` 运行，或 `Verum.toml` 中的 `[codegen] tier = "aot"` 触发（项目执行的默认设置；可设置 `[codegen] tier = "interpret"` 或传入 `--interp` 以通过解释器运行项目；显式 CLI 标志会覆盖清单配置）。

:::note{title="LLVM 调用前的工作线程栅栏"}
LLVM 通过函数局部静态变量延迟初始化其后端 Pass 注册表。为了在并行阶段池中保持该初始化过程无数据竞争，管线会在生成任何工作线程之前先在主线程上初始化目标，然后在代码生成前立即发出一次扇出 / 扇入（fan-out / fan-in）栅栏，以确保在接触 LLVM 时每个工作线程都已完成前一阶段的工作。这使所有受支持宿主平台上的重复 AOT 构建都保持确定性。
:::

### 双路径：通过 MLIR 运行在 GPU 上 {#dual-path-gpu-via-mlir}

带有 `@device(GPU)` 注解（或在张量操作超过代价阈值时自动选中）的函数会改走 `verum_codegen::mlir::VbcToMlirGpuLowering`：VBC → `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal。**MLIR 仅用于 GPU**——CPU 代码始终通过 LLVM。

## 阶段 7.5 — 最终链接（仅限 AOT） {#phase-7-5-final-linking-aot-only}

Verum 内置了 **内嵌 LLD**，同时也提供编译器驱动链接路径。最终依赖取决于所选路径和目标输入。

- **AOT 无 libc 契约**：发射出的运行时内建函数必须在 Linux/FreeBSD 上使用直接系统调用，在 macOS 上使用 libSystem，在 Windows 上使用 kernel32/ntdll，而不得依赖 glibc、musl 或 Windows CRT。当前的运行时与链接器路径尚未全部满足这一要求；请审计实际输出。参见**[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**。
- **LLD 格式风格**：ELF（Linux、FreeBSD）、Mach-O（macOS）、COFF（Windows）。
- **LTO**：默认使用 ThinLTO（可在 `[linker]` / `[lto]` 中配置）。
- **目标平台**：x86_64、aarch64、riscv64、wasm32，以及嵌入式配置文件（如 `thumbv7em` 和 `riscv32imac`）。

## 并行化策略 {#parallelisation-strategy}

| 阶段   | 工作内容                     | 粒度                                 |
|--------|------------------------------|--------------------------------------|
| 0      | 标准库                       | 每次构建一次                         |
| 1      | 解析                         | 按文件                               |
| 2      | 元编程注册表                 | 顺序执行                             |
| 3      | 展开                         | 顺序执行                             |
| 3a     | 契约验证                     | 按验证义务（SMT 池）                 |
| 4      | 语义分析 + CBGR              | 按模块                               |
| 4a     | 自动微分                     | 按 `@differentiable` 函数            |
| 4b     | 上下文 / FFI / Send-Sync     | 按函数                               |
| 5      | VBC 代码生成                 | 按函数                               |
| 6      | 单态化                       | 按特化实例                           |
| 7      | 执行（解释执行或 AOT）       | 按目标                               |
| 7.5    | 链接                         | 顺序执行（LTO 需要全程序视野）       |

```mermaid
flowchart TD
    P0["阶段 0 · 标准库<br/><i>每次构建一次</i>"]
    P1["阶段 1 · 解析<br/><i>按文件</i>"]
    P2["阶段 2 · 元编程注册表<br/><i>顺序执行</i>"]
    P3["阶段 3 · 展开<br/><i>顺序执行</i>"]
    P3A["阶段 3a · 契约验证<br/><i>按义务，SMT 池</i>"]
    P4["阶段 4 · 语义分析 + CBGR<br/><i>按模块</i>"]
    P4A["4a · 自动微分"]
    P4B["4b · 上下文 / FFI / Send-Sync"]
    P5["阶段 5 · VBC 代码生成<br/><i>按函数</i>"]
    P6["阶段 6 · 单态化<br/><i>按特化实例</i>"]
    P7["阶段 7 · 执行<br/><i>按目标</i>"]
    P75["阶段 7.5 · 链接<br/><i>顺序执行，全程序</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## 增量编译 {#incremental-compilation}

缓存边界、失效键与检查命令请参见**[增量编译](/zh/docs/architecture/incremental-compilation)**。各阶段使用各自独立的缓存目录和有效性校验，而非单一的统一缓存：

- **脚本字节码缓存**（`~/.verum/script-cache/`，由 `verum cache` 管理）：以编译器二进制内容摘要、源码字节、依赖闭包、编译标志和字节码模式（schema）为键。
- **原生 AOT 目标文件缓存**（`target/aot-object-cache/`）：以编译器二进制内容摘要、源码内容、标准库输入、目标平台与降级配置为键；在合并的多模块项目、LTO 或实时 IR 发射时会绕过该缓存。
- **SMT 验证缓存**（`.verum/verify-cache`，以及用于 `--closure-cache` 的 `target/.verum_cache/closure-hashes/`）：以规范化 SMT-LIB 义务指纹与求解器版本元组为键。
- **项目本地标准库缓存**（`target/.verum-cache/core/`）：在基于源码树标准库输入构建时缓存本地标准库元数据；常规构建会内嵌预编译归档。
- **Linter 摘要缓存**（`target/lint-cache/`）：以 `LintConfig`、编译器版本哈希以及按文件划分的源路径和字节内容为键。

## 管线诊断 {#pipeline-diagnostics}

`verum build --timings` 输出格式示例：

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### 冷启动——不属于你的程序的那部分开销 {#cold-start-the-part-that-is-not-your-program}

上方的各阶段耗时是*你的代码*本身的开销。除此之外，每次调用还需支付一笔固定开销以使标准库可用：编译器随附了一个包含类型检查元数据与调用图索引的预编译字节码归档，在查看你的源码之前会先加载它们。

这一固定下限解释了为什么一个四行的程序无法在四行代码对应的时间内编译完成，也解释了为什么吞吐量指标（大模块上的 LOC/秒）与小程序的挂钟耗时是两个不同的度量指标。请同时引用这两者，并分开测量：在大输入上测吞吐量，在空 `main` 上测冷启动。

决定这一下限的因素按重要性排序如下：

* **你的程序引用了什么。** 加载器会从你的模块引用的名称出发遍历调用图，并仅解码它所触及的归档条目。不触及任何内容的程序只加载少数条目；构造 `List` 的程序会加载更多；`mount core.*` 则会加载大量条目（参见[模块](/zh/docs/language/modules)）。
* **调用图索引是预计算的**——它在构建时生成并以字节形式读取，因此不会在每次调用时重新构建。
* **类型检查元数据在首次使用时才解码**，而不是按文件解码。

如果你正在排查编译缓慢的问题，在优化之前先将两者区分开：编译一个空 `main` 以查看下限，然后再编译你的实际模块。如果空程序就占用了大部分耗时，那么问题不在你的代码中。

### 失败时的面包屑追踪 {#breadcrumbs-on-failure}

每个阶段都会压入一个 RAII 面包屑（`verum_error::breadcrumb`），这样如果管线发生 panic 或因致命信号崩溃，输出到 `~/.verum/crashes/` 的报告就会指明当时正在运行的最后一个阶段及其每阶段上下文（正在编译的文件、模块名称等）。关于报告布局与 `verum diagnose` 工作流，请参见**[工具链 → 崩溃诊断](/zh/docs/tooling/diagnostics)**。

## 另请参阅 {#see-also}

- **[验证管线](/zh/docs/architecture/verification-pipeline)**
  —— 阶段 3a / 阶段 4 的 SMT 内部机制。
- **[增量编译](/zh/docs/architecture/incremental-compilation)**
  —— 指纹识别、缓存策略与性能。
- **[执行环境 (θ+)](/zh/docs/architecture/execution-environment)**
  —— 内存 / 能力 / 恢复 / 并发如何在运行时统一。
- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— 阶段 5 的输出。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— 阶段 7 执行所进入的 Tier 0 / Tier 1 模型。
- **[代码生成](/zh/docs/architecture/codegen)** —— 阶段 7 AOT 背后的 LLVM / MLIR 细节。
