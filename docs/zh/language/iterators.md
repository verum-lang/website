---
title: 迭代器
description: Iterator 协议、惰性适配器、终结器，以及决定闭包参数需要多少个星号的引用规则。
locale: "zh"
canonicalId: "language/iterators"
canonicalSha256: "25e2ddc420b9b2d3"
slug: "/zh/docs/language/iterators"
---

# 迭代器 {#iterators}

任何实现 `next` 方法的类型都是迭代器：

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

本页其余的所有内容——三十多个适配器、二十个终结器、`for` 循环以及推导式——都建立在这唯一一个方法之上。只要类型实现了它，就能通过协议的默认方法免费获得整套操作界面。

## 获取迭代器 {#getting-one}

集合上的 `iter()` 会生成一个**借用**元素的迭代器：

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // 产出 &Int —— xs 保持原样
```

这一点比乍看起来更重要；如果某个闭包总是无法通过类型检查，请阅读下文的[引用与星号数量](#references-and-how-many-stars)一节。

## 惰性适配器与及早求值方法 {#lazy-adapters-vs-eager-methods}

Verum 同时提供这两种方式，二者的差异直接体现在类型中：

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter —— 尚未进行任何计算
let b = xs.map(|x| x + 1);          // List<Int>   —— 已计算并分配新列表
```

`xs.iter().map(f)` 只会构造一个保存源迭代器和闭包的小型记录，不会触碰任何元素。而 `xs.map(f)` 会立刻遍历列表并返回一个新列表。

需要链式调用时请选用惰性形式——它会将整条链融合为单次遍历，中间不产生任何额外分配：

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // 单次遍历，无中间 List
```

当你直接想要容器本身且没有需要融合的链式操作时，选用及早求值形式。`xs.map(f)` 语义明确且省去了适配器。

在**终结器（terminator）**索要值之前，迭代链不会执行任何操作。`count`、`sum`、`fold`、`collect`、`any`、`for` 会驱动整条链。没有终结器时，迭代链只是静静躺在变量里的一个值。

## 引用与星号数量 {#references-and-how-many-stars}

`iter()` 产出 `&T`，因此对于 `List<Int>`，`Self.Item` 是 `&Int`。由此衍生出两条规则，合起来就能解释你写的每一个 `*`：

**算术运算可以穿透引用。** 接收 `Self.Item` 的闭包拿到的是 `&Int`，而算术运算会自动读取其值：

```verum
xs.iter().map(|x| x + 1)      // x 为 &Int；x + 1 结果为 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**谓词接收的是元素本身的引用**，多了一层间接性。`filter`、`any`、`all`、`find` 和 `position` 的签名均为 `fn(&Self.Item) -> Bool`，因此其参数类型为 `&&Int`，做比较时需要两个星号：

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | 不是 `*n`，也不是 `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

需要记住的规则是：**变换闭包接收元素本身，谓词闭包接收元素的引用。** 如果比较表达式报错，就加一个星号；如果依然报错，说明你处于变换闭包这一侧，应该去掉一个星号。

在需要值的地方总是允许显式写出 `*`；当表达式较密集时，显式写出反而更清晰：

```verum
xs.iter().map(|x| *x * *x)    // 与 |x| x * x 等价，更易阅读
```

**打印操作同样可以穿透引用。** 从 `match` 中取出元素会绑定一个 `&Int`，无论是 f-字符串还是显式 `*` 读取的都是其底层的值而非地址：

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

对于记录元素也是如此：在绑定的 `&Point` 上访问 `p.x` 会直接读取字段，无需星号。

## 适配器 {#adapters}

每个适配器都会返回一个新的惰性迭代器。以下所有适配器都可以彼此组合，并与任意终结器搭配使用。

| 适配器 | 产出内容 |
|---|---|
| `map(f)` | 对每个元素应用 `f` 后的结果 |
| `filter(p)` | 满足 `p` 的元素——`p` 接收 `&Item` |
| `filter_map(f)` | `f` 返回 `Some` 的元素 |
| `take(n)` | 前 `n` 个元素 |
| `skip(n)` | 跳过前 `n` 个后的其余元素 |
| `take_while(p)` | 直到 `p` 首次失败前的所有元素 |
| `skip_while(p)` | 从 `p` 首次失败起的所有元素 |
| `step_by(n)` | 每隔 `n` 个取一个元素 |
| `enumerate()` | `(index, item)` 二元组 |
| `zip(other)` | 配对元素，在较短一侧耗尽时停止 |
| `chain(other)` | 先遍历当前迭代器，再遍历另一个 |
| `rev()` | 从后向前遍历——需要 `DoubleEndedIterator` |
| `peekable()` | 增加 `peek()`，可窥视下一个元素而不消费 |
| `inspect(f)` | 原样产出元素，同时对每个元素调用 `f` |
| `dedup()` | 折叠连续重复后的元素 |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // 两者长度的较小值
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## 终结器 {#terminators}

每个终结器都会消费迭代器并生成一个结果值。

| 终结器 | 返回值 |
|---|---|
| `count()` | 元素总数 |
| `sum()` / `product()` | 总和 / 总乘积 |
| `fold(init, f)` | 用 `f` 对元素执行左折叠 |
| `reduce(f)` | 类似 `fold`，以第一个元素作为初始值——返回 `Maybe` |
| `collect()` | 一个容器；为绑定标注类型，或写为 `collect<List<Int>>()` |
| `any(p)` / `all(p)` | `Bool`，支持短路求值 |
| `find(p)` / `position(p)` | 首个匹配项 / 其索引——返回 `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | 两个容器——先是满足 `p` 的元素，然后是其余元素 |
| `for_each(f)` | 无返回值；对每个元素调用 `f` |

`collect` 需要知道要构建哪种容器。既可以为绑定标注类型，也可以在调用处直接指明：

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` 遵循同样的规则——它的两个结果容器由绑定的类型标注指定：

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## `for` 循环 {#for-loops}

`for` 循环按声明的 `Item` 类型绑定每个元素。对于集合而言，`IntoIterator.IntoIter` 指定了产出这些元素的迭代器。在泛型代码中，调用方必须满足所选实现上的约束。例如，遍历 `BTreeMapIter<K, V>` 需要 `K: Ord` 约束，并产出 `(&K, &V)`。

遍历共享切片 `&[T]` 会产出指向原始存储的 `&T`。遍历 `&mut [T]` 则通过 `&mut T` 提供对每个槽位的写入权限。提前退出循环会将每个元素保留在其所有者中。如果槽位本身持有一个引用，共享遍历会以 `&&T` 借用该槽位。

对于整数列表，迭代器支持直接对元素进行算术运算。

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## 编写自定义迭代器 {#writing-your-own}

只需实现 `next`，其余操作界面便随之可用：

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

如果一个类型还支持从尾部反向遍历，可以实现 `DoubleEndedIterator`（它 `extends Iterator` 并新增 `next_back`）。这正是 `rev()` 所要求的协议。

## 当前限制 {#current-limitation}

在适配器**之后**调用 `rev()` 目前无法保留适配器的变换逻辑：

```verum
xs.iter().map(|x| x + 1).rev()   // 产出 17, 15, 10 —— map 变换丢失
```

在未经过适配器的迭代器上直接调用 `rev()` 则是正确的：

```verum
xs.iter().rev().collect<List<Int>>()          // [17, 15, 10]
```

任何用户编写的 `DoubleEndedIterator` 若在 `next_back` 中把方法链式调用直接接在内层迭代器的 `next_back()` 之后，也会遇到同样的问题。将中间结果绑定到带类型标注的局部变量是一个可靠的变通方案：

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```
