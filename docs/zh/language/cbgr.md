---
sidebar_position: 12
title: CBGR
description: "Verum 文档：CBGR（基于能力与代际的引用）。"
locale: "zh"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/zh/docs/language/cbgr"
---

# CBGR —— 基于能力与代际的引用 {#cbgr-capability-based-generational-references}

**CBGR（基于能力与代际的引用）**是 Verum 针对 `&T` 引用的默认内存安全机制。它能在运行时在每次解引用 **`< 15 ns` 的设计预算**内（在热头部上实测为 **~1.2–1.7 ns**）检测释放后使用（use-after-free）与双重释放（double-free）——比 `malloc` 更快，比寄存器访问稍慢。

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

**`AllocationHeader` —— 32 字节，`@repr(C, align(32))`，紧邻放置于对象负载之前（`core/mem/header.vr`）：**

| 偏移量 | 类型 | 字段 | 用途 |
|-------:|------|------|------|
| 0 | `UInt32` | `size` | 负载大小（字节，不含头部） |
| 4 | `UInt16` | `alignment` | 请求的用户对齐方式（校验 ≤ 4096） |
| 6 | `UInt16` | `base_offset` | 头部地址 − malloc 基地址（前部对齐余量） |
| 8 | `UInt32` | `generation` | 当前代际计数器（原子字段；释放/吊销时递增） |
| 12 | `UInt32` | `epoch_and_caps` | 打包原子字：`UInt16` 纪元（偏移 12，低 16 位）+ `UInt16` 能力位（偏移 14，高 16 位） |
| 16 | `UInt32` | `type_id` | 运行时类型标识符 |
| 20 | `UInt32` | `flags` | 分配状态标志位 |
| 24 | `UInt32` | `ref_count` | 原子引用计数（初始为 1） |
| 28 | `UInt32` | `total` | 完整 malloc 跨度（前部余量 + 32 字节头部 + 用户大小） |

`generation`（偏移 8 处的 `UInt32`）与 `epoch_and_caps`（偏移 12 处的 `UInt32`）在 8 字节边界上紧邻排布，使它们在热路径上可以合并为单次 64 位 `Acquire` 原子加载；释放或吊销对象时会以 `Release` / `AcqRel` 内存序更新它们。确切的位布局请参阅**[架构 → CBGR 内部原理](/zh/docs/architecture/cbgr-internals#allocationheader)**。

## 检查过程 {#the-check}

在用户代码中，普通的 `&T` 与 `&mut T` 引用会自动携带 CBGR 校验，而一旦逃逸分析证明安全，`&checked T` 就会省略运行时检查：

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

从概念上讲，每次 Tier 0 解引用都会执行代际与纪元检查：

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

三次加载、一次比较、一次条件分支——使 Tier 0 校验充分控制在 Verum 的 `< 15 ns` 设计预算内（三层引用模型）。机制本身则详细描述于[架构 → CBGR 内部原理](/zh/docs/architecture/cbgr-internals)。

在 Tier 1 原生 AOT 中，运行时校验（`verum_cbgr_validate_ref`、`verum_cbgr_check`、`verum_cbgr_check_write`、`verum_cbgr_check_fat`）与撤销（`verum_cbgr_invalidate`）在读取代数、纪元或能力字段之前，会先在分配注册表的桶锁保护下验证活跃分配成员资格。这可防止访问未映射或已释放分配（包括已被操作系统解除映射的大页）引发故障，并在无需信号屏蔽或校验后未受检查头部读取的情况下消除并发回收 TOCTOU 竞态。

通过 `ThinRef<T>.try_deref` 或 `deref_thin` 进行的受检解引用会返回一个作用域受限的 `affine` 守卫 `ThinRefGuard<T>`（实现 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 和 `Drop`）。在拒绝空指针和缺失读能力后，它会以 `SeqCst` 内存序发布风险指针，随后在包括 AOT 在内的所有执行层级上运行完整的代数与纪元校验（不存在仅检查空指针的绕过路径），并在释放前的所有读取期间持续保留该风险槽位，从而将派生借用静态绑定至守卫作用域。`Heap<T>.drop` 与 `cbgr_dealloc` 会立即撤销代数，同时将载荷析构与物理释放推迟至活跃风险守卫释放之后，并在最后一个保护性守卫被释放时确定性地完成回收。

## 为何不直接做边界检查？ {#why-not-just-bounds-check}

边界检查可以防止越界索引，但它对释放后的悬垂指针无能为力。相反，CBGR 可以防止悬垂指针访问，但本身并不对索引做边界检查。两者是正交的安全机制——Verum 同时使用这两者。

## 代际回绕 {#generation-wraparound}

代际计数器为 32 位。若按每纳秒分配一个对象计算，大约 4.3 秒就会发生回绕。为了防止在旧引用仍指向某一代际时复用该代际号，分配器引入了**纪元**（epoch）：当 32 位代际发生回绕时，一次原子 CAS 操作会推进 16 位纪元并重置代际（纪元是在回绕时显式推进的，而非按周期性的后台时钟推进），从而使带有更早纪元戳记的引用失效。这一切均由运行时自动处理。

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

在编译期，能力子类型（capability subtyping）仅在一个方向上强制执行单调衰减：

    在需要 [Read] 处传入 [ReadWrite] 值        允许
    在需要 [ReadWrite] 处传入 [Read] 值        error<E411>

`ReadWrite` 授予 `Read` 与 `Write`，而 `Admin` 授予全部权限，因此放弃能力无需任何仪式——直接传入值即可。而尝试获取能力则会被拒绝：“能力只能被交出，绝不能被索取”。

在调用点，衰减直接根据参数所声明的能力集自动完成。引用也可以通过 `r.attenuate(Capability.ReadOnly)` 或 `r.attenuate(Capability.ReadWrite)` 显式衰减，编码权威的 CBGR 能力位掩码（`READ` 或 `READ | WRITE`），并在 Tier 0（VBC 解释器）与 Tier 1（原生 AOT）上针对 `ThinRef`、`FatRef`、投影槽位以及暴露的字段借用强制执行单调不拓宽。对只读或已衰减的引用应用 `Capability.ReadWrite` 绝不会重新获得写权限，不受支持的能力或伪造的线缆能力掩码也会在代码生成、字节码解码、Tier 0 分派与 Tier 1 降级期间被显式拒绝。局部只读借用权限也会在定宽原始写入（`store_byte`、`store_i32`、`store_i64` 以及原始 `*ptr = value`）上原生强制执行，因此从不可变借用派生的指针无法绕过只读保护。

## 何时会省略检查 {#when-the-check-is-elided}

编译器会为 `&T` 生成完整的 CBGR 检查（目标开销 `< 15 ns`）。而对于 `&checked T`，它**不会生成任何检查**——逃逸分析（`verum_cbgr` 中十一项编译期分析之一）已经证明该检查是不必要的。证明结果会记录在编译产物中；你可以通过以下命令查看哪些引用获得了提升：

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
```

或者使用 `verum analyze --all` 转储完整的分析套件报告。在符合惯用法的代码中，典型的提升率在 60–95 % 之间。

## 分层执行 {#tiered-execution}

在 VBC（Verum 字节码）解释器中，CBGR 检查以软件方式执行。在 LLVM AOT 后端中，它们会被降级为原生指令，并且在相邻出现或位于紧凑循环内部时，经常会被 LLVM 优化器合并消除。在 GPU 内核中，CBGR 在构造上即被禁用（内核在独立的内存区域上运行，其访问经过静态检查）。

## 性能数据 {#performance-numbers}

Verum 对 Tier 0 CBGR 校验的架构设计预算是每次检查 `< 15 ns`。`crates/verum_cbgr/benches/production_targets.rs` 中的 Criterion 微基准测试测得热路径校验例程远低于该预算：

| 操作 | 实测 / 目标 | 说明 |
|------|-------------|------|
| `&checked T` / `&unsafe T` 解引用 | `0 ns` 检查开销 | 编译期已验证或人工证明；无 CBGR 头部加载 |
| `&T` 有效 CBGR 检查 | `~1.6 ns`（目标 `< 15 ns`） | 热头部上的代际 + 纪元校验 |
| `&T` 无效 CBGR 检查 | `~1.2 ns` | 代际不匹配时的快速路径拒绝 |
| `&T` 100 次检查批处理 | 每次 `~1.25 ns` | 均摊后的热缓存头部校验 |

请使用 `cargo bench -p verum_cbgr --bench production_targets` 在你的目标硬件上重新测量。头部紧邻分配对象放置，因此典型访问模式会将其保留在与载荷相同的缓存行中。

## 心智模型 {#mental-model}

可以把 CBGR 理解为**用每次引用解引用时微小的常数级开销，换取整整一类 CVE 漏洞的彻底根除**。在每次检查仅需数纳秒的开销下，它在绝大多数代码中几乎不可察觉。对于热点循环，逃逸分析会省略检查。对于逃逸分析无法证明安全的代码，你可以显式要求使用 `&checked T`，并让编译器告诉你需要重构哪些地方。

## 另请参阅 {#see-also}

- **[引用](/zh/docs/language/references)** —— 从用户视角了解三层引用模型。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)** —— 运行时、逃逸分析算法与实现细节。
- **[工具链 → analyze](/zh/docs/tooling/cli)** —— 运行 CBGR 提升报告。
