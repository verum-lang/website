---
sidebar_position: 10
title: 内存模型
description: Verum 的内存模型 —— 默认按值复制、可选的仿射与线性所有权、三层 CBGR 引用、值复制语义以及分配器架构。
locale: "zh"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/zh/docs/language/memory-model"
---

# 内存模型 {#memory-model}

Verum 的内存模型围绕一个核心问题设计：**如何在第一天就获得有保障的内存安全，而无需与生命周期体操搏斗？**

## 第一天的心智模型 {#the-day-1-mental-model}

三条规则即可覆盖你编写的几乎所有 Verum 程序：

1. **普通值默认按值复制。** 数值、记录（`Point`）、`List<T>` 和 `Text` 均不受限 —— 赋值 `let b = a` 或将 `a` 传入函数都会保留具有独立自有存储的 `a`。编写日常代码时，你无需与借用检查器对抗。
2. **堆分配与单次使用所有权均为显式且可选的。** 使用 `Heap<T>` 表示独占堆分配，使用 `Shared<T>` 表示原子引用计数的共享所有权；当资源（文件描述符、套接字、事务）不得被复制或静默丢弃时，使用 `type affine` / `type linear`。
3. **引用分为三个层级。** 默认使用 `&T`（Tier 0，由 CBGR（基于能力与代际的引用）进行代际检查，目标开销预算 `< 15 ns`，无需生命周期注解）。逃逸分析会自动将不逃逸的引用提升为 `&checked T`（Tier 1，`0 ns`）。仅将 `&unsafe T`（Tier 2，`0 ns`）保留给 `unsafe` 代码中需要手动证明安全性的场景。

```verum
type Point is { x: Float, y: Float };          // 无约束：按值复制
type affine FileHandle is { fd: Int };         // 可选开启：仅移动资源

fn distance_sq(p: &Point) -> Float {           // Tier 0 借用（&T）—— 不逃逸时自动提升
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // 值复制：a 与 b 相互独立
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b 不受影响

    let d = distance_sq(&b);                   // 借用而不复制
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // 独占堆所有者
    let shared: Shared<Point> = Shared.new(a); // 原子引用计数所有者
    let shared2 = shared.clone();              // 共享同一分配块
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

有关这三大支柱背后的底层 VBC（Verum 字节码）/LLVM 规则，请参阅
**[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)** 与
**[值复制契约](/zh/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**。

## 所有权与值 {#ownership-and-values}

复制值、借用值与转移资源遵循各自不同的契约。`Heap<T>` 声明对某次分配的独占所有权；`Shared<T>` 则提供指向同一分配的多个所有权句柄。引用仅借用访问权限，在被复制时不会成为所有者。

### 复制深度 {#copy-depth}

**[值复制契约](/zh/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
遵循声明的所有权语义。受支持的类型化复制会复制自有的组件，同时保留显式的借用与共享边界：

| 被复制的值 | 复制深度契约 |
|--------------------|---------------------|
| 标量或不可变文本 | 保留该值。 |
| 记录、变体或元组 | 独立存储，自有字段按其声明各自复制。 |
| 定长数组 | 独立元素，每个元素按其声明类型复制。 |
| 受支持的集合存储（`List<T>`、`Map<K, V>`、`Deque<T>`） | 独立的底层存储，包含已初始化自有元素的副本。 |
| 引用（`&T`、`&mut T`、…） | 指向同一被引用对象的另一个引用；复制引用不会延长被引用对象的生命周期。 |
| `Shared<T>` | 指向同一分配的另一个所有权句柄，并递增强引用计数。 |

例如，被复制的记录会独立拥有其嵌套记录：

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

声明为 `P.Output` 的自有字段从为 `P` 选定的实现中获取其复制与清理规则。如果 `Output` 是记录类型，则在复制外层值时其字段获得独立存储；如果 `Output` 是仿射类型，则外层值同样需要转移所有权。缺少或存在歧义的关联类型信息会阻止运行时授权复制。

引用字段或共享句柄保留其显式共享边界。因此，复制任意对象图并不是深层隔离的快照。运行时会拒绝经过自有存储的循环引用，并强制执行工作量与分配限制；它不会遍历任意裸指针，也不会静默接受缺失的所有权声明。

单次使用资源遵循该类型的
**[仿射或线性约束](/zh/docs/language/linearity)**。这些规则不会授权复制独占资源或创建第二个析构义务。受支持的源码边界与当前限制见[下文](#move-vs-copy)。

## 引用：三个层级 {#references-the-three-tiers}

### `&T` —— 托管引用（Tier 0，默认） {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **本质**：受 CBGR 检查的引用。
- **大小**：定长类型为 16 字节（`ThinRef<T>`）；不定长类型（切片、`dyn`）及内部借用为 32 字节（`FatRef<T>`）。
- **目标开销**：每次解引用执行一次代际/纪元校验，设计预算 `< 15 ns`（每当逃逸分析将其提升至 Tier 1 时，开销消除为 `0 ns`）。
- **安全性**：在运行时检测释放后使用（use-after-free）与双重释放（double-free）。

这是默认选择。优先使用 `&T`，并让编译器自动将不逃逸的引用提升。

### `&checked T` —— 编译器已验证，零开销（Tier 1） {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **本质**：编译器已静态证明不可能悬垂的引用。
- **大小**：8 字节（指针宽度）。
- **运行时开销**：`0 ns`。
- **获取方式**：凡是能证明安全性之处，逃逸分析都会自动将 `&T` 提升为 `&checked T`。你也可以在希望编译器强制要求该证明（否则拒绝代码）时显式写出 `&checked T`。

### `&unsafe T` —— 未检查，零开销（Tier 2） {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **本质**：由人工安全性证明支撑的未检查引用。
- **大小**：8 字节。
- **运行时开销**：`0 ns`。
- **安全性**：由程序员保证 —— 解引用需要 `unsafe` 代码块。

用于 FFI、分配器以及因逃逸分析范围之外的原因而保持不变量成立的内层循环。

### 如何选择层级 {#choosing-a-tier}

```text
默认安全：           使用 &T
性能关键：           使用 &T，由逃逸分析提升至 &checked T（或写 &checked T 予以锁定）
FFI / 手动证明：     在 unsafe 内使用 &unsafe T，并附带 // SAFETY: 注释
```

有关完整的层级协变/强制转换规则、VBC 操作码及逃逸分析细节，请参阅
**[引用](/zh/docs/language/references)** 与
**[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)**。

## 可变性 {#mutability}

引用默认不可变。可变变体如下：

```verum
&mut T            // 可变托管引用（Tier 0）
&checked mut T    // 可变已检查引用（Tier 1）
&unsafe mut T     // 可变未检查引用（Tier 2）
```

**别名规则**：

- 多个 `&T` 引用可以共存 —— 读取可以自由共享。
- `&mut T` 引用具有排他性 —— 在其存在期间，不得存在指向同一值的其他引用。

这些属于别名约束要求。代际检查确立的是其所验证访问的存活性；它本身并不确立排他访问权或正确的资源清理。有关当前的生命周期限制，请参阅
**[引用 → 资源生命周期](/zh/docs/language/references#resource-lifetime)**。

## 裸指针 {#raw-pointers}

```verum
*const T        // 不可变裸指针
*mut T          // 可变裸指针
*volatile T     // 易失读取（MMIO）
*volatile mut T // 易失写入（MMIO）
```

裸指针是纯地址 —— 无大小元数据、无生命周期、无代际检查。它们通过 `extern "C"` 与 `ffi` 块与 C 互操作；解引用需要 `unsafe`。

由辅助函数返回的元素指针在记录数组中保持其位置。对于多字段记录 `Reading`，通过 `*mut Reading` 读取或写入字段会访问所选元素的对应字段，而 `*const Reading` 允许读取这些字段。

在 macOS 原生构建中，当泛型 `ptr_write` 的目标来自 `base.offset(i)` 时，可能会使多字段记录处于部分初始化状态。在已分配元素上逐字段赋值可在两个执行层中可靠地初始化该记录。

## 堆分配 {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // 递增原子引用计数
```

- **`Heap<T>`** —— 独占、自有的堆分配。
- **`Shared<T>`** —— 原子引用计数、受 CBGR 追踪的共享分配。

`Heap<T>` 与 `Shared<T>` 在 VBC 解释器与原生 AOT 执行中均可工作。

## 析构与 Drop {#drops-and-destructors}

`Drop` 协议为自有值定义清理逻辑：

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

正确的资源所有权决定了哪个作用域或消费调用负责清理。仅复制值或按值传递参数本身并不会建立拥有独立析构函数的新所有者。字节码编译器支持从经证明的直接局部变量以及受支持的新构造聚合构造器中显式返回仿射值。向函数或方法参数转移所有权并不证明其结果的所有权：在确定承载资源的结果生产者之前，返回该结果（包括嵌套在另一构造器中）会被拒绝。无约束的结果仍可返回，同时调用方清理其余局部变量。延迟清理或逃逸清理同样会限制这些返回路径。通用的原生自有对象销毁仍受限于
**[资源生命周期限制](/zh/docs/language/references#resource-lifetime)**。

## 移动与复制 {#move-vs-copy}

对于普通可复制值，从具名位置进行的受支持复制会保留源值可用：`let b = a` 使 `b` 拥有自己的外层值。全新的临时值则直接转移，无需额外复制。这一区分独立于 `Copy` 协议以及 `affine` / `linear` 资源转移；缺少 `Copy` 并不意味着每次赋值或传参都会自动移动所有权。

通过可变引用赋值会替换调用方槽位中的值。在 `*slot = next` 中，替换在旧所有者的析构函数运行之前生效，而新所有者会在其自身生命周期结束时被销毁。当另一个函数转发该引用时亦然。覆写存活的 `linear` 值会丢失其未履行的消费义务，因此检查器会拒绝该赋值，包括通过字段进行的覆写。

显式 `.clone()` 遵循所选类型的克隆契约。对于未声明 `clone` 方法的普通记录，检查器在允许 VM 复制外层记录之前会检查其字段类型。排他引用、仿射资源或带有可写存储的嵌套记录会阻止这种隐式克隆。若要赋予嵌套值独立的所有者，请定义一个构造外层值并复制其自有字段的 `clone` 方法。带有可变接收者的已声明方法需要排他访问权。逐字段克隆仍保留显式共享边界：克隆 `Shared<T>` 保留同一个单元，复制引用保留同一个被引用对象。有关独立的派生生成器规则，请参阅
**[派生 → Clone](/zh/docs/language/meta/derives#clone)**。

具有完整参数声明的同步源码调用会在参数边界建立所有者。可复制位置通过声明的值复制保留其调用方的所有者；仿射值转移所有权，而全新临时值直接传递。不可变值参数与可变值参数均在返回时清理。被返回的参数保留其义务，而被返回的字段或元素会在其外层参数清理前被复制。引用和裸地址不转移其被引用对象的所有权。

解释器仅在检查实际生产者、语义签名以及存活环境凭证之后，才会复制函数和空闭包（包括存储在记录与变体中的函数与闭包）；仅凭函数类型不足以授权复制。原生局部复制与调用同样需要确切的空环境生产者；寄存器覆写、控制流汇合以及使该信息失效的中间操作都不能复用它。闭包体显式声明其环境与用户参数，独立于其生成的名称。

**实现限制：** 部分由运行时拦截的集合参数和重复初始化路径仍在使用较旧的复制生产者。由于其载荷尚未保留所需的生产者证据，目前仍不支持复制原生聚合体内的可调用对象。在复制和自有参数清理期间，未证明所有权生命周期的捕获闭包环境会被拒绝。原生可调用对象清理仍需要环境所有权凭证。不兼容的归档调用约定会在所选函数体执行前被拒绝；仅凭声明并不能证明清理合法。这些边界并不涵盖所有集合 API、闭包生命周期或原生销毁场景。

参数清理同样不证明引用生命周期。检查器可以接受存储于调用方自有状态中的、指向按值参数的引用；这并不会延长该参数的生命周期。承诺快照隔离的 API 必须说明如何对待引用、共享句柄以及可变嵌套组件；无论是泛型 `.clone()` 还是成功的外层复制，都不能建立这种承诺。

有关跨 VBC 与 LLVM 的完整降级规范，请参阅
**[值复制契约](/zh/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** 与
**[返回引用契约](/zh/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**。

## 汇总 {#summary}

| 概念 | 语法 | 所有权 / 运行时开销 |
|---------|--------|--------------------------|
| 普通值 | `let b = a;` | 按值复制（独立自有存储） |
| 仿射 / 线性类型 | `type affine T`, `type linear T` | 编译期仅移动 / 必须消费（`0 ns`） |
| 托管引用（Tier 0） | `&T`, `&mut T` | `< 15 ns` CBGR 检查目标（若提升则为 `0 ns`） |
| 已检查引用（Tier 1） | `&checked T`, `&checked mut T` | `0 ns`（编译器证明安全） |
| 未检查引用（Tier 2） | `&unsafe T`, `&unsafe mut T` | `0 ns`（`unsafe` 中人工证明） |
| 裸指针 | `*const T`, `*mut T` | `0 ns`，需要 `unsafe` |
| 独占堆分配 | `Heap<T>` | 1 次堆分配 + CBGR 头部 |
| 共享堆句柄 | `Shared<T>` | 1 次堆分配 + 原子引用计数 |

## 分配器内部原理 {#allocation-internals}

原生分配设计采用**受 mimalloc 启发的分配器**，为 `Heap<T>`、`Shared<T>` 以及集合底层存储提供三层尺度结构。生成的 AOT 分配遵循
**[无 libc 架构](/zh/docs/architecture/no-libc-architecture)**
（Linux/FreeBSD 上使用直接 OS 系统调用，macOS 上使用 `libSystem`，Windows 上使用 `kernel32`/`ntdll`）。宿主解释器可以使用宿主库，同时保持相同的值与生命周期语义。下文结构描述的是分配模型，而非稳定的表示 ABI。

### 三层层级结构 {#three-tier-hierarchy}

```text
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** —— 线程局部对象，存储于 TLS 上下文槽位。拥有 73 个页队列以及用于 `≤ 1 KiB` 分配的直接访问数组。快速路径无锁。
- **Segment** —— 32 MiB 大块，由单次 `mmap`（Linux）/ `mach_vm_allocate`（macOS）/ `VirtualAlloc`（Windows）支撑。追踪其 512 × 64 KiB 切片中哪些已提交、哪些已调度待回收。
- **Page** —— 每个页对应单一大小级别。包含三条空闲链表：线程局部（`free`）、延迟局部（`local_free`）和跨线程（`xthread_free`，原子操作）。

### 73 个大小级别（每倍频程 4 个子分箱） {#73-size-classes-12-5-spacing}

| 范围 | 级别数 | 间距 |
|------------------|---------|---------|
| 8 – 64 B | 8 | 精确 8 字节分箱 |
| 80 – 1 024 B | 16 | 对数分布，每倍频程 4 个分箱 |
| 1 280 B – 64 KiB | 24 | 对数分布，每倍频程 4 个分箱 |
| 80 KiB – 4 MiB | 24 | 对数分布，每倍频程 4 个分箱 |
| 5 MiB | 1 | 最高常规分箱（`5 242 880` B） |
| > 5 MiB | — | `huge` 分箱 —— 专用段 |

分配分类：

| 类别 | 大小 | 页大小 |
|--------|-----------|-----------|
| small | ≤ 8 KiB | 64 KiB |
| medium | ≤ 64 KiB | 512 KiB |
| large | ≤ 5 MiB | 专用 |
| huge | > 5 MiB | 专用段 |

### 快速路径（约 7 条指令） {#fast-path-7-instructions}

对于小对象分配，指令序列为：从 TLS 加载 `CURRENT_HEAP`，按字大小索引直接访问数组，从线程局部空闲链表弹出表头，并递增 `used`。无原子操作、无锁、无系统调用。

### 跨线程释放 {#cross-thread-frees}

当释放所属线程并非当前线程的内存块时，会通过单次 CAS 将该块压入 `page.xthread_free`。所属线程在下一次从该页分配时会惰性排空该链表。这使得释放路径保持对称，无需在每次释放时让缓存行在核心间弹跳。

### 段遗弃 {#segment-abandonment}

当线程退出时，其段会被**遗弃**而非立即释放 —— 它们的 `thread_id` 会被置为 0。另一个向已遗弃段释放内存块的线程可以通过 CAS 认领所有权，并将该段的存活页回收到自己的堆中。

### 惰性清除 {#lazy-purging}

当一个页变空时，其切片会被加入带有时间戳的 `purge_mask`。一旦 10 ms 宽限窗口过去，清除遍历会发出 `madvise(MADV_FREE)`（Linux）、`MADV_FREE`（macOS）或 `VirtualFree(MEM_DECOMMIT)`（Windows），从而在短暂的分配峰值期间让工作集内存保持常驻。

### CBGR 集成 {#cbgr-integration}

分配返回一个三元组 `(ptr, generation, epoch)`：

- **`ptr`** 标识槽位，
- **`generation`** 是页的基础代际加上块的代际计数器，
- **`epoch`** 是页初始化时存储的纪元（专用的 huge 分配则使用其段头中的代际和纪元）。

`ThinRef<T>` 在 16 字节中存储 `(ptr, generation, epoch_caps)`（`FatRef<T>` 为 32 字节，用于不定长及内部引用）。解引用时，校验路径会原子地加载分配头中合并的 `generation` 与 `epoch` 字，若任一者发生推进则触发陷阱。释放内存块会递增其槽位代际，因此任何未失效的引用在下次解引用时都会检测到不匹配。

### 性能目标 {#performance-targets}

| 操作 | 目标预算 |
|---------------------------------|---------------|
| 小对象分配，热路径 | `< 20 ns` |
| 小对象分配，冷路径（新页） | `< 100 ns` |
| 大对象分配 | `< 5 µs` |
| 线程局部释放 | `< 15 ns` |
| 跨线程释放 | `< 50 ns` |
| CBGR 解引用校验 | `< 15 ns`（提升至 `&checked T` 时为 `0 ns`） |
| 内存开销 | `< 5 %` |

可扩展性：线程局部快速路径在约 32 核以内可无争用运行；超过该规模后，遗弃段回收占据主导。

## 另请参阅 {#see-also}

- **[心智模型与罗塞塔石碑](/zh/docs/getting-started/mental-model)** —— 默认按值复制与三层引用一览。
- **[引用](/zh/docs/language/references)** 与 **[CBGR](/zh/docs/language/cbgr)** —— 面向用户的引用与 CBGR 指南。
- **[线性类型](/zh/docs/language/linearity)** —— `affine` 与 `linear` 亚结构资源类型。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)** —— 头部布局、能力位、逃逸分析遍与 VBC 操作码。
- **[内建、值复制与 ABI 契约](/zh/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** —— VBC/LLVM 值复制与返回引用契约。
- **[运行时层级 → 内存开销](/zh/docs/architecture/runtime-tiers#memory-costs-across-tiers)** —— 跨运行时层级的分配器成本核算。
