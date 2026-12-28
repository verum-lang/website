---
sidebar_position: 3
title: 运算符
description: 完整运算符表——优先级、结合性与可重载协议。
locale: "zh"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/zh/docs/reference/operators"
---

# 运算符 {#operators}

Verum 中的每一个运算符，按类别列出，附带优先级、结合性以及用于重载其行为的协议。

## 快速开始 {#quick-start}

在一个可运行示例中演练算术优先级、按位掩码、空值合并（`??`）与闭区间（`..=`）：

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## 优先级表 {#precedence-table}

从**最紧**（最先求值）到**最松**。

| 优先级 | 运算符                                                           | 结合性 | 可重载协议                |
|-------:|------------------------------------------------------------------|--------|---------------------------|
| 1      | `.field`、`.method()`、`?.`、`[idx]`、`()`、`?`、`.await`       | 左结合 | `Index`、`IndexMut`       |
| 2      | `-x`、`!x`、`~x`、`&x`、`&mut x`、`&checked x`、`&checked mut x`、`&unsafe x`、`&unsafe mut x`、`*x` | 前缀 | `Neg`、`Not`、`Deref` |
| 3      | `as`（类型转换）                                                 | 左结合 | —（编译器检查的转换）     |
| 4      | `**`（幂运算）                                                   | 右结合 | —（内置数值运算）         |
| 5      | `*`、`/`、`%`                                                    | 左结合 | `Mul`、`Div`、`Rem`       |
| 6      | `+`、`-`                                                         | 左结合 | `Add`、`Sub`              |
| 7      | `<<`、`>>`                                                       | 左结合 | `Shl`、`Shr`              |
| 8      | `&`（按位与）                                                    | 左结合 | `BitAnd`                  |
| 9      | `^`（按位异或）                                                  | 左结合 | `BitXor`                  |
| 10     | `\|`（按位或）                                                   | 左结合 | `BitOr`                   |
| 11     | `==`、`!=`、`<`、`<=`、`>`、`>=`、`in`、`is` / `is not`          | 左结合 | `Eq` / `PartialEq`、`Ord` / `PartialOrd` |
| 12     | `&&`（逻辑与）                                                   | 左结合 | 短路求值                  |
| 13     | `\|\|`（逻辑或）                                                 | 左结合 | 短路求值                  |
| 14     | `..`、`..=`（区间）                                              | 左结合 | —                         |
| 15     | `??`（空值合并）、`->` / `implies`、`=>`、`<->`（蕴含 / 双条件） | 右结合 | —                         |
| 16     | `=`、`+=`、`-=`、`*=`、`/=`、`%=`、`&=`、`\|=`、`^=`、`<<=`、`>>=` | 右结合 | `AddAssign`、`SubAssign`、…|
| 17     | `\|>`（管道）                                                    | 左结合 | —                         |

**数字越小 = 结合越紧。** `a + b * c` 解析为 `a + (b * c)`，因为 `*`（5）的结合紧于 `+`（6）。

**区间运算符比 `??` 和蕴含绑定更紧，而 `??` 与蕴含运算符共享第 15 级**：`..` / `..=` 位于左结合的第 14 级，`??`、`->` / `implies`、`=>` 与 `<->` 均共享右结合的第 15 级（`a ?? b implies c` 分组为 `a ?? (b implies c)`，`a ?? b ?? c` 分组为 `a ?? (b ?? c)`，`P implies Q implies R` 分组为 `P implies (Q implies R)`）。关键字 `iff` 仅在 `calc { ... }` 证明链中作为步进关系使用，而非通用表达式运算符。

**三个按位运算符处于三个不同优先级，而非同一级**——`&` 紧于 `^`，`^` 紧于 `|`，与 C 语言一致。因此 `a | b & c` 表示 `a | (b & c)`，而 `diff | a ^ b` 会将 `a ^ b` 累积到 `diff` 中，而不是对 `diff | a` 执行异或。

**比较运算符处于单个左结合优先级**，因此 `a == b < c` 分组为 `(a == b) < c`。链式比较会通过解析，随后被类型检查器拒绝（不能将 `Bool` 与数值进行比较）；请改写为 `a < b && b < c`。`is` 和 `in` 也位于这一优先级。

**赋值运算符会吸收整个右侧表达式**：`x = a ?? b` 等价于 `x = (a ?? b)`。只有管道 `|>`（第 17 级）比赋值更松，因此 `x = a |> f` 会分组为 `(x = a) |> f`——如果你本意是将值传入管道，请加括号：`x = (a |> f)`。

**前缀运算符的结合紧于 `as`**：`-a as Int` 是 `(-a) as Int`，而 `-2 ** 2` 是 `(-2) ** 2`。

## 可重载运算符 {#overloadable-operators}

实现下表列出的协议，即可让运算符作用于你的自定义类型。

| 运算符         | 协议                     | 方法签名                                              |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`、`~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| （`*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` 依此类推） |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

对于 `T: Neg<Output = Int>`，即使 `value` 是类型为 `T` 的记录，`-value` 也会返回 `Int`。继承的 `Neg` 约束提供相同的结果类型。`T` 上的另一独立协议可以声明其自身的 `Output`。

导入的名义类型二元运算符（`==`、`!=`、`<`、`<=`、`>`、`>=`、`-` 以及 `Ord.cmp`，包括 `Device.CPU == Device.CPU`、`GPUBackend.Metal` 等裸和类型及带参和类型构造子以及泛型变体包装器）在 Tier 0 和 Tier 1 AOT 中均通过操作数的规范声明名义所有者进行解析。其他模块中的同名类型不会劫持兄弟模块的运算符实现。

## 可调用约束 {#closure-protocols}

Verum **不**定义 Rust 风格的 `Fn` / `FnMut` / `FnOnce` 协议。相反，高阶函数直接使用函数类型语法来约束可调用对象：

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

函数类型还可以与 `async fn(...) -> ...`、`using [...]` 上下文子句以及二阶多态绑定器（`fn<R>(...) -> ...`）组合使用。

## 不可重载运算符 {#non-overloadable-operators}

这些运算符具有固定语义：

| 运算符    | 含义                                                    |
|-----------|---------------------------------------------------------|
| `&&`      | 逻辑与，短路求值（若左侧为假则跳过右侧）。              |
| `\|\|`    | 逻辑或，短路求值。                                      |
| `**`      | 幂运算（内置数值运算；右结合）。                        |
| `=`       | 赋值。                                                  |
| `..`      | 半开区间（不含上界）。                                  |
| `..=`     | 闭区间（含上界）。                                      |
| `?`       | 传播 `Result.Err` / `Maybe.None`。                      |
| `.await`  | 挂起 Future。                                           |
| `is`      | 模式测试（`value is Pattern`、`x is Type`）。           |
| `as`      | 类型转换（`x as Int`、`&x as *mut T`）。                |
| `\|>`     | 管道——`a \|> f(args)` 脱糖为 `f(a, args)`。             |
| `??`      | 空值合并——`a ?? b` = `a.unwrap_or(b)`。                 |
| `.`       | 字段 / 方法访问。                                       |
| `?.`      | 可选链——`a?.b` = `a.and_then(\|x\| x.b)`。              |
| `..`      | 剩余部分 / 记录更新（用于模式与记录表达式中）。         |
| `@`       | 模式别名绑定；`x @ Pattern` 同时绑定 `x` 并测试模式。   |
| `->`      | 函数类型 / 返回类型箭头。                               |
| `=>`      | 匹配分支箭头 / 闭包 / lambda。                          |

## 区间运算符 {#range-operators}

两个有界区间运算符都会构造一个 `core.base.iterator.Range<T>`。该值记录了迭代是否包含上界。接受 `Range<Int>` 的函数可以接收其中任意一种写法。

| 表达式     | 生成的值       |
|------------|----------------|
| `1..4`     | 1, 2, 3        |
| `1..=4`    | 1, 2, 3, 4     |
| `2..2`     | 空             |

在切片索引中可以省略任一边界。例如，`&bytes[1..]` 借用从偏移 1 开始的后缀，而 `&bytes[0..=1]` 借用前两个字节。迭代区间需要为其元素类型实现迭代器。

## 一元引用运算符 {#unary-reference-operators}

```verum
&x              // Tier 0 托管引用（CBGR（基于能力与代际的引用）目标 < 15 ns）
&checked x      // Tier 1 编译器证明安全（0 ns）
&unsafe x       // Tier 2 程序员证明安全（0 ns），需要 `unsafe` 块
&mut x          // 可变引用
&checked mut x
&unsafe mut x
*x              // 解引用——对 &T/&checked T 安全；对 &unsafe T 和裸指针不安全
```

请参阅 [language/references](/zh/docs/language/references)。

## 复合赋值 {#compound-assignment}

`a += b` 是 `a = a + b` 的语法糖，但在实现时编译器会调用 `AddAssign` 协议，从而避免临时拷贝：

```verum
let mut total = 10;
total += 4;                     // 脱糖为 total.add_assign(4)

let mut label = "hello";
label += " world";              // Text 实现了 AddAssign<Text>
```

每个二元算术/按位运算符都有对应的 `*Assign` 协议。

## `is` 运算符 {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // 模式测试，绑定 x
while result is Pending()    { poll(); }             // 循环条件
if x is not None             { use(x); }             // 取反
```

`is` 与 `==`/`<`/`>` 具有相同的优先级（第 11 级）。它是一个模式**测试**；该模式引入的绑定在可访问的作用域内向外延伸至测试表达式之外。

:::note{title="is 不接受守卫条件，且类型测试属于模式"}

**模式后接守卫条件会导致解析错误。** 语言不支持 `is P if cond`；带守卫条件的模式测试必须改写为带守卫分支的 `match`。

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**类型测试是一个模式（PATTERN），而非表达式。** `let flag = value is Int;` 会被拒绝——"Pattern 'Int' is not a defined constant"——因为文法将 `x is Type` 归入模式之下。它在模式位置可以正常工作：

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

类型测试会将值的运行时类型与声明类型进行比较，而不是将类型名称字符串索引与变体标签进行比较。

请参阅 [language/patterns](/zh/docs/language/patterns) 与 [language/active-patterns](/zh/docs/language/active-patterns)。

:::

## `as` 运算符 {#the-as-operator}

`as` 在兼容的原语类型、数值类型、字符类型、布尔类型、指针类型、引用类型和协议对象类型之间执行**编译器检查的转换**：

```verum
let n: Int = 3.7 as Int;        // 向零截断为 3（伴随截断警告）
let code: Int = 'A' as Int;     // Unicode 标量值（65）
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **不会**分派给 `From` / `Into` 协议，也不能解析 `Text`（编写 `"42" as Int` 属于类型错误）。若要解析文本，请使用 `Text.parse_int()` 或 `FromStr.from_str`（例如 `"42".parse_int()` 或 `Int.from_str(&"42")`）。对于用户自定义类型转换，请调用 `From.from(...)`、`.into()`、`TryFrom.try_from(...)` 或 `.try_into()`。

## 管道 `|>` 与方法管道 `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// 等价于：
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

对于普通函数：

```verum
value |> transform(extra_arg)
// 脱糖为：
transform(value, extra_arg)
```

方法管道形式（`|> .method(args)`）是用于可链式调用管道的文法级语法糖；请参阅 [language/syntax](/zh/docs/language/syntax)。

## 可选链 `?.` {#optional-chaining}

*等价于：*

| | |
|---|---|
| `user?.address?.city?.name` | 若任一步骤为 None 则返回 `Maybe.None` |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

每个 `?.method()` 都会在遇到 `Maybe.None` 时短路；结果类型为 `Maybe<Final>`。

## 空值合并 `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred 和 default 为 Maybe<Text>；"anonymous" 为最终兜底值
```

若 `a.is_some()` 为真，则 `a ?? b` 返回 `a.unwrap()`，否则返回 `b`。右结合链式求值（`a ?? b ?? c` 分组为 `a ?? (b ?? c)`）。

## 错误传播 `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // 传播 IoError → Error
    let cfg  = parse(&text)?;                        // 传播 ParseError → Error
    Result.Ok(cfg)
}
```

`?` 是后缀运算符。对于 `Result.Ok(v)` 它求值为 `v`；对于 `Result.Err(e)` 它提前返回 `Result.Err(From.from(e))`，通过 `From` 转换内部错误类型。

同样适用于 `Maybe`：

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // 传播 None
    Maybe.Some(*head * 2)
}
```

## 优先级示例 {#precedence-examples}

```verum
a + b * c == b * c + a          // 解析为： ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // 解析为： let v = (x ?? y) |> .foo();
a && b || c                     // 解析为： ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // 解析为： match (x is Some(v) && v > 0)
-x.y                             // 解析为： -(x.y)
```

对于看起来有歧义的代码，请加上括号。

## 另请参阅 {#see-also}

- **[语法](/zh/docs/language/syntax)** — 运算符如何融入文法。
- **[协议](/zh/docs/language/protocols)** — `Add`、`Ord`、`Display` 等。
- **[模式](/zh/docs/language/patterns)** — `is` 模式测试。
- **[错误处理](/zh/docs/language/error-handling)** — 上下文中的 `?`。
- **[引用](/zh/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`。
