---
sidebar_position: 7
title: 泛型
description: 类型参数、约束边界、高阶类型（HKT）、存在类型、种类标注、上下文多态与宇宙多态。
locale: "zh"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/zh/docs/language/generics"
---

# 泛型 {#generics}

Verum 中的泛型按**类型**、**编译期值**、**种类（kind）**、**上下文**以及（极少数情况下的）**宇宙层级（universe level）**对语言项进行参数化。本页将逐一介绍每一种形式。

## 快速开始 {#quick-start}

对记录（`BoxPair<A, B>`）以及通过零成本单态化解析的带约束函数（`max_of<T: Ord>`）进行参数化：

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## 参数种类一览 {#parameter-kinds-at-a-glance}

| 参数种类 | 语法 | 解析时机 | 运行时开销 |
|---|---|---|---|
| **类型参数** | `<T: Ord>` | 编译期单态化 | 0 ns |
| **元编程 / 常量值** | `<N: meta USize>` | 编译期常量 | 0 ns |
| **高阶类型（HKT）** | `<F<_>: Functor>` | 编译期类型构造器 | 0 ns |
| **上下文多态** | `<using C>` | 继承 / 传播的依赖注入集合 | 0–30 ns |
| **二阶多态函数** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | 在函数类型内部量化 | 调用点分派 |
| **宇宙层级** | `<universe u>` | 编译期分层（证明用途） | 0 ns（已擦除） |

## 类型参数 {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

按惯例：

- `T`、`U`、`V`——通用元素类型。
- `K`、`V`——映射的键 / 值。
- `A`、`B`、`C`——柯里化组合（函子、变换器 / transducer）。
- `E`——错误类型。
- `F<_>`、`G<_>`——类型构造器（高阶类型 HKT）。
- `I`——迭代器；`S`——流（stream）。

编译器并不强制要求这些命名惯例；标准库遵循上述约定。

## 显式类型实参 {#explicit-type-arguments}

将显式类型实参紧跟在函数名之后。调用也可以根据接收者、值参数或期望的返回类型自动推断它们。

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

在第一次调用中，`<Int>` 固定了操作数的类型。在第二次调用中，`_i16` 后缀通过取负运算确定了 `Int16`。这两个值分别占用 8 个字节和 2 个字节，因此 `widths()` 返回 `10`。当现有约束不足以确定某个参数时，请提供显式类型实参。

## 约束边界 {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

语义如下：

- `T: Bound1 + Bound2`——交集（必须同时满足两者）。
- `T: !Bound`——**否定**约束边界。该类型必须**不**实现 `Bound`。
- `T: Protocol<A, B>`——参数化约束边界。
- `T: Protocol<Item = U>`——带有关联类型绑定的约束边界。
- `F: fn(Float) -> Float` 要求一个可调用对象，接收一个 `Float` 并返回一个 `Float`。数值微分例程可以使用该边界在邻近两点处调用其参数。编译器会在调用点检查参数数量、参数类型和返回类型。具名函数以及捕获了局部值的闭包都可以满足同一签名。调用方均通过 `f(x)` 调用它。

可调用约束边界具有方向性：同步函数可以满足异步调用允许条件，而异步函数不能满足仅限同步的要求。嵌套的可调用参数按逆变（contravariant）检查，可调用返回值按协变（covariant）检查；其他组成部分则保留精确的类型身份和上下文要求。相比之下，`where F = fn(A) -> B` 是精确的类型等式，而非可调用允许条件。源码检查器与保留的归档声明都会维持这一区分。

协议可以将可调用约束边界放在其自身的类型参数上。例如，`Family<A, R: fn(A, A) -> Bool>` 在 `A` 为 `Int` 时接受 `fn(Int, Int) -> Bool` 作为 `R`。协议实现和动态协议类型会检查相同的可调用约束边界。在此示例中，第二个参数为 `Bool`、返回类型为 `Int` 或传入异步可调用对象都会失败。泛型实现可以提供自己匹配的可调用约束边界。

### 关联类型约束边界 {#associated-type-bounds}

对协议的关联类型施加约束：

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### 条件实现 {#conditional-implementations}

实现自身也可以在约束边界上泛化：

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` **仅当** `T` 实现 `Display` 时才实现 `Display`。

### 按实例化分发 {#per-instantiation-dispatch}

当固有（inherent）`implement` 块将一个或多个类型参数固定为具体类型时，其中定义的方法**仅**在匹配的实例化上可达。`core.sys.mmio` 正是借此建模类似 `MmioRegister<T, MODE>`（以及 `VerifiedRegister<T, MODE>`）的带访问标记类型：

```verum
// `read` 仅在 MODE = ReadOnly / ReadWrite / WriteOneToClear 时存在。
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` 仅在 MODE = WriteOnly / ReadWrite / … 时存在。
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly 拥有 `read`
    status.write(0x0001);        // ✗ 类型检查时报错 E400 —— ReadOnly 没有 `write`
}
```

匹配使用的是所选实现的完整接收者类型：

- 实现参数从接收者推断得出，且必须满足其声明的约束边界。同一参数的多次出现必须一致。
- 具体实参和嵌套实参保留其声明身份、引用权限和可调用边界。别名解析为其声明的目标。
- 值实参保留其标量类别和声明的值域。精化谓词必须在两个方向上描述相同的允许值集合。
- 普通的调用点推断变量可以被推断。而调用方的全称量化参数保留其身份，不能被候选实现特化。

方法自身的参数独立于实现的接收者参数，根据该方法调用直接推断。

## `where` 子句 {#where-clauses}

当约束边界变得复杂时，将它们移入 `where`：

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // 关联类型约束边界
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

一个函数上可叠加四种形式的子句——两种置于 `where` 之下（约束边界 / 元条件），另外两种为契约子句（裸关键字，以及用于后置条件的 `where ensures`）：

- `where T: Bound`——泛型约束（紧跟在 `where` 关键字之后）。
- `where meta <expr>`——针对泛型的编译期谓词。
- `requires <expr>`——前置条件子句。裸写且独占一行签名行；多个谓词可以用逗号分隔（`requires a, b`），也可以通过重复 `requires` 关键字来书写。
- `ensures <expr>`——后置条件子句。裸写（`ensures p, q` 或重复 `ensures` 子句），或使用 `where ensures <expr>` 书写（以逗号分隔的 `ensures` 项）。

`where requires` 目前**无法**解析——请始终使用裸写的 `requires` 关键字编写前置条件。

完整文法参见[语言 → 函数](/zh/docs/language/functions#contracts)以及[验证 → 契约](/zh/docs/verification/contracts)。

## 元参数 {#meta-parameters}

**元参数（meta parameter）**是参与类型身份的编译期值。写作 `N: meta Int` 即可声明以 `Int` 为载体的值参数。类型参数和值参数各自占据其声明的位置；值不能替代类型实参，类型也不能替代值实参。

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

每次调用都会实例化函数自身的参数。在 `inferred_call` 中，`Cell<7>` 确定了 `N`；在 `forward` 中，返回值保留了调用方的 `M`。`Cell<1>` 与 `Cell<2>` 是不同的类型。两个独立声明的参数不会仅仅因为载体都是 `Int` 或名字相同就变为相等。

定长数组可以在其长度位置携带值参数。给定参数 `bytes: &mut [Byte; N]`，持有 12 字节数组的调用方既可以显式提供 `<12>`，也可以让实参自动确定 `N`。为该数组提供 `<16>` 则会产生长度不匹配错误。

### 值域 {#value-domains}

精化约束限制允许提供哪些值：

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

身份与值域是各自独立的义务：

- 常量必须满足声明的精化约束。`Extent<-1>` 会被拒绝。
- 符号实参声明的值域必须蕴含所需的值域。在此处，`M > 0` 和 `M >= 7` 各自都能推出 `M >= 0`。无约束的 `M: meta Int` 则不能用作 `Extent<M>` 的实参。
- 显式实参与推断出的函数实参必须满足相同的值域。类型推断不会豁免精化约束。类型别名会保留这些义务。

内联元值域可以显式命名其参数。在 `N: meta USize {N > 0}` 中，`N`、`it` 和 `self` 指向同一个值。该绑定在跨越导入、函数调用和实现作用域时始终附着在其声明上；调用方可以使用不同的参数名称。从类型别名继承的精化约束保留该别名自身的绑定。显式精化绑定器仅绑定其声明的名称。

符号值域检查支持原始整数参数与处于其载体范围内的精确表示整数字面量之间的比较操作及其布尔组合。未知谓词和不受支持的表达式会被拒绝；相同的谓词文本本身并不构成证明。

### 常量泛型 {#const-generics}

旧式写法 `const N: Int` 同样用于声明值参数。新代码中请优先使用 `N: meta Int`；保留 `const` 仅用于既有声明。

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### 泛型位置中的常量表达式 {#const-expressions-in-generic-positions}

封闭算术（例如 `2 + 3`）会在检查值实参之前求值。直接传递既有参数会保留该参数的身份。通用的符号索引算术目前不被表示：即使结果满足所需值域，`Extent<N + 1>` 和 `Extent<N - 1>` 也会被拒绝。它们不能被静默地当作 `Extent<N>` 处理。

关联类型族同样支持值参数（`meta Int`、`meta Bool`、精化值域以及混合类型/值望远镜），并带有归属声明的载体身份与值域检查；参见 **[协议 → 泛型关联类型](/zh/docs/language/protocols#generic-associated-types-gats)**。

### 运行时与库边界 {#runtime-and-library-boundaries}

VBC（Verum 字节码）会在函数签名、调用和字节码序列化中保留归属声明的值参数。显式实参、从名义实参推断的参数以及从另一个泛型函数转发的参数使用相同的见证槽位（witness slot）。方法的局部参数与其接收者的参数保持分离，即使它们同名也是如此。

VBC 将整数值实参存储在有符号 64 位槽位中，并由声明提供具体整数类型。因此，当方法转发推断出的 `USize` 维度时，它会保留其无符号范围。值必须同时适合其声明类型和槽位。例如，`UInt8` 可以容纳 255，而超过 9,223,372,036,854,775,807 的 `UInt64` 值会超出槽位范围。

源码检查器目前会拒绝在带有 `N: meta UInt8` 的自由调用中使用类似 `7_u8` 的显式实参。而对于正数 `USize` 矩阵维度，从名义接收者进行的推断可以正常生效。

库元数据必须保留声明的值参数及其值域。被擦除的运行时类型无法确立这些保证。请重新构建元数据中缺少源码声明的库，而不要依赖推断出的参数名称或无约束的替代类型。

## 高阶类型（HKT） {#higher-kinded-types-hkt}

类型构造器——即接收类型的类型——是一等公民：

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` 是一个种类（kind）为 `Type -> Type` 的类型构造器。`F<A>` 将其应用于 `A`。

### 显式种类标注 {#explicit-kind-annotations}

两种等价的写法：

```verum
// 占位符形式：
type Functor<F<_>> is protocol { ... };

// 种类标注形式：
type Functor<F: Type -> Type> is protocol { ... };
```

更高阶的种类：

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## 存在类型 {#existential-types}

将具体类型隐藏在协议约束边界之后：

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

调用方看到的是“*某个*产出 `Int` 的迭代器”——调用方可以对其迭代，但不知道具体类型。以下三者相关但截然不同：

- `some I: P`（返回值位置）——存在类型本身：该函数在约束边界 `P` 之后隐藏了由函数选定的单一具体类型，对调用方不透明。
- 普通泛型约束 `<T: P>`（参数位置）——由调用方选择具体类型；函数按具体类型进行单态化，与[静态分发与动态分发](/zh/docs/language/protocols#static-vs-dynamic-dispatch)相同。显式的 `<T: P>` 参数是惯用风格，同时语法也接受写作 `implement P`（或上下文别名 `impl P`）的静态协议类型。
- `dyn T`——通过虚表（vtable）实现的运行时多态；效率略低，但支持异构集合。

存在类型别名：

```verum
type Plugin is some P: PluginInterface;
```

参见[语言 → 类型](/zh/docs/language/types#existential-opaque-types)。

## 类型级函数 {#type-level-functions}

在编译期由类型计算出类型：

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

右侧是使用参数编写的类型表达式；没有需要运行的函数体——编译器会在实例化时直接替换。

## 上下文参数 {#context-parameters}

函数可以对其使用的*具体上下文*进行抽象：

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// 调用方进行特化：
forward<Kafka>(msg);
forward<Redis>(msg);
```

上下文多态允许你编写高阶组合子，将上下文从回调**传播**到调用方：

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // 调用方也必须提供 C
{
    items.iter().map(f).collect()
}
```

## 2-阶多态 {#rank-2-polymorphism}

类型为 `fn<R>(...)` 的字段保存着一个对任意 `R` 都成立的函数。每次调用都可以提供自己的累加器类型。该字段可以在这些调用之间保留相同的捕获值。

如果参数接受具有相同参数类型、返回类型和上下文要求的 `async fn<R>`，则可以按值向其传入同步的 2-阶函数。而以 `fn<R>` 声明的参数则要求传入同步函数。

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

两次调用消费的都是整数元素。第一个归约器将元素累加到一个整数累加器中；第二个则在遇到等于 7 的元素时更新布尔值。如果将特化为整数累加器的函数赋给 `step` 会失败，因为该字段还必须能接受其他累加器类型。

名称 `R` 在字段的函数类型内部处于作用域中。构造该字段时，闭包参数 `sink` 会从该声明中获得其类型。

在 `verum-source-pi-id/1` 下检查的依值定理签名中，二阶多态函数类型也可以在空值参数列表上仅对元参数量化——例如 `fn<i: meta X>() -> E(w(r(i)), w(i))`——无需任何占位的运行时参数。显式项应用（`law(j)`）会实例化该绑定元参数，并在原生证明重放下繁饰为与 `forall i: X. ...` 相同的依值积；请参阅[知识系统验证配置文件](/zh/docs/verification/knowledge-systems#exact-verum-source-profile)。

## 生命周期 / 区域参数 {#lifetime-region-parameters}

文法允许生命周期参数出现在任何类型参数可以出现的位置，因此下面的代码可以通过解析：

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**但它不施加任何约束。** 生命周期标注在解析后会被丢弃：`&'static Text` 与 `&Text` 的检查行为完全一致，签名中相互矛盾的标注与相互一致的标注被同等接受。Verum 的引用安全性来自直接读取代码的 CBGR（基于能力与代际的引用）与逃逸分析——而不是这些标注。

若要写它们，请仅将其视为文档注释，切勿以为编译器会依此对你进行约束。真正的保证位于区域*推断*之中；参见[引用](/zh/docs/language/references)。

## 宇宙多态 {#universe-polymorphism}

宇宙（universe）用于区分普通类型以及包含这些类型的更高宇宙。显式宇宙层级参数需要在项目中开启以下类型系统配置：

```toml
[types]
universe_polymorphism = true
```

自由函数可以保留类型级值的宇宙层级：

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

另一种等价写法声明了同一种层级参数：

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

每次调用都会独立实例化 `u`；检查函数体时则将其保持为刚性参数（rigid）。层级参数既不是普通类型参数，也不是运行时值。诸如 `A: Type(u)` 之类的宇宙构造约束以及携带宇宙参数的高阶签名不被接受。对于普通值多态，请使用 `fn identity<A>(value: A) -> A { value }`。

关于宇宙层级体系、导入签名、已检查的层级推断及其限制，参见[宇宙](/zh/docs/language/universes)。

## 泛型参数默认值 {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

当调用方省略类型实参时，将使用默认值（注意 `core.collections.Map<K, V>` 本身接受两个类型参数并使用 `DefaultHasher`）：

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H 默认为 DefaultHasher

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// 显式指定 H 为 CustomHasher
```

靠后的默认参数可以引用前面出现过的类型参数。例如，对于 `Packet<A, B = Boxed<A>, C = B>`，写 `Packet<Int>` 会让 `B` 和 `C` 同时获得类型 `Boxed<Int>`；而写 `Packet<Int, Bool>` 会让 `C` 获得类型 `Bool`。

像 `V = S.Item` 这样的默认参数会通过声明在 `S` 上的协议约束边界来选择 `Item`。即使具体类型还实现了另一个也带有 `Item` 关联类型的协议，这一规则同样成立。

## 一致性与孤儿规则 {#coherence-and-orphan-rules}

`implement P for T` 仅当满足以下任一条件时才具有一致性（coherent）：

- `T` 定义在当前 cog 中，*或*
- `P` 定义在当前 cog 中。

这就是**孤儿规则（orphan rule）**：它防止两个 cog 以互不兼容的方式为同一个外部类型实现同一个协议。

违反该规则目前会报告为一条 `[coherence]` 警告，而不会直接拒绝——代码仍可编译并运行。有关该诊断以及替代写法，参见[协议 → 一致性](/zh/docs/language/protocols#coherence-orphan-rule)。

特化层级结构允许*更具体的* `implement` 块覆盖*更通用的* `implement` 块：

```verum
implement<T: Display> MyProto for T { ... }          // 泛型 implement 块
@specialize
implement MyProto for Text { ... }                    // 当 T = Text 时优先匹配
```

参见[语言 → 协议](/zh/docs/language/protocols#specialisation)。

## 泛型合一常见陷阱 {#generic-unification-gotchas}

### `T: U` 误写为 `T = U` {#t-u-instead-of-t-u}

`T: U` 是约束边界（*T 实现了 U*）。`T = U` 是类型相等约束（*T 与 U 是同一个类型*）。两者写法相近，作用却截然不同：

```verum
where T: Into<U>     // T 可以转换为 U
where T = U          // T 字面上就是 U（强限制）
```

### 型变 {#variance}

Verum 不在类型参数上暴露型变标注。除少数标准库类型（`&T` 对 `T` 协变，`fn(T) -> U` 对 `T` 逆变且对 `U` 协变）外，`Container<T>` 与 `Container<U>` 之间的子类型关系要求 `T = U`。这使类型系统保持简洁；代价是在某些场景需要写少量本可自动获得的显式转换。

### 类型推断深度 {#type-inference-depth}

深层嵌套的泛型可能使推断停滞。当求解器报错时，请为中间类型添加标注：

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## 延伸阅读 {#see-also}

- **[类型](/zh/docs/language/types)**——类型文法。
- **[协议](/zh/docs/language/protocols)**——关联类型、泛型关联类型（GAT）。
- **[依赖类型](/zh/docs/language/dependent-types)**——Σ / Π / 路径类型。
- **[能力类型](/zh/docs/language/capability-types)**——`T with [...]`。
- **[精化类型](/zh/docs/language/refinement-types)**——参数上的精化约束。
