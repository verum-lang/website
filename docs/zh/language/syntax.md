---
sidebar_position: 2
title: "语法"
description: "Verum 完整的词法与句法表层结构。"
locale: "zh"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/zh/docs/language/syntax"
---

# 语法 {#syntax}

Verum 的具体语法由[语法规范参考](/zh/docs/reference/grammar-ebnf)定义。本页是一份易于阅读的导览，位于 EBNF 语法之下一层、各特性参考页面之上一层。

如果您来自 Rust、TypeScript、Go 或 C++，可以先阅读**[心智模型与对照指南](/zh/docs/getting-started/mental-model)**，查看关键表层约定的并排对照：

- **单一类型形式**：`type Name is ...;` 定义记录类型、和类型、新类型、别名、精化类型和协议。
- **处处使用点号**：`.` 分隔模块、类型、变体和关联项——Verum 从不使用 `::`。
- **编译期使用 `@`，绝不使用 `!`**：属性（`@derive(...)`）、元函数（`@cfg(...)`）和宏（`@sql_query(...)`）使用 `@`；内建函数（`print(...)`、`assert(...)`、`panic(...)`）都是普通函数调用。
- **面向表达式的块**：`if`、`match`、`loop` 和 `{ ... }` 都会产生值；末尾的 `;` 会将块的值丢弃为 `()`。

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## 语法速查表 {#syntax-quick-reference}

| 结构 | Verum 语法 | 说明 |
|---|---|---|
| 记录（struct） | `type Point is { x: Float, y: Float };` | `type` 声明以分号结尾 |
| 和类型（enum） | `type Result<T, E> is Ok(T) \| Err(E);` | 使用 `.` 限定访问（`Result.Ok(v)`） |
| 协议（trait） | `type Show is protocol { fn show(&self) -> Text; };` | 通过 `implement Show for T { ... }` 实现 |
| 新类型与精化类型 | `type Port is Int { 1 <= self && self <= 65535 };` | 静态检查或经由 SMT 验证 |
| 导入 | `mount core.collections.{List, Map};` | 处处使用点号——绝不使用 `::` |
| 格式化字符串 | `f"x={x}, y={y:.2}"` | 无 `format!` 宏 |
| 内建函数与宏 | `print("hi")`, `assert(ok)`, `@derive(Clone)` | 编译期结构使用 `@`；绝不使用 `!` |
| 模式测试 | `val is Maybe.Some(x)` | 替代 `matches!` |

## 词法结构 {#lexical-structure}

### 关键字 {#keywords}

Verum 保持核心保留词汇表精简：整个语法中仅无条件保留 **3 个核心关键字**：

```
let   fn   is
```

此外，还有 **51 个关键字**在绑定位置（`let <name> = ...`、函数参数和模式绑定）被拒绝——涵盖控制流词（`if`、`else`、`match`、`for`、`while`、`loop`、`return`、`break`、`continue`）、声明与修饰词（`type`、`mount`、`async`、`mut`、`ref`、`const`、`static`、`unsafe`、`public`、`pub`、`private`、`where`、`move`、`with`、`checked`、`view`）以及布尔字面量（`true`、`false`）。

其余关键字均为**上下文关键字**——它们仅在语法期望出现的位置充当关键字，而在其他位置作为普通标识符。例如，`protocol` 在 `type Show is protocol { ... };` 中引出一个协议，而在 `let protocol = "https";` 中则是普通变量名。

关键字分类（完整的规范性列表见**[关键字](/zh/docs/reference/keywords)**，包含 3 个核心保留关键字、51 个绑定位置禁止的关键字以及全部上下文关键字）：

| 类别 | 代表成员 |
|---------------------|----------------------------------------------------------------------|
| **核心保留** | `let`、`fn`、`is` |
| **主干** | `type`、`where`、`using` |
| **控制流** | `if`、`else`、`match`、`for`、`while`、`loop`、`break`、`continue`、`return`、`in` |
| **异步与错误** | `async`、`await`、`spawn`、`defer`、`errdefer`、`yield`、`throw`、`throws`、`select`、`nursery`、`biased`、`try`、`recover`、`finally`、`on_cancel` |
| **修饰符** | `mut`、`const`、`unsafe`、`pure`、`static`、`meta`、`cofix`、`extern`、`move`、`ref`、`volatile`、`default` |
| **可见性** | `public`、`pub`、`internal`、`protected`、`private` |
| **模块与上下文** | `module`、`mount`、`link`、`implement`、`context`、`protocol`、`extends`、`self`、`super`、`cog`、`as`、`provide`、`inject`、`layer`、`ffi` |
| **契约** | `requires`、`ensures`、`invariant`、`decreases`、`result`、`some` |
| **证明** | `theorem`、`lemma`、`axiom`、`corollary`、`proof`、`calc`、`have`、`show`、`suffices`、`obtain`、`by`、`qed`、`induction`、`cases`、`contradiction`、`forall`、`exists`、`implies`、`tactic` |
| **类型** | `affine`、`linear`、`inductive`、`coinductive`、`stream`、`tensor`、`dyn`、`checked`、`view`、`with`、`unknown`、`typeof`、`Self`、`Type`、`Prop`、`Level`、`universe` |
| **值** | `true`、`false` |

Verum 没有 `null` 关键字或字面量；值的缺失由 `Maybe.None` 表示。完整的枚举具有规范性，位于**[关键字](/zh/docs/reference/keywords)**。

### 标识符 {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

标识符是由 Unicode 字母、数字和下划线组成的序列，以字母或下划线开头。类型名和构造函数惯例使用 `UpperCamelCase`；函数和变量使用 `snake_case`；常量使用 `SCREAMING_SNAKE_CASE`。编译器不强制要求这些命名惯例。

### 数字字面量 {#numeric-literals}

整数和浮点字面量可以包含下划线作为数字分隔符，以及可选的类型后缀。

```verum
42             // Int（默认，64 位有符号）
42i32          // Int32
42u64          // UInt64
1_000_000      // 下划线分隔符
0xFF           // 十六进制
0o77           // 八进制
0b1010         // 二进制
0xDEAD_BEEF    // 带分隔符的十六进制
0xFF_u8        // 带后缀的十六进制（下划线将十六进制数字与后缀分隔开）

3.14           // Float（默认，Float64）
3.14f32        // Float32
2.7e-3         // 科学计数法
1.5e10f64      // 显式 Float64
```

十进制、二进制和八进制整数字面量接受直接后缀（`42u64`、`0b1010u8`）或下划线分隔的后缀（`42_u64`）。十六进制字面量在后缀前必须加下划线（`0xFF_u8`），以避免与十六进制数字 `a–f` 产生歧义。

整数后缀：

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

浮点后缀：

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

b"bytes only, ASCII"              // 字节字符串 — 生成 &[Byte]
f"interpolated {expr}"            // 格式化字面量 — 生成 Text
```

字节字符串字面量生成不可变的 `&[Byte]` 值。其长度包含嵌入的零字节。`\xNN` 转义编码单个字节。将绑定声明为可变允许替换该引用，同时保留字面量的只读存储。

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` 是一种**编译期脱糖**，它会重写为插值字符串字面量，并与 `f"…"` 共享同一降级流水线。两种形式均生成 `Text` 值。

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  （说明符被剥离）
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

`format` 支持的占位符形式：

| 形式 | 含义 |
|--------------|---------------------------------------|
| `{}` | 匿名位置拼接 |
| `{:spec}` | 带说明符的匿名占位符（说明符会被丢弃） |
| `{{` / `}}` | 转义字面量 `{` / `}` |

`format(...)` 脱糖**不支持**位置占位符（`{0}`）和具名占位符（`{x}`）。具名拼接请直接使用 `f"{x}"`。

参数数量规则：`{…}` 占位符的数量必须等于 `fmt` 之后提供的参数数量。不匹配将导致调用保持原样，类型检查会报告 `undefined function: format`。

### `f"…"` 中的格式说明符 {#format-specifiers-in-f}

与上述会丢弃说明符的 `format(...)` 脱糖不同，**f-string 字面量会渲染**这些说明符。以下形式会应用于被插值的值：

| 说明符 | 效果 | 示例 → 输出 |
|-----------|--------|------------------|
| `{:?}` | 调试表示 | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | 十六进制，小写 / 大写 | `f"{255:x}"` → `ff` |
| `{:b}` | 二进制 | `f"{5:b}"` → `101` |
| `{:o}` | 八进制 | `f"{8:o}"` → `10` |
| `{:N}` | 最小宽度 `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | 零填充宽度 | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | 左对齐 / 右对齐 | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | 居中对齐 | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | 浮点精度（`N` 位小数） | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | 显式符号 | `f"{42:+}"` → `+42` |

数字默认右对齐；`<`、`>` 和 `^` 可覆盖对齐方式。精度与宽度可以组合使用（`f"{3.14159:8.2}"` → `    3.14`）。

:::note{title="`{:e}` 会被接受但被忽略"}
`f"{31415.9:e}"` 打印的是 `31415.9`，而非 `3.14159e4`——该说明符在解析后会被直接丢弃而非报错，因此请求科学计数法的程序会收到普通十进制输出且没有任何诊断提示。`LowerExp` 和 `UpperExp` 协议已存在于 `core/text/format.vr` 中，但格式说明符降级尚未分派到它们。
:::

原始多行字符串（`"""..."""`）不处理转义序列也不进行插值。嵌入其中的 `"` 与 `""` 无需转义；连续三个或更多个 `"` 会闭合字面量，超出闭合 `"""` 的多余引号将保留为字面量末尾引号：

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value"（4 个闭合引号 -> 1 个字面量 " + """）
let r3 = """""double-quoted""""";            // ""double-quoted""（5 个闭合引号 -> 2 个字面量 "" + """）
```

对于带插值的多行字符串，请使用 `f"""..."""`（包含 `{expr}` 拼接与原始字面量片段）或带标签的多行字面量，例如 `sql#"""..."""`（支持 `${expr}` 插值）。

### 带标签字面量 {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

带标签字面量带有领域标签，为其分配名义类型（`Json`、`SqlQuery`、`Regex`、`Uri`、`DateTime`、`IpAddr`、`ShellCommand` 等），而非普通 `Text`。在默认 CLI 流水线中，`json#` 与 `sh#` 会接收解析期结构检查，且 `sh#` 会直接降级为 `ShellCommand`；通过 `LiteralRegistry` 进行的完整编译期内容解析运行在 `MacroExpansionPhase`（`verum_compiler::api::compile_with_config`）中。完整注册表与当前校验边界请参阅**[带标签字面量](/zh/docs/language/tagged-literals)**。

### 字符字面量 {#character-literals}

```verum
'a'          // 简单 Unicode 标量值
'\n'         // 转义字符
'\\'         // 反斜杠
'\''         // 单引号
'\x7F'       // 十六进制字节
'\u{1F600}'  // 按十六进制码点表示的 Unicode 标量值
```

单字节字符字面量使用 `b` 前缀（`b'a'`、`b'\n'`、`b'\x41'`），类型为 `Byte`。

### 转义序列 {#escape-sequences}

| 转义序列 | 含义 |
|---------------|-----------------------|
| `\n` | 换行符 |
| `\r` | 回车符 |
| `\t` | 制表符 |
| `\0` | 空字节 |
| `\a` | 响铃符 |
| `\b` | 退格符 |
| `\f` | 换页符 |
| `\v` | 垂直制表符 |
| `\\` | 反斜杠 |
| `\'` | 单引号 |
| `\"` | 双引号 |
| `\xNN` | 十六进制字节 |
| `\u{NN..NN}` | Unicode 码点 |

转义序列在 `"..."` 和 `f"..."` 中会被处理，但在 `"""..."""`、`f"""..."""` 或原始带标签字面量（`tag#"""..."""`）中**不会**处理。

### 布尔字面量 {#boolean-literals}

```verum
true   false
```

### 上下文自适应字面量 {#context-adaptive-literals}

十六进制颜色字面量拥有专用的独立字面量语法：

```verum
#FF0000             // 十六进制颜色（RGB — 6 位十六进制数字）
#FF0000FF           // 十六进制颜色（RGBA — 8 位十六进制数字）
```

十六进制颜色字面量接受 6 位（RGB）或 8 位（RGBA）十六进制数字，且不带类型后缀。其他前缀符号形式属于特定语法上下文，而非独立字面量：`@name(...)` 调用编译期元函数（未知名称会报 `E0410`），而 `$ident` / `${expr}` 是阶段拼接（staging splice），仅在 `quote { ... }` / `meta` 函数体内部有效（在外部使用会报 `M401`）。

### 注释 {#comments}

```verum
// 行注释
/* 块注释 /* 支持嵌套块注释 */ */
/// 文档注释 — 附着于其后的项
//! 内部文档注释 — 附着于外围项
```

块注释（`/* ... */`）**支持任意深度的干净嵌套**，因此您可以注释掉已包含块注释的区域。

### 运算符 {#operators}

完整的优先级与协议重载表见**[运算符](/zh/docs/reference/operators)**。高层次分类如下：

| 类别 | 运算符 |
|---------------------|--------------------------------------------------|
| 算术 | `+` `-` `*` `/` `%` `**` |
| 比较 | `==` `!=` `<` `>` `<=` `>=` |
| 逻辑 | `&&` `\|\|` `!` |
| 按位 | `&` `\|` `^` `<<` `>>` `~` |
| 赋值 | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| 范围 | `..` `..=` |
| 管道 | `\|>` |
| 箭头 | `->` `=>` |
| 规范 | `implies` `<->` |
| 可选 | `?.` `??` `?` |
| 路径 / 成员 | `.` |

Verum 统一使用 `.` 表示模块路径、关联项、变体构造函数、字段访问和方法调用——从不使用 `::`。

具有类似关键字行为的特殊运算符：

- `is` — 模式与类型测试（`value is Some(x)`、`x is Int`、`value is not None`）。
- `as` — 类型转换 / 强制转换（`x as Int`、`x as &T`）。
- `in` — 成员测试（`k in keys`）以及循环/量词迭代。
- `.await` — Future 等待（`fut.await`）。

## 顶层项 {#top-level-items}

一个文件（模块）是一系列项的集合。**项（item）** 可以是以下任意一种：

```verum
mount core.io;                                           // 导入（标准库模块）
public type Color is Red | Green | Blue;                 // 类型定义
public const MAX: Int = 1024;                            // 常量
public static mut LOG_LEVEL: Int = 0;                    // 可变静态变量
module net { /* nested module */ }                       // 子模块
fn main() { /* … */ }                                    // 函数
implement Display for Color { /* … */ }                  // 协议实现
context Database { /* … */ }                             // 上下文定义
layer AppLayer { provide Database = Pool.new(); }        // 上下文层
type Serializable is protocol { /* … */ };               // 协议（作为一种类型形态）
extern "C" { fn c_fn(x: Int) -> Int; }                   // 外部 FFI 块
ffi OpenSSL extends Crypto { /* … */ }                   // FFI 边界
pattern Even(n: Int) -> Bool = n % 2 == 0;               // 主动模式
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // 元函数
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // 定理
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // 框架公理
@verify(formal) fn critical() { /* … */ }                // 带属性项
```

### 可见性 {#visibility}

`public` 是规范的可见性修饰符（`pub` 也可作为等价简写）。当声明到达模块访问检查器时，它会区分以下形式：

- `public` — 对任何模块可见。
- `public(cog)` — 在同一 cog 内可见。
- `public(super)` — 仅对直接父模块可见。
- `public(in path)` — 在指定模块及其子树内可见。
- *（无）* 或 `private` — 仅对定义模块私有。
- `internal` 和 `protected` — 当前检查器将其限制在定义模块内。`internal` 不是 `public(cog)` 的别名；`protected` 也不向实现类型或子模块授予访问权限。

源码导入可能会在这些规则应用之前就拒绝受限声明，并且部分项目加载路径不会保留它们的限制。有关导入与限定访问的限制，请参见**[模块 → 可见性](/zh/docs/language/modules#visibility)**。

### 项上的属性 {#attributes-on-items}

项可以带有前缀形式的单个或多个 `@`-属性：

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

参见**[属性](/zh/docs/language/attributes)**与**[属性注册表](/zh/docs/reference/attribute-registry)**。

## 面向表达式 {#expression-oriented}

几乎所有构造都是表达式。`if`、`match`、`{}`、`loop` 及控制流构造都会产生值。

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

块 `{ s1; s2; expr }` 返回 `expr`。末尾的 `;` 会将 `expr` 转换为值为 `()` 的语句。

```verum
fn two() -> Int { 1 + 1 }       // 返回 2
fn unit() -> ()  { 1 + 1; }     // 返回 ()
```

### 发散表达式 {#divergent-expressions}

永不返回的表达式具有类型 `!`（never）。编译器将它们之后的任何表达式视为不可达。

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`、`unreachable`、`unimplemented`、`todo`、`return`、`break`、`continue` 和 `throw` 均为发散表达式。

## 语句 {#statements}

```verum
let x = 42;                        // 绑定
let (a, b) = pair;                 // 解构绑定
let mut counter = 0;               // 可变绑定
let Some(user) = find(id) else {   // `let else` — 模式匹配失败时发散
    return not_found();
};
counter += 1;                      // 赋值
(a, b) = (b, a);                   // 解构赋值
defer cleanup();                   // 离开作用域时始终运行
errdefer log_error();              // 仅在错误退出时运行
provide Clock = SystemClock.new(); // 上下文提供
foo();                             // 表达式语句
```

语句以 `;` 结尾，但在语句位置上的类块表达式（`if`、`match`、`loop`、`{}`）会自动终结，无需分号。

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

完整语法请见**[模式](/zh/docs/language/patterns)**。

## 行尾与分号 {#line-endings-and-semicolons}

分号用于分隔语句。块中的最后一个表达式即为其值，其后**不**跟 `;`。加上 `;` 会将其转换为求值为 `()` 的语句。

```verum
fn two() -> Int { 1 + 1 }          // 返回 2
fn unit() -> ()  { 1 + 1; }        // 返回 ()
```

换行符本身没有语义——Verum 程序对语句是单行书写还是跨越多行不敏感。

## 路径 {#paths}

**路径（path）** 是命名某个项的点分标识符序列：

| 路径 | 角色 |
|------|------|
| `core.io.print` | 标准库函数 |
| `core.collections.Map` | 标准库类型 |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | 框架公理 |
| `self.field` | 当前实例或当前模块 |
| `super.function` | 父模块项 |
| `cog.types.User` | 当前 cog 根项 |

根路径：

- `core` — 随每次 Verum 安装一同打包的标准库根路径（`core.io`、`core.collections`、`core.math`、`core.async`、`core.net`、`core.security` 等）。
- `cog` — 当前 cog（包）的根路径。
- `self` — 当前模块。
- `super` — 父模块。

## 泛型与类型参数 {#generics-and-type-arguments}

类型参数写在项名称后的尖括号中：

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

带显式类型的调用使用相同的尖括号——无论是在类型位置还是作为调用点类型实参：

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **没有 Rust 风格的 turbofish**：在[语法规范参考](/zh/docs/reference/grammar-ebnf)中，`::<T>` 不是有效的 Verum 语法。解析器仅凭前瞻（lookahead）即可消除 `foo<T>(args)` 与 `foo < T` 的歧义。

## `using` 上下文子句 {#using-context-clauses}

`using [...]` 子句声明运行时依赖（上下文），规范地出现在函数或函数类型的返回类型之后：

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

完整语法支持**否定**、**条件**、**变换**与**别名**上下文规范：

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // 否定 — 绝不能使用
fn maybe_track() using [Analytics if cfg.prod]       // 条件
fn tx() using [Database.transactional()]             // 变换
fn dual() using [Database as primary,                // 别名
                 Database as replica]
```

:::note{title="上下文变换语法 vs 已提供的变换器"}
在语法规范中，变换上下文形式通过 `transformed_context = context_path, context_transform, { ... }`（其中 `context_transform = '.', identifier, ['(', [transform_args], ')']`）进行解析。变换位置接受任意标识符；诸如 `transactional()` 和 `scoped()` 之类的名称仅用于展示语法形态，并非 `core/` 中内置提供的变换器。
:::

详情请见**[上下文系统](/zh/docs/language/context-system)**。

## `where` 子句与契约 {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

签名约束与契约子句遵循四种明确的形式：

- **`where T: Bound`** / **`where type U.Item: Bound`** — 泛型约束与关联类型约束。
- **`where meta ...`** — 关于泛型元参数的编译期不变量。
- **裸 `requires` / `ensures` / `decreases`** — 函数与定理签名上的契约子句。逗号连接的表达式（`requires a > 0, b > 0` / `ensures result >= a, result >= b`）与分多行重复书写的子句都会被解析，并将其谓词取合取。`decreases m, n` 声明字典序终止度量。
- **`where ensures ...`** — 紧凑的后置条件简写（`where ensures result >= 0`，或逗号连接的 `where ensures p1, ensures p2`），便于单行签名书写。前置条件始终使用裸 `requires`（`where requires` 无法解析）。

任何契约子句都可以加上 `@ghost` 前缀，用于仅在证明期存在、在运行时被擦除的规范，同时还接受 `contract#"..."` / `contract#"""..."""` 契约字面量。完整契约语义请见**[验证 → 契约](/zh/docs/verification/contracts)**。

## 注解与精化 {#annotations-and-refinements}

类型和函数可以携带精化（必须成立的谓词）：

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

参见**[精化类型](/zh/docs/language/refinement-types)**。

## 赋值 {#assignments}

解构赋值复用了模式语法。完整形式矩阵请见**[解构](/zh/docs/language/destructuring)**。

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## 本页省略的内容 {#what-this-page-omits}

许多特性都有各自的专门页面。本页涵盖**结构层面**的表层语法——语法规范的形态与终结符规则。语义与细节请参见：

- 类型：**[类型](/zh/docs/language/types)**
- 函数：**[函数](/zh/docs/language/functions)**
- 模式：**[模式](/zh/docs/language/patterns)**
- 内存：**[内存模型](/zh/docs/language/memory-model)** 与 **[引用](/zh/docs/language/references)**
- 异步：**[异步与并发](/zh/docs/language/async-concurrency)**
- 上下文：**[上下文系统](/zh/docs/language/context-system)**
- 证明：**[证明 DSL](/zh/docs/language/proof-dsl)**

## 另见 {#see-also}

- **[心智模型与对照指南](/zh/docs/getting-started/mental-model)** — 来自 Rust、TypeScript、Go 和 C++ 的快速语法映射。
- **[语法规范 (EBNF)](/zh/docs/reference/grammar-ebnf)** — 规范性语法定义。
- **[关键字](/zh/docs/reference/keywords)** — 完整关键字列表。
- **[运算符](/zh/docs/reference/operators)** — 优先级表。
- **[带标签字面量](/zh/docs/language/tagged-literals)** — 标签注册表。
