---
sidebar_position: 6
title: 代码生成
description: "Verum 文档：代码生成。"
locale: "zh"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/zh/docs/architecture/codegen"
---

# 代码生成 {#code-generation}

`verum_codegen` 通过两个 AOT 后端将 VBC（Verum 字节码）翻译为原生机器码：**LLVM** 用于预先（ahead-of-time）CPU 编译（Tier 1），**MLIR** 用于 GPU 路径（`@device(gpu)` 函数与张量内核）。Verum 的两个**生产级执行层级**分别是 Tier 0 VBC 解释器和 Tier 1 AOT 编译的原生二进制文件。实验性的 JIT 模式（通过 LLVM `ExecutionEngine` 的 `CompilationMode::Jit` 与通过 MLIR `ExecutionEngine` 的 `CompilationMode::MlirJit`）仅用于交互式开发与热重载，不用于发布生产可执行文件。

## 快速开始 {#quick-start}

运行一个纯数值循环，它会以完全一致的方式从 VBC 分别通过 Tier 0 解释器与 Tier 1 LLVM 后端进行降级：

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## LLVM 后端 {#llvm-backend}

位于 `verum_codegen::llvm`。按关注点组织：指令降级（`instruction.rs` 与 `instruction/`）、VBC 翻译（`vbc_lowering.rs`）、发射期归属的内建函数绑定（`native_intrinsic.rs`）、运行时 IR 辅助模块（`runtime.rs`）、FFI 跳板（`ffi.rs`）、张量 / SIMD 内建函数映射（`tensor_ir.rs`、`simd.rs`）、平台特定 IR（`platform_ir.rs`）、系统调用注册表（`syscall_registry.rs`）以及目标三元组门控（`target_triple.rs`）。

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` 遍历 VBC 函数并发射 LLVM IR：

- **值**成为 SSA 寄存器。
- **控制流**映射为 LLVM 基本块与 `br` / `br-cond`。
- **函数调用**映射为 `call` / `invoke`（后者用于传播异常的上下文）。
- **CBGR（基于能力与代际的引用）检查**降级为针对 `[ptr - 24]` 处 `header.generation` 的加载-比较-分支序列，随后由 LLVM 的 Pass 进行优化。
- **立方体（Cubical）操作码**降级为恒等操作 / 空操作（证明擦除）。

### VBC 内建函数降级与 LLVM `.ll` 模块 {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum 在所有执行层级上均强制执行严格的源码边界：**没有任何项目自研的 C/C++ 垫片或已编译的 C 中间层**用于实现 Verum 语言或标准库原语。

- VBC 内建函数注册表（`crates/verum_vbc/src/intrinsics/`）拥有每个原语的规范身份。
- Tier 0 解释器通过其 VBC 分发处理器直接执行每个原语。
- Tier 1 LLVM 后端将每个 VBC 操作直接降级为目标指令、以编程方式构造的 LLVM IR，或嵌入式 LLVM IR（`.ll`）内建模块。
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`（`NativeIntrinsicImplementations`）将每个规范内建函数身份绑定到其发射的原生函数体，同时强制执行精确的 LLVM 函数 ABI 匹配与单所有权唯一性。

受益于手写 IR 的复杂底层运行时例程作为嵌入式 LLVM IR 模块保存在 `crates/verum_codegen/src/llvm/` 下，并直接链接到降级模块中：

| LLVM `.ll` 模块 | 用途 | 加载器模块 |
|-------------------|---------|---------------|
| `context_slots.ll` | VBC 运行时上下文槽查找与栈帧绑定 | `platform_ir.rs` |
| `float_math.ll` | 浮点数学内建函数 | `instruction/float_math.rs` |
| `x25519.ll` | X25519 椭圆曲线标量算术 | `instruction/x25519.rs` |
| `linux_signal.ll` | Linux 内核信号监视处理器胶水代码（直接系统调用、原子计数器） | `linux_signal.rs` |
| `static_initialization.ll` | 模块静态变量的一次性初始化协调 | `static_initialization.rs` |
| `recording_guards.ll` | 自动微分梯度记录守卫 | `recording_guards.rs` |
| `dense_hessian.ll` | 稠密 Hessian 自动微分辅助例程 | `dense_hessian.rs` |
| `reverse_tape.ll` | 标量反向模式自动微分磁带记录与 VJP 重放 | `dense_hessian.rs` |

完整的内建函数分发权威、返回引用载体规则与 FFI 字节缓冲区契约，请参阅 **[内建函数与 ABI 契约](/zh/docs/architecture/intrinsic-and-abi-contracts)**。

### 目标三元组门控（交叉编译契约） {#target-triple-gating-cross-compilation-contract}

LLVM IR 发射中的每一项平台相关决策——系统调用号、`sockaddr` 布局、`errno` 函数名、套接字选项常量、原生 futex 降级以及堆指针合理性下限——都读取 `module.get_triple()`（即**目标**三元组），**绝不**使用编译宿主机 `#[cfg(target_os = "...")]` 指令。宿主机 `cfg` 门控会在编译 `verum_codegen` 本身时固化，从而静默地错误编译交叉构建（例如将 Darwin `libSystem` 调用发射到 Linux 二进制文件中，或将 Linux `syscall` 指令发射到 macOS 二进制文件中）。

规范的检查 API 位于 `crates/verum_codegen/src/llvm/target_triple.rs`：

- **LLVM 模块谓词**（读取 `module.get_triple()`）：
  `target_is_linux`、`target_is_darwin`、`target_is_windows`、
  `target_is_freebsd`、`target_is_bsd`、`target_is_aarch64`、
  `target_is_x86_64`、`target_supports_native_futex` 与 `heap_floor`。
- **原始三元组字符串谓词**（用于模块创建前的链接器与驱动配置）：
  `triple_str_is_linux`、`triple_str_is_darwin`、
  `triple_str_is_windows`、`triple_str_is_freebsd`、`triple_str_is_bsd`
  与 `triple_str_os_family`。

### 数组调用结果的存储 {#storage-of-array-call-results}

定长结果类型 `[T; N]` 指定了其元素类型与长度。返回值可以使用列表存储或紧致数值存储，具体取决于所选的生产方。推断类型的调用绑定与显式类型的调用绑定都会保留这一区分：仅凭签名本身不会选择紧致加载，也不会将结果复制到连续缓冲区中。

原生降级会检查为该调用选定的最终可执行函数体。它能够沿受支持的直线型分配与值移动路径追踪至返回寄存器，即便两个函数具有完全相同的数组签名，也能区分列表结果与紧致结果。索引、索引赋值与长度查询均使用相同的存储证据。声明的源码函数体标志仅表明函数体的存在，而不决定其物理结果布局。

该分析是保守的。未知生产方、从另一调用转发的结果、混合返回路径以及所选函数体归属不明确的情况均不提供存储证明。在包含泛型元素或长度访问且含有不受支持控制流（包括分支与循环）的函数中，紧致或未知的数组结果会导致原生编译失败。将定长数组参数（包括对定长数组的引用）与泛型元素或长度访问相结合的函数，在确立其参数存储方式前同样会被拒绝。这些拒绝会报告 `Unproven native array storage`；它们不能被替换为成功的零结果桩函数。

该实现位于 `crates/verum_vbc/src/codegen/statements.rs` 与 `crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`。源码级与解码字节码级对照测试覆盖了列表和紧致生产方的推断与显式 `Byte`、`UInt32` 和 `Float` 结果绑定，包括索引、修改和长度查询。常规解释器检查还覆盖了[字节序转换](/zh/docs/stdlib/intrinsics#byte-conversion-limitations)以及一个 [SHA-256 已知答案输入](/zh/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)。这些结果并不代表确立了通用的调用边界转换或已部署的 AOT 可执行文件行为。将紧致数组作为可增长列表返回仍然是一个[具有自身限制的独立转换](/zh/docs/language/types#returning-an-array-as-a-list)。

### 运行时支持 {#runtime-support}

`runtime.rs` 生成：
- CBGR 辅助函数（快速路径采用内联展开；慢速路径在同一模块中发射为 IR 辅助函数）。
- `Heap.new(value)` 使用堆分配器。其 OS 分配辅助函数为 `verum_os_alloc` 与 `verum_os_free`。两者均由 `platform_ir.rs` 针对 Unix 上的 `mmap` / `munmap` 以及 Windows 上的 `VirtualAlloc` / `VirtualFree` 发射。这些辅助函数实现了分配器的 OS 边界；它们并不决定完整可执行文件的依赖集合——请参阅 **[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**。
- 上下文栈原语（压栈、弹栈、查找）。
- Panic 与栈展开机制。

### FFI 跳板 {#ffi-trampolines}

`ffi.rs` 为 `extern "C"` 函数发射跳板代码：
- 参数编组（Verum 类型 ↔ C 类型）。
- 返回值处理。
- 异常转换（C `errno` / 返回码 → Verum `Result`）。
- 传出指针的 CBGR 守卫（包装为 `&unsafe T`）。

### 张量与 SIMD {#tensor-and-simd}

`tensor_ir.rs` 与 `simd.rs` 将张量与 SIMD 操作码映射为 LLVM IR 与平台内建函数——x86_64 上的 SSE / AVX / AVX-512、aarch64 上的 NEON，以及其他目标上的标量回退实现。具有融合目标形式的张量操作（Flash Attention、Layer Norm、RMS Norm 等）会一直保持为单个 VBC 操作直到底层，从而可以直接发射目标内建函数，而无需从基础循环中重新识别构建。

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` 为 `@kernel` 函数发射 Metal 着色语言 IR。

### 内联汇编 {#inline-assembly}

`asm.rs` 将 Verum 的 `@asm(...)` 属性和内联汇编调用直接降级为用于内核和驱动程序的 LLVM 内联汇编，并将目标特定的指令模板与 `@cfg(target_arch = ...)` 和 `@llvm_only(...)` 搭配使用：

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

位域布局由 `bitfield.rs` 处理，用于内存映射 I/O，并与 `mmio.rs` 及 `interrupt.rs` 配合使用。

## MLIR 后端 {#mlir-backend}

位于 `verum_codegen::mlir`。它负责 GPU 路径（`@device(gpu)` 函数与张量内核）。LLVM 后端负责 CPU AOT；MLIR 负责 GPU 目标家族。

在生产级 AOT 构建（`verum build`）中，MLIR 严格预先运行——GPU 内核被编译为其目标 IR（PTX、HSACO、SPIR-V 或 Metal AIR）并嵌入最终可执行文件中。运行时按 ID 查找内核并启动执行，无需调用 MLIR。

### 方言栈 {#dialect-stack}

VBC 通过固定阶梯的方言逐级降级：

```mermaid
flowchart TD
    VBC[["VBC TensorExtended / GPU 操作码"]]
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

`passes/` 中的 Pass 驱动每一步降级。标准方言（`arith`、`cf`、`math`、`memref`）负责基础连接；`verum.tensor` 会将高层形状信息保留足够长的时间，以便融合 Pass 在降级至 `linalg` 之前运行。

### VBC → 方言映射（节选） {#vbc-dialect-mapping-selected}

所有张量操作均流经主操作码 `TensorExtended`（`0xFC`），并分派至 `crates/verum_vbc/src/instruction.rs` 中定义的第二字节 `TensorSubOpcode`。`TensorExtSubOpcode` 中的溢出操作在带长度前缀的信封（`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`，下表以操作码前缀 `0xFC 0xFF <ext_sub_op>` 表示）中使用保留的转义字节 `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF`：

| VBC 子操作码（`TensorExtended`，`0xFC`） | 编码 | `verum.tensor` / MLIR 操作 | 目标降级 |
|-------------------------------------------|----------|--------------------------|-----------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | 隐式 GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | 批量 MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | 目标特定张量缩并 |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | 在线 Softmax |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | 自定义 | 融合内核 |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | 自定义 | 融合内核 |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | 自定义 | 融合内核 |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | 厂商内建函数 |

Flash Attention（`TensorExtSubOpcode::FlashAttention`，`0xFC 0xFF 0x01`）一直作为单个 `verum.tensor.flash_attention` 操作传递至目标层——降级过程直接发射厂商内建函数，而不是从 `linalg` 重构该模式。

### GPU 目标 {#gpu-targets}

四个后端共享 MLIR 流水线。规范映射位于 `crates/verum_codegen/src/mlir/vbc_lowering.rs` 中的 `GpuTarget` 枚举——下表中的每一行都是该枚举 `target_triple()` / `dialect()` / `memory_space()` 访问器的直接映射：

| 目标 | MLIR 目标三元组        | 主方言 | memref 内存空间 |
|--------|---------------------------|-----------------|:-------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1（设备全局内存）   |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`         | 1（设备全局内存）   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0（主机共享内存）     |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0（主机共享内存）     |

`GpuTarget` 接口上有两个自然划分：

* **设备全局内存**（`memory_space == 1`）：CUDA + ROCm。
  这些目标拥有独立的设备地址空间；memref 属性将分配固定到设备全局内存中。
* **主机共享内存**（`memory_space == 0`）：Vulkan + Metal。
  地址空间 0 为默认空间；主机共享模型允许 CPU 与 GPU 无需显式拷贝即可访问同一块分配内存。该维度上的错误分类会静默地错误编译 memref 属性——由 `crates/verum_codegen/src/mlir/vbc_lowering.rs` 中的 `meta_pin_gpu_target_round_trip_unique_and_classification` 测试固定约束。

矩阵乘法的分块（tile）大小在 MLIR GPU 降级期间根据检测到的设备能力选择，而非针对每个目标静态声明——具体数值随 CUDA SM 版本、ROCm CDNA 变体、Vulkan 驱动及 Metal GPU 系列而异，无法枚举为“每个目标一行”的表格。

### AOT 编译 {#aot-compilation}

`aot/` 运行完整的 Pass 流水线，并输出一个目标文件与 LLVM 生成的宿主机代码一并链接。Verum 生产二进制文件中的每个 GPU 内核都通过此方式生成——在 `verum build` 期间完成，绝不在运行时生成。产物是特定于目标的二进制数据（PTX、HSACO、SPIR-V 或 Metal AIR），被嵌入可执行文件中，并在首次启动内核时由运行时加载。

### 缓存 {#caching}

编译后的内核二进制文件以 `(vbc_fingerprint, target, opt_level)` 为键进行缓存，因此增量重新构建仅触及 VBC 实际发生变化的内核。首次构建的内核编译开销只需在每次编辑时支付一次，而不是在每次运行程序时支付。

### 为何 JIT 不是生产级执行层级 {#why-jit-is-not-a-production-execution-tier}

Verum 的两个**生产级**执行层级是 Tier 0 VBC 解释器与 Tier 1 AOT 编译原生二进制文件。编译器中存在实验性 JIT 模式——使用 LLVM `ExecutionEngine` 的 `CompilationMode::Jit`（`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`），以及使用 MLIR `ExecutionEngine` 的 `CompilationMode::MlirJit`（`crates/verum_codegen/src/mlir/jit/`）——旨在用于交互式热重载与增量开发，*而非*用于发布生产代码。

将 JIT 排除在生产执行层级列表之外的原因如下：

* Tier 0 解释器已经具备毫秒级启动速度，且支持完整的 VBC 指令集（包括立方体、HoTT 与自动微分操作码）。
* Tier 1 AOT 路径生成经过完整 LLVM 优化的原生代码，且具有零预热延迟。
* 将 JIT 提升为第三个生产层级会扩大后端验证矩阵（解释器 × JIT × AOT，各自带有独立的 CBGR 层级降级），却无法服务于现有两个层级尚未覆盖的生产工作负载。

仅当显式选择 `CompilationMode::Jit` 或 `CompilationMode::MlirJit` 时才可到达实验性 JIT 入口点；标准的 `verum run` 与 `verum build` 流程分别路由至 Tier 0 解释器与 Tier 1 AOT 后端。

### GPU 二进制文件 {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` 针对 GPU 降级流水线发出的 `gpu.binary` 与 `#gpu.object` 属性提供 MLIR 检查和验证工具（`GpuBinary`、`gpu_binaries`、`outlined_modules`、`verify_emission`），在原生链接之前检查提取出的（outlined）设备模块。

## 自动微分降级 {#autodiff-lowering}

自动微分具有独立的编译器路径与解释器路径。编译器的 [`@differentiable` 阶段](/zh/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)从源码 AST 构建导数声明。标量解释器记录实现在 [`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs) 中，其中执行的算术运算会向梯度磁带（gradient tape）贡献操作。

选定的数值源码方法使用普通解释器调用，为[支持的标量接收者与参数路径](/zh/docs/stdlib/math#scalar-gradients-in-the-interpreter)保留梯度连接。这与 MLIR GPU 降级相互独立。CPU AOT、张量梯度与 GPU 内核微分需要各自独立的验证；标量解释器对照测试并不代表确立了融合或原生梯度支持。

## 链接 {#linking}

`link.rs` 驱动树内 LLD 包装器（`verum_llvm_sys::lld`），并为每个平台定义**无 libc（no-libc）**链接配置。所要求的生成 AOT 运行时边界为：

- **Linux**：`lld`（ELF 风格）。无 libc、无 libm、无 libpthread——运行时操作必须使用直接系统调用。
- **macOS**：`lld`（Mach-O 风格），仅链接 Apple 受支持的系统边界 `libSystem.B.dylib`。
- **Windows**：`lld-link`，仅链接 `ntdll.dll` + `kernel32.dll`——无 MSVC CRT，无 UCRT。
- **FreeBSD**：`lld`（ELF 风格），使用直接系统调用。
- **交叉编译**：每项平台相关的代码生成决策均通过 `target_triple.rs` 读取**目标**三元组，绝不读取宿主机的 `#[cfg(target_os)]`——请参阅[无 libc 架构](/zh/docs/architecture/no-libc-architecture)了解这保证了什么以及哪些事项仍未解决。`verum` **不**打包 sysroot 或交叉链接器；最终链接需要单独安装目标平台自身的工具链。

编译器驱动回退路径目前尚未默认启用完整的无 libc 配置。部分生成的运行时操作也仍保留了 libc 调用。请对最终的 AOT 可执行文件进行审计；存在 `NoLibcConfig` 并不证明每次链接都符合规范。宿主机 CLI / 解释器在其各自独立的干净目标兼容性要求下可以使用 libc。

LTO 选项：
- `thin`（默认）：速度快，内联效果良好。
- `full`：速度较慢，提供最大化的跨模块优化。

完整的规则集以及各平台的链接审计流程（`readelf` / `otool` / `dumpbin`），请参阅 **[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**。

## 调试信息 {#debug-information}

- Linux / macOS 上使用 **DWARF**。
- Windows 上使用 **PDB**。
- 源码级调试：变量、类型、表达式。
- **CBGR 头部感知**：调试器可以美观地打印代际与纪元信息。

## 产物布局 {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (已编译的原生可执行文件)
├── release/
│   └── <name>         (经过优化的原生可执行文件)
└── cog-vbca/
    └── <name>.vbca    (来自 `verum cog precompile` 的预编译 cog 归档)
```

文本形式的 VBC 反汇编（`<input>.vbc.txt`）需要通过 `verum build --emit-vbc` 显式启用，而不会在每次构建时无条件生成。预编译 cog 归档（`.vbca`）打包了 VBC 字节码和元数据，以便跨模块复用。

## 另请参阅 {#see-also}

- **[内建函数与 ABI 契约](/zh/docs/architecture/intrinsic-and-abi-contracts)** — VBC 内建函数分发权威、零 C 垫片降级与 ABI 契约。
- **[VBC 字节码](/zh/docs/architecture/vbc-bytecode)** — 代码生成的输入。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** — 各后端何时运行。
- **[无 libc 架构](/zh/docs/architecture/no-libc-architecture)** — AOT 操作系统边界与链接审计。
- **[语言 → FFI](/zh/docs/language/ffi)** — 面向用户的 FFI 边界。
