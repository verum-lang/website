---
sidebar_position: 26
title: 推导式
description: 统一子句语法下的列表、流、映射、集合与生成器推导式。
locale: "zh"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/zh/docs/language/comprehensions"
---

# 推导式 {#comprehensions}

Verum 提供了五种形式的推导式，它们共享完全相同的子句语法。唯一不同的是**容器**——即表达式产出的类型。

| 形式                              | 语法                                   | 结果类型            |
|-----------------------------------|----------------------------------------|---------------------|
| 列表推导式                        | `[expr for p in iter …]`               | `List<T>`           |
| 流推导式                          | `stream[expr for p in iter …]`         | `Stream<T>`         |
| 映射推导式                        | `{key: val for p in iter …}`           | `Map<K, V>`         |
| 集合推导式                        | `set{expr for p in iter …}`            | `Set<T>`            |
| 生成器表达式                      | `gen{expr for p in iter …}`            | 存在类型 `Iterator<T>`（`some I: Iterator<Item = T>`） |

共享的子句语法如下：

```text
for pattern in iterable         // 抽取元素
let pattern [: Type] = expr     // 绑定中间值
if condition                    // 过滤条件
```

在第一个 `for` 之后，可以按任意顺序串联任意数量的子句。

立即求值的列表、定长数组、映射或集合可以存储引用。每个引用都会保留其所指向存储空间的生命周期，包括当 `let` 子句为其赋予新名称时也是如此。只要调用方保持输入切片存活，函数就可以返回指向该输入切片的引用。指向局部变量或单次迭代值的引用会在其所有者离开作用域时失效。

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## 列表 —— `[expr for ... ]` {#lists-expr-for}

列表推导式采用立即求值（eager）。它的默认结果类型是 `List<T>`。当预期类型为定长数组时，单个无过滤条件的半开区间可以确定其精确长度。例如，`let sequence: [Int; 3] = [i for i in 1..4];` 会存储 1、2 和 3。当 `N` 为同一常量参数时，区间 `0..N` 同样匹配 `[T; N]`。运行时边界或过滤条件则无法确立数组长度。

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

编译器通过合一表达式类型来确定元素类型；若类型推断失败，请为目标绑定添加类型注解以消除歧义。

## 流 —— `stream[expr for ...]` {#streams-stream-expr-for}

惰性、基于拉取（pull-based）的推导式语法（也接受显式 `yield`，例如 `stream[yield n for n in source]`）。该表达式的类型检查结果为 `Stream<T>`。

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="stream[...] 推导式的当前限制"}
在当前的类型检查器中，`stream[...]` 推导式产出泛型类型 `Stream<T>`，而该类型尚未直接挂载 `StreamExt` 组合子（`take`、`collect`、`next` 等）或 `Iterator` 实现：

- 在 `stream[...]` 值上调用 `.collect()`、`.take()` 或 `.next()` 会被拒绝，报错 `error<E400>: no method named ... found for type 'Stream<Int>'`。
- 使用 `for` 遍历 `stream[...]` 值会被拒绝，报错 `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`。

如需使用带有组合子（`take`、`filter`、`map`、`chunks`、`throttle`、`collect` 等）的可用异步流，请使用 `core.async.stream` 中的构造器（`iter`、`stream_from_fn`、`stream_unfold`、`stream_repeat` 等）以及 `Stream` / `StreamExt` 协议。
:::

流推导式接受任意可迭代源或 `Stream<T>`，例如文本的行序列：

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

有关 `Stream` 与 `StreamExt` 组合子（`take`、`filter`、`map`、`chunks`、`throttle` 等），请参阅 [`stdlib/async`](/zh/docs/stdlib/async)。

## 映射 —— `{key: val for ... }` {#maps-key-val-for}

产出 `Map<K, V>`。通过值表达式后面的 `for` 关键字与映射字面量区分。

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// 键值互换：
let inverse = {v: k for (k, v) in original};
```

先对键表达式求值，再对值表达式求值；重复键遵循映射在文档中说明的行为（见 [`stdlib/collections`](/zh/docs/stdlib/collections)）。

## 集合 —— `set{expr for ... }` {#sets-set-expr-for}

前缀 `set` 用于与代码块及映射字面量区分。产出 `Set<T>`。

```verum
// `split_once` 返回 `Maybe<(Text, Text)>` —— 分隔符两侧的两半。
// 并不存在 `Text.after_at`。
//
// 子句可以是 `if <expression>`、`let <pattern> = <expression>` 或另一个
// `for`（语法规则：`comprehension_clause`）。没有 `if let`：守卫与绑定
// 必须按顺序写成两个独立子句。
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="let 子句必须是不可反驳的——它不会进行过滤"}

推导式的 `let` 子句对每一行执行一次绑定，并且必须总是匹配成功。编写诸如 `let Maybe.Some((_, domain)) = email.split_once(&"@")` 这样的可反驳限定变体模式会在编译期被拒绝，报错 `error<E429>: a qualified variant pattern cannot bind in a comprehension's 'let' clause — the clause binds once per row and must always match`。

请先用 `if` 子句过滤，再用 `let` 绑定：

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // 先用 `if` 过滤，再用 `let` 绑定匹配到的值。
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## 生成器 —— `gen{expr for ... }` {#generators-gen-expr-for}

这是最惰性的容器形式——没有实体化分配，没有流管道开销，纯粹基于迭代器协议。`gen{…}` 表达式求值为一个 `Generator<T>`；函数可以以该具体类型名返回它，也可以将其隐藏在规范的存在返回类型语法 `some I: Iterator<Item = T>` 之后（文法对于静态协议类型同样接受 `implement Protocol` 与 `impl Protocol`，而 `some` 是惯用的存在类型写法；详见[泛型 → 存在类型](/zh/docs/language/generics#existential-types)）。

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

通过迭代器协议消费生成器（或将其隐藏在 `some I: Iterator<Item = T>` 之后）：

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="gen{...} 表达式的当前限制"}
尽管 `core.async.generator.Generator<T>` 实现了 `Iterator`，但 `gen{...}` 表达式推断出的泛型类型 `Generator<T>` 在类型检查器中尚未接入 `Iterator` 的方法分派：调用 `.collect()` 或 `.next()` 会产生 `error<E400>`，用 `for` 遍历会产生 `error<E405>`。如需可运行的惰性迭代器，请使用 `core.async.generator` 中的构造器（`Generator.from_fn`、`generator_from_fn`、`generator_unfold`、`generator_range`、`generator_repeat`、`generator_successors`），或定义生成器函数（`fn*`）。
:::

有一点解析规则需要注意：直接放在可迭代位置上（`for v in gen{…}`）时，`{` 会被解析为循环体——请先将生成器绑定到 `let` 变量，或者用圆括号括起来 `(gen{…})`。这与在 `if` 条件中使用记录字面量时的消歧规则相同。

生成器表达式是无需定义具名迭代器类型即可返回迭代器的最简方式。对于带状态的迭代器——即包含 `yield` 挂起点的迭代器——请改用生成器函数（`fn*`）。请参阅**[函数中的生成器](/zh/docs/language/functions#generator-functions)**。

## 子句详解 {#clauses-in-detail}

### `for` 子句 {#for-clause}

列表推导式使用与 `for` 循环相同的迭代器与元素类型。遍历借用列表时会借出每个元素，因此表达式可以检查元素字段，同时调用方仍保留该列表的所有权。

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

多个 `for` 子句会形成嵌套（最左侧为最外层）：

```verum
[(a, b)
    for a in xs
    for b in ys]       // xs × ys 的笛卡尔积
```

### `let` 子句 {#let-clause}

绑定一个中间值——避免在主体及后续子句中重复计算：

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### `if` 子句 {#if-clause}

过滤条件。在所有先前的 `for`/`let` 子句均已进入作用域之后执行：

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // 半径为 r 的圆盘
```

## 流字面量 {#stream-literals}

除了推导式之外，流还为常见形状提供了**字面量**语法：

```verum
let fives  = stream[5, 5, 5, ...];       // 5 的无限循环
let nats   = stream[0, 1, 2, ...];       // 模式识别：0, 1, 2, 3, ...
let counts = stream[0..];                // 无限递增区间
let lazy_r = stream[0..100];             // 惰性 [0, 100)
let inc    = stream[0..=100];            // 惰性 [0, 100]
```

流字面量已被解析器接受（`stream_literal_expr`）并具有 VBC 降级实现，但独立的流字面量类型推断目前需要额外的类型上下文。如需可运行的流，请使用 `core.async.stream` 中的构造器（`iter`、`stream_once`、`stream_empty`、`stream_repeat`、`stream_repeat_n`、`stream_from_fn`、`stream_unfold`、`interval`；见 [`stdlib/async`](/zh/docs/stdlib/async)）。

## 流模式 {#stream-patterns}

流字面量与流推导式的搭档是对流前缀进行**模式匹配**：

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` 是一个捕获剩余流（仍保持惰性）的标识符。`stream[...all]` 则在不消费任何元素的情况下绑定整条流。

流模式会**惰性地**消费元素：`stream[a, b, ...rest]` 恰好拉取两个值，并将 `rest` 留待后续继续迭代。

## 脱糖形式（供好奇的读者参考） {#desugaring-for-the-curious}

推导式等价于底层迭代器协议上的嵌套调用。例如：

```verum
[f(x) for x in xs if p(x)]
```

会脱糖为：

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

对于非列表容器——`Stream`、`Map`、`Set` 以及存在类型 `some I: Iterator`——编译器会直接生成嵌套形式。不会分配任何中间 `List`。

## 何时选用哪种形式 {#when-to-choose-which}

| 如果你需要                                               | 请使用                   |
|----------------------------------------------------------|--------------------------|
| 立即得到一个内存中的集合                                 | **列表推导式**           |
| 无限输入或生成代价高昂的输入                             | **流推导式**             |
| 以计算得到的键作为索引的查找结构                         | **映射推导式**           |
| 去重                                                     | **集合推导式**           |
| 可交给其他组合子继续处理的迭代器                         | **生成器表达式**         |

## 语法 {#grammar}

摘自[语法参考](/zh/docs/reference/grammar-ebnf)：

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## 另请参阅 {#see-also}

- **[模式](/zh/docs/language/patterns)** —— `for`/`let` 子句中的解构。
- **[函数 → 生成器](/zh/docs/language/functions#generator-functions)** —— `fn*` 形式。
- **[`stdlib/async`](/zh/docs/stdlib/async)** —— `Stream` API。
- **[`stdlib/collections`](/zh/docs/stdlib/collections)** —— `List`、`Map`、`Set`。
