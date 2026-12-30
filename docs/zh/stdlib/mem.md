---
sidebar_position: 4
title: mem
description: 基于能力与代际的引用（CBGR）—— Heap、Shared、分配器、原始内存操作。
status: partial
status_detail: "CBGR ThinRef/FatRef 布局、能力掩码、代际分配区（arena）、危险指针、纪元回收与分配器尺寸分级在 core-tests/mem/* 中具有部分（partial）解释器与原生覆盖率。"
locale: "zh"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/zh/docs/stdlib/mem"
---

# `core.mem` — 内存管理 {#core-mem-memory-management}

`core.mem` 是 **Ring 1（`platform`）** 内存管理层，实现 CBGR（基于能力与代际的引用）、三层引用表示（`ThinRef`、`FatRef`）、能力衰减、纪元与危险指针回收、代际碰撞指针分配区（generational bump arena），以及 Mimalloc 风格的分配器栈（`Segment`、73 个尺寸分级、线程本地 `LocalHeap`）。

- **挂载路径：**`mount core.mem.{...};`（用于根模块重导出）或显式子模块，例如 `core.mem.hazard`、`core.mem.capability`、`core.mem.allocator` 和 `core.mem.arena`。
- **何时使用 `core.mem` 与 `core.base`：**应用程序代码通常通过来自 [`core.base`](/zh/docs/stdlib/base)（位于 `core.prelude` 中）的 `Heap<T>`、`Shared<T>`、`Weak<T>`、`Cow<T>` 以及类型化引用进行分配。当编写自定义分配器、作用域分配区、无锁危险指针保护的读取器、能力衰减逻辑或运行时诊断时，请使用 `core.mem`。

## 选择分配策略 {#choosing-an-allocation-strategy}

| 需求 | 类型 / 模块 | 适用范围与开销 |
|---|---|---|
| 单个堆上所有权值 | `Heap<T>`（`core.base` / prelude） | 唯一所有者、确定性析构、受 CBGR 追踪 |
| 跨任务共享所有权 | `Shared<T>` / `Weak<T>`（`core.base` / prelude） | 原子引用计数 + 打破循环引用的弱引用 |
| 批量分配按请求/帧统一释放 | `GenerationalArena`（`core.mem.arena`） | 快速碰撞指针分配 + 整区 `reset()` |
| 无锁并发读取与延迟释放 | `HazardPointer` / `EpochManager`（`core.mem.{hazard, epoch}`） | 无需全局锁的安全无锁内存回收 |
| 衰减裸指针的读/写/委派权限 | `CAP_*`、`delegate_capability`（`core.mem.capability`） | 显式能力位掩码检查 |
| 自定义 slab / 尺寸分级分配 | `LocalHeap`、`Segment`（`core.mem.allocator`） | 面向运行时内部的 73 个 Mimalloc 风格尺寸分级 |

## 快速开始 {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## 模块状态 {#module-status}

每个 `core.mem` 源码模块都在源文件中携带 `@arch_module(..., lifecycle: Lifecycle.Definition)` 声明，并在 `core-tests/mem/` 下具有相应的一致性测试覆盖。下表记录各子模块声明的生命周期以及当前在 Tier 0（`--interp`）和 Tier 1（`--aot`）下的运行时一致性覆盖状态。

| 维度 | 符号 | 含义 |
|---|---|---|
| **层级** | `--interp` ✓ / `--aot` ✓ | 两个层级均会验证该模块的公共接口；`--interp` 为强制要求，`--aot` 追踪原生对等性。 |
| **测试覆盖率** | full / partial / none | “full”要求在 `core-tests/<x>/<y>/` 下具备单元、属性、集成与回归测试套件。 |

### `core.mem` 各子模块状态 {#core-mem-per-module-status}

下表反映了每个源文件中声明的 `@arch_module` 生命周期以及 `core-tests/mem/` 中的测试覆盖状态。

| 文件 | 生命周期 | 层级 | 测试 | 备注 |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — 能力位、掩码与衰减律 |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — 32 字节 `AllocationHeader` 布局及代数/纪元访问器 |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — 尺寸类查找、对齐与页头尺寸计算 |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — 构造器字段往返、`.message()` 与 `.eq()` 已在解释器下覆盖 |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — 32 字节宽引用布局与元数据访问器 |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — 实时调用 `hazard_stats()`、`force_reclaim_all()` 和 `cleanup_thread_hazards()` 在解释器下均通过 |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — 读写接口均已覆盖；纪元推进与 `current_epoch` 及重置辅助函数共享同一标量单元和原子操作 |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — 静态形态及通过 `Heap<T>` / `Shared<T>` 进行实时 `cbgr_alloc` 往返；跨边界 `realloc`、上下文分配器与完整 AOT 扫描仍为部分覆盖 |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — 常量、`ArenaConfig` 构造器（`default`、`fixed`、`custom`）、`ArenaError` 变体负载，以及实时的分块扩容、快照/恢复与重置生命周期 |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — Mimalloc 风格的 32 MiB 块 |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — 线程本地快速路径、实时 `Heap.new`、`HeapError` 变体、`HeapStats` 字段、`From<SegmentError>` 转换与基于操作系统熵源的指针编码密钥（`init_encoding_keys`、`encoding_keys_are_seeded`） |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — 只读观察器接口 |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — 能力转换事件 |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — 无锁 SPMC 环形缓冲区 |
| `mem_raw.vr`（位于 `core.intrinsics.runtime`） | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` 及原始读写原语 — 参见 `core-tests/intrinsics/` |
| `mod.vr`（模块根） | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — 模块根类型（`UseAfterFreeError`、`RevocationError`、`CbgrTier`）、执行层级访问器以及通过 `mount core.mem.{Name}` 进行的伞状重导出（包括 `init_encoding_keys` 与 `encoding_keys_are_seeded`） |

当单元、属性、集成与回归测试套件在两个层级上均通过后，模块即可晋级为 `--interp` ✓ · `--aot` ✓。

### 覆盖范围边界 {#coverage-boundaries}

一个聚焦的迭代器控制流在解释器与原生后端下具有一致的结果：

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

这并不意味着涵盖所有的迭代器适配器或构造器路径。引用层级、`Heap<T>`、arena 和 epoch 接口均具备解释器一致性测试套件；原生覆盖率必须针对正在使用的具体 API 单独建立。确切的测试范围请参阅 `core-tests/mem/` 下各模块的一致性测试套件。

## 按文件划分的 API 概览 {#file-by-file-api-surface}

| 文件 | 包含内容 |
|---|---|
| `allocator.vr` | `Allocator` 协议、`cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`、`Layout`、`AllocError` |
| `header.vr` | `AllocationHeader`（32 字节 CBGR 元数据）、`MemValidationError` / `ValidationError` 别名、`FLAG_*` 位标志 |
| `thin_ref.vr` | `ThinRef<T>`（16 字节）、`ThinRefGuard<T>`、`deref_thin` |
| `fat_ref.vr` | `FatRef<T>`（32 字节） |
| `hazard.vr` | `HazardGuard`、`HazardDomain`、`GLOBAL_HAZARD_DOMAIN`、`HazardStats`、`acquire_hazard`、`retire_hazard`、`retire_cbgr_raw`、`retire_cbgr_with_drop`、`force_reclaim_all`、`cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — 纪元追踪与失效回调 |
| `capability.vr` | `MemCapability` 与 `CAP_*` 位标志、包含/衰减/委托/撤销/校验辅助函数、`pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`、`ArenaConfig`、`ArenaSnapshot`、`ArenaError` — 支持分块固定扩容与 O(1) 代际失效的字节碰撞指针分配区 |
| `segment.vr` | `Segment` — 32 MiB 虚拟内存区域，mimalloc 风格 |
| `size_class.vr` | 73 个箱位的尺寸分级表（Mimalloc 风格）；`size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — 线程本地分配；空闲链表指针编码密钥 `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | 只读 `MemHeaderView` 观察器接口；`live_allocations` |
| `cap_audit.vr` | `CapEvent` 能力转换事件类型 |
| `cap_audit_ring.vr` | 用于 `CapEvent` 的无锁 SPMC 环形缓冲区；`record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr`（位于 `core.intrinsics.runtime`，而非 `core.mem`） | `memcpy_addr`、`memmove_addr`、`memset_addr`、`memcmp_addr`、`strlen`、`strcmp` — 全部接收原始地址 |

---

## 引用 — 三层模型 {#references-three-tiers}

### `ThinRef<T>` — 16 字节 {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // 位 0-15：能力标志；位 16-31：纪元
};
```

当 `T: Sized` 时用于 `&T`。`generation` 和 `epoch_and_caps` 在引用创建时固定；CBGR 检查在校验期间将它们与分配的 `AllocationHeader` 进行比较。原生校验在读取非零代数、纪元以及快照能力与当前能力的交集之前，会在分配注册表的桶锁保护下验证活跃分配成员资格，从而即使在分配器释放操作系统页面后也能防止故障。通过 `ThinRef<T>.try_deref(&self)` 或 `deref_thin` 进行受检解引用会返回一个作用域受限的 `affine` 守卫 `ThinRefGuard<T>`，在释放前的所有读取期间持续保持其已发布的风险槽位。

引用按**低位存能力、高位存纪元**打包：`pack_epoch_caps`（`capability.vr`）的计算方式为 `((epoch as UInt32) << 16) | (caps as UInt32)`。请使用 `unpack_epoch` / `unpack_caps`，或引用上的 `.epoch()` / `.capabilities()` 访问器来读取它们，而不要手动移位。

### `FatRef<T>` — 32 字节 {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // 擦除为 Byte；元素类型保留在 `T` 中
    generation: UInt32,
    epoch_and_caps: UInt32,   // 位 0-15：能力；位 16-31：纪元
    metadata: Int,            // 切片长度、动态协议虚表指针等
    offset_from_base: UInt32, // 内部引用时非零
    reserved: UInt32,         // 切片存储格式
};
```

切片快照存储其元素数量以及相对于原始分配的字节偏移量。其存储格式记录元素在内存中相距的距离。`0` 表示 8 字节值槽位，`1`、`2`、`4` 和 `8` 表示紧缩整数，`0x84` 和 `0x88` 表示紧缩浮点数。协议对象的元数据保存其虚表指针。切片操作接受 `FatRef<[T]>`。

对于存活的 CBGR 分配，不安全的 `fat_ref_from_heap` 构造器会从分配头读取代数、纪元和当前权限。请传入已初始化的元素计数、请求的权限以及实际的存储格式。`slice_view` 和 `split_at` 会保留该身份并按字节计算偏移量，包括嵌套切片的情况。

访问元素时请传入原始的类型化后备存储。`read_element` 会复制一个类型实现了 `Copy` 的值。两个访问器函数均接收单元素切片，其中 `with_element` 为共享访问，`with_element_mut` 为独占访问。在下面这个示例中，写入会作用于原始后备存储的索引 3 处。

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

撤销操作同样会借用原始后备存储。持有撤销权时，`snapshot.revoke(backing)` 会使该代次的所有副本与子切片同时失效。重复撤销会返回错误。

物理载体具有如上所示的布局。诸如 `FatRef<[Int]>.size` 之类的字节码查询需要该 C 表示的目标布局证据。缺乏该证据的镜像会报告 `unresolved declared type layout`。

### `AllocationHeader` — 32 字节，缓存行对齐 {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // 偏移  0 — 负载字节数，不含头部
    alignment:      UInt16,   // 偏移  4 — 请求的对齐（校验 <= 4096）
    base_offset:    UInt16,   // 偏移  6 — 头部地址 - malloc 基址
    generation:     UInt32,   // 偏移  8 — 原子操作；释放时递增（高频热路径）
    epoch_and_caps: UInt32,   // 偏移 12 — 原子操作；低位纪元，高位能力
    type_id:        UInt32,   // 偏移 16
    flags:          UInt32,   // 偏移 20
    ref_count:      UInt32,   // 偏移 24 — 原子操作；分配初始为 1
    total:          UInt32,   // 偏移 28 — 前导填充 + 头部 + 负载
};
```

精确占用 32 字节、32 字节对齐，且字段顺序即为字节顺序——在小端序目标平台上，`ALLOCATION_HEADER_EPOCH_OFFSET`（12）与 `_CAPABILITIES_OFFSET`（14）直接索引到头部的 `epoch_and_caps` 中。这一分配头表示形式不同于引用快照。请通过 `load_epoch()` 和 `load_capabilities()` 读取头部字段；引用打包/解包辅助函数仅适用于 `ThinRef` 和 `FatRef` 快照。

该头部前置在每个受 CBGR 追踪的分配之前。由于头部位于对象同一缓存行中（或与之相邻），CBGR 检查通常会命中热 L1 缓存。

### 引用校验 {#reference-validation}

安全访问要求分配元数据在整个校验及随后的内存访问期间保持存活。对于存活的分配，检查会将引用中的非零代数和纪元与分配头进行比较，然后将引用的能力与所有者的当前能力求交集。读取需要 `Read` 权限；修改还需要 `Write` 权限。已撤销的能力无法通过从旧快照创建字段引用来恢复。

在 Tier 1 原生 AOT 中，CBGR 校验（`verum_cbgr_validate_ref`、`verum_cbgr_check`、`verum_cbgr_check_write`、`verum_cbgr_check_fat`）与撤销（`verum_cbgr_invalidate`）在读取代数、纪元或能力字段之前，会先在分配注册表的桶锁保护下验证活跃分配成员资格。在持锁状态下验证成员资格可防止访问未映射或已释放分配（包括已被操作系统解除映射的大页）引发故障，并在无需信号屏蔽或校验后未受检查头部读取的情况下消除并发回收 TOCTOU 竞态。解释器同样会在读取桥接分配头部之前检查其分配注册表。

运行时设计的目标是将 CBGR 检查控制在 15 ns 以下。这是一个性能预算，而非对所有后端的保证，也不是内存安全性的证明。

---

## `Heap<T>` — 独占所有权分配 {#heap-unique-owned-allocation}

`Heap<T>` 和 `Shared<T>` 声明在 `core.base.memory` 中，而非 `core.mem` 中——请从 `core.base` 挂载它们（`mount core.base.{Heap, Shared};`）。此处将其记录在案，是因为它们的布局为 CBGR 三元组（`ptr`、`generation`、`epoch`），且对它们的所有操作均经由 `core.mem` 的分配器。

```verum
Heap.new(value) -> Heap<T>                      // 内存不足时触发 panic
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // 不安全
```

### 所有权 {#ownership}

`Heap<T>` 具有仿射（affine）所有者。按值传递参数会转移该所有权。通过 `&Heap<T>` 或 `&mut Heap<T>` 借用则将所有权保留在调用方。诸如 `let item = Heap.new(value)` 之类的推断绑定与显式类型绑定具有相同的所有权契约。

`into_raw` 将分配的所有权移交给调用方。要回收它，请以原始元素类型将同一指针精确传回 `Heap.from_raw` 一次。

`Heap` 可以拥有一个函数或闭包。其存储的签名包含参数与返回类型、所需的上下文以及函数是否可能挂起。期望不同签名的操作会在存储的回调被释放前失败。闭包会使其捕获的值保持存活，直到最后一个所有者释放它为止。

`List<Heap<T>>` 拥有插入其中的每一项分配。将具名的 `Heap` 值传给 `push` 会转移释放该分配的责任，即使提交该值的函数在列表被读取之前就已返回也是如此。

### 内省 {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // 泄漏内存；返回静态生命周期的可变引用
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // 头部的纪元，而非引用的纪元
```

### 实现的协议 {#implements}

`Deref`、`DerefMut`、`Drop`、`Clone`（当 `T: Clone` 时）、`Debug`、`Display`（两者均在 `T` 实现时可用）、`Eq`、`Ord`、`Hash`、`Default`（当 `T: Default` 时）。

所声明的 `Heap<T>.clone()` 实现会分配一个新的 `Heap`，其中包含 `T.clone()` 的结果。新分配并不会使该结果递归独立：嵌套引用与 `Shared` 句柄仍保留其各自克隆契约所规定的共享关系。参见[复制深度](/zh/docs/language/memory-model#copy-depth)；仅凭 `T: Clone` 既不承诺深度隔离的快照，也不保证在所有后端上受支持。

解释器会在原生 CBGR 分配上拒绝显式的 `Heap.clone()`，并报告载体布局诊断错误；原生 CBGR 分配在解释器中不支持 `Heap.clone()`。[解释器载体检查](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs)。

---

## `Shared<T>` — 原子引用计数 {#shared-atomically-ref-counted}

每次成功调用 `Shared.new(value)` 都会创建一个独立的分配。克隆一个句柄会为同一分配增加一个强所有者。如果 `s` 最初是唯一所有者，则对于 `let copy = s.clone();`，`s.ptr_eq(&copy)` 返回 `true`。强引用计数从 1 升至 2，并在 `copy` 离开作用域时回到 1。

如果某模块声明了自己的 `Shared<T>`，可以使用 `mount core.base.memory.Shared as SharedAllocation;` 导入标准类型。在该模块中，`SharedAllocation.new(37)` 调用标准构造器，而 `Shared.new(36)` 调用本地声明的构造器。

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // 增加引用计数
s.downgrade() -> Weak<T>            // 不增加强引用计数
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1；不反映 weak 计数
s.get_mut() -> Maybe<&mut T>        // 当且仅当 strong == 1 且 weak == 0 时返回 Some
s.make_unique() -> &mut T           // 写时复制；T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // 唯一时返回 Ok
s.ptr_eq(&other) -> Bool            // 指向同一分配，而非相同的值
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

这两个条件有所区别：在一次 `downgrade()` 之后，`is_unique()` 仍为 `true`（强引用计数仍为 1），而由于存在弱引用观察者，`get_mut()` 会返回 `Maybe.None`。

`Weak<T>` 携带相同的三元组，但不会使值保持存活：

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // 当目标存活时返回 Some
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

复制弱句柄会使 `weak_count()` 加 1。丢弃该副本会释放一个观察者。在最后一个强所有者被丢弃后，该分配对其他观察者依然可查询，此时 `upgrade()` 返回 `Maybe.None`。

---

## Allocator 协议 {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

该签名中有两点至关重要：

* 该协议分别接收 **`size` 和 `align`**，而非一个 `Layout` —— `Layout` 是供容器代码使用的辅助类型，不属于此协议的一部分；
* `alloc` 返回一个**三元组** `(ptr, generation, epoch)`，而非裸指针。这些正是直接根据分配器本身的返回值构建已校验 `ThinRef` 所需的指针、代数与纪元组件，而无需再回读分配头。

`GlobalAllocator` 是默认实现；它会将请求转发至下方的 `cbgr_alloc` 及相关函数。

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // 字节数
    public align_: Int,   // 字节数（2 的幂）
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // 无效输入时触发 panic
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // 可失败
    fn from_size(size: Int) -> Layout                       // 自然对齐
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // [T; N] 布局
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // 顺序布局
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` 在无效对齐（非正数或非 2 的幂）或负大小时会触发 panic——在任何信任边界（FFI、反序列化输入）处请使用 `try_from_size_align`。

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // 人类可读描述
```

实现了 `Display`（经由 `.message()` 路由）、`Debug` 和 `Eq`（按变体比较；携带负载的变体会比较负载）。

### 默认分配器 — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

原始释放和调整大小需要 `unsafe` 作用域。调用方独占该存活内存块，并在调整大小时提供其原始大小；成功后应停止对旧地址的所有使用。调整大小失败时，原分配仍保持可用。`cbgr_dealloc` 会从分配头中读取大小。

### 上下文作用域分配器 {#context-scoped-allocator}

函数通过声明 `using [AllocationContext]` 来使用调用方的分配器。使用 `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);` 绑定实例。嵌套作用域可以提供自己的实例，离开该作用域后会恢复外层的提供者。

`alloc`、`alloc_zeroed` 和 `realloc` 返回可写原始指针、分配代数以及纪元。请将该指针传回同一分配器。对于 `MemStackAllocator`，`reset()` 使已保留的字节可用于复用，`shutdown()` 则释放后备内存块。请先结束所有未决指针的使用。该竞技场（arena）只有一个所有者，丢弃它会释放后备内存块。

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

定宽原始存储（`store_byte`、`store_i32`、`store_i64` 以及原始 `*ptr = value`）在 Tier 1 AOT 与 Tier 0 下均原生跟踪局部槽位写权限，拒绝通过源自只读借用的指针执行写入，同时在 `retain_copy` 期间保留已持有分配的写权限。

### Slab 堆统计信息 {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` 创建一个显式堆（与 `TieredAllocator`、`SimpleAllocator` 及 `MemStackAllocator` 并列）。其 `stats() -> AllocStats` 快照统计成功分配次数、释放次数、直接大块映射次数、累计请求字节数以及当前已映射的 slab 页数。进程范围的 `mapped_slab_pages()` 统计这些堆中已映射的 slab 数量。空页可以保持映射状态以供复用。在所有者上调用 `release_empty_pages()` 可回收已归还的槽位并取消映射空页，成功时返回所释放的页数。

对于直接从 `cbgr_alloc` 或 `cbgr_realloc` 获得的存活内存块，不安全的 `get_header_from_ptr` 可读取其内联 CBGR 头部。

---

## 内存对齐 {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

不存在 `is_aligned(value, align)` —— 请使用 `align_down(value, align) == value` 进行测试。指针级的对齐谓词位于 `core.intrinsics.memory` 中（`ptr_is_aligned`、`ptr_is_aligned_to`）。

---

## 危险指针 {#hazard-pointers}

读取线程调用 `acquire_hazard(ptr)`，重新检查提供该指针的共享源，并在整个访问期间保持返回的 `HazardGuard` 存活。每个线程最多可持有 8 个守卫。丢弃守卫会立即释放其槽位以供按任意顺序复用。消费型方法 `guard.release()` 会显式结束保护，而 `guard.release_in_place()` 则会幂等地清除发布记录（供 `ThinRefGuard<T>` 等包装类型的析构器使用）。

拥有线程在精确调用一次 `unsafe { retire_hazard(ptr, size); }` 之前，会先将该分配从共享发布位置移除。请传入从 `core.mem.allocator.cbgr_alloc` 或底层内建函数 `core.intrinsics.runtime.cbgr.cbgr_allocate` 获得的内存块及其原始正数大小。扫描操作会在最后一个保护该地址的守卫被丢弃后释放底层的 CBGR 存储。`force_reclaim_all()` 扫描所有线程的待处理退役项。`cleanup_thread_hazards()` 释放调用线程的注册信息；仍然存活的守卫将继续保护其对应的分配。

通过 `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` 或 `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` 进行的受检解引用会返回一个作用域受限的 `affine` 守卫 `ThinRefGuard<T>`（实现 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 和 `Drop`）。在拒绝空指针和缺失读能力后，`try_deref` 会以 `SeqCst` 内存序发布风险指针，随后在包括 AOT 在内的所有执行层级上运行完整的代数与纪元校验（不存在仅检查空指针的绕过路径），并在 `ThinRefGuard<T>` 内部持续保留该已发布风险槽位直至守卫被释放。通过 `*guard` 或 `guard.as_ref()` 派生的借用会静态绑定至该守卫的作用域（逃逸借用会被 `E312` 拒绝）。`Heap<T>.drop` 与 `cbgr_dealloc` 通过 `core.mem.hazard` 协同退役：代数立即撤销，而载荷析构与物理释放则推迟至所有活跃风险守卫释放之后，并在最后一个保护性守卫被释放时确定性地完成回收。

### 危险域、守卫与 CBGR 退役 API {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`、`HazardStats`、`acquire_hazard`、`retire_hazard`、`hazard_stats` 与 `force_reclaim_all` 在 `core.mem` 中重导出。`HazardDomain`、`GLOBAL_HAZARD_DOMAIN`、`hazard_domain_active`、`retire_cbgr_raw`、`retire_cbgr_with_drop`、`cleanup_thread_hazards` 以及调优常量请直接从 `core.mem.hazard` 挂载。

```verum
// 进程级危险域句柄（从 core.mem.hazard 挂载）
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel 取并加；返回先前的纪元
    public fn current_epoch(&self) -> Int;   // Acquire 读取
}

// 快速路径检查：一旦有任意线程发布了危险指针即为 true
public fn hazard_domain_active() -> Bool;

// 仿射单槽位发布守卫
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // 幂等；若有待处理退役项则触发回收
}

// 获取、退役、回收与线程清理
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| 函数 | 行为 |
|---|---|
| `retire_hazard(ptr, size)` | 使 CBGR 代数失效，并将 `ptr`（来自 `cbgr_alloc` 或 `core.intrinsics.runtime.cbgr.cbgr_allocate`）入队等待延迟执行 `cbgr_deallocate`；当达到 `RETIRED_THRESHOLD` 时触发 `force_reclaim_all()`。若 `ptr` 为空或 `size <= 0` 则触发 panic。 |
| `retire_cbgr_raw(ptr)` | 供 `cbgr_dealloc` 使用。当没有活跃的危险域时直接走快速路径调用 `cbgr_deallocate`；否则先撤销代数（`SeqCst`），若未受保护则立即释放，若有任意存活的 `HazardGuard` 固定了 `ptr` 则入队延迟释放。 |
| `retire_cbgr_with_drop(ptr, drop_fn)` | 供 `Heap<T>.drop` 使用。先撤销代数（`SeqCst`），随后在未受保护时立即运行 `drop_fn(ptr)` 与 `cbgr_deallocate`，或推迟载荷析构与释放直至最后一个保护性守卫被释放。 |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | 原子地推进或读取危险域的纪元计数器（`AcqRel` / `Acquire`）。 |

### 可观测性 — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // 所有线程中受保护的不同非空地址数量
    retired_count:   Int,    // 所有线程中待处理的退役数量
    thread_count:    Int,    // 已注册线程数
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### 常量 {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // 每线程槽位数
const RETIRED_THRESHOLD:          Int = 64;     // 均摊扫描开销
const MAX_THREADS:                Int = 256;    // 全局上限
```

---

## 纪元管理器 {#epoch-manager}

存在一个全局管理器，通过静态变量 `GLOBAL_EPOCH` 而非 `global()` 构造器访问：

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// 封装同一静态变量的模块级包装函数 —— 优先使用这些函数。
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

全局纪元与回绕计数器从记录代际变更的同一管理器中读取。推进操作会先更新计数器，再调用已注册的回调。管理器在持锁状态下对回调列表制作快照，随后释放锁再调用这些回调。移除回调会阻止它进入后续的快照。

`MemHeaderView.from_header(&header)` 在创建快照时捕获分配标志。即使头部随后发生变更，在该快照上调用 `flags()` 仍返回捕获到的值。

纪元匹配是快照校验中独立的一部分。解释器桥接分配器与原生 CBGR 分配器使用有界的代数签发器：分配在耗尽时会拒绝分配而非回绕，退役分配会将其代数置零。显式代数请求使用同一签发器，并在耗尽时引发运行时失败；它不会撤销现有分配。这些规则并不能使已释放的元数据变为可安全访问。

对于标准库的纪元管理器：

* 计数器为 **`UInt64`**，但只有其低 16 位会进入引用 —— 这就是 `epoch_and_caps` 中的 `EPOCH_MAX: UInt16 = 0xFFFF` 一半；
* 只有当某处调用 `increment_epoch()` 时它才会推进，而非依赖定时器。`DEFAULT_SYNC_INTERVAL = 1000` 指的是每线程 `EpochCache` 在重新加载之间经历的**检查次数**，而非毫秒数。

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// 仅用于测试的确定性纪元控制
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## 能力位（Capabilities） {#capabilities}

`core.mem.capability`（在 `core.mem` 中完整重导出）定义了携带在每个 `ThinRef` 与 `FatRef` 低 16 位中的单调能力格。能力只能被衰减（收窄）——一旦移除，若不通过更高权限的所有者创建新引用，便无法恢复该权限。

```verum
// 原始位标志，每项能力占一位。
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // 位 8..15 未分配

// 具名组合，基于上述位定义。
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// 基于相同八个内存能力位的类型安全包装。
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### 能力辅助函数（`core.mem.capability`） {#capability-helpers-core-mem-capability}

以下所有辅助函数均从 `core.mem` 重导出：

| 类别 | 函数 | 语义 |
|---|---|---|
| **包含判断** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | 当 `(flags & cap) != 0` 时返回 `true`。 |
| **包含判断** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | 当 `required` 中的每位均存在于 `flags` 中时返回 `true`。 |
| **衰减** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | 仅保留 `flags & mask` 中的位（单调收窄）。 |
| **衰减** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | 清除指定的位（`flags & !to_remove`）。 |
| **谓词** | `can_delegate(flags: UInt16) -> Bool` | 测试 `CAP_DELEGATE`。 |
| **谓词** | `can_revoke(flags: UInt16) -> Bool` | 测试 `CAP_REVOKE`。 |
| **谓词** | `is_borrowed(flags: UInt16) -> Bool` | 测试 `CAP_BORROWED`。 |
| **谓词** | `can_mutate(flags: UInt16) -> Bool` | 需要**同时**具备 `CAP_MUTABLE` 与 `CAP_WRITE`。 |
| **谓词** | `can_execute(flags: UInt16) -> Bool` | 测试 `CAP_EXECUTE`。 |
| **委托** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | 当且仅当 `can_delegate(parent_caps)` 且 `has_all_capabilities(parent_caps, requested)` 时返回 `Maybe.Some(requested)`；否则返回 `Maybe.None`。 |
| **撤销** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | 当且仅当 `can_revoke(caps)` 时返回 `Maybe.Some(caps & !to_revoke)`；否则返回 `Maybe.None`。 |
| **预设** | `owned_capabilities() -> UInt16` | 返回 `CAP_OWNED`。 |
| **预设** | `shared_borrow_capabilities() -> UInt16` | 返回 `CAP_BORROW_SHARED`。 |
| **预设** | `mutable_borrow_capabilities() -> UInt16` | 返回 `CAP_BORROW_MUT`。 |
| **校验** | `validate_read(flags: UInt16) -> Bool` | 需要 `CAP_READ`。 |
| **校验** | `validate_write(flags: UInt16) -> Bool` | 需要同时具备 `CAP_WRITE` 与 `CAP_MUTABLE`。 |
| **校验** | `validate_execute(flags: UInt16) -> Bool` | 需要 `CAP_EXECUTE`。 |
| **打包解包** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | 将纪元打包在位 16..31，将能力打包在位 0..15。 |
| **打包解包** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | 从引用字中提取高 16 位纪元。 |
| **打包解包** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | 从引用字中提取低 16 位能力。 |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // 无 CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

嵌入在引用 `epoch_and_caps` 字段的**低** 16 位中 —— `unpack_caps` 即 `(epoch_and_caps & 0xFFFF) as UInt16`。`Database with [Read]` 会编译为仅设置了 `CAP_READ` 的引用；尝试调用写入方法时，会在编译期与该方法所需的能力集进行比对检查并报错。

---

## `GenerationalArena` {#generationalarena}

一种**基于字节的碰撞指针分配区（bump arena）**，而非槽位映射（slotmap）：它不是泛型的，返回原始地址（`Int`）而非类型化句柄，并且没有 `ArenaHandle`、`insert`、`get` 或 `remove`。不会单独释放任何对象 —— `reset()` 会释放所有已退役块、复用活跃缓冲区，并递增一个共享代际计数器，以一次性使指向该分配区的所有未决引用失效。

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // 地址；失败时为 0
a.alloc_aligned(size: Int, alignment: Int) -> Int // 此路径不会自动扩容
a.reset()                     // 释放已退役块，复用活跃缓冲区，递增代数
a.destroy()                   // 释放所有块并标记分配区已销毁

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// 在同一代数内跨块保存并回滚碰撞指针位置。
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // 若快照陈旧或期间调用过 reset() 则返回 false
```

### 分块固定扩容 {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` 通过 `ArenaConfig.fixed(capacity)` 创建一个固定大小的分配区。当使用可扩容的 `ArenaConfig`（例如 `ArenaConfig.default()` 或 `ArenaConfig.custom(initial, max, growth)`）构造时，`alloc(size)` 采用**分块固定扩容（chunked pinning growth）**：当活跃块无法满足分配请求时，分配区会分配一块全新的清零块，并将前一块原地固定，而不是搬迁或释放原有内存。因此，既有的原始指针与内部 `ArenaRegion` 句柄在扩容后仍于其精确地址处保持有效，直至通过 `restore()` 回滚、经由 `reset()` 失效或调用 `destroy()` 释放。

- `alloc(size)` 在所有存活块上的累计容量上限为 `config.max_capacity`；在 `ArenaConfig.custom` 中将 `max_capacity == 0` 设为**无界扩容**（仅受限于操作系统分配与整数边界）。
- `alloc_aligned(size, alignment)` **不会**触发自动扩容——当对齐后的分配超出活跃块容量（或 `alignment` 非正数、非 2 的幂）时返回 `0`。当分配需要高于 `ARENA_ALIGNMENT` 的对齐要求时，请预先设定足够的初始容量。
- `used()` 和 `capacity()` 报告**所有存活块**（活跃块加已退役固定块）的合计值。
- `remaining()` 报告扩容前**活跃块**的剩余字节数（`active_capacity - active_used`）。
- `contains_ptr(ptr)` 同时检查活跃块和所有已退役固定块中的地址归属（仅作地址检查，不校验代数）。

### 快照、重置与销毁 {#snapshots-reset-and-teardown}

`snapshot()` 跨块捕获分配区的当前位置（总已用字节数、活跃块索引、活跃块偏移量、分配计数、代数及回滚修订号）。若在拍摄快照后分配区发生过扩容，`restore(snap)` 会跨块边界执行回滚：释放当前活跃块及所有较新的已退役块，将快照对应的块恢复为活跃块，并回退其碰撞指针和 `alloc_count`。当快照陈旧（属于不同分配区、期间调用过 `reset()` 或 `destroy()`，或快照来自已被丢弃的回滚分支）时，`restore` 返回 `false`。

`restore` 会在**不**递增代数的情况下执行回滚，因此指向已回滚区间的原始引用在地址上失效（且被释放的块会被取消映射），但不会触发 CBGR 代数检查失败；内部 `ArenaRegion` 句柄同时记录回滚修订号，从而保证已被丢弃的分配绝不会重新生效。`reset()` 才是推进代数以便 CBGR 检测陈旧引用的操作：它会释放所有已退役块、清零退役块统计，将活跃缓冲区的碰撞指针与 `alloc_count` 重置为 `0`（同时保留活跃缓冲区的映射以供复用），并递增 `generation` 和 `reset_count`。

`GenerationalArena` 没有 `Drop` 实现：请显式调用 `destroy()` 以同时释放已退役块和活跃缓冲区，并将分配区标记为已销毁（`is_destroyed() == true`）。

`GenerationalArena` **并未**实现 `Allocator` —— 要在某个作用域内安装碰撞指针分配器，请使用 `MemStackAllocator`（参见[上下文作用域分配器](#context-scoped-allocator)）。

分配区适用于以下场景的惯用法：
- AST 语法树（解析器生命周期）
- 游戏引擎对象（帧作用域）
- 请求作用域数据（Web 服务器任务）

### 配置 — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // 字节数
    max_capacity:     Int,    // 字节数；0 = 无界扩容
    growth_factor:    Int,    // 百分比；200 = 扩容时翻倍
};
```

| 构造器 | 初始容量 / 最大容量 / 增长因子 |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100%（不扩容） |
| `ArenaConfig.custom(initial, max, growth)` | 显式字节数；`max == 0` 允许无界扩容 |

### 错误 — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // 人类可读的格式化文本
```

实现了 `Display`（经由 `.message()` 路由）、`Debug`（渲染变体名及花括号内的负载）、`PartialEq` 和 `Eq`。

### 常量 {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = 翻倍
const ARENA_ALIGNMENT:        Int = 8;            // 64 位字长
const ARENA_GEN_INITIAL:      Int = 1;            // 与 CBGR GEN_INITIAL 一致
```

---

## 段分配器（内部） {#segment-allocator-internal}

```verum
// 分区常量
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// 切片状态字节
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// 段类型
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // 别名
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // 与单切片 SliceInfo 配合使用
```

分配按约 12.5% 的间隔划分为 `BIN_COUNT`（73）个尺寸分级（见 `size_class.vr` 中的 `SIZE_CLASSES`、`BIN_HUGE`、`BIN_FULL`、`QUEUE_COUNT`、`SMALL_SIZE_MAX`、`MEDIUM_SIZE_MAX`、`LARGE_SIZE_MAX`、`HUGE_SIZE_THRESHOLD`、`PageKind`、`SizeClassStats`，以及辅助函数 `size_to_bin`、`bin_to_size`、`slices_for_bin`、`page_size_for_bin`、`blocks_per_page`、`aligned_size`、`is_small_size`、`is_medium_size`、`is_large_size`、`is_huge_size`、`page_kind_for_bin`、`optimal_bin` 和 `fragmentation_percent`）。小对象通过 `segment_alloc` 来自线程本地段；中型和大型分配则单独记账管理。

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// 生命周期
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// 空闲链表指针编码密钥（由 `core.mem` 重导出）
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// 分配（Tier 0：通过 CBGR `cbgr_alloc` 而非直接分配）
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// 可观测性
get_heap_stats() -> HeapStats
```

`heap_alloc` 返回 `(ptr, generation, epoch)`。对于 slab 分配，代数为该页的基础代数加上其槽位计数器。专用的巨型分配则从段头中获取这两个值。请将保存的代数与纪元传递给 `heap_free_validated`。每次堆操作会在调用期间借用当前线程的堆。通过 `get_heap` 获取可变引用的调用方必须在下一次堆操作或关闭之前释放该引用。首次分配会从操作系统获取当前线程 ID；若 ID 不可用，则产生 `ThreadIdUnavailable`。读取统计信息不会触动未初始化的堆。

`init_encoding_keys()` 通过 `core.sys.common.random_bytes` 从操作系统熵源为进程堆指针编码密钥（`ENCODE_KEY`）播种，执行最多 2 次的有界非零重试，并使用原子比较交换（`AcqRel`/`Acquire`）完成安装。该调用是幂等的，且每个已初始化的 slab 页各自持有其选定的密钥，因此重试熵源不会使现有空闲链表指针失效。`encoding_keys_are_seeded() -> Bool` 是一个 1 位状态谓词，在不泄露任何密钥位的前提下报告进程堆指针编码密钥是否已完成播种。两个函数均由 `core.mem` 重导出。

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // 所有字段为零 —— 引导初始化器
```

### 错误 — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | 人类可读描述 |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | `From` 实现 |

实现了 `Display`（经由 `.message()` 路由）、`Debug` 和 `Eq`（按变体比较；携带负载的变体会比较负载）。

### 常量 {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128（无锁快速路径）
const PAGE_HEADER_SIZE:          Int    = 128;   // 声明于 size_class.vr，
                                                 // blocks_per_page 在其中使用它

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

每个线程拥有自己的堆。跨线程释放会将归还的内存块添加到其所属页的原子链表中。

每个 slab 页为其 `HeapPageHeader` 保留 128 字节（`PAGE_HEADER_SIZE`）。其连续的块存储区之后紧跟每个块一个字节的代数记录。`blocks_per_page(bin)` 同时计入了这两个区域。一个 64 KiB 的页可容纳 7,267 个 8 字节块。

`PageQueue.peek()` 返回队首页的映射地址。不安全方法 `push_front`、`push_back` 和 `remove` 要求独占拥有队列。已链接的页在被移除前必须始终映射在同一地址上。移除属于另一个队列的页会返回 `false` 并保持两个队列不变。

---

## CBGR 错误类型 {#cbgr-error-types}

引用校验接口返回两种错误类型：`UseAfterFreeError` 记录类型和 4 变体的 `RevocationError` 和类型。

### `UseAfterFreeError` — 记录类型 {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` 返回存储在该引用中的代数和纪元。当检查同时观测到这两个值时，`actual_snapshot()` 返回 `Maybe.Some((generation, epoch))`。空引用、能力拒绝、所有者不匹配或仅返回布尔值的分配检查则会携带 `Maybe.None`。`type_name()` 标识值类型。`message()` 描述拒绝原因。实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`。

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

当两个观测值均可用时，请使用 `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`。`null_pointer(type_name)` 和 `capability_violation(capability, type_name)` 构造相应的诊断错误。`Display` 和 `Debug` 均包含该消息。

### `RevocationError` — 4 变体和类型 {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`。

---

## 能力审计环形缓冲区 {#capability-audit-ring}

CBGR 系统将每次能力状态转换记录为一条 `CapEvent`，并提交到一个无锁单生产者/多消费者（SPMC）环形缓冲区（`cap_audit_ring.vr`）中。观察者——如 panic 事后处理器、运行时监控器以及调试器 UI——通过 `recent(n)` 读取最近的事件。

### `CapEventKind` — 6 变体标签 {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // 能力被撤销（例如 write → read）
    | Attenuate      // 能力收窄（保留子集）
    | RefIncr        // 引用计数递增
    | RefDecr        // 引用计数递减
    | GenBump        // 代数字段递增（释放路径）
    | EpochAdvance   // 防回绕的纪元递增
    ;
```

### `CapEvent` — 8 字段记录 {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // 提交时由环形缓冲区分配；0 = 未提交
    ptr_id:              UInt64,    // CBGR 用户指针地址，用作稳定 ID
    generation_before:   UInt32,
    generation_after:    UInt32,    // 当事件不递增代数时两者相等
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // 当事件不触及能力时两者相等
    timestamp_ns:        UInt64,    // 单调时钟；不支持时为 0
};
```

最后一个字段是**时间戳**，而非纪元——环形缓冲区记录的是转换发生的时间，纪元并非事件的一部分。

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | 返回 `seq=0` |
| `event.bumped_generation() -> Bool` | 对于 `Revoke` 与 `GenBump` 为 true |

`bumped_generation()` 是**类型驱动**而非差值驱动的：当且仅当事件类型为 `Revoke` 或 `GenBump` 时返回 `true`，无论前后的代数值是否恰好不同。这种基于意图的语义与文档注释契约相符，并已固定在审计测试套件中。

### 环形缓冲区 API {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // 2 的幂以便高效取模

is_enabled() -> Bool
enable()                                         // 幂等
disable()
count() -> UInt64                                // 自重置以来预留的最新序号
recent(n: Int) -> List<CapEvent>                 // 上限为 min(n, 环形填充量)

// 每个写入函数仅接收自身类型可能修改的字段，并各自返回提交序号（禁用时返回 0）。
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // 全局事件；ptr_id = 0

commit(event: CapEvent) -> UInt64                // 写入器的共享尾指针
```

`count()` 返回最新预留的序号。读取该计数器时，写入方可能仍在发布该事件。禁用记录会保留计数器与已有条目。

`recent(n)` 最多检查 256 个槽位，并按序号升序返回事件。非正数请求返回空列表。读取方在复制负载时会占用一个槽位，并跳过正在被占用或已被覆写的槽位。每个返回的事件都是独立快照，因此后续提交或测试重置都不会破坏已返回的内容。

在伞形模块根路径 `core.mem` 下，这些无前缀的环形缓冲区辅助函数被重导出为 `commit_cap_event`、`recent_cap_events`、`cap_event_count`、`enable_cap_audit`、`disable_cap_audit` 与 `cap_audit_is_enabled`。

---

## 只读诊断接口 {#read-only-diagnostics}

`core.mem.diagnostics` 是内省接口——不包含任何修改操作。供 panic 事后处理器、运行时监控器以及调试器集成使用。

### `MemHeaderView` — 分配头快照 {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 头部 epoch_and_caps 的低 16 位
    capabilities: UInt16,   // 同一字的高 16 位
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — 栈追踪条目 {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // 符号化失败时为空
    file:                Text,   // 源码映射未命中时为空
    line:                Int,    // 从 1 开始；0 = 未知
    column:              Int,    // 从 1 开始；0 = 未知
    instruction_pointer: UInt64, // 0 为“无栈帧”哨兵值
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // 未符号化栈帧
}
```

### 函数 {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

生产者侧的接入（在每次 `cbgr_alloc` 时由分配器写入 `MemHeaderView` 快照，以及从 VBC（Verum 字节码）调试信息中填充调用栈）归属于 CBGR 分配器和解释器调试器——这些部分单独测试。

---

## 原始内存操作 {#raw-memory-operations}

存在两组互不兼容的操作族。

`core.intrinsics.memory` —— 接收引用，直接降级为同名 LLVM 内建指令（intrinsic）：

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // 支持重叠内存
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` —— 接收**原始地址**，并带有以 Verum 编写的解释器回退实现，供持有原始地址而非引用的代码使用：

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // 支持重叠内存
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // NUL 结尾
fn strcmp(a: Int, b: Int) -> Int
```

两者均会绕过 CBGR。仅应在分配器实现、FFI 边界或您能通过其他方式证明安全性的场景中使用。

当 8 字节原始字操作（`ptr_read`、`ptr_write`）访问从 `List<Int>.as_ptr()` / `as_mut_ptr()` 或 `Deque<Int>` 值槽堆底层存储导出的指针时，运行时会在 Tier 0 和 Tier 1 中追踪导出的底层存储范围（保持 Verum 值槽编解码一致，并在释放底层存储前撤销映射），同时不改变原始 `cbgr_alloc` 内存、紧凑 `List<Byte>` 或外部缓冲区的普通机器字语义。

`core.base.memory.zero(&mut first, count)` 需要 `unsafe` 作用域。调用方需提供覆盖 `count` 个连续值的独占可写分配，并保证全零字节对每个值而言都是有效表示。`count` 必须为非负数，且总字节数必须能放入 `Int` 中。该操作会直接覆写原有值，而不会运行其析构器。

---

## 常量 {#constants-3}

```verum
// AllocationHeader 布局与标志位（core.mem.header）
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// AllocationFlags 位常量
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // 纪元缓存重同步周期

const SSO_CAPACITY:    Int = 23;              // core.text — 内联容量
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB，
                                              // 即 16 个 4 KiB 的操作系统页
```

此处的 `PAGE_SIZE` 是**分配器**的页大小，而非操作系统页大小；4096 字节的操作系统页常量位于 `core.sys.common.PAGE_SIZE`（类型为 `USize`）。

---

## 错误 {#errors}

这三种错误类型各自只在上文中声明一次：`UseAfterFreeError` 和 `RevocationError` 位于[CBGR 错误类型](#cbgr-error-types)，`AllocError` 位于[分配器协议](#allocerror)。

发生 CBGR 违规时，运行时会：
1. 构造带有完整诊断上下文的 `UseAfterFreeError`。
2. 调用已安装的 panic 处理器（默认行为：打印栈追踪并中止）。

---

## CBGR 执行层级 {#cbgr-execution-tiers}

`core.mem` 自有的选择器为 `CbgrTier` —— 它有四个变体，而非两个，并且不存在 `ExecutionMode` 或 `current_mode()`：

```verum
type CbgrTier is
    | Interpreter    // 完整校验
    | BaselineJit
    | OptimizingJit
    | Aot            // 最小化校验
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

运行时探测函数位于 `core.intrinsics.runtime.tier` 中：

```verum
fn is_interpreted() -> Bool    // 仅在 VBC 解释器下为 true
fn get_tier() -> UInt8         // 0 = VBC, 1 = 基线 JIT,
                               // 2 = 优化 JIT, 3 = AOT
```

在 AOT 模式下，这两者均为编译期常量。执行层级影响的是 CBGR 检查的生成方式，而非是否运行检查：

- **解释器**：每次解引用都会通过 VBC 的 `Deref` / `DerefMut` 操作码执行软件检查 —— 这是默认安全的路径，因为解释器会无视引用的静态 CBGR 层级而校验每一个引用。
- **AOT**：每个 CBGR 层级在 LLVM IR 中降级为不同的代码序列。Tier 0 引用会生成“加载-比较-分支”模式；经逃逸分析证明安全的 Tier 1 引用会被消除为直接加载（0 ns）；Tier 2 的 `&unsafe T` 引用直接编译为无检查的加载指令。

两者之间不存在 JIT 层级；Verum 程序要么运行在解释器中，要么作为 AOT 编译的原生代码运行。`CbgrTier.BaselineJit`、`CbgrTier.OptimizingJit` 以及 `get_tier` 的返回值 `1` / `2` 是既不会被选择也不会被返回的保留名称 —— 请将非零层级视为“已编译”，而非“JIT 编译”。

---

## 另请参阅 {#cross-references}

- **[语言指南 → 内存模型](/zh/docs/language/memory-model)** —— 面向用户的模型说明。
- **[语言指南 → 引用](/zh/docs/language/references)** —— `&T` / `&checked T` / `&unsafe T`。
