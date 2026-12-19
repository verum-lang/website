---
sidebar_position: 3
title: 类型
description: "Verum 文档：类型。"
locale: "zh"
canonicalId: "language/types"
canonicalSha256: "47f29671f9eab609"
slug: "/zh/docs/language/types"
---

# 类型 {#types}

Verum 只有一种类型定义形式：`type T is ...`。`is` 之后的内容决定了你会得到哪种类型的定义。

## 基础类型 {#primitives}

| 类型 | 描述 |
|------|-------------|
| `Bool` | `true` 或 `false`（1 字节） |
| `Int` | 规范的 64 位有符号整数 |
| `Int8`、`Int16`、`Int32`、`Int64`、`Int128` | 定长有符号整数 |
| `UInt8..UInt128` | 定长无符号整数 |
| `ISize`、`USize` | 平台指针大小整数 |
| `Float` / `Float64` | 规范的 64 位 IEEE 754 浮点数 |
| `Float32` | 32 位 IEEE 754 浮点数 — **仅按声明；参见下文说明** |
| `Char` | Unicode 标量值（4 字节，U+0000..U+10FFFF） |
| `Text` | UTF-8 字符串（堆上分配，位于 `core.text`） |
| `Byte` | `UInt8` 的别名 |
| `()` | 单元类型（0 字节） |
| `!` / `Never` | never（无居留值底类型） |
| `unknown` | 顶类型 |

:::warning{title="`Float32` 在 Tier 0 下不会收窄"}
已在解释器上验证：`Float32` 实际上携带 **f64** 位模式并分派至 `Float` 的方法：

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 = 0x3FF0000000000000
                                // 这是 f64 编码；f32 的编码是 1065353216

let y: Float32 = 16777217.0;    // 2^24+1，在 f32 中无法精确表示
print(f"{y}");                  // 16777217 — 真正的 f32 会打印 16777216

let small: Float32 = 1e-40;     // 在 f32 中属于次正规数
print(f"{small.is_normal()}");  // true — 这是双精度浮点数的答案
```

类型注解会被检查并在类型系统中传递；缺失的是运行时的位宽实现。凡是结果随位宽而异的 `Float32` 方法——`to_bits`、`from_bits`、`is_normal`、`is_subnormal` 以及所有舍入边界——目前均按 64 位给出结果。在两种位宽下结果一致的方法（`is_finite`、`is_nan`）表现正确，这也是该问题此前一直未被察觉的原因。
:::

## 空类型 {#empty-type}

类型 `!` 没有任何值。发散（diverging）表达式可用于预期任意结果类型的位置；但这并不意味着 `!` 等于该类型。无论是 `()`、`unknown` 值，还是记录字面量，都无法构造 `!`。别名会保留此规则，而一个无关名义类型的拼写并不会赋予任何特殊行为。

`core.math.logic.Void` 是 `!` 的别名。其 `Proof<P>` 记录会保留一个实际的 `P` 值作为其见证；任意整数并不能证明任意命题。

## 记录（积类型） {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

记录字面量：

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User   { id: my_id, email: em, age: 28 };
```

字面量必须显式写出该类型声明的**每一个**字段：

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

无论字面量出现在何处、其头部如何拼写——无论是 `Point { … }`、`implement` 块内部的 `Self { … }`、带或不带类型注解的 `let` 绑定，还是函数的返回位置——该规则均适用。直到最近，这一规则还只是*有时*生效：带注解的绑定以及所有的 `Self { … }` 此前允许缺少字段，而被省略的槽位随后会被读出为错误类型的值——例如声明为 `Int` 的字段会打印出 `0.0`。

结构体更新语法从基值填充其余字段，它是唯一允许只列出部分字段的形式：

```verum
let p2 = Point { x: 3.0, ..p };    // y 与 p 相同
```

### 行多态 {#row-polymorphism}

记录类型可以是*可扩展的*——指定部分字段，并通过尾部的行变量（row variable）保持其余字段开放。行多态函数可作用于任何至少包含所列字段的记录：

```verum
// 接受任何包含 `x: Int` 字段的记录，无论其还包含其他什么字段。
// 行变量 `r` 捕获其余字段。
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r 合一为 {y: Int}
get_x(p3d);  // OK — r 合一为 {y: Int, z: Int}
```

多个已知字段 + 一个行变量：

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

嵌套行多态——每个内部记录都可以携带各自的行变量：

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

封闭记录——没有行变量——要求字段集合精确匹配；行多态代码在设计上则是严格更宽松的。请注意，目前开放形式仅能*解析*而尚未进行*检查*：缺少具名字段的记录目前仍会被接受。请参阅[行多态](/zh/docs/language/row-polymorphism)了解实际测量状态。

## 和类型（变体） {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

同一声明中支持无数据的变体、带具名字段的变体以及带元组负载的变体。

具名变体字段拥有各自的可见性。导出和类型并不会导出其私有字段。在声明模块之外，构造该变体需要拥有所选负载中每个字段的访问权限。模式匹配可以绑定可见字段并用 `..` 省略其余字段；显式写出私有字段名（即使绑定到 `_`）也会被拒绝。重命名导入和类型别名会保留原始声明的字段可见性。

元组负载构造器会复制从具名位置或显式解引用读取的无限制（unrestricted）值。仿射（affine）或线性（linear）局部变量会将其所有权转移到负载中。引用负载保持其引用类型并指向原始值。新计算出的值会直接成为负载。

对于从显式解引用构造的记录负载，原生代码输出目前仍存在一个限制：在 `Choice.Value(*borrowed)` 中，随后对原记录的修改可能会改变该负载。

构造器置于类型名称的命名空间下：

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

构造器会保留其声明所属的和类型及类型参数。例如，`Color.Red` 具有类型 `Color`；协议约束会针对该声明类型进行检查。构造已声明的变体分支或元组记录可能会分配内存并失败，但不会调用用户回调或访问外部状态。它允许在 `pure fn` 中使用。用于计算负载的调用会保留其自身的计算属性；将异步或非纯调用包装在构造器中并不会使该调用变为纯函数。遮蔽（shadow）构造器名称的函数保留函数自身的契约。

不同的和类型声明仍然是不同的类型，即使它们的分支和负载完全一致，或者一个声明包含了另一个声明的所有分支。请通过显式构造目标分支在它们之间进行转换。透明[别名](#type-aliases)保留原始声明；使用模式匹配检查其分支不会改变该身份。

## 元组 {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

无论是在值 `(42,)` 还是类型 `(Int,)` 中，逗号都用于构造单元素元组。仅使用圆括号则只起到对内部表达式或类型分组的作用。

元组分量可以为其值命名，用于确定后续分量的类型。在 `(key: Int, C.at(key))` 中，纯方法 `C.at` 选择第二个分量的类型。二元组 `p` 满足 `p.1: C.at(p.0)`。同时解构两个分量会保留这种关系。将一个二元组的第一个分量与另一个二元组的第二个分量混用时，需要提供证据证明它们的索引一致。

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

对 `p.0` 的写入或可变借用会使 `p.1` 失效。当旧负载可被丢弃时，请替换整个二元组。诸如 `(key: Int, Int where |value| value == key)` 的原始精化目前会收到诊断错误。对于依赖于先前值的场景，请使用受检的类型族（type family）。

从新返回的元组中选择一个仿射字段会转移该字段并丢弃其兄弟字段。例如，`let sender = oneshot<Int>().0;` 会保留发送端。被丢弃的接收端会在下一条语句之前关闭通道。随后调用 `sender.send(73)` 会返回 `Result.Err(73)`。

诸如 `type Position is (Int, Int);` 的声明会引入一个具名元组记录。可用 `Position(12, 5)` 构造它。表达式 `(12, 5)` 具有匿名类型 `(Int, Int)`。这两种形式均支持位置模式匹配。在诸如 `(first, .., last)` 的模式中，最后一个绑定会选择最后一个声明的字段，包括该积类型嵌套在和类型分支中的情况。

## 数组与切片 {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // 固定大小数组
let zeros: [Int; 10] = [0; 10];                // 重复元素
let ys: &[Int]       = &xs[..];                // 切片（携带长度的引用）
```

`[T; N]` 是一种**固定大小**类型：`N` 是类型的一部分，因此 `xs.len()` 是一个编译期常量，且在绑定下不可更改。

固定数组可以调用声明在切片上的方法。例如，`mac.finalize().to_list()` 会对固定数组摘要求值一次，并将其字节复制到列表中。共享接收者可以读取原始数组。可变切片方法需要可写数组或全新的数组值。

类型为 `[T; _]` 的参数不指定长度，但保留元素类型 `T`。对于 `pairs: &[(Int, Bool); _]`，`for pair in pairs` 循环会从 `pair.0` 读取 `Int`，并从 `pair.1` 读取 `Bool`。

指向数组的引用会**不定长化（unsize）为切片**。下面所有这些写法都会生成相同的携带长度的引用，因此接受 `&[T]` 的函数可以直接传入数组：

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // 裸引用 — 不定长化
total(&xs[..]);     // 显式全范围子切片
total(&xs[1..3]);   // 更窄的窗口：长度为 2
```

对数组、切片或 `List<T>` 取范围会借用其元素。`xs[1..3]` 和 `&xs[1..3]` 都会在相同的两个元素上生成一个共享的 `&[T]`。当 `xs` 可写时，`&mut xs[1..3]` 允许更新这些元素。该视图在其生命周期内借用其底层存储。

通过可变切片写入会更新调用方的数组。

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys 现在是 [0, 10, 20, 30]
```

### 将数组作为列表返回 {#returning-an-array-as-a-list}

对于声明返回类型为 `List<T>` 的函数或闭包，直接返回的紧凑数值数组可以被复制到新的列表中。返回时会分配列表存储空间并复制每个元素，因此调用方可以通过 `push` 扩容该结果。空数组会生成一个同样可扩容的空列表。复制耗时与元素数量成正比。

此转换使用规范的 `List` 声明及其受支持的构造操作。仅凭同名的用户类型、匹配的泛型参数或 `ArrayCoercible` 标记并不足以授权此转换。

此支持涵盖针对局部构造的字节、整数和浮点数组的显式 `return` 以及尾部表达式（tail expression）。编译器必须能够追踪数组构造及向返回位置的直接值移动，包括穿过简单嵌套块的情况。闭包使用其自身声明的结果类型。

对于任意数组参数、其他函数调用的返回值，或跨分支和循环选择的值，不会建立自动转换。仅凭数组类型注解本身也不会建立此转换。返回既有列表会保留原有列表存储；在参数、记录字段或局部变量上声明列表类型不会在其他位置启用相同的返回转换。

### 字节缓冲区与 FFI {#byte-buffers-and-ffi}

诸如以下显式标注类型的字节数组字面量会创建一个包含 `N` 个连续字节的紧凑缓冲区。未标注类型的 `[0; N]` 使用通用列表存储。将调用返回的值标注为 `[Byte; N]` 本身并不会将该值复制到连续字节缓冲区中。原始字节访问必须遵循[字节缓冲区契约](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)以符合实际的缓冲区构造和目标后端。

```verum
let mut buf: [Byte; 128] = [0; 128];   // 紧凑、ABI 连续
let ptr = buf.as_ptr();                 // 指向 buf[0]，而非头部
```

对于上述紧凑缓冲区，无论在缓冲区本身还是在子切片上调用，`.as_ptr()` / `.as_mut_ptr()` 都会返回第一个元素的地址。指针算术成立：`&buf[1..]` 的指针正好比 `&buf[..]` 的指针向后偏移一个字节。

## 函数类型 {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

函数**类型**包含：

- 可选的 `async` 标记，
- 参数类型，
- 返回类型，
- `using [...]` 上下文子句，
- 用于高阶秩类型（higher-rank types）的二阶（rank-2）/ 全称量化：
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>`（调用方_不能_选择 `R`——该函数必须对任意 `R` 都成立）。

`async fn(A) -> B` 的结果是 `B`：调用它不会构造隐式 future。同步可调用对象可以满足异步可调用参数的要求；反之则需要确立同步契约。两种注解都不承诺纯度（purity）。`using [...]` 描述运行时上下文依赖，与推断出的计算属性相互独立。带类型的错误边界属于函数声明；`throws(E)` 不是可调用类型的语法。

## 类型别名 {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

别名是透明的——编译器在类型合一（unification）时将 `UserId` 及其底层的精化 `Int` 视为同一类型。

通过类型别名进行的静态调用会保留所选方法的参数类型和计算属性。同步回调可以通过任意一种拼写调用同一个同步方法。通过别名访问的负载构造器同样会检查其参数中的计算。

泛型工厂可以返回持有回调的记录。例如，`Rule<Int>.new(even)` 可以将具名函数 `even` 存储到 `Rule<Int>` 中。存储借用参数的工厂还会将其生命周期带入返回的记录中。

语言作用域包含底层别名 `Epoch`（`Int`）、`u32`（`UInt32`）和 `RawPtr`（`*mut Int`）。声明的类型参数、局部类型声明以及显式挂载（mount）的类型可以遮蔽这些名称。限定的归档声明保留其所有者，而不会通过匹配的短名称替换语言别名。

裸指针的 VBC（Verum 字节码）ABI 表示是不透明的。仅凭其布局无法确立所有权或带类型的复制/析构见证。只有当每个分量都具有已声明的表示时，源码字段元数据才会保留语义类型；参见 `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`。

> **注意：** 顶层类型定义使用 `is`，而不是 `=`。`=` 形式保留用于 **`implement` / `protocol` 块内部的关联类型绑定**（例如在 `implement Iterator for Watch { … }` 中的 `type Item = WatchEvent<T>;`）。完整规则参见[语法参考 — 类型定义](../reference/grammar-ebnf.md#2-4-type-definitions-unified-is-syntax)。

## 新类型 {#newtypes}

新类型（newtype）是围绕单个负载的独立名义类型：

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// 未经转换，`Celsius(100.0)` 不能赋值给 `Fahrenheit`。
```

新类型使用其负载的运行时表示。值复制和结构化清理遵循其负载所声明的所有权规则；仿射或线性负载不会变为可复制。参见[复制自有值](./references.md#copying-owned-values)。

带类型的析构目前拒绝在透明新类型上显式实现 `Drop`。它不会通过静默只丢弃负载来绕过已声明的析构函数。

## 单元类型 {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

普通的具名单元类型的大小和步幅均为 0，对齐为 1 字节。泛型单元类型对所有类型参数都具有相同的布局。

## 存在（不透明）类型 {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

调用方看到的是实现了 `Iterator<Item = Int>` 的*某种*类型，而具体类型不会泄露到签名中。

## 动态（协议）对象 {#dynamic-protocol-objects}

```verum
let shapes: List<dyn Drawable> = [Circle(1.0), Square(2.0)];
```

`dyn P` 是一种运行时多态指针。`List<T>` 通过规范的 `[a, b, c]` 语法从数组字面量构造——没有 `list!` 宏，也没有 `List.from_array`；编译器在 `let` 绑定边界处对数组字面量进行隐式转换。何时应优先使用泛型约束，请参见**[协议](/zh/docs/language/protocols)**。

## 泛型 {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

约束使用 `:` 书写，并用 `+` 组合。否定约束使用 `!`：

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

完整的类型参数语法请参见**[泛型](/zh/docs/language/generics)**。

## 精化类型（预览） {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

详见**[精化类型](/zh/docs/language/refinement-types)**。

## 依赖类型（预览） {#dependent-types-preview}

```verum
// Sigma 类型 — 长度索引的向量
type Vec is n: Int, data: [Int; n];

// 路径类型构造器（立方同伦类型论 cubical HoTT）：载体 `A` 中从 `a` 到 `b` 的路径类型。
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

详见**[依赖类型](/zh/docs/language/dependent-types)**。

## where 子句 {#where-clauses}

写在末尾更自然的约束：

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## 仿射类型 {#affine-types}

```verum
type affine Resource is { handle: Int, ... };
// `Resource` 值必须恰好使用零次或一次——绝不能被复制。编译器会强制执行这一点。
```

## 能力受限类型 {#capability-restricted-types}

CBGR（基于能力与代际的引用）引用携带一组单调衰减的能力集合，取自以下八个标志位：`READ | WRITE | EXECUTE | DELEGATE | REVOKE | BORROWED | MUTABLE | NO_ESCAPE`。能力受限引用声明其携带的子集：

```verum
type DatabaseReadOnly is Database with [READ];
type DatabaseFull     is Database with [READ, WRITE];

fn analyse(db: Database with [READ]) -> Stats { ... }
```

能力集合限制了可在该值上调用哪些方法；缩减集合（`db.readonly()`）始终被允许，但扩展集合则不被允许——编译器会在每次转换中强制执行单调衰减。完整的 8 位能力表请参见**[架构 → CBGR 内部原理](/zh/docs/architecture/cbgr-internals#capability-bits)**。
