---
sidebar_position: 2
title: "语法"
description: "Verum 完整的词法与句法表面。"
locale: "zh"
canonicalId: "language/syntax"
canonicalSha256: "275d43e5ead39b76"
slug: "/zh/docs/language/syntax"
---

# 语法 {#syntax}

Verum 的具体语法由[语法参考](/zh/docs/reference/grammar-ebnf)定义。本页提供面向读者的导览，位于规范语法之下、各特性文档之上。

## 词法结构 {#lexical-structure}

### 关键字 {#keywords}

仅有三个**保留关键字**，不可用作标识符：

```
let   fn   is
```

其余 109 个关键字均为**上下文关键字**——它们仅在语法期望的位置作为关键字，在其他位置则是普通标识符。例如，`async` 仅在 `fn` 之前或块表达式开头才是关键字；在其他地方它是合法的变量名。

上下文关键字分类（完整列表请参阅[关键字](/zh/docs/reference/keywords)）：

| 类别                | 成员（部分）                                                         |
|---------------------|----------------------------------------------------------------------|
| **主关键字**        | `type`, `where`, `using`                                             |
| **控制流**          | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **异步**            | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **修饰符**          | `pub`, `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `default` |
| **可见性**          | `public`, `internal`, `protected`, `private`                         |
| **模块**            | `module`, `mount`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `crate`, `as`, `provide`, `ffi` |
| **契约**            | `ensures`, `requires`, `invariant`, `decreases`, `result`, `some`    |
| **证明**            | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `tactic` |
| **类型**            | `affine`, `linear`, `stream`, `tensor`, `dyn`, `checked`, `view`, `Self`, `Type`, `Level`, `universe` |
| **值**              | `true`, `false`, `null`                                              |

完整枚举属于规范性定义，位于**[关键字](/zh/docs/reference/keywords)**。

### 标识符 {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

标识符是由 Unicode 字母、数字和下划线组成的序列，并以字母或下划线开头。类型名与构造器惯例上使用 `UpperCamelCase`；函数和变量使用 `snake_case`；常量使用 `SCREAMING_SNAKE_CASE`。编译器不强制执行这些命名惯例。

### 数字字面量 {#numeric-literals}

整数与浮点字面量可以包含下划线作为数字分隔符，以及可选的类型后缀。

```verum
42             // Int（默认）
42i32          // i32
42u64          // u64
1_000_000      // 下划线分隔符
0xFF           // 十六进制
0o77           // 八进制
0b1010         // 二进制
0xDEAD_BEEF    // 带分隔符的十六进制
0xFFu8         // 带后缀的十六进制

3.14           // Float（默认，f64）
3.14f32        // f32
2.7e-3         // 科学计数法
1.5e10f64      // 显式 f64
```

整数后缀：

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

浮点数后缀：

```
f32  f64
```

### 字符串字面量 {#string-literals}

四种形式：

```verum
"hello"                           // 普通字符串，处理转义
"""raw
multiline
no \n escapes"""                  // 原始多行字符串

b"bytes only, ASCII"              // 字节串 —— 生成 &[Byte]
f"interpolated {expr}"            // 格式化字面量 —— 拼接经过检查
```

字节串字面量生成不可变的 `&[Byte]` 值。其长度包含内嵌的零字节。`\xNN` 转义编码单个字节。将绑定设为可变允许替换引用，同时保留字面量自身的只读存储。

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` 是一种**编译期去糖**，会重写为插值字符串字面量，并与 `f"…"` 共用完全相同的降级（lowering）管线。两种形式均生成 `Text` 值。

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  （格式说明符会被剥离）
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

`format` 支持的占位符形式：

| 形式         | 含义                                  |
|--------------|---------------------------------------|
| `{}`         | 匿名位置拼接                          |
| `{:spec}`    | 带说明符的匿名占位符（说明符将被丢弃） |
| `{{` / `}}`  | 转义后的字面量 `{` / `}`              |

`format(...)` 去糖**不支持**位置占位符（`{0}`）与具名占位符（`{x}`）。具名拼接请直接使用 `f"{x}"`。

参数数量规则：`{…}` 占位符的数量必须等于 `fmt` 之后提供的实参数量。数量不匹配会导致调用保持原样未展开——类型检查随后将报告 `undefined function: format`。

### `f"…"` 中的格式说明符 {#format-specifiers-in-f}

与上文会丢弃说明符的 `format(...)` 去糖不同，**f-string 字面量会实际渲染**它们。以下形式会应用于被插值的值：

| 说明符 | 效果 | 示例 → 输出 |
|-----------|--------|------------------|
| `{:?}` | 调试表示 | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | 十六进制，小写 / 大写 | `f"{255:x}"` → `ff` |
| `{:b}` | 二进制 | `f"{5:b}"` → `101` |
| `{:o}` | 八进制 | `f"{8:o}"` → `10` |
| `{:N}` | 最小宽度 `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | 补零宽度 | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | 左对齐 / 右对齐 | `f"[{42:<6}]"` → `[42    ]` |
| `{:.N}` | 浮点精度（N 位小数） | `f"{3.14159:.2}"` → `3.14` |
| `{:^N}` | 居中对齐 | `f"[{42:^6}]"` → `[  42  ]` |
| `{:+}` | 显式符号 | `f"{42:+}"` → `+42` |

数字默认右对齐；`<`/`>`/`^` 可覆盖默认对齐方式。精度与宽度可组合使用（`f"{3.14159:8.2}"` → `    3.14`）。

上述表格各行均已由格式化探针覆盖；本页此前列为“仍在接入中”的居中对齐与 `+` 标志实际上均可正常工作。

:::note{title="`{:e}` 会被接受但被忽略"}
`f"{31415.9:e}"` 会输出 `31415.9`，而不是 `3.14159e4`——该说明符会被解析后直接丢弃，而非报错拒绝，因此请求科学计数法的程序会在没有任何诊断的情况下得到普通记法。`LowerExp` / `UpperExp` 协议虽然存在于 `core/text/format.vr` 中，但没有任何路径路由到它们。

这在普通表示不可用时影响尤为明显：`Float.max` 会打印出 309 位十进制数字。
:::

原始多行字符串的**唯一**双写引号规则：

```verum
r1 = """content with " inside""";        // 正常 —— 单个引号没问题
r2 = """""value""""";                    // 内部的 """：双写为 """"
```

三引号内容是原始文本（`\n`、`\t`、`\x00` 均为字面字符），但 `${...}` 插值除外，它会始终进行插值。

### 标签字面量 {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

标签字面量在**编译期按标签语法进行校验**，并生成强类型的值（`JsonValue`、`SqlQuery`、`Regex`、`Url`、`DateTime`、`IpAddress`……）。完整注册表请参阅**[标签字面量](/zh/docs/language/tagged-literals)**。

### 字符字面量 {#character-literals}

```verum
'a'          // 普通字符
'\n'         // 转义字符
'\\'         // 反斜杠
'\''         // 单引号
'\x7F'       // 十六进制
'\u{1F600}'  // 按十六进制码点表示的 Unicode 标量值
```

### 转义序列 {#escape-sequences}

| 转义序列      | 含义                  |
|---------------|-----------------------|
| `\n`          | 换行符                |
| `\r`          | 回车符                |
| `\t`          | 制表符                |
| `\0`          | 空字节                |
| `\a`          | 响铃符                |
| `\b`          | 退格符                |
| `\f`          | 换页符                |
| `\v`          | 垂直制表符            |
| `\\`          | 反斜杠                |
| `\'`          | 单引号                |
| `\"`          | 双引号                |
| `\xNN`        | 十六进制字节          |
| `\u{NN..NN}`  | Unicode 码点          |

转义会在 `"..."` 与 `f"..."` 中处理，但**不会**在 `"""..."""` 或标签原始字面量中处理。

### 布尔字面量 {#boolean-literals}

```verum
true   false
```

### 上下文自适应字面量 {#context-adaptive-literals}

一小组非字符串字面量拥有专用语法：

```verum
#FF0000             // 十六进制颜色（RGB —— 6 位十六进制）
#FF0000FFu8         // RGBA —— 8 位十六进制
@tag                // at 字面量（标签值）
$identifier         // dollar 字面量（shell/宏变量）
```

### 注释 {#comments}

```verum
// 行注释
/* 块注释，不可嵌套 —— 在第一个 */ 处结束 */
/// 文档注释 —— 附着于紧随其后的项
//! 内部文档注释 —— 附着于外围项
```

### 运算符 {#operators}

完整优先级表请参阅**[运算符](/zh/docs/reference/operators)**。高层分类如下：

| 类别                | 运算符                                           |
|---------------------|--------------------------------------------------|
| 算术                | `+` `-` `*` `/` `%` `**`                         |
| 比较                | `==` `!=` `<` `>` `<=` `>=`                      |
| 逻辑                | `&&` `\|\|` `!`                                  |
| 按位                | `&` `\|` `^` `<<` `>>` `~`                       |
| 赋值                | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| 区间                | `..` `..=`                                       |
| 管道                | `\|>`                                            |
| 组合                | `>>` `<<`                                        |
| 箭头                | `->` `=>`                                        |
| 可选                | `?.` `??` `?`                                    |
| 路径/成员           | `.` `::`                                         |

具有类似关键字行为的特殊运算符：

- `is` —— 模式测试（`value is Some(x)`、`x is Int`）。
- `as` —— 类型归属/转换（`x as Int`、`x as &T`）。
- `.await` —— Future 等待（`fut.await`）。

## 顶层项 {#top-level-items}

一个文件（模块）是项的序列。**项**（item）可以是以下任意一种：

```verum
mount core.io;                             // 导入（标准库模块）
public type Color is Red | Green | Blue;   // 类型定义
public const MAX: Int = 1024;              // 常量
public static mut LOG_LEVEL: Int = 0;      // 可变静态变量
module net { /* 嵌套模块 */ }              // 子模块
fn main() { /* … */ }                      // 函数（内置函数无需上下文）
implement Display for Color { /* … */ }    // 协议实现
context Database { /* … */ }               // 上下文定义
type Serializable is protocol { /* … */ }; // 协议（作为一种类型种类）
extern "C" { fn c_fn(x: Int) -> Int; }     // FFI
ffi OpenSSL extends Crypto { /* … */ }     // FFI 边界
pattern Even(n: Int) -> Bool = n % 2 == 0; // 活动模式
meta fn sql_query(input: tt) { /* … */ }   // 元函数（宏）定义
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
    proof by auto;                         // 定理
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C>(c: C) -> Bool
    ensures true;                          // 框架公理
@verify(formal) fn critical() { /* … */ }  // 带属性的项
```

### 可见性 {#visibility}

`public` 与 `pub` 等价。当声明到达模块访问检查器时，检查器会区分以下形式：

- `pub` —— 对任意模块可见。
- `pub(cog)` —— 在同一 cog 内可见；`pub(crate)` 是可接受的拼写。
- `pub(super)` —— 仅对直接父模块可见。
- `pub(in path)` —— 在指定模块及其子树内可见。
- *（无修饰）*或 `private` —— 仅对定义模块私有。
- `internal` 与 `protected` —— 在当前检查器中被限制在定义模块内。`internal` 不是 `pub(cog)` 的别名；`protected` 不会向实现类型或子模块授予访问权限。

源码导入可能在应用这些规则之前就拒绝受限声明，且某些项目加载路径不会保留这些限制。有关导入与限定访问的限制，请参阅**[模块 → 可见性](/zh/docs/language/modules#visibility)**。

### 项上的属性 {#attributes-on-items}

项可以前置一个或多个 `@` 属性：

```verum
@derive(Debug, Clone, Eq)
@repr(C)
pub type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

请参阅**[属性](/zh/docs/language/attributes)**与**[reference/attribute-registry](/zh/docs/reference/attribute-registry)**。

## 面向表达式 {#expression-oriented}

几乎所有构造都是表达式。`if`、`match`、`{}`、`loop` 以及控制流关键字都会产生值。

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

代码块 `{ s1; s2; expr }` 返回 `expr`。末尾的 `;` 会将 `expr` 转换为值为 `()` 的语句。

```verum
fn two() -> Int { 1 + 1 }       // 返回 2
fn unit() -> ()  { 1 + 1; }     // 返回 ()
```

### 发散表达式 {#divergent-expressions}

永不返回的表达式具有类型 `!`（never）。编译器会将紧随其后的任何表达式视为不可达。

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`、`unreachable`、`unimplemented`、`todo`、`return`、`break`、`continue` 与 `throw` 均属于发散表达式。

## 语句 {#statements}

```verum
let x = 42;                        // 绑定
let (a, b) = pair;                 // 解构绑定
let mut counter = 0;               // 可变绑定
let Some(user) = find(id) else {   // `let else` —— 模式匹配失败时发散
    return not_found();
};
counter += 1;                      // 赋值
(a, b) = (b, a);                   // 解构赋值
defer cleanup();                   // 在作用域退出时始终运行
errdefer log_error();              // 仅在错误退出时运行
provide Clock = SystemClock.new(); // 上下文提供
foo();                             // 表达式语句
```

语句以 `;` 结尾，但处于语句位置的块状表达式（`if`、`match`、`loop`、`{}`）会自动终结。

### 模式位置 {#pattern-positions}

模式出现在以下位置：

- `match` 分支
- `let` 绑定
- 函数参数
- `if let` / `while let` 守卫
- `for` 循环绑定
- `let else`（可反驳模式）
- 解构赋值目标

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

完整语法请参阅**[模式](/zh/docs/language/patterns)**。

## 行尾与分号 {#line-endings-and-semicolons}

分号用于分隔语句。代码块中的最后一个表达式即为代码块的值，其后**不**跟 `;`。加上 `;` 会将其转换为求值为 `()` 的语句。

```verum
fn two() -> Int { 1 + 1 }          // 返回 2
fn unit() -> ()  { 1 + 1; }        // 返回 ()
```

换行符不具有语法意义——Verum 程序对语句是否跨越多行不敏感。

## 路径 {#paths}

**路径**（path）是用点号分隔的标识符序列，用于命名某个项：

| | |
|---|---|
| `core.io.print` |  |
| `core.collections.Map` |  |
| `core.math.frameworks.lurie_htt.sheafification_is_infinity_topos` |  |
| `self.field` |  |
| `super.function` |  |
| `crate.types.User` |  |

根路径：

- `core` —— 标准库根（随每次 Verum 安装一同发布的包：`core.io`、`core.collections`、`core.math`、`core.async`、`core.net`、`core.security` 等）。
- `crate` —— 当前 cog 的根。
- `self` —— 当前模块。
- `super` —— 父模块。

## 泛型与类型实参 {#generics-and-type-arguments}

类型参数写在项名之后的尖括号内：

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

使用显式类型调用时使用相同的尖括号——无论是在类型位置还是作为调用点的类型实参：

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **没有 Rust 风格的 turbofish**：`::<T>` 语法在[`grammar/verum.ebnf`](../reference/grammar-ebnf.md)中并非词法标记。语法仅依靠前瞻（lookahead）即可将 `foo<T>(args)` 与 `foo < T` 区分开来。

## `using` 上下文子句 {#using-context-clauses}

`using [...]` 子句出现在函数或函数类型的返回类型之后：

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

单个上下文可以省略方括号：

```verum
fn read(path: &Path) -> Text using FileSystem;
```

完整语法支持**否定**、**条件**、**变换**和**别名**上下文规范：

```verum
fn pure() using [!IO, !Random, !State<_>]            // 否定 —— 不得使用
fn maybe_track() using [Analytics if cfg.prod]       // 条件
fn tx() using [Database.transactional()]             // 变换
fn dual() using [Database as primary,                // 别名
                 Database as replica]
```

:::note{title="`transactional()` 是语法形式，而非随库提供的变换器"}
变换形式是真实存在的语法——`grammar/verum.ebnf` 中定义了 `transformed_context = context_path, context_transform, {…}` 以及 `context_transform = '.', identifier, ['(', [transform_args], ')']`——并且可以正常解析；某份一致性规范也写下了 `using TransactionalContexts = [Database.transactional(), Cache.scoped()]`。

但 `transactional` 并不是 `core/` 提供的变换器。`scoped` 也不是。变换位置接受任意标识符，而标准库并未提供可填入其中的变换器，因此上面这一行展示的是语法形态，而非你今天就能实际执行的调用。（它最初来自 `core/context/provider.vr` 自身的文档注释，本页此前也曾将其当作可运行示例来呈现。）
:::

详情请参阅**[上下文系统](/zh/docs/language/context-system)**。

## `where` 子句 {#where-clauses}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    requires from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }
```

用于约束/依赖类型的三种 `where` 变体——外加使用各自关键字的兄弟契约子句：

- `where T: Bound` —— 泛型约束。
- `where meta ...` —— 针对泛型参数的编译期不变量。
- `requires ...` / `ensures ...` —— 契约规范。它们是各自占据签名独立行的**裸**子句；每个前置条件使用各自的 `requires`，每个后置条件使用各自的 `ensures`（不能在单行内用逗号连接）。将关键字与 `where` 组合的 `where requires` / `where ensures` 形式**无法**解析——完整语法及两个常见陷阱摘要请参阅[验证 → 契约](/zh/docs/verification/contracts)。

## 注解与精化 {#annotations-and-refinements}

类型和函数可以携带精化（必须成立的谓词）：

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

请参阅**[精化类型](/zh/docs/language/refinement-types)**。

## 赋值 {#assignments}

解构赋值复用了模式语法。完整形式矩阵请参阅**[解构](/zh/docs/language/destructuring)**。

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## 本页省略的内容 {#what-this-page-omits}

许多特性都有各自的专门页面。本页仅涵盖**结构化**语法表面——即语法的形状与终结符规则。语义与细节请参阅：

- 类型：**[类型](/zh/docs/language/types)**
- 函数：**[函数](/zh/docs/language/functions)**
- 模式：**[模式](/zh/docs/language/patterns)**
- 内存：**[引用](/zh/docs/language/references)**
- 异步：**[异步与并发](/zh/docs/language/async-concurrency)**
- 上下文：**[上下文系统](/zh/docs/language/context-system)**
- 证明：**[证明 DSL](/zh/docs/language/proof-dsl)**

## 另请参阅 {#see-also}

- **[语法（EBNF）](/zh/docs/reference/grammar-ebnf)** —— 规范语法。
- **[关键字](/zh/docs/reference/keywords)** —— 完整关键字列表。
- **[运算符](/zh/docs/reference/operators)** —— 优先级表。
- **[标签字面量](/zh/docs/language/tagged-literals)** —— 标签注册表。
