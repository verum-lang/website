---
sidebar_position: 5
title: CBGR 内部机制
description: "Verum 文档：CBGR 内部机制。"
locale: "zh"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "5e62cc1a4033cb89"
slug: "/zh/docs/architecture/cbgr-internals"
---

# CBGR 内部机制 {#cbgr-internals}

本页面向编译器开发者以及所有对底层机制感兴趣的读者。如需了解面向用户的使用视图，请参阅
[语言 → CBGR](/zh/docs/language/cbgr)。

## 数据结构 {#data-structures}

### AllocationHeader {#allocationheader}

32 字节，前置在每个受 CBGR（基于能力与代际的引用）跟踪的内存分配之前，按 32 字节对齐
（在 x86_64 / aarch64 上恰好占满一个缓存行）。

```c
// stdlib/mem/header.vr, @repr(C, align(32))
type AllocationHeader is {
    uint32_t size;          //  4 B — 负载大小
    uint32_t alignment;     //  4 B — 负载对齐要求
    uint32_t generation;    //  4 B — CBGR 计数器，释放时递增
    uint16_t epoch;         //  2 B — 防回绕安全计数器
    uint16_t capabilities;  //  2 B — 8 个能力标志位
    uint32_t type_id;       //  4 B — 运行时类型信息
    uint32_t flags;         //  4 B — drop 实现、固定标志（pinned）等
    uint32_t reserved[2];   //  8 B — 保留供未来使用
};
```

`generation` + `epoch` 的布局使它们可以通过单次 64 位原子操作加载——`load_generation_epoch_combined()`
正是在快速路径上以 `Acquire` 内存序完成这一加载。释放操作则在同一字上使用 `Release` 内存序，
从而无需完整内存屏障（full fence）即可保证读取方的可见性。

### ThinRef\<T\> {#thinref}

16 字节，用于定长类型 `T`。

```c
type ThinRef is<T> {
    T*        ptr;
    uint32_t  generation;
    uint32_t  epoch_caps;  // 16 位 epoch + 16 位 capabilities
};
```

### FatRef\<T\> {#fatref}

32 字节，用于非定长类型 `T`（切片、`dyn`），或需要大内存分配内部偏移量的内部引用。

```c
type FatRef is<T> {
    T*        ptr;                  // 8 B
    uint32_t  generation;           // 4 B
    uint32_t  epoch_caps;           // 4 B — epoch:16 | caps:16
    uint64_t  metadata;             // 8 B — 切片长度、dyn 虚表等
    uint32_t  offset;               // 4 B — 内部引用时为非零偏移
    uint32_t  reserved;             // 4 B — 对齐填充及扩展预留
};
```

## 检查序列 {#check-sequence}

```c
T* deref(ThinRef<T> r) {
    Header* h = (Header*)((uint8_t*)r.ptr - sizeof(Header));
    if (__builtin_expect(h->generation != r.generation, 0)) {
        handle_use_after_free(&r, h);
    }
    return r.ptr;
}
```

在 x86_64 上编译为如下指令：

```
    mov    rax, [rdi]                 ; 加载指针
    mov    ecx, [rax - 16]            ; 加载 header.generation
    cmp    ecx, [rdi + 8]             ; 与 ref.generation 比较
    jne    .uaf_handler
    ret
```

实测结果：55 个时钟周期，在 M3 Max 上约为 13.8 ns。

## 分配器 {#allocator}

基于 Mimalloc 的分段（segment）架构：

- **Segment（段）**：32 MiB 虚拟内存区域，按需延迟提交（lazily committed）。
- **Page（页）**：段的子划分；每个页仅容纳单一尺寸类别（size class）。
- **Size class（尺寸类别）**：共 73 个类别，按 12.5% 间隔递增，范围从 8 字节到 4 MiB。
- **LocalHeap（本地堆）**：每线程缓存；无锁快速路径。
- **Free list（空闲链表）**：每页独立维护，页满时反转以保持 LIFO 顺序，从而提升缓存局部性。

释放对象时的操作：
1. 原子递增 `header.generation`。
2. 将槽位（slot）推入该页的空闲链表。

读取方可以通过 `acquire_hazard` 显式发布一个 CBGR 分配，重新检查其来源，并在最后一次访问前持续持有该保护（guard）。
从发布状态中移除该分配的所有者会将其传入 `retire_hazard`。全局进程扫描会在存在任何保护覆盖其地址期间保留已退役的分配。
受保护的读取方与执行退役的所有者必须共同遵守这一协议。

`ThinRef.try_deref` 内部的局部保护在该方法返回时即告结束。后续对所返回借用的并发使用，必须由所有者或单独持有的保护来覆盖。

## 代际回绕 {#generation-wraparound}

代际计数器为 32 位 → 每个对象约 42.9 亿次分配后会发生回绕。按每次分配 1 ns 计算，单个对象大约只需 4.3 秒就会回绕——这对于高频分配/释放的紧凑循环而言是一个现实隐患。

**解决方案**：纪元（epoch）。每个线程周期性推进一个 32 位纪元计数器（每 1 ms 或在信号触发时）。
引用在创建时携带当时的纪元值。当分配器将某个代际计数回绕归零时，同时会推进该页的纪元；任何携带旧纪元的引用都会在检查时失败。

每线程以 1 kHz 频率推进 32 位纪元后，对于任何实际工作负载而言，回绕问题在事实上已趋于无穷远。

## 能力位 {#capability-bits}

`capabilities` 字段的低 8 位（以及 `ThinRef.epoch_caps` 中镜像的 8 位）编码了一组单调衰减的能力集合：

| 位 | 名称 | 含义 |
|----|------|------|
| 0 | `CAP_READ` | 允许读取（存活引用始终置位） |
| 1 | `CAP_WRITE` | 允许写入 |
| 2 | `CAP_EXECUTE` | 目标可调用（函数指针） |
| 3 | `CAP_DELEGATE` | 引用可移交给另一个上下文 |
| 4 | `CAP_REVOKE` | 持有者可撤销尚未收回的副本 |
| 5 | `CAP_BORROWED` | 表示这是一个借用，而非所有者 |
| 6 | `CAP_MUTABLE` | `&mut` 语义（独占访问） |
| 7 | `CAP_NO_ESCAPE` | 优化提示：不会逃逸出当前函数 |

**单调衰减（Monotonic attenuation）**：能力在引用传递过程中只能被*移除*——例如一次 `Database.readonly()` 转换清除 `CAP_WRITE` 后，结果引用永远无法重新获得写权限。编译器会在每个转换点强制执行此规则。

针对 `Database.write(...)` 的方法分派会生成一条能力检查：

```c
assert((r.capabilities & CAP_WRITE) != 0);
```

该检查仅包含一次按位与（AND）和一次分支指令——耗时约 1 ns，主要取决于分支预测器。

## 编译期分析套件 {#compile-time-analysis-suite}

编译器之所以能够用 `&checked T` 或 `&unsafe T` 替代 Tier 0 的 `&T`，其层级决策源自 `verum_cbgr` 中的一组静态分析：

| 模块 | 职责 |
|------|------|
| `tier_analysis.rs`          | 统一 API——将以下各项分析结果合成为逐引用的层级决策 |
| `escape_analysis.rs`        | 前向数据流分析；包含四种状态：`NoEscape`、`MayEscape`、`Escapes`、`Unknown` |
| `escape_categories.rs`      | 结合溯源信息细化 `Escapes` 分类，用于 SBGL 决策 |
| `ownership_analysis.rs`     | 跟踪每个引用的移动/借用/消耗状态 |
| `concurrency_analysis.rs`   | 由 `Send`/`Sync` 驱动的数据竞争检测 |
| `lifetime_analysis.rs`      | 经典借用检查 |
| `nll_analysis.rs`           | 非词法生命周期（NLL，细粒度区域推导） |
| `polonius_analysis.rs`      | 面向复杂场景的 Polonius 风格来源（origin）跟踪 |
| `dominance_analysis.rs`     | 基于支配树（dominator）的层级提升 |
| `points_to_analysis.rs`     | Andersen 风格指向图（points-to graph）分析 |
| `smt_alias_verification.rs` | 当其他分析无法定论时，调用 SMT 求解器进行别名证明 |

流水线依次引导引用经过每项分析，生成 `TierAnalysisResult`，其中记录了每个 `RefId` 的决策以及供优化器生成层级分布报告的统计信息。

### 提升规则 {#promotion-rule}

只有被分类为 `NoEscape` 的引用才有资格提升为 SBGL（基于栈且无代际检查，stack-backed generation-less）。
`MayEscape` 和 `Escapes` 仍停留在 Tier 0。当纯语法层面的分析无法定论时，`smt_alias_verification.rs`
会向 SMT 求解器查询两个引用是否可能互为别名——若无法给出“否”的证明，同样回退到 Tier 0。

在符合惯用写法的典型代码上，提升率通常为：60–95% 的 `&T` 出现位置可落入 Tier 1。

## 性能数据（M3 Max） {#performance-numbers-m3-max}

| 操作 | 时钟周期 | 纳秒 |
|------|----------|------|
| 无检查解引用 | 2 | 0.5 |
| `&checked T` 解引用 | 2 | 0.5 |
| `&T` 解引用（热缓存头部） | 55 | 13.8 |
| `&T` 解引用（冷缓存头部） | 220 | 55 |
| 分配（命中缓存尺寸类别） | 40 | 10 |
| 释放 + gen++ | 80 | 20 |
| 原地重分配（Realloc in place） | 60 | 15 |
| 迁移重分配（Realloc moving） | 视情况而定 | – |

## VBC 层级操作码 {#vbc-tier-opcodes}

每个层级都对应一条独立的 VBC（Verum 字节码）指令，因此层级决策一路向下透传至字节码——解释器和 AOT 降级（lowering）流水线读取的是同一组操作码。

| 操作码 | 助记符 | 含义 |
|--------|--------|------|
| 0x70 | `Ref`         | Tier 0 不可变借用 |
| 0x71 | `RefMut`      | Tier 0 可变借用 |
| 0x72 | `Deref`       | 带 CBGR 校验的解引用 |
| 0x73 | `DerefMut`    | 带校验的可变解引用 |
| 0x74 | `ChkRef`      | 显式校验检查（保护守卫） |
| 0x75 | `RefChecked`  | Tier 1 —— 编译器已证明安全，0 ns 解引用 |
| 0x76 | `RefUnsafe`   | Tier 2 —— 非安全引用，0 ns 解引用 |
| 0x77 | `DropRef`     | 丢弃引用（仅做元数据记账） |

### 跨执行模式的层级行为 {#tier-behaviour-across-execution-modes}

| 模式 | Tier 0 解引用 | Tier 1 解引用 | Tier 2 解引用 |
|------|---------------|---------------|---------------|
| 解释器 | 完整检查 | 完整检查（安全优先） | 完整检查（安全优先） |
| AOT（LLVM，debug） | 完整检查 | 直接加载 | 直接加载 |
| AOT（LLVM，release） | 完整检查，在逃逸分析证明安全处予以消除 | 直接加载 | 直接加载 |

解释器有意对*每一次*解引用都执行校验，无论其层级为何——它是默认安全优先的执行器。
Tier 1 和 Tier 2 的 0 ns 收益在 AOT 模式下兑现，因为检查已在静态期被证明消除。
Verum 不提供 JIT 层级：AOT 流水线通过 LLVM（面向 CPU）和 MLIR（面向 GPU）降级 VBC，其余所有非 AOT 执行路径均由解释器处理。
此前曾评估过一个推测性的基准/JIT 层级，但鉴于解释器本身已经足够快，且 AOT 流水线消除层级检查的效果极为出色，JIT 并未体现出足够价值，最终被移除。

### MLIR 降级 {#mlir-lowering}

`verum.cbgr` 方言与 VBC 操作码一一对应：

```
verum.cbgr.borrow        / verum.cbgr.borrow_mut
verum.cbgr.deref         / verum.cbgr.deref_mut
verum.cbgr.store
verum.cbgr.drop
```

降级策略为以下三者之一：

- `CbgrValidated` —— Tier 0，生成对 `stdlib/mem` 中校验函数的调用。
- `DirectLoad` —— Tier 1，直接降级为 `llvm.load`。
- `UncheckedLoad` —— Tier 2，降级为不带元数据修饰的 `llvm.load`。

## 线程与并发 {#threads-and-concurrency}

CBGR 的快速路径采用无锁设计：

- 每线程本地堆避免锁竞争。
- 代际计数采用原子加载（在 x86_64 TSO 内存模型下无需额外屏障）。
- 风险指针（Hazard pointer）取代基于纪元的回收机制，以实现更细粒度的内存安全。

在弱内存序架构（aarch64）上，解引用时的获取屏障（acquire fence）与释放时的释放屏障（release fence）共同提供所需的内存序保证。

## 分析配置旋钮 {#analysis-configuration-knobs}

CBGR 在每个静态分析遍（pass）之间提供了一套统一的配置接口。**下文列出的每一个开关都由消费端代码严格遵守**，并由对应分析器模块内的单元测试予以锁定——其面向用户的契约是“设置该字段，即可观察到对应差异”。

各配置结构具有一致的设计形态：

* 每个 `*Config` 都带有适用于生产环境的默认值。
* 当同一配置存在多种策略姿态（激进 vs 保守 vs 禁用）时，会通过工厂构造函数将其公开。
* 当存在结果结构体时，它会通过 `*()` 访问器镜像配置布尔值，使诊断信息构建器无需重新读取分析器的内部状态。
* `min_confidence` 风格的阈值字段以完全一致的方式过滤所有警告类别（每个检测器统一执行一次过滤遍）。
* 默认值为 `0` 的 `max_*` 上限字段表示“无限制”；任何正值都会以可能遗漏被截断尾部条目为代价来限制分析开销（在分析器源码中有行内注释说明）。

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `infer_lifetimes`      | `true`  | 阶段 1（为每个引用创建生命周期）。当设为 `false` 时，分析器完全跳过阶段 1；下游阶段看到的是空的 `ref_lifetimes` 映射。供从上游 IR 导入生命周期 ID 的嵌入方使用。 |
| `check_outlives`       | `true`  | 阶段 4（约束求解）。当设为 `false` 时，仍会暴露约束向量（供自行驱动求解器的调用方消费），但 `violations` 保持为空且 `stats.constraints_solved == 0`。 |
| `detailed_diagnostics` | `true`  | 通过 `LifetimeAnalysisResult.detailed_diagnostics()` 暴露。诊断构建器据此选择详尽输出（包含跨度 / 区域 / 依赖链细节）或紧凑输出（单行摘要）。 |
| `max_iterations`       | `1000`  | 活跃度（liveness）不动点循环的迭代上限。防止病态 CFG 导致无界分析耗时。 |

### `NllConfig` {#nllconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `two_phase_borrows`    | `true`  | 通过 `NllAnalysisResult.two_phase_borrows_enabled()` 暴露。诊断构建器在解释单阶段借用被拒绝的原因时参考此标志——若为 `false`，提示信息可建议启用两阶段借用作为修复方案；若为 `true`，则表明该拒绝属于结构性问题。 |
| `polonius_mode`        | `false` | 通过 `NllAnalysisResult.polonius_mode()` 暴露。为结果打上标记，供下游 Polonius 来源跟踪消费。 |
| `max_iterations`       | `1000`  | 活跃度循环与约束求解器不动点循环的共同迭代上限。 |
| `detailed_diagnostics` | `true`  | 通过 `NllAnalysisResult.detailed_diagnostics()` 暴露，用于选择详尽或紧凑的诊断渲染模式。 |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `track_stack`        | `false`         | 当设为 `false` 时，分析会忽略 `AllocationKind::Stack` 分配（栈生命周期由结构决定，而非堆风格生命周期）。 |
| `track_temporaries`  | `false`         | 与 `track_stack` 形态相同，针对 `AllocationKind::Temporary`（表达式结果分配）。需要跟踪它们的嵌入方可显式开启。 |
| `detect_leaks`       | `true`          | 泄漏检测遍。当设为 `false` 时，无论分析状态如何，泄漏警告列表均为空。 |
| `min_confidence`     | `0.5`           | 过滤所有置信度（`confidence`）低于该阈值的警告类别（双重释放、释放后使用、内存泄漏）。 |
| `max_blocks`         | `0`（无限制）   | 限制 `extract_allocation_sites` 中的 CFG 基本块遍历上限。权衡：以可能遗漏被截断尾部中的分配点为代价换取有界的分析开销。 |

### `PoloniusConfig` {#poloniusconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `max_iterations`       | `1000`  | `compute_output_facts` 中 Datalog 风格不动点循环的迭代上限。 |
| `location_sensitive`   | `true`  | 通过 `PoloniusAnalysisResult.is_location_sensitive()` 暴露。诊断构建器在解释借用被拒绝时参考此标志——若为 `false`，提示信息可建议启用位置敏感分析作为修复方案；若为 `true`，则表明该拒绝属于结构性问题。 |
| `check_moves`          | `true`  | 通过 `PoloniusAnalysisResult.check_moves_enabled()` 暴露。包裹该分析器并集成 `MoveTracker` 的下游消费方在查询跟踪器前检查此标志——`false` 会从诊断输出中抑制移动错误类别。 |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `enable_interprocedural` | `true`  | 跨函数逃逸分析。禁用后将回退到逐函数的保守结果。 |
| `max_iterations`         | `100`   | 过程间不动点循环的迭代上限。 |

### `AbstractionConfig`（路径敏感谓词抽象） {#abstractionconfig-path-sensitive-predicate-abstraction}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `max_abstraction_level`| `4`     | 限制 `abstract_predicate` 所请求的最高抽象级别。数值越高 → 越激进（精度越低）。 |
| `path_threshold`       | `50`    | 当路径数量低于此阈值时，`merge_similar_paths` 跳过合并工作。 |
| `use_smt_equivalence`   | `true`  | 控制 `check_equivalence_smt`。当设为 `false` 时，该方法不调用 SMT 层而直接返回保守的“无法证明等价”结论（统计计数器仍会递增）。通过 `smt_equivalence_enabled()` 暴露。 |
| `use_subsumption`      | `true`  | 对称地控制 `check_subsumption_smt`。通过 `subsumption_enabled()` 暴露。 |
| `use_widening`         | `true`  | `abstract_level3` 的总开关。当设为 `false` 时，第 3 级回退至第 2 级（不执行加宽/widening）——以深层嵌套循环收敛变慢为代价保留精度。通过 `widening_enabled()` 暴露。 |
| `widening_threshold`   | `3`     | 启用加宽时：在同一谓词哈希上迭代达到此次数后执行加宽。 |
| `max_cache_size`       | `10000` | 限制抽象 / 等价性 / 包含关系缓存的大小，以在长时间运行中约束内存增长。 |
| `incremental_merging`  | `true`  | 通过 `incremental_merging_enabled()` 暴露。生成路径列表的外部枚举器参考此标志，以决定是在路径生成时增量折叠进合并器，还是先累积完整列表再在末尾一次性合并。 |

### `PromotionConfig` {#promotionconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `enable_promotion`     | `true`  | 总开关。当设为 `false` 时，无论分析结果如何，所有引用均回退至 `KeepManagedConservative`。 |
| `extra_conservative`   | `false` | 在提升判定中增加跨 `async/await` 及异常路径安全性检查。`aggressive()` 会清除它；`conservative()` 会设置它。 |
| `allow_heap_promotion` | `false` | 当设为 `false`（默认）时，即使支配关系与逃逸分析均予以批准，带有 `is_stack_allocated == false` 的引用仍回退至 `KeepManagedConservative`。这是安全默认值——基于堆的提升需要额外活跃度分析，而分析器尚未针对该引用生成此信息。`PromotionConfig::aggressive()` 会将其翻转为 `true`。 |
| `confidence_threshold` | `0.95`  | 预留给未来的带置信度决策路径。当前仅作信息记录。 |

便捷构造函数：

| 构造函数 | 效果 |
|----------|------|
| `default()`      | 启用提升并采用安全的堆默认策略（不允许堆提升）。 |
| `aggressive()`   | 启用提升，允许堆提升，并采用较低的置信度阈值（0.80）。 |
| `conservative()` | 启用提升，设置 `extra_conservative` 并采用严格的置信度阈值（0.99）。 |
| `disabled()`     | 关闭总开关——所有引用均保持受管状态（Tier 0）。 |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `detect_data_races`  | `true`          | 数据竞争检测遍。设为 `false` 时返回空的数据竞争警告列表。 |
| `detect_deadlocks`   | `true`          | 锁环路检测。设为 `false` 时返回空的死锁警告列表。 |
| `check_thread_safety`| `true`          | Send/Sync 界面扫描。 |
| `min_confidence`     | `0.5`           | 过滤所有置信度低于该阈值的警告。 |
| `max_accesses`       | `0`（无限制）   | 限制分析器的内存访问列表长度。一旦达到上限，`extract_accesses` 即提前返回。 |

### `EnhancedContextConfig`（上下文敏感分析） {#enhancedcontextconfig-context-sensitive-analysis}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `flow_sensitive`  | `false` | 通过 `ContextSensitiveAnalyzer.flow_sensitive_enabled()` 暴露。维护逐流（per-flow）状态的下游分析参考此标志，以决定安装还是跳过流状态映射。 |
| `adaptive_depth`  | `false` | 当设为 `true` 时，`with_config` 会安装 `AdaptiveDepthPolicy::new(default_depth, max_depth)` 使依赖槽位生效。通过 `adaptive_depth_enabled()` 暴露。 |
| `compression`     | `false` | 当设为 `true` 时，若尚未设置压缩器，`with_config` 会安装一个新的 `ContextCompressor`；预先存在的自定义压缩器会被保留。通过 `compression_enabled()` 暴露。 |
| `default_depth`   | `3`     | 当 `adaptive_depth == false` 时使用的默认分析深度。通过 `default_depth()` 暴露。 |
| `max_depth`       | `10`    | 上下文深度的硬上限（安全检查）。通过 `max_depth()` 暴露。 |

便捷构造函数 `EnhancedContextConfig::all_enabled()` 会将上述三个布尔值全部翻转为 `true`，并保留深度默认值（`3` / `10`）。在新创建的 `ContextSensitiveAnalyzer::new()` 上调用 `with_config(EnhancedContextConfig::all_enabled())`，如今会产生与专用构造函数 `with_all_enhancements()` 完全相同的有效形态——`depth_policy` 与 `compressor` 会自动安装。

### `ParallelConfig`（上下文敏感并行分析） {#parallelconfig-context-sensitive-parallel-analysis}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `threshold`      | `10`    | 仅当输入规模达到此阈值时，`should_parallelize` 才返回 `true`。低于该阈值时，`analyze_parallel` 串行执行。 |
| `max_threads`    | `0`（rayon 默认） | 当 `> 0` 时，`analyze_parallel` 在调用期间安装一个线程数上限为此值的专用 `rayon::ThreadPool`。线程池构建失败时回退至全局线程池。 |
| `work_stealing`  | `true`  | 文档化姿态声明。Rayon 的底层调度器始终采用工作窃取（work-stealing）；`work_stealing_enabled()` 访问器供需要呈现所声明姿态的诊断工具使用。 |

### `ValueTrackingConfig`（用于逃逸精化的具体值跟踪） {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `enable_constant_propagation`  | `true`  | 控制 `propagate_constant` 中的具体值写入、`propagate_binop` 内部的常量快速路径，以及 `propagate_phi` 中的并入具体值路径。当设为 `false` 时，不记录任何具体状态；下游常量折叠无法获取相关信息。 |
| `enable_range_analysis`        | `true`  | 控制 `propagate_binop` 内部的值域精化分支。当设为 `false` 时，完全跳过值域计算。 |
| `enable_symbolic_execution`    | `true`  | 控制 `propagate_constant`、`propagate_binop` 与 `propagate_phi` 中的符号镜像写入。当设为 `false` 时，不构造任何 `SymbolicValue`。 |
| `max_iterations`               | `100`   | `track_concrete_values_with_config` 中的工作列表迭代上限。用于限制病态 CFG 上的分析开销；一旦超出上限，传播过程即停止并保留目前已记录的基本块状态（尽力而为的部分结果）。 |

这三个域开关彼此独立——选择关闭常量跟踪仍会保持符号跟踪与值域跟踪处于激活状态（反之亦然），从而使调用方能够精确构建按分析维度划分的开销/精度配置方案。该配置在构造 `ValuePropagator` 或驱动增强逃逸分析器时传入；两者遵守相同的 `ValueTrackingConfig` 形态，并在各自的工作列表中一致地传递这些开关。

### `DiagnosticsConfig` {#diagnosticsconfig}

| 字段 | 默认值 | 控制内容 |
|------|--------|----------|
| `file_name`            | `<source>`  | 渲染诊断信息时使用的源码位置文件名。 |
| `include_tier_reasons` | `true`      | 将停留在 Tier 0 的原因（逃逸类别、支配状态等）作为附注附加到诊断中。 |
| `confidence_threshold` | `0.7`       | 抑制置信度低于该阈值的警告。 |
| `include_help`         | `true`      | 附加规范的修复建议（fix-it）。 |
| `include_doc_urls`     | `true`      | 附加 `verum-lang.org/errors/<code>` 文档链接。 |

### 连线测试（有效性证明） {#wire-up-tests-proof-of-effect}

上表列出的每一个开关在对应的分析器模块内部都有配套的单元测试，用以断言该字段所声明的效果确实生效：

| 模块 | 连线测试 |
|------|----------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result`（覆盖三个布尔值的 8 单元格真值表） |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result`（覆盖两个布尔值的 4 单元格真值表） |
| `predicate_abstraction`| `config_accessors_mirror_construction_values`（覆盖四个布尔值的 16 单元格真值表，位于 `tests/predicate_abstraction_integration_tests.rs`） |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive` |

可在本地运行以下测试清单：

```bash
cargo test -p verum_cbgr --lib analysis
```

## 另请参阅 {#see-also}

- **[标准库 → mem](/zh/docs/stdlib/mem)** —— 面向用户的 API。
- **[语言 → CBGR](/zh/docs/language/cbgr)** —— 程序员的心智模型。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— 跨解释器与 AOT 的 CBGR 表现。
