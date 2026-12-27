---
sidebar_position: 4
title: 运行时层级与配置文件
description: "执行模式（解释器 vs AOT）、CBGR 安全层级，以及标准库按其组织的六种运行时配置文件 —— 并标明各维度当前的已实现状态。"
locale: "zh"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "397d176ebe752b50"
slug: "/zh/docs/architecture/runtime-tiers"
---

# 运行时层级与配置文件 {#runtime-tiers-and-profiles}

三个相互独立的维度决定了一个 Verum 程序的运行方式。它们经常被混为一谈；本页将它们明确区分开来。

| 维度 | 决定内容 | 所在位置 |
|---|---|---|
| **执行模式** | 解释执行 VBC（Verum 字节码） vs 提前编译（AOT）为原生代码 | `--interp` / `--aot`、`[codegen].tier` |
| **CBGR 安全层级** | 发射多少运行时内存安全检查 | 引用语法与编译器分析 |
| **运行时配置文件** | 目标平台能够支持的运行时子集 | 构建期 `@cfg(runtime = "...")` |

本页其余部分将依次讨论每个维度，然后说明它们如何组合。

## 快速开始 {#quick-start}

在 Tier 0（`verum run --interp`）和 Tier 1（`verum run --aot`）上执行相同的确定性数值内核，以确认跨运行时层级的结果逐位一致：

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## 维度 1 —— 执行模式 {#axis-1-execution-mode}

Verum 提供 VBC 解释执行与提前原生编译（AOT）。`verum check` 仅检查源码而不执行，它不是第三种执行层级。

| 模式 | 命令 | 结果 |
|---|---|---|
| 解释器 | `verum run --interp app.vr` | 编译为 VBC 并在解释器中执行。 |
| AOT | `verum run --aot app.vr` | 通过 LLVM 编译为原生可执行文件并运行。 |
| 仅检查 | `verum check app.vr` | 报告源码诊断信息而不运行程序。 |

对于项目执行，显式的 CLI 模式优先级高于 `[codegen].tier`。项目的默认值为 `"aot"`，当省略该配置节或其 `tier` 键时亦然。设置 `tier = "interpret"` 或传入 `--interp` 可通过解释器运行项目。`--release` 用于选择构建设置，它不会覆盖已配置的执行模式。

诸如 `verum run app.vr` 这样的显式文件调用默认使用解释器。在对比后端时，请使用显式标志。

**已知限制：** 解释器与原生行为尚未达到完全可互换。泛型可调用链、导入的类型信息、panic 处理以及自有资源清理仍存在失败用例。在解释器中运行成功并不能验证原生程序。尚待完成的编译器改动不构成已发布的等价保证。

### 解释器 —— VBC {#interpreter-vbc}

VBC 解释器无需经过 LLVM 编译步骤即可直接执行字节码。它适用于交互式开发、REPL 以及源码级检查。启动和执行开销取决于程序本身及其加载的标准库代码量。

解释器在构建时即声明其信任假设。**宽松（lenient）**加载用于刚在本进程中由编译器生成的字节码；**已验证（validated）**加载则会对来自磁盘、网络或共享 cog 归档的字节码执行逐指令字节码验证器以及内容和依赖哈希校验。参见 **[VBC 字节码 → 模块加载信任边界](/zh/docs/architecture/vbc-bytecode#module-load-trust-boundary)**。

#### 原生拦截层 {#native-intercept-layer}

解释器会在运行某些标准库调用的字节码函数体之前，以原生方式直接解析它们。有两类表面经过该层：

  - *系统调用形态的表面* —— 文件 I/O、环境变量操作、stdin / stdout、shell 进程派生、网络通信。解释器通过宿主侧运行时处理程序为这些调用提供服务。其中部分实现使用了 Rust `std` 与 libc（包括网络部分）。这在宿主解释器中是允许的，前提是满足干净目标平台的 CLI 兼容性并与 AOT 保持相同的 API 语义。原生拦截并不意味着直接系统调用；参见[独立的宿主与 AOT 契约](/zh/docs/architecture/no-libc-architecture)。
  - *规范标准库工厂* —— 契约固定的知名构造器（`Path.new`、`Text.new`、`Text.with_capacity`、`Text.from_str`、`Text.from_char`……）。解释器直接返回规范值，而无需重新遍历标准库函数体。

由原生拦截层处理的表面：

| 表面 | 示例 |
|-------------------|--------------------------------------------------------|
| Shell             | `sh#"..."`、`sh_check`、`sh`                           |
| 文件系统           | `core.io.fs.*` 自由函数                                 |
| 环境变量           | `core.env.var`、`set_var`、`remove_var`                |
| 标准输入           | `read_line`、`read_int`、`read_to_end`                 |
| Path / PathBuf    | `Path.new`、`PathBuf.from`、固有路径方法                |
| Text 工厂         | `Text.new`、`Text.with_capacity`、`Text.from_str`、…  |
| 进程               | `Process.spawn`、`Command.*`                           |

这些拦截旨在实现与字节码函数体相同的 API 契约。尽管如此，解释器的执行结果仍可能走与原生代码不同的实现路径；当差异至关重要时，请同时验证两端。

:::note{title="解释器回退集"}

按设计，解释器对需要原生工具链的三类特性族会返回 `NotImplemented`：

- **GPU 分派** —— 实际的 `@device(GPU)` 核函数启动。请使用 `verum run --aot --gpu` 或配合相应的 GPU 后端（`metal`、`cuda`、`rocm`、`vulkan`）运行 `verum build`。
- **动态 FFI 解析** —— `dlopen`/`LoadLibrary` 风格的符号查找。在链接期解析的静态 `extern "C"` 声明可在 AOT 中工作。
- **ML `vmap` / `pmap`** —— 向量化/并行映射的核函数 JIT。请配合张量运算编译路径使用 AOT。

其他特性也需要特定于后端的验证。具体而言，请参阅当前的[异步求值契约](/zh/docs/language/async-concurrency#async-functions)。

:::

### AOT —— LLVM {#aot-llvm}

原生路径通过 LLVM 将 VBC 降级并链接为可执行文件。请使用它来评估原生部署、代码生成以及资源行为。关于 LLVM 优化、目标平台支持与链接配置，详见[代码生成](/zh/docs/architecture/codegen)。

**已验证的行为：** 当显式请求 AOT 执行时，编译失败会直接返回错误，而不会回退到解释器运行源码。进行原生验收时，请检查退出状态与诊断信息，并确认运行的是新编译出的可执行文件。旧构建中来自解释器回退的输出不能用来验证原生路径。

## 双路径编译（CPU vs GPU） {#dual-path-compilation-cpu-vs-gpu}

MLIR 不是一个执行层级。它**仅用于 GPU 路径**。CPU 代码直接通过 LLVM 降级：

```mermaid
flowchart TD
    VBC[["VBC 字节码"]]
    CPU["CPU 路径<br/>VBC → LLVM IR → 原生 x86_64 / aarch64"]
    GPU["GPU 路径<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>触发条件：</b> @device(GPU) 或张量运算阈值"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

有关 MLIR 方言栈以及按目标划分的分块（tile）大小，请参见**[代码生成](/zh/docs/architecture/codegen)**。

## 为什么提供两种执行模式 {#why-two-execution-modes}

解释执行提供了无需原生编译的开发路径；AOT 则为目标平台生成可执行文件。这是受支持的 CLI 执行选项。两者并存并不意味着每项语言特性在两端都拥有完全相同的后端覆盖度。

此外，内部开发还保留了一个实验性的 MLIR JIT。它不是第三个 `--tier` 选项。关于编译器路径与目标后端，请参见[代码生成](/zh/docs/architecture/codegen)。

## 维度 2 —— CBGR 安全层级 {#axis-2-cbgr-safety-tiers}

引用安全性独立于解释执行还是原生执行。编译器的 `ReferenceTier` 与 `CbgrTier` 使用三个变体：

| 引用 | 编译器层级 | 安全义务 |
|---|---|---|
| `&T`、`&mut T` | Tier 0 | 在静态分析无法消除检查的位置执行运行时 CBGR（基于能力与代际的引用）校验。 |
| `&checked T`、`&checked mut T` | Tier 1 | 编译器已证明生命周期与访问有效性。 |
| `&unsafe T`、`&unsafe mut T` | Tier 2 | 由程序员提供安全性论证。 |

因此，名为“Tier 1”的执行层级意味着原生编译，而名为“Tier 1”的引用层级意味着编译器已证明安全的引用。选择 AOT 并不会自动把所有引用都变成 `&checked` 引用。

标准库在 `core/runtime/env.vr` 中还提供了一个构建期全局策略枚举，通过 `MemoryContext.cbgr_tier` 暴露。它的四个名称（`Tier0_Full`、`Tier1_Epoch`、`Tier2_Gen` 与 `Tier3_Unchecked`）属于该运行时结构体。它们不是编译器的逐引用选择，不应被用来解释 `&checked T` 或 `&unsafe T`。

### 编译器中的层级选择 {#tier-selection-in-the-compiler}

CBGR 分析会综合考量逃逸、生命周期、别名以及控制流事实。当这些事实能够证明某条受管引用的所有使用均安全时，它就可以被提升。分析无法得出确定结论时，则会保留运行时检查。

`&checked T` 表达了一项证明要求；`&unsafe T` 则将义务转移给程序员。两种标注均不构成所有权或资源清理保证。有关语法与当前的生命周期限制，请参见[引用](/zh/docs/language/references)。

## 维度 3 —— 运行时配置文件 {#axis-3-runtime-profiles}

第三个维度指明了某段代码打算使用的**运行时子集**。标准库通过 `@cfg(runtime = "…")` 属性对这些分组进行标记。

:::caution{title="运行时配置文件选择"}

**已知限制：** 标准库使用 `@cfg(runtime = "...")` 属性标注模块，但 `verum_cli` 未提供配置文件选择器。`TargetConfig::matches` 求值 `target_os`、`target_arch`、`target_family`、`target_pointer_width`、`target_endian`、`target_env`、`target_vendor` 与 `feature`，并将所有其他键委派给仅通过 `CompilerOptions::with_cfg_custom` 填充的 `custom` 映射。`verum_cli` 没有 `--cfg` 标志，`Verum.toml` 中的 `[build]` 也没有 `runtime` 字段（其字段为 `target`、`opt_level`、`incremental`、`lto`、`codegen_units`、`panic`、`windows_subsystem` 与 `strict_codegen`）。

在标准库预编译期间，`verum_compiler::module_utils` 中的 `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` 会按属性值排除携带这两个配置文件标签的文件，而其余四个配置文件仍保留并编译进归档中。
:::

| 配置文件 | 执行器 | 堆 | 线程 | I/O 驱动 | 适用场景 |
|------------------|-------------------------|-------------------|---------------|-------------------------|--------------------------------------|
| `full`           | 工作窃取                | 系统分配器        | OS 线程       | `io_uring` / `kqueue` / IOCP | 服务器、CLI、桌面应用 |
| `single_thread`  | 协作式                  | 系统分配器        | 仅当前线程    | 单线程反应器            | WASM、浏览器、单核嵌入式 |
| `no_async`       | —                       | 系统分配器        | OS 线程       | 阻塞式 POSIX / Windows  | 批处理工具、无 Future 的 CLI |
| `no_heap`        | 协作式                  | 仅栈              | 仅当前线程    | 仅轮询                  | 实时、安全关键系统 |
| `embedded`       | —                       | 仅栈              | 仅当前线程    | 仅 MMIO / 寄存器        | 微控制器、独立无宿主环境 |
| `none`           | —                       | 仅栈              | 仅当前线程    | 无                      | 完全无运行时 —— `core/sys/no_runtime.vr` |

`verum build` 不执行构建期配置文件强制检查——例如在 `no_heap` 下拒绝链接传递性的 `Heap<T>` 分配。在 `verum.toml` 的 `[build]` 下写入 `runtime = "..."` 不会产生任何效果，且 `core/collections` 会在所有未被排除的配置文件中编译，而不会被单独的 `core/stack` 模块替代。

## 异步调度器 {#async-scheduler}

运行时使用工作窃取（work-stealing）执行器：

- **每核工作线程**：默认数量 = `num_cpus()`（`[runtime]` 中的 `async_worker_threads = 0`）。
- 每个工作线程弹出其最新的任务；窃取者获取最老的任务。成功移除会将任务的所有权转移给调用方，即使在工作线程槽位销毁后，调用方仍可持有该任务。当本地队列已满时，push 操作会将提交的任务返还给调用方。
- **全局队列**：用于从执行器外部派生（spawn）的任务。
- **IO 反应器**：单个线程驱动 `io_uring`（Linux）/ `kqueue`（macOS/BSD）/ `IOCP`（Windows）。

任务运行时会跨任务边界传递执行上下文。请注意将其与直接的 `async fn` 求值区分开：一个及早求值（eager）的调用不会仅仅因为它紧挨着 `.await` 出现就变成一个可挂起的任务。参见[异步与并发](/zh/docs/language/async-concurrency)。

## 内存：统一 CBGR Arena {#memory-unified-cbgr-arena}

内存管理模型使用 CBGR 元数据来追踪内存分配与引用有效性。共享该模型并不意味着解释器与原生代码之间的任意值具有 ABI 兼容性。跨运行时边界时，请使用声明的嵌入接口或 FFI 边界。参见[内存分配内部机制](/zh/docs/language/memory-model#allocation-internals)。

## 选择执行模式 {#selecting-the-execution-mode}

### 按次调用 {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # 构建当前项目
```

`--interp`、`--aot` 与 `--tier` 是互斥的可选切换标志。可接受的 `--tier` 名称为 `interpret`（也可写作 `interpreter`）和 `aot`。`--tier check` 会被拒绝：请使用 `check` 命令。

### 按项目（`verum.toml`） {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # 用于 verum run 的 interpret | aot
```

显式的 CLI 选择标志会覆盖此设置。省略该配置节或 `tier` 键时，仍会选择其默认值 `"aot"`。较早的 `[profile.dev].tier` 与 `[profile.release].tier` 设置仅在有效的 codegen 值无法识别时才会被查阅；省略 `tier` 键不会触发该回退逻辑。`[build].tier` 不是执行模式设置项。

尽管配置模型也识别 `"check"`，但 `verum run` 会拒绝 `[codegen].tier = "check"`，因为它无法执行仅检查（check-only）的构建。

## 按执行模式划分的 CBGR 检查开销 {#cost-of-a-cbgr-check-by-execution-mode}

引用检查、字节码分派以及程序自身执行的工作是三种不同的开销。在决定引用检查消除是否重要之前，请在所选后端中对整个工作负载进行基准测试。

### 解释器 {#interpreter}

解释器需要执行指令分派与运行时簿记。对 CBGR 快速路径所做的原生微基准测试，无法预测解释执行下字段访问或方法调用的成本。

### AOT {#aot}

层级感知降级可以为已证明安全的引用省略运行时校验。保留下来的受管引用检查仍会执行校验。究竟能消除多少工作量，取决于分析对当前程序证明了什么；它并不是一个由 debug 或 release 配置文件选定的固定百分比。

### 跨层级转换 {#cross-tier-transitions}

嵌入 API 可能会跨越解释器/原生代码边界。它们的调用约定、值布局与引用生命周期规则必须保持一致；不要仅仅因为两个后端都消费 VBC 就推断它们之间的切换是零开销的。

## 跨层级的内存开销 {#memory-costs-across-tiers}

两个后端都使用 Verum 的内存管理模型，但降级方式与运行时表示会影响分配与访问成本。请针对目标平台与工作负载进行基准测试，而不要将单次分配或解引用的耗时当作语言保证。

### 共享状态 vs 按层级状态 {#shared-vs-per-tier-state}

代码缓存与特化状态取决于执行后端。所选用的 API 决定了哪些运行时资源是共享的。有关运行时结构请参见[执行环境](/zh/docs/architecture/execution-environment)，有关所有权与内存分配请参见[内存模型](/zh/docs/language/memory-model)。

## 另请参阅 {#see-also}

- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— 两个层级共享的 IR。
- **[代码生成](/zh/docs/architecture/codegen)** —— AOT LLVM 流水线以及 MLIR 双路径 GPU。
- **[CBGR 内部机制](/zh/docs/architecture/cbgr-internals)** —— 跨层级的引用，0x70–0x77 操作码行。
- **[标准库 → 运行时](/zh/docs/stdlib/runtime)** —— 运行时配置。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)** —— `[codegen] tier`、`[profile.*] tier`、`[runtime]`。
