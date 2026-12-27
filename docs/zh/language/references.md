---
sidebar_position: 11
title: 引用
description: "Verum 文档：引用。"
locale: "zh"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/zh/docs/language/references"
---

# 引用 {#references}

Verum 提供三个引用层级以及裸指针。引用语法用于选择安全义务；它既不
选择执行后端，也不转移被引用值的所有权。

| 形式 | 由谁确立有效性？ |
|---|---|
| `&T` / `&mut T` | 托管引用在需要时使用运行时 CBGR（基于能力与代际的引用）校验。 |
| `&checked T` / `&checked mut T` | 编译器必须确立所需的证明。 |
| `&unsafe T` / `&unsafe mut T` | 程序员对有效性负责。 |

这些层级独立于解释器/原生的[执行模式](/zh/docs/architecture/runtime-tiers)。
下文给出的布局描述的是 CBGR 运行时结构，而非面向每一个降级后引用的
稳定外部函数 ABI。

## 所有权与借用一览 {#ownership-and-borrowing-at-a-glance}

| 形式 | 所有权 | 安全性检查 | 典型用途 |
|---|---|---|---|
| `T` | 拥有值（按值复制 / `affine` 类型则移动） | 编译期 | 默认的数据传递与局部值 |
| `&T` / `&mut T` | 借用的托管引用 | CBGR 头检查（约 1.2–1.7 ns；预算 `< 15 ns`） | 随处可用的默认借用 |
| `&checked T` / `&checked mut T` | 借用的静态引用 | 编译器逃逸证明（0 ns） | 已证明局部的热循环 |
| `&unsafe T` / `&unsafe mut T` | 借用的未检查引用 | 程序员安全性证明（0 ns） | 经审计的 unsafe 内部实现与内核 |
| `Heap<T>` | 独占堆分配 | CBGR 头 + 确定性析构（drop） | 递归类型、稳定的固定地址 |
| `Shared<T>` | 原子引用计数堆所有者 | 原子引用计数 + CBGR | 跨任务共享的不可变 / 内部可变状态 |
| `*const T` / `*mut T` | 裸 C-ABI 指针 | 解引用需要 `unsafe` | FFI 边界（`extern "C"`）与 MMIO |

## Tier 0 —— `&T`（托管引用） {#tier-0-t-managed}

默认形式。一个 16 字节的引用（`ThinRef<T>`），包含：

- 1 个 8 字节的对象指针；
- 1 个 4 字节的代际标签（generation tag）；
- 4 字节的纪元/能力（epoch/capability）元数据。

对于非固定大小类型（切片、`dyn Protocol`），引用是一个 32 字节的
`FatRef<T>`，额外携带长度或虚表指针。

**每次解引用**都会针对对象头执行一次 CBGR 检查，目标开销预算 `< 15 ns`（当逃逸分析将该引用提升为 `&checked T` 时消除为 `0 ns`）。如果代际已经推进，检查会中止执行并触发 `UseAfterFreeError`。

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**当编译器能够证明引用不可能悬垂时**，逃逸分析可以为其各使用点选择
受检层级并消除运行时校验。提升（promotion）是基于实际引用流进行的
编译期决策；简短示例本身并不构成提升的证明。

按值传递的记录可以持有可变引用。例如，如果记录字段 `entry.current`
的类型为 `&mut Cell`，则接收 `self` 的方法可以对 `self.current.value`
赋值。替换 `self.current` 中的引用需要对该记录的可变访问权限。通过
`&Entry` 借用该记录则授予沿该路径的读取访问权限。

## Tier 1 —— `&checked T`（零开销） {#tier-1-checked-t-zero-cost}

一个原始的 8 字节指针，附带**编译期证明**，证明该指针在其使用的
整个持续时间内保持存活。

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` 表达的是对“经编译器证明的引用”的要求。在生命周期与
别名事实可供分析使用的边界处，它非常有用。它并非能让任意内存变安全的
类型转换，也不会在该指针源自非安全代码时免除调用方的义务。

`&checked T` 通常用于：
- 即使是每次解引用的 CBGR 检查也会累积成可观开销的热路径（每帧数十亿次迭代）；
- 调用方天然提供短生命周期引用的函数边界；
- 编译器逃逸分析能够稳健生效的泛型数值 / 迭代器代码。

## Tier 2 —— `&unsafe T`（由你证明） {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` 具有与 `&checked T` 相同的 8 字节布局，但不需要编译器
证明。创建、传递和存储它是安全的；**解引用**它则需要 `unsafe { ... }` 块。

在以下情况下使用 `&unsafe T`：
- 与 C 代码交互；
- 编译器确实无法验证某个你已知成立的性质（例如来自内存映射区域的指针）；
- 在 `core.mem` 内部编写原语。

在应用程序代码中，`&unsafe T` 应当十分罕见——通常应局限在单个函数内，
并附带注释说明其安全义务。

## 作为方法接收者的层级 {#tiers-as-method-receivers}

方法接收者像其他任何引用一样接受引用层级：

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Tier 0
    fn read_fast(&checked self) -> Int { self.value } // Tier 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Tier 2
}
```

这三者都是方法，调用方式也相同——`c.read_fast()`。引用层级改变的是
引用安全义务。方法查找仍然使用接收者的声明类型。
拥有所有权的接收者（`%self`）和按值传递的接收者（`self`）同样属于
方法；只有完全不带接收者的函数才是关联函数，以 `Counter.new()` 的
形式调用。

## 强转规则 {#coercion-rules}

```
&checked T   ≤   &T             (自动拓宽)
&unsafe T    ≤   &checked T     (需要 `unsafe`)
&T           ↛   &checked T     (需要证明)
&T           ↛   &unsafe T      (需要 `unsafe`)
```

## 穿透包装器访问 —— `Deref` {#reaching-through-a-wrapper-deref}

`Deref` 将包装器与一个 `Target` 关联起来，并提供指向该目标的引用。
字段访问、索引操作以及方法查找都可以沿此关系追踪。显式写法
`(*wrapper).method()` 会让中间的解引用过程在源码中可见。

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

在该声明中，`Boxy<Item>` 的 `Target = Item`。它并不会变成 `Item`：
包装器仍保留自身的类型以及声明在其上的任何方法。接收者自有的方法
优先级高于穿透 `Deref` 链的查找。可变操作还需要相应的可变引用与
`DerefMut` 契约；仅靠 `Deref` 不授予修改权限。

使用 `&*guard` 来借用 `Deref` 实现的目标。如果绑定是可变的且其类型
实现了 `DerefMut`，则 `&mut *guard` 独占借用同一目标。借用结束后，
通过该引用所做的写入操作通过守卫依然可见。

调用方的泛型约束决定了包装器上是否有条件实现可用。对于处于带有
`T: Clone` 约束的函数中的 `value: &Maybe<T>`，`value.clone()` 返回
`Maybe<T>`。存在值时会克隆其载荷一次；空值时返回 `None`。

即使包装器本身是被拥有的，`Deref` 目标也是被借用的。因此，调用一个
按值接收仿射（affine）或线性（linear）目标的方法需要 `Deref` 所无法
提供的所有权。接收 `&self` 的方法可以反复检视该目标。这一区分同样
适用于通过引用别名和嵌套解引用进行的访问。

标准库中的 `Heap<T>` 和 `Shared<T>` 声明了这一关系。当仿射守卫实现
`Drop` 时，通过其 `Deref` 或 `DerefMut` 实现获取的引用只能在守卫
存活期间使用。即使守卫存储的是指向生命周期长于它的数据的引用，也是
如此。请在守卫离开作用域之前读取或更新受保护的值。

**已知限制：** 限定的包装器接收者、链式方法结果以及穿透 `Deref` 的
嵌套字段在某些构建中仍存在编译器缺口。尤其是，直接访问在解释器中
能够正常工作，并不证明导入的泛型链在原生编译过程中能保留其类型。
尚在验证中的修正不构成全面的兼容性保证。

## 限定类型身份 {#qualified-type-identity}

限定名称既标识声明模块，也标识类型。挂载该类型会为该身份引入一个
局部拼写：

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

在这里，`Shared<AtomicBool>` 指代与限定拼写相同的类型参数，因为显式
挂载将 `AtomicBool` 解析为该声明。`Shared<Int>` 则是不同的实例化。
两个无关模块各自声明同名短名称的类型，并不会使这些类型可以互换。

相同的身份规则也适用于引用内部以及嵌套泛型参数。在模块边界处请使用
显式挂载或限定名称以明确所指的声明；限定本身不会执行类型转换。参见
[模块](/zh/docs/language/modules)。

**已知限制：** 导入的签名与源码限定的引用参数在某些编译器路径中仍
存在类型身份传播不完整的问题。不要通过缩短类型名称来使无关类型变得
可接受，也不要将字段猜测诊断当作编译器选择了正确记录布局的证据。

## 资源生命周期 {#resource-lifetime}

当函数参数或返回值要求 `Int` 时，它可以接收一个借用的整数。例如，
声明为 `fn slot(n: &Int) -> Int` 的函数可以返回 `n`，而调用方可以
将其结果用作数组索引。以这种方式传递的无约束记录会提供一份独立副本。
所选类型为 `&T` 的参数则会保留该引用及其访问权限。

记录可以持有指向其调用方所拥有存储的切片。对于字段 `data: &[Int]`，
`&cursor.data[i]` 借用该存储的一个元素。`&cursor.data[start..end]`
借用具有相同生命周期边界的一段范围。当底层存储保持存活时，局部游标
可以返回这两个值中的任意一个。取 `&cursor.data` 借用的则是游标自身
中的描述符字段。拥有多条返回路径的方法必须在每一条返回分支上都满足
生命周期边界。

方法可以借用存储在列表中的元素的字段。例如，当 `row = &rows[i]` 时，
`row.0` 上的 `clone` 方法可以返回一个持有指向其自身字段引用的值。
在该副本持有该引用期间，源列表必须保持存活。

接收 `@noescape &mut self` 与 `@noescape other: &Holder<T>` 的方法
可以返回已存储在任一持有者中的引用。两个借用都在调用返回时结束。
只要被引用的值保持存活，调用方在使用结果的同时就可以再次借用接收者。

轮询帧（polling frame）可以通过独占引用持有工作器（worker），并将
另一个临时字段传递给工作器的方法。如果工作器返回一个它已持有的
`&Int`，调用方可以在该帧被消费之后继续保留该引用。原始整数必须保持
存活。若工作器将指向临时字段的引用存入自身状态，则会比拥有该临时字段
的帧存活得更久。即使该方法返回的是拥有所有权的整数，编译器也会拒绝
该调用。泛型调用方会检查所选的工作器实现，包括从已编译归档中导入
协议与帧的情况。

在变体中返回的闭包会保留每一个捕获的值。声明为 `fn command(&self) -> Job`
的具体协议方法可以用 `let n = self.n` 复制一个 `Int` 字段，并返回
`Job.Run(move || n)`。该命令可以在模型离开作用域之后运行。如果 `n`
是一个类型为 `&Int` 的字段，复制该字段会保留原引用。其被引用对象必须
一直存活到该命令最后一次使用完毕。对 `Int` 字段取 `&self.n` 会借用
模型本身，并在命令持有该借用期间阻止对该字段的修改。当调用方从已编译
归档中导入该实现时，这些生命周期检查同样适用。

引用借用的是对值的访问权；由资源所有者决定该值如何销毁。传递 `&T`、
解引用包装器或转换地址都不会建立新的所有者。因此，引用有效性检查不能
替代正确的 `Drop` 行为。

资源管束属于值本身，而不属于指向它的引用。对仿射或线性值的引用进行
匹配或重借用（reborrowing）并不会消费所有者。从借用存储中按值读取
资源会被拒绝，包括通过字段、元组元素、索引以及隐式参数转换的方式。
引用层级不会免除此所有权要求。

**已知限制：** 通用的原生拥有对象销毁与锁守卫释放尚不完整。解释器
互斥锁检查也可能在守卫仍在作用域内时报告锁已释放。当所有者的生命周期
不正确时，借用访问仍可能看似正常工作；请在每个后端中全程验证守卫
使用与清理期间的所有权。

通过惰性初始化访问器使用原生借用结果时，在初始化成功之后也可能会
失败。`root_supervisor()` 访问器链就是受影响的案例之一。仅检查存储的值
并不足以验证通过整个调用链返回的引用。参见
[运行时覆盖情况](/zh/docs/stdlib/runtime#submodule-status-overview)。

## 复制拥有所有权的值 {#copying-owned-values}

显式的 `.clone()` 会使用所选的方法及其声明的契约。当两个分量都实现
`Clone` 协议时，序对 `(A, B)` 也实现 `Clone`。克隆一个序对会分别调用
每个分量的实现并保留其位置。要求 `T: Clone` 的泛型代码会检查这两个
见证。

当 `T` 实现 `Clone` 时，定长数组 `[T; N]` 也实现 `Clone`。克隆该数组
会按索引递增顺序为每个元素调用一次元素方法，并将每个结果放入等长的
新数组中。空数组不调用任何元素方法，但仍要求 `T: Clone`。

当没有已声明的方法适用时，编译器可以允许对完整布局已知的无约束值进行
结构化复制。嵌套记录、元组、和类型载荷以及定长数组会各自独立地复制其
拥有的分量：

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

结果为 `73`：修改 `copied.item` 不会影响 `original.item`。引用字段会
保留其引用及生命周期；复制外层记录并不会复制其被引用对象，也不会允许
局部借用逃逸。

获取器（getter）可以返回包含共享句柄保留副本的记录。例如，消费由
`CancellationTokenSource.token()` 返回的令牌后，源对象仍可用于调用
`cancel()`。存储在句柄中的引用保留其原始生命周期。携带指向局部值
引用的句柄必须保持在该值的生命周期范围之内。

结构化复制要求每一个拥有所有权的分量都获得许可。仿射资源与线性资源、
可变引用、未知的可调用捕获以及不透明存储都会被拒绝。因此，泛型函数
不能假设所有可能的 `T` 都支持此操作。集合与共享句柄的方法保留其各自
声明的所有权契约；结构化复制规则并非针对任意对象图的通用快照机制。

失败的所有权检查会指出复制值或共享闭包捕获所需的证据。缺失的 VBC
声明会指明字节码所需的类型描述符。缺失的字段类型会指向声明该字段的
记录与字段，即使外层值包含多个记录也是如此。仿射或线性所有权诊断会
指出施加该约束的分量。当复制会违反该约束时，请借用该分量或转移其
所有者。

## 可变引用 {#mutable-references}

每个层级都有对应的可变变体。

```verum
&mut T            // 独占，受 CBGR 检查
&checked mut T    // 独占，零开销
&unsafe mut T     // 独占，由你证明
```

每个层级均适用标准的别名规则：当存在某个可变引用时，同一值不得同时
存在任何其他引用（无论属于哪个层级）。

独占引用可以在结果中传递。提取出的引用会使其原所有者保持在被借用状态。
在下面代码中，内层块会先释放第一次借用，然后代码才再次借用同一块堆
分配。如果让两个引用同时保持存活，第二次调用处就会产生借用错误。

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

记录可以拥有一个堆分配列表。如果其字段为 `children: List<Heap<Node<T>>>`，
调用 `bucket.children[0].as_mut()` 会借用所存储的节点。在句柄存活期间，
所选的子节点会保持被借用状态。当句柄离开作用域后，调用方即可更新相邻
字段，例如 `bucket.keys`。通过该句柄追加到节点中的引用必须存活足够长
的时间，以便节点安全持有它。

原生 Tier 1 AOT 在可变与共享的方法和函数调用中均会保留被借用元组元素的存储位置。借用列表中存储的元组元素（`&mut rows[i].1` 或 `&rows[i].1`）、直接借用栈上元组、通过 `Maybe<&mut T>` 等变体返回可变元素引用，以及将可变借用透传给只读 `&self` 方法，都会保留槽位身份，从而支持就地字段更新、整体值替换以及降权后的共享读取。

## 内部可变性 {#interior-mutability}

有时你需要通过不可变引用来进行修改（例如缓存、惰性初始化）。标准库
通过以下类型提供此能力：

- `Cell<T>` —— 基于复制的内部可变性，`!Sync`。
- `RefCell<T>` —— 运行时借用检查，`!Sync`。
- `OnceCell<T>` —— 单次写入，`!Sync`。
- `AtomicInt`、`AtomicBool`、`AtomicU8`、`AtomicU16`、`AtomicU32`、`AtomicU64`、`AtomicPtr<T>` —— 无锁原子类型（`core.sync.atomic`），`Sync`。
- `Mutex<T>` / `RwLock<T>` —— 加锁同步，`Sync`。

这些类型承载可变修改 API；它们对外的引用仍然是 `&T`。

## 数据结构中的引用 {#references-in-data-structures}

将引用存储在记录中并不会延长被引用对象的生命周期。编译器会拒绝已知的
局部存储逃逸，包括由 `match` 选出的引用以及在返回值中携带的引用。托管
引用在解引用时还会接受 CBGR 检查。当数据结构必须保持其内容存活时，
请使用拥有所有权的字段：

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

一个记录可以借用另一个已经持有共享引用的记录。例如，如果 `handle.cell`
指向一个局部记录，而 `cell.loan` 持有调用方提供的引用，那么读取
`handle.cell.loan` 会复制该引用。它可以比这两个记录存活得更久。如果
所选字段持有的是指向局部整数的引用，编译器会拒绝将其返回。

和类型字段可以持有调用方提供的共享引用。对于
`type Slot is Missing | Held(&Int);`，设置器可以执行
`self.slot = Slot.Held(input);`。只要原始被引用对象仍存活，调用方
就可以返回该记录。若返回时携带指向即将离开作用域的局部变量的引用，
则会触发生命周期错误。

当记录需要将值保持到创建它的作用域之外时，请使用 `Shared<T>` 等拥有
所有权的类型。借用引用（即使带有显式生命周期参数）也不会转移所有权
或延长被引用对象的生命周期。前文提到的资源清理限制依然适用于原生执行。

## 迭代期间的借用 {#borrowing-during-iteration}

为 `for` 迭代对象创建的托管借用会在循环结束时终止（前提是没有引用逃逸）。
之后集合即可被修改：

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

将元素引用保存到外部变量或数据结构中会使源集合在循环结束后依然保持
被借用状态。将该引用经由函数传递也不会解除这一义务。指向临时迭代存储
的引用不能被保存到生命周期长于该存储的位置。

### 临时借用与语句生命周期 {#temporary-borrows-and-statement-lifetime}

对临时值的借用在当前语句内被消费时是合法的（例如将
`Text.from("hello").as_bytes()` 或 `&['a', 'e', 'i']` 直接传入函数调用）。
若在创建该临时所有者的语句结束后仍保持借用，将被 `E312` 拒绝；当借用
需要跨越后续语句时，请先将所有者绑定到具名变量：

```verum
// 合法：临时借用在同一语句内被消费。
let len = Text.from("hello").as_bytes().len();

// 合法：具名所有者的生命周期长于被借用的切片。
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## 取地址 {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // 需要证明
let u: &unsafe Int  = &unsafe x;    // 显式指定
```

取地址运算符遵循存储所在的层级。对局部变量执行 `&x` 始终以 `&T` 形式
获取；若逃逸分析成功，编译器可能会将其提升为 `&checked T`。

## 裸指针 {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

裸指针可以跨越 FFI 边界，并可通过显式指针转换构造。它们不携带受管
生命周期；解引用它们属于 `unsafe` 操作。指针转换不会使源分配保持存活。

以下场景使用裸指针：
- 与接收 `void*` / `T*` 的 C API 进行 FFI 交互；
- 内存映射 I/O（`*volatile` 变体禁止编译器重排）；
- 内存子系统自身的实现。

## 引用上的能力位 {#capability-bits-on-references}

每个 `ThinRef` / `FatRef` 的 `epoch_caps` 字都携带 8 个能力位，
取自 CBGR 能力集：

| 位 | 名称 | 含义 |
|-----|------|------|
| 0 | `READ` | 允许读取 |
| 1 | `WRITE` | 允许写入 |
| 2 | `EXECUTE` | 目标可调用 |
| 3 | `DELEGATE` | 可移交给另一个上下文 |
| 4 | `REVOKE` | 持有者可吊销副本 |
| 5 | `BORROWED` | 此为借用，而非所有者 |
| 6 | `MUTABLE` | `&mut` 语义 |
| 7 | `NO_ESCAPE` | 优化提示 —— 引用无法逃逸 |

能力会**单调**衰减：`Database with [READ]` 引用的 `WRITE` 位已被清除，
且永远无法重新获得。显式运行时引用衰减（`r.attenuate(Capability.ReadOnly)`
与 `r.attenuate(Capability.ReadWrite)`）在 Tier 0（VBC 解释器）与 Tier 1
（原生 AOT）上统一编码权威的 CBGR 能力位掩码（`READ` 或 `READ | WRITE`）。
将可变引用衰减为 `Capability.ReadOnly` 会在 `ThinRef`、`FatRef`、投影槽位与
暴露的字段借用上剥离写权限，而对只读或已衰减的引用应用 `Capability.ReadWrite`
绝不会将其重新拓宽为可写。不受支持的能力（如单独的 `WriteOnly` 或自定义领域能力）
以及伪造或未知的线缆能力掩码会在代码生成、字节码解码、Tier 0 分派与 Tier 1 降级
阶段被显式拒绝。运行时的能力检查代价仅为一次 AND 运算加一次分支跳转（约 1 ns）。

## 风险指针协议 {#hazard-pointer-protocol}

在读取方从 `ThinRef` 加载代际值到实际解引用指针之间的瞬间，分配器
可能会释放目标并递增代际。CBGR 通过**风险指针（hazard pointers）**
（`core/mem/hazard.vr`）以及由 `ThinRef<T>.try_deref` 和 `deref_thin`
返回的作用域受限 `affine` 守卫 `ThinRefGuard<T>` 来防止这种竞态：

1. 在拒绝空指针和缺失读能力后，读取方会在读取分配元数据之前，以
   `SeqCst` 内存序将目标地址发布到每线程风险槽位（hazard slot）中。
2. 在包括 AOT 在内的所有执行层级上运行完整的 CBGR 代数与纪元校验
   （不存在仅检查空指针的绕过路径）。
3. 校验成功后，`try_deref` / `deref_thin` 返回一个作用域受限的 `affine`
   守卫 `ThinRefGuard<T>`（实现 `Deref<Target = T>`、`as_ref`、`as_ptr`、
   `release` 和 `Drop`），在释放前的所有读取期间持续保留已发布的风险槽位，
   并将派生借用静态绑定至该守卫的作用域。
4. `Heap<T>.drop` 与 `cbgr_dealloc` 通过 `core/mem/hazard.vr` 协同退役：
   代数立即撤销，若有任意风险槽位正在保护目标，则推迟载荷析构与物理释放，
   并在最后一个保护性守卫被释放时确定性地完成回收。

## 各层级的 VBC 操作码 {#vbc-opcodes-per-tier}

每个层级都会降级为不同的 VBC（Verum 字节码）指令，从而使层级决策从
编译器一直保留到执行器：

| 操作码 | 十六进制 | 层级 | 运行时行为 |
|--------|----------|------|------------|
| `Ref` | 0x70 | 0 | 创建 Tier 0 托管引用（`&src`） |
| `RefMut` | 0x71 | 0 | 创建 Tier 0 可变托管引用（`&mut src`） |
| `Deref` | 0x72 | — | 带 CBGR 校验的解引用（`< 15 ns` 目标） |
| `DerefMut` | 0x73 | — | 带 CBGR 校验的可变解引用 |
| `ChkRef` | 0x74 | — | 显式校验守卫 |
| `RefChecked` | 0x75 | 1 | 0 ns —— 编译器已证明安全 |
| `RefUnsafe` | 0x76 | 2 | 0 ns —— 非安全，由用户保证 |
| `DropRef` | 0x77 | — | 释放引用（记账） |

降级这些指令时，后端必须保留引用层级以及被引用值的地址。指向字段的
引用在传递给另一个函数时，仍必须寻址该字段；其内容不能替代其地址。
参见 **[CBGR 内部原理 → VBC 层级操作码](/zh/docs/architecture/cbgr-internals#vbc-tier-opcodes)**。

## 逃逸分析提升模型 {#escape-analysis-promotion-model}

编译器的逃逸分析套件（`verum_cbgr`）将每个引用分类为四种逃逸
状态之一：

| 状态 | 含义 | 层级决策 |
|------|------|----------|
| `NoEscape` | 可证明引用保持局部 | → Tier 1 (`RefChecked`) |
| `MayEscape` | 无法确定 | → Tier 0 (`Ref`) |
| `Escapes` | 被存入堆位置、被返回等 | → Tier 0 (`Ref`) |
| `Unknown` | 分析失败 | → Tier 0 (`Ref`，保守策略) |

只有 `NoEscape` 有资格获得提升。当较简单的分析无法得出结论时，会调用
SMT 别名分析（`smt_alias_verification.rs`）。在惯用代码上的典型
提升率为 60–95%。

## 完整示例 —— 全部三个层级 {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Tier 0 (&T)：引用 `data` 可能会逃逸到 Logger 中
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Tier 1 (&checked)：编译器证明 `record` 无法逃逸出
        // 循环体。此处无 CBGR 开销。
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Tier 2 (&unsafe)：指向内存映射缓冲区的裸指针。
    // 我们知道该缓冲区的生命周期长于本次调用，因为调用方
    // 持有 mmap 守卫。
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## 另请参阅 {#see-also}

- **[内存模型](/zh/docs/language/memory-model)** —— 所有权、
  可变性、析构与分配器内部机制。
- **[CBGR](/zh/docs/language/cbgr)** —— 代际检查的工作原理。
- **[CBGR 内部原理](/zh/docs/architecture/cbgr-internals)** —— 头布局、
  8 能力位系统、编译期分析套件。
- **[实战手册 → 引用](/zh/docs/cookbook/references)** —— 实践中何时使用
  各个层级。
