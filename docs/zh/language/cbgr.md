---
sidebar_position: 12
title: CBGR
description: "Verum 文档：CBGR（基于能力与代际的引用）。"
locale: "zh"
canonicalId: "language/cbgr"
canonicalSha256: "4045b81ce4a3b72c"
slug: "/zh/docs/language/cbgr"
---

# CBGR —— 基于能力与代际的引用 {#cbgr-capability-based-generational-references}

**CBGR（基于能力与代际的引用）**是 Verum 针对 `&T` 引用的默认内存安全机制。它能在运行时以每次解引用约 **15 纳秒**的开销检测释放后使用（use-after-free）与双重释放（double-free）——比 `malloc` 更快，比寄存器访问稍慢。

本页阐述其核心思想。有关数据结构的细节，请参阅**[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)**。

## 问题背景 {#the-problem}

当对象已被释放后仍对其指针进行解引用时，手动内存管理就会发生崩溃。垃圾回收通过“在无人能访问到对象之前拒绝释放”来解决这一问题，但代价是延迟毛刺与失去控制权。

Verum 希望同时兼得控制权*与*安全性。CBGR 正是这一权衡的产物。

## 一段话概括核心思想 {#the-idea-in-one-paragraph}

每一次堆分配都携带一个包含**代际计数器**（generation counter）的小型**头部**（header）。每一个引用都包含一份它在签发时所对应代际的副本。当你进行解引用时，运行时会比较这两者。如果它们匹配，说明该对象仍然是你当初获得引用时的那个对象，访问继续进行；如果它们不同，说明该对象已被释放（或被吊销），访问将被拒绝。

## 引用的结构 {#what-a-reference-looks-like}

**`ThinRef<T>` —— 16 字节：**

| 偏移量 | 大小  | 字段            | 用途                                 |
|-------:|------:|-----------------|--------------------------------------|
|      0 | 8 B   | `pointer`       | 对象地址                             |
|      8 | 4 B   | `generation`    | 签发时对应的代际计数器               |
|     12 | 4 B   | `epoch / caps`  | 作用域纪元（epoch）+ 能力位向量      |

对于非定长类型、切片、协议对象以及内部引用，运行时使用 `FatRef<T>`——共 32 字节。它在 `ThinRef` 之上叠加了三个字段：一个 8 字节的元数据字（切片的长度或 `dyn` 的虚表指针）、一个 4 字节的偏移量（用于内部引用），以及一个 4 字节的保留字段（用于对齐及未来扩展）。

## 头部的结构 {#what-a-header-looks-like}

**`AllocationHeader` —— 32 字节，缓存行（32 字节）对齐，紧邻放置于对象负载之前：**

| 偏移量 | 大小  | 字段            | 用途                                 |
|-------:|------:|-----------------|--------------------------------------|
|      0 | `u32` | `size`          | 负载大小（字节）                     |
|      4 | `u32` | `align`         | 负载对齐要求                         |
|      8 | `u32` | `generation`    | 在释放/吊销时递增                    |
|     12 | `u16` | `epoch`         | 作用域纪元                           |
|     14 | `u16` | `capabilities`  | 能力标志位                           |
|     16 | `u32` | `type_id`       | 运行时类型标识符                     |
|     20 | `u32` | `flags`         | 标记/固定/冻结位                     |
|     24 | `u64` | `reserved`      | 保留供未来使用                       |

`generation`（u32）与 `epoch`（u16）的布局经过精心编排，使它们在快速路径上可以合并为单次 64 位原子加载；释放对象时会以 `Release` 内存序递增该字，而每个读取者在比较前都会执行一次 `Acquire` 加载。确切的位布局请参阅**[架构 → CBGR 内部原理](/zh/docs/architecture/cbgr-internals#allocationheader)**。

## 检查过程 {#the-check}

```
fn deref(r: ThinRef<T>) -> &T {
    let hdr = header_of(r.pointer);
    if hdr.generation != r.generation {
        panic_use_after_free();
    }
    unsafe { &*r.pointer }
}
```

三次加载、一次比较、一次条件分支。在 `production_targets` 基准测试（x86_64，release 构建）上，该操作实测仅需 **1.2–1.7 ns**——远低于 ≤ 15 ns 的设计目标，该目标记载于项目自身的 [`CLAUDE.md`](https://github.com/verum-lang/verum/blob/main/CLAUDE.md)（三层引用模型）中。机制本身则详细描述于[架构 → CBGR 内部原理](../architecture/cbgr-internals.md)。

在 Tier 1 原生 AOT 中，运行时校验（`verum_cbgr_validate_ref`、`verum_cbgr_check`、`verum_cbgr_check_write`、`verum_cbgr_check_fat`）与撤销（`verum_cbgr_invalidate`）在读取代数、纪元或能力字段之前，会先在分配注册表的桶锁保护下验证活跃分配成员资格。这可防止访问未映射或已释放分配（包括已被操作系统解除映射的大页）引发故障，并在无需信号屏蔽或校验后未受检查头部读取的情况下消除并发回收 TOCTOU 竞态。

通过 `ThinRef<T>.try_deref` 或 `deref_thin` 进行的受检解引用会返回一个作用域受限的 `affine` 守卫 `ThinRefGuard<T>`（实现 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 和 `Drop`）。在拒绝空指针和缺失读能力后，它会以 `SeqCst` 内存序发布风险指针，随后在包括 AOT 在内的所有执行层级上运行完整的代数与纪元校验（不存在仅检查空指针的绕过路径），并在释放前的所有读取期间持续保留该风险槽位，从而将派生借用静态绑定至守卫作用域。`Heap<T>.drop` 与 `cbgr_dealloc` 会立即撤销代数，同时将载荷析构与物理释放推迟至活跃风险守卫释放之后，并在最后一个保护性守卫被释放时确定性地完成回收。

## 为何不直接做边界检查？ {#why-not-just-bounds-check}

边界检查可以防止越界索引，但它对释放后的悬垂指针无能为力。相反，CBGR 可以防止悬垂指针访问，但本身并不对索引做边界检查。两者是正交的安全机制——Verum 同时使用这两者。

## 代际回绕 {#generation-wraparound}

代际计数器为 32 位。若按每纳秒分配一个对象计算，大约 4.3 秒就会发生回绕。为了防止在旧引用仍指向某一代际时复用该代际号，分配器引入了**纪元**（epoch）：线程局部的纪元计数器会周期性推进，跨越纪元边界的引用会被统一判为失效。这一切均由运行时自动处理。

## 能力位 {#capability-bits}

引用的 `epoch / caps` 字在纪元标识与**八个能力位**之间进行划分，这八个能力位来自一个固定集合，并遵循**单调衰减**（monotonic attenuation）原则（能力在引用传递过程中只能被移除）：

| 位 | 名称 | 含义 |
|----|------|------|
| 0 | `READ`       | 允许读取（对所有存活引用均置位） |
| 1 | `WRITE`      | 允许写入 |
| 2 | `EXECUTE`    | 目标可被调用 |
| 3 | `DELEGATE`   | 可移交给另一个上下文 |
| 4 | `REVOKE`     | 持有者可吊销尚存的副本 |
| 5 | `BORROWED`   | 这是借用，而非所有者 |
| 6 | `MUTABLE`    | `&mut` 语义（独占访问） |
| 7 | `NO_ESCAPE`  | 优化提示 —— 不可逃逸 |

这就是 `Database with [Read]` 在运行时成为具体值的方式——`Database` 引用的 `Write` 位被清零，因此调用 `Database.write(...)` 时会触发一次仅由一条 AND 指令加一条分支指令构成的能力检查（约 1 ns）并失败。

在编译期会对方向性进行检查，并且正反两种情况都经过了对照验证：

    在需要 [Read] 处传入 [ReadWrite] 值        允许
    在需要 [ReadWrite] 处传入 [Read] 值        error<E411>

`ReadWrite` 授予 `Read` 与 `Write`，而 `Admin` 授予全部权限，因此放弃能力无需任何仪式——直接传入值即可。而尝试获取能力则会被拒绝：“能力只能被交出，绝不能被索取”。

在调用点，衰减直接根据参数所声明的能力集自动完成。引用也可以通过 `r.attenuate(Capability.ReadOnly)` 或 `r.attenuate(Capability.ReadWrite)` 显式衰减，编码权威的 CBGR 能力位掩码（`READ` 或 `READ | WRITE`），并在 Tier 0（VBC 解释器）与 Tier 1（原生 AOT）上针对 `ThinRef`、`FatRef`、投影槽位以及暴露的字段借用强制执行单调不拓宽。对只读或已衰减的引用应用 `Capability.ReadWrite` 绝不会重新获得写权限，不受支持的能力或伪造的线缆能力掩码也会在代码生成、字节码解码、Tier 0 分派与 Tier 1 降级期间被显式拒绝。局部只读借用权限也会在定宽原始写入（`store_byte`、`store_i32`、`store_i64` 以及原始 `*ptr = value`）上原生强制执行，因此从不可变借用派生的指针无法绕过只读保护。

## 何时会省略检查 {#when-the-check-is-elided}

编译器会为 `&T` 生成完整的 CBGR 检查（1.2–1.7 ns）。而对于 `&checked T`，它**不会生成任何检查**——逃逸分析（`verum_cbgr` 中十一项编译期分析之一）已经证明该检查是不必要的。证明结果会记录在编译产物中；你可以通过以下命令查看哪些引用获得了提升：

```bash
$ verum analyze --escape ./src/main.vr
function     total   tier0   tier1   tier2   promoted
process        42       3      39       0          39/42 (92.9%)
tight_loop      8       0       8       0           8/8  (100%)
```

或者使用 `verum analyze --all` 转储完整的分析套件报告。在符合惯用法的代码中，典型的提升率在 60–95 % 之间。

## 分层执行 {#tiered-execution}

在 VBC（Verum 字节码）解释器中，CBGR 检查以软件方式执行。在 LLVM AOT 后端中，它们会被降级为原生指令，并且在相邻出现或位于紧凑循环内部时，经常会被 LLVM 优化器合并消除。在 GPU 内核中，CBGR 在构造上即被禁用（内核在独立的内存区域上运行，其访问经过静态检查）。

## 性能数据 {#performance-numbers}

在 Apple M3 Max 上以启用 LTO 的 release 构建测得：

| 操作 | 周期数 | 纳秒 |
|------|--------|------|
| 未检查指针解引用 | 2 | 0.5 |
| `&checked T` 解引用 | 2 | 0.5 |
| `&T` CBGR 检查 + 解引用 | 55 | 13.8 |
| `&T` 检查 + 头部缓存未命中 | 220 | 55 |
| 释放 + 递增代际 | 80 | 20 |

“缓存未命中”一行属于最坏情况——头部在设计上与对象共享同一个缓存行，因此在典型访问模式下它往往已经是热的。

## 心智模型 {#mental-model}

可以把 CBGR 理解为**用每次引用解引用时微小的常数级开销，换取整整一类 CVE 漏洞的彻底根除**。在 1.2–1.7 ns 的开销下，它在绝大多数代码中几乎不可察觉。对于热点循环，逃逸分析会省略检查。对于逃逸分析无法证明安全的代码，你可以显式要求使用 `&checked T`，并让编译器告诉你需要重构哪些地方。

## 另请参阅 {#see-also}

- **[引用](/zh/docs/language/references)** —— 从用户视角了解三层引用模型。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)** —— 运行时、逃逸分析算法与实现细节。
- **[工具链 → analyze](/zh/docs/tooling/cli)** —— 运行 CBGR 提升报告。
