---
sidebar_position: 3
title: 心智模型与对照速查表
description: 来自 Rust、TypeScript、Go 或 C++ 的迁移指南——对照语法映射与 Verum 的五大核心范式转变。
locale: "zh"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/zh/docs/getting-started/mental-model"
---

# 心智模型与对照速查表 {#mental-model-rosetta-stone}

如果你已经熟悉 Rust、TypeScript、Go 或 C++，那么你几乎已经掌握了 Verum 绝大部分的控制流与数据建模方式。最快进入高效开发状态的途径，是一次性对照梳理表层语法，并理解 Verum 刻意做出不同设计权衡的五个核心之处。

## 快速开始 {#quick-start}

在一个可运行的程序中体验 Verum 统一的 `type ... is` 语法（新类型、记录类型、和类型）、语义化集合（`List`、`Text`）、`is` 模式测试以及 `f"..."` 字符串插值：

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## 对照语法速查表 {#side-by-side-syntax-rosetta-stone}

Verum 使用**统一的 `type ... is` 语法形式**来定义记录、和类型、新类型（newtype）、精化类型以及协议，为核心集合类型采用**语义化命名**（`List`、`Map`、`Text`），**没有任何带 `!` 后缀的宏**，并使用**带 `@` 前缀的编译期构造**。

| 概念 | Rust | TypeScript | Go | Verum |
|------|------|------------|----|-------|
| 记录 / 结构体 | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| 和类型 / 标签联合 | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | 带标签结构体 / 接口 | `type Opt<T> is None \| Some(T);` |
| 协议 / Trait / 接口 | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| 实现块 | `impl Show for Point { ... }` | `class Point implements Show { ... }` | 隐式接收者 `func (p Point) Show() string` | `implement Show for Point { ... }` |
| 泛型与约束 | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| 列表、映射与文本 | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| 堆分配 | `Box::new(x)` | 自动 GC | 自动 GC / `&T{}` | `Heap.new(x)` |
| 字符串插值 | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| 可选值与可失败值 | `Option<T>`, `Result<T, E>` | `T \| null`, 异常 | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| 导入与包根路径 | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| 可见性 | `pub fn`, `pub(crate)` | `export function` | 首字母大写 `Exported` | `public fn`, `public(cog)` |
| 编译期属性 | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | 装饰器 / 构建插件 | 结构体标签 / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| 打印与断言 | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="从 C++ 迁移"}
可将 `struct` 和 `std::variant` 映射为 `type ... is`，将 `std::vector` / `std::unordered_map` / `std::string` 映射为 `List<T>` / `Map<K, V>` / `Text`，将 `std::unique_ptr<T>` 映射为 `Heap<T>`，并将 C++20 的 `concept` 映射为 `protocol`。作用域退出清理使用显式的 `defer` 和 `errdefer` 语句；安全引用默认采用带代际检查的 `&T`，而裸指针（`*const T`、`*mut T`）在 `systems` 配置文件下的 `unsafe` 代码块中仍然可用。
:::

## 五大范式转变 {#the-five-paradigm-shifts}

### 1. 默认可复制，按需选用 `affine` 与 `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Verum 中的普通值默认是**无限制的（unrestricted）**——四处传递一个记录或数值不会在第一天就引发与借用检查器的拉锯战。当某个类型建模的是真正的单次使用资源（例如文件描述符、锁守卫、套接字或数据库事务）时，可以在 `type` 声明本身按需启用子结构（substructural）规则：

```verum
type Point is { x: Float, y: Float };          // 无限制：可自由复制与使用
type affine FileHandle is { fd: Int };         // 最多使用一次：仅可移动，允许被丢弃
type linear Transaction is { tx_id: Int };     // 恰好使用一次：必须被显式消费
```

- **`affine`** 防止意外复制（类似 Rust 的仅可移动类型），同时仍然允许值被丢弃。
- **`linear`** 更进一步：如果存在任何控制流路径在未将值传递给消费函数（例如 `commit(tx)` 或 `rollback(tx)`）的情况下将其丢弃，编译器就会拒绝通过。
- 线性性（linearity）会自动通过包含它的记录类型和和类型向上传播，而借用（`&handle`）永远不会消费所有者。

请参阅[线性类型与仿射类型](/zh/docs/language/linearity)以及[内存模型](/zh/docs/language/memory-model)。

### 2. 三层引用模型（`&T` → `&checked T` → `&unsafe T`） {#2-three-tier-references-t-checked-t-unsafe-t}

Verum 中的内存安全建立在 **CBGR（基于能力与代际的引用）**之上，而不是要求在每个函数签名上都强制标注生命周期参数。你可以自主选择每个引用所承担的检查层级：

| 层级 | 语法 | 目标开销 | 安全性建立方式 |
|------|------|----------|----------------|
| Tier 0（默认） | `&T`, `&mut T` | `< 15 ns` | 解引用时执行代际检查；无需生命周期标注。 |
| Tier 1 | `&checked T` | `0 ns` | 通过逃逸分析静态证明被引用对象的生命周期长于引用本身。 |
| Tier 2 | `&unsafe T` | `0 ns` | 需要在 `unsafe` 代码中提供手动安全证明（`systems` 配置文件）。 |

编写代码时先使用普通的 `&T`。当性能剖析定位到热点内层循环时，无需为了生命周期参数重写数据结构，即可将已证明安全的引用提升为 `&checked T`；而 `&unsafe T` 则留给底层 FFI 或分配器边界使用。

请参阅[引用与 CBGR](/zh/docs/language/references)以及 [CBGR 内部机制](/zh/docs/architecture/cbgr-internals)。

### 3. 上下文（`using [...]`）与计算属性 {#3-contexts-using-vs-computational-properties}

Verum 将**运行时依赖注入**与**编译期副作用追踪**拆分为两种截然不同的机制：

| 机制 | 语法 | 追踪的内容 | 阶段 |
|------|------|------------|------|
| **上下文系统** | `context`, `provide`, `using [...]` | 可替换的运行时依赖（`Database`、`Logger`、`Clock`、`FileSystem` 及自定义服务） | 运行时（显式 DI） |
| **计算属性** | 自动推断（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`） | 在函数体及其被调用者中观察到的副作用 | 编译期（`0 ns` 运行时开销） |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

调用方通过 `provide` 提供具体实现（例如在生产环境中提供真实的结构化日志器，或在单元测试中提供内存桩）。诸如 `print`、`assert` 和 `panic` 等编译器内置函数不需要 `using [...]` 子句。

:::info{title="为什么 Verum 没有代数效应"}
Verum 刻意**不**引入代数效应（algebraic effects）或可恢复定界续延（resumable delimited continuations），也绝不将计算属性称为“效应（effects）”。将显式运行时依赖注入（`using [...]`）与编译期推断的计算属性分离开来，能够让原生 AOT 代码生成的调用栈保持可预测性，消除隐式的非局部控制转移，并为团队提供清晰直接的心智模型：`using [...]` 列出的是*必须提供哪些服务*，而计算属性描述的是*函数本身会做什么*。
:::

请参阅[上下文系统](/zh/docs/language/context-system)。

### 4. 渐进式验证（`check` → `verify` → `run --tier`） {#4-gradual-verification-check-verify-run-tier}

Verum 中的验证按类型和函数按需启用。你无需先写出形式化证明即可开始交付代码：

1. **快速类型检查（`verum check`）**——使用普通的记录、和类型与协议快速迭代。
2. **添加精化类型与契约（`verum verify`）**——使用 `{ self > 0 }` 精化约束或 `requires` / `ensures` 子句来限定领域不变量，并在关键路径上通过 Verum 的 SMT 管线加以消解。
3. **选择执行层级（`verum run --tier`）**——立即在 VBC（Verum 字节码）解释器（Tier 0）上运行，或通过 LLVM AOT 编译为原生机器码（Tier 1）：

```bash
verum check app.vr                     # 快速类型检查
verum verify app.vr                    # 通过 SMT 消解精化约束与契约
verum run --tier interpret app.vr      # Tier 0：VBC 解释器（简写：--interp）
verum run --tier aot app.vr            # Tier 1：LLVM 原生二进制（简写：--aot）
```

可以先从 `application` 配置文件下的运行时检查起步，将关键模块提升至 `@verify(static)` 或 `@verify(formal)`，并且仅在真正需要证明证书的边界处升级到 `@verify(certified)`。

请参阅[渐进式验证](/zh/docs/verification/gradual-verification)以及[运行时层级](/zh/docs/architecture/runtime-tiers)。

### 5. 54 个不可用于绑定的关键字注意事项 {#5-the-54-unbindable-keywords-gotcha}

Verum 语言规范仅保留了 **3 个核心关键字**（`let`、`fn`、`is`），使大部分语法词汇保持上下文敏感。但在实际实现中，解析器目前会在变量绑定位置拒绝 **54** 个关键字记号。

使用日常英语单词（如 `view`、`checked`、`match`、`in`、`as`、`async`、`move`、`with`、`type`、`try`、`defer`、`static`、`const`、`unsafe`、`public`、`private`、`mount`、`extern`、`unknown`、`typeof`、`affine`、`linear`、`tensor`、`throws`、`finally`）或控制流关键字（`if`、`else`、`for`、`while`、`loop`、`break`、`continue`、`return`）作为变量绑定名时，都会触发 `error<E071>`：

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // 正常
let is_checked = validate(x); // 正常
```

此外，`mut`、`ref`、`self`、`Self`、`true` 和 `false` 也不能用作变量名。每当你遇到 `E071` 时，请将绑定重命名为更具体的名词，或在末尾加上下划线（如 `view_`）。

完整的语法分类请参阅[关键字参考](/zh/docs/reference/keywords)，错误说明请参阅[诊断信息](/zh/docs/reference/diagnostics)。

## 接下来看什么 {#where-to-go-next}

- **[第一个小时上手](/zh/docs/getting-started/first-hour)**——打开 Verum Studio，运行项目程序与脚本，并端到端验证一个有界契约。
- **[Hello, World](/zh/docs/getting-started/hello-world)**——使用 `verum new` 创建项目脚手架、证明精化类型并运行测试。
- **[语言导览](/zh/docs/getting-started/tour)**——概览类型、协议、上下文、并发、验证与元编程。
- **语言迁移指南：**
  - [从 Rust 迁移](/zh/docs/migrating/from-rust)
  - [从 TypeScript 迁移](/zh/docs/migrating/from-typescript)
  - [从 Go 迁移](/zh/docs/migrating/from-go)
- **[标准库概览](/zh/docs/stdlib/overview)**——探索集合、I/O、网络、并发与验证模块。
