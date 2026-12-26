---
sidebar_position: 29
title: 余模式与余归纳
description: 通过观测定义无限数据结构——`cofix`、余模式函数体与生产性。
locale: "zh"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/zh/docs/language/copatterns"
---

# 余模式与余归纳 {#copatterns-coinduction}

Verum 中的大多数数据都是**归纳（inductive）**的：由构造器构建，通过模式匹配消费。列表是 `Nil | Cons(head, tail)`；你自底向上构建它们，自顶向下解构它们。

余归纳（coinductive）数据恰好相反：**由观测（observation）构建，按步按需消费，并且可以是无限的**。`Stream<Int>` 并不是一个有限的整数列表——它是一个承诺，对于任意自然数 *n*，都能回答“第 n 个元素是什么？”。

Verum 为此提供的语法是带**余模式函数体（copattern body）**的 `cofix` 函数修饰符。

## 基本形式 {#the-basic-shape}

作为对比，先看归纳定义：

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

余归纳定义——通过 `.head` 和 `.tail` 两个观测来定义 `Stream<T>`：

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

每个分支回答一个观测。整个值就是一个*观测函数*：询问 `.head` 得到 `n`；询问 `.tail` 得到后续流。

由此产生的流是惰性的——在触发观测之前不会发生任何计算。`nats_from(0).tail().tail().head()` 求值结果为 `2`，而无需构造无限列表。

## 语法 {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

余模式函数体*仅*对标有 `cofix` 的函数有效。每个分支将一个**观测**（指向某个协议方法的 `.name`）与该观测被触发时要返回的表达式配对。

## 生产性 {#productivity}

为了使 `cofix fn` 良定义（well-defined），每一次观测都必须**取得进展（make progress）**——在递归之前必须产出*某些东西*。生产性检查（productivity check）是结构化的：

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // 取得进展：交付 1
    .tail => ones(),            // 尾递归调用自身，但 .head 已被响应
}
```

在 `.head` 中未经过构造器守卫就直接递归的定义旨在被拒绝：

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // 无进展
    .tail => bad(),
}
```

这与归纳法的终止性检查恰好对偶：归纳要求输入缩小；余归纳要求输出增长。

:::warning{title="余模式类型推断限制"}
解析器接受带有余模式函数体的 `cofix` 函数，编译器也接入了结构化生产性检查（`check_cofix_productivity`），但针对 `copattern body` 表达式的类型推断尚不完整，会在生产性检查执行前对有生产性和无生产性的定义均报告 `Type inference for expression kind 'copattern body' requires additional context`。
:::

## 余归纳协议与类型 {#coinductive-protocols}

`cofix` 函数所实现的协议可以声明为普通协议：

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

文法还提供了专用的 `coinductive` 与 `codata` 类型定义（`coinductive_def`），用于直接通过观测来声明类型（既可以作为方法析构子，也可以作为记录字段）：

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// 记录形式写法（`codata` 为上下文标识符）：
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

任何其观测返回同一类型（或另一个余归纳类型）的协议或余归纳类型都可以作为 `cofix` 的目标类型。

## 综合示例：汉明数 {#worked-example-hamming-numbers}

汉明序列（形如 2^i · 3^j · 5^k 的数）是教科书级的余归纳定义。

:::caution{title="示意性余归纳定义"}
`merge3` 与 `map_stream` 是用户自定义的流组合子，而非 `core/` 导出项（`map_stream` 与 `take` 在下一节给出；`core.async.stream` 提供的是互不相关的异步 `Stream`）。余模式函数体同样受上述类型推断限制约束，因此请将该定义视为余模式形态的示意，而非可直接运行的代码片段。
:::

```verum
// 示意性余模式形态（依赖用户自定义的 `merge3` 与 `map_stream`，
// 且受上述余模式类型推断限制约束）。
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## 组合子：`take`、`zip`、`map_stream` {#combinators-take-zip-mapstream}

余归纳库看起来很熟悉：

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` 是普通的（归纳）函数：它从流中剥离出有限前缀。你用归纳递归来消费余归纳值，用余归纳递归来生成余归纳值——二者绝不在定义的同一侧混用。

## 互模拟证明 {#bisimulation-proofs}

要证明两个流相等需要互模拟（bisimulation）：在 `.head` 上一致，并在两个 `.tail` 观测之间存在互模拟关系。尽管验证子系统包含内部的余归纳互模拟检查（`CoinductiveChecker`），但 `bisimulation` 并非 `grammar/verum.ebnf` 中的表层策略——在 Verum 源码中编写 `proof by bisimulation` 会被证明步骤解析器拒绝。

关于路径相等以及 `cubical` 策略，请参阅 [verification/cubical-hott](/zh/docs/verification/cubical-hott)。

## `cofix` 与 `async` {#cofix-and-async}

`cofix` 可以与 `async` 组合。异步余归纳函数会产生一个观测操作执行 I/O 的 `Stream`：

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

每次观测执行一次总线读取；只要底层总线未失败，该流便是无限的。

## 与生成器（`fn*`）的关系 {#relationship-with-generators-fn}

生成器（`fn*`）是命令式的对应物。生成器使用 `yield` 逐步产出值，但它的形态是一个**函数**，在每个 yield 点将控制权交还给调用方。`cofix` 定义则是**数据**：一个按需响应观测的对象。

| 特性                              | `fn*` 生成器            | `cofix` 流             |
|-----------------------------------|------------------------|-----------------------|
| 形态                              | 带 `yield` 的命令式     | 基于观测              |
| 所需协议                          | `Iterator`             | 用户自定义            |
| 自然返回结果                      | `Iterator<T>`          | 余归纳类型            |
| 互模拟证明                        | 间接                   | 通过 `cofix` 直接进行  |
| 与 `async` 组合                   | 是                     | 是                    |

对于控制流密集的生产者使用生成器；对于数据流密集的无限值使用 `cofix`。

## 延伸阅读 {#see-also}

- **[模式](/zh/docs/language/patterns)** —— 用于**归纳**解构。
- **[函数 → 生成器](/zh/docs/language/functions#generator-functions)**。
- **[证明 DSL](/zh/docs/language/proof-dsl)** —— 结构化证明与表层策略。
- **[verification/cubical-hott](/zh/docs/verification/cubical-hott)**。