---
sidebar_position: 6
title: 协议
description: "Verum 文档：协议。"
locale: "zh"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/zh/docs/language/protocols"
---

# 协议 {#protocols}

**协议（protocol）**是 Verum 的接口机制——一组可由类型实现的方法签名与
关联类型签名。协议是你所请求的静态多态与编译器所安排的分派之间的桥梁。

## 分派形式一览 {#dispatch-forms-at-a-glance}

| 形式 | 语法 | 分派方式 | 最适用场景 |
|---|---|---|---|
| **静态泛型约束** | `fn f<T: Display>(x: &T)` | 单态化（0 ns） | 热路径、集合、零开销抽象 |
| **存在类型返回** | `fn items() -> some I: Iterator<Item = Int>` | 隐藏在协议背后的静态具体类型 | 简洁地返回复杂的迭代器/Future 适配器 |
| **动态协议对象** | `&dyn Widget`, `Heap<dyn Shape>` | 虚表（vtable）间接调用 | 异构集合、插件、运行时可扩展性 |
| **上下文协议** | `context type Logger is protocol { ... }` | 任务局部依赖注入（`using [Logger]` / `provide`） | 跨调用树的可替换服务（DB、Clock、Logger、HTTP） |

## 定义协议 {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` 声明一个协议。
- 方法签名使用无函数体的 `fn name(...) -> ReturnType`。
- **关联类型（associated types）**（`type Item;`）允许实现方提供
  类型级别的参数。
- `Self` 指代实现类型；`Self.Item` 指代其关联类型。

:::warning{title="单独的 protocol P { ... } 并不是合法文法"}

文法仅通过类型定义进入 `protocol`，因此 `type P is protocol { ... };`
才是规范的表层语法。写成

```verum
public protocol P {           // 非法文法写法
    fn f(&self) -> Int;
}
```

虽然仍会被解析器接受，且可能在其自身文件内通过类型检查，但裸写的
`protocol` 声明无法在跨模块导入时可靠地导出。

请始终使用 `type P is protocol { ... };` 形式。

:::

## 实现协议 {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

当具体接收者拥有适用的固有方法（inherent method）时，即使某个协议
定义了同名成员，诸如 `g.reading()` 的调用也会选择该固有方法。两个
实现的声明顺序不会影响这一选择。在带有 `T: Sample` 约束的泛型函数中，
检查器使用 `Sample` 所声明的签名来检查对 `T` 的调用。

具体实现会保留其参数与返回值所声明的和类型。其实例方法与关联方法
可以交换同一和类型的值。即使两个独立的声明列出了相同的变体及相同
的载荷类型，它们仍然保持彼此独立。

多个协议可以为同一具体接收者继承同一个方法。当它们指向同一个声明且
接收者拥有一个实现时，该实现决定了所返回引用的指向位置。例如，
`ListIter<Int>.next()` 可以产生指向原列表的引用。在使用该元素期间，
原列表必须保持存活。

自动清理使用对规范 `core.base.protocols.Drop` 声明的实现；限定挂载
与重命名挂载都会保留该身份。名为 `Drop` 的无关协议或名为 `drop` 的
固有方法不会注册自动清理。

## 协议继承 {#protocol-inheritance}

协议可以扩展其他协议：

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // 标记协议：类型可平凡复制。无新增方法。
};
```

## 默认方法 {#default-methods}

`PartialEq` 声明比较方法。`Eq` 添加自反性契约。

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // 默认方法 —— 可在实现中重写。
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

带有函数体的方法提供默认实现，各具体实现可以选择重写它。不带函数体
的方法则是必需的。实现 `PartialEq` 时需实现 `eq`，实现 `Ord` 时需实现
`cmp`。`Eq` 的实现还必须满足 `PartialEq`，`Ord` 的实现必须满足 `Eq`。
每项父协议义务都会结合声明的类型参数与关联绑定进行检查。

在默认方法内部，`Self.number()` 会调用实现类型所提供的无接收者
`number` 方法。协议可以自行声明该方法，或从父协议继承该方法。该调用会
检查父协议已应用的类型参数以及任何必需的 `using` 上下文。如果两个
父协议声明了彼此独立的同名方法，则该调用存在歧义。

例如，一个整数键可以先提供其比较实现，再声明自反相等性。

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` 使用默认的比较方法体。将 `eq` 放入标记实现块中会产生缺少
`PartialEq` 实现的诊断信息。

## 特化 {#specialisation}

泛型实现可以拥有更具体的重写版本：

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // 泛型版本
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy 快速路径
        /* ... */
    }
}
```

编译器在每次编译时都会运行一致性（coherence）阶段，由 `Verum.toml`
中的 `[protocols].coherence` 控制（默认为 `strict`，也可选 `lenient`
与 `unchecked`）。它检查三条规则：

- **重叠规则（Overlap）** —— 不带 `@specialize` 的两个实现不得同时适用
  于同一个 `(protocol, type)` 对。在默认的 `strict` 模式下，重叠实现会
  被以 `error<E405>` 拒绝（在 `lenient` 模式下则降级为警告）。
- **显式选择（Opt-in）** —— 重叠的特化必须带有 `@specialize`。
- **孤儿规则（Orphan rule）** —— 实现必须位于定义协议或定义类型的所在
  位置（目前报告为 `[coherence]` 警告；参见
  [一致性（孤儿规则）](#coherence-orphan-rule)）。

它**不会**检查的是契约等价性。没有任何机制会验证特化后的函数体是否
满足与泛型版本相同的契约：行为与泛型实现不同的 `@specialize` 重写会
被接受——保持两者的可互换性需要由你自己来保证。

## 关联类型投影 —— `Self.Item` {#associated-type-projections-self-item}

关联类型属于声明它的协议。在以下示例中，`Samples` 声明了 `Item`。
其子协议 `Readable` 将同一类型用作 `read` 的结果类型。

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

方法的 `where` 子句使用其声明协议中的关联类型。如果 `Supplier` 与
`Sibling` 都为同一具体类型定义了 `Item`，则带有 `where Self.Item: Enabled`
的 `Supplier` 方法会检查 `Supplier` 所选择的类型。当协议来自导入的
模块时，同样适用此规则。

当某个实现声明了 `S: Source` 和 `P: fn(&S.Item) -> Bool` 时，`Source`
约束决定了传给 `P` 的参数类型。对于 `Source.Item = Int` 且
`Alternate.Item = Bool` 的类型，谓词接收 `&Int`。关联类型等式可以
在编译器检查谓词之前提供 `S` 的具体类型。

方法可以解构由关联类型等式确定形状的项。在 `where Self.Piece = (Int, Int)`
下，读取 `Self.Piece` 的方法可以用 `let (left, right) = self.read();`
将其解包。在 `where Self.Piece = Choice<Int>` 下，它可以匹配
`Choice.Value(value)` 与 `Choice.Empty`。字段可见性遵循所声明的和类型。

默认方法可以将其项传递给受约束的泛型函数。对于声明为
`fn identity<T: Mark>(value: T) -> T` 的函数，`identity(value)` 与
`identity<Self.Item>(value)` 都会使用该方法的 `Self.Item: Mark` 约束。

协议方法可以将关联类型用作受约束记录类型的参数。例如，数据库 `Pool`
声明了 `type Conn: Connection`。该约束使其 `acquire` 方法能够在 `Result`
内部返回 `PoolHandle<Self.Conn>`，因为 `PoolHandle<C>` 要求 `C: Connection`。
[数据库连接池协议](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

对于 `Sample<T>`，只要满足 `T: Sensor`，`Samples` 的实现就将 `Item`
设为 `T`。`Readable` 实现上的相同约束确立了其 `read` 方法返回所要求
的类型。移除该约束会使父实现处于未证明状态。

在代入协议参数与关联类型之后，实现必须保留每一个适用的方法签名，包括
继承而来的签名。选择 `Item = Bool` 时，不能用返回 `Int` 的方法来满足
返回 `Self.Item` 的方法签名。接收者所有权与异步模式也必须一致。方法局部
泛型名称可以不同，但实现不能要求比协议调用方所必须提供的更强的约束。
这里检查的是类型一致性；行为定律仍然需要各自独立的证明。

对于整数精化类型，方法一致性要求相同的基础类型以及双向均通过检查的
蕴含关系。在不同声明中重复 `Int{>=0}` 会保留定义域；将其替换为
`Int{>0}` 则不会。位于受支持证明片段之外的谓词需要已确立的共同身份，
例如相同的已声明别名；仅文本匹配是不够的。受支持的谓词与拒绝情况见
[自动蕴含检查](/zh/docs/language/refinement-types#automatic-implication-checks)。

关联类型上的约束会将其方法提供给泛型调用方。如果 `Source` 声明了
`type Failure: Render;` 以及 `issue(&self) -> Self.Failure`，那么当
`Render` 声明了 `status` 时，受 `S: Source` 约束的调用方就可以调用
`sample.issue().status()`。选中的实现属于实际的失败类型。继承的
`Source<Int>` 约束也会保留 `Render<Int>` 的 `Int` 参数。如果两个约束
声明了同名方法，则非限定调用存在歧义。

### 投影下的局部方法泛型 {#method-local-generics-under-projection}

协议方法可以引入自己的泛型，并在同一签名中与协议的关联类型组合：

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` 来自迭代器实现。每次调用选择 `U`。签名检查会保留两个
作用域。VBC（Verum 字节码）降级目前仍会拒绝诸如标准库 `Rev.fold` 中
`self.iter.rfold(init, f)` 这样的调用——在该调用中，接收者是通过协议
约束获知的，且所选方法带有自己的类型参数。

### 默认方法体 {#default-method-bodies}

默认方法体是针对其所声明的投影表层进行检查的，而非针对实现方
后续给出的精化。返回 `Maybe<Self.Item>` 的默认方法体会在协议
声明时接受一次类型检查，并针对每个实现重新实例化；该方法体不能
依赖某个具体实现方对 `Item` 的选择。

## 泛型关联类型（GAT） {#generic-associated-types-gats}

关联类型可以接受类型参数或值参数。GAT 默认已启用（`Verum.toml` 中
`[protocols].generic_associated_types = true`，要求
`associated_types = true`）；禁用该标志的项目会拒绝泛型关联类型声明。
下面的协议将每个输入类型映射到一个输出类型。

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

实现方在绑定关联类型时，必须带有与协议声明中**相同数量**的参数。
将 `type Out = Int` 绑定到所声明的 `type Out<T>` 上会引发一致性
错误（`E405`），并在该绑定处报错。

关联类型的默认值可以包含精化：`type Size = Int{it > 0};` 会将
谓词放置在默认类型上。跟在 `:` 后面的约束命名的是协议；标量精化
不是协议约束。关联类型声明可以将其 `where` 子句放在默认值之前
或之后，但不能同时放在两个位置。

### 关联族上的约束 {#bounds-on-associated-families}

对于由普通类型参数化的类型族，源码检查器会为每一个准入的参数检查
协议约束和关联类型等式。像 `type Rows<R>: Stream<Item = R>;` 这样的
声明承诺：所选类型族实现 `Stream`，且其 `Item` 恰好为 `R`。实现方
不能用面向任意 `R` 的 `Text` 流来满足这一承诺，也不能用需要未声明
假设 `R: Row` 的条件实现来满足它。如果该要求属于 API 的一部分，
请在协议族上声明它。即使类型族没有任何结果约束，实现方也不能强化
这一要求。

所有者参数、类型族参数和方法参数各自拥有独立的作用域。继承的约束
和关联类型默认值会在其各自声明的作用域中进行检查。可能的特化实现
必须保留该类型族所承诺的关联类型等式。缺失、冲突或不受支持的证据
会产生一致性诊断信息。

**实现边界：** 带有普通类型参数的类型族在源码检查和 VBC 归档中会
保留各自独立的接收者参数作用域与局部参数作用域。应用时会代入实现
自身的局部参数（包括重命名或被遮蔽的参数），而不会替换结果中的固定
类型。重新排序后的接收者参数会保留其身份。每次应用都会检查其参数
数量与声明的域；实现条件（包括可调用契约）也必须成立。继承的类型族
保留其声明协议的实际参数。

归档元数据会保留实现头、类型族的局部参数以及结果表达式。发布与
导入会在其声明模块中繁饰（elaborate）该签名，并检查协议与接收者
所有权、声明的域以及结果约束。缺失或不一致的声明证据会被拒绝。
这些检查验证签名与类型应用；运行时实现对应关系需要单独验证。

像 `type Cell<N: meta Int{>= 0}>;` 这样的值参数会用特定的非负整数
索引结果。如果某个实现将 `Cell<M>` 定义为 `Indexed<M>`，那么
`Owner.Cell<3>` 的类型就是 `Indexed<3>`。请求 `Indexed<4>` 的调用方
会收到类型不匹配错误。同一规则也适用于符号索引以及用 `meta Bool`
声明的布尔参数。实现必须接受协议所声明域中的每一个值。编译器在
发布库以及从归档中解析应用时会检查这些规则。

高阶类型（higher-kinded）与生命周期类型族参数目前仍不受支持。
显式的协议限定类型族应用以及未经检查证明的关联结果精化会被拒绝。
在协议自身声明内部通过 `Self` 引用继承而来的类型族尚未得到完全支持。

### 生命周期不能参数化 GAT {#lifetimes-do-not-parameterise-a-gat}

解析器接受 `type Item<'a>`，但源码检查会以 `E405` 拒绝该关联族
参数。它不是空参数列表，也不提供 Rust 风格的生命周期量化。对于
结果随类型变化的类型族，请使用类型参数。

## 静态分派与动态分派 {#static-vs-dynamic-dispatch}

对于具体接收者，泛型调用会保留该接收者的类型。`dyn` 对象允许调用方
在运行时于不同接收者类型之间进行选择。关联类型等式使方法签名在跨越
该边界时依然可见。

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` 使用 `R` 上的约束来检查调用。在 `read_dynamic` 中，
调用方知道 `read()` 返回 `Int`，并且该对象会选择相应的实现方法。
`Item = Bool` 的实现不能传递给这两个函数中的任何一个。

当方法返回 `Self.Item` 时，需在对象上显式绑定 `Item`。当返回值在
元组或其他类型中包含该投影时也是如此。关联类型默认值会为实现方
提供一个默认选择，实现方可以重写它。返回接收者类型 `Self` 本身的
方法需要具体接收者。

对象引用在泛型调用处会保留其声明的协议证据。类型为
`&dyn Reading<Item = Int>` 的接收者也可以传递给 `read_static`。该证据
包含定义协议、其精确的关联等式以及带有声明参数的继承约束。编译器在
加载已编译的库时会保留这些要求。

对象注解中的位置式协议参数（例如 `dyn Policy<Int>`）目前会产生
`E405`。具名关联类型等式（例如 `dyn Reading<Item = Int>`）描述了
受支持的关联类型契约。

当通过已声明的 `Deref` 实现或别名解析接收者时，VBC 降级会保留完整
的协议应用。对象的隐藏 `Self` 仍限于该对象的作用域内；它不能成为
调用方的泛型参数。上述前端限制依然适用。通用的存在类型打开
（existential opening）以及任意关联类型结果需要各自独立的受支持
声明见证。

拥有所有权的动态载荷需要具体的运行时资源描述符。解释器会以
`generic ownership requires a resolved declaration witness` 拒绝缺失或
未解析的声明见证。协议约束描述的是可用操作；它们并不确立分配布局
或析构计划。外层载体必须保留其自身声明的资源契约。借用对象的方法
调用（包括返回受约束关联类型的方法）通过 VBC 执行，并在序列化后
保留其契约。

拥有所有权的 `Heap<dyn P>` 会保留 `Heap.new` 所使用的具体类型。
当所有者离开作用域时，解释器和原生代码会运行该具体值的析构函数，
包括其拥有的字段。将该堆传递给另一个函数会转移同一个所有者。

### 可变动态引用 {#mutable-dynamic-references}

直接的可变动态引用支持使用 `&mut self` 声明的方法。选中的实现会在
具体接收者的存储上运行。像 `fn measure(&mut self, q: &Quota) -> Int64`
这样的方法可以更新接收者，并从每次调用提供的记录中读取 `q.amount`。
可变对象引用也可以转发给泛型 `&mut T` 参数，只要其约束声明了被调用
的方法。

指向具名容器的可变引用会保留其精确的类型参数。对于记录
`type Carrier<T> is { value: T };`，`&mut Carrier<Counter>` 不能变成
`&mut Carrier<dyn Reading<Item = Int>>`。这样的引用将允许用另一个
实现替换掉所存储的 `Counter`。别名、显式转换以及函数值转换都会保留
这一规则。它适用于托管、受检与非安全（unsafe）引用层级。

通过被擦除的引用进行整值复制目前仍存在未解决的存储检查限制。执行
`*destination = *source` 的泛型函数可能会接受具体类型互不相同的
独立擦除接收者。方法分派检查与容器不变性（invariance）并不能确立
该操作的正确性。通过引用复制或替换整值时，请保持具体的被指向类型。

## 否定约束 {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

读作“`T` 必须满足 `Send`，但**不得**满足 `Sync`。”适用于每线程
单一所有者的 API。

## 上下文协议 {#context-protocols}

协议可以声明为上下文：

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

上下文协议既可以被函数**要求**（`using [Logger]`），也可以由充当
日志后端的类型来**实现**。参见 **[上下文系统](/zh/docs/language/context-system)**。

## 一致性（孤儿规则） {#coherence-orphan-rule}

实现 `implement P for T` 仅在满足以下任一条件时才是一致的：
- 提供该实现的 cog 定义了协议 `P`，或者
- 提供该实现的 cog 定义了类型 `T`。

如果两个 cog 都提供了 `implement P for T`，下游调用就会出现歧义——
这正是该规则存在的意义。

针对同一具体类型、针对同一协议且不带 `@specialize` 的重叠实现，在默
认的 `strict` 模式下会被以 `error<E405>` 拒绝。不重叠的孤儿实现目前会
发出 `[coherence]` 警告，指出涉及的 cog 并建议使用 newtype 包装器：

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

请按照孤儿规则已严格执行的标准来编写代码——newtype 包装器是更具可移植
性的写法。

## 标记协议 {#marker-protocols}

没有方法、仅用于向类型检查器传达事实的协议。摘自
`core/base/protocols.vr`：

```verum
type Send  is protocol {};                  // 可安全跨线程移动
type Sync  is protocol {};                  // 可安全跨线程共享
type Copy  is protocol extends Clone {};    // 平凡复制语义
type Sized is protocol {};                  // 静态已知大小
type Unpin is protocol {};                  // 在固定（pinned）状态下仍可移动
```

编译器会在能够证明时自动派生这些协议；你也可以通过 `!Send`、`!Sync`
等显式选择退出。
