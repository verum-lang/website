---
title: 真正实用的精化模式
description: 使用精化类型进行领域建模——常见习惯用法及其权衡。
locale: "zh"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/zh/docs/cookbook/refinements"
---

# 精化模式 {#refinement-patterns}

精化类型（refinement type）为类型附加一个谓词：该精化类型的每一个值都必须满足这个谓词。形式化验证引擎会在编译期进行检查；除非精化跨越了动态边界（如反序列化、FFI），否则不会产生任何运行时开销。

有关语法和形式化细节，请参阅 [language/refinement-types](/zh/docs/language/refinement-types)。本页提供常用配方的清单。

## 快速开始 {#quick-start}

定义有界领域类型别名（`Port`、`Percentage`）以及由类型系统直接检查的精化参数谓词：

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## 选择精化形式 {#choosing-a-refinement-form}

| 形式 | 语法 | 作用域 | 最适合 |
|---|---|---|---|
| 内联类型精化 | `Int { self > 0 }` | 单个值或类型别名 | 可复用的领域标量（`Port`、`Percentage`、`NonEmpty<T>`） |
| 整条记录 `where` | `type R is { ... } where self.head < self.capacity;` | 跨字段不变量 | 字段之间互相约束的结构体（环形缓冲区、区间） |
| 函数 `requires` | `fn f(a: Int, b: Int) where requires b != 0` | 跨参数前置条件 | 两个或多个实参之间的约束关系 |
| 函数 `ensures` | `where ensures result >= lo && result <= hi` | 对 `result` 的后置条件 | 为下游调用方保证输出满足的性质 |
| 依赖 `meta` 参数 | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | 编译期大小参数 | 无需定长数组的参数化长度/维度边界 |

## 数值边界 {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

只要验证引擎能够证明，算术运算就会保留精化约束：

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // 依然为正数；编译器会进行验证
}
```

对于不能明显保留谓词的操作，编译器会要求提供证明——通常使用 `@verify(formal)` 或一条显式的 `ensures`。

## 长度索引集合 {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // 索引安全 —— 精化类型证明了这一点
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // 除法安全 —— len > 0
}
```

### 长度索引向量 {#length-indexed-vectors}

对于静态大小的向量，请使用数组类型，而不是经过精化的列表：

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // 无需长度检查
}
```

`[Float; 3]` 是与 `List<Float>` 截然不同的类型；长度直接体现在类型本身中，而非谓词里。

## 结构不变量 {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

通过用户自定义函数（而非内置算术或有界量词）表达的谓词需要精化反射；请参阅 [verification/refinement-reflection](/zh/docs/verification/refinement-reflection)。

## 模式校验文本 {#pattern-validated-text}

对于长度与字符类不变量，可以直接使用可判定谓词精化 `Text`：

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

对于完整的正则表达式格式（如电子邮件、slug、UUID），请**不要**在精化谓词中调用 `self.matches(...)`：`Text.matches` 迭代的是字面子串的出现位置，而不是求值正则表达式，且编译期精化检查也不会消解任意的运行期正则调用。应当在系统边界使用 `core.text.regex.Regex.new` 一次性校验这些格式，并将通过校验的值包装在名义新类型（nominal newtype）中：

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

完整的边界校验模式请参阅 [cookbook/regex](/zh/docs/cookbook/regex) 和 [cookbook/validation](/zh/docs/cookbook/validation)。

## 跨参数精化 {#cross-parameter-refinements}

当一个参数约束另一个参数时：

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` 表示“`hi` 不得小于 `lo`”。返回值的精化约束则是被截断（clamp）后的结果范围。

对于复杂的跨参数约束，请使用 `requires`：

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

每个调用点上的验证义务为 `0 <= start && 0 <= len && start + len <= s.len()`；只要无法满足其中任何一条子句，编译就会拒绝该调用。

## 记录级不变量 {#record-level-invariants}

记录类型上的精化约束用于限制整个值，将多个字段关联在一起：

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

末尾的 `where` 是整条记录的谓词：“只要 `balance` 非零，就必须记录有 `last_activity` 时间戳”——这种跨多个字段的不变量只能通过这种方式表达。

### 元组精化 {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // 由精化保证非负
}
```

## 跨越操作保持的不变量 {#invariants-that-survive-operations}

在可变函数上使用 `ensures` 子句来保持精化约束：

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

形式化验证引擎会消解这些后置条件：在 `partition_point` 处插入元素会保持有序性，且长度增加 1。

### 只读观察 {#read-only-observation}

仅对精化值进行*观察*的方法是零代价的：

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // 最后一个元素即为最大值（有序）
    }
}
```

## 函数结果上的精化 {#refinement-on-function-results}

为返回类型标注精化约束：

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

`Bool` 返回值上的 `{ self implies u.email.is_some() }` 精化表示：“如果结果为 true，则 `u.email.is_some()` 成立。”这非常适合用于*精化谓词*——同时返回一个布尔标志和一条不变量。

## 使用验证引擎已经理解的精化 {#using-refinements-the-engine-already-understands}

有时谓词本身直接落在内置的可判定理论范围内——算术、位运算、索引、有界量词——完全不需要反射：

```verum
type NonNegative is Float { self >= 0.0 };               // 可判定算术
type Bounded     is Int   { 0 <= self && self <= 100 };  // 可判定算术
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // 位运算
```

自定义的结构辅助函数需要反射——请按符合条件的写法编写辅助函数（纯函数、单个表达式）：

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

请参阅 [verification/refinement-reflection](/zh/docs/verification/refinement-reflection)。

## 转换与强制转型 {#conversion-and-coercion}

精化类型是其基类型的**子类型**。从精化类型向基类型的放宽（widening）是自动进行的：

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // 自动放宽
}
```

要收窄类型（`Int` → `Positive<Int>`），你必须证明该谓词：

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // 分支条件证明 self > 0
    else     { Maybe.None }
}
```

`if x > 0` 分支为验证引擎提供了证明 `x` 满足 `self > 0` 所需的事实。请注意，精化检查会强制应用于参数、返回值、字段、`let` 绑定、变体载荷以及具名精化类型——而不会应用于直接放在泛型类型实参中的裸内联谓词（例如 `Result<Int { self >= 0 }, E>`）。请将精化约束放在具名领域类型上，或直接放在返回类型上。

## 常见陷阱 {#pitfalls}

### 过度约束代价高昂 {#overconstraining-is-expensive}

一个接受 `NonEmpty<T>` 的函数会要求每个调用者在编译期证明该列表非空。请只为真正关键的核心不变量保留精化类型。

在以下情况优先使用精化类型：
- 该不变量是安全性的前置条件（如索引、除法）。
- 该不变量对正确性至关重要（如余额 ≥ 0）。
- 类型边界正是该不变量发挥作用的位置。

在以下情况避免使用精化类型：
- 该不变量只是机会性的（如性能优化提示）。
- 该不变量在局部容易证明，但在全局难以证明。
- 运行时检查成本几乎可以忽略（`if` + 提前返回）。

### 非单调精化 {#non-monotone-refinements}

只有在新增元素 `>=` 最后一个元素时，`.push` 才能保持 `Sorted<T>`。如果你需要频繁插入任意元素，请使用 `List<T>`，并在需要有序性时再通过 `.sort()` 转换。

### 可变共享状态上的精化 {#refinements-on-mutable-shared-state}

`&mut T` 上的精化会在跨观察点之间追踪不变量，但持有精化类型 `T` 的 `Shared<Mutex<T>>` 只会在锁边界上强制执行该不变量——在通过 `lock()` 获取锁守卫与 `drop(guard)` 之间，中间修改可能会使内部值暂时偏离规格。请将精化设计为在**释放点**成立，而非在修改中途成立。

### 编译期开销 {#cost-at-compile-time}

复杂的精化会增加验证耗时。如果编译时间增长，请为热点位置标注 `@verify(fast)`，或在非关键路径上使用 `@verify(runtime)`。

## 另请参阅 {#see-also}

- **[language/refinement-types](/zh/docs/language/refinement-types)** ——
  语法参考。
- **[verification/refinement-reflection](/zh/docs/verification/refinement-reflection)** ——
  哪些函数会被反射，以及它们会转换为什么。
- **[language/dependent-types](/zh/docs/language/dependent-types)** ——
  何时需要在类型中携带值。
- **[verification/smt-routing](/zh/docs/verification/smt-routing)** ——
  复杂精化如何被分派验证。
- **[tutorials/refinement-types](/zh/docs/tutorials/refinement-types)** ——
  一个完整演练示例。
- **[tutorials/verified-data-structure](/zh/docs/tutorials/verified-data-structure)** ——
  在变更操作下依然保持的精化约束。
