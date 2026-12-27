---
sidebar_position: 24
title: 迭代器
description: "Iterator 协议、惰性适配器、终止器，以及决定闭包参数需要多少个星号的引用规则。"
locale: "zh"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/zh/docs/language/iterators"
---

# 迭代器 {#iterators}

只要一个类型响应 `next`，它就是迭代器：

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

本页其余所有内容 —— 适配器、终止器、`for` 循环、推导式 —— 都建立在这一个方法之上。只要类型实现了 `next`，就会通过协议的默认方法自动获得整套 API。

## 快速开始 {#quick-start}

使用 `while let` 驱动返回 `Maybe` 的有状态步进器，并同时对 `&List<Int>` 执行借用 `for` 循环：

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## 获取迭代器 {#getting-one}

集合上的 `iter()` 会生成一个**借用**元素的迭代器：

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

这一点比表面上更重要；如果闭包在类型检查时报错，首先应阅读下方的[引用规则](#references-and-how-many-stars)。

## 惰性适配器与急切方法 {#lazy-adapters-vs-eager-methods}

Verum 同时提供这两种形式，差别直接体现在类型上：

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` 只构建一个保存源迭代器与闭包的小记录，不会触碰任何元素。`xs.map(f)` 则立即遍历列表并返回一个新列表。

需要链式组合时请选择惰性形式 —— 它将整条流水线融合为单次遍历，中间不产生额外分配：

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

若直接想要容器本身且没有可融合的链路，请选择急切形式。`xs.map(f)` 语义明确且省去适配器包装。

在**终止器**请求结果之前，整条链不会执行任何计算。`count`、`sum`、`fold`、`collect`、`any`、`for` 等操作才会驱动它；没有终止器时，链路只是存放在变量里的一个值。

## 引用以及需要多少个星号 {#references-and-how-many-stars}

`iter()` 产出 `&T`，因此对于 `List<Int>`，`Self.Item` 是 `&Int`。由此推导出两条规则，它们共同解释了你要写的每一个 `*`：

**算术运算会自动穿透引用。** 接收 `Self.Item` 的闭包拿到的是 `&Int`，算术运算直接读取其值：

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**谓词接收的是元素的引用**，即再深一层引用。`filter`、`any`、`all`、`find` 和 `position` 的声明都是 `fn(&Self.Item) -> Bool`。直接在 `xs.iter()` 上调用时，`Self.Item` 为 `&Int`，因此闭包参数是 `&&Int`，比较时需要两个星号（而在 `.map(|x| x + 1)` 之后，`Self.Item` 变成了拥有所有权的 `Int`，所以 `.filter(|x| *x > 12)` 只需要一个星号）：

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | 不是 `*n`，也不是 `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

记住这条口诀：**变换闭包接收元素本身，谓词闭包接收元素的引用。** 如果比较报错，就加一个星号；如果依然报错，说明你在变换一侧，应减掉一个。

在需要值的地方总是允许显式写出 `*`，表达式较密集时写出来更易读：

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**打印同样会穿透引用。** 从 `match` 中取出元素时绑定的是 `&Int`，无论是 f-string 还是显式 `*` 都会读取其值而非底层地址：

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

记录类型元素同理：在绑定的 `&Point` 上访问 `p.x` 会直接读取字段，无需星号。

## 适配器 {#adapters}

每个适配器都会返回一个新的惰性迭代器，彼此之间以及与任意终止器皆可自由组合。

| 适配器 | 产出内容 |
|---|---|
| `map(f)` | 对每个元素应用 `f` 后的结果 |
| `filter(p)` | 满足 `p` 的元素 —— `p` 接收 `&Item` |
| `filter_map(f)` | `f` 返回 `Maybe.Some` 的元素 |
| `flat_map(f)` / `flatten()` | 将每个元素映射为迭代器并展平 |
| `take(n)` | 前 `n` 个元素 |
| `skip(n)` | 跳过前 `n` 个后的所有元素 |
| `take_while(p)` | 直到 `p` 首次失败之前的元素 |
| `skip_while(p)` | 从 `p` 首次失败起的所有元素 |
| `step_by(n)` | 每隔 `n` 个取一个元素 |
| `enumerate()` | `(index, item)` 二元组 |
| `zip(other)` | 逐对组合，在较短一方结束时停止 |
| `chain(other)` | 先迭代自身，再迭代 `other` |
| `rev()` | 从后向前迭代 —— 需要 `DoubleEndedIterator` |
| `peekable()` | 添加 `peek()` / `peek_mut()`，查看下一元素而不消费 |
| `inspect(f)` | 原样传递元素，同时对每个元素调用 `f` |
| `dedup()` | 折叠连续重复项后的元素 |
| `copied()` / `cloned()` | 从 `&T` 迭代器中产出拥有所有权的值 |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## 终止器 {#terminators}

每个终止器都会消费迭代器并产出一个结果值。

| 终止器 | 返回值 |
|---|---|
| `count()` | 元素个数（`Int`） |
| `sum()` / `product()` | 总和 / 乘积（`Self.Item`，无需类型参数；另提供 `sum_by(f)` / `product_by(f)`） |
| `fold(init, f)` | 使用 `f` 从左向右折叠的结果 |
| `reduce(f)` | 类似 `fold`，以首个元素为初始值 —— `Maybe<Self.Item>` |
| `collect()` | 实现了 `FromIterator<Self.Item>` 的容器 |
| `any(p)` / `all(p)` | `Bool`，支持短路求值 |
| `find(p)` / `position(p)` | 首个匹配项 / 其索引 —— `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | 两个容器 —— 满足 `p` 的元素与其余元素 |
| `for_each(f)` | 无返回值；对每个元素调用 `f` |

`collect` 需要知道目标容器类型。请为绑定加上类型注解（`let doubled: List<Int> = ...collect();`），或在 `print(...)` 这类表达式上下文中于调用处显式指定容器类型：

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` 遵循同样规则 —— 两个结果容器的类型通过绑定注解指定：

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## `for` 循环 {#for-loops}

`for` 循环会按声明的 `Item` 类型绑定每个元素。对于集合，`IntoIterator.IntoIter` 指明产出这些元素的迭代器。在泛型代码中，调用方必须满足所选实现的约束。例如，迭代 `BTreeMapIter<K, V>` 需要 `K: Ord` 并产出 `(&K, &V)`。

遍历共享切片 `&[T]` 会产出指向原始存储的 `&T`。遍历 `&mut [T]` 会通过 `&mut T` 提供对每个槽位的写访问。提前跳出循环会保留所有者中的全部元素。如果槽位本身持有引用，共享遍历会将其借用为 `&&T`。

对于整数列表，迭代器支持直接对元素执行算术运算。

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## 编写自定义迭代器 {#writing-your-own}

只需实现 `next`，其余全部接口便自动生效：

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

若类型还支持从尾部遍历，可实现 `DoubleEndedIterator`（它通过 `extends Iterator` 扩展了 `Iterator` 并添加 `next_back`）。这正是 `rev()` 所要求的协议。

## 当前限制 {#current-limitation}

在适配器**之后**调用 `rev()` 目前不会保留该适配器的变换：

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

对未适配的迭代器调用 `rev()`（或在 `map` **之前**调用 `rev()`）则表现正常：

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

同样的情况也影响任意自定义的 `DoubleEndedIterator`，只要其 `next_back` 直接在内部迭代器的 `next_back()` 上链式调用方法。将中间结果绑定到带类型注解的局部变量是可靠的规避方案：

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## 另请参阅 {#see-also}

- **[推导式](/zh/docs/language/comprehensions)** —— `[expr for x in xs if cond]`、`map{...}`、`set{...}` 与 `gen{...}`。
- **[生成器函数](/zh/docs/language/functions#generator-functions)** —— 使用 `yield` 的 `fn*` 与 `async fn*`。
- **[`core.collections`](/zh/docs/stdlib/collections)** —— `List`、`Deque`、`Map`、`Set` 及集合迭代器方法。
