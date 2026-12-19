---
sidebar_position: 2
title: 精化反射
description: "纯函数成为 SMT 定义，使精化类型与定理能够使用你的程序既有的词汇进行表达。"
locale: "zh"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "7f76ea8b58aa56e3"
slug: "/zh/docs/verification/refinement-reflection"
---

# 精化反射 {#refinement-reflection}

精化谓词和定理目标可以调用你自己编写的函数——但只有当函数被**反射（reflected）**进 SMT 逻辑后，求解器才知道该调用*意味着什么*。反射正是 Verum 用程序已经定义的谓词来扩展精化词汇表的方式。

本页说明哪些函数会被反射、被反射的函数会转化为什么，以及当前的边界位于何处。

## 问题所在 {#the-problem}

精化语言是有意设计成可判定的：算术、布尔逻辑、比较运算。正因如此，`self.len() > 0` 才不需要任何复杂技巧。

但现实中的不变式需要领域谓词：一个见证项是否完整？一棵树是否平衡？某个配置是否满足其层级条件？这些概念由你定义；除非明确告知，否则求解器对它们一无所知。

*如何*告知至关重要。未反射的 `p(w)` 进入求解器时只是一个不透明的应用，没有任何定义公理：提及它的目标既非真也非假，而是无约束的——这会表现为：即便事实已原样作为假设存在，目标依然无法得证。

## 哪些函数会被反射 {#what-gets-reflected}

反射是自动的——不需要编写任何属性标记。模块中的每个函数都会提交给反射器，当且仅当它满足以下全部条件时才会被接纳：

- **纯函数（Pure）** —— 不声明任何上下文（`using [...]` 会使函数丧失资格；其结果可能依赖注入的状态）。
- **直线型（Straight-line）** —— 函数体是单个表达式，或是由 `let` 绑定和早返回守卫（early-return guards）构成、并以尾部表达式结束的代码块。任何其他结构——循环、带载荷模式的 `match`、可变状态修改——都会使整个函数被拒绝反射，而不会只反射其中一部分。
- **参数化（Parameterised）** —— 零元函数（nullary functions）是常量，不值得作为定义进行展开。
- **可表达（Expressible）** —— 函数体能够翻译到下文所述的 SMT 片段中。

未能满足上述任一条件的函数只会不被反射：它保持为未解释符号（uninterpreted symbol）。永远不会发出错误的公理——翻译器宁可拒绝，也绝不近似。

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
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| 零元变体上的 `match k { K.A => …, K.B => … }` | 由 `(= k path_K.A)` 守卫的自右向左 `ite` 链 |
| 绑定载荷的 `match r { K.A(x) => … }` | 由 `(Verum!is!K!A r)` 守卫，且 `x` 绑定为 `(Verum!payload!K!A!0 r)` |
| `let x = e; …` | 代入后续表达式 |
| `if c { return t; } rest` | `(ite c t rest)` |
| `w.field` | `(Verum!proj!W!field w)` |
| `p.method(args)`，包括链式调用 | `(Verum!method!P!method p args…)` |

携带载荷的构造子不是常量，因此其分支不能直接与常量做相等测试。它会获得一个**判别式（discriminant）**——作用于待匹配值的谓词——并且每个载荷位置会获得一个**投影（projection）**，同时附带三条事实：必有某个构造子成立、任意两个构造子不同时成立，以及零元构造子的判别式严格等价于与其常量相等。最后这条事实使混合两种分支的 `match` 能够自洽。

上述记录与方法行正是让**记录见证项**或**协议接收者**上的谓词能够被反射的关键。两者都会降级为接收者 sort 上的未解释投影符号：求解器不会获知字段的*具体值*，只知道同一个接收者总是投影到同一个值——而这正是基于字段合取的函数体与同一接收者的假设能够对接所需的全部信息。

任何其他写法——循环、带守卫的 match 分支、在代码块中不止返回一个值的 `if`、`..` 剩余模式——都会使函数保持未反射状态，而不会被错误翻译。使用 `VERUM_LOG=debug` 运行即可查看函数未通过哪道门控：

```text
reflection declined `a_guard`: body does not translate: field access
on a value whose named type is unknown to reflection: .None
```

`let` 与早返回守卫行代表对求解器随后信任的函数体所做的替换，因此它们的**顺序**属于契约的一部分：守卫只与写在它之前的绑定一起折叠，而不包含它之后的绑定，因为守卫之后的绑定只有在守卫未触发时才会被执行——而这正是该守卫所转化的 else 分支。

## Sort 映射 {#sorts}

反射后的签名必须与目标端（goal side）使用相同的 sort，否则两端会生成相互冲突的符号，求解器也会把它们视为毫不相干。因此两端翻译器均从同一权威来源获取映射：

| Verum 类型 | Sort |
|---|---|
| `Int` 及整数族 | `Int` |
| `Float` 族 | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T` | `T` 的 sort —— 引用继承其所指对象的事实 |
| 程序中声明的记录或变体类型 | `Verum!<Name>`，未解释 sort |
| 变体常量 `K.A` | `Verum!K` —— 与其参数携带相同的 sort |
| 其他所有类型，包括 `List<T>` 等泛型 | `Int` |

程序声明的类型**以其自身名称**保持不透明，绝不混同为标量。这一区分具有支撑作用：把记录类型替换成 `Int` 会把投影变成毫无意义的算术，求解器进而可能“证明”出荒谬的结论。

最后一行则是另一半对称规则。`List<Authority>` 并非验证器知晓具体形状的名称，如果为每个泛型分配一个名称，它们都会坍缩到同一个不透明 sort——因此它保持为 `Int`，这正是目标端为这类值赋予的 sort，从而保证两端一致。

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

Sort 声明会先于使用它们的函数输出，多个函数共同引用的相同声明只会输出一次。

## 闭包门控 {#the-closure-gate}

如果某个函数体引用了该代码块中从未声明的符号，求解器将拒绝**整个** SMT 代码块——即模块中的所有反射都会失效，而不仅仅是出错的那一个。因此注册表会在其调用图上做闭包运算：凡是函数体引用了既未声明也未反射之符号的条目都会被剔除，并迭代直至不动点，因为剔除一个条目可能会影响它的调用者。

每一次剔除都会被明确报告，绝不静默发生：

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

把这条警告读作“聚合函数不可反射”是错误的结论——它指出的是失败的*叶子函数*。只要让叶子函数可反射，聚合函数自然随之可反射。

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

## 当前边界 {#current-boundary}

目前的反射是**非递归**的：函数体中调用自身的函数不会被接纳，也不存在受 `decreases` 检查的递归编码。因此，针对递归数据结构（如树平衡性、链表有序性）的结构化谓词，应声明为协议方法或记录字段，并通过它们的投影来进行推理，而不是直接展开。

多语句函数体、循环以及带载荷的变体模式同样处于当前片段之外。当谓词需要这些特性时，诚实的做法是保持函数不被反射，而在使用它的定理上通过显式的 `requires` / `ensures` 陈述它所保证的事实。

## 相关文档 {#related}

- **[渐进式验证](/zh/docs/verification/gradual-verification)** ——
  十三种验证策略，以及 SMT 层在验证阶梯中的位置。
- **[SMT 路由](/zh/docs/verification/smt-routing)** —— 哪个求解器接收验证义务，以及背后的原因。
- **[证明诚实性](/zh/docs/verification/proof-honesty)** —— 裁决允许声明什么结论，以及必须如何说明其来源。
