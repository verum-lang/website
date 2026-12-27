---
sidebar_position: 20
title: "内建函数、值复制与 ABI 契约"
description: "约束 VBC 内建函数分发、返回引用、值复制、FFI 字节缓冲区、跨目标降级以及有界栈遍历的编译器与运行时不变量。"
locale: "zh"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/zh/docs/architecture/intrinsic-and-abi-contracts"
---

# 内建函数、值复制与 ABI 契约 {#intrinsic-value-copy-abi-contracts}

Verum 通过单一中间表示——[VBC（Verum 字节码）](/zh/docs/architecture/vbc-bytecode)——执行每个程序，并由 Tier 0 解释器与 Tier 1 LLVM AOT 后端共同消费。由于两个执行层级必须在没有隐藏运行时垫片（shim）的情况下观察到完全一致的语义，语言声明、VBC 操作码、内存布局与外部 ABI 之间的边界由六项严格的架构契约共同约束：

1. **VBC 优先的内建函数分发（VBC-First Intrinsic Dispatch）**——由单一注册表拥有原语标识；任何层级都不存在项目自研的 C/C++ 中间层。
2. **有界遍历与禁止栈增长法则（Bounded Traversal & No-Stack-Growing Law）**——编译器与运行时遍（pass）在普通操作系统线程栈上使用显式的有界工作列表。
3. **返回引用契约（`&T`）**——由实际选定的原生生产者与调用点凭证（receipt）决定寄存器持有的是地址还是预加载的值。
4. **值复制契约（Value-Copy Contract）**——`CloneTyped` 在七个语法复制边界上依据已解析的声明复制自有存储。
5. **FFI 字节缓冲区契约（FFI Byte-Buffer Contract）**——紧凑的 `[Byte; N]` 缓冲区、带保留步幅的 `FatRef<T>` 切片以及目标平台感知的 `sockaddr` 布局可干净地跨越 C ABI。
6. **跨目标降级不变量（Cross-Target Lowering Invariant）**——每项按平台区分的代码生成决策都读取 LLVM 模块的目标三元组（target triple），绝不读取编译器宿主的操作系统或架构。

```mermaid
flowchart LR
    Src["Verum 源码 (.vr)"] --> VBC["VBC 字节码 + TypeRef"]
    Reg["内建函数注册表<br/>(verum_vbc::intrinsics)"] -. "标识与参数个数" .-> VBC
    VBC --> T0["Tier 0：VBC 解释器<br/>直接操作码处理程序"]
    VBC --> T1["Tier 1：LLVM AOT 降级<br/>target_triple.rs + 原生凭证"]
    T0 --> OS["文档化的操作系统 ABI<br/>(系统调用 / libSystem / Win32)"]
    T1 --> OS
```

---

## 快速上手 {#quick-start}

通过一个可运行的代码片段验证跨记录边界的借用字段读取与显式值复制：

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. VBC 优先的内建函数分发契约 {#vbc-intrinsic-dispatch}

### 心智模型 {#mental-model}

语言与标准库原语都是 **VBC 内建函数**。内建函数注册表（`crates/verum_vbc/src/intrinsics/`）拥有每个操作的规范标识和参数个数。Tier 0 解释器直接执行 VBC 指令；Tier 1 后端则将同一条 VBC 指令降级为目标机器指令或 LLVM IR。

:::caution{title="禁止自研 C/C++ 中间层"}
任何执行层级都不得通过调用项目自研的 C 或 C++ 代码、将 C 垫片编译为 bitcode 或静态归档库、或替换为不透明的宿主 Rust 捷径来实现 Verum 原语。编译器宿主端对 LLVM、LLD 与 TableGen 的绑定，以及平台边界上文档化的操作系统 ABI（参见[无 libc 架构](/zh/docs/architecture/no-libc-architecture)），与 Verum 操作降级属于不同范畴。
:::

标准库以两种合法形式声明内建函数：

```verum
// 形式 1：使用 @intrinsic(...) 调用形式的带函数体包装器
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// 形式 2：携带 LLVM 规范内建函数名的无函数体声明
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### 函数体 `@intrinsic` 与表权威性 {#body-intrinsic-vs-table-authority}

函数体为单个 `@intrinsic("...", args)` 调用的每个公开标准库函数，**不得**同时在 `register_stdlib_intrinsics`（`crates/verum_vbc/src/codegen/mod.rs`）中进行预注册。

- 源码函数体中的 `@intrinsic(...)` 调用是唯一的分发权威。
- 预注册表仅保留给没有并行 Verum 函数体的无函数体方法别名（例如 `Duration`、`Instant`、`Stopwatch`、`PerfCounter` 与 `DeadlineTimer` 运行时方法）。
- 可调用标识来自 `intrinsic_name`，而可执行源码归属来自 `has_source_body`。直接调用与通过一等函数值的调用保持完全相同的标识、参数个数和能力检查。
- 原生实现严格通过规范注册表标识与受检 ABI 进行绑定——仅凭符号名称匹配不授予任何内建函数绑定，且不受支持的内建函数声明会显式失败，而不是伪造默认的 `Unit` 值。

### LLVM 规范别名要求 {#llvm-canonical-alias-requirement}

`core/` 中的每个无函数体 `@intrinsic("llvm.<name>.<width>")` 声明，都必须在 `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic` 中拥有匹配的别名。若缺少该映射，调用降级将无法拦截该声明，并会穿透为返回 `Unit` 的空无函数体调用。

| LLVM 规范属性 | 规范注册表条目 |
|---|---|
| `llvm.ctlz.i64`、`llvm.ctlz.i32`、`ctlz` | `clz` |
| `llvm.cttz.i64`、`llvm.cttz.i32`、`cttz` | `ctz` |
| `llvm.ctpop.i64`、`llvm.ctpop.i32`、`ctpop` | `popcnt` |
| `llvm.bswap.i64`、`llvm.bswap.i32`、`llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`、`llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### 调用点参数个数纪律 {#call-site-arity-discipline}

每个 `@intrinsic("...", args)` 调用点传入的参数数量必须等于注册表条目的 `param_count`。例如，双操作数循环移位（`rotl`、`rotr`）分发到 `@intrinsic("rotate_left", x, n)` 和 `@intrinsic("rotate_right", x, n)`，而三操作数漏斗移位（`fshl`、`fshr`）则传入全部三个操作数（`@intrinsic("fshl", a, b, c)`）。禁止静默的零寄存器填充或操作数截断。

### `static mut` 后备单元架构 {#static-mut-backing-cell-architecture}

普通的 `static` 声明在程序生命周期内拥有一个稳定的后备单元；`@thread_local static` 则为每个原生操作系统线程拥有一个稳定的后备单元。对具名静态变量取裸地址时，直接降级为单元地址操作码，而不是构造寄存器编码的引用位模式：

- `MemSubOpcode::StaticMutAddr`（`0x40`）——编码目标寄存器以及一个 16 位的重定位声明槽位。
- `MemSubOpcode::StaticMutAddrSized`（`0x41`）——为更宽的扁平分配添加内联字节宽度。

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // 降级为指向稳定后备单元的 StaticMutAddr (0x40)。
    &mut AUDIT_FLAGS as *mut UInt8
}
```

两个执行层级都维护相同的存储不变量：

- 托管加载、赋值、借用引用（`StaticSlotRef`）以及裸指针转换均按声明宽度观察完全相同的对齐后备单元——保留窄有符号整数、`Bool` 字节编码以及 IEEE `Float32`/`Float64` 位模式。
- 程序启动时在运行时初始化之后按声明顺序运行静态构造函数；每个原生线程在首次进入时惰性运行其自身的 `@thread_local` 初始化器。已完成的初始化器在重入时保留其值，而失败的初始化器可在栈展开（unwinding）后重试。
- 独立的解释器实例拥有彼此独立的静态单元。

### CBGR 引用标记与三层分发 {#cbgr-reference-tagging-three-tier-dispatch}

Verum 的[三层引用模型](/zh/docs/architecture/cbgr-internals)依据逃逸分析与安全证明保证来降级借用：

| 层级 | 语法 | 目标开销 | 强制方式 |
|---|---|---|---|
| Tier 0 | `&T`、`&mut T` | `< 15 ns` | 运行时代际（generation）+ 纪元（epoch）+ 能力（capability）检查 |
| Tier 1 | `&checked T`、`&checked mut T` | `0 ns` | 编译器证明的逃逸安全性 |
| Tier 2 | `&unsafe T`、`&unsafe mut T` | `0 ns` | 显式的 `unsafe` 证明义务 |

在 Tier 0 上，解释器以三种不同的运行时形态表示引用——外加可撤销的堆槽位投影（`RefField`、`RefFieldNamed`、`RefListElement`）：

1. **可区分的 CBGR（基于能力与代际的引用）寄存器引用（`Value::cbgr_regref`）**——为栈帧寄存器的借用（`&x`）发射。打包在 `TAG_UNIT`（`0x3`）内部，其中载荷第 47 位作为区分标记，第 46 位表示可变性，第 24–45 位为 22 位代际计数器，第 0–23 位为 24 位绝对寄存器索引（`crates/verum_vbc/src/value.rs`）。由于设置了第 47 位的 `TAG_UNIT` 与 `TAG_INTEGER` 以及 `Value::unit()`（载荷为 0）完全不相交，任何用户整数——无论符号或大小——都无法与寄存器引用冲突或伪造寄存器引用。每次查找都会同时校验活动寄存器帧边界（`registers.is_live_slot`）与代际相等性（`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`）。
2. **堆内部指针 / 槽位投影**——在借用记录字段或容器元素（`&record.field`、`&xs[i]`）时发射。托管字段投影会签发可撤销的堆凭证（heap ticket），记录精确的所有者、字段范围、代际、纪元与能力；释放所有者会立即撤销所有未结凭证。
3. **`ThinRef<T>`**——16 字节的堆/CBGR 结构体（`ptr`、`generation`、`epoch_and_caps`）。

每个解释器解包点（`resolve_arg_value`、方法分发、索引操作）都必须对称地处理所有引用形态，使借用的标量、借用的字段和借用的切片元素表现完全一致。

### 规范切片键与表示对称性 {#canonical-slice-keys-representation-symmetry}

两条配套的分发不变量可防止跨层级语义分歧：

- **规范切片分发键（`Slice`）**：`core/collections/slice.vr` 中的 `implement<T> [T]` 将每个切片方法都注册在前缀 `Slice` 下（`Slice.len`、`Slice.is_empty`、`Slice.iter`、……）。每个方法解析层——VBC 代码生成、Tier 0 分发以及 Tier 1 `lower_call_method`——都会将 `[T]`、`&[T]`、`&mut [T]`、`&checked [T]` 与 `&unsafe [T]` 归一化为 `Slice`，同时保持定长数组 `[T; N]` 相互区分。即使切片由 `RefSlice` 而非 `New`/`NewG` 创建，可达性分析同样会保留 `Slice.*` 方法。
- **构造函数–方法布局归属**：任何为标准库类型替换自定义堆布局的运行时拦截，必须在同一谓词（`WellKnownType::has_builtin_constructor_intercept`）下**同时**拥有构造与方法读取，否则两者都不拥有。当没有统一布局拦截覆盖全部操作时，诸如 `Channel<T>` 与 `Once` 等类型会端到端地执行其声明的标准库函数体。

---

## 2. 有界遍历与禁止栈增长法则 {#bounded-traversal}

递归 AST、嵌套泛型实例化、循环类型定义以及深层值图绝不能威胁宿主调用栈溢出。

:::warning{title="禁止栈增长变通方案"}
`stacker`、动态栈切换、分段栈以及提高操作系统线程栈大小在整个编译器、预编译器和运行时中均被禁止。必须用显式的堆上工作队列和结构有界的操作替代递归式的宿主栈放大。
:::

每个递归领域都遵循三条规则：

1. **显式迭代工作列表**：类型合一（unification）、值复制规划（`copy_plan`）、CFG 数据流分析与序列化均遍历显式的有界栈或队列，而不是在原生调用栈上递归。
2. **有限资源预算**：每个有界遍都定义明确的上限，耗尽上限时产生清晰的诊断信息或保守回退——绝不发生未定义行为或栈错误。
3. **普通栈验证**：深度嵌套的合法输入与资源上限拒绝路径均在默认操作系统线程栈（包括独立的 `verum_stdlib_precompiler` 工作线程）上进行测试。

| 子系统 | 有界结构 | 显式上限 | 耗尽行为 |
|---|---|---|---|
| 类型化值复制（`verum_vbc::copy_plan`） | 显式工作栈 + 事务账本 | `CopyLimits`：`max_work = 1 << 20`，`max_allocation_bytes = 64 MiB`（载荷/后备存储） | 确定性的 `CopyFailure::WorkLimit` 或 `AllocationLimit` + 完整回滚 |
| 原生发射凭证（`verum_codegen`） | 紧凑的按编译单元站点/函数体表 | `131,072` 个站点、`524,288` 个参数字、每站点 `1,024` 个参数、每函数体 `262,144` 条指令 | 干净地丢弃证据；保守回退 |
| 原生投影分析（`verum_codegen`） | 有序 CFG 工作列表 + 预分配符号树 | `512` 个符号节点（深度 `16`）、`4,096` 个活跃事实节点、`256` 个寄存器、`64` 个新生对象、`64` 个待处理 CFG 状态、每函数体 `16,384` 条指令、`32` 个活跃递归函数体、总计 `2,000,000` 条指令 | 产出 `Unknown`（不发射推测性加载） |

---

## 3. 返回引用契约（`&T`） {#returned-reference-contract}

### 心智模型 {#mental-model-1}

考虑一个标准访问器，它返回指向其接收者所拥有存储的引用：

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

在运行时，仅凭表面类型 `&Text` 并不能告知 Tier 1 原生后端调用者的目标寄存器中存放的是什么物理 64 位字：

- **槽位地址（ADDRESS）约定**：寄存器持有包含 `Text` 句柄的存储槽位地址；字段读取器或方法消费者在应用布局之前必须执行一次加载，而 `*r` 或将 `r` 继续向上返回则直接消费该地址。
- **预加载值（VALUE）约定**：寄存器已经持有加载完成的元素值（标记为 `InteriorReference::LoadedElement`）；字段读取器直接从该值读取，额外的加载会把用户数据当成指针解引用。

### 四个原生生产者 {#the-four-native-producers}

由于仅凭语法无法唯一确定为借用发射的 VBC 操作码，该契约按 VBC 指令对引用生产者进行分类：

| 源码形式 | VBC 指令 | Tier 0 寄存器表示 | Tier 1 原生表示 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField`（`0x0C`） | 可撤销的堆槽位凭证 | 槽位**地址（ADDRESS）** |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr`（`0x4F`） | 托管槽位或外部 ABI 字节**地址（ADDRESS）** | 字段**地址（ADDRESS）** |
| `&self.items[i]`（共享） | `CbgrExtended::RefListElement`（`0x0B`，访问模式 `1`） | 受检的可撤销元素引用 | 预加载元素**值（VALUE）**（`LoadedElement`） |
| `&mut self.items[i]`（可写） | `CbgrExtended::RefListElement`（`0x0B`，访问模式 `2`） | 受检的可写元素引用 | 存储**地址（ADDRESS）** + 物理元素宽度 |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue`（`0x1E`） | 预加载元素**值（VALUE）** | 存储**地址（ADDRESS）** |

:::note{title="为何 DerefValue 在两个层级上存在差异"}
`DerefValue`（`0x1E`）表明不可变裸指针指向单个 Verum `Value` 槽位（而非内联的 C 布局记录数组）。在 Tier 0 上，通用 `Deref` 无法区分带整数标签的地址与整数值，因此 `DerefValue` 在生产者处执行加载。在 Tier 1 上，`Deref` 已经通过裸地址执行加载，因此 `DerefValue` 保留地址以避免双重解引用。可变借用（`&mut *p`）在两个层级中始终保留其地址，以确保写入能够到达后备存储。
:::

### 为何仅靠声明的 `&T` 不构成权威 {#why-declared-t-alone-is-not-authority}

原生降级无法仅依赖声明的 `&T` 签名——甚至无法孤立地依赖读取 VBC 函数体——来决定是否发射加载指令：

1. **相同拼写，不同载体**：`SliceIter.next`（`RefListElement`）与裸指针迭代器（`RefRawAddr` / `0x0D`）都声明了 `-> Maybe<&T>`，但它们可能携带截然相反的载荷字。
2. **包装引用（`Maybe<&T>`）**：当引用在和类型载荷（`GetVariantData` / `GetVariantDataRef`）内部跨越返回边界时，提取权威必须限定在精确的和类型所有者、变体标签与字段上。对 `Result<&T, E>` 无条件剥离会破坏同样占据第 0 字段的 `Err`，而剥离 `Maybe<&mut T>` 则会丢失穿透写入的存储。
3. **运行时替换使 VBC 函数体假设失效**：如果原生降级将某次调用重定向到内建函数或运行时辅助函数而非源码 VBC 函数体，读取未执行的 VBC 函数体就会在标量结果上误判出槽位地址。

### 共享原生调用凭证（`Call`、`CallG`、`CallM`） {#shared-native-call-receipts-call-callg-callm}

静态解析的方法降级为 `Call { func_id }`，泛型调用降级为 `CallG`，动态/协议方法调用降级为 `CallM`。这三条发射路径都会记录同一份共享的**原生发射凭证**，用于表示实际发射出的调用：

```mermaid
flowchart TD
    Emit["Call / CallG / CallM 发射"] --> Receipt["原生发射凭证<br/>• 密封的 LLVM 被调函数体<br/>• 适配后的参数位置<br/>• 归一化后的结果载体"]
    Receipt --> Check{"函数体已密封且<br/>生产者已证明？"}
    Check -- "否（已替换 / 不透明 / 循环 / 触及预算上限）" --> Noop["Unknown → 不发射推测性加载"]
    Check -- "SlotAddress + 调用者需要内容" --> Load["在调用点发射单次加载"]
    Check -- "SlotAddress + 调用者解引用 / 写入 / 返回" --> Pass["保留槽位地址"]
    Check -- "LoadedElement" --> Mark["记录 InteriorReference::LoadedElement"]
```

- **非对称遍历的严谨性**：被调函数侧从 `Ret` 出发的反向遍历必须是**可靠的（sound）**——任何不可读指令、不透明替换或混合返回都会充当屏障并产出 `Unknown`（误报会导致把非指针当成指针解引用）。调用者侧的前向去向遍历在互斥控制流分支之间则是**非终结性的（non-killing）**，从而保证返回的可变借用（如 `MapEntry.or_insert_with`）绝不会被误认为是局部内容读取。
- **作为参数传递的字段引用**：原生 `RefField` 降级可以为局部读取者保留已加载的字段值，同时维护一个按别名划分的运行时旁路记录（sidecar）以保存原始字段地址（覆写时清除，在 `Mov` 时传播）。标量引用、非安全引用以及只写可变参数会接收到原始字段地址，以便原地替换（`swap`、`replace`）直接更新所属记录字段。
- **泛型适配器与窄步幅**：诸如 `EnumerateIter.next` 或 `SkipIter.next` 等单个多态适配器会在异构的内部迭代器（8 字节槽位的 `List<Int>` 与 1 字节步幅的 `&[Byte]`）上动态分发。没有任何静态调用点规则能够跨越任意适配器深度恢复被擦除的窄步幅；窄元素引用传输需要载体级别的宽度元数据，而不是调用点猜测。

---

## 4. 值复制契约 {#value-copy-contract}

### 心智模型 {#mental-model-2}

在 Verum 中，复制一个值会保留源值，并授予目标端对每个自有组件的独立所有权。所有权边界完全由**已解析的类型声明**（由 `CloneTyped` 携带进入 `verum_vbc::copy_plan` 的 `TypeRef`）决定，绝不从短类型名、堆头部或裸指针形态推断。

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // 位置复制 -> CloneTyped：
                                            //   title 与 tags 深复制；
                                            //   owner 保留同一个 Shared<Text> 分配。
    let fresh = Document {                  // 新鲜临时值 -> 直接移动，无额外复制。
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Shared<Text> 的位置复制 -> 原子保留计数 (+1)。
    };
    (independent, fresh)
}
```

### 核心复制规则 {#core-copy-rules}

1. **位置复制，临时值转移**：具名绑定（包括 `self`）与显式解引用（`*r`）在其类型允许复制时执行复制；新鲜临时值直接移动至目标位置。仿射（affine）与线性（linear）所有者转移其义务，而不调用 `CloneTyped`。
2. **自有组件按声明类型复制**：记录、元组、活跃的和类型载荷、定长数组、`Text`、`List<T>`、`Deque<T>` 以及 `Map<K, V>` 会分配独立的自有存储，并通过 `copy_plan` 递归复制每个自有子项。
3. **共享所有权保持共享**：复制 `Shared<T>` 通过 `RetainCopy` 保留现有分配（原子加 1）。复制 `Weak<T>` 增加一个观察者（原子加 2，保留强引用组在载荷销毁期间使用的低位声明位）。即使在最后一个强引用句柄释放之后，`Weak<T>` 仍可复制，并且始终升级为 `Maybe.None`。
4. **引用保持为引用**：复制 `&T`、`&checked T` 或 `&unsafe T` 仅复制引用描述符及其限定符，而不复制或延长被引用对象的生命周期。
5. **权限先于复制**：仿射或线性资源、可变引用、未解析的类型声明，或者捕获了非自有环境的闭包，绝不会从其运行时表示中获得复制权限。普通值复制绝不会调用任意用户自定义的 `Clone` 方法。

### 七个语法复制位置 {#the-seven-syntactic-copy-positions}

VBC 代码生成在七个语法边界处发射携带声明的 `CloneTyped`（以及在没有用户方法覆盖生效时的受检结构化 `.clone()` 调用）：

| # | 复制位置 | Verum 示例 | 语义 |
|---|---|---|---|
| 1 | 局部绑定 | `let b = a;` | 复制位置 `a`；转移新鲜临时值 |
| 2 | 赋值 | `b = a;` | 将位置 `a` 复制到目标槽位 `b` |
| 3 | 记录字段 / 简写 | `Holder { value }` | 将具名位置复制到自有字段存储中 |
| 4 | 和类型载荷 / 变体字段 | `Choice.Value(value)` | 将载荷复制到活跃变体存储中 |
| 5 | 急切按值传递的调用参数 | `fn consume(v: Holder)` / `async fn` / `CallM` | 在调用边界复制可复制的位置；被调函数登记并清理值参数 |
| 6 | 投影的参数结果 | `fn take_item(h: Holder) -> Item { h.item }` | 在外层参数清理运行前复制投影的字段/元素 |
| 7 | 泛型自有交接与数组重复 | `[seed; count]`（`count > 1`）或泛型 `T` 位置 | 在具体类型见证（type witness）下复制每个槽位；单元素重复直接移动 |

块尾部交接由 `ResultDemand` 控制：当外层表达式消费块的尾部值且该尾部命名了一个局部绑定时，该绑定直接转移到结果寄存器中，而不触发过早的词法 `DropRef`；当块的值被丢弃时（例如表达式语句或循环体），该局部变量保留普通的作用域清理。

### 存储操作与事务性保证 {#storage-operations-transactional-guarantees}

| 声明形态 | `CloneTyped` 存储操作 |
|---|---|
| 标量或立即数 `Text` 编解码 | 保留载体值，无堆分配 |
| 堆 `Text` 记录 | 为已初始化前缀分配独立记录与字节缓冲区（省略多余容量）；由生产者存储凭证校验 |
| 引用（`&T`、`&checked T`、`&unsafe T`） | 保留引用及限定符，不遍历被指对象 |
| 可调用对象（`fn(...) -> ...`） | 在保留载体前校验精确的空环境生产者与语义签名；拒绝非自有捕获 |
| 记录或元组 | 分配独立存储并复制每个自有字段 |
| 和类型 | 将活跃的已声明变体载荷复制到独立存储中 |
| 定长数组 `[T; N]` | 按元素声明精确复制 `N` 个元素（检查读取授权、有效范围、格式与精确长度） |
| 已注册的 `List<T>` 或 `Deque<T>` | 分配独立后备存储并复制已初始化元素 |
| 已注册的 `Map<K, V>` | 分配独立哈希表并复制已占用的键和值 |
| 已注册的 `Shared<T>` / `Weak<T>` | 分配浅层句柄包装器并通过 `RetainCopy` 原子保留计数（在原生降级期间保持槽位写权限） |

每次 `CloneTyped` 执行都是**事务性的（transactional）**：

- 存储校验与所有新载荷分配均在任何共享句柄保留计数递增执行**之前**完成。
- 仅在所有保留递增均成功后才发布结果；一旦发生任何失败，新分配的存储将被释放，且仅回滚当前事务的保留计数递增。
- 重复的自有子项独立复制；穿过自有存储的环会被拒绝（`CopyFailure::OwnedCycle`），而穿过 `Shared<T>` 或引用的环不会被遍历。
- 失败码（`InvalidStorage`、`OwnedCycle`、`WorkLimit`、`AllocationLimit`、`AllocationFailure`、`RetainRefused`、`RollbackFailure`）绝不会回退为浅层别名共享。
- 定宽原始内存写入（`store_byte`、`store_i32`、`store_i64` 及原始 `*ptr = v`）会跟踪所寻址槽位的生命周期，并在 Tier 1 AOT 与 Tier 0 中原生强制执行局部只读借用权限，拒绝通过不可变借用派生指针发起的写入。

---

## 5. FFI 字节缓冲区契约 {#ffi-byte-buffer-contract}

### 心智模型 {#mental-model-3}

外部 C 与操作系统 API 期望连续的裸字节（`void*`、`const uint8_t*`），而泛型 Verum 容器存储的是 NaN-boxed 8 字节 `Value` 槽位。安全跨越 FFI 边界需要**紧凑字节数组**、**带保留步幅的切片**以及**接受切片的包装器签名**。

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// 规则：FFI 包装器接受 &[Byte] / &mut [Byte] 并在内部提取裸指针。
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // 规则：显式标注 [Byte; N] 以分配紧凑的 TypeId::U8 存储。
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### 紧凑 `[Byte; N]` 与 NaN-Boxed `List<Byte>` {#packed-byte-n-vs-nan-boxed-list}

| 形式 | 后备表示 | 元素步幅 | 对 C `void*` 是否安全？ |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | 紧凑 `NewByteArray`（`0x30`，`TypeId::U8`） | `1 byte` 连续 | **是** |
| `let mut b = [0_u8; N];`（未标注） | 泛型 `List`（`TypeId::LIST`） | `8 bytes`（NaN-boxed `Value` 槽位） | **否**（破坏 AOT；需要编组） |

Tier 0 与 Tier 1 在紧凑数组周围放置分配元数据的方式也不同：

- **Tier 0 解释器**：`heap.alloc` 在前方附加一个 `ObjectHeader`；对象引用指向头部基址，连续字节载荷从 `base + OBJECT_HEADER_SIZE` 开始。
- **Tier 1 LLVM AOT**：`verum_cbgr_allocate` 将 32 字节的 `AllocationHeader` 放置在返回的用户指针**之后**（`user_ptr - 32`）。从用户指针向前的偏移量直接读取载荷字节，且前端会在 `.len()`、`is_empty()`、`len(x)`、`&a[..]`、`a[..]` 以及 `&a` 处折叠 `[T; N]` 的编译期长度 `N`。

### 保留步幅的 `FatRef<T>` 布局 {#reserved-stride-fatref-layout}

未定长切片作为 32 字节的 `FatRef<T>` 描述符在 VBC 中传递（`core/mem/fat_ref.vr`，`@repr(C, size(32), align(8))`）：

```text
Offset   Size   Field              Meaning
------   ----   -----              -------
0x00     8 B    ptr                连续数据指针（基址 + 头部或后备数据）
0x08     4 B    generation         期望的 CBGR 分配代际
0x0C     4 B    epoch_and_caps     位 0..15：能力 | 位 16..31：纪元
0x10     8 B    metadata           元素数量（切片）或虚表指针（dyn）
0x18     4 B    offset_from_base   相对分配基址的字节偏移（子切片）
0x1C     4 B    reserved           存储格式：0 = Value 槽位，1/2/4/8 = 紧凑整数，
                                   0x84/0x88 = 紧凑 Float32/Float64
```

`RefSlice` 与切片消费者（`Unslice`、`SliceLen`、`Subslice`、`SplitAt`、`SliceGet`）共同查询同一个容器分类器（`emit_container_view`），该分类器涵盖规范的 24 字节切片单元（`{data@0, len@8, elem@16}`）、带标记的 `BYTE_SLICE` 包（由 `Text.as_bytes()` 生成）以及 `List` 对象，同时在数组类型静态已知时遵循前端发射的静态元素步幅。

### 指针提取、去定长化与记录借用 {#pointer-extraction-unsizing-and-record-borrowing}

- **子切片强制转换**：对任意 `[T; N]` 使用裸 `&arr` / `&mut arr` 会通过 `RefSlice` 去定长化为与 `&arr[..]` / `&mut arr[..]` 完全相同的带步幅标签的 `FatRef`。在 FFI 边界上，编写 `&buf[..]` / `&mut buf[..]` 仍是最清晰的拼写方式。
- **`.as_ptr()` / `.as_mut_ptr()`**：在 `&[Byte]` / `&mut [Byte]` 子切片以及紧凑 `[Byte; N]` 数组上均返回连续的首元素数据指针。
- **绝不 `transmute` 切片**：`transmute(slice)` 重新解释的是 32 字节 `FatRef` 描述符的位模式，而不是提取 `slice.ptr`，会导致 C 写入操作破坏描述符而非缓冲区。
- **在安全包装器中接受切片，而非裸指针**：安全的 FFI 辅助函数接受 `&[Byte]` / `&mut [Byte]`，并在包装器内部调用 `.as_ptr()` / `.as_mut_ptr()`。
- **标量与记录不是无类型字节缓冲区**：绝不要为了原始 `void*` 载荷而将 `&scalar as &unsafe Byte` 或 `&record as &unsafe Byte` 进行强转——应将无类型字节序列化到紧凑 `[Byte; N]` 中。对于带类型的 C 结构体，请声明 `@repr(C)`：指针字段访问 `(*p).field` 使用目标 ABI 字节偏移，且借用由布尔值与整数字段组成的具体 `@repr(C)` 记录的定长签名外部调用，会将其 Verum 字槽位打包到对齐的 C 临时区中，并在返回时将可变字段复制回写。
- **原始指针别名的可变输出参数**：对类型为原始指针别名（如 `type Handle is *mut Byte;` 或 `PthreadT`）的可变局部变量或参数取 `&mut handle as *mut Handle` 时，会寻址该绑定的栈槽位而非其中保存的指针值，从而使 C 输出参数（`*mut Handle`）在两个层级都能干净写回句柄，同时保持对 `&ptr` 的不可变借用检查。

### 按平台区分的 `sockaddr` 布局 {#per-platform-sockaddr-layout}

套接字地址序列化（`core/net/udp.vr` 与 `core/net/tcp.vr` 中的 `serialize_socket_addr` 和 `deserialize_socket_addr`）必须匹配目标内核的字节布局：

| 偏移 | BSD / macOS（`sockaddr_in`） | Linux / Windows（`sockaddr_in`） |
|---|---|---|
| `0` | `sin_len`（IPv4 为 `16`，IPv6 为 `28`） | `sin_family` 低字节（`AF_INET` / `AF_INET6`） |
| `1` | `sin_family`（`AF_INET` / `AF_INET6`） | `sin_family` 高字节（`0`） |
| `2..3` | `sin_port`（大端序） | `sin_port`（大端序） |
| `4..7` | `sin_addr`（4 个 IPv4 八位字节） | `sin_addr`（4 个 IPv4 八位字节） |
| `8..15` | `sin_zero`（8 个零字节） | `sin_zero`（8 个零字节） |

在 macOS 上读取字节 `0` 返回的是 `sin_len`（`16`），而不是 `AF_INET`；由平台门控的 `@cfg(target_os = ...)` 分支确保序列化与反序列化均与内核一致。

---

## 6. 跨目标降级不变量（`target_triple.rs`） {#cross-target-lowering}

LLVM IR 发射中的每一项按平台区分的决策——系统调用号、`sockaddr` 布局、套接字选项常量、`errno` 访问器、futex 原语以及指针合理性堆下界（pointer-plausibility heap floor）——**必须检查 LLVM 模块的目标三元组**，绝不能使用宿主 Rust 的 `#[cfg(target_os = "...")]` 或 `#[cfg(target_arch = "...")]` 门控。

:::warning{title="宿主 #[cfg] 门控会破坏交叉编译"}
宿主 `#[cfg(target_os = "...")]` 在编译 `verum_codegen` 本身时即已绑定，而不是在降级用户程序时绑定。面向 Linux aarch64 进行编译的 macOS 编译器将会发射 Darwin `libSystem` 调用与 Darwin `CLOCK_MONOTONIC` 常量，而不是 Linux `svc #0` 系统调用（aarch64 上 `SYS_clock_gettime = 113`，而 x86_64 上为 `228`）；面向 Darwin 的 Linux 编译器则会把原始 Linux 内核陷阱发射进 Mach-O 二进制文件中。
:::

`crates/verum_codegen/src/llvm/target_triple.rs` 是唯一的规范检查 API：

| 辅助 API | 作用域 | 选择内容 |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | 直接 `syscall` / `svc #0` 无 libc 降级 |
| `target_is_darwin(module)` | LLVM `Module` | Apple `libSystem.B.dylib` ABI（`macos`、`ios`、`tvos`、`watchos`） |
| `target_is_windows(module)` | LLVM `Module` | `kernel32.dll` + `ntdll.dll` ABI |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | BSD ABI 家族（`freebsd`、`openbsd`、`netbsd`、`dragonfly`） |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | 特定架构的系统调用表与指令降级 |
| `target_supports_native_futex(module)` | LLVM `Module` | Darwin `__ulock_wait`/`__ulock_wake` 或 Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM `Module` | 指针合理性下界（Darwin 上为 `0x1_0000_0000`；其他平台为 `0x1_0000`） |
| `triple_str_is_*` / `triple_str_os_family(triple)` | 原始三元组字符串 | 模块前链接器标志与运行时选择 |

---

## 另请参阅 {#see-also}

- [VBC 字节码](/zh/docs/architecture/vbc-bytecode)——指令编码、扩展操作码表与字节码线缆格式。
- [CBGR 内部机制](/zh/docs/architecture/cbgr-internals)——`AllocationHeader`、`ThinRef<T>`、`FatRef<T>` 与代际检查机制。
- [代码生成](/zh/docs/architecture/codegen)——Tier 1 VBC 到 LLVM 的降级流水线。
- [无 libc 架构](/zh/docs/architecture/no-libc-architecture)——严格的目标生成程序操作系统边界与验证工作流。
- [标准库环状架构](/zh/docs/architecture/stdlib-ring-architecture)——`core/` 的九环分层与 `.vbca` 预编译。
