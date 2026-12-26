---
sidebar_position: 3
title: 类型
description: "Verum 的统一类型系统——基本类型、记录类型、和类型、元组、数组、切片、函数、泛型、精化类型、依赖类型与能力类型。"
locale: "zh"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/zh/docs/language/types"
---

# 类型 {#types}

Verum 只有一种类型定义形式：`type Name is ...;`。`is` 后面的内容决定了你定义的是哪种类型——记录类型、和类型、新类型、类型别名、精化类型、依赖对（dependent pair）或协议：

```verum
type Point is { x: Float, y: Float };                     // 记录类型
type Shape is Circle { radius: Float } | Point;           // 和类型
type UserId is (Int);                                     // 新类型
type NonEmptyText is Text { self.len() > 0 };             // 精化类型
type Show is protocol { fn show(&self) -> Text; };        // 协议
```

所有语义集合类型与字符串类型均采用表达意图的名称——`List<T>`、`Map<K, V>`、`Set<T>`、`Text`、`Maybe<T>`、`Result<T, E>` 与 `Heap<T>`——而非绑定具体实现细节的名称。

## 基本类型 {#primitives}

| 类型 | 说明 |
|------|------|
| `Bool` | `true` 或 `false`（1 字节） |
| `Int` | 规范的 64 位有符号整数 |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | 定宽有符号整数 |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | 定宽无符号整数 |
| `ISize`, `USize` | 与平台指针等宽的整数 |
| `Float` / `Float64` | 规范的 64 位 IEEE 754 浮点数 |
| `Float32` | 32 位 IEEE 754 浮点数（参见下方关于 Tier 0 的说明） |
| `Char` | Unicode 标量值（4 字节，U+0000..U+10FFFF） |
| `Text` | UTF-8 字符串（位于 `core.text`） |
| `Byte` | `UInt8` 的别名 |
| `()` | 单元类型（0 字节） |
| `!` / `Never` | never 类型（无居民的底类型） |
| `unknown` | 顶类型（使用前必须收窄） |

:::warning{title="`Float32` 在 Tier 0 下不会收窄"}
在 Tier 0 VBC（Verum 字节码）解释器中，`Float32` 值携带 `f64` 位模式并分派至 `Float` 方法：

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408（f64 编码；f32 为 1065353216）

let y: Float32 = 16777217.0;    // 2^24 + 1，无法在 f32 中精确表示
print(f"{y}");                  // 16777217（真正的 f32 会舍入为 16777216）

let small: Float32 = 1e-40;     // 在 f32 中为次正规数
print(f"{small.is_normal()}");  // true（按 f64 范围求值）
```

`Float32` 注解会经过类型系统检查，但 Tier 0 在运行时仍保留 64 位存储。所有结果取决于位宽的 `Float32` 方法（`to_bits`、`from_bits`、`is_normal`、`is_subnormal` 以及舍入边界）在解释器中均以 64 位精度求值，而与位宽无关的检查（`is_finite`、`is_nan`）在两种位宽下结果一致。
:::

## 空类型 {#empty-type}

类型 `!` 没有任何值。发散表达式可以用在期望任何结果类型的位置；但这并不意味着 `!` 等于该类型。无论是 `()`、`unknown` 值还是记录字面量，都无法构造该类型的值。类型别名会保留此规则，而无关名义类型的拼写不会赋予任何特殊行为。

`core.math.logic.Void` 是 `!` 的别名。其 `Proof<P>` 记录会保留一个实际的 `P` 值作为见证；任意整数并不能证明任意命题。

## 记录类型（乘积类型） {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

记录字面量：

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

记录字面量必须具名给出类型声明中的**每一个**字段：

```verum
let bad = Point { x: 1.0 };
// 错误：记录构造中缺少 Float 类型的必需字段 'y'
```

无论记录字面量出现在何处，也无论其头部如何拼写——`Point { … }`、`implement` 块内的 `Self { … }`、带注解的 `let` 绑定，还是函数返回表达式——这条规则都成立。

记录更新会从基值填充其余字段，它是唯一可以只指定部分字段的形式：

```verum
let p2 = Point { x: 3.0, ..p };    // 从 p 复制 y
```

### 字段可见性 {#field-visibility}

导出记录类型后，未指定修饰符的字段仍为声明模块私有。要让其他模块直接访问，请将字段声明为 `public`。也可以提供公开的工厂函数和访问方法。上面的示例在声明字段的模块中使用这些字段。

读取、写入或在模式中指定字段名都需要相应字段的访问权限。构造记录需要所有字段的访问权限，包括由 `..base` 或默认值填充的字段。按原有的具名类型传递或借用值无需访问其私有字段。

转换为封闭结构记录不能暴露私有字段。即使字段名称和类型完全一致，转换回具名类型仍须具有该类型的构造权限。

### 行多态 {#row-polymorphism}

记录类型可以是*可扩展的*——指定已知字段，并通过末尾的行变量保留其余字段的开放性。行多态函数可以处理任何至少包含所列字段的记录：

```verum
// 接受任何包含 `x: Int` 字段的记录，无论其还包含什么其他字段。
// 行变量 `r` 捕获其余字段。
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // 正常 —— r 统一为 { y: Int }
get_x(p3d);  // 正常 —— r 统一为 { y: Int, z: Int }
```

多个已知字段加上一个行变量：

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

嵌套行多态——每个内层记录都可以携带各自的行变量：

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

闭合记录（不含行变量）要求字段集合精确匹配；行多态代码在设计上则严格更加宽松。请注意，开放形式目前在*解析*时尚未强制执行字段存在性约束：缺少具名字段的记录暂不会被拒绝。当前状态请参见 **[行多态](/zh/docs/language/row-polymorphism)**。

## 和类型（变体） {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

同一声明中可以同时包含无负载变体、具名字段变体或元组负载变体。

具名变体字段拥有各自的可见性。导出一个和类型并不会导出其私有字段。在声明模块之外，构造该变体需要能够访问所选负载中的每一个字段。模式匹配可以绑定可见字段并用 `..` 省略其余字段；显式写出私有字段名即使使用 `_` 也会被拒绝。重命名导入与类型别名会保留原声明的字段可见性。

元组负载构造器会复制从具名位置（place）或显式解引用读取的非受限值。仿射（affine）或线性（linear）局部变量会将其所有权转移至负载中。引用负载保持其引用类型并指向原值。新计算出的值则直接成为负载。

对于由显式解引用构造的记录负载，原生输出目前仍存在一项限制：使用 `Choice.Value(*borrowed)` 时，后续对原记录的修改可能会改变负载。

构造器位于类型名的命名空间下：

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

构造器保留其所声明的和类型及类型参数。例如，`Color.Red` 的类型为 `Color`；协议约束会针对该声明类型进行检查。构造已声明的变体或元组记录可能会发生分配并失败，但不会调用用户回调或访问外部状态，因此允许在 `pure fn` 中使用。用于计算负载的调用会保留其自身的计算属性；将异步或非纯调用包装在构造器中并不会使该调用变为纯函数。遮蔽构造器名称的函数仍保留该函数自身的契约。

不同的和类型声明仍然是不同的类型，即使它们的变体与负载完全一致，或其中一个声明包含了另一个声明的全部变体。要在这类类型之间转换，需要显式构造目标类型的变体。透明的[类型别名](#type-aliases)会保留原声明；通过模式匹配检查其变体并不会改变该身份。

## 元组 {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

尾随逗号在值 `(42,)` 和类型 `(Int,)` 中都用于构造单元素元组。仅使用圆括号时，它们只用于对内部的表达式或类型分组。

元组分量可以命名一个值，用于为后续分量定型。在 `(key: Int, C.at(key))` 中，纯方法 `C.at` 选择第二个分量的类型。对于对偶 `p`，有 `p.1: C.at(p.0)`。将两个分量一起解构可保留这种关系。将一个对偶的第一个分量与另一个对偶的第二个分量混用时，需要提供证据证明两者的索引一致。

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

写入 `p.0` 或对其进行可变借用会使 `p.1` 失效。当旧负载可以被丢弃时，应替换整个对偶。诸如 `(key: Int, Int where |value| value == key)` 这样的原始精化会收到诊断错误；需要依赖前置值的场景请使用经过检查的类型族（type family）。

从刚返回的元组中选取仿射字段会转移该字段并丢弃其兄弟字段。例如，`let sender = oneshot<Int>().0;` 会保留发送端；被丢弃的接收端会在下一条语句之前关闭通道，随后调用 `sender.send(73)` 将返回 `Result.Err(73)`。

诸如 `type Position is (Int, Int);` 这样的声明会引入一个具名元组记录。使用 `Position(12, 5)` 构造它。表达式 `(12, 5)` 则具有匿名类型 `(Int, Int)`。这两种形式都支持位置模式。在 `(first, .., last)` 这样的模式中，即使乘积嵌套在某个和类型变体内部，最后一个绑定也会选取声明中的最后一个字段。

## 数组与切片 {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // 定长数组
let zeros: [Int; 10] = [0; 10];                // 重复元素
let ys: &[Int]       = &xs[..];                // 切片（携带长度的引用）
```

`[T; N]` 是**定长**类型：`N` 是类型的一部分，因此 `xs.len()` 是编译期常量，不能在绑定下改变。

定长数组可以调用切片上声明的方法。例如，`mac.finalize().to_list()` 会对定长数组摘要求值一次，并将其字节复制到列表中。共享接收者可以读取原数组；可变切片方法则需要可写数组或新数组值。

类型为 `[T; _]` 的参数不指定长度，同时保留元素类型 `T`。对于 `pairs: &[(Int, Bool); _]`，`for pair in pairs` 循环会从 `pair.0` 读取 `Int`，并从 `pair.1` 读取 `Bool`。

对数组的引用会**擦除尺寸为切片（unsizes to a slice）**。下面三种写法都会生成携带长度的切片引用，因此接受 `&[T]` 的函数可以直接接收数组：

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // 裸引用 —— 尺寸擦除为长度 5
total(&xs[..]);     // 显式全范围子切片 —— 长度 5
total(&xs[1..3]);   // 更窄的窗口 —— 长度 2
```

在数组、切片或 `List<T>` 上使用范围会借用其元素。`xs[1..3]` 与 `&xs[1..3]` 都会生成指向相同两个元素的共享 `&[T]`。当 `xs` 可写时，`&mut xs[1..3]` 允许更新这些元素。该视图在其生命周期内借用其底层存储。

通过可变切片写入会更新调用方的数组：

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys 现在为 [0, 10, 20, 30]
```

### 将数组作为列表返回 {#returning-an-array-as-a-list}

对于声明返回类型为 `List<T>` 的函数或闭包，直接返回的紧凑数值数组可以被复制到新的列表中。返回时会分配列表存储并逐个复制元素，因此调用方可以使用 `push` 增长结果。空数组会生成同样可以增长的空列表。复制耗时与元素数量成正比。

此转换使用规范的 `List` 声明及其受支持的构造操作。仅凭同名的用户类型、匹配的泛型参数或 `ArrayCoercible` 标记并不能授权该转换。

该支持涵盖对局部构造的字节、整数与浮点数组的显式 `return` 与尾部表达式。编译器必须能够跟踪数组构造及向返回位置的直接值移动，包括穿过简单的嵌套块。闭包使用其自身声明的结果类型。

对于任意数组参数、其他函数调用的返回值，或跨越分支与循环选出的值，不会建立自动转换。仅凭数组类型注解本身也不会建立该转换。返回已有列表会保留列表存储；在参数、记录字段或局部变量上声明列表类型并不会在其他位置启用相同的返回转换。

### 字节缓冲区与 FFI {#byte-buffers-and-ffi}

显式定型的字节数组字面量会创建一个包含 `N` 个连续字节的紧凑缓冲区。未加注解的 `[0; N]` 则使用通用列表存储。将调用返回的值注解为 `[Byte; N]` 本身并不会将该值复制到连续字节缓冲区中。原始字节访问必须遵循 **[FFI 字节缓冲区契约](/zh/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**，以了解实际缓冲区构造及目标后端的要求。

```verum
let mut buf: [Byte; 128] = [0; 128];   // 紧凑、ABI 连续
let ptr = buf.as_ptr();                 // 指向 buf[0]，而非头部
```

对于上述紧凑缓冲区，无论是在缓冲区本身还是子切片上调用，`.as_ptr()` 与 `.as_mut_ptr()` 都会返回第一个元素的地址。指针算术运算同样成立：`&buf[1..]` 的指针正好位于 `&buf[..]` 指针之后一个字节处。

## 函数类型 {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

函数**类型**包括：

- 可选的 `async` 或 `pure` 标记，
- 参数类型（对于依赖签名可选择命名），
- 返回类型，
- 可选的 `using [...]` 上下文子句，
- 用于高阶秩类型的秩-2（rank-2）全称量化：
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>`（调用方*不能*选择 `R`——函数必须对所有 `R` 都成立）。

`async fn(A) -> B` 的结果是 `B`：调用它不会构造隐式的 future。同步可调用对象可以满足异步可调用参数的要求；反之则需要先确立同步契约。这两种注解均不承诺纯度。`using [...]` 描述运行时上下文依赖，与推断出的计算属性相互独立。类型化错误边界属于函数声明；`throws(E)` 不是可调用类型语法。

## 类型别名 {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

类型别名是透明的——编译器在类型统一时将 `UserId` 与其底层的精化 `Int` 视为同一类型。

通过类型别名进行的静态调用会保留所选方法的参数类型与计算属性。同步回调可以通过任一拼写调用同一同步方法。通过别名到达的负载构造器同样会检查其参数中的计算。

泛型工厂可以返回持有回调的记录。例如，`Rule<Int>.new(even)` 可以将具名函数 `even` 存入 `Rule<Int>` 中。存储借用参数的工厂也会将其生命周期带入返回的记录中。

语言作用域包含底层别名 `Epoch`（`Int`）、`u32`（`UInt32`）和 `RawPtr`（`*mut Int`）。声明的类型参数、局部类型声明以及显式挂载（mount）的类型可以遮蔽这些名称。限定的归档声明会保留其所属方，而不会仅因短名称匹配就替换语言别名。

原始指针的 VBC（Verum 字节码）ABI 表示是不透明的。仅凭其布局本身并不能确立所有权或带类型的复制/析构见证。仅当每个分量都具有已声明的表示时，源字段元数据才会保留语义类型；参见 `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`。

:::note{title="顶层 `is` 与关联类型 `=`"}
顶层类型定义始终使用 `is`，绝不使用 `=`。`=` 形式专用于 **`implement` 与 `protocol` 块内的关联类型绑定**（例如 `implement Iterator for Watch { … }` 中的 `type Item = WatchEvent<T>;`）。完整规则参见[语法参考 —— 类型定义](/zh/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)。
:::

## 新类型 {#newtypes}

新类型是包裹单一负载的独立名义类型：

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` 在未转换的情况下不能赋值给 `Fahrenheit`。
```

新类型使用其负载的运行时表示。值复制与结构清理遵循负载所声明的所有权规则；仿射或线性负载不会因此变为可复制的。参见 **[复制自有值](/zh/docs/language/references#copying-owned-values)**。

类型化析构目前会拒绝在透明新类型上显式实现 `Drop`，而不是绕过所声明的析构函数仅静默丢弃其负载。

## 单元类型 {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

普通具名单元类型的大小和步幅均为零，对齐为 1 字节。泛型单元类型对于每个类型参数都具有相同的布局。

## 存在（不透明）类型 {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

调用方只看到实现了 `Iterator<Item = Int>` 的*某个*类型，而不会将具体类型泄露到签名中。

## 动态（协议）对象 {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` 是不定长（unsized）的运行时多态协议对象，因此异构集合存储的是装箱的所有权句柄（`Heap<dyn P>`）或借用引用（`&dyn P`），而非未装箱的值。`List<T>` 直接由数组字面量 `[a, b, c]` 构造——无需集合宏。关于何时应优先使用静态泛型约束而非 `dyn`，请参见 **[协议](/zh/docs/language/protocols)**。

## 泛型 {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

约束使用 `:` 编写，并用 `+` 组合。否定约束使用 `!`：

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

完整类型参数语法请参见 **[泛型](/zh/docs/language/generics)**。

## 精化类型（预览） {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

详情见 **[精化类型](/zh/docs/language/refinement-types)**。

## 依赖类型（预览） {#dependent-types-preview}

```verum
// Sigma 类型 —— 长度索引向量
type SizedVec is n: Int, data: [Int; n];

// 路径类型构造器（立方 HoTT）：`A` 中从 `a` 到 `b` 的路径
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

详情见 **[依赖类型](/zh/docs/language/dependent-types)**。

## where 子句 {#where-clauses}

当写在 `where` 子句之后更自然时，值精化也可以按如下方式编写：

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## 仿射类型 {#affine-types}

普通 Verum 类型是非受限的（按值复制）。在建模独占资源时，可以在类型定义前加上 `affine`（至多使用一次：仅可移动，允许丢弃）或 `linear`（恰好使用一次：必须显式消耗）：

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

参见 **[线性性](/zh/docs/language/linearity)** 与 **[内存模型](/zh/docs/language/memory-model)**。

## 能力受限类型 {#capability-restricted-types}

能力受限类型（`T with [...]`）在编译期收窄可在值上调用的方法集合：

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

内置能力词汇涵盖 `Read`、`Write`、`ReadWrite`、`Admin`、`Transaction`、`Network`、`FileSystem`、`Query`、`Execute`、`Logging`、`Metrics`、`Config`、`Cache` 和 `Auth`，并且任何标识符都可以定义自定义能力。

能力衰减是**单调收窄的**：`Database with [Read, Write]` 是 `Database with [Read]` 的子类型，因此将权限更丰富的句柄传递给期望更窄能力集的位置会自动成功，而在编译期试图扩展能力则会被拒绝。能力受限类型还可以直接与 `using [...]` 子句组合（例如 `using [Database with [Read], Logger]`）。

完整类型级规则请参见 **[能力类型](/zh/docs/language/capability-types)**；关于 CBGR（基于能力与代际的引用）引用上携带的 8 位运行时能力掩码，请参见 **[CBGR 内部机制 → 能力位](/zh/docs/architecture/cbgr-internals#capability-bits)**。
