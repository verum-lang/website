---
sidebar_position: 3
title: VBC 字节码
description: "Verum 文档：VBC 字节码。"
locale: "zh"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "8813b61fba8d7d01"
slug: "/zh/docs/architecture/vbc-bytecode"
---

# VBC — Verum 字节码 {#vbc-verum-bytecode}

VBC（Verum 字节码）是 Verum 的统一中间表示。每个程序都会降级为 VBC；随后，解释器直接执行它（Tier 0），或由 AOT 后端将其降级为 LLVM IR（Tier 1）。同一模块格式还承载经由 MLIR 降级为 PTX / HSACO / SPIR-V / Metal 的 GPU 内核。

## 设计目标 {#design-goals}

1. **单一 IR** — VBC 既是字节码也是降级目标；主流水线中没有单独的 MIR。
2. **强类型** — 每个值和寄存器都带有验证器可检查的类型。
3. **CBGR 感知** — 代际 / 纪元 / 能力检查均为显式操作码（`Ref`、`Deref`、`ChkRef`、`RefChecked`、`RefUnsafe`、`DropRef`），因此层级决策能够一路保留到后端（CBGR：基于能力与代际的引用）。
4. **立方感知** — 路径类型与传输拥有专门的操作码，代码生成阶段在 release 构建中会将其擦除为恒等操作。
5. **可移植** — 可序列化以便分发（已编译的 `.vbca` 归档文件携带 VBC + 元数据 + 可选的证明证书）。

## 操作码映射 {#opcode-map}

VBC 指令集包含大约 350 个主操作码，外加多个用于算术、张量运算、立方原语和 CBGR 层级降级的扩展操作码表。

| 范围 | 指令族 | 代表性操作码 |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F | 加载 / 移动 / 转换 | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F | 整数算术 | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI` |
| 0x20 – 0x2F | 浮点算术与扩展 | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F | 位运算与泛型算术 | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F | 比较 | `EqI`/`NeI`/`Lt`/`Le`/`Gt`/`Ge`（整数 + 浮点）, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F | 控制流 | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F | 对象 / 集合 | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR 引用** | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F | CBGR / 文本扩展 | `CbgrExtended` (0x78), `TextExtended` (0x79) |
| 0x80 – 0x8F | 泛型分派 | `CallG`, `CallV`, `CallC`, `SizeOfG`, `AlignOfG`, `Instantiate`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf` |
| 0x90 – 0x9F | 模式匹配与逻辑 | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not` |
| 0xA0 – 0xAF | 异步 / 结构化并发 | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error` |
| 0xB0 – 0xBF | 上下文 / 能力 / 元编程 | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF | 迭代 / 文本 / 集合 | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF | 异常 / 契约 / 立方 / 通道 | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF | 系统调用 / 原子操作 / 自动微分 | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xFF | 张量 / GPU / ML | `TensorNew`, `TensorBinop`, `TensorUnop`, `TensorMatmul`, `TensorReduce`, `TensorReshape`, `TensorTranspose`, `TensorSlice`, `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD), `TensorFull` (0xFE), `TensorFromSlice` (0xFF) |

### 扩展操作码表 {#extended-opcode-tables}

有多个主操作码作为进入第二字节表的前缀：

- **`CubicalExtended` (0xDE)** — 路径 / 区间 / 单价性。`PathRefl`、`PathLambda`、`PathApp`、`PathSym`、`PathTrans`、`PathAp`、`Transport`、`Hcomp`、`IntervalMeet`、`IntervalJoin`、`IntervalRev`、`Ua`、`UaInv`、`EquivFwd`、`EquivBwd`。
- **`SimdExtended` (0x2A)** — 67 种 SIMD 操作，包括 `VecSplat`、`VecLoad`、`VecAdd`、`VecFma`、`VecShuffle`、`VecReduce`、聚集 / 分散。变体数量由针对 `SimdSubOpcode::ALL` 的 `simd_meta_count_pinned_at_sixty_seven` 漂移测试固定。
- **`TensorExtended` (0xFC)** — 注意力、softmax、层归一化、批归一化、爱因斯坦求和、卷积以及 FlashAttention 内建原语。
- **`GpuExtended` (0xF8)** — 内核启动、同步、内存拷贝、流管理、设备内存分配。
- **`MathExtended` (0x29)**、**`LogExtended` (0xBE)**、**`FfiExtended` (0xBC)**、**`MemExtended` (0xBF)**、**`ArithExtended` (0xBD)**、**`CharExtended` (0x2B)**、**`TextExtended` (0x79)**、**`CmpExtended` (0x4F)**、**`MlExtended` (0xFD)** — 按指令族划分的扩展。
- **`Extended` (0x1F)** — 用于无法归入任何指令族命名空间的一等指令的通用扩展字节。线格式为 `[0x1F] [sub_op:u8] [operands...]`。子操作码 `0x00` 保留作为前向兼容锚点；编码器不得发射它，而解码器将其作为空操作接受，从而使未来扩展能够平滑落地而不破坏旧版解释器。该字节是在一次操作码空间审计中从先前保留的操作码槽位中划分出来的。

#### 扩展操作数长度前缀 {#extended-operand-length-prefix}

带长度前缀的指令族包括算术、FFI、内存、CBGR、张量与 GPU 操作。其线格式布局为

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

字节计数使结构化解码器即使在只需复制负载数据时也能定位下一条指令。通用的 `Extended` 操作码采用不同格式，其子操作码直接决定操作数。

在执行时，每个寄存器、整数和浮点操作数都必须落在当前函数范围内。即使模块中紧接着存在另一个函数，截断的操作数也会在其起始程序计数器处引发 `InvalidBytecode`。

### 切片操作码（`CbgrExtended` 0x00–0x0A） {#slice-opcodes-cbgrextended-0x00-0x0a}

VBC 中的切片是 `FatRef` 值，在保留字段中携带 `(ptr, len, elem_size)` 元数据（`0 = NaN 装箱 Value`，`1/2/4/8 = 原始整数步长`）。对应的子操作码如下：

| 子操作码 | 编码 | 格式 | 说明 |
|--------------------|-------|------------------------------------------|-------|
| `RefSlice` | 0x00 | `dst, src, start, len` | 来自数组/列表的子引用；从源 `ObjectHeader` 推断步长。 |
| `RefInterior` | 0x01 | `dst, base, field_offset:u32` | 结构体内部引用。 |
| `RefArrayElement` | 0x02 | `dst, base, index` | 数组元素引用。 |
| `RefTrait` | 0x03 | `dst, src, vtable_id:u32` | Trait 对象胖指针。 |
| `Unslice` | 0x04 | `dst, slice_ref` | 提取原始指针。 |
| `SliceLen` | 0x05 | `dst, slice_ref` | 从 `FatRef` 中读取 `metadata`。 |
| `SliceGet` | 0x06 | `dst, slice_ref, index` | 步长感知读取（遵循 `reserved`）。 |
| `SliceGetUnchecked`| 0x07 | `dst, slice_ref, index` | 同上，无越界检查。 |
| `SliceSubslice` | 0x08 | `dst, src, start, end` | 步长感知子切片。 |
| `SliceSplitAt` | 0x09 | `dst1, dst2, src, mid` | 两个 `FatRef`：`[0..mid)` / `[mid..len)`。 |
| `RefSliceRaw` | 0x0A | `dst, ptr, len, stride:u8` | 以指定元素步长（1、2、4 或 8 字节）从原始指针构建 `FatRef`。 |

`TextSubOpcode::AsBytes`（`0x34`，位于 `TextExtended` 0x79 下）是 `text.as_bytes()` 的分派目标，无论该值是 NaN 装箱的小字符串还是堆分配的 `Text`。它物化一个 `elem_size=1` 的字节切片 `FatRef`，将小字符串的六个内联字节复制到新的堆缓冲区中，从而使返回的引用具有稳定的地址。

将主操作码表与扩展表相加：250 个主操作码加上跨 20 个扩展表的 863 个子操作码——**总计 1113 个**，统计自 `crates/verum_vbc/src/instruction.rs` 中的 `pub enum Opcode` 与二十个 `*SubOpcode` 枚举。

规模最大的表依次为 `Tensor`（149）、`Gpu`（97）、`Math`（84）、通用 `Extended` 表（71）、`Simd`（67）、`Arith`（63）、`Ml`（62）和 `Cbgr`（60）。

## 模块格式 {#module-format}

VBC 模块具有自描述布局：

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        位域
  module_name_offset: 字符串表偏移量
string_table:   唯一 UTF-8 字符串，偏移量 0 处为空字符串
type_table:     驻留类型列表
const_table:    驻留常量列表
function_table: 函数定义列表
  每个函数：
    名称、签名、局部类型、字节码、调试信息
proof_certificates:  可选 —— 用于 @verify(certified)
metadata:            模块级属性
```

模块字节码支持 LZ4 与 Zstd 压缩。加载时会构造已解码的表和字节码；该格式不承诺零拷贝反序列化。

### 归档兼容性与字段可见性 {#archive-compatibility-and-field-visibility}

当前 VBC 模块格式版本为 **2.64**。自 2.25 起，字段描述符可以携带完整的已声明可见性，包括对某个 cog 或模块作用域的限制。这是内部模块格式；外层的 `.vbca` 归档容器拥有其独立版本 **1.0**。

字符串偏移量 0 始终标识空字符串。非空名称具有互异的偏移量；模块头通过 `module_name_offset` 标识其名称。字符串条目具有唯一且连续的字节偏移量。加载时若遇到缺少空字符串条目、存在重复字符串或偏移量不一致的表，将直接拒绝，而不会猜测某个偏移量原本意图命名哪个声明。请使用当前工具链从源码重新构建受影响的归档；修改版本头无法修复含糊的标识。

VBC 2.25 之前的模块在解码时不含此声明策略。缺失的策略仍保持未知：旧版的粗粒度可见性标志无法重构出该策略。因此，通过格式兼容性检查并不确立编译器所需的字段访问策略。

如果编译器报告归档或声明可见性未知并要求重新构建声明该项的 cog，请使用当前工具链通过 [`verum cog precompile`](/zh/docs/reference/cli-commands#verum-cog-precompile) 从源码重新构建该 cog。重新构建会将源码声明的策略保留在新归档中；修改归档的版本头不会补齐缺失的元数据。

### 可调用声明与环境 {#callable-declarations-and-environments}

源码元数据将可调用需求 `F: fn(A) -> B` 与精确类型等式 `where F = fn(A) -> B` 区分开来。可调用需求检查某个实参是否满足已声明的调用契约；它不会用该签名替换该实参的身份。VBC 2.64 在保留的函数、类型和实现声明中维持这一区分。无法确立该区分的旧版载体会被拒绝；无歧义且不相关的声明则不需要这一新版源码表示。编译器元数据缓存使用 schema 11，当其 schema 与消费该缓存的编译器不匹配时必须重新生成。

闭包创建携带其声明的捕获类型、词法类型参数以及显式的环境所有权契约。VBC 2.63 将该所有权契约添加到带见证的创建指令中。仅凭函数签名本身并不确立谁拥有其捕获。解释器通过共享的类型化拷贝事务复制不可变捕获，并在可调用对象拷贝之间保留由此产生的环境；最后一个所有者销毁其捕获。缺失、不一致或不受支持的证据将触发拒绝。关于原生与可变捕获边界，请参见[闭包](/zh/docs/language/functions#closures)。

### 作用域化的多态函数类型 {#scoped-polymorphic-function-types}

二阶类型参数具有显式的词法作用域。在引入 `N` 个参数的绑定器下，小于 `N` 的 ID 指向局部参数；ID `N + k` 指向外围作用域的参数 `k`。嵌套绑定器遵循同一规则。替换操作会保留局部全称量化的参数，并在跨越绑定器时对自由参数进行位移，从而使外部类型无法捕获局部参数。

VBC 2.35 在模块签名和指令操作数中均使用类型标签 `0x0C` 表示这一形式。较早的二阶标签（模块表中的 `0x09` 与指令中的 `0x08`）已被拒绝，因为它们未区分这些作用域。修改头部无法修复缺失的区分：请使用匹配的编译器从源码重新构建 cog 与标准库产物。其他受支持的遗留类型编码保留其原有含义。

JSON 类型载体使用 `ScopedRank2Function`；旧名称 `Rank2Function` 已被拒绝。无版本的二进制 serde 编码无法区分这两种含义，因此对二阶类型予以拒绝。二进制工具必须使用带版本的 VBC 编解码器。源码使用的签名印章同样采用该规范类型编码及新的哈希域；较早的印章无法授权已变更的作用域语义。

### 源码函数体存在性 {#source-body-presence}

VBC 2.24 函数描述符使用标志位 3 记录源码声明是否包含函数体。空块计为函数体；前向声明则不计。合成描述符与较早格式版本的模块不会确立此事实。读取器不会从非空字节码中推断该事实：前向声明也可能包含一条生成的返回指令。

归档加载为数值方法选择保留此信息。它标识一个已声明的源码函数体，但并不确立其返回存储、所有权行为或正确性。参见[数值方法分派](/zh/docs/stdlib/base#method-dispatch-surface)。

## 模块加载信任边界 {#module-load-trust-boundary}

加载 `.vbc` 模块跨越了一道信任边界：字节可能来自本进程自身的编译器（可信），也可能来自磁盘、网络或共享 cog 归档（不可信）。运行时暴露了**两个加载层级**，使每个调用点都能显式声明其信任假设。

### 宽松加载（可信来源） {#lenient-load-trusted-source}

宽松层级仅执行结构解码 + V-LLSI“可解释？”标志检查，别无其他。当字节码来自当前正在运行的编译器时使用它——例如，当 `verum run` 在进程内构建程序并将刚发射的字节码直接交给解释器时。对来源已可信的字节码运行验证器只是白白浪费开销。

### 校验加载（不可信来源） {#validated-load-untrusted-source}

校验层级在允许模块执行前会运行四遍检查：

1. **结构解码** — 与宽松层级相同。
2. **内容哈希校验。** 头部携带对头部之后字节的 blake3 指纹。加载时运行时会重新计算该指纹，并拒绝任何不匹配的情况。这能够捕获磁盘产物上的单比特篡改——例如有人原地编辑了 `.vbc` 文件却忘了重新加盖哈希。由于哈希针对的是原始线格式字节，因此该检查**在解压缩之前**运行。对于已压缩的模块，它校验的就是压缩负载——与序列化器所哈希的对象完全一致，从而无需先付出解压缩成本即可捕获篡改。
3. **依赖哈希校验。** cog 分发依赖图的独立指纹（对拼接后的依赖哈希计算的 blake3）。使构建缓存、可复现性检查器或 cog 解析器能够在 `O(8)` 时间内比对两个模块的依赖树，而无需遍历完整的依赖表。
4. **逐指令字节码校验。** 遍历每个函数的字节码并拒绝以下情形：
   - `Call` / `TailCall` / `CallG` / `NewClosure` 中越界的函数引用。
   - **调用元数不匹配** — 每个调用点的实参数量必须与目标声明的形参数量相匹配。
   - 超出函数所声明寄存器文件大小的寄存器引用。
   - 落在函数字节码区域之外，或落入另一条指令操作数流中间的分支偏移量（`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` / `Switch` / `TryBegin`）。
   - 越界的常量池、字符串表或类型表引用。
   - 指令流中途解码失败（函数的字节码字节数不足以容纳编码的指令序列）。

当验证器发现多处缺陷时，诊断信息会渲染为编号列表——提供完整的取证细节，而非仅给出数量的摘要。

只要字节码来自本进程编译器以外的任何地方，都应使用校验层级：从磁盘加载的归档、从 cog 注册表拉取的模块、命令行传入的文件、网络加载的字节码、IPC 共享的模块。其开销在总字节数上为 `O(N)`（哈希）+ 在指令数上为 `O(M)`，在加载时一次性支付。执行阶段会针对当前活跃函数检查每个操作数。

### 为何架构至关重要 {#why-the-architecture-matters}

同一种架构反模式曾存在于三个位置：字节码验证器、内容哈希和依赖哈希。每一项都是一项安全关键防御，却被实现为拥有**零个生产环境调用方**的公开字段或函数——在加载时连接真正作用于它之前处于惰性状态。教训在于：携带安全关键值的公开字段若没有任何代码路径**对其采取行动**，无论字段如何命名或记录，它本质上仍是一个未完成事项。

### 编码层防御 {#encoding-layer-defenses}

上述四遍校验加载运行在已解码字节之上。还有两项进一步防御位于更下一层——字节解码器本身：

#### 全宽变长整数 {#full-width-variable-length-integers}

无符号 VBC 整数最多使用十个字节。前九个字节各贡献七个负载比特。如果存在第十个字节，其唯一合法值为 `0x00` 和 `0x01`。更大的负载将超过 64 位，而带有延续位则需要第十一个字节。九个 `0xff` 字节后接一个 `0x01` 编码为 `u64::MAX`。当指令要求 ZigZag 有符号整数时，相同的字节序列编码为 `i64::MIN`。

归档与解释器均强制执行此宽度规则。短数值仍可能拥有更长的编码。例如，`00` 与 `80 00` 都会解码为零。需要唯一字节表示的系统应当使用编码器的最短形式。

#### 恶意大小分配防护 {#hostile-size-allocation-guards}

若干 VBC 解释器分派处理器（`ffi_extended.rs` 中的 `CbgrAlloc`；`gpu.rs` 中的 `GpuAlloc`、`MallocManaged`、`GpuMemAlloc`、`Free`）会根据字节码携带的操作数大小构造分配 `Layout`。恶意字节码可能请求接近 `isize::MAX` 的大小；`Layout::from_size_align` 对此类大小会正确返回错误，但外围代码过去常常出现以下两种情况之一：

- 通过链式回退上的 `.unwrap()` 使解释器 **Panic**（DoS 攻击面），或者
- **静默降级**为 `Layout::new::<u8>()` 1 字节布局，而调用方仍以为自己获得了 `size` 字节——一旦向第 0 字节之后写入就会立即引发堆溢出，而在释放路径上对一个 `N` 字节分配执行 `dealloc(ptr, 1-byte-layout)` 则属于 `std::alloc` 未定义行为。

根本修复如下：

- **分配路径**在布局失败时返回空指针（标准的 malloc 失败契约；调用方的 `Err(e) => ...` 分支会被触发）。
- **释放路径**在布局失败时*泄漏*该缓冲区，而不以错误布局调用 `dealloc`。架构不变量（`allocated_buffers` 仅包含成功构造了分配布局的大小）使得该失败分支在实践中不可达；对于这种不可能发生的情形，泄漏是默认安全的回退方案。

这一类问题的教训是：在信任边界处理器中，当默认值在功能上小于所请求的资源时，`unwrap_or(default)` **尤其**危险——它会向调用方谎报资源情况，并产生比真实错误情形更严重的失效模式。

#### 归档内存放大边界 {#archive-memory-amplification-bounds}

磁盘上已编译的 `.vbca` 归档是模块条目的目录；头部携带 `module_count`，每个索引条目声明 `name_len`、`dep_count` 和 `data_size`。若没有边界约束，这些由攻击者控制的大小会把一个 32 字节的恶意头部变成 TB 级别的分配请求——一种在尚未读取文件实际内容之前就拖垮加载器的内存放大拒绝服务攻击。

[`verum cog precompile`](/zh/docs/reference/cli-commands#verum-cog-precompile) 生成已编译的 `.vbca` 归档。[`verum package publish`](/zh/docs/tooling/cog-packages#source-archive) 使用独立的发布格式发送压缩的源码 tarball。

反序列化器在**任何分配之前**都会强制执行架构上限：

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — 超过此模块数的归档（包括声称 `u32::MAX` 的头部）在头部门禁处即被拒绝。
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — 模块名是以点分隔的路径；16 KB 大约相当于 1 000 个分段。
- **`MAX_DEPS_PER_MODULE     = 4 096`** — 单个模块依赖超过 4 K 个其他模块是不合理的。
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — 超过 1 GB 的单模块字节码在结构上存疑并被拒绝。

每条拒绝错误消息都会指明违规字段，以便立即进行分诊排查。

#### 模块表内存放大边界 {#module-table-memory-amplification-bounds}

逐模块反序列化器在更下一层携带同类防御：恶意模块头部（直接加载而非通过归档加载）声明四个 `*_count` 字段——`type_table_count`、`function_table_count`、`constant_pool_count`、`specialization_table_count`——每个都是一个 u32，用于在反序列化器读取哪怕单个条目**之前**驱动 `Vec::with_capacity(count as usize)` 分配。

一个 64 字节的恶意模块头部在四个表上可能请求 500 GB–2 TB。反序列化器对每张表强制执行 `MAX_*_ENTRIES = 1 048 576`，在任何分配之前予以拒绝。真实世界中的模块在任意这些表中至多携带数千个条目；1 M 远高于任何合理模块，同时又远低于回绕悬崖。

带类型的 `TableTooLarge { field, count, max }` 错误会指明违规字段以便分诊排查。

#### 描述符级别内存放大边界 {#descriptor-level-memory-amplification-bounds}

再往下一层：每个类型 / 函数 / 特化描述符都携带变长整数编码的计数（`type_params_count`、`fields_count`、`variants_count`、`protocols_count`、`methods_count`……），用于驱动逐描述符分配。一个变长整数可以编码 `u64::MAX`，在 64 位平台上会转换为 `usize::MAX`——在大多数 Rust 分配器中，`with_capacity(usize::MAX)` 会直接中止进程。

严格架构边界（依据内置标准库中观测到的真实描述符规模设定）：

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR   = 64`** — 与已在前端把关的 `ast_to_type` 递归上限一致，因此前端接受的类型必定能容纳。
- **`MAX_FIELDS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR      = 4 096`**
- **`MAX_PROTOCOLS_PER_DESCRIPTOR     = 256`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL    = 4 096`**

同样的递归会下探到逐类型参数 / 逐变体 / 逐类型引用计数，每一项都有更紧的边界：

- **`MAX_BOUNDS_PER_TYPE_PARAM      = 64`** — 类型参数上的协议约束（`fn f<T: P + Q>`）。
- **`MAX_FIELDS_PER_VARIANT         = 1 024`** — 逐变体结构体字段（`Some { a, b, c }`）。
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — 泛型实例化元数（`List<Int, String, …>`）。
- **`MAX_FN_TYPE_REF_PARAMS         = 256`** — 函数类型签名参数个数。
- **`MAX_FN_TYPE_REF_CONTEXTS       = 32`** — 函数类型上下文列表（`using [Logger, Database, …]`）。

与外层描述符边界一起，这些约束封堵了 VBC 反序列化器中所有由变长整数驱动的 `Vec` / `SmallVec` 分配。

#### 字节码段边界 {#bytecode-section-bounds}

字节码段的压缩分支会从线格式头部读取 `uncompressed_size: u32`，并在读取任何压缩输入之前将其传递给解压器执行 `Vec::with_capacity` 分配。一个声称 `u32::MAX` 的恶意段曾触发约 4 GB 的分配。边界为：

- **`MAX_DECOMPRESSED_BYTECODE_BYTES  = 1 GB`** — 真实的 Verum 模块通常只有几千字节；内置标准库（全部 `core/*.vr` 编译后）总计约 14 MB。

另一项可靠性修复消除了一个算术下溢（`section_size as usize - 1`），该缺陷在 `section_size == 0` 的输入上会回绕为 `usize::MAX`，并触发数 EB 级别的切片尝试。字节码读取器现在会在入口处拒绝零大小段，并在全流程中使用 `checked_add`。

### 实现接口（Rust） {#implementation-surface-rust}

面向编译器 / 运行时开发者：该信任边界在 `verum_vbc` crate 上暴露为两组并行的构造函数族（宽松 → 校验）：`deserialize_module` / `deserialize_module_validated`、`VbcArchive::load_module` / `load_module_validated`，以及 `Interpreter::try_new` / `try_new_validated`。校验失败表现为 `InterpreterError::ValidationFailed { module_name, reason }`；其中 `reason` 携带渲染后的缺陷列表。

### 代码生成期校验 {#codegen-time-validation}

除了加载期校验之外，代码生成流水线还会在将每个刚构建的模块返回给调用方之前，对其运行相同的结构验证器。该门禁是 `CodegenConfig.validate`，默认值为 `true`，从而确保生产构建始终拥有这一安全网：

| 字段 | 默认值 | 作用 |
|-------|---------|--------------|
| `validate` | `true` | 在 `build_module()` 根据累积的代码生成状态构造出最终的 `VbcModule` 之后，`finalize_module` 会调用 `validate::validate_module(&module)`（严格模式）。验证器失败会表现为 `CodegenError::internal`，消息中嵌入了模块名及底层诊断信息。这项检查是反序列化器加载期防御在代码生成侧的对应措施——当代码生成出现缺陷时，失败会在代码生成调用点立即暴露，而不是在几层之后表现为解释器 panic 或序列化器错误。 |

仅当调用方已在上游完成校验时（例如复用先前已校验状态的热路径增量重构建），才通过 `config.validate = false` 关闭该检查。验证器以 `O(module-size)` 复杂度运行，完全落在典型模块的代码生成预算之内。

## 解释器 {#interpreter}

字节码解释器（`verum_vbc::interpreter`）通过一张拆分在 `interpreter/dispatch_table/handlers/` 下 **37 个处理器文件**中的分派表进行调度，按指令族分组：

- `cbgr.rs` + `cbgr_helpers.rs` — Ref / Deref / 层级检查。
- `cubical.rs` — 0xDE 子操作码（在 AOT 代码生成时擦除；为 REPL / 解释器实现）。
- `tensor.rs` + `tensor_extended.rs` — 张量操作码（0xF0–0xF7、0xFC、0xFE、0xFF）。
- `method_dispatch.rs` — 协议方法解析。
- `async_nursery.rs` — 0xA0–0xAF 结构化并发。
- `context.rs` — 0xB0–0xB7 能力 / 上下文栈。
- `meta.rs` — 0xB8–0xBB 反射 / 引用。
- `gpu.rs` — 0xF8–0xFB GPU 分派（在解释器中，这些指令路由到 CPU 模拟器）。
- ……以及另外 29 个按指令族划分的处理器，涵盖算术、控制流、集合、字符串、迭代器、自动微分、异常等。

执行状态位于 `interpreter::state`——包括寄存器文件、栈、CBGR 堆和上下文栈。

## AOT 降级 {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` 遍历 VBC 并发射等价的 LLVM IR。层级感知的 CBGR 降级根据引用的操作码（`Ref` vs `RefChecked` vs `RefUnsafe`）在 `CbgrValidated`、`DirectLoad` 和 `UncheckedLoad` 策略之间进行选择。立方操作码降级为恒等操作 / 透传（证明擦除）。

数组调用绑定在确定物理存储之前会保留泛型元素访问。LLVM 降级从所选的可执行生产者推导出该存储，而不是从声明的数组形状或源码函数体标志推导。其有界分析区分列表结果与紧凑结果，并拒绝不受支持的参数或控制流情形；参见[数组调用结果的存储](/zh/docs/architecture/codegen#storage-of-array-call-results)。

## GPU 降级 {#gpu-lowering}

`@device(GPU)` 函数通过 `verum_codegen::mlir` 而非 LLVM 进行路由——`TensorMatmul`、`TensorExtended::Attention` 等降级为 `verum.tensor` → `linalg` → `gpu` 方言 → PTX / HSACO / SPIR-V / Metal。参见 **[代码生成 → MLIR 后端](/zh/docs/architecture/codegen#mlir-backend)**。

## 携带证明的代码 {#proof-carrying-code}

当设置 `@verify(certified)` 时，VBC 会包含证明证书：

```
certificate:
  obligation:   SMT 义务哈希
  proof_term:   已序列化的证明（大小可变）
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    构建标识
```

下游消费者可以信任该证书并跳过验证、离线复检证明，或使用新的求解器运行重新验证。

## 检查与导出 {#inspection}

作为构建的一部分生成人类可读的 VBC 转储：

```bash
verum build --emit-vbc
```

转储文件会与常规产物一起保存在 `target/{debug,release}/<name>.vbc.txt` 中。如需按阶段拆分的耗时统计，请添加 `--timings`。

## 另见 {#see-also}

- **[编译流水线](/zh/docs/architecture/compilation-pipeline)** — VBC 在第 5 阶段发射。
- **[代码生成](/zh/docs/architecture/codegen)** — VBC → LLVM / MLIR。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** — Tier 0 解释执行 vs Tier 1 AOT。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals#vbc-tier-opcodes)** — 详述 0x70–0x77 操作码。
