---
sidebar_position: 9
title: 元函数
description: "@ 前缀编译期函数与表达式位置编译器原语的完整注册表。"
locale: "zh"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/zh/docs/reference/meta-functions"
---

# 元函数 {#meta-functions}

Verum 一致地使用 `@` 前缀表示编译期与编译器内建构造：声明属性（`@derive(Clone)`）、用户定义宏（`@sql_query("...")`）以及本文档介绍的表达式位置**元函数**。语言中任何位置都不存在 Rust 风格的 `!` 后缀。

编译器会对照由解析器（`verum_fast_parser`）、类型检查器（`verum_types`）和 VBC（Verum 字节码）代码生成器（`verum_vbc`）共同使用的唯一权威注册表（`crates/verum_ast/src/meta_fn.rs::REGISTRY`），校验每一个处于表达式位置的 `@name(...)` 调用。

## 心智模型与语法 {#mental-model-and-grammar}

语法直接在 `meta_function_name` 下枚举了二十一个核心元函数名称；其余已注册的表达式位置形式则通过 `meta_call` 进入表达式位置：

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

下面这个最小示例结合了编译期配置、词法单元字符串化以及多态数值运算：

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### 注册表校验与诊断 {#registry-enforcement-and-diagnostics}

在类型推导赋予结果类型之前，表达式位置的每一个 `@name(...)` 都会对照 `verum_ast::meta_fn::REGISTRY`（以及开放的 `@builtin_*` 命名空间）进行检查。任何调用都不会静默回退为 `Unit` 或 `nil`。

| 错误码 | 条件 | 示例 |
|------|-----------|---------|
| `E0410` | 未知元函数（硬性编译错误）：`@name` 既不在 `verum_ast::meta_fn::REGISTRY` 中，也不属于 `@builtin_*`，亦非作用域内的 `meta` 声明。当编辑距离在 3 以内时会包含“did you mean”建议。 | `@zzznotathing(1)` |
| `E0441` | `@name` 匹配模块中声明的 `meta` 宏，但表达式级宏展开尚未实现降级（lowering）。 | `@my_macro(1)` |
| `E0442` | `@name` 以 `Status::Unimplemented` 注册（语言保留，尚无降级实现）。按名称直接拒绝，而非返回 `nil`。 | `@type_name(Int)` |
| `E0443` | 参数个数违反已注册的 `Arity` 契约（`Exact`、`Range` 或 `AtLeast`）。 | `@abs(1, 2, 3)` 或 `@abs()` |
| `E0444` | 参数种类违反已注册的 `ArgKind` 契约（`TextLiteral`、`Ident`、`Numeric`、`Float`、`Interval`），或在值位置使用了立方类型标记（cubical type marker）。 | `@sqrt("text")` 或 `@intrinsic(foo)` |
| `E0445` | 由程序自身的 `@error("...")` 调用触发的编译期诊断。 | `@error("unsupported target")` |
| `E0446` | 非零元数元函数不带括号裸写（不能作为一等值传递；请包装在 lambda 中）。 | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="裸写 @name 与 @name()"}

零元数元函数（`@file`、`@line`、`@column`、`@module`、`@function`、`@builtin_i0`、`@builtin_i1`）既可带括号书写，也可省略括号：`@file` 与 `@file()` 完全等价。

具有非零精确元数的元函数不能直接作为函数值裸传。请将其包装在 lambda 中：

```verum
// 被拒绝，报错 E0446：
// integrate(@sin, 0.0, 3.14159265, 100000)

// 合法：
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## 编译期求值与立方区间 {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **元数：** `AtLeast(1)`（`[Any]`） · **语法列表：** 是 · **状态：** 已实现

在需要常量求值的上下文（例如数组大小或常量声明）中强制执行表达式的编译期求值。`@const` 要求具备编译期值降级能力；无法在 VBC 代码生成前具象化的表达式会被拒绝。

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### 立方区间原语 {#cubical-interval-primitives}

六个已注册的区间操作在立方类型内核中执行，并对其 `Interval` 操作数进行检查：

| 函数 | 元数 | 参数 | 返回值 | 状态 |
|----------|-------|-----------|---------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | 已实现 |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | 已实现 |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | 已实现 |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 已实现 |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 已实现 |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | 已实现 |

- `@builtin_i0` 与 `@builtin_i1` 生成区间端点 `0` 和 `1`。
- `@builtin_interval_rev(i)` 计算端点反转（`1 - i`）。
- `@builtin_interval_meet(i, j)` 与 `@builtin_interval_join(i, j)` 计算德摩根格交（`i ∧ j`）与并（`i ∨ j`）。
- `@builtin_interval_eq(i, j)` 比较两个区间项是否相等。

### 空面上的 `Glue` {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` 构造类型为 `Glue<A>(@builtin_i0, family, evidence)` 的值。请直接传入端点原语 `@builtin_i0`。变量名为 `i0` 并不能证明该面为空。编译器检查 `family: pure fn(Interval) -> Type`、`evidence: fn(i: Interval) -> Equiv<family(i), A>`（其中 `core.math.hott.I` 是 `Interval` 的标准库别名）以及 `base: A`。空面没有侧壁，因此不会调用等价映射。

多次投影可以取回同一个基值。因此，若基值为仿射类型的值或独占借用，`@builtin_glue_empty` 会报错 `E405`。

`@builtin_unglue(g)` 从已检查的值 `g` 中取出类型为 `A` 的全局基值。传入非 `Glue` 类型的参数会触发错误 `E0444`。这条运行时规则不支持在非空面上构造图。内核会拒绝未经检查的 `Glue` 项。

### 开放的 `@builtin_*` 命名空间 {#the-open-builtin-namespace}

`@builtin_*` 命名空间包含上文已注册的区间运算和 `Glue` 运算。对于 `REGISTRY` 中没有条目的名称，编译器会使用标准库中的声明及相应的类型检查规则。以下立方运算各有专门的规则。

- `@builtin_hcomp(phi, walls, base)` — 在区间范围 `phi: Interval`、壁面族 `Interval -> A` 与底面见证 `base: A` 上执行齐次复合（3 个参数）。
- `@builtin_path_app(p, i)` — 在 `i: Interval` 处应用立方 `Path` `p`（2 个参数）。
- `@builtin_transport(p, x)` — 沿类型路径 `p` 传输 `x`（2 个参数）。

在值位置使用立方**类型**标记（例如类型级 `@builtin_*` 别名目标）会被拒绝并报错 `E0444`。

## 编译期诊断 {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **元数：** `Exact(1)`（`[TextLiteral]`） · **语法列表：** 是 · **状态：** 已实现

发出携带字面量消息的编译期错误（`E0445`）并中止编译。参数必须是文本字面量（否则报错 `E0444`）。

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **元数：** `Exact(1)`（`[TextLiteral]`） · **语法列表：** 是 · **状态：** 已实现

发出携带字面量消息的编译期警告并继续编译，求值结果为 `()`。参数必须是文本字面量。

```verum
@warning("deprecated configuration flag enabled");
```

## 词法单元操作 {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **元数：** `Exact(1)`（`[Any]`） · **语法列表：** 是 · **状态：** 已实现

以编译期 `Text` 常量的形式返回 `expr` 的格式化源码文本，而不对 `expr` 求值。

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **元数：** `AtLeast(0)`（`[Any]`） · **语法列表：** 是 · **状态：** 已实现

在编译期将零个或多个字面量参数折叠为单个 `Text` 常量。零参数的 `@concat()` 合法且求值为空字符串 `""`。非字面量参数会在降级阶段被拒绝。

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## 构建配置 {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **元数：** `Exact(1)`（`[CfgPredicate]`） · **语法列表：** 是 · **状态：** 已实现

通过 `CfgEvaluator` 对编译期配置谓词求值并生成 `Bool` 常量。支持的谓词形式包括：

- 特性标志：`@cfg(feature = "async")`
- 目标操作系统 / 架构 / 指针宽度 / 字节序：`@cfg(target_os = "linux")`、`@cfg(target_arch = "aarch64")`、`@cfg(target_pointer_width = "64")`
- 平台家族 / 模式：`@cfg(unix)`、`@cfg(windows)`、`@cfg(debug)`、`@cfg(test)`
- 组合子：`@cfg(all(unix, feature = "tls"))`、`@cfg(any(debug, test))`、`@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

作为声明属性或块属性使用时，`@cfg` 会在类型检查之前排除未激活的项、方法、变体分支、载荷字段以及语句块。请参阅[属性](/zh/docs/language/attributes#conditional-compilation-cfg)与[属性注册表](/zh/docs/reference/attribute-registry#conditional-compilation)。

## 源码位置 {#source-location}

所有五个源码位置元函数均接受零个参数（`Exact(0)`），已列入 `meta_function_name`，且既可裸写（`@file`）也可带括号调用（`@file()`）。

:::caution{title="当前针对 @file、@line 与 @column 的代码生成输出"}

`@module()` 与 `@function()` 会生成外围模块路径与函数名称。目前 `@line()` 与 `@column()` 的求值结果均为 `0`，而由于逐调用点的源码位置尚未传入 VBC 代码生成阶段，`@file()` 返回外围模块前缀。

:::

### `@file()` {#file}

以 `Text` 形式返回当前源码位置的文件标识符。

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

以 `Int` 形式返回源码行号。

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

以 `Int` 形式返回从 1 开始计数的源码列号。

### `@module()` {#module}

以 `Text` 形式返回当前模块的点分路径（例如 `"cog.net.server"`）。

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

以 `Text` 形式返回外围函数的简单名称。

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## 数值 {#numeric}

十四个数值元函数会直接降级为单条 VBC（Verum 字节码）指令。它们通过 `meta_call` 进入表达式位置，且每一个都已实现固定元数和数值参数检查。

其中五个在 **`Numeric` 上多态**（`Int` 或 `Float`）：若所有参数均为 `Int`，则结果为 `Int`；若任意参数为 `Float`，则结果拓宽为 `Float`：

| 函数 | 元数 | 参数 | 返回值 | 状态 |
|----------|-------|-----------|---------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` 或 `Float` | 已实现 |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 或 `Float` | 已实现 |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 或 `Float` | 已实现 |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` 或 `Float` | 已实现 |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 或 `Float` | 已实现 |

其余九个为**浮点输入、`Float` 输出**（整数参数会自动强转）：

| 函数 | 元数 | 参数 | 返回值 | 状态 |
|----------|-------|-----------|---------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | 已实现 |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// 多态 Int 递推：
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## 后端逃逸通道 {#backend-escape-hatches}

这些底层形式直接面向 VBC、内联汇编、LLVM 或 MLIR。应用代码应优先使用常规标准库函数；这些名称主要供 `core/` 与底层系统代码使用。

| 函数 | 元数 | 参数 | 返回值 | 状态 | 说明 |
|----------|-------|-----------|---------|--------|-------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 由内建原语推导 | 已实现 | 派发命名 VBC 内建原语。第一个参数必须是文本字面量（裸标识符报 `E0444`）。 |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | 按上下文推导 | 已实现 | 通过裸操作码标识符发射 VBC 内建原语（用于 `core/math/`）。第一个参数必须是标识符。 |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | 已实现 | 内联汇编 / 屏障语句（例如 `@asm("lfence")`）。在顺序 Tier 0 解释器中求值为空操作 `()`；原生发射面向 Tier 1。 |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 按上下文推导 / `()` | 已实现 | 表达式位置的 LLVM 后端逃逸通道；在 Tier 0 中求值为 `()`。 |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 按上下文推导 / `()` | 已实现 | 通常用作声明属性（`@llvm_only(reason = "...")`）；在表达式位置也受支持，采用与 `@llvm` 相同的降级方式。 |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **未实现**（`E0442`） | 已保留；在调用时被拒绝。 |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **未实现**（`E0442`） | 已保留；在调用时被拒绝。 |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **未实现**（`E0442`） | 已保留；在调用时被拒绝。 |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **未实现**（`E0442`） | 已保留；在调用时被拒绝。 |

## 运行时内省 {#runtime-introspection}

| 函数 | 元数 | 参数 | 返回值 | 状态 | 说明 |
|----------|-------|-----------|---------|--------|-------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | 已实现 | 通过 VBC `GetTag` 提取和类型值的判别标签索引。 |
| `@has_gpu()` | `Exact(0)` | — | — | **未实现**（`E0442`） | 已保留；在调用时被拒绝。 |

## 错误处理与异步 {#error-handling-and-async}

| 函数 | 元数 | 参数 | 返回值 | 状态 | 说明 |
|----------|-------|-----------|---------|--------|-------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 已实现 | 在 VBC `TryBegin`/`TryEnd` 边界内对 `expr` 求值（若传入零参数闭包则调用之），返回 `Result.Ok(v)` 或 `Result.Err(exc)`。 |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 已实现 | 捕获来自 `expr` 或零参数闭包的 CBGR（基于能力与代际的引用）内存安全违规，并以 `Result.Err(...)` 返回。 |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | 已实现 | 在 Tier 0 中同步运行异步表达式并生成其结果。 |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | 已实现 | 接受 1 个或 2 个参数（既可用作如 `nursery @timeout(100.ms) { ... }` 的单参数 nursery 修饰符，也可用作双参数调用形式）；产生第一个参数的求值结果。 |

## 内存与 CBGR（基于能力与代际的引用） {#memory-and-cbgr}

| 函数 | 元数 | 参数 | 返回值 | 状态 | 说明 |
|----------|-------|-----------|---------|--------|-------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | 已实现 | 转移 `val` 的所有权并抑制其析构函数。 |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | 已实现 | 测试引用/指针同一性（`CmpI::Eq`）。 |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 已实现 | 读取引用携带的 CBGR 代际（generation）。 |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 已实现 | 读取分配头部中存储的 CBGR 代际。 |

## 集合与解包 {#collections-and-unwrapping}

| 函数 | 元数 | 参数 | 返回值 | 状态 | 说明 |
|----------|-------|-----------|---------|--------|-------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | 已实现 | 提取 `Maybe<T>` 或携带数据的变体的第 0 号载荷字段；若缺失则触发 panic。 |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | 已实现 | 分配一个空的 `List<T>`，并可附带可选的容量提示。 |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | 已实现 | 分配一个空的紧凑字节 `List<Byte>`（每元素 1 字节；省略容量时默认容量为 16）。 |

## 类型内省 {#type-introspection}

:::caution{title="已保留且被拒绝（E0442）"}

以下所有十三个表达式位置的类型内省元函数均在 `verum_ast::meta_fn::REGISTRY` 中以 `Status::Unimplemented` 注册。在表达式位置调用其中任何一个都会被拒绝并报错 `E0442`，明确指出该元函数名称，而不是返回 `nil`：

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

如需获取大小、对齐、步长、类型名称与类型 ID，请使用[类型属性](/zh/docs/language/type-properties)（`T.size`、`T.alignment`、`T.stride`、`T.name`、`T.id`）。在 `meta fn` 声明内部，请使用 `TypeInfo` 元上下文（`core.meta.contexts.TypeInfo`）。

:::

所有接受类型的形式都将类型作为括号内的**位置参数**传递（`@type_name(T)`、`@fields_of(T)`、`@size_of(T)`），而非作为泛型类型参数。

| 函数 | 元数 | 参数 | 语法列表 | 预期返回值 | 状态 |
|----------|-------|-----------|--------------|-----------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | 是 | `Text`（建议优先使用 `T.name`） | **未实现**（`E0442`） |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | 是 | `List<(Text, Type)>` | **未实现**（`E0442`） |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | 是 | `Type` | **未实现**（`E0442`） |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | 是 | `List<(Text, Type)>` | **未实现**（`E0442`） |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | 是 | `List<(Text, Type)>` | **未实现**（`E0442`） |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | 是 | 字段表达式 | **未实现**（`E0442`） |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | 是 | `Bool` | **未实现**（`E0442`） |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | 是 | `Bool` | **未实现**（`E0442`） |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | 是 | `Bool` | **未实现**（`E0442`） |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | 是 | `Bool` | **未实现**（`E0442`） |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | 否 | `Int`（请使用 `T.size`） | **未实现**（`E0442`） |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | 否 | `Int`（请使用 `T.alignment`） | **未实现**（`E0442`） |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | 否 | `Int`（请使用 `T.id`） | **未实现**（`E0442`） |

### 预期表层签名 {#intended-surface-signatures}

- **`@type_name(T)`** — `T` 的规范名称，类型为 `Text`（例如 `"cog.models.User"`）。等价于 `T.name`。
- **`@type_of(expr)`** — `expr` 的编译期类型值。
- **`@type_fields(T)` / `@fields_of(T)`** — 按声明顺序排列的记录类型字段描述符。
- **`@variants_of(T)`** — 和类型的变体描述符。
- **`@field_access(instance, "field")`** — 按字面量字段名进行的编译期字段访问。
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — `Bool` 类型分类谓词。
- **`@implements(T, P)`** — `Bool` 协议一致性测试。
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — 已由类型属性 `T.size`、`T.alignment` 和 `T.id` 取代。

```verum
// meta fn 中预期的反射形态（使用 TypeInfo 方法）：
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## 构建资产与项目信息元内置函数 {#build-asset-and-project-info-meta-builtins}

:::caution{title="不在 @ 表达式注册表中（使用 @ 调用将触发 E0410）"}

以下资产加载与版本戳记辅助函数注册为 `BuildAssets` 与 `ProjectInfo` 下的元解释器内置函数（`crates/verum_compiler/src/meta/builtins/build_assets.rs` 与 `project_info.rs`），而**不在** `verum_ast::meta_fn::REGISTRY` 中。在普通表达式位置书写 `@embed(...)`、`@embed_glob(...)`、`@codegen(...)`、`@version_stamp()`、`@project_git_revision()` 或 `@project_build_time_ms()` 会触发硬性编译错误 `E0410`。

在 `meta fn` 内部，请通过 `BuildAssets` 与 `ProjectInfo` 上下文（`core.meta.contexts`）访问构建资产与项目元数据。

:::

### 构建资产沙盒内置函数（`BuildAssets`） {#build-asset-sandbox-builtins-buildassets}

所有路径均相对于项目根目录与已配置的资产目录进行解析：

- 绝对路径（例如 `/etc/passwd`）会在任何文件系统调用之前被拒绝。
- 路径穿越（`..`）会触发沙盒错误并失败。
- 逃逸出项目根目录的符号链接无法通过路径解析检查。
- 路径为字面量的项目相对路径，不进行环境变量展开。

| 内置函数 | 签名 | 描述 | `@` 表达式状态 |
|---------|-----------|-------------|-----------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | 相对于项目根目录加载文件字节 | `@embed` 报 `E0410`（仅限元内置函数） |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | 按字典序递归匹配项目文件（最大遍历深度 64；支持 `*`、`?` 与独立的 `**`） | `@embed_glob` 报 `E0410`（仅限元内置函数） |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | 相对于项目根目录读取 UTF-8 文本 | 仅限元内置函数 |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | 将根表 TOML 文件解析为编译期 `Map` | 仅限元内置函数 |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | 解析 TOML 文件（`1` 个参数时返回 `Map<Text, Any>`）；若指定 `fn_name`（`2` 个参数），则在该映射上调用用户 `meta fn` `fn_name` 并返回 `Any`（通常为 `List<Item>`） | `@codegen` 报 `E0410`（仅限元内置函数） |
| `asset_exists(path)` | `(Text) -> Bool` | 检查资产路径是否存在 | 仅限元内置函数 |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | 列出项目根目录下的目录条目 | 仅限元内置函数 |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | 返回 `(size, mtime_ns, is_dir, is_file, is_symlink)` | 仅限元内置函数 |

### 版本戳记内置函数（`ProjectInfo`） {#version-stamping-builtins-projectinfo}

编译流水线会将项目元数据（`Verum.toml` 版本、git 修订版本以及构建时间戳）填充到元上下文中。当 git 修订版本或系统时钟获取不可用（或未在元上下文中填充）时，`project_git_revision()` 回退为 `""`，`project_build_time_ms()` 回退为 `0`：

| 内置函数 | 签名 | 回退值 | `@` 表达式状态 |
|---------|-----------|----------|-----------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `@version_stamp` 报 `E0410`（仅限元内置函数） |
| `project_git_revision()` | `() -> Text` | `""` | `@project_git_revision` 报 `E0410`（仅限元内置函数） |
| `project_build_time_ms()` | `() -> UInt` | `0` | `@project_build_time_ms` 报 `E0410`（仅限元内置函数） |

## 完整注册表汇总 {#complete-registry-summary-all-66-rows-builtin}

下表中的全部 68 个已注册条目均与 `crates/verum_ast/src/meta_fn.rs::REGISTRY` 完全一致（外加开放的 `@builtin_*` 命名空间）。标记为**未实现**的行在调用时会报错 `E0442` 并被拒绝。

| 元函数 | 元数 | 参数种类 | 语法列表 | 返回值 | 状态 |
|---------------|-------|-----------|--------------|---------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | 是 | 表达式的值 | 已实现 |
| `@builtin_i0` | `Exact(0)` | `[]` | 否 | `Interval` | 已实现 |
| `@builtin_i1` | `Exact(0)` | `[]` | 否 | `Interval` | 已实现 |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | 否 | `Interval` | 已实现 |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | 否 | `Interval` | 已实现 |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | 否 | `Interval` | 已实现 |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | 否 | `Bool` | 已实现 |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | 否 | `Glue<A>(@builtin_i0, family, evidence)` | 已实现 |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | 否 | `A` | 已实现 |
| `@builtin_*`（开放命名空间） | 由声明定义 | 由声明定义 | 否 | 由声明定义 | 由声明定义 |
| `@error` | `Exact(1)` | `[TextLiteral]` | 是 | `!`（`E0445`） | 已实现 |
| `@warning` | `Exact(1)` | `[TextLiteral]` | 是 | `()` | 已实现 |
| `@stringify` | `Exact(1)` | `[Any]` | 是 | `Text` | 已实现 |
| `@concat` | `AtLeast(0)` | `[Any]` | 是 | `Text` | 已实现 |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | 是 | `Bool` | 已实现 |
| `@file` | `Exact(0)` | `[]` | 是 | `Text` | 已实现（模块前缀） |
| `@line` | `Exact(0)` | `[]` | 是 | `Int` | 已实现（返回 `0`） |
| `@column` | `Exact(0)` | `[]` | 是 | `Int` | 已实现（返回 `0`） |
| `@module` | `Exact(0)` | `[]` | 是 | `Text` | 已实现 |
| `@function` | `Exact(0)` | `[]` | 是 | `Text` | 已实现 |
| `@type_name` | `Exact(1)` | `[TypeName]` | 是 | — | 未实现（`E0442`） |
| `@type_fields` | `Exact(1)` | `[TypeName]` | 是 | — | 未实现（`E0442`） |
| `@type_of` | `Exact(1)` | `[Any]` | 是 | — | 未实现（`E0442`） |
| `@fields_of` | `Exact(1)` | `[TypeName]` | 是 | — | 未实现（`E0442`） |
| `@variants_of` | `Exact(1)` | `[TypeName]` | 是 | — | 未实现（`E0442`） |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | 是 | — | 未实现（`E0442`） |
| `@is_struct` | `Exact(1)` | `[TypeName]` | 是 | — | 未实现（`E0442`） |
| `@is_enum` | `Exact(1)` | `[TypeName]` | 是 | — | 未实现（`E0442`） |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | 是 | — | 未实现（`E0442`） |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | 是 | — | 未实现（`E0442`） |
| `@size_of` | `Exact(1)` | `[TypeName]` | 否 | —（请使用 `T.size`） | 未实现（`E0442`） |
| `@align_of` | `Exact(1)` | `[TypeName]` | 否 | —（请使用 `T.alignment`） | 未实现（`E0442`） |
| `@type_id` | `Exact(1)` | `[TypeName]` | 否 | —（请使用 `T.id`） | 未实现（`E0442`） |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | 由内建原语定义 | 已实现 |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | 否 | 按上下文推导 | 已实现 |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | 否 | — | 未实现（`E0442`） |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | — | 未实现（`E0442`） |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | — | 未实现（`E0442`） |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | `()` | 已实现 |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | 按上下文推导 | 已实现 |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | 否 | 按上下文推导 | 已实现 |
| `@with_params` | `AtLeast(1)` | `[Any]` | 否 | — | 未实现（`E0442`） |
| `@get_tag` | `Exact(1)` | `[Any]` | 否 | `Int` | 已实现 |
| `@has_gpu` | `Exact(0)` | `[]` | 否 | — | 未实现（`E0442`） |
| `@abs` | `Exact(1)` | `[Numeric]` | 否 | `Int` 或 `Float` | 已实现 |
| `@sqrt` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@sin` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@cos` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@tan` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@log` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@exp` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@floor` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@ceil` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@round` | `Exact(1)` | `[Float]` | 否 | `Float` | 已实现 |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已实现 |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已实现 |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已实现 |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | 否 | `Int` 或 `Float` | 已实现 |
| `@catch` | `Exact(1)` | `[Any]` | 否 | `Result<T, E>` | 已实现 |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | 否 | `Result<T, E>` | 已实现 |
| `@block_on` | `Exact(1)` | `[Any]` | 否 | `T` | 已实现 |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | 否 | `T` | 已实现 |
| `@forget` | `Exact(1)` | `[Any]` | 否 | `()` | 已实现 |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | 否 | `Bool` | 已实现 |
| `@get_generation` | `Exact(1)` | `[Any]` | 否 | `Int` | 已实现 |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | 否 | `Int` | 已实现 |
| `@unwrap` | `Exact(1)` | `[Any]` | 否 | `T` | 已实现 |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | 否 | `List<T>` | 已实现 |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | 否 | `List<Byte>` | 已实现 |

## 另请参阅 {#see-also}

- **[属性](/zh/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、`@cfg` 与声明属性规则。
- **[属性注册表](/zh/docs/reference/attribute-registry)** — 每个已注册声明属性的目标与语义。
- **[元编程](/zh/docs/language/meta/overview)** — `meta fn`、`quote` 与多阶段宏。
- **[内置函数](/zh/docs/reference/builtins)** — 运行时对应项（`print`、`assert`、`panic`）。
- **[类型属性](/zh/docs/language/type-properties)** — `T.name`、`T.size`、`T.alignment`、`T.stride` 与 `T.id`。
