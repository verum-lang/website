---
sidebar_position: 2
title: 精化反射
description: "纯函数成为 SMT 定义，使精化类型与定理能够使用你的程序既有的词汇进行表达。"
locale: "zh"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/zh/docs/verification/refinement-reflection"
---

# 精化反射 {#refinement-reflection}

精化谓词和定理目标可以调用你自己编写的函数——但只有当函数被**反射（reflected）**进 SMT 逻辑后，验证引擎才知道该调用*意味着什么*。反射正是 Verum 用程序已经定义的谓词来扩展精化词汇表的方式。

本页说明哪些函数会被反射、被反射的函数会转化为什么，以及反射边界位于何处。

## 快速开始 {#quick-start}

定义一个纯的、无上下文的谓词（`is_even`），并直接在 `@verify(formal)` 后置条件（`where ensures is_even(result)`）中使用它：

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## 问题所在 {#the-problem}

精化语言是有意设计成可判定的：算术、布尔逻辑、比较运算。正因如此，`self.len() > 0` 才不需要任何额外注解。

但现实中的不变式需要领域谓词：一个见证项是否完整？一棵树是否平衡？某个配置是否满足其层级条件？这些概念由你定义；除非明确告知，否则验证引擎对它们一无所知。

*如何*告知至关重要。未反射的 `p(w)` 进入验证引擎时只是一个不透明的应用，没有任何定义公理：提及它的目标既非真也非假，而是无约束的——这会表现为：即便事实已原样作为假设存在，目标依然无法得证。

## 哪些函数会被反射 {#what-gets-reflected}

反射是自动的——不需要编写任何属性标记。模块中的每个函数都会提交给反射器，当且仅当它满足以下全部条件时才会获得定义公理：

- **无上下文（Context-free）** —— 不声明任何上下文（`using [...]` 会使函数丧失资格；其结果可能依赖注入的状态）。
- **带函数体的参数化函数（Parameterised with a body）** —— 零元函数（nullary functions）是常量而非展开的定义，而无函数体的声明没有可供展开的内容。
- **可折叠为单个表达式（Foldable into a single expression）** —— 函数体是单个表达式，或是以尾部表达式结束的代码块，且其中语句仅由 `let` 绑定、对局部引入变量的普通 `=` 重新赋值、早返回守卫（`if c { return e; }`）以及常量迭代次数的 `while` 循环组成（在折叠的 256 条语句预算与 `VERUM_FOLD_TERM_BUDGET` 节点数预算内展开，默认上限为 200,000 个节点）。
- **可表达（Expressible）** —— 折叠后的函数体能够翻译到下文所述的 SMT-LIB 片段中。

当声明为 `pure`（且非 `async`、非生成器、非 `extern`、非 `throws`）的函数其函数体无法折叠或翻译时——例如包含动态上界的循环或不受支持的运算符——反射会发出一条不带定义公理的**不透明声明（opaque declaration）** `(declare-fun f (S…) R)`。这既保留了同余性质（`f(x) == f(x)`），又确保提及 `f` 的目标保持良构，同时不会冒引入不健全公理的风险。非 `pure`、零元、无函数体或携带上下文的函数则会被完全拒绝。永远不会发出错误的公理——翻译器宁可拒绝或保持不透明，也绝不近似。

```verum
// 被反射：纯函数、单表达式、参数化。
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// 被反射：`let` 绑定折叠进尾部表达式。
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// 被反射：早返回守卫变为嵌套 `if … else`，这正是字典序比较的常见写法。
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// 被反射：记录见证项上的字段访问。
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// 被反射：聚合其他已反射函数。
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## 翻译器支持的表达形式 {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` 覆盖以下构造：

| Verum | SMT-LIB |
|---|---|
| 整数 / 布尔 / 浮点字面量 | `42`、`true`、`3.5` |
| 参数与变量 | 裸符号 |
| `+ - * / %` | `+ - * div mod` |
| 整数上的 `& \| ^` | 64 位有符号 `int2bv` / `bv2nat` 往返转换 |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| 零元变体上的 `match k { K.A => …, K.B => … }` | 由 `(= k path_K.A)` 守卫的自右向左 `ite` 链 |
| 绑定载荷的 `match r { K.A(x) => … }` | 由 `(Verum!is!K!A r)` 守卫，且 `x` 绑定为 `(Verum!payload!K!A!0 r)` |
| `let x = e; …` 与普通局部变量重新赋值 `x = e;` | 代入后续表达式 |
| `if c { return t; } rest` | `(ite c t rest)` |
| 常量迭代次数的 `while` 循环 | 基于当前绑定对循环条件常量折叠后展开 |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0`（元组或新类型的位置访问） | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]`（索引访问） | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`，包括链式调用 | `(Verum!method!P!method p args…)` |
| `e as T`（拓宽类型转换） | 直接翻译 `e` |

携带载荷的构造子不是常量，因此其分支不能直接与常量做相等测试。它会获得一个**判别式（discriminant）**——作用于待匹配值的谓词——并且每个载荷位置会获得一个**投影（projection）**，同时附带三条事实：必有某个构造子成立、任意两个构造子不同时成立，以及零元构造子的判别式严格等价于与其常量相等。最后这条事实使混合两种分支的 `match` 能够自洽。

上述记录、位置访问、索引与方法行正是让**记录见证项**、**新类型**或**协议接收者**上的谓词能够被反射的关键。它们都会降级为接收者 sort 上的未解释投影符号：验证引擎不会获知字段的*具体值*，只知道同一个接收者总是投影到同一个值——而这正是基于字段合取的函数体与同一接收者的假设能够对接所需的全部信息。

任何超出该片段的写法——迭代次数非常量的 `while` 循环、复合赋值（`+=`）、对字段或索引的写入、解构式 `let` 模式、带守卫的 match 分支、代码块中不止返回一个值的 `if`，或超出折叠预算的函数体——都会退化为不透明声明（对 `pure` 函数）或拒绝反射，而绝不错误翻译。使用 `VERUM_LOG=debug` 运行即可查看函数触发了哪道门控：

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

`let`、局部重新赋值与早返回守卫行都是对验证引擎随后信任的函数体所做的替换，因此它们的**顺序**属于契约的一部分：守卫只与写在它之前的绑定一起折叠，而不包含它之后的绑定，因为守卫之后的绑定只有在守卫未触发时才会被执行——而这正是该守卫所转化的 else 分支。

## Sort 映射 {#sorts}

反射后的签名必须与目标端（goal side）使用相同的 sort，否则两端会生成相互冲突的符号，验证引擎也会把它们视为毫不相干。因此两端翻译器均从同一权威来源获取映射：

| Verum 类型 | Sort |
|---|---|
| `Int` 及整数族 | `Int` |
| `Float` 族 | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`、`&checked T`、`&unsafe T` | `T` 的 sort —— 全部三级引用都携带其所指对象的事实 |
| 精化类型 `T{ ... }` | `T` 的 sort |
| 记录、变体、新类型或泛型实例化（`Witness`、`Hash<32>`、`List<T>`） | `Verum!<Name>`，未解释 sort |
| 变体常量 `K.A` | `Verum!K` —— 与其参数携带相同的 sort |
| 函数自身的裸类型参数（如 `fn f<T>(x: T)` 中的 `T`） | `Int` |
| 其他未命名结构类型 | `Verum!<Tag>` —— 与目标翻译器共享的形态标签 |

程序声明的类型**以其自身名称**保持不透明，绝不混同为标量。这一区分具有支撑作用：把记录类型替换成 `Int` 会把投影变成毫无意义的算术，消解引擎进而可能“证明”出毫无关联的结论。诸如 `Hash<32>` 或 `List<Authority>` 之类的泛型实例化会共享其基础构造器的不透明 sort（`Verum!Hash`、`Verum!List`），从而使字段和方法投影能够在不同实例化之间正确解析。

函数自身的裸类型参数（如 `fn ident<T>(x: T) -> T` 中的 `T`）则是另一半对称规则：它代表调用方传入的类型，而非模块中声明的名义类型，因此反射签名端与目标端都将其映射为 `Int`，以保证两端在每个调用点保持一致。

模块通过 `mount` 引入的类型同样计为已声明类型：类型形状来自检查所加载的所有模块，而不仅限于当前正在验证的文件。

## 被反射的函数会变成什么 {#what-a-reflected-function-becomes}

每个函数对应两行，外加其函数体所需的声明：

```smt2
; 函数体依赖的声明
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; 函数自身
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Sort 声明会先于使用它们的函数输出，多个函数共同引用的相同声明只会输出一次。不透明的 `pure` 函数仅输出其 `(declare-fun …)` 行及所需的 `(declare-sort …)` 行，不附带 `(assert (forall …))` 公理。

## 闭包门控 {#the-closure-gate}

如果某个函数体引用了该代码块中从未声明的符号，验证引擎将拒绝**整个**代码块——即模块中的所有反射都会失效，而不仅仅是出错的那一个。因此注册表会在其调用图上做闭包运算：凡是函数体引用了既未声明也未反射之符号的条目都会被剔除，并迭代直至不动点，因为剔除一个条目可能会影响它的调用者。

每一次剔除都会被明确报告，绝不静默发生：

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

把这条警告读作“聚合函数不可反射”是错误的结论——它指出的是失败的*叶子函数*。只要让叶子函数可反射（或将其标记为 `pure` 使其获得不透明声明），聚合函数自然随之可反射。

## 查看执行过程 {#seeing-what-happened}

当某个目标无法闭合时，证明器会给出自我解释：

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

追踪输出会列出所使用的策略、面对的目标、引理如何被实例化，以及——在合一（unification）失败时——失败两端的具体形式。关于这一机制所属的更广泛规范，请参阅**[证明诚实性](/zh/docs/verification/proof-honesty)**。

## 反射边界 {#current-boundary}

反射是**非递归**的：函数体中调用自身的函数不会被展开，也不存在受 `decreases` 检查的递归编码。因此，针对递归数据结构（如树平衡性、链表有序性）的结构化谓词，应声明为协议方法或记录字段，并通过它们的投影来进行推理，而不是直接展开。

非常量迭代次数的循环、带守卫的 match 分支、复合赋值、对字段或索引的写入，以及窄化整数转换同样处于展开片段之外。当谓词需要这些特性时，请保持函数不被反射（或通过 `pure` 保持不透明），而在使用它的函数或定理上通过显式的 `requires` / `ensures` 契约陈述它所保证的事实。

## 相关文档 {#related}

- **[渐进式验证](/zh/docs/verification/gradual-verification)** ——
  十三种验证策略，以及 SMT 层在验证阶梯中的位置。
- **[SMT 路由](/zh/docs/verification/smt-routing)** —— 验证路由如何分派验证义务，以及背后的原因。
- **[证明诚实性](/zh/docs/verification/proof-honesty)** —— 裁决允许声明什么结论，以及必须如何说明其来源。
