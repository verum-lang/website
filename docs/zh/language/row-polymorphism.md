---
sidebar_position: 10
title: "行多态"
description: "开放记录类型目前已支持解析；本文说明其实际检查范围以及尚未实现的部分。"
locale: "zh"
canonicalId: "language/row-polymorphism"
canonicalSha256: "d0fee0e172cf0d72"
slug: "/zh/docs/language/row-polymorphism"
---

# 行多态 {#row-polymorphism}

> **要点概览：** `{ x: Int | r }` 这一**类型**——意为“至少包含 `x: Int`，其中 `r` 代表其余字段”——属于语法的一部分，目前已可解析。但它**尚未**施加任何约束：在需要 `x` 的位置传入不含 `x` 的记录也会被接受。设计中表达式层的另一半（匿名记录字面量、竖线展开语法 `pipe-splat`、缺省谓词 `lacks predicates`）则完全尚未实现。

:::warning{title="状态——基于实测，而非规划"}
本页末尾表格中的每一行均使用 `verum check` 实测得到，每个探针与其对照组仅相差一个值。本页此前标注为 **Stable**（稳定）的三项特性实际上无法工作。在基于该特性构建代码之前，请先阅读状态表。
:::

## 核心理念 {#the-idea}

闭合记录类型 `{ x: Int, y: Int }` 精确指明了两个字段。**开放**记录类型 `{ x: Int | r }` 则旨在表达“至少包含 `x: Int`；`r` 捕获其余所有字段”，从而使一个函数能够服务于所有包含其实际读取字段的记录：

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

以上是设计目标。下文将说明当前实现的实际进展。

## 已支持解析并可工作的特性 {#what-parses-and-works}

**签名中的开放记录类型。** `grammar/verum.ebnf:1403` 给出了如下产生式：

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

因此 `{ x: Float, y: Float | r }` 在任何类型位置都符合语法，解析器会将其构建为（`TypeKind::Record { fields, row_var }`）。以此方式声明的函数可以通过编译，向其传入 `Point` 也会被接受。

请注意，该语法仅允许**一个**行变量，而不允许列表：`{ x: Int | r, s }` 不属于本语言的合法语法。

**使用逗号写法的记录更新。** 函数式记录更新已经存在——`field_inits` 以可选的 `'..' , expression` 结尾：

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // 正常：b 来自 base
```

该写法要求前面带有**具名类型**，并在 `..` 之前使用**逗号**。

## 尚未工作的特性 {#what-does-not-work-yet}

**开放记录类型不施加任何约束。** 以下两个调用都会被接受：

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // 被接受 —— 正确
dist(Only { z: 1.0 });            // 同样被接受 —— 应当被拒绝
```

第二个调用传入了一个既没有 `x` 也没有 `y` 的记录。行类型目前只是没有任何检查的语法，因此它仅记录设计意图，而非强制约束。

**不存在匿名记录字面量。** `record_expr = path , '{' , field_inits , '}'` 要求具有具名类型，因此：

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

其中的花括号会被解析为**代码块**，而 `a` 会被解析为表达式。

**竖线展开不是更新语法——而且它会静默地表示另一种含义。** 本页过去曾展示过 `{ c: 3 | ..base }`。在前面加上具名类型后它可以解析，但会被解析为 `3` 与*区间* `..base` 的*按位或*：

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

请改用上文所示的逗号写法。

**缺省谓词（lacks predicates）会导致解析错误。** `where r # y`——本页曾描述为贯穿类型推导的约束——既不在语法中，也不被解析器支持：

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

因此，本页曾引用的错误消息（``row `r` must lack field `x` ``）实际上是编译器无法产生的。

## 状态 {#status}

| 特性 | 状态 | 实测结果 |
|---|---|---|
| 开放记录类型解析（`{ x: T \| r }`） | **可用** | 在签名中可被接受 |
| 开放记录类型*检查* | **未实现** | 缺少具名字段的记录仍被接受 |
| 记录更新 `P { a: 5, ..base }` | **可用** | 0 个错误 |
| 匿名记录字面量 `{ a: 1 }` | **未实现** | E100 —— 被解析为代码块 |
| 竖线展开 `{ a: 5 \| ..base }` | **未实现** | 被解析为与区间的按位或 |
| 缺省谓词 `where r # y` | **未实现** | E032 解析错误 |
| 双行变量 `{ x: T \| r, s }` | **不在语法中** | 仅支持单个行变量 |
| 基于行的协议分发 | **未实现** | — |

## 另请参阅 {#see-also}

- [类型](./types.md) —— 记录及其闭合形式。
- [泛型](./generics.md) —— 类型参数。
- [语法参考 —— 类型](../reference/grammar-ebnf.md#2-7-types) —— 规范的 `record_type` 产生式，这是此处的权威依据。
