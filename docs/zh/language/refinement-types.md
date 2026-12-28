---
sidebar_position: 4
title: "精化类型"
description: "Verum 文档：精化类型。"
locale: "zh"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/zh/docs/language/refinement-types"
---

# 精化类型 {#refinement-types}

**精化类型**（refinement type）是由一个基础类型与一个谓词共同组成的类型，该类型的每一个值都必须满足此谓词。谓词使用 Verum 的精化片段编写——这是一个可判定的子集，SMT 层可以直接对其进行推理。

## 快速开始 {#quick-start}

将正数与非零除法前置条件直接编码为在编译期验证的精化类型（`Positive`、`NonZero`）：

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## 语法 {#syntax}

三种等价形式：

```verum
// 1. 内联形式，直接写在类型定义上
type Positive is Int { self > 0 };

// 2. 写在类型表达式上
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. 写在字段上
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

这三种写法都会去糖为同一个核心构造：基础类型 `B` 加上谓词 `P(x)`，在文献中写作 `{x: B | P(x)}`。

## 谓词中允许包含的内容 {#what-can-go-in-a-predicate}

精化语言特意保持小巧且可判定：

- **比较运算**：`==`、`!=`、`<`、`<=`、`>`、`>=`。
- **布尔连接词**：`&&`、`||`、`!`。
- **算术运算**：`+`、`-`、`*`、`/`、`%`（其中非线性运算会路由至具备更强非线性核心的后端）。
- **按位运算**：`&`、`|`、`^`、`<<`、`>>`。

:::info{title="什么名称指代被精化的值，以及拼写错误会发生什么"}
谓词的形式决定了哪些名称会绑定该值：

- 内联精化接受 `self` 或 `it`，例如 `Int{ it >= 0 }`。
- 内联元域（meta domain）也接受其参数名：`N: meta USize {N > 0}`。
- 显式绑定器（例如 `T where |x| x > 0`）仅绑定 `x`。它不会同时绑定 `it` 或 `self`。

**谓词中的其他每个名称都必须位于作用域内。** 未知名称会产生 `error<E100>: unbound variable in refinement predicate`。例如，`type P is Int { slef > 0 };` 会被拒绝，因为 `slef` 并不指代被精化的值。

该检查适用于**类型声明自身**的谓词。参数上的精化可以引用同级参数——`fn combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` 是正确的——而这些名称属于函数局部作用域，因此该位置会保持未判定状态，而不会去猜测。
:::

- **字段访问**：`self.field`、`self.field.subfield`。
- **索引**：`xs[i]`、`xs[i..j]`。
- **对反射函数的调用**：纯的、单表达式的用户函数会作为定义反射到求解器中（请参阅[精化反射](/zh/docs/verification/refinement-reflection)）。
- **量词**（有界）：`forall i in 0..n. P(i)`、`exists i in xs. P(i)`。
- **内置谓词**：`self.is_sorted()`、`self.is_empty()`、`self.contains(x)` 等。

谓词中**不允许**常规函数调用、递归、可变修改和 I/O。

### 依赖调用保留词法作用域 {#dependent-calls-preserve-lexical-scope}

谓词可以依赖于先前的函数参数。在调用处，这些参数会同步替换：来自调用者的表达式即使其变量名也出现在被调用者中，仍保持其原有含义。谓词自身的主体仍然保持独立绑定。局部 `let`、闭包、模式匹配和量词绑定无法捕获来自调用者的变量；为了保留这种区分，内部绑定器可能会被重命名。

需要不受支持的作用域或依赖类型传递规则的构造会产生编译器错误。仅保留作用域本身并不能确立谓词为真。特别是，`W0500` 表示该义务未被验证且未在该位置强制执行；带有该警告成功编译并不构成证明，也不承诺存在运行时检查。

## 精化在何处检查 {#where-refinements-get-checked}

在任何值从未精化类型流向精化类型的位置。

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // 具体的非零除数
    if x != 0 {
        divide(10, x);  // 正常：流敏感精化增强了 x
    }
}
```

编译器的流敏感分析在 `if` 分支内将 `x` 从 `Int` 收窄为 `Int { self != 0 }`，因此第二次调用成功通过。

### 哪些位置承载检查 {#which-positions-carry-a-check}

“任何值流入精化类型的位置”是设计意图。目前实际承载检查的位置如下：

| 精化所在的位置 | 是否检查 |
|---|---|
| 参数类型 | 是 |
| 返回类型 | 是 |
| 记录字段类型 | 是 |
| `let` 类型注解（含解构） | 是 |
| 变体载荷 —— `Consistent(Int{it >= 0})` | 是 |
| **具名类型**背后 —— `type Positive is Int{it > 0}` | 是 |
| **泛型实参**内部 —— `Result<Int{it >= 0}, E>`、`List<Int{it > 0}>` | **否** |

具名类型那一行值得明确指出，因为这正是实际程序所用的写法——你只需命名一次领域类型（`Positive`、`Port`、`NonEmpty`），之后处处直接写该名称即可。编译器能够证伪的值会在编译期被拒绝（`error<E500>: refinement constraint failed`），而未决的义务则需要检查诊断信息与验证模式；切勿假定其自带运行时检查。

库归档文件同时保留具名精化的声明基础表示与原始谓词。内存布局和所有权使用基础表示；类型检查与生成的运行时检查则使用所选声明的谓词。限定导入与重命名导入会保留该归属者，即使另一模块声明了同名的类型也是如此。基础表示既不证明谓词成立，也不确立与基础类型的语义等价性。当精化载体的谓词无法表示时，VBC（Verum 字节码）类型标识查询会拒绝该载体，而不是返回基础类型的标识。

一旦字节码生成选择了运行时谓词，解析或编译该谓词失败即构成错误；编译器不能静默省略其断言。变体载荷检查同样需要所选类型的声明：仅靠构造器名称和标签是不够的。运行时检查会同时保留两个隐式主体名称（`it` 与 `self`），或者在声明了显式绑定器时仅保留该显式绑定器。

对于具名参数、返回值和绑定注解，运行时降级（lowering）会沿声明的别名链追溯，并在各自所属模块中依据其声明的类型实参与值实参检查每个谓词。调用方的局部变量以及同名的辅助函数或常量不能替换这些绑定。编译后的谓词必须产生 `Bool`；整数或迭代器不是真值。非泛型变体载荷谓词同样保留其声明模块。

记录构造与字段赋值（包括复合赋值）会从完整声明的记录应用中选择字段。它们的运行时检查会遵循所属模块中的精化字段别名。编译后的库会保留在新消费方中执行这些检查所需的声明与辅助依赖；缺少声明或谓词将阻止字节码生成。

依赖于其他已存储字段值的谓词，以及完全实例化的泛型变体载荷，目前仍缺乏完整的声明作用域传递。对具名注解的支持并不意味着已具备这些保证。

表格最后一行需要特别留意，因为声明处没有任何标记提示这一点：该精化能被语法接受，读起来像是一种保证，但实际上不会生成任何检查。这是因为在*实例化*一个自身声明（`Result<T, E>`）不带精化的泛型时，并不存在持有该谓词的声明点。

如果你确实需要此处的保证，请将其放在真正承载检查的位置——例如带有精化字段的具名类型，或产生该值的函数上的精化返回类型：

```verum
// 未检查：精化附着在类型实参上。
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// 精化直接作为返回类型。
fn count() -> Int{it >= 0} { 0 }
```

### 读取与替换复合值 {#reading-and-replacing-compound-values}

精化保留其载体的可读结构。诸如 `.0` 和 `.1` 的元组投影可通过具名精化、别名以及所有三个层级的引用正常工作。索引与结果类型均会对照载体进行检查；对标量的精化不会将该标量变成元组。

读取字段并不授予修改外围值的权限。当投影赋值或可变字段借用会将精化载体的一部分暴露给可变修改时，它们会被拒绝。请改用另一个满足其声明类型的完整值来替换整个值。此限制也适用于通过别名以及函数返回的引用；编译器目前尚不能证明任意字段更新均能保持不变量。

通过别名选择的方法会保留其声明的计算属性与泛型义务。纯调用者不能通过别名来获得调用非纯方法的权限。

## 常见模式 {#common-patterns}

### 非零 / 正数 {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### 有界区间 {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### 长度精化集合 {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### 有序性 / 结构 {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### 文本形态 {#textual-shape}

请使用返回 `Bool` 的显式校验器。`Text.matches` 是子串迭代器，而非正则表达式谓词，无法确立文本精化。标准库的[配置标识符](/zh/docs/stdlib/configuration#error-taxonomy)使用字节校验器来实现有界的 ASCII 命名语法。

## 在构造时证明精化 {#proving-the-refinement-at-construction}

当你创建精化值时，SMT 求解器必须证明谓词成立。

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // 安全：xs.len() > 0，因此 xs[0] 良定义
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // xs 的精化在此分支内得到提升。
        let nonempty: &NonEmpty<T> = xs;  // 消除义务：xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## 作为精化的后置条件 {#postconditions-as-refinements}

`where ensures P` 是返回类型上的精化：

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

返回类型精化中的 `self` 指代返回值；在 `ensures` 子句中也可以使用 `result`。

## 自动蕴含检查 {#automatic-implication-checks}

子类型检查器无需调用求解器即可证明直接 `Int` 精化之间的蕴含关系。它支持布尔字面量、合取、析取，以及精化主体与可由 `Int` 表示的无后缀整数字面量之间的比较。它保留所记录的绑定：`self` 和 `it` 指代隐式主体，而显式绑定器仅指代其自身主体。

前置比较可以省略主体。适用常规运算符优先级，因此 `== 1 || == 2 && > 1` 意为 `it == 1 || (it == 2 && it > 1)`。值 `1` 满足第一个析取分支。

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

该检查器会构造有界布尔推导，并对照精确的表达式与蕴含方向检查其证书。数值弱化使用整数比较规则，在端点值处不会溢出。函数调用、自由变量、针对主体的算术运算、自定义比较以及浮点谓词需要其他验证机制；它们不会因为源码文本看起来相似而自动成立。

未证明的蕴含关系或耗尽的搜索预算不提供任何证据。特别是，已知某值具有 `Int` 类型并不能确立任意的 `Int` 精化。这条自动路径独立于由 SMT 支持的义务之外，并不证明每种语言位置都会强制执行其精化；下方的限制依然适用。

## 协议证据 {#protocol-evidence}

协议实现归属于其精确的接收者类型。从精化类型到其载体的值转换不会传递协议见证。反过来，为载体提供的实现也不能证明生产者或可变修改方法会保持精化。请为精化类型自身声明并检查所需的实现。

载体与精化实现可以拥有不同的关联输出；义务检查会验证匹配实现的输出。符号接收者在没有自身约束提供证据的情况下，不能借用具体的精化见证。

## 与 SMT 的关系 {#relation-to-smt}

精化具有以下生命周期：
- 以 Verum 表达式语法**编写**；
- 在编译期**翻译**为 SMT-LIB；
- 由 SMT 层**消除**（能力路由器负责选择适配器）；
- 从最终二进制文件中**擦除**。

当编译器针对静态已知值证伪某项直接精化（例如将 `0` 传递给 `b: Int { self != 0 }`）时，`verum check` 会以 `error<E500>: refinement constraint failed` 拒绝该调用。函数契约子句（`requires` / `ensures`）由 `verum verify` 负责消除，按函数报告判定结果，并在失败时指明被违反的义务——例如，使用 `0` 调用带有 `requires b != 0` 的函数会使 `verum verify` 失败，并报告 `Violates: call to '...' requires b != 0 (precondition)`。

## 限制 {#limitations}

- **超出可判定片段的谓词会被报告，而不是被拒绝。** 编译器会解析该谓词，发出 `warning<W0500>` 说明该约束未在该处强制执行，并继续编译——这与 Verum 的渐进式验证模型一致。下表同时列出了违反值与满足值，以便区分可判定检查与未判定谓词：

  | 谓词 | 违反时 | 满足时 |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | 通过 |
  | `Int{it * 2 >= 10}` | `error<E500>` | 通过 |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | 通过 |
  | `Int{f"{it}" == "…"}` | `error<E500>` | 通过 |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  前四项谓词属于可判定范围：它们会拒绝违反约束的值并接受满足约束的值。后两项则不属于，并且会在两种极性下都发出警告，而非擅自猜测——调用求解器无法展开的函数或对列表进行索引的谓词会被解析，但保持不强制执行。对于负数或带括号的编译期已知值（`-5`、`(5)`）以及裸谓词名称（`Int{is_positive}` 或 `Int where is_positive`），同样会触发 `W0500` 警告。

  该警告会指出谓词并说明处理方式：

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  对于任何依赖精化的人而言，有两点值得注意：干净通过编译的谓词是*经过检查*的；伴随 `W0500` 编译通过的谓词则只是*经过解析*的。并且该警告仅在编译期已知值的位置触发——对于尚未见到具体值的谓词，求解器会回答 `unknown`，因此函数参数上的精化在声明处不会带有此类信号。

- **递归谓词不会反射**：目前没有经 `decreases` 检查的递归编码，因此自调用函数会保持未解释状态，其目标也保持无约束状态。
- **无法表达可变修改**：精化谓词是纯的；`self.is_sorted()` 描述的是一个快照，而非持续的不变量。

对于跨越可变修改的不变量，请参阅 **[契约](/zh/docs/verification/contracts)** 以及 **[函数](/zh/docs/language/functions)** 中的循环不变量。

## 实战示例 {#worked-examples}

### 精化的银行账户记录（系统边界） {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

只要调用方确立了 `from != to` 与 `from.balance >= amount`，SMT 求解器即可消除这些后置条件。

### 经验证的有序列表不变量 {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[经验证的数据结构教程](/zh/docs/tutorials/verified-data-structure)结合循环不变量与归并操作完整演示了该示例。

## 与可信内核的关系 {#relation-to-the-trusted-kernel}

精化类型通过 `verum_kernel::CoreTerm` 中的 `Refine { base, binder, predicate }` 构造器进入内核。内核规则为：

> `base` 居于某个 `Universe(u)`；`predicate` 在扩展上下文 ctx ∪ `binder : base` 下良类型；该精化也居于 `Universe(u)`。

当谓词在语法上非平凡时，SMT 消除运行在可信计算基（TCB）之外。`SmtCertificate` 定义于 `verum_kernel::cert`（在 `verum_verification::cert_replay` 中有配套的证书记录）；`verum_kernel` 的 `replay_smt_cert` 目前采用失败关闭（fail-closed）策略（返回 `Err(KernelError::UnsupportedSmtCertificate)`），而不是静默信任求解器输出或从外部 SMT 证明重构 `CoreTerm` 见证。

关于 `Refine` 规则及其周围的信任体系，请参阅 **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**。

## 编译器配置项（Rust crate 内部实现） {#configuration-knobs}

在编译器的 `verum_types` crate 中，`RefinementConfig`（传递给 `RefinementChecker::new`）公开了四个配置字段，检查器均会实际遵从：

| 字段             | 默认值  | 所控制的行为                                            |
|------------------|---------|---------------------------------------------------------|
| `enable_smt`     | `true`  | 基于 SMT 的蕴含检查总开关。设为 `false` 时仅运行语法检查器；纯 SMT 义务返回 `Unknown`。 |
| `timeout_ms`     | `100`   | 单次查询的 SMT 超时时间，在**每次 `check` 调用之前**通过 `SmtBackend::set_timeout_ms(ms)` 转发给后端。各后端会将每次查询的超时预算传递给底层求解器。 |
| `enable_cache`   | `true`  | 验证条件 (VC) 记忆化缓存。缓存键为 `hash(predicate, value)`；相同义务将短路返回。 |
| `max_cache_size` | `10000` | 当缓存条目数达到此上限时，驱逐最低的 1/10（类 LRU 裁剪）。 |

编译器内部的自定义求解器适配器实现 `verum_smt` 中的 Rust `SmtBackend` trait，并可重写 `set_timeout_ms` 以转发单次查询预算（未重写时继承源码兼容的空操作默认实现）。

## 交叉参考 {#cross-references}

- **[Cookbook → 精化模式](/zh/docs/cookbook/refinements)** —— 你在实际中会用到的惯用写法。
- **[Cookbook → 校验](/zh/docs/cookbook/validation)** —— 系统边界处的精化。
- **[Cookbook → 易于反射的谓词](/zh/docs/cookbook/logic-functions)** —— 扩展精化词汇表。
- **[Cookbook → SMT 调试](/zh/docs/cookbook/smt-debug)** —— 当求解器无法证明你的义务时如何排查。
- **[经验证的数据结构教程](/zh/docs/tutorials/verified-data-structure)** —— 结合循环不变量的端到端使用。
- **[验证 → 渐进式验证](/zh/docs/verification/gradual-verification)** —— 九种运行策略（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`）及双层分派架构。
- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)** —— 可反射的片段，以及防止不良叶子节点污染整个模块的闭包门控。
- **[验证 → 框架公理](/zh/docs/verification/framework-axioms)** —— 从外部数学引入与精化相关的公设结果（Petz 量子度量单调性、Bures 界等）。
- **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)** —— `Refine` 规则以及如何将 SMT 消除保持在可信计算基之外。
