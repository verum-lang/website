---
sidebar_position: 6
title: 代码生成
description: "Verum 文档：代码生成。"
locale: "zh"
canonicalId: "architecture/codegen"
canonicalSha256: "52bf2961d59dbbf7"
slug: "/zh/docs/architecture/codegen"
---

# 代码生成 {#code-generation}

`verum_codegen` 通过两个后端将 VBC（Verum 字节码）翻译为原生机器码：面向 CPU 预先（AOT）编译的 **LLVM**，以及面向 GPU 路径（`@device(gpu)` 函数、张量内核）的 **MLIR**。两者均非 JIT；Verum 有且仅有两种执行模式：VBC 解释器与经过 AOT 降级的原生二进制程序。`verum_codegen` 生成的一切产物都是在预先编译阶段完成的。

## LLVM 后端 {#llvm-backend}

位于 `verum_codegen::llvm`。按职责划分模块：指令降级（`instruction.rs`）、VBC 翻译（`vbc_lowering.rs`）、运行时辅助函数（`runtime.rs`）、FFI 跳板（`ffi.rs`）、张量 / SIMD 内建原语映射（`tensor_ir.rs`、`simd.rs`）、平台特定 IR（`platform_ir.rs`），以及目标三元组门控（`target_triple.rs`）。

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` 遍历 VBC 函数并生成 LLVM IR：

- **值** 映射为 SSA 寄存器。
- **控制流** 映射为 LLVM 基本块与 `br` / `br-cond` 指令。
- **函数调用** 映射为 `call` / `invoke`（后者用于传播异常的上下文）。
- **CBGR 检查** 降级为加载-比较-分支（load-compare-branch）指令序列，随后由 LLVM 优化遍进一步优化。
- **立方操作码（Cubical opcodes）** 降级为恒等操作 / 空操作（证明擦除）。

### 数组调用结果的存储布局 {#storage-of-array-call-results}

定长结果类型 `[T; N]` 指定了其元素类型和长度。根据所选用的生成方（producer），返回值可以使用列表存储或紧致数值存储（packed numeric storage）。类型推导的调用绑定与显式标注类型的调用绑定都会保留这一区分：仅凭签名本身并不会选择紧致加载，也不会将结果复制到连续缓冲区中。

原生降级过程会检查为该调用最终选定的可执行函数体。它能够沿受支持的直线型分配与值移动路径追踪至返回寄存器，即便两个函数拥有完全相同的数组签名，也能区分列表结果与紧致结果。索引读取、索引赋值以及长度查询均使用相同的存储证据。声明上的源码体标志仅证明函数体存在，并不证明其物理结果布局。

该分析采用保守策略。未知生成方、从另一调用转发而来的结果、混合返回路径以及所选函数体归属不明确的情况，均不提供存储证明。当函数中包含紧致或未知的数组结果，同时又涉及泛型元素访问或泛型长度访问以及不受支持的控制流（包括分支和循环）时，原生编译将会失败。将定长数组参数（包括其引用）与泛型元素或长度访问结合使用的函数，在其参数存储布局尚未确立之前同样会被拒绝。这些拒绝情况会报告 `Unproven native array storage`；它们绝不能被一个成功返回零结果的桩代码所替代。

相关实现位于
`crates/verum_vbc/src/codegen/statements.rs` 与
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`。
源码与已解码字节码对照测试覆盖了针对列表生成方与紧致生成方的隐式推导及显式标注 `Byte`、`UInt32` 与 `Float` 结果绑定，包括索引、修改及长度查询。常规解释器检查还覆盖了
[字节序转换](/zh/docs/stdlib/intrinsics#byte-conversion-limitations) 与一个
[SHA-256 已知答案输入](/zh/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)。
这些结果并不构成通用调用边界转换的证明，也不代表可直接部署的 AOT 可执行程序。将紧致数组作为可增长列表返回仍然是一项独立的
[带有自身限制的转换](/zh/docs/language/types#returning-an-array-as-a-list)。

### 运行时支持 {#runtime-support}

`runtime.rs` 生成以下内容：
- CBGR（基于能力与代际的引用）辅助函数（快速路径内联展开；慢速路径作为 IR 辅助函数生成在同一模块中）。
- `Heap.new(value)` 使用堆分配器。其操作系统分配辅助函数为 `verum_os_alloc` 和 `verum_os_free`。两者均由 `platform_ir.rs` 针对 Unix 上的 `mmap` / `munmap` 与 Windows 上的 `VirtualAlloc` / `VirtualFree` 生成。这些辅助函数实现了分配器的操作系统边界；它们本身并不决定整个可执行文件的依赖集合——请参阅
  **[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**。
- 上下文栈原语（压栈、弹栈、查找）。
- Panic 与栈展开（unwind）机制。

### FFI 跳板 {#ffi-trampolines}

`ffi.rs` 为 `extern "C"` 函数生成跳板代码：
- 参数编组（Verum 类型 ↔ C 类型）。
- 返回值处理。
- 异常转换（C `errno` / 返回码 → Verum `Result`）。
- 对外传指针进行 CBGR 保护（包装为 `&unsafe T`）。

### 张量与 SIMD {#tensor-and-simd}

`tensor_ir.rs` 和 `simd.rs` 将张量与 SIMD 操作码映射为平台内建原语——x86_64 上的 SSE / AVX / AVX-512、aarch64 上的 NEON，以及其他目标上的标量回退实现。在目标平台上具有融合内建原语形式的张量操作（如 FlashAttention、LayerNorm 等）会作为单一操作一路向下保留，以便直接生成厂商内建原语，而非从基础 `linalg` 操作重新拼凑还原。

### GPU（Metal） {#gpu-metal}

`metal_ir.rs` 为 `@kernel` 函数生成 Metal 着色语言 IR。

### 内联汇编 {#inline-assembly}

`asm.rs` 为内核与驱动程序提供 `@llvm_only unsafe asm!(...)` 支持。用于内存映射 I/O 的位域布局由 `bitfield.rs` 处理。

## MLIR 后端 {#mlir-backend}

位于 `verum_codegen::mlir`。它负责 GPU 路径（`@device(gpu)` 函数与张量内核）。LLVM 后端负责 CPU AOT；MLIR 统管 GPU 目标家族。

MLIR **仅在 AOT 编译期**被调用。Verum 中没有即时编译——GPU 内核在 `verum build` 期间即编译为目标 IR（PTX、HSACO、SPIR-V、Metal AIR）并嵌入最终可执行文件。运行时仅按 ID 查找并启动内核，绝不会调用 MLIR。

### 方言栈 {#dialect-stack}

VBC 沿固定的方言阶梯渐进式降级：

```mermaid
flowchart TD
    VBC[["VBC 张量 / SIMD 操作码"]]
    VT["verum.tensor<br/><i>自定义 · 保留 Verum 语义</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

`passes/` 中的各个遍驱动每一步降级。标准方言（`arith`、`cf`、`math`、`memref`）负责基础连接；`verum.tensor` 保留高层形状信息足够长的时间，以便算子融合遍在降级到 `linalg` 之前运行。

### VBC → 方言映射（节选） {#vbc-dialect-mapping-selected}

| VBC 操作码 | `verum.tensor` | `linalg` | 目标降级 |
|------------|----------------|----------|----------|
| `TENSOR_MATMUL` (0xE8) | `verum.matmul` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TENSOR_CONV` (0xEA) | `verum.conv2d` | `linalg.conv_2d_nhwc` | 隐式 GEMM |
| `TENSOR_SOFTMAX` (0xF4) | `verum.softmax` | `scf.for` + `arith` | 在线 softmax |
| `TENSOR_LAYERNORM` (0xF5) | `verum.layer_norm` | 自定义 | 融合内核 |
| `TENSOR_BATCHNORM` (0xF6) | `verum.batch_norm` | 自定义 | 融合内核 |
| `TENSOR_EINSUM` (0xEC) | `verum.einsum` | `linalg.generic` | 目标特定实现 |
| `TENSOR_FLASH_ATTENTION` (0xFC) | `verum.attention` | — | 内建原语 |

FlashAttention 一路向下保持为单个操作直至目标层——降级过程直接生成厂商内建原语，而非从 `linalg` 重新构造该模式。

### GPU 目标 {#gpu-targets}

四个后端共享同一条 MLIR 流水线。规范映射由
`crates/verum_codegen/src/mlir/vbc_lowering.rs` 中的 `GpuTarget` 枚举定义——下表每一行都是该枚举的 `target_triple()` / `dialect()` / `memory_space()` 访问器的直接投影：

| 目标 | MLIR 目标三元组 | 主方言 | memref 内存空间 |
|------|-----------------|--------|-----------------|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1（设备全局内存）   |
| ROCm (AMD)                  | `amdgcn-amd-amdhsa`       | `rocdl`         | 1（设备全局内存）   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0（主机共享内存）   |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0（主机共享内存）   |

`GpuTarget` 接口自然划分为两类：

* **设备全局内存**（`memory_space == 1`）：CUDA + ROCm。
  这些目标具有独立的设备地址空间；memref 属性将分配固定在设备全局内存中。
* **主机共享内存**（`memory_space == 0`）：Vulkan + Metal。
  地址空间 0 为默认值；主机共享模型允许 CPU 与 GPU 无需显式拷贝即可访问同一块内存分配。若在此维度分类错误，将导致 memref 属性被静默错误编译——这一点由降级 crate 中的 `meta_pin_gpu_target_round_trip_unique_and_classification` 测试加以锁定。

矩阵乘法分块尺寸（tile size）由 `gpu.lower-matmul-tile` MLIR 遍在每次启动前根据探测到的设备能力动态选取，而非针对每个目标静态声明——具体数值随 CUDA SM 版本、ROCm CDNA 变体、Vulkan 驱动以及 Metal GPU 家族而变化，无法枚举为“每目标一行”的静态表格。

### AOT 编译 {#aot-compilation}

`aot/` 运行完整的遍流水线，并生成与 LLVM 产出的主机代码一并链接的目标文件。Verum 二进制程序中的每一个 GPU 内核均通过这种方式生成——发生在 `verum build` 期间，绝不在运行时进行。输出为特定目标的二进制产物（PTX、HSACO、SPIR-V 或 Metal AIR），嵌入可执行文件并在首次启动内核时由运行时加载。

### 缓存 {#caching}

编译后的内核二进制产物以 `(vbc_fingerprint, target, opt_level)` 为键进行缓存，因此增量重编译只会重新处理 VBC 实际发生变更的内核。首次构建耗时因目标而异（在现代硬件上 NVPTX 每个内核约 50 ms），但只需在每次修改后支付一次，而非在每次程序运行时支付。

### 为何 JIT 不是生产执行层级 {#why-jit-is-not-a-production-execution-tier}

Verum 的两个**生产**执行层级是 VBC 解释器（Tier 0）与 AOT 编译的原生二进制程序（Tier 1）。基于 MLIR `ExecutionEngine` 的 JIT 目前作为**实验性的 `CompilationMode::MlirJit` 模式**存在（参见 `pipeline.rs::CompilationMode` 与 `pipeline/mlir.rs::JitEngine`）——其主要用途是交互式开发期间的热重载与增量重建，而*非*交付生产代码。

将 JIT 排除在生产层级列表之外的原因如下：

  * 解释器本身即可在毫秒级启动，并支持完整的 VBC 指令集（包括立方、HoTT 与自动微分操作码，若采用 JIT，每当类型检查器发生变化时这些操作码都必须重新编译）。
  * AOT 路径生成的原生代码能够达到甚至超越 JIT 预热后的峰值性能——而且由于解释器承担了“无需 AOT 步骤即可运行”的角色，因此不存在需要通过 JIT 规避预热的问题。
  * 若将 JIT 提升为第三个生产层级，会使后端的组合测试面翻倍（解释器 × JIT × AOT，且各自带有不同的 CBGR 层级降级实现），却并未覆盖现有两种模式尚未满足的使用场景。

保留在 `crates/verum_codegen/src/mlir/jit/`（引擎、热重载、增量编译、REPL、符号解析器）下的 JIT 基础设施，仅在显式选择实验性 `MlirJit` 编译模式时才可触达；标准的 `verum run` / `verum build` 流程分别经由解释器与 AOT 路径执行。

### GPU 二进制产物 {#gpu-binaries}

`gpu_binary.rs` 将经 MLIR 降级的内核组装为 Metal `.metallib`、SPIR-V 模块或 PTX / HSACO 二进制块，并通过链接器的 `__TEXT,__const` 节（macOS）或专用的 `.rodata.verum_gpu` 节（Linux / Windows）将其嵌入最终可执行文件。运行时在启动时按内核 ID 查找这些产物；启动路径不依赖任何活跃的 MLIR 上下文。

## 自动微分降级 {#autodiff-lowering}

自动微分拥有相互独立的编译器路径与解释器路径。编译器的[`@differentiable` 阶段](/zh/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)从源码 AST 构建导数声明。标量解释器记录则实现在 [`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs) 中，执行算术运算时会将操作记录到梯度磁带（gradient tape）中。

选定的数值源码方法使用普通解释器调用，从而为[受支持的标量接收者与参数路径](/zh/docs/stdlib/math#scalar-gradients-in-the-interpreter)保留梯度连接。这与 MLIR GPU 降级相互独立。CPU AOT、张量梯度与 GPU 内核微分需要各自的验证；标量解释器的对照测试并不构成算子融合或原生梯度支持的证明。

## 链接 {#linking}

`link.rs` 驱动树内集成的 LLD 包装器（`verum_llvm_sys::lld`），并为各平台定义**无 libc**链接配置。生成的 AOT 运行时必须遵守的平台边界要求如下：

- **Linux**：`lld`（ELF 格式）。无 libc、无 libm、无 libpthread —— 运行时操作必须使用直接系统调用。
- **macOS**：`lld`（Mach-O 格式），仅链接 `libSystem.B.dylib`（Apple 官方支持的系统边界）。
- **Windows**：`lld-link`，仅链接 `ntdll.dll` + `kernel32.dll` —— 无 MSVC CRT，无 UCRT。
- **FreeBSD**：`lld`（ELF 格式），使用直接系统调用。
- **交叉编译**：每一项平台相关的代码生成决策均读取**目标**三元组，绝不读取宿主机的 `cfg(target_os)` —— 关于其保障范围及尚存的缺口，请参阅[无 libc 架构](/zh/docs/architecture/no-libc-architecture)。`verum` **不**捆绑 sysroot 或交叉链接器；最终链接需要单独安装目标平台自身的工具链。

编译器驱动回退路径目前尚未默认启用完整的无 libc 配置。部分生成的运行时操作也仍保留了对 libc 的调用。请务必审计最终的 AOT 可执行文件；`NoLibcConfig` 的存在并不意味着每次链接都已符合规范。宿主 CLI / 解释器在各自独立的干净目标系统兼容性要求下可以使用 libc。

LTO 选项：
- `thin`（默认）：速度快，具备良好的跨模块内联效果。
- `full`：较慢，提供最大限度的全程序跨模块优化。

完整的规则集以及各平台的链接审计流程（`readelf` / `otool` / `dumpbin`）请参阅
**[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**。

## 调试信息 {#debug-information}

- Linux / macOS 上使用 **DWARF**。
- Windows 上使用 **PDB**。
- 源码级调试：变量、类型、表达式。
- **CBGR 头部感知**：调试器可美化输出代际（generation）与纪元（epoch）信息。

## 产物布局 {#artefact-layout}

```
target/
├── debug/
│   ├── <name>         (可执行文件或 .cog)
│   ├── <name>.vbc     (字节码，始终生成)
│   └── <name>.dwarf
└── release/
    └── <name>         (经 LTO 优化并剥离符号)
```

`.cog` 是库产物：包含 VBC + 元数据 + 可选的证明证书。

## 另请参阅 {#see-also}

- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— 代码生成的输入格式。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— 各个后端的运行时机。
- **[语言 → FFI](/zh/docs/language/ffi)** —— 面向用户的 FFI 边界。
