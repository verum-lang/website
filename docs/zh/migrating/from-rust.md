---
sidebar_position: 1
title: 从 Rust 迁移
description: 面向从 Rust 迁移至 Verum 开发者的逐概念对照指南。
locale: "zh"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/zh/docs/migrating/from-rust"
---

# 从 Rust 迁移 {#migrating-from-rust}

Rust 开发者会对 Verum 倍感亲切。下方的宏观对照表可以帮助你快速上手编写代码；细微差异均在**差异说明**中标出。

:::tip{title="Rust 开发者最常遇到的前 5 个编译器错误"}
1. **字符串字面量传给 `&Text`（`E400`）：** `"hello"` 拥有所有权类型 `Text`；当函数期望 `&Text` 时，请传入 `&"hello"`。
2. **带有 `!` 的 Rust 宏：** Verum 中不存在 `!` 宏语法 —— 请改用 `print(...)`、`assert(...)`、`assert_eq(a, b)`、`panic(...)`、`f"x={x}"` 以及 `@derive(...)`。
3. **保留/不可绑定的短词（`E071`）：** `view`、`checked`、`match`、`is`、`ref`、`move` 不能用作变量名。
4. **路径分隔符使用 `.` 而非 `::`：** 请编写 `Maybe.Some(x)`、`Result.Ok(v)`、`mount core.base.env;`（Verum 源码中绝不使用 `::`）。
5. **契约在 `verum check` 下未报错：** `verum check` 仅执行类型检查；请运行 `verum verify` 调用 SMT 求解器验证 `requires`/`ensures`/精化类型。
:::

## 快速开始 {#quick-start}

运行下面这个精炼示例，直观感受 Verum 中与 Rust 的 `struct`、`impl`、`Vec`、`String` 及 `Option` 直接对应的写法：

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## 速查表 {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>`（相同） |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>`（原子引用计数；没有单独的非原子 `Rc`） |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` —— 函数 + 格式化字面量 |
| `format!("x = {}", x)` | `f"x = {x}"` —— 字面量，无需宏 |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` —— 运算符，无需宏 |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;`（相同） |
| `?` operator | `?` 运算符（相同） |
| `async fn f() -> T` | `async fn f() -> T`（相同） |
| `.await` | `.await`（相同） |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;`（子模块；点分形式 `module a.b;` 用于声明当前文件的模块路径） |
| `pub`, `pub(crate)`, `pub(super)` | `public`（`pub` 为受支持的同义词）、`public(cog)`、`public(super)` |
| （无等价语法） | `public(in path)` —— 限定到具名子树 |
| （无等价语法） | `protected` —— 访问检查器将其限定在定义模块内 |
| `unsafe { ... }` | `unsafe { ... }`（相同） |
| `&T` | `&T`（但受 CBGR 检查） |
| `&'a T` | `&T` —— 解引用由 CBGR 检查；`'a` 可通过解析但会被丢弃 |
| （无等价语法） | `&checked T` —— 经证明安全的零开销引用 |
| （无等价语法） | `&unsafe T` —— 无检查的零开销引用 |
| `*const T`, `*mut T` | `*const T`, `*mut T`（相同） |

可见性拼写相近并不代表访问规则与 Rust 完全相同。`public(super)`（`pub(super)`）仅授予直接父模块访问权限。`internal` 不同于 `public(cog)`，仍然限定于定义模块内；在访问检查中，`protected` 也不会向实现类型或子模块开放访问权限。源码导入路径与项目加载路径在保留受限声明的方式上也存在差异。在将这些修饰符作为导入边界依赖之前，请参阅[模块 → 可见性](/zh/docs/language/modules#visibility)。

---

## 所有权与借用 {#ownership-borrowing}

核心模型相同。差异如下：

**函数签名中无需生命周期标注。** CBGR（基于能力与代际的引用）的运行时代际检查接管了 Rust 生命周期分析在编译期静态追踪的工作。语法上仍然接受生命周期参数 —— `fn f<'a>(x: &'a T)` 可以正常解析 —— 但生命周期标注会被直接丢弃且不产生任何约束，因此它并不是用来绕过 CBGR 无法表达情形的逃生舱口。当你希望编译器拒绝任何需要运行时检查的代码时，请使用 `&checked T`。

**三层引用模型。** `&T` 受 CBGR 检查（< 15 ns 设计预算，每次解引用通常为低至个位数纳秒 —— 本质上是一次缓存行局部的代际与纪元比对）。逃逸分析会在编译期将大多数 `&T` 提升为 `&checked T`（零开销）。当你希望编译器明确拒绝原本必须退化为运行时检查的代码时，请**显式**使用 `&checked T`。`&unsafe T` 则用于 FFI 和底层原语。

**告别“与借用检查器搏斗”。** Rust 开发者过去必须为满足生命周期而重构的大多数代码，Verum 都能直接接受 —— 代价仅是极小的运行时开销，而且逃逸分析往往还能将其消除。

---

## 枚举 → 和类型 {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

构造语法为 `Shape.Circle { radius: 1.0 }`（使用点号）—— 变体构造器位于类型的命名空间之下。

---

## Trait → 协议 {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`。关联类型写作 `type Item;`（相同）。默认方法直接写在协议体中。

**协议扩展**：

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**一致性（Coherence）**：与 Rust 相同的“孤儿规则” —— 协议或类型至少有一个应属于提供实现的 cog。在默认的 `strict` 一致性模式下，未使用 `@specialize` 的重叠实现会直接报错（`error<E405>`），而不重叠的孤儿实现目前仅发出 `[coherence]` 警告，不会使编译失败。请将该警告视为应当解决的错误来对待（桥接外部类型与协议时请使用新类型包装器）。

---

## 错误处理 {#error-handling}

- `Result<T, E>` —— 完全相同的 API（`map`、`map_err`、`and_then`、`or_else`、`unwrap`、`unwrap_or_else`、`?`）。
- `Option<T>` → `Maybe<T>` —— 完全相同的 API。
- 类似 `thiserror` 的错误和类型：在你的和类型上显式实现 `Display`（以及 `Debug`）（在常规编译路径中，内置派生会展开 `Clone`、`Hash`、`PartialEq`、`Eq`，以及记录类型上的 `Ord`/`Default`；`@derive(Debug, Display, Error)` 目前会发出 `W0507`）。
- `anyhow::Error`：使用 `core.base.result.Error`（也导出为 `core.base.Error` —— 携带 `message: Text` 的轻量级兜底错误），并在需要精细区分的场景搭配自定义类型化错误。

**`throws(E)`**：用于声明函数可能抛出特定类型的错误 —— 类似 Swift 6。函数体内使用 `throw E`，向上传播使用 `?`。

**`try { } recover { } finally { }`**：结构化错误处理。类似语句级别的 `match` 代码块，并带有必定执行的清理块。

---

## 迭代器 {#iterators}

心智模型相同。每个集合类型都提供 `.iter()`、`.iter_mut()`、`.into_iter()`。所有组合子（`map`、`filter`、`fold` 等）一应俱全。请参阅[标准库 → base → Iterator](/zh/docs/stdlib/base#iterator-and-adapters)。

---

## 宏 {#macros}

不再使用 `!`。一切编译期构造均使用 `@`：

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // 函数调用 + 格式化字面量
let s = f"hi {x}";             // 通过格式化字面量生成 Text
let xs = [1, 2, 3];            // 列表字面量，完全不需要宏
@derive(Clone)
type Foo is { ... };            // 属性
```

**编写自定义过程宏**：使用 `meta fn` + `quote { ... }`。请参阅[元编程](/zh/docs/language/meta/overview)。

---

## 异步 {#async}

- `async fn`、`.await`、`Future<Output = T>` —— 相同。
- `tokio::spawn` → `spawn`。
- `tokio::task::JoinHandle` → `JoinHandle<T>`。
- `futures::select!` → `select { ... }` —— 无需宏，是原生关键字表达式。
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)`（无界通道则使用 `channel<T>()`）。
- `tokio::time::sleep` → `sleep(duration).await`。
- `async_scoped` / `tokio_scoped` → 内置 `nursery { ... }` —— 完整的结构化并发。
- 无需为 async-trait 手动装箱 `Pin<Box<Future>>` —— 协议原生支持异步方法。

---

## No-std / 嵌入式 {#no-std-embedded}

`Verum.toml`（也接受 `verum.toml`）：

```toml
[language]
profile = "systems"          # 允许使用 unsafe 与裸指针

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # 或在代码中使用 @cfg(runtime = "embedded")
```

不再需要 `#![no_std]`，而是声明 `systems` 配置文件，并用 `@cfg(runtime = "embedded")` 门控需要分配器的代码。Verum 的标准库统一组织在 `core` 下；当嵌入式运行时配置激活时，依赖操作系统的运行时层会被省略，嵌入式代码以栈或自定义分配器存储为目标。

---

## Unsafe {#unsafe}

`unsafe { ... }` 代码块、`unsafe fn`、`extern "C"` 代码块 —— 形态相同。此外新增 `&unsafe T` 作为显式引用层级（持有它不需要包裹在 `unsafe` 块中；解引用它才需要 `unsafe`）。

---

## 验证 —— 全新的维度 {#verification-the-new-part}

这正是 Verum 存在的意义。Rust 中没有等价功能。

**精化类型**：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

类型系统会拒绝无法证明 `b != 0` 的调用方。形式化验证引擎会在力所能及之处自动完成证明；控制流分析会沿控制流收窄类型；在编译器无法证明的位置，你会收到一份附带反例的详细诊断报告。

**契约**：

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // 静态验证
{ ... }
```

循序渐进地引入验证：
1. 从 `@verify(runtime)` 起步 —— 将精化作为运行时断言。
2. 在关键不变量处添加精化类型。
3. 升级至 `@verify(formal)` —— 由形式化验证引擎证明所有验证义务。
4. 按需进一步升级：使用 `@verify(thorough)` 进行强制性的不变量、帧条件与终止性检查，使用 `@verify(reliable)` 进行独立双引擎交叉验证，或使用 `@verify(certified)` 生成经内核检查的可导出证明证书。

请参阅[渐进式验证](/zh/docs/verification/gradual-verification)。

---

## 工具链 {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test`（兼容 libtest 风格的标志集；见下文） |
| `cargo bench` | `verum bench`（时间预算采样、性能基线） |
| `proptest!` macro | `@property fn(args)` 属性 —— 内置，无需额外 crate |
| `cargo-llvm-cov` | `verum test --coverage`（插桩函数计数器；磁盘 / `llvm-cov` 导出尚未实现） |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml`（也接受 `verum.toml`） |
| `Cargo.lock` | `Verum.lock`（也接受 `verum.lock`） |
| `rustup` | 无需 —— `verum` 是单个自包含二进制文件 |

---

## 测试 {#testing}

Verum 的测试能力直接内置于 `verum` 二进制文件中 —— 无需单独安装 `proptest`、`criterion` 或 `insta` 等 crate（`verum test --coverage` 还会附带基础的函数计数器插桩，不过磁盘 / `llvm-cov` 导出尚未实现）。整体使用方式大致与 libtest 相似，同时原生支持基于属性的测试：

```rust
// Rust —— 需要引入独立 crate
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum —— 内置支持
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

主要差异：

- **没有 `#[cfg(test)]`** —— 测试存放在 `tests/` 目录下，从不内联在源码中。按文件组织取代了 `mod tests` 样板代码。
- **没有 `proptest!` 宏块** —— `@property` 只是加在普通函数上的普通属性。精化类型会直接驱动数据生成器，省去了绝大部分 `Strategy` 样板代码。
- **内置回归数据库** —— 失败的随机种子会持久化到 `target/test/pbt-regressions.json` 并在后续测试中优先回放；可将其提交以获得永久 CI 覆盖。不再需要类似 `proptest-regressions/` 的独立文件。
- **内置性能基线** —— 二进制文件自带 `verum bench --save-baseline main`、`--baseline main`、`--noise-threshold 5.0`。输出格式涵盖 `table`、`json`、`csv` 和 `markdown`。
- **输出格式**：`--format pretty | terse | json | junit | tap | sarif`。无需 `cargo2junit` 或 `tap-junit` 等适配器。

完整参考请参阅 **[工具链 → 测试](/zh/docs/tooling/testing)**；**[教程 → 测试实战](/zh/docs/tutorials/testing-walkthrough)** 中的演练则对应了 Rust 开发者熟悉的测试驱动开发流程。

---

## 常见初期困惑 {#common-first-pain-points}

1. **“为什么没有生命周期？”** —— CBGR 在运行时处理大多数情况。需要编译器保证零开销时，请使用 `&checked T`。
2. **“为什么构造器要用点号？”** —— 变体与关联函数都位于类型的命名空间下（`Shape.Circle { ... }`、`List.new()`）。这在记录、和类型与协议间保持一致。
3. **“`cargo add` 在哪里？”** —— `verum deps add <dep>`。依赖操作动词位于 `deps` 下（`add` / `remove` / `update` / `list`），注册表操作动词则位于 `package` 下（`publish` / `search` / `install`）。
4. **“如何表示 `Box<dyn Trait>`？”** —— `Heap<dyn Protocol>`。
5. **“`mem::replace` / `mem::take` 在哪里？”** —— `core.base.memory.replace`（也可通过 `core.intrinsics.memory.replace` 访问）会原地替换一个值并返回旧值；`core.base.memory.take` 会用 `T.default()` 替换实现了 `Default` 的值并返回旧值。`Maybe<T>` 也提供了 `take(&mut self) -> Maybe<T>`。（注意 `List.take(n)` 与此无关 —— 它返回前 `n` 个元素。）
6. **“为什么用 `f"{x}"` 而不是 `format!("{x}")`？”** —— 格式化字符串是字面量，而非宏，由编译器直接校验。

---

## 延伸阅读 {#see-also}

- **[语言概览](/zh/docs/getting-started/tour)** —— 10 分钟速成教程。
- **[工程原则](/zh/docs/foundations/principles)** —— 为什么 Verum 做出了不同的设计选择。
- **[渐进式验证谱系](/zh/docs/verification/gradual-verification)** —— Rust 所不具备的能力。
