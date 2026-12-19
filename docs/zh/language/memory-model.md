---
sidebar_position: 10
title: 内存模型
description: "Verum 文档：内存模型。"
locale: "zh"
canonicalId: "language/memory-model"
canonicalSha256: "c79ca7129b4f8088"
slug: "/zh/docs/language/memory-model"
---

# 内存模型 {#memory-model}

Verum 的内存模型围绕着一个核心问题而设计：**如何在不做复杂生命周期体操的前提下获得有保障的内存安全？**

答案由三部分组成：

1. **三层引用模型**，让你能够按每个引用自主选择安全性与性能之间的权衡。
2. **CBGR（基于能力与代际的引用）**——一种快速的运行时检查机制，用于防止释放后使用（use-after-free）。在 `production_targets` 基准测试中实测为 **1.2–1.7 ns**，远低于 ≤ 15 ns 的设计目标。
3. **逃逸分析**，只要编译器能够证明检查多余，就会自动将 CBGR 引用提升为零开销的 checked 引用。

## 所有权与值 {#ownership-and-values}

复制值、借用值以及转移资源有着不同的契约。`Heap<T>` 声明对某次分配的唯一所有权；`Shared<T>` 则提供指向同一分配的多个拥有权句柄。引用只是借用访问权，在被复制时不会成为拥有者。

### 复制深度 {#copy-depth}

[值复制契约](https://github.com/verum-lang/verum/blob/main/docs/architecture/value-copy-contract.md)遵循所声明的所有权。受支持的类型化复制会复制自有组件，同时保留显式的借用与共享边界。

| 被复制的值 | 复制深度契约 |
|---|---|
| 标量或不可变文本 | 保留该值。 |
| 记录、变体或元组 | 独立存储，其自有字段按各自声明进行复制。 |
| 定长数组 | 独立元素，每个元素按其声明类型进行复制。 |
| 受支持的集合存储 | 独立的后备存储，其中包含已初始化自有元素的副本。 |
| 引用 | 指向同一被引用对象的另一个引用；复制引用不会延长被引用对象的生命周期。 |
| `Shared<T>` | 指向同一分配的另一个拥有权句柄，并递增强引用计数。 |

例如，被复制的记录独立拥有其嵌套记录：

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() -> Int {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    copied.leaf.value // 73
}
```

声明为 `P.Output` 的自有字段从为 `P` 选定的实现中获取其复制和清理规则。如果 `Output` 是记录，当外层值被复制时，其字段会获得独立存储。如果 `Output` 是仿射类型，外层值同样需要所有权转移。若缺失关联类型信息或该信息存在歧义，运行时会拒绝授权复制。

引用字段或共享句柄会保持其显式的共享边界。因此，复制任意对象图并不是深层隔离的快照。运行时会拒绝通过自有存储形成环路，并强制施加工作量与分配上限。它不会遍历任意裸指针，也不会静默接受缺失的所有权声明。

资源使用遵循类型的[仿射或线性约束](/zh/docs/language/linearity)。这些规则绝不会授权复制排他性资源或凭空制造第二个析构义务。受支持的源码边界与现有限制见[下文](#move-vs-copy)。

## 引用：三层模型 {#references-the-three-tiers}

### `&T` —— 托管引用（默认） {#t-managed-default}

```verum
fn process(x: &User) { ... }
```

- **它是什么**：受 CBGR 检查的引用。
- **大小**：定长类型为 16 字节（`ThinRef`），不定长类型为 32 字节（`FatRef`）。
- **运行时开销**：每次解引用执行一次代际检查——在 `cargo bench -p verum_cbgr --bench production_targets` 中为 **1.2–1.7 ns**，设计目标为 ≤ 15 ns。
- **安全性**：在运行时检测释放后使用（use-after-free）与重复释放（double-free）。

这是默认选项。除非你有充分理由不使用它，否则请始终使用 `&T`。

### `&checked T` —— 编译器验证，零开销 {#checked-t-compiler-verified-zero-cost}

```verum
fn process(x: &checked User) { ... }
```

- **它是什么**：编译器已经证明绝不会悬垂的引用。
- **大小**：8 字节（裸指针）。
- **运行时开销**：零。
- **如何获得**：只要逃逸分析能够证明安全性，就会自动将 `&T` 提升为 `&checked T`。你也可以显式请求 `&checked`，此时编译器*必须*证明其安全性，否则拒绝编译。

### `&unsafe T` —— 未经检查，零开销 {#unsafe-t-unchecked-zero-cost}

```verum
fn process(x: &unsafe User) { ... }
```

- **它是什么**：由你发誓保证其安全性的引用。
- **大小**：8 字节。
- **运行时开销**：零。
- **安全性**：无——由你断言该引用存活有效。

用于 FFI、手动内存管理，以及编译器无法证明你已知事实的性能关键代码。解引用需要 `unsafe` 块。

### 如何选择 {#choosing}

```
默认安全：          使用 &T
速度关键：          使用 &T，让逃逸分析自动提升为 &checked
FFI / 裸指针：      使用 &unsafe T，并附带注释说明理由
```

## 可变性 {#mutability}

引用默认不可变。可变变体如下：

```verum
&mut T            // 可变托管引用
&checked mut T    // 可变已检查引用
&unsafe mut T     // 可变不安全引用
```

**别名规则**：
- 多个 `&T` 可以共存——读取操作可自由共享。
- `&mut T` 具有排他性——在其存在期间，不能存在指向同一值的其他引用。

这些是别名要求。代际检查确立的是其所验证访问的存活性；它本身并不确立排他访问权或正确的资源清理。当前的生命周期限制参见[引用](/zh/docs/language/references#resource-lifetime)。

## 裸指针 {#raw-pointers}

```verum
*const T        // 不可变裸指针
*mut T          // 可变裸指针
*volatile T     // 易失读取（volatile read）
*volatile mut T // 易失写入（volatile write）
```

裸指针是纯粹的地址——没有大小信息、没有生命周期、没有代际检查。它们通过 `extern "C"` 与 C 互操作。解引用需要 `unsafe`。

由辅助函数返回的元素指针会保留其在记录数组中的位置。对于三字段记录 `Reading`，通过 `*mut Reading` 读取或写入某个字段会访问所选元素的对应字段。`*const Reading` 类型的指针允许读取这些字段。

在 macOS 原生构建中，当目标地址来自 `base.offset(i)` 时，泛型 `ptr_write` 调用可能会使多字段记录处于部分初始化状态。而在已分配元素上逐个进行字段赋值则在两种执行层级（execution tier）中均能完整初始化该记录。

## 堆分配 {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // 递增引用计数
```

- `Heap<T>`——具有唯一所有权的堆分配。
- `Shared<T>`——原子引用计数、受 CBGR 追踪的共享分配。

:::note{title="状态 (0.1.0)"}

`Shared<T>` 的运行时构造在 Tier 0 解释器和 AOT 中均可正常工作，包括 `Shared<Int>.new(42)`、`Shared<Bool>.new(true)` 和 `Shared<Text>.new("hello")`。此前的解释器引导崩溃经排查是由两个叠加的代码生成 bug（`TypeExpr` 布局属性 + `Foo<T>.method(...)` 接收者上的静态方法派发）引起的，现已修复。

:::

## Drop 与析构函数 {#drops-and-destructors}

`Drop` 协议为自有值定义清理逻辑：

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

正确的资源所有权必须明确哪一个作用域或消耗性调用负责清理。仅仅复制一个值或按值传递一个参数，其本身并不会确立一个带有独立析构函数的全新拥有者。字节码编译器支持从已证明的直接局部变量以及受支持的新鲜聚合构造函数中显式返回仿射值。向函数或方法参数转移所有权并不会证明其返回值的所有权：在确立携带资源的返回值生产者之前，返回该结果（包括将其放入另一个构造函数中返回）会被拒绝。当调用方清理其剩余局部变量时，无限制的结果仍然可以正常返回。延迟清理或逃逸清理同样会限制这些返回路径。通用的原生自有对象析构仍受限于[资源生命周期限制](/zh/docs/language/references#resource-lifetime)。

## 移动 vs 复制 {#move-vs-copy}

对于普通的可复制值，从命名位置（named place）进行的受支持复制会让源值保持可用：`let b = a` 会为 `b` 提供其自身独立的外层值。临时值可以直接使用而无需额外复制。这一区分独立于 `Copy` 协议以及仿射或线性资源转移；缺少 `Copy` 并不意味着每次赋值或传参都会自动转移所有权。

通过可变引用赋值会替换调用方槽位中的值。在 `*slot = next` 中，新值在旧拥有者的析构函数运行之前就已经可见。新拥有者将在其自身生命周期结束时被销毁。当另一个函数转发该引用时同样适用。覆盖一个存活的线性值会丢失其未完成的消耗义务，因此检查器会拒绝此类赋值，包括通过字段进行的赋值。

显式调用 `.clone()` 遵循所选类型的克隆契约。对于未声明克隆方法的普通记录，检查器在允许 VM 复制外层记录之前会检查其字段类型。排他引用、仿射资源或带有可写存储的嵌套记录会阻止这种隐式克隆。若要为嵌套值提供独立的拥有者，请定义一个克隆方法，在其中构造外层值并复制其自有字段。带有可变接收者的已声明方法需要排他访问权。逐字段克隆仍会保留这些字段所指定的共享语义：`Shared<T>` 的克隆保留同一单元（cell），复制的引用保留同一被引用对象。有关代码生成器（generator）的独立状态与语义，参见[派生](/zh/docs/language/meta/derives#clone)。

具备完整参数声明的同步源码调用会在参数边界处确立一个拥有者。可复制的位置通过声明的值复制保留其调用方的拥有者；仿射值转移所有权，而新鲜临时值直接传递。不可变值参数与可变值参数均在返回时清理。被返回的参数会保留其义务，而返回的字段或元素会在其外层参数被清理之前被复制。引用与裸地址不会转移其被引用对象的所有权。

解释器仅在检查实际生产者、语义签名以及存活环境凭据（live environment receipt）之后，才会复制函数和空闭包（包括存储在记录和变体中的函数和空闭包）。仅有函数类型本身是不够的。原生局部复制和调用同样需要精确的空环境生产者；使该信息失效的寄存器覆写、控制流汇合及中间操作都无法继续复用该信息。闭包体显式声明其环境和用户参数，独立于它们生成的名称。

**实现限制：** 某些由运行时拦截的集合参数以及重复初始化路径仍在使用较旧的复制生产者。在原生聚合体内复制可调用对象仍不受支持，因为其载荷尚未保留所需的生产者证据。没有已证明所有权生命周期的捕获闭包环境在复制与自有参数清理期间会被拒绝。原生可调用对象的清理仍需要环境所有权凭据。不兼容的归档调用约定会在所选函数体执行前被拒绝；仅凭声明本身不足以证明清理合法。这些边界并不代表对所有集合 API、闭包生命周期或原生析构的全面认可。

参数清理同样不能证明引用的生命周期。检查器可能会接受指向存储在调用方自有状态中的按值参数的引用；这并不会延长该参数的生命周期。承诺快照隔离（snapshot isolation）的 API 必须说明如何处理引用、共享句柄和可变嵌套组件；无论是泛型的 `.clone()` 还是成功的外层复制，都无法确立这一承诺。

## 总结 {#summary}

| 概念 | 语法 | 开销 |
|---------|--------|------|
| 托管引用 | `&T` | 1.2–1.7 ns CBGR 检查（目标 ≤ 15 ns） |
| 已检查引用 | `&checked T` | 0 ns |
| 不安全引用 | `&unsafe T` | 0 ns |
| 可变变体 | `&mut T`、`&checked mut T`、... | 同上 |
| 裸指针 | `*const T`、`*mut T` | 0 ns，需要 `unsafe` |
| 堆 | `Heap<T>` | 1 次分配，CBGR 头 |
| 共享 | `Shared<T>` | 1 次分配，原子引用计数 |

## 分配器内部机制 {#allocation-internals}

原生分配设计为 `Heap<T>`、`Shared<T>` 以及集合后备存储采用了一种**受 mimalloc 启发的分配器**，包含三个层级尺度。生成的 AOT 分配必须遵循[无 libc 契约](/zh/docs/architecture/no-libc-architecture)，这仍需对完整的原生可执行文件进行检查。宿主解释器可以使用宿主库，同时保持相同的值与生命周期语义。下文描述的结构阐明的是分配模型，而非稳定的表示 ABI。

### 三级层次结构 {#three-tier-hierarchy}

```
Heap（线程局部） →  Segment（32 MiB） →  Page（64 KiB / 512 KiB）
```

- **Heap**——每线程一个，存储在 TLS 上下文槽位中。拥有 73 个页队列以及一个用于 ≤ 1 KiB 分配的直接访问数组。快速路径上无锁。
- **Segment**——一个 32 MiB 的大块内存，在 Linux 上由单次 `mmap` 支持，在 macOS 上由 `mach_vm_allocate` 支持，在 Windows 上由 `VirtualAlloc` 支持。追踪其 512 个 64 KiB 切片中哪些已提交（committed），哪些已安排清除（purging）。
- **Page**——每页对应单一大小类别。包含三个空闲链表：线程局部（`free`）、延迟局部（`local_free`）以及跨线程（`xthread_free`，原子操作）。

### 73 个大小类别（12.5 % 间距） {#73-size-classes-12-5-spacing}

| 范围 | 类别数 | 间距 |
|---|---|---|
| 8 – 64 B | 8 | 精确 8 字节分箱 |
| 80 – 1 024 B | 16 | 对数分布，12.5 % |
| 1 280 B – 64 KiB | 32 | 对数分布 |
| 80 KiB – 4 MiB | 16 | 对数分布 |
| > 5 MiB | 1 | `huge` 分箱——专用段 |

分配类别：

| 类别 | 大小 | 页大小 |
|---|---|---|
| small | ≤ 8 KiB | 64 KiB |
| medium | ≤ 64 KiB | 512 KiB |
| large | ≤ 16 MiB | 专用 |
| huge | > 16 MiB | 专用段 |

### 快速路径（约 7 条指令） {#fast-path-7-instructions}

对于小对象分配，指令序列为：从 TLS 加载 `CURRENT_HEAP`，按字大小索引直接访问数组，弹出线程局部空闲链表的表头，递增 `used`。无原子操作，无锁，无系统调用。

### 跨线程释放 {#cross-thread-frees}

释放一个属于其他线程而非当前线程的内存块时，会通过单次 CAS 将该块压入 `page.xthread_free`。拥有该页的线程下次从该页分配时会惰性地排空该链表。这使释放路径保持对称，无需在每次释放时让缓存行在核心间弹跳。

### 段遗弃（Segment abandonment） {#segment-abandonment}

当线程退出时，其段会被**遗弃**而非直接释放——它们的 `thread_id` 会被设为 0。向已遗弃段释放内存块的另一个线程可以通过 CAS 认领所有权，并将该段的存活页回收到自己的堆中。

### 惰性清除（Lazy purging） {#lazy-purging}

当页变空时，其切片会被带有时间戳地添加到 `purge_mask` 中。一旦 10 ms 的宽限窗口过去，清除 Pass 就会发出 `madvise(MADV_FREE)`（Linux）、`MADV_FREE`（macOS）或 `VirtualFree(MEM_DECOMMIT)`（Windows）。这使工作集内存在瞬态分配峰值期间保持驻留 RAM。

### CBGR 集成 {#cbgr-integration}

分配返回一个三元组 `(ptr, generation, epoch)`：

- **ptr** 标识槽位，
- **generation** 是页的基础代际加上块自身的代际字节，
- **epoch** 是页初始化时存储的值。专用的 huge 分配在其段头中使用 generation 和 epoch。

`ThinRef<T>` 在 16 字节中存储 `(ptr, generation, epoch_caps)`；解引用时，它会重新读取这三个原子字段，如果其中任一字段已推进则检查失败。释放内存块会递增其槽位代际，因此任何指向它的悬垂引用在下次解引用时都会观测到不匹配。

### 性能目标 {#performance-targets}

| 操作 | 目标 |
|---|---|
| small 分配，热路径 | < 20 ns |
| small 分配，冷路径（新页） | < 100 ns |
| large 分配 | < 5 µs |
| 线程局部释放 | < 15 ns |
| 跨线程释放 | < 50 ns |
| CBGR 解引用校验 | < 5 ns |
| 内存开销 | < 5 % |

可扩展性：线程局部快速路径在多达约 32 个核心上无竞争；超过该规模后，已遗弃段的回收机制占主导。

关于 CBGR 的内部机制，参见 **[CBGR](/zh/docs/language/cbgr)** 与 **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)**。关于跨运行时层级的分配器级开销统计，参见 **[运行时层级 → 内存开销](/zh/docs/architecture/runtime-tiers#memory-costs-across-tiers)**。
