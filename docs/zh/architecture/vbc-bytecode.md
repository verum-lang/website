---
sidebar_position: 3
title: VBC 字节码
description: "Verum 文档：VBC 字节码。"
locale: "zh"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/zh/docs/architecture/vbc-bytecode"
---

# VBC — Verum 字节码 {#vbc-verum-bytecode}

VBC（Verum 字节码）是 Verum 的统一中间表示。每个程序都会降级（lower）为
VBC；随后，既可以由解释器直接执行（Tier 0），也可以由 AOT 后端降级为 LLVM IR
（Tier 1）。同一模块格式还承载经由 MLIR 降级至 PTX / HSACO / SPIR-V / Metal
的 GPU 内核。

## 快速开始 {#quick-start}

通过 Tier 0（`verum run --interp`）运行一个紧凑的循环与分支内核，或使用 `verum build --emit-vbc` 检查其降级后的寄存器字节码：

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## 设计目标 {#design-goals}

1. **单一 IR** — VBC 既是字节码，也是降级目标；主编译管线中没有独立的 MIR。
2. **强类型** — 每个值和寄存器都带有可供校验器检查的类型。
3. **感知 CBGR** — 代际 / 纪元 / 能力检查均为显式操作码（`Ref`、`Deref`、
   `ChkRef`、`RefChecked`、`RefUnsafe`、`DropRef`），因此层级决策能够一路
   保留至后端。
4. **感知立方类型（Cubical-aware）** — 路径类型与传输（transport）具有专属
   操作码，代码生成器会在 release 构建中将其擦除为恒等操作。
5. **可移植** — 支持序列化分发（编译后的 `.vbca` 归档文件包含 VBC、元数据
   以及可选的证明证书）。

## 实践中的 VBC 检查 {#inspecting-vbc}

| 目标 | 命令 | 说明 |
|---|---|---|
| 直接在 Tier 0 VBC 解释器上执行 | `verum run --interp src/main.vr` | 跳过 LLVM 代码生成，实现亚秒级编辑-运行循环 |
| 检查编译器的 VBC 格式版本与归档兼容性 | `verum vbc-version <ARCHIVE>` | 打印 `.vbca` 归档文件的 VBC Schema / 格式版本 |
| 测量分阶段编译耗时（包括 VBC 降级） | `verum build --timings` | 细分词法语法解析、类型检查、VBC 降级与 LLVM 代码生成耗时 |
| 检查 CBGR 引用层级提升决策 | `verum analyze --escape` | 显示哪些 `&T` 引用从 `Ref` 提升为 `RefChecked` |

## 操作码映射 {#opcode-map}

VBC 声明了 **249 个主操作码**和分布在 **20 张扩展表**中的 **973 个子操作码**（`crates/verum_vbc/src/instruction.rs`）。
这些数字包含预留项。

主操作码表中的字节 `0x82` 已保留。不能仅凭缓存槽位来确定要调用的函数。

| 范围           | 类别                        | 代表性操作码 |
|----------------|-----------------------------|--------------|
| 0x00 – 0x0F    | 加载 / 移动 / 转换          | `Mov`、`LoadK`、`LoadI`、`LoadF`、`LoadTrue`、`LoadSmallI`、`Nop`、`CvtIF`、`CvtFI`、`CvtIC` |
| 0x10 – 0x1F    | 整数算术与扩展              | `AddI`、`SubI`、`MulI`、`DivI`、`ModI`、`NegI`、`AbsI`、`PowI`、`Inc`、`Dec`、`CvtToI`、`UDivI`、`UModI`、`Extended` (0x1F) |
| 0x20 – 0x2F    | 浮点算术与扩展              | `AddF`、`SubF`、`MulF`、`DivF`、`NegF`、`PowF`、`MathExtended` (0x29)、`SimdExtended` (0x2A)、`CharExtended` (0x2B) |
| 0x30 – 0x3F    | 位运算 + 泛型算术           | `Band`、`Bor`、`Bxor`、`Bnot`、`Shl`、`Shr`、`Ushr`、`AddG`、`SubG`、`MulG`、`DivG` |
| 0x40 – 0x4F    | 比较                        | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`、`EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`、`EqG`、`CmpG`、`EqRef`、`CmpExtended` (0x4F) |
| 0x50 – 0x5F    | 控制流                      | `Jmp`、`JmpIf`、`JmpNot`、`JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`、`Ret`、`RetV`、`Call`、`TailCall`、`CallM`、`CallClosure`、`CallR` |
| 0x60 – 0x6F    | 对象 / 集合                 | `New`、`NewG`、`GetF`、`SetF`、`GetE`、`SetE`、`Len`、`NewArray`、`NewList`、`ListPush`、`ListPop`、`NewMap`、`MapGet`、`MapSet`、`MapContains`、`Clone` |
| **0x70 – 0x77**| **CBGR（基于能力与代际的引用）** | **`Ref`、`RefMut`、`Deref`、`DerefMut`、`ChkRef`、`RefChecked`、`RefUnsafe`、`DropRef`** |
| 0x78 – 0x7F    | CBGR / 文本 / 类型化引用    | `CbgrExtended` (0x78)、`TextExtended` (0x79)、`RefLocal` (0x7A)、`RefObj` (0x7B)、`RefCheckedMut` (0x7C)、`RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | 泛型分派                    | `CallG`、`CallV`、`MakeVariant`、`SetVariantData`、`GetVariantData`、`GetTag`、`NewClosure`、`GetVariantDataRef`、`TypeOf`、`MakePi`、`MakeSigma`、`MakeWitness` |
| 0x90 – 0x9F    | 模式匹配与逻辑              | `IsVar`、`AsVar`、`Unpack`、`Pack`、`Switch`、`MatchGuard`、`And`、`Or`、`Xor`、`Not`、`IsType` |
| 0xA0 – 0xAF    | 异步 / 结构化并发           | `Spawn`、`Await`、`Yield`、`Select`、`Join`、`FutureReady`、`FutureGet`、`AsyncNext`、`NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`、`AsyncYield` |
| 0xB0 – 0xBF    | 上下文 / 能力 / 元编程      | `CtxGet`、`CtxProvide`、`CtxEnd`、`PushContext`、`PopContext`、`Attenuate`、`HasCapability`、`RequireCapability`、`MetaEval`、`MetaQuote`、`MetaSplice`、`MetaReflect`、`FfiExtended` (0xBC)、`ArithExtended` (0xBD)、`LogExtended` (0xBE)、`MemExtended` (0xBF) |
| 0xC0 – 0xCF    | 迭代 / 文本 / 集合          | `IterNew`、`IterNext`、`GenCreate`、`GenNext`、`GenHasNext`、`ToString`、`Concat`、`NewSet`、`SetInsert`、`SetContains`、`SetRemove`、`CharToStr`、`NewRange`、`NewDeque`、`Push`、`Pop` |
| 0xD0 – 0xDF    | 异常 / 契约 / 立方类型 / 通道 | `Throw`、`TryBegin`、`TryEnd`、`GetException`、`Spec`、`Guard`、`Assert`、`Panic`、`Unreachable`、`DebugPrint`、`Requires`、`Ensures`、`Invariant`、`NewChannel`、**`CubicalExtended` (0xDE)**、`DebugDF` (0xDF) |
| 0xE0 – 0xEF    | 系统调用 / 原子操作 / 自动微分 | `SyscallLinux`、`Mmap`、`Munmap`、`AtomicLoad`、`AtomicStore`、`AtomicCas`、`AtomicFence`、`IoSubmit`、`IoPoll`、`TlsGet`、`TlsSet`、`GradBegin`、`GradEnd`、`GradCheckpoint`、`GradAccumulate`、`GradStop` |
| 0xF0 – 0xF3    | 系统 / 时间 / Mach / 同步   | `TimeExtended` (0xF0)、`SysExtended` (0xF1)、`MachExtended` (0xF2)、`SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / 张量 / 机器学习       | `GpuExtended` (0xF8)、`GpuSync` (0xF9)、`GpuMemcpy` (0xFA)、`GpuAlloc` (0xFB)、`TensorExtended` (0xFC)、`MlExtended` (0xFD) |

操作码槽位 `0xF4–0xF7` 和 `0xFE–0xFF` 尚未分配。原有的顶层张量操作码已统一
合并到 `TensorExtended`（`0xFC`）中，从而腾出 `0xF0–0xF3` 用于平台时间、
操作系统/运行时、Mach 虚拟内存及同步扩展。

### 扩展操作码表 {#extended-opcode-tables}

主前缀操作码会分派到第二字节的子操作码表：

- **`TimeExtended` (0xF0)** — 单调时钟、实时时钟、原始单调时钟、线程/进程
  CPU 时钟、纳秒/毫秒级休眠以及 `Rdtscp`（`TimeSubOpcode`，8 条操作）。
- **`SysExtended` (0xF1)** — PID/TID、`Mmap`/`Munmap`/`Madvise`、熵源与 RNG、
  Linux 信号监听、执行层级查询、回溯栈帧、环境变量/argv、上下文槽位操作
  以及 I/O 就绪等待（`SysSubOpcode`，32 条操作）。
- **`MachExtended` (0xF2)** — Darwin Mach VM（`VmAllocate`、`VmDeallocate`、
  `VmProtect`）、Mach 信号量、错误字符串以及 `SleepUntil`（`MachSubOpcode`，
  9 条操作）。
- **`SyncExtended` (0xF3)** — futex 等待/唤醒、自旋锁、park/unpark、
  waitgroup、原子读-改-写（RMW）、线程/编译器屏障以及 TLS 槽位访问
  （`SyncSubOpcode`，23 条操作）。
- **`TensorExtended` (0xFC)** — 统一张量指令命名空间，由
  `TensorSubOpcode`（152 条操作：矩阵乘法、批量矩阵乘法、卷积、einsum、
  softmax、层归一化、批归一化、归约、索引、正则/几何辅助）及溢出表
  `TensorExtSubOpcode`（17 条操作：`RmsNorm`、`FlashAttention`、`Fft`、
  `Scatter`、连续视图、权限钩子）共同支撑。
- **`GpuExtended` (0xF8)** — 内核启动、同步、内存拷贝、流与事件管理、设备
  内存分配（`GpuSubOpcode`，97 条操作）。
- **`CubicalExtended` (0xDE)** — 路径 / 区间 / 单价性（univalence）
  （`CubicalSubOpcode`，19 条操作）：`PathRefl`、`PathLambda`、`PathApp`、
  `PathSym`、`PathTrans`、`PathAp`、`Transport`、`Hcomp`、`IntervalI0`、
  `IntervalI1`、`IntervalMeet`、`IntervalJoin`、`IntervalRev`、`Ua`、`UaInv`、
  `EquivFwd`、`EquivBwd`、`GlueEmpty`、`Unglue`。
- **`SimdExtended` (0x2A)** — 67 条 SIMD 操作，包括 `VecSplat`、`VecLoad`、
  `VecAdd`、`VecFma`、`VecShuffle`、`VecReduce`、gather / scatter。变体数量
  由针对 `SimdSubOpcode::ALL` 的 `simd_meta_count_pinned_at_sixty_seven`
  回归测试固定。
- **`MathExtended` (0x29)**、**`LogExtended` (0xBE)**、**`FfiExtended` (0xBC)**、
  **`MemExtended` (0xBF)**、**`ArithExtended` (0xBD)**、**`CharExtended` (0x2B)**、
  **`TextExtended` (0x79)**、**`CbgrExtended` (0x78)**、**`CmpExtended` (0x4F)**、
  **`MlExtended` (0xFD)** — 各类别的专属扩展。
- **`Extended` (0x1F)** — 通用扩展字节，用于不归属于任何单一类别命名空间的
  一等指令（`ExtendedSubOpcode`，109 条操作）。线格式为
  `[0x1F] [sub_op:u8] [operands...]`。子操作码 `0x00` 保留作为前向兼容锚点；
  编码器不会发出该子操作码，而解码器会将其作为空操作（no-op）接收。

#### 扩展操作数长度前缀 {#extended-operand-length-prefix}

带长度前缀的指令家族包括算术、FFI、内存、CBGR、张量和 GPU 操作。其字节线
布局为：

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

字节计数使结构解码器即使只需复制载荷，也能准确定位下一条指令。通用
`Extended` 操作码则采用不同格式，由其子操作码直接决定操作数结构。

在执行时，每个寄存器、整数和浮点操作数都必须位于当前函数范围内。被截断的
操作数会在其起始程序计数器位置触发 `InvalidBytecode`，即便模块中紧随其后
还有另一个函数也是如此。

### 切片操作码（`CbgrExtended` 0x00–0x0A） {#slice-opcodes-cbgrextended-0x00-0x0a}

VBC 中的切片是 `FatRef` 值，在 `reserved` 字段中携带 `(ptr, len, elem_size)`
元数据（`0 = NaN-boxed Value`，`1/2/4/8 = 原始整数步长`，
`0x84/0x88 = 紧凑浮点数`）。对应的子操作码如下：

| 子操作码            | 编码  | 格式                                     | 说明 |
|--------------------|-------|------------------------------------------|------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | 数组/列表的子引用；从源 ObjectHeader 推断步长。 |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | 结构体内部引用。 |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | 数组元素引用。 |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Trait 对象胖指针。 |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | 提取原始指针。 |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | 从 FatRef 读取 `metadata`。 |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | 步长感知（遵循 `reserved`）。 |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | 同上，但无边界检查。 |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | 步长感知的子切片。 |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | 两个 FatRef：`[0..mid)` / `[mid..len)`。 |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | 从原始指针构建具有指定元素步长（1、2、4 或 8 字节）的 FatRef。 |

`TextSubOpcode::AsBytes`（`0x34`，位于 `TextExtended` 0x79 下）是
`text.as_bytes()` 的分派目标，无论该值是 NaN 装箱的小字符串还是堆分配的
`Text`。它会具体化一个 `elem_size = 1` 的字节切片 `FatRef`，将小字符串的
六个内联字节复制到新的堆缓冲区中，从而使返回的引用拥有稳定地址。

最大的表依次为 `TensorSubOpcode` (152)、`ExtendedSubOpcode` (109)、
`GpuSubOpcode` (97)、`MathSubOpcode` (84)、`MlSubOpcode` (70)、
`MemSubOpcode` (67)、`SimdSubOpcode` (67)、`ArithSubOpcode` (64) 以及
`CbgrSubOpcode` (60)。

## 模块格式 {#module-format}

VBC 模块采用自描述布局：

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

模块字节码支持 LZ4 和 Zstd 压缩。加载时会构建解码后的表与字节码；该格式不
承诺零拷贝反序列化。

### 归档兼容性与字段可见性 {#archive-compatibility-and-field-visibility}

当前的 VBC 二进制模块格式版本为 **`2.157`**
（`crates/verum_vbc/src/format.rs` 中的 `VERSION_MAJOR = 2`、
`VERSION_MINOR = 157`）。外层的 `.vbca` 归档容器带有独立版本 **`1.2`**
（`crates/verum_vbc/src/archive.rs` 中的 `ARCHIVE_VERSION_MAJOR = 1`、
`ARCHIVE_VERSION_MINOR = 2`），增加了带可逆字节预测器增量游程的压缩共享
常量/类型字节范围页（`ArchiveFlags::SHARED_BASE`，通过
`crates/verum_vbc/src/archive/compact.rs` 解码），使归档内的模块能够复用
公共表前缀，而无需重复存储相同字节。

编译器元数据附属文件（sidecar）采用分片、按需加载的 **`VRMETA2`** 格式
（`b"VRMETA2\0"`，schema **v51**，即
`crates/verum_types/src/core_metadata.rs` 和 `core_metadata_index.rs` 中的
`CORE_METADATA_VERSION = 51`）。64 字节的头部暴露一个 O(1) 的 BLAKE3 内容
哈希，其后是一个经过 zstd 压缩的元数据目录以及按模块划分的 zstd 分片；这些
分片会依据各自的分片 BLAKE3 摘要进行校验，并在首次访问时延迟解码。如果
元数据缓存的 schema 版本与消费端编译器不匹配，将会被拒绝，必须从源码重新
生成。

字符串偏移量 0 始终标识空字符串。非空名称具有互异的偏移量；模块头部通过
`module_name_offset` 标识其名称。字符串条目具有唯一且连续的字节偏移量。
加载时会拒绝缺少空字符串条目、存在重复字符串或偏移量不一致的表，而不会猜测
偏移量原本打算命名哪个声明。请使用当前工具链从源码重新构建受影响的归档；
仅修改版本头无法修复含糊的标识。

自 VBC 2.25 起，字段描述符携带完整的声明可见性，包括对 cog 或模块作用域的
限制。早于 VBC 2.25 的模块在解码时不具备此声明策略；由于旧版粗粒度可见性
标志无法重建该策略，缺失的策略将保持未知。因此，通过格式兼容性检查并不
等同于确立了编译器所需的字段访问策略。

如果编译器报告归档或声明的可见性未知，并要求重新构建声明所在的 cog，请使用
当前工具链通过
[`verum cog precompile`](/zh/docs/reference/cli-commands#verum-cog-precompile)
从源码重新构建该 cog。重新构建会在新归档中保留源码声明的策略；修改归档的
版本头并不能补齐缺失的元数据。

### 可调用声明与环境 {#callable-declarations-and-environments}

源码元数据区分可调用需求 `F: fn(A) -> B` 与精确类型等式
`where F = fn(A) -> B`。可调用需求用于检查实参是否满足声明的调用契约，而
不会用该签名替换实参自身的身份。VBC 在保留的函数、类型与实现声明中维持了
这一区分（在 VBC 2.64 中引入，并在 2.155 中延续）。无法确立这一区分的
旧载体将被拒绝；不相关且无歧义的声明则无需这种较新的源码表示。

闭包的创建会携带其声明的捕获类型、词法类型实参以及显式的环境所有权契约（在
VBC 2.63 中添加）。仅靠函数签名无法确定谁拥有其捕获变量。解释器通过共享的
类型化拷贝事务复制不可变捕获变量，并在可调用对象副本之间保留由此产生的环境；
最终所有者负责销毁其捕获变量。缺失、不一致或不受支持的证据将导致拒绝。有关
原生捕获与可变捕获边界，请参阅
[闭包](/zh/docs/language/functions#closures)。

### 作用域化的多态函数类型 {#scoped-polymorphic-function-types}

Rank-2 类型参数具有显式的词法作用域。在引入 `N` 个参数的绑定器下，小于
`N` 的 ID 引用局部参数；ID `N + k` 引用外层作用域的参数 `k`。嵌套绑定器
适用相同规则。替换操作会保留局部量化的参数，并在跨越绑定器时移动自由参数，
从而保证外层类型无法捕获局部参数。

自 VBC 2.35 起，类型标签 `0x0C` 在模块签名和指令操作数中均编码了此表示。
早期的 rank-2 标签——模块表中的 `0x09` 与指令中的 `0x08`——会被拒绝，因为
它们无法区分这些作用域。修改头部无法弥补缺失的区分信息：请使用匹配的编译器
从源码重新构建该 cog 与标准库产物。其他受支持的旧版类型编码保留其原有语义。

JSON 类型载体使用 `ScopedRank2Function`；旧名称 `Rank2Function` 会被拒绝。
未版本化的二进制 serde 编码无法区分这两种语义，因此对 rank-2 类型予以拒绝。
二进制工具必须使用版本化的 VBC 编解码器。源码使用（source-use）签名封印
同样采用该规范类型编码与专用哈希域；早期封印无法授权变更后的作用域语义。

### 源码函数体存在性 {#source-body-presence}

自 VBC 2.24 起，函数描述符使用标志位 3 来记录源码声明是否带有函数体。空块
算作有函数体；前向声明则不算。合成描述符以及来自旧格式版本的模块无法确立
这一事实。读取器不会仅凭字节码非空就推断它存在函数体：前向声明中也可能包含
生成出来的返回指令。

归档加载会为数值方法选择保留此信息。它仅用于标识已声明的源码函数体，并不
确立其返回存储方式、所有权行为或正确性。请参阅
[数值方法分派](/zh/docs/stdlib/base#method-dispatch-surface)。

## 模块加载信任边界 {#module-load-trust-boundary}

加载 `.vbc` 模块会跨越一个信任边界：字节可能来自本进程自身的编译器（可信），
也可能来自磁盘、网络或共享 cog 归档（不可信）。运行时暴露了**两个加载层级**，
使每个调用点都能显式声明其信任假设。

### 宽松加载（可信来源） {#lenient-load-trusted-source}

宽松层级仅执行结构解码加上 V-LLSI 的“是否可解释？”标志检查，不做其他处理。
当字节码直接来自当前正在运行的编译器时使用该层级——例如，在 `verum run`
于进程内构建程序并将刚生成的字节码直接交给解释器执行时。对来源本就可信的
字节码运行校验器只是多余开销。

### 校验加载（不可信来源） {#validated-load-untrusted-source}

校验层级在允许模块执行前会运行四遍检查：

1. **结构解码** — 与宽松层级相同。
2. **内容哈希校验。** 头部携带一个覆盖头部之后所有字节的 BLAKE3 指纹。
   加载时运行时会重新计算该指纹，若不匹配则拒绝。这可以捕获磁盘产物上的
   单比特篡改。由于该哈希覆盖原始在线（on-wire）字节，此检查在**解压缩
   之前**运行——无需先支付解压成本即可捕获篡改。
3. **依赖哈希校验。** cog 分发依赖图的独立指纹（对拼接后的依赖哈希求取的
   BLAKE3）。使构建缓存、可重现性检查器或 cog 解析器能够在 `O(1)` 时间内
   比较两个模块的依赖树，而无需遍历完整的依赖表。
4. **逐条指令字节码校验。** 遍历每个函数的字节码并拒绝以下情况：
   - `Call` / `TailCall` / `CallG` / `NewClosure` 中越界的函数引用。
   - **调用参数个数不匹配** — 每个调用点的实参数量必须与目标函数声明的
     形参数量一致。
   - 超出函数声明的寄存器文件大小的寄存器引用。
   - 落到函数字节码区域之外，或落入另一条指令操作数流中间的分支偏移量
     （`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` / `Switch` / `TryBegin`）。
   - 越界的常量池、字符串表或类型表引用。
   - 流中间的解码器故障（函数的字节码字节数不足以容纳所编码的指令序列）。

当校验器发现多处缺陷时，诊断信息会以编号列表形式呈现——提供完整的取证细节，
而非仅给出计数摘要。

只要字节码来自当前进程编译器之外的任何位置，都应使用校验层级：从磁盘加载的
归档、从 cog 注册表拉取的模块、通过命令行传入的文件、网络加载的字节码或通过
IPC 共享的模块。其开销为总字节数的 `O(N)`（哈希）加上指令数的 `O(M)`，
仅在加载时支付一次。执行期还会对照当前活动函数检查每个操作数。

### 编码层防御 {#encoding-layer-defenses}

上述四遍校验加载作用于已解码的字节。更深一层的防御位于字节解码器和归档
读取器本身：

#### 全宽变长整数 {#full-width-variable-length-integers}

一个无符号 VBC 整数最多使用十个字节。前九个字节各自贡献七个有效载荷位。
如果存在第十个字节，其唯一合法的值为 `0x00` 和 `0x01`。更大的载荷将超过
64 位，而设置延续位则需要第十一个字节。九个 `0xff` 字节后跟 `0x01` 编码
`u64::MAX`。当指令要求 ZigZag 有符号整数时，相同的字节序列编码
`i64::MIN`。

归档读取器与解释器均强制执行此宽度规则。较短的值仍可拥有更长的编码（例如
`00` 和 `80 00` 均解码为零）。需要唯一字节表示的系统应使用编码器的最短形式。

#### 恶意大小分配防护 {#hostile-size-allocation-guards}

根据字节码操作数构造分配 `Layout` 的解释器分派处理器（`ffi_extended.rs`
中的 `CbgrAlloc`；`gpu.rs` 中的 `GpuAlloc`、`MallocManaged`、
`GpuMemAlloc`、`Free`）能够处理接近 `isize::MAX` 的恶意大小，而不会
panic 或静默降级为更小的布局：

- **分配路径**在布局构造失败时返回空指针（标准的分配失败契约）。
- **释放路径**拒绝使用不匹配的布局调用 `dealloc`，若布局重建失败则安全回退。

#### 归档内存放大边界 {#archive-memory-amplification-bounds}

磁盘上编译后的 `.vbca` 归档是一个由模块条目组成的目录；头部携带
`module_count`，每个索引条目声明 `name_len`、`dep_count` 和 `data_size`。
若无上限约束，攻击者控制的尺寸可能在读取载荷之前，就把一个 32 字节的恶意
头部放大成数 TB 的分配请求。

[`verum cog precompile`](/zh/docs/reference/cli-commands#verum-cog-precompile)
生成编译后的 `.vbca` 归档。
[`verum package publish`](/zh/docs/tooling/cog-packages#source-archive)
则使用另一种独立的发布格式发送压缩源码 tar 包。

反序列化器在**任何分配发生之前**即强制执行架构上限
（`crates/verum_vbc/src/archive.rs`）：

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — 超过此模块数量的归档（包括
  声称 `u32::MAX` 的头部）将在头部关口被拒绝。
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — 模块名称为点分路径；16 KB
  大约可容纳 1 000 个分段。
- **`MAX_DEPS_PER_MODULE     = 4 096`** — 拒绝不合理的单模块依赖数量。
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — 拒绝超过 1 GB 的单模块字节码。

每条拒绝错误都会明确指出违规字段，以便立即排查。

#### 模块表内存放大边界 {#module-table-memory-amplification-bounds}

单模块反序列化器在下一层级强制执行同类防御
（`crates/verum_vbc/src/deserialize.rs`）：模块头部声明四个 `*_count`
字段——`type_table_count`、`function_table_count`、`constant_pool_count`
和 `specialization_table_count`——在分配任何表缓冲区之前，每项上限均为
**`1 048 576`**（`MAX_*_ENTRIES = 1 << 20`）。违规将返回带类型的
`TableTooLarge { field, count, max }` 错误。

#### 描述符级内存放大边界 {#descriptor-level-memory-amplification-bounds}

每个类型、函数和特化描述符都携带 varint 编码的计数，这些计数在分配任何
逐描述符集合之前都会受到上限约束：

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — 与前端递归上限保持一致。
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

嵌套的逐参数、逐变体和逐类型引用计数具有更严格的边界：

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — 类型参数上的协议约束
  （`fn f<T: P + Q>`）。
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — 逐变体的结构体字段
  （`Some { a, b, c }`）。
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — 泛型实例化参数个数
  （`MyType<Int, Text, …>`）。
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — 函数类型签名参数数量。
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — 函数类型上下文列表
  （`using [Logger, Database, …]`）。

#### 字节码段边界 {#bytecode-section-bounds}

压缩的字节码段会在分配解压缓冲区之前对 `uncompressed_size` 施加限制：

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — 在预留解压缓冲区之前
  拒绝虚高的长度头。

入口处会拒绝零大小的字节码段，且段偏移量算术全程使用受检加法
（checked addition）。

### 实现接口（Rust） {#implementation-surface-rust}

信任边界在 `verum_vbc` crate 上以宽松/校验成对函数暴露
（`deserialize_module` / `deserialize_module_validated` 与
`Interpreter::try_new` / `try_new_validated`），而
`VbcArchive::load_module` 会无条件调用
`deserialize_archive_member_validated`。校验失败表现为
`InterpreterError::ValidationFailed { module_name, reason }`，其中
`reason` 携带格式化后的缺陷列表。

### 代码生成期校验 {#codegen-time-validation}

除加载期校验外，代码生成管线在将每个新构建的模块返回给调用方之前，也会对
其运行同一套结构校验器。该开关为 `CodegenConfig.validate`，默认值为
`true`，以确保生产构建始终拥有这道安全网：

| 字段 | 默认值 | 作用 |
|------|--------|------|
| `validate` | `true` | 在 `build_module()` 根据累积的代码生成状态构造出最终的 `VbcModule` 之后，`finalize_module` 会调用 `validate::validate_module(&module)`（严格模式）。校验器失败会表现为 `CodegenError::internal`，并在消息中嵌入模块名称和底层诊断信息。 |

仅当调用方已在上游完成校验时（例如复用先前已校验模块的增量重建），才可通过
`config.validate = false` 关闭该开关。校验器的运行时间复杂度为
`O(module-size)`。

## 解释器 {#interpreter}

字节码解释器（`verum_vbc::interpreter`）通过一张拆分在
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` 下的
**89 个处理器文件**（包括 `mod.rs` 在内的 75 个顶层文件，加上分布在
`arith_extended/`、`extended/`、`memory_collections/`、`scalar_leaf/` 与
`scalar_run/` 下的 14 个嵌套文件）中的分派表进行指令分派，按类别分组如下：

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / 层级检查以及
  `CbgrExtended`（`0x78`）。
- `cubical.rs` — `0xDE` 子操作（在 AOT 代码生成阶段擦除；在解释器 /
  REPL 中直接执行）。
- `time_extended.rs`、`sys_extended.rs`、`mach_extended.rs`、
  `sync_extended.rs` — `0xF0–0xF3` 计时、操作系统/运行时、Mach 虚拟内存
  与同步子操作码。
- `tensor_extended.rs` — `0xFC` 统一张量子操作码（`TensorSubOpcode` 和
  `TensorExtSubOpcode`）。
- `ml_extended.rs` — `0xFD` 机器学习子操作码。
- `gpu.rs` — `0xF8–0xFB` GPU 分派（在解释器中通过 CPU 模拟器执行）。
- `method_dispatch.rs` + `object_dispatch.rs` — 协议与对象方法解析。
- `async_nursery.rs` + `async_runtime.rs` — `0xA0–0xAF` 结构化并发。
- `context.rs` + `ctx_runtime.rs` — `0xB0–0xB7` 能力与上下文栈。
- `meta.rs` — `0xB8–0xBB` 编译期反射与引用（quoting）。
- 其余按类别划分的处理器涵盖整数/浮点/泛型算术、位运算、比较、控制流、
  调用、类型化拷贝/保留（retain）、集合（`list_storage.rs`、
  `deque_storage.rs`、`text_storage.rs`）、迭代器、生成器、异常、
  文件/网络/进程/stdio/env/path 运行时桥接以及 SIMD。

执行状态保存在 `interpreter::state` 中——包含寄存器文件、调用栈、CBGR 堆
以及上下文栈。

## AOT 降级 {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` 遍历 VBC 并发出等效的 LLVM IR。层级
感知的 CBGR 降级根据引用的操作码（`Ref` 与 `RefChecked` 与 `RefUnsafe`）
将 `verum_vbc::types::CbgrTier`（`Tier0` / `Tier1` / `Tier2`）映射为
`RefTier`（`Tier0` / `Tier1` / `Tier2`）。立方类型操作码则降级为恒等 /
透传（证明擦除）。

在确立物理存储之前，数组调用绑定会保留泛型元素访问。LLVM 降级从选定的
可执行生产者推导该存储方式，而非依据声明的数组形状或源码体标志。其有界
分析会区分列表结果与紧凑结果，并拒绝不受支持的参数或控制流情形；请参阅
[数组调用结果的存储](/zh/docs/architecture/codegen#storage-of-array-call-results)。

## GPU 降级 {#gpu-lowering}

`@device(gpu)` 函数通过 `verum_codegen::mlir` 而非 LLVM 进行路由——诸如
`BatchMatmul`、`Conv` 和 `FlashAttention` 等 `TensorExtended`（`0xFC`）
操作会依次降级为 `verum.tensor` → `linalg` → `gpu` 方言 → PTX / HSACO /
SPIR-V / Metal。请参阅
**[代码生成 → MLIR 后端](/zh/docs/architecture/codegen#mlir-backend)**。

## 携带证明的代码 {#proof-carrying-code}

当设置了 `@verify(certified)` 时，VBC 会包含证明证书：

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

下游消费者既可以信任证书并跳过验证，也可以通过 `verum_proof` 离线重新
检查证明，或者重新运行一次求解器进行再验证。

## 检查与导出 {#inspection}

在构建过程中生成人类可读的 VBC 转储：

```bash
verum build --emit-vbc
```

转储文件会作为 `<input>.vbc.txt`（`input.with_extension("vbc.txt")`）
写入输入文件旁。如需按阶段细分耗时，请添加 `--timings`。

## 另请参阅 {#see-also}

- **[编译管线](/zh/docs/architecture/compilation-pipeline)**
  — VBC 在第 5 阶段生成。
- **[代码生成](/zh/docs/architecture/codegen)** — VBC → LLVM / MLIR。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** — Tier 0
  解释执行 vs Tier 1 AOT。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — 详细了解 0x70–0x77（以及类型化引用 0x7A–0x7D）操作码。
