---
sidebar_position: 9
title: 宇宙与层级检查
description: "Type(n) 层级结构、命题宇宙、层级约束以及宇宙多态的边界。"
locale: "zh"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/zh/docs/language/universes"
---

# 宇宙 {#universes}

宇宙（universe）用于对类型进行分类。诸如 `Int` 和 `Bool` 的普通值类型
属于 `Type(0)`，也可写作 `Type`。宇宙 `Type(0)` 本身属于 `Type(1)`；
`Type(1)` 属于 `Type(2)`，以此类推。

大多数程序不需要宇宙注解：

```verum
fn identity<A>(value: A) -> A { value }
```

当 API 接受类型作为参数，或证明需要对类型进行量化时，宇宙层级就会派上用场。
它们将类型与包含它的宇宙区分开来；宇宙本身不是其自身的成员。

## 快速开始 {#quick-start}

在可运行程序中针对普通 `Type 0` 值参数化 `Type` 层级记录（`Identity<T>`）和泛型构造器（`wrap<T>`）：

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## 层级体系 {#the-hierarchy}

| 表达式 | 包含它的宇宙 |
|---|---|
| `Int`、`Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

用数学记号表示，即 `Type(n) : Type(n + 1)`。这是一条形成规则，区别于
**累积性（cumulativity）**：当确立了所需的层级不等式时，属于较低宇宙的
类型可以在较高宇宙中加以考虑。两条规则都不允许将某个层级等同于其后继层级。

具体注解使用非负整数层级：

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

该示例检查的是类型层级的签名。它不会为任意类型引入运行时表示，
也不会引入用于检视证明的操作。

## 层级表达式与约束 {#level-expressions-and-constraints}

内部层级表示包含常量、变量、后继（successor）和最大值（maximum）。
后继与最大值会保留其完整的操作数，包括嵌套表达式。变量具有不透明的身份：
其标识符绝不会被当作其数值层级使用。

以下等式描述了层级代数；它们是数学记号，而非额外的源码语法：

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

层级比较与约束求解回答的是不同的问题：

- **全称比较：** 对于所有自然数赋值，该关系是否都成立？例如，
  `u ≤ max(u, v)` 是有效的，而对于相互独立的参数，`u ≤ v` 则缺乏依据。
- **存在约束求解：** 是否存在一组针对推断元变量的赋值，能够满足所收集到的
  全部约束？该赋值必须先针对原始约束进行校验，然后才会被接受。

仅仅找到一组赋值并不足以证明某个关系对所有实例化都成立。子类型检查和
相等性检查不会将未解析的变量当作支持某个关系的证据。

实现会对表达式大小、搜索工作量以及可表示的求解器结果设定界限。
资源耗尽、缺失赋值、循环依赖以及算术溢出均无法产生成功的层级检查。
有界搜索失败并不必然意味着对应的无界数学问题无解。

## 显式宇宙多态 {#explicit-universe-polymorphism}

无需启用宇宙多态即可使用具体的 `Type` 和 `Type(n)` 注解。诸如 `Type(u)`
的符号注解则需要在项目的类型系统配置中启用 `universe_polymorphism`：

```toml
[types]
universe_polymorphism = true
```

启用 `universe_polymorphism` 需要同时启用 `[types].dependent = true`（默认开启）。类型检查器 API 与语义分析阶段会遵循此配置；独立的 `verum check` 与 `verum build` CLI 调用目前即便在 `Verum.toml` 中配置或传入 `--universe-poly`，仍会保持 `universe_polymorphism` 处于关闭状态。

声明会引入一个层级名称；注解会在该词法作用域内解析它：

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

绑定器的另一种拼写是 `u: Level`。层级参数既不是运行时值，也不是普通类型。
使用未声明的层级会报错，且两个使用相同名称 `u` 的无关声明拥有各自独立的身份。
每次调用都会为声明的层级参数分配全新的推断变量。同一参数的多次出现会
共享该次调用的替换；相互独立的调用则不会共享推断出的层级：

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

在检查函数体时，该参数保持刚性（rigid）。函数体不能仅仅因为某次调用
可能会赋予相同的数值，就将相互独立的已声明层级等同起来。同样，将来自
`Type(2)` 的值传入 `retain_at` 也不能作为将其以 `Type(1)` 返回的依据。

可调用约束可以引用与其外围函数相同的层级：

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

此处 `F: fn() -> Type(u)` 约束的是调用该可调用对象的结果；它并不是形成约束
`F: Type(u)`。函数体与其可调用约束在每次调用时共享同一层级替换。
具名函数和闭包都必须满足该约束，而显式的闭包返回注解不能替代所要求的结果类型。
多态函数的不可变别名会保留其声明的量词和约束。带类型的函数值和高阶参数会
保留待决义务，直到其周围的类型被推断出来。

自由函数导入会在源码模块和带类型库元数据之间保留层级量词。元数据签名会
使用源码检查规则在其所属模块中进行繁化（elaborate）。过时的归档模式和
格式错误的层级绑定器需要重新构建或修正该库；它们不会被解释为无约束类型。
发布库元数据会对照其声明源码检查所携带的自由函数签名，包括层级注解与契约。
短名称及其精确的所有者限定拼写标识同一个声明；另一模块中匹配的后缀则不会。
仅匹配名称和参数数量是不够的。

调用推断会处理结构化的层级等式，并带有受检的替换复合与环检测。需要在
最大值表达式上进行更一般性搜索的等式可能会被拒绝。诸如 `A: Type(u)` 的
宇宙种类约束、携带宇宙的高阶秩签名，以及独立的携带宇宙的方法元数据，
在它们的形成和绑定器规则被完整贯彻到检查过程之前均会被拒绝。名义宇宙参数
（包括名义声明中方法局部的层级绑定器）在库元数据中仍不受支持。
带有宇宙注解的常量与静态变量同样需要受支持的声明载体。

库元数据会在名义记录字段和协议签名中保留具体的宇宙注解。携带的字段和
方法注解会在其所属模块中进行繁化；普通类型参数与宇宙层级保持相互区分。
编译器和语言服务使用相同的声明加载器。例如：

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

导入此声明会同时保留 `value` 的层级和 `extra` 的类型参数。将 `read` 改为
返回 `Type(0)` 会被拒绝。协议结果注解会接受相同的层级检查，包括通过
限定协议约束进行的调用。归档读取器会对照描述符的结构布局检查所携带的声明，
并拒绝针对同一所有者的冲突声明。具名导入、通配符导入以及重导出链会在
库元数据中保留规范的声明类型。私有类型导入和重命名绑定仍局限在声明所在
模块内部：另一处同名的无关类型不能用于填补缺失的导入。在复用缓存的类型之前，
必须拒绝冲突的声明元数据或已发生变化的导入环境。失败的声明加载不能为其
后续查找认证临时的类型或变体构造器。这些检查既不代表在所有归档路径中
全面传输并强制执行了泛型协议或关联类型相等性约束，也不足以证明每一种
运行时布局或整个编译器的正确性。

### 带有类型值字段的记录 {#records-with-a-type-valued-field}

类型为 `Type` 的较早字段可以决定较晚字段的类型。在以下示例中，为 `carrier`
选择 `Int` 要求为 `witness` 提供类型为 `Witness<Int>` 的值。

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

声明确立了这种依赖关系。具名参数可以按任意顺序出现。在 `repack` 中，
两个投影都来自同一个不可变绑定。给定第二个参数 `y: &Pack`，将 `x.witness`
替换为 `y.witness` 会失败，因为这两个载体之间没有确立相等性。

在 `repack_alias` 中，检查器可以顺着 `forward` 的函数体追溯回其输入。
不可变局部别名会保留该身份。如果辅助函数在两个引用之间进行选择，仅凭其
返回类型无法识别是哪个载体提供了该见证。检查器会拒绝通过该结果进行的依赖投影。

要更改载体，请连同新载体的见证一起构造完整的替换值。继承旧见证的展开（spread）
语法必须满足相同的检查。直接写入载体字段以及对该字段的可变借用会被拒绝。
对于依赖投影，请使用不可变局部变量或共享引用。可变绑定可以接收完整的替换值。
一旦某个投影在见证的类型中标识了接收者，在该接收者上调用带有 `&mut self` 的
方法也会被拒绝。声明为 `&self` 的方法仍然可以检视它。当接收者是一个字段或
方法来自协议约束时，适用相同的规则。

标准库在 `core.math.hott.NType` 中使用了这种关系。其字段 `truncation` 的类型为
`IsTrunc<carrier, N>`，因此接收者的载体及其整数截断索引都很重要。这些字段具有
模块可见性。

VBC（Verum 字节码）归档会保留载体的声明记录和字段位置，并在泛型参数顺序中
保留 `meta` 索引 `N`。这会保留声明本身；但它并不提供完整的依赖类型执行。
包含未替换字段类型投影的可执行代码会被解释器和 AOT 拒绝。在从目标声明
确立其类型或值角色之前，可能隐藏载体依赖关系的歧义泛型参数同样会被拒绝。

经过检查的签名并不为任意类型提供运行时表示。层级代数也并不意味着支持
`imax`、无穷层级或 `Type(...)` 内部的任意算术运算。

## 命题与计算 {#propositions-and-computation}

`Prop` 对命题进行分类；`Bool` 是具有可区分值 `true` 和 `false` 的数据类型。
检查布尔表达式与构造命题的证明是截然不同的操作。

仅靠宇宙分层既不能确立证明无关性（proof irrelevance），也不能确立安全的
证明擦除（proof erasure）。这些性质取决于证明检查器的相等性规则与消去规则，
以及执行后端。因此，仅凭一次成功的宇宙检查就推导出证明项之间的任意相等性，
或允许将证明消去为运行时数据，都是不正确的。

受检证明的构造参见[证明 DSL](./proof-dsl.md)，普通值上的义务参见
[精化类型](./refinement-types.md)。

## 验证边界 {#verification-boundary}

层级实现采用由常量及“变量加偏移量”项组成的有限范式（normal form）。
独立的 Lean 证明确立了规范化语义及其全称序规则的可靠性（soundness）。
在推导层级不等式之前，回放检查（replay check）会将生成的范式绑定到其精确的
源码表达式，包括变量身份和嵌套操作数。无关的见证无法认证不同的表达式。

独立回放还会检查原生实例化所产生的精确“声明到元变量”映射以及已解析的
层级表达式。替换定理在显式赋值一致的前提下保持指称语义不变；未解析的
元变量保持全称量化。对于已求解的示例，在认证等式之前会对照每个绑定检查
所提供的赋值。这将有效的替换与求解器的成功标志区分开来。

这一结果仅针对层级代数及其受检见证。它并非对整个编译器、运行时、多态繁化器
或语言一致性的证明。同样，仅凭 SMT 求解器的成功状态本身也不能认证一个
宇宙赋值：实现会重新求值原始约束和所得替换。

## 另请参阅 {#see-also}

- [依赖类型](./dependent-types.md)
- [精化类型](./refinement-types.md)
- [证明 DSL](./proof-dsl.md)
- [语法参考 — 类型](../reference/grammar-ebnf.md#2-7-types)
