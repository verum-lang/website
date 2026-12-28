---
sidebar_position: 5
title: CBGR 内部实现
description: "Verum 文档：CBGR 内部实现。"
locale: "zh"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "f143a7102b3349dc"
slug: "/zh/docs/architecture/cbgr-internals"
---

# CBGR 内部实现 {#cbgr-internals}

本页介绍 CBGR（基于能力与代际的引用，Counter-Based Generation References）背后的运行时布局、校验序列和编译期晋升分析。面向用户的模型请参阅[语言 → CBGR](/zh/docs/language/cbgr)。

## 快速开始 {#quick-start}

跨函数边界传递受管的共享借用（`&SlotCounter`）与可变借用（`&mut SlotCounter`），以直接观察 CBGR 引用语义：

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## 数据结构 {#data-structures}

### AllocationHeader {#allocationheader}

长度为 32 字节，紧接在每个由 CBGR 追踪的堆载荷之前，按 32 字节对齐（在 x86_64 和 aarch64 上为**半个 64 字节缓存行**）。Tier 0 解释器和 Tier 1 AOT 运行时共享这一单一规范布局，该布局在 `core/mem/header.vr` 中声明，并由 `crates/verum_common/src/layout.rs` 中的 `ALLOCATION_HEADER_*` 偏移常量固定。

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // 偏移  0 (4 B) — 以字节为单位的载荷大小（不含头部）
    alignment: UInt16,       // 偏移  4 (2 B) — 请求的用户对齐（已校验 ≤ 4096）
    base_offset: UInt16,     // 偏移  6 (2 B) — 头部地址 − malloc 基址（前端填充间隙）
    generation: UInt32,      // 偏移  8 (4 B) — CBGR 代际计数器（原子）
    epoch_and_caps: UInt32,  // 偏移 12 (4 B) — 紧凑打包：纪元（低 16 位）+ 能力（高 16 位）
    type_id: UInt32,         // 偏移 16 (4 B) — 运行时类型标识符
    flags: UInt32,           // 偏移 20 (4 B) — 分配状态标志
    ref_count: UInt32,       // 偏移 24 (4 B) — 原子引用计数（初始为 1）
    total: UInt32,           // 偏移 28 (4 B) — 完整 malloc 跨度（前端填充间隙 + 32 + 用户大小）
};
```

`generation`（偏移 8）与 `epoch_and_caps`（偏移 12）相邻并位于 8 字节边界上，因此 `load_generation_epoch_combined()` 可以在热路径上通过单次 64 位 `Acquire` 原子加载同时读取两者。释放与撤销操作使用 `Release`/`AcqRel` 内存序更新头部，从而无需额外的全内存屏障即可保证读取方的可见性。

### ThinRef\<T\> {#thinref}

16 字节（可放入两个 64 位寄存器中）。用于 Tier 0（`&T`）和 Tier 1（`&checked T`）上的已知大小类型 `T`；Tier 2（`&unsafe T`）则降级为 8 字节的裸指针。

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // 偏移  0 (8 B) — 指向用户载荷的指针（头部位于 ptr - 32）
    generation: UInt32,      // 偏移  8 (4 B) — 预期的代际计数器
    epoch_and_caps: UInt32,  // 偏移 12 (4 B) — 能力（第 0–15 位）+ 纪元（第 16–31 位）
};
```

### FatRef\<T\> {#fatref}

32 字节（半个 64 字节缓存行）。当 `T` 为未定长类型（切片、`dyn` 协议对象）或用于携带相对基址分配的字节偏移的子切片视图时使用。

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // 偏移  0 (8 B) — 指向用户载荷的指针
    generation: UInt32,        // 偏移  8 (4 B) — 预期的代际计数器
    epoch_and_caps: UInt32,    // 偏移 12 (4 B) — 能力（第 0–15 位）+ 纪元（第 16–31 位）
    metadata: Int,             // 偏移 16 (8 B) — 切片长度或 dyn 虚表指针
    offset_from_base: UInt32,  // 偏移 24 (4 B) — 相对基址分配的字节偏移（用于子切片）
    reserved: UInt32,          // 偏移 28 (4 B) — 切片存储格式（0 = 值槽位，1/2/4/8 = 紧凑整数，0x84/0x88 = 紧凑浮点数）
};
```

## 检查序列 {#check-sequence}

由于用户载荷起始于 `AllocationHeader` 之后 32 字节处（`HEADER_SIZE = 32`），且 `generation` 位于头部内偏移 `+8` 处，因此 `header.generation` 位于 **`user_ptr - 24`**（`-32 + 8`）。

```verum
// 与 core/mem/header.vr 一致的概念性热路径检查
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

在 x86_64 上，代际检查热路径会降级为：

```asm
    mov    rax, [rdi]                 ; 加载 r.ptr（用户载荷，位于 AllocationHeader 之后 32 字节处）
    mov    ecx, [rax - 24]            ; 加载 header.generation（32 字节头部内偏移 +8 处）
    cmp    ecx, [rdi + 8]             ; 与 r.generation 比较
    jne    .uaf_handler
    ret
```

CBGR 校验热路径的目标是每次 Tier 0 解引用 **`< 15 ns` 的设计预算**（而在 AOT 下，Tier 1 `&checked T` 与 Tier 2 `&unsafe T` 的检查开销为 `0 ns`）。

## 分配器 {#allocator}

标准库内存层（`core/mem/segment.vr`、`core/mem/size_class.vr`、`core/mem/allocator.vr`）采用类似 Mimalloc 的分段堆设计：

- **段（Segment）**（`MemSegment`）：32 MiB 虚拟内存区域，划分为 64 KiB 切片，按需延迟提交。
- **页（Page）**：段内的 64 KiB slab 页；每页服务于单一大小类别。
- **大小类别（Size classes）**（`core/mem/size_class.vr`）：73 个分箱（`BIN_COUNT = 73`），从 8 字节到 5 MiB 以约 12.5% 的间隔分布，其中第 73 号分箱处理超大直接分配。
- **每线程本地堆**（`AllocatorLocalHeap`）：用于无锁热路径分配与跨线程远程释放排空的线程局部缓存。

释放对象时：
1. 原子地撤销 `header.generation`（递增代数并通过推进纪元处理回绕）。
2. 通过 `core/mem/hazard.vr` 协同退役：
   - `Heap<T>.drop` 先检查快速路径谓词 `hazard_domain_active()`（`TABLE != 0`）。当尚未有任何线程发布风险指针时，直接执行 `@intrinsic("heap_slot_drop", self.ptr)` 与 `cbgr_dealloc`；当风险域活跃时，委托给 `retire_cbgr_with_drop(ptr, drop_fn)`，先以 `SeqCst` 顺序撤销代数（`cbgr_invalidate`），并在仍有活跃的 `HazardGuard` / `ThinRefGuard<T>` 保护 `ptr` 期间同时推迟载荷析构与物理释放。
   - `cbgr_dealloc` 通过 `retire_cbgr_raw(ptr)` 路由：在风险域未激活时走快速路径直达 `cbgr_deallocate`，否则先撤销代数（`cbgr_invalidate`）并在 `ptr` 受保护期间推迟物理释放。
   - 若在 `ptr` 受保护期间因内存不足（OOM）导致 `RetiredNode` 分配失败，`retire_cbgr_raw` 与 `retire_cbgr_with_drop` 均保持该分配处于已撤销且不释放的状态，而不会从 `Drop` 展开栈或释放受保护的内存块。

进程级风险域（`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`）维护最多 `MAX_THREADS = 256` 个按缓存行对齐的线程行，每行包含 `HAZARD_POINTERS_PER_THREAD = 8` 个原子指针槽位，以及一个无锁退役链表，在达到 `RETIRED_THRESHOLD = 64` 时（或按需通过 `force_reclaim_all()` 与 `cleanup_thread_hazards()`）按批扫描。读取方可通过 `acquire_hazard` 显式发布 CBGR 分配，重新校验来源并持有 `affine` 类型的 `HazardGuard`（`ptr`、`is_protecting`、`release`、`release_in_place`、`Drop`）直至最后一次访问结束；将分配移出共享发布状态的所有者则将其交给 `retire_hazard(ptr, size)`。受保护的读取方与执行退役的所有者都必须遵守此协议。

通过 `ThinRef<T>.try_deref` 与 `deref_thin` 进行的受检解引用会在所有执行层级（包括 AOT）上执行完整的代数与纪元校验之前发布一个 `SeqCst` 风险指针，并返回一个作用域受限的 `affine` 守卫 `ThinRefGuard<T>`（实现 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 和 `Drop`）。析构 `ThinRefGuard<T>` 时会调用 `HazardGuard.release_in_place()`，以 `SeqCst` 清除风险槽位并在 `RETIRED_COUNT != 0` 时调用 `force_reclaim_all()`，确保在最后一个保护性守卫释放时确定性地完成推迟的载荷析构与物理回收，同时派生借用始终静态绑定在守卫作用域内。

## 代际回绕 {#generation-wraparound}

代际为 32 位（`GEN_INITIAL = 1` 到 `GEN_MAX = 0xFFFF_FFFE`，保留 `0` 作为 `GEN_UNALLOCATED`），同一槽位在约 42.9 亿次分配后可能发生回绕。

**解决方案**：16 位纪元（`UInt16`），存储在 `AllocationHeader.epoch_and_caps`（偏移 12）的低 16 位，并镜像在 `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` 的高 16 位。当 `AllocationHeader.increment_generation` 达到 `GEN_MAX` 时，它会：

1. 通过对 `epoch_and_caps` 执行 CAS 循环，原子地递增 16 位纪元（保留高 16 位能力掩码，并在 `0xFFFF` 发生 `UInt16` 溢出时触发 panic，而不是静默回绕并造成 ABA 别名问题）。
2. 通过 CAS 将 `generation` 重置回 `GEN_INITIAL`。
3. 通知全局纪元管理器（`core/mem/epoch.vr` 中的 `core.mem.epoch.notify_generation_wraparound`）。

即使 32 位代际计数器再次达到相同的值，任何携带先前纪元的陈旧引用在下次解引用时仍会校验失败。

## 能力位 {#capability-bits}

16 位 `capabilities` 字段的低 8 位（位于 `AllocationHeader.epoch_and_caps` 的高 16 位、以及 `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` 的低 16 位）编码了一组单调衰减的内存能力位集合（`core/mem/capability.vr` 中的 `MemCapability`）：

| 位 | 名称 | 含义 |
|----|------|------|
| 0 | `CAP_READ` | 允许读取（对存活引用始终置位） |
| 1 | `CAP_WRITE` | 允许写入 |
| 2 | `CAP_EXECUTE` | 目标可调用（函数指针） |
| 3 | `CAP_DELEGATE` | 该引用可创建子引用 |
| 4 | `CAP_REVOKE` | 持有者可撤销在外的副本 |
| 5 | `CAP_BORROWED` | 这是一个借用，而非所有者 |
| 6 | `CAP_MUTABLE` | `&mut` 语义（独占访问） |
| 7 | `CAP_NO_ESCAPE` | 优化提示：无法逃逸出当前函数 |

**单调衰减**：在传递引用的过程中，能力只能被*移除*——例如 `Database.readonly()` 转换一旦清除 `CAP_WRITE`，其结果便永远无法重新获得该能力。编译器会在每个转换点强制执行这一点，而运行时头部衰减（`AllocationHeader.attenuate_capabilities`）则通过原子 `fetch_and` 掩码确保并发线程无法恢复已被移除的位。

受写保护的分发会检查所需的能力位：

```verum
assert(has_capability(caps, CAP_WRITE));
```

该检查会降级为单条按位与（AND）指令和条件分支。

## 编译期分析套件 {#compile-time-analysis-suite}

让编译器得以发射 `&checked T` 而非默认 Tier 0 `&T` 的层级决策，源自 `verum_cbgr` 中的一组分析遍（pass）：

| 模块 | 职责 |
|------|------|
| `tier_analysis.rs`          | 统一 API — 将以下各项结果组合为逐引用的层级决策 |
| `escape_analysis.rs`        | 前向数据流；四种状态：`NoEscape`、`MayEscape`、`Escapes`、`Unknown` |
| `escape_categories.rs`      | 使用溯源数据精化 `Escapes`，服务于 SBGL 决策 |
| `ownership_analysis.rs`     | 追踪每个引用的移动/借用/消耗 |
| `concurrency_analysis.rs`   | 由 `Send`/`Sync` 驱动的数据竞争检测 |
| `lifetime_analysis.rs`      | 经典借用检查 |
| `nll_analysis.rs`           | 非词法生命周期（细粒度区域推断） |
| `polonius_analysis.rs`      | 面向复杂情况的 Polonius 风格来源追踪 |
| `dominance_analysis.rs`     | 基于支配关系的晋升 |
| `points_to_analysis.rs`     | Andersen 风格指向图 |
| `smt_alias_verification.rs` | 当其他分析无法得出结论时提供基于 SMT 的别名证明 |

该流水线使引用依次通过各项分析，生成记录每个 `RefId` 决策的 `TierAnalysisResult`，以及用于优化器层级分布报告的统计信息。

### 晋升规则 {#promotion-rule}

只有被分类为 `NoEscape` 的引用才有资格进行 SBGL（基于栈的无代际）晋升。`MayEscape` 和 `Escapes` 会保留在 Tier 0。当纯语法分析无法确定时，`smt_alias_verification.rs` 会向 SMT 求解器询问两个引用是否可能别名——只要未能得到非别名证明，就会回退到 Tier 0。

## 延迟预算 {#latency-budgets}

CBGR 围绕严格的面向用户的延迟和内存预算进行工程设计：

| 操作 | 设计预算 | 说明 |
|------|----------|------|
| Tier 0 `&T` 解引用检查 | `< 15 ns` | 针对 `[ptr - 24]` 处 `header.generation` 的单次加载-比较-分支（或 `generation` + `epoch_and_caps` 的组合 64 位加载）。 |
| Tier 1 `&checked T` 解引用 | `0 ns` 检查开销 | 经编译期逃逸/支配晋升后的直接加载。 |
| Tier 2 `&unsafe T` 解引用 | `0 ns` 检查开销 | 在 `unsafe` 块内执行的 8 字节裸指针加载。 |
| 内存开销 | `< 5%` 目标 | 32 字节 `AllocationHeader`（半个缓存行）+ 16 字节 `ThinRef<T>`。 |
| 分配 / 释放热路径 | 每线程无锁 | 由 `AllocatorLocalHeap` 64 KiB 页提供服务，释放时原子递增 `generation`。 |

## VBC 层级操作码 {#vbc-tier-opcodes}

每个层级都对应独立的 VBC（Verum 字节码）指令，因此层级决策一直向下穿透到字节码层面——Tier 0 解释器和 Tier 1 AOT 降级流水线读取相同的操作码：

| 操作码 | 助记符 | 含义 |
|--------|--------|------|
| 0x70 | `Ref`           | Tier 0 不可变借用 |
| 0x71 | `RefMut`        | Tier 0 可变借用 |
| 0x72 | `Deref`         | 带 CBGR 校验的解引用 |
| 0x73 | `DerefMut`      | 带校验的可变解引用 |
| 0x74 | `ChkRef`        | 显式校验检查（守卫） |
| 0x75 | `RefChecked`    | Tier 1 — 编译器证明安全，AOT 下检查开销为 0 ns |
| 0x76 | `RefUnsafe`     | Tier 2 — 不安全引用，AOT 下检查开销为 0 ns |
| 0x77 | `DropRef`       | 丢弃引用（仅账务记录） |
| 0x7A | `RefLocal`      | 带类型的栈局部标量引用（AOT 中为 alloca 地址） |
| 0x7B | `RefObj`        | 带类型的堆对象引用（AOT 中为指针直通） |
| 0x7C | `RefCheckedMut` | Tier 1 可变引用 |
| 0x7D | `RefUnsafeMut`  | Tier 2 可变引用 |

### 各执行模式下的层级行为 {#tier-behaviour-across-execution-modes}

| 模式 | Tier 0 解引用 | Tier 1 解引用 | Tier 2 解引用 |
|------|---------------|---------------|---------------|
| Tier 0 解释器 | 完整检查 | 完整检查（安全优先） | 完整检查（安全优先） |
| Tier 1 AOT（LLVM，debug） | 完整检查 | 直接加载 | 直接加载 |
| Tier 1 AOT（LLVM，release） | 完整检查，在逃逸分析证明安全处消除 | 直接加载 | 直接加载 |

解释器有意对*每一次*解引用进行校验，无论层级如何——它是默认安全（safe-by-default）的执行器。Tier 1 和 Tier 2 的 0 ns 检查消除收益在 Tier 1 LLVM AOT 下体现，此时检查已在静态阶段被证明消除。生产环境使用这两个层级（Tier 0 VBC 解释器和 Tier 1 LLVM AOT，GPU 内核则使用 MLIR AOT）；`verum_compiler` 和 `verum_codegen::mlir::jit` 中存在面向交互式开发的实验性 JIT 入口点，但它们并非生产层级。

### MLIR 降级 {#mlir-lowering}

`verum` MLIR 方言与 VBC CBGR 操作一一对应（`crates/verum_codegen/src/mlir/dialect/cbgr.rs`）：

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

在 LLVM 降级（`crates/verum_codegen/src/llvm/vbc_lowering.rs`）中，每个 `verum_vbc::types::CbgrTier` 映射到对应的 `RefTier`：

- `CbgrTier::Tier0`（`RefTier::Tier0`）— 受管引用；发射针对 `core/mem` 头部契约的完整校验。
- `CbgrTier::Tier1`（`RefTier::Tier1`）— 编译器证明安全的 `&checked T`；降级为不带代际检查的直接加载。
- `CbgrTier::Tier2`（`RefTier::Tier2`）— 程序员证明安全的 `&unsafe T`；降级为无检查的裸加载。

## 线程与并发 {#threads-and-concurrency}

CBGR 在热路径上设计为无锁实现：

- 每线程本地堆避免锁竞争。
- 代际采用原子加载（在 x86_64 TSO 下无需内存屏障）。
- 危险指针（`core/mem/hazard.vr`）保护并发读取方免受过早回收的影响。

在弱序架构（aarch64）上，解引用时使用 `Acquire` 内存序，释放和撤销时使用 `Release`/`AcqRel` 内存序，从而提供所需的跨线程可见性。

## 分析配置旋钮 {#analysis-configuration-knobs}

CBGR 在每个静态分析遍之间提供统一的配置接口。**以下列出的每一个开关都由消费端代码严格遵守**，并在对应的分析器模块中由单元测试固定下来——面向用户的契约是“设置该字段，即可观察到差异”。

这些配置共享统一的形态：

* 每个 `*Config` 都带有适用于生产环境的默认值。
* 当同一配置具有多种立场（激进 vs 保守 vs 禁用）时，会通过工厂构造函数将其暴露出来。
* 当存在结果结构体时，它会通过 `*()` 访问器镜像这些配置布尔值，使诊断构建器无需重新读取分析器的内部状态。
* `min_confidence` 风格的阈值字段以完全一致的方式过滤每一类警告（每个检测器执行一次过滤，并集中应用）。
* 默认值为 `0` 的 `max_*` 上限字段表示“无限制”；任何正值都会限制分析成本，但代价是可能在截断的尾部遗漏条目（这在分析器源码中均有行内文档说明）。

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `infer_lifetimes` | `true` | 第 1 阶段（为每个引用创建生命周期）。当为 `false` 时，分析器完全跳过第 1 阶段；下游阶段看到的将是空的 `ref_lifetimes` 映射。供从上游 IR 导入生命周期 ID 的嵌入方使用。 |
| `check_outlives` | `true` | 第 4 阶段（约束求解）。当为 `false` 时，仍会输出约束向量（由自行驱动求解器的调用方消费），但 `violations` 保持为空且 `stats.constraints_solved == 0`。 |
| `detailed_diagnostics` | `true` | 通过 `LifetimeAnalysisResult.detailed_diagnostics()` 暴露。诊断构建器查阅该字段以在详尽渲染（span / 区域 / 链条细节）与紧凑渲染（单行摘要）之间做选择。 |
| `max_iterations` | `1000` | 活跃性不动点循环的上限。防止病态 CFG 导致无界限的分析耗时。 |

### `NllConfig` {#nllconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `two_phase_borrows` | `true` | 通过 `NllAnalysisResult.two_phase_borrows_enabled()` 暴露。诊断构建器在解释单阶段借用拒绝原因时查阅此字段——当为 `false` 时，消息可建议启用两阶段借用作为修复方案；当为 `true` 时，该拒绝属于结构性拒绝。 |
| `polonius_mode` | `false` | 通过 `NllAnalysisResult.polonius_mode()` 暴露。为结果打上标记，以供下游 Polonius 来源追踪消费。 |
| `max_iterations` | `1000` | 活跃性与约束求解器两个不动点循环的上限。 |
| `detailed_diagnostics` | `true` | 通过 `NllAnalysisResult.detailed_diagnostics()` 暴露，用于控制详尽渲染与紧凑渲染。 |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `track_stack` | `false` | 当为 `false` 时，`AllocationKind::Stack` 分配会从分析中排除（栈生命周期是结构性的，而非堆风格）。 |
| `track_temporaries` | `false` | 对 `AllocationKind::Temporary`（表达式结果分配）采取与 `track_stack` 相同的形式。需要追踪它们的嵌入方可选择开启。 |
| `detect_leaks` | `true` | 泄漏检测遍。当为 `false` 时，无论分析状态如何，泄漏警告列表均为空。 |
| `min_confidence` | `0.5` | 过滤 `confidence` 低于该阈值的每一类警告（双重释放、释放后使用、泄漏）。 |
| `max_blocks` | `0`（无限制） | 限制 `extract_allocation_sites` 中的 CFG 基本块遍历。权衡：将分析成本控制在一定范围内，但可能在截断的尾部遗漏部分分配点。 |

### `PoloniusConfig` {#poloniusconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `max_iterations` | `1000` | `compute_output_facts` 中 Datalog 风格不动点循环的上限。 |
| `location_sensitive` | `true` | 通过 `PoloniusAnalysisResult.is_location_sensitive()` 暴露。诊断构建器在解释借用（loan）拒绝原因时查阅此字段——当为 `false` 时，消息可建议启用位置敏感分析作为修复方案；当为 `true` 时，该拒绝属于结构性拒绝。 |
| `check_moves` | `true` | 通过 `PoloniusAnalysisResult.check_moves_enabled()` 暴露。包装了 `MoveTracker` 集成的分析器下游消费方在查阅追踪器前会检查此标志——`false` 会从诊断输出中抑制移动错误类别。 |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `enable_interprocedural` | `true` | 跨函数逃逸分析。禁用后会回退到逐函数的保守结果。 |
| `max_iterations` | `100` | 过程间不动点循环的上限。 |

### `AbstractionConfig`（路径敏感谓词抽象） {#abstractionconfig-path-sensitive-predicate-abstraction}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `max_abstraction_level` | `4` | 限制 `abstract_predicate` 请求的抽象级别。数值越高 → 越激进（精度越低）。 |
| `path_threshold` | `50` | 当路径数量低于此值时，`merge_similar_paths` 会跳过合并工作。 |
| `use_z3_equivalence` | `true` | 控制 `check_equivalence_z3`。当为 `false` 时，该方法不调用 SMT 层，直接返回保守的“无法证明等价”结果（统计计数器仍会递增）。通过 `z3_equivalence_enabled()` 暴露。 |
| `use_subsumption` | `true` | 以对称方式控制 `check_subsumption_z3`。通过 `subsumption_enabled()` 暴露。 |
| `use_widening` | `true` | `abstract_level3` 的总开关。当为 `false` 时，第 3 级回退到第 2 级（不执行拓宽/widening）——以深层嵌套循环上较慢的收敛速度为代价保留精度。通过 `widening_enabled()` 暴露。 |
| `widening_threshold` | `3` | 启用拓宽时：在相同谓词哈希上达到此次数的迭代后执行拓宽。 |
| `max_cache_size` | `10000` | 限制抽象 / 等价 / 包含（subsumption）缓存的大小，以限制长时间运行时的内存增长。 |
| `incremental_merging` | `true` | 通过 `incremental_merging_enabled()` 暴露。生成路径列表的外部枚举器查阅此字段，以决定是在生成路径的同时将其折叠进合并器（增量式），还是先累积完整列表再在最后一次性合并。 |

### `PromotionConfig` {#promotionconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `enable_promotion` | `true` | 总开关。当为 `false` 时，无论分析结果如何，每个引用都会落入 `KeepManagedConservative`。 |
| `extra_conservative` | `false` | 向晋升判定添加跨 async/await + 异常路径安全检查。`aggressive()` 会清除它；`conservative()` 会设置它。 |
| `allow_heap_promotion` | `false` | 当为 `false`（默认）时，即使支配分析 + 逃逸分析均批准，具有 `is_stack_allocated == false` 的引用仍会回退到 `KeepManagedConservative`。这是安全默认值——基于堆根的晋升需要分析器尚未为该引用生成的额外活跃性分析。`PromotionConfig::aggressive()` 会将其翻转为 `true`。 |
| `confidence_threshold` | `0.95` | 记录在晋升配置中的信息性置信度阈值。 |

便捷构造函数：

| 构造函数 | 效果 |
|----------|------|
| `default()` | 启用，带有安全的堆默认策略（不进行堆晋升）。 |
| `aggressive()` | 启用，允许堆晋升，较低的置信度阈值（0.80）。 |
| `conservative()` | 启用，设置 `extra_conservative` 并采用严格的置信度阈值（0.99）。 |
| `disabled()` | 关闭总开关——每个引用都保持受管状态。 |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `detect_data_races` | `true` | 竞争检测遍。`false` 会返回空的数据竞争警告列表。 |
| `detect_deadlocks` | `true` | 锁环路检测。`false` 会返回空的死锁警告列表。 |
| `check_thread_safety` | `true` | Send/Sync 表面扫描。 |
| `min_confidence` | `0.5` | 过滤 `confidence` 低于该阈值的每一条警告。 |
| `max_accesses` | `0`（无限制） | 限制分析器的内存访问列表。一旦达到上限，`extract_accesses` 会提前返回。 |

### `EnhancedContextConfig`（上下文敏感分析） {#enhancedcontextconfig-context-sensitive-analysis}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `flow_sensitive` | `false` | 通过 `ContextSensitiveAnalyzer.flow_sensitive_enabled()` 暴露。维护逐流状态的下游分析查阅此字段，以决定安装还是跳过流状态映射。 |
| `adaptive_depth` | `false` | 当为 `true` 时，`with_config` 会安装一个 `AdaptiveDepthPolicy::new(default_depth, max_depth)`，从而启用相应槽位。通过 `adaptive_depth_enabled()` 暴露。 |
| `compression` | `false` | 当为 `true` 时，若尚未设置压缩器，`with_config` 会安装一个新的 `ContextCompressor`；预先存在的自定义压缩器会被保留。通过 `compression_enabled()` 暴露。 |
| `default_depth` | `3` | 当 `adaptive_depth == false` 时使用的默认分析深度。通过 `default_depth()` 暴露。 |
| `max_depth` | `10` | 上下文深度的硬上限（安全检查）。通过 `max_depth()` 暴露。 |

便捷构造函数 `EnhancedContextConfig::all_enabled()` 会将上述三个布尔值翻转为 `true`，并保留深度默认值（`3` / `10`）。在全新的 `ContextSensitiveAnalyzer::new()` 上调用 `with_config(EnhancedContextConfig::all_enabled())`，会产生与 `with_all_enhancements()` 构造函数相同的等效形态——`depth_policy` 与压缩器都会自动安装。

### `ParallelConfig`（上下文敏感并行分析） {#parallelconfig-context-sensitive-parallel-analysis}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `threshold` | `10` | 仅当输入规模达到此值时，`should_parallelize` 才返回 `true`。低于该阈值时，`analyze_parallel` 会串行运行。 |
| `max_threads` | `0`（rayon 默认） | 当 `> 0` 时，`analyze_parallel` 会在调用期间安装一个专用的 `rayon::ThreadPool`，并将工作线程数限制为该值。线程池构建失败时会回退到全局线程池。 |
| `work_stealing` | `true` | 文档声明的立场。Rayon 的底层调度器始终采用工作窃取（work-stealing）；`work_stealing_enabled()` 访问器用于向暴露已声明立场的诊断信息提供查询。 |

### `ValueTrackingConfig`（用于逃逸精化的具体值追踪） {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `enable_constant_propagation` | `true` | 控制 `propagate_constant` 中的具体值写入、`propagate_binop` 内的常量热路径，以及 `propagate_phi` 中合并为具体值的路径。当为 `false` 时，不会记录任何具体状态；下游常量折叠将看不到任何信息。 |
| `enable_range_analysis` | `true` | 控制 `propagate_binop` 内的范围精化分支。当为 `false` 时，完全跳过范围计算。 |
| `enable_symbolic_execution` | `true` | 控制 `propagate_constant`、`propagate_binop` 和 `propagate_phi` 中的符号镜像写入。当为 `false` 时，不会构造 `SymbolicValue`。 |
| `max_iterations` | `100` | `track_concrete_values_with_config` 中的工作列表迭代上限。用于限制病态 CFG 上的分析成本；一旦超出，传播即停止并保留目前已记录的基本块状态（尽力而为的部分结果）。 |

这三个域开关彼此独立——退出常量追踪仍会保持符号追踪与范围追踪处于激活状态（反之亦然），以便调用方构建精确的逐分析成本/精度画像。配置会在构造 `ValuePropagator` 或驱动增强型逃逸分析器时传入；两者遵守相同的 `ValueTrackingConfig` 形态，并将这些开关统一传播到各自的工作列表中。

### `DiagnosticsConfig` {#diagnosticsconfig}

| 字段 | 默认值 | 所控制的行为 |
|------|--------|--------------|
| `file_name` | `<source>` | 渲染诊断信息时使用的 span 源文件名。 |
| `include_tier_reasons` | `true` | 将保留在 Tier 0 的原因（逃逸类别、支配状态等）作为附注附加。 |
| `confidence_threshold` | `0.7` | 抑制置信度低于该阈值的警告。 |
| `include_help` | `true` | 附加规范的修复建议（fix-it）。 |
| `include_doc_urls` | `true` | 附加 `verum-lang.org/errors/<code>` URL。 |

### 接线测试（效果证明） {#wire-up-tests-proof-of-effect}

上面列出的每一个开关在对应的分析器模块中都有对应的单元测试，用于断言该字段的文档化效果：

| 模块 | 接线测试 |
|------|----------|
| `lifetime_analysis` | `infer_lifetimes_false_skips_phase_1`、`check_outlives_false_returns_empty_violation_list`、`detailed_diagnostics_flows_to_result` |
| `nll_analysis` | `nll_config_flows_to_result`（覆盖三个布尔值的 8 单元格真值表） |
| `ownership_analysis` | `min_confidence_filters_low_confidence_warnings`、`max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`、`max_accesses_caps_extraction` |
| `polonius_analysis` | `polonius_config_flows_to_result`（覆盖两个布尔值的 4 单元格真值表） |
| `predicate_abstraction` | `config_accessors_mirror_construction_values`（覆盖四个布尔值的 16 单元格真值表，位于 `tests/predicate_abstraction_integration_tests.rs`） |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`、`parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision` | `allow_heap_promotion_default_vs_aggressive` |

在本地运行该测试清单：

```bash
cargo test -p verum_cbgr --lib analysis
```

## 另见 {#see-also}

- **[标准库 → mem](/zh/docs/stdlib/mem)** — 面向用户的 API。
- **[语言 → CBGR](/zh/docs/language/cbgr)** — 程序员模型。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** — 跨解释器 / AOT 的 CBGR。
