---
sidebar_position: 5
title: 性能指南
description: 测量、理解并优化 Verum 程序的性能。
locale: "zh"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/zh/docs/guides/performance"
---

# 性能指南 {#performance}

Verum 代码天生高效（依托 LLVM AOT 与 CBGR 逃逸分析），配合针对性的调优更可达到极高的性能。本指南介绍如何测量性能，以及应当把精力花在何处。

## 快速开始 {#quick-start}

将热点内层循环中的切片或定长数组参数显式提升为 Tier 1 `&checked` 引用，使逃逸分析保证零 CBGR 检查开销：

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Verum 的性能表现 {#the-speed-of-verum}

开箱即用的预期表现：

| 工作负载 | 相对 C 的基准线 |
|---|---|
| 紧密数值循环 | 1× —— 对齐 |
| 重指针数据结构 | 1× —— 对齐（CBGR 检查由层级分析消除） |
| 异步 / IO 密集型服务器 | 与 Rust tokio 相当 |
| 数学 / 张量运算 | 启用 SIMD 时 ≥1× |
| 重分配器负载 | Mimalloc 级别 |

与 C 对齐是所有工作负载类别的验收基准线——任何低于 1× 的基准测试都被视为亟待修复的缺陷，而非可对外公布的目标区间。当全程序优化（融合、去虚化、边界检查消除）比 C 编译器看到更多上下文时，超越 C 基准线正是设计意图所在。

具体代码中的波动幅度，取决于 CBGR（基于能力与代际的引用）逃逸分析对你所写代码的引用提升效果。

## 先测量 {#measure-first}

```bash
verum bench                              # 运行所有 @bench 函数
verum profile --cpu [file.vr]            # 编译器耗时统计
verum profile --memory [file.vr]         # 编译器引用层级与静态开销模型
verum profile --compilation [file.vr]    # 分阶段编译耗时
verum analyze --escape                   # 引用层级提升报告
verum analyze --refinement               # 精化覆盖率
verum build --timings                    # 分阶段编译计时
```

将基准测试编写为零参数的 `@bench` 函数（`verum bench` 会在 `benches/`、`tests/` 与 `src/` 中自动发现）：

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` 会跨预热阶段与测量阶段调用每个零参数 `@bench` 函数，并计算中位数与置信区间。（对于 `verum bench` 之外的程序化代码内计时测试框架，`core.runtime.Bencher` 提供了 `Bencher.new()` 与 `.iter(...)`。）

切勿在性能剖析之前进行微优化。具体而言：

- **CBGR 开销通常为零**（已被提升为 `&checked T`）。
- **LLVM 会在 `[optimization] level = 3`（发布构建）时积极内联**。
- **`Iterator.fold` 通常与手写循环一样快。**

## 五大立竿见影的优化 {#the-top-5-wins}

### 1. 开启发布模式 {#1-turn-on-release-mode}

```bash
verum build --release
```

默认的调试构建会慢 2–20×。这是收益最大的一步，测量性能务必在发布构建下进行。

### 2. 在发布配置中启用 LTO {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # 更少的翻译单元 = 更好的内联效果

[lto]
enabled = true
mode = "thin"          # 或设为 "full"，以高得多的编译代价换取额外约 1% 的提升
```

`thin` LTO 以大约无 LTO 时 2× 的编译时间换取了绝大部分收益。`full` LTO 能再多挤出几个百分点，但编译时间会增加 5–10×。

### 3. 针对目标 CPU 优化 {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # 适用于你自己部署的机器
# 或指定一个特定的 ISA 基线：
target_cpu = "x86_64-v3"
```

`native` 会解锁当前机器所支持的 AVX2 / AVX-512 / BMI / FMA 等全部指令集。对于需要分发到异构硬件的发布版二进制文件，请在热点函数上使用 `@multiversion`（见下文）。

### 4. CBGR 层级提升 {#4-cbgr-tier-promotion}

如果 `verum analyze --escape` 显示某个热点函数的提升率偏低，请调整代码结构使编译器能够证明其局部作用域。常见的逃逸原因包括：

- 将引用存入生命周期超出当前作用域的记录中（改用 `Heap<T>` 持有所有权，或用 `Shared<T>` 共享）。
- 将引用传入不透明函数（编译器无法看到函数内部对该引用的处理）。
- 从所有输入均为自有值的函数中返回引用（该引用没有可借用的来源）。

改写之后，显式标注 `&checked T`——编译器会确认该提升是否成立。

### 5. 选择合适的数据结构 {#5-choose-the-right-data-structure}

- **小规模 n 上的线性扫描**：在集合规模大到足以摊销哈希开销之前，`List<T>` 优于 `Set<T>`。经验法则：元素少于 16 个时，优先用 `List`。
- **有序遍历 + 查找**：优先用 `BTreeMap` 而非 `Map`。与 Rust 中相同的 O(log n) 与 O(1) 权衡。
- **生产者/消费者**：优先使用 `channel`（MPSC），而非 `Mutex<List<T>>` + `Condvar`。

## 定向优化 {#targeted-optimisations}

### 通过 `core.simd` 显式使用 SIMD {#explicit-simd-via-core-simd}

显式 SIMD 要求已知的部署目标。平台 CPU 特性查询没有可执行实现，因此 `@cfg(target_has_feature("avx2"))` 无法确立目标机器支持 AVX2。仅在部署目标明确保证支持时才选用对应指令。

参见 [`simd`](/zh/docs/stdlib/simd)。

### 使用 `@multiversion` 进行运行时 CPU 分发 {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="单版本编译"}

`@multiversion` 要求至少有一个具名的 `variant = "features"` 条目；前端会记录其变体，但编译器仅会生成单一的已编译函数体，而不会生成运行时 CPUID 分发逻辑。请确保默认实现本身完整且正确，因为它是唯一会被执行的版本。

:::

### `@inline(always)` 与 `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

请谨慎使用——LLVM 自身的启发式策略已经非常优秀。仅在性能剖析表明确实重要时才使用这些注解。

### 循环展开与向量化提示 {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // 位置计数 N，或 @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // 或位置写法 @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### 剖析引导优化（PGO） {#profile-guided-optimisation}

`verum build` 不支持剖析引导优化（`--pgo`）。对于发布构建，请改用链接时优化（LTO）与构建配置档：

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` 暴露 `--release`、`--profile <NAME>`、`--lto thin|full` 以及 `--emit-*` 检查标志（`--emit-llvm`、`--emit-asm`、`--emit-bc`、`--emit-vbc`）；命令行不接受 `--pgo` 或 `--opt-level`。

## 内存 / 分配 {#memory-allocation}

### 有意识地使用 `Shared<T>` / `Heap<T>` {#use-shared-heap-deliberately}

每次 `Heap.new` / `Shared.new` 都是一次堆分配。对于创建大量短生命周期堆对象的热路径，请考虑：

1. **局部缓冲区**，在迭代之间复用。
2. **内存池（Arena）**（`core.mem.arena.GenerationalArena`）—— 一种非泛型的字节碰撞指针内存池，支持分块固定增长与 O(1) 批量重置。

### 参数中优先使用 `&[T]` 而非 `List<T>` {#prefer-t-over-list-in-parameters}

接收 `&List<T>` 会要求调用方必须持有具体的 `List`；而接收 `&[T]` 更为通用，允许调用方传入切片、数组或 `List` 的子区间。

### 在已知大小时预分配 {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

对比：

```verum
let out: List<_> = iter.map(transform).collect();   // 也可通过 size_hint() 正确预分配大小
```

如果迭代器提供了精确的大小提示，第二种写法在性能上可以等价。请对两种写法都进行性能剖析。

## 异步性能 {#async-performance}

### 不要在持有 `Mutex` 守卫期间执行 `await` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` 是同步方法并会阻塞操作系统线程。在跨越 `.await` 挂起点期间持有其 `MutexGuard` 会阻塞工作线程并使其他任务串行化。请先收集所需数据，释放守卫，然后再执行 `await`：

```verum
// 不要这样写
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // 在跨越 .await 时阻塞工作线程
guard.commit(data);

// 应该这样写
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### 对 CPU 密集型工作使用 `spawn_blocking` {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

该调用会占用一个线程池线程，从而让异步执行器能够继续调度其他任务。

### 选择合适的执行器 {#pick-the-right-executor}

在 `verum.toml` 中的 `[runtime].async_scheduler` 下配置异步调度器。默认值为 `work_stealing`（亦可选 `multi_threaded`）。对于延迟敏感的单线程工作负载（游戏、GUI、嵌入式），请选择 `single_threaded`——它能消除每次任务唤醒时的跨线程同步开销。

## 验证性能 {#verification-performance}

### 缓存 SMT 证明 {#cache-smt-proofs}

默认启用——缓存结果以证明义务的 SMT-LIB 指纹为键。跨构建的典型命中率约为 85%。查看统计信息：

```bash
verum smt-stats
```

### 避免无界量词 {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` 会迫使求解器自行合成触发器（trigger）。只要可能，就为量词限定边界：`forall x in 0..n. P(x)`。

### 将公共谓词设为反射函数 {#reflect-common-predicates}

不要将一段 10 行的谓词内联到 50 个不同的精化类型中，而是将其提取为一个反射函数。求解器会在各条证明义务之间复用该公理。

## 编译期性能 {#compile-time-performance}

如果 `verum build` 在全量构建时较慢：

```toml
[profile.dev]
codegen_units = 256      # 更高的并行度
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` 可展示时间消耗分布。常见热点包括：

- 泛型密集代码中的语义分析与 CBGR 逃逸分析。
- 当大量 `@verify(formal)` 函数包含庞大证明义务时的形式化验证。
- 启用 `full` LTO 时的原生 AOT 降级（VBC 至 LLVM）。

## 另请参阅 {#see-also}

- **[intrinsics](/zh/docs/stdlib/intrinsics)** —— 底层性能原语。
- **[simd](/zh/docs/stdlib/simd)** —— 可移植向量化。
- **[故障排查](/zh/docs/guides/troubleshooting)** —— 当性能出现灾难性下降时。
- **[架构 → 运行时层级](/zh/docs/architecture/runtime-tiers)** —— 解释器 / AOT 执行模型、CBGR 安全层级以及五种运行时配置文件。
