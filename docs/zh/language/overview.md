---
sidebar_position: 1
title: "语言概览"
description: "Verum 语言全貌图谱——词法结构、类型、内存、上下文、计算属性、元编程与证明。"
locale: "zh"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/zh/docs/language/overview"
---

# 语言参考 — 概览 {#language-reference-overview}

本节是 Verum 语言表层结构的**规范性描述**。若本节内容与[语法规范参考](/zh/docs/reference/grammar-ebnf)存在不一致，以语法规范为准——此处记录的一切均对应语法规范中的一条产生式。

如果您刚刚接触 Verum，建议先阅读**[心智模型与对照指南](/zh/docs/getting-started/mental-model)**，用 5 分钟并排了解核心范式转变，或者体验动手教程**[入门指南 → 快速导览](/zh/docs/getting-started/tour)**。需要查阅某项特性的精确规则时，随时回到这里。

## 语言的七个同心层次 {#the-seven-concentric-layers-of-the-language}

Verum 的具体语法堆叠为**七个**概念层次（第 0 层至第 6 层）。每一层相互正交，每一层都增添一种精确的语义。

| 层次 | 名称 | 代表性形式 |
|-------|------|----------------------------------------------------------------------|
| **6** | 证明 DSL | `theorem`、`lemma`、`tactic`、`calc`、`forall`、`exists` |
| **5** | 元编程 | `meta fn`、`quote { … }`、`@`-宏、`@cfg`、拼接（splice） |
| **4** | 上下文、属性与能力 | `using [...]`、`provide`、`with [...]`、`throws(...)`、`pure fn`、`@verify` |
| **3** | 内存 | 默认按值复制、`affine` / `linear`、`&T`、`&checked T`、`&unsafe T`、CBGR |
| **2** | 类型 | 精化类型、依赖类型、协议、高阶类型 (HKT)、泛型 |
| **1** | 表达式 | 控制流、模式匹配、闭包、推导式 |
| **0** | 词法 | 字面量、标识符、运算符、3 个核心保留关键字 |

```mermaid
flowchart BT
    L0["第 0 层 — 词法<br/><i>字面量 · 标识符 · 3 个核心保留关键字</i>"]
    L1["第 1 层 — 表达式<br/><i>控制流 · 模式匹配 · 闭包</i>"]
    L2["第 2 层 — 类型<br/><i>精化类型 · 依赖类型 · 协议 · 高阶类型</i>"]
    L3["第 3 层 — 内存<br/><i>按值复制 · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["第 4 层 — 上下文、属性与能力<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["第 5 层 — 元编程<br/><i>meta fn · quote · @-宏 · @cfg</i>"]
    L6["第 6 层 — 证明 DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

您可以在任意层次上高效地编写 Verum 代码。第 0–1 层为您提供了干净的面向表达式的系统语言，默认按值复制，第一天上手即可免去与借用检查器纠缠。加入第 2 层以获得更强的不变量，加入第 3 层以实现零开销引用控制与 `affine`/`linear` 资源管理，加入第 4 层以获得显式运行时依赖注入（`using [...]`）与能力缩减（`with [...]`）。第 5–6 层为按需启用——您只为实际使用的特性付出代价。

## 选择合适的抽象 {#choosing-the-right-abstraction}

| 需求 | 语言构造 | 语法示例 |
|---|---|---|
| 具名数据字段（struct） | 记录类型 | `type User is { id: Int, name: Text };` |
| 封闭的可选变体集合（enum / ADT） | 和类型 | `type State is Idle \| Running(Int);` |
| 零开销的独立领域包装类型 | 新类型 | `type UserId is (Int);` |
| 受谓词约束的值 | 精化类型 | `type Port is Int { self >= 1 && self <= 65535 };` |
| 不可静默复制或丢弃的资源 | `affine` / `linear` 类型 | `type affine FileHandle is { fd: Int };` |
| 多态行为契约 | 协议 | `type Hash is protocol { fn hash(&self) -> Int; };` |
| 运行时依赖注入（可模拟、限定作用域） | 上下文 + `using` / `provide` | `fn load() using [Database, Logger]` |
| 编译期方法与权限缩减 | 能力限制 | `conn: Connection with [Read]` |

:::info{title="上下文 vs 计算属性（无代数效应）"}
Verum 有意将**运行时依赖注入**与**编译期副作用追踪**分离，并且**不**使用代数效应（algebraic effects）：

| 机制 | 语法 | 建模对象 | 阶段 |
|-----------|--------|----------------|-------|
| **上下文系统** | `context`、`provide`、`using [...]` | 可替换的运行时依赖（`Database`、`Logger`、`FileSystem`、`Clock`） | 运行时（显式依赖注入） |
| **计算属性** | 自动推断（`Pure`、`IO`、`Async`、`Fallible`、`Mutates` 等）；由 `pure fn` 检查 | 在函数体及其被调用者中观察到的副作用 | 编译期（`0 ns`） |

切勿混淆两者：`using [...]` 列出的是*运行时必须提供哪些服务*，而计算属性描述的是*编译器推断一个函数执行了哪些操作*。
:::

## 本节页面导航 {#pages-in-this-section}

### 词法与句法结构 {#lexical-syntactic-structure}

- **[语法](/zh/docs/language/syntax)** — Verum 程序的词法与句法形态：关键字、字面量、运算符、路径、契约与顶层项。
- **[带标签字面量](/zh/docs/language/tagged-literals)** — `sql#`、`json#`、`rx#` 及其他带编译期语法校验的标签。

### 类型系统 {#the-type-system}

- **[类型](/zh/docs/language/types)** — 统一的 `type ... is` 语法：原始类型、记录、变体、元组、数组、切片、函数、泛型与能力类型。
- **[精化类型](/zh/docs/language/refinement-types)** — 谓词子类型，在编译期由 SMT 检查。
- **[依赖类型](/zh/docs/language/dependent-types)** — Σ-类型、依赖函数参数、立方路径类型以及值索引类型族。
- **[线性类型](/zh/docs/language/linearity)** — 用于“恰好一次”和“至多一次”资源的 `linear` 与 `affine` 类型，在编译期以零运行时开销强制执行。
- **[宇宙层级](/zh/docs/language/universes)** — `Type(n)` / `Prop` 层级体系、证明无关性、宇宙多态性与层级算术（`max`）。
- **[行多态性](/zh/docs/language/row-polymorphism)** — 开放记录类型 `{ x: Int | r }` 及当前实现边界。
- **[张量类型](/zh/docs/language/tensor-types)** — 带形状类型的 CPU 张量（`tensor<3, 224, 224> Float32`），具备编译期形状与广播检查，以及 `core.math.tensor` 中动态运行时形状的 `Tensor<Float32>`。
- **[协议](/zh/docs/language/protocols)** — Verum 的接口：方法、关联类型、GAT（泛型关联类型）、特化与否定约束。
- **[泛型](/zh/docs/language/generics)** — 类型参数、约束、Kind 标注、二阶多态函数、高阶类型 (HKT) 与宇宙多态性。
- **[类型属性](/zh/docs/language/type-properties)** — 编译期类型元数据：`T.size`、`T.alignment`、`T.stride`、`T.name`。
- **[能力类型](/zh/docs/language/capability-types)** — `Database with [Read]`，类型级别的访问控制缩减。

### 代码组织 {#code-organisation}

- **[函数](/zh/docs/language/functions)** — 定义、修饰符（`pure`、`meta`、`async`、`cofix`、`unsafe`）、计算属性、生成器（`fn*`）、`throws(...)`、`using [...]` 与契约子句（`requires`、`ensures`、`where ensures`）。
- **[模式](/zh/docs/language/patterns)** — 完整的模式语法：字面量、通配符、变体、记录、切片、范围、`is` 类型测试、或/与模式以及守卫模式。
- **[主动模式](/zh/docs/language/active-patterns)** — 用户自定义模式匹配器：全模式 `Even()`、参数化模式 `InRange(0, 100)()`、部分模式 `ParseInt()(n)`。
- **[解构](/zh/docs/language/destructuring)** — `let` 左侧、赋值及参数中的模式；`let else` 与 `if let` 链。
- **[推导式](/zh/docs/language/comprehensions)** — 具有统一子句语法的列表、流、映射、集合及生成器推导式。
- **[量词](/zh/docs/language/quantifiers)** — 用于规范与证明的 `forall` 和 `exists` 表达式。
- **[余模式与余归纳](/zh/docs/language/copatterns)** — `cofix` 函数、通过观察定义的无限数据以及生产性（productivity）。

### 内存 {#memory}

- **[内存模型](/zh/docs/language/memory-model)** — 默认按值复制、`Heap<T>` / `Shared<T>`、`affine` / `linear` 所有权、值复制深度与分配器架构。
- **[引用](/zh/docs/language/references)** — 三级引用系统 `&T`、`&checked T`、`&unsafe T`。
- **[CBGR](/zh/docs/language/cbgr)** — CBGR（基于能力与代际的引用）：Tier 0 背后的运行时机制。

### 模块与上下文 {#modules-contexts}

- **[模块](/zh/docs/language/modules)** — `mount`、可见性级别、一致性与 cog。
- **[上下文系统](/zh/docs/language/context-system)** — `context`、`provide`、`layer` 与 `using [...]` 依赖注入：否定、条件、变换和别名上下文；上下文组。

### 计算 {#computation}

- **[异步与并发](/zh/docs/language/async-concurrency)** — `async` / `.await`、`select`、`nursery`、`spawn`、`yield`、`for await`、流组合子与结构化并发。
- **[错误处理](/zh/docs/language/error-handling)** — `Result<T, E>`、类型化 `throws(...)`、`try` / `recover` / `finally`、`defer` / `errdefer` 与 `let else`。
- **[元编程](/zh/docs/language/meta/overview)** — `meta fn`、`quote { ... }`、N 阶段拼接、Token 树与通过 `@` 前缀定义的用户宏。
- **[证明 DSL](/zh/docs/language/proof-dsl)** — 定理、引理、策略、演算证明以及 `by auto` / `by smt`。

### 边界 {#boundaries}

- **[属性](/zh/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、`@cfg`、`@specialize` 及完整的属性词汇表。
- **[FFI](/zh/docs/language/ffi)** — `extern "C"` 块与带有内存访问契约（`memory_effects`）、线程安全、错误协议与所有权的 `ffi { ... }` 边界。

## 页面与语法规范的对应关系 {#relating-pages-to-grammar}

本节中的每个页面都对应[语法规范参考](/zh/docs/reference/grammar-ebnf)中的产生式：

| 特性 | 页面 | 语法规范章节与产生式 |
|---------------------------------------|-----------------------------|---------------------------------|
| 词法层 | 语法、带标签字面量 | §1（词法语法） |
| 核心类型 | 类型 | §2.3 (`type_def`)、§2.8 (`type_expr`) |
| 精化谓词 | 精化类型 | §2.3 (`type_refinement`) |
| Σ-类型、依赖参数、路径 | 依赖类型 | §2.3 (`sigma_bindings`)、§2.8 (`callable_input`、`path_type_expr`、`dependent_app_type`) |
| 线性（`linear`、`affine`） | 线性类型 | §2.3 (`linearity_qualifier`) |
| 宇宙层级 | 宇宙层级 | §2.4.1 (`universe_type`、`universe_level_expr`) |
| 行多态性 | 行多态性 | §2.8 (`record_type`) |
| 张量类型与字面量 | 张量类型 | §2.8 (`generic_type`)、§2.12 (`tensor_literal_expr`) |
| 协议 | 协议 | §2.3 (`protocol_def`)、§2.5、§2.18 |
| 泛型、约束 | 泛型 | §2.4、§2.4.1–2.4.8 |
| `T with [Read]` | 能力类型 | §2.8 (`capability_type`) |
| 函数 | 函数 | §2.4 (`function_def`、`throws_clause`、`function_contract_clause`) |
| 模式语法 | 模式 | §2.14 |
| 主动模式 | 主动模式 | §2.14 (`active_pattern`)、§2.14.1 (`pattern_def`) |
| `forall` / `exists` | 量词 | §2.19.9 |
| 推导式与流 | 推导式 | §2.11 (`stream_expr`)、§2.12 (`comprehension_expr`) |
| 余模式 | 余模式与余归纳 | §2.4 (`copattern_body`) |
| 三级引用 | 引用、CBGR | §2.8 (`managed_reference_type`、`checked_reference_type`、`unsafe_reference_type`) |
| 模块与可见性 | 模块 | §2.1、§2.2 |
| 上下文系统 | 上下文系统 | §2.1 (`layer_def`)、§2.4 (`context_clause`)、§2.6 |
| 异步、nursery、select | 异步与并发 | §2.12.1.1、§2.12.2、§2.12.3 |
| `try` / `recover` / `finally` | 错误处理 | §2.12.1、§2.13 |
| `meta fn`、`quote`、拼接 | 元编程 | §2.4、§2.12.0.1、§2.16 |
| 定理、策略、演算证明 | 证明 DSL | §2.19 |
| `@derive`、`@verify` 等 | 属性 | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`、`extern_block`) |

## 核心词汇表 {#core-vocabulary}

| 术语 | 含义 |
|----------------------------|---------|
| **项（Item）** | 顶层声明：函数、类型、`implement`、`const`、`static`、`module`、`context`、`layer`、`ffi`、`pattern`、`theorem`、`axiom` 或带属性项。 |
| **精化（Refinement）** | 附加到类型上的谓词（`Int { self >= 0 }`）。该类型的每个值都必须满足它；在验证时由 SMT 静态校验。 |
| **协议（Protocol）** | 接口：一组方法、关联类型、常量和公理签名。使用 `implement ... for ...` 实现。 |
| **上下文（Context）** | 通过 `context` 声明并通过 `provide` / `using [...]` 注入的类型化运行时依赖。显式声明；无隐式全局状态。 |
| **计算属性（Computational property）** | 编译期推断的副作用分类（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent` 等），以 `0 ns` 运行时开销追踪。区别于上下文系统。 |
| **能力（Capability）** | 类型级权限（`Database with [Read, Write]`），通过单调缩减来收窄某个值上可调用的方法。 |
| **Cog** | 包——带有 `verum.toml` 清单的可分发 Verum 代码单元。 |
| **层级（Tier）** | 三级引用模型中的级别：`&T`（Tier 0）、`&checked T`（Tier 1）、`&unsafe T`（Tier 2）。 |
| **CBGR** | CBGR（基于能力与代际的引用）—— Verum 的默认内存安全机制（目标检查开销预算 `< 15 ns`；当逃逸分析将其提升为 `&checked T` 时消除至 `0 ns`）。 |
| **VBC** | VBC（Verum 字节码）—— 语言的统一中间表示，可直接解释执行或通过 LLVM 降级为原生机器码。 |
| **阶段（Stage）** | 元编程层级：`0` = 运行时，`1` = `meta fn`，`N` = `meta(N) fn`。每个 `quote` 以阶段 `N − 1` 为目标。 |
| **框架公理（Framework axiom）** | 通过 `@framework(identifier, "citation")` 假设的外部结果。每次使用都会出现在 `verum audit --framework-axioms` 中——不存在隐藏公理。 |
| **内核（Kernel）** | `verum_kernel` —— LCF 风格的可信证明检查器。每个策略、SMT 后端和繁饰步骤都会生成一个由内核重新检查的证明项。它是除宿主工具链和已注册框架公理之外，**Verum 可信计算基中唯一的验证器**。 |
| **TCB** | 可信计算基（Trusted Computing Base）—— 其缺陷可能导致接受错误定理的组件集合：宿主工具链 + `verum_kernel` + 已注册的框架公理（可通过 `verum audit --framework-axioms` 枚举）。 |

## 阅读约定 {#reading-conventions}

- `verum` 代码块用于说明——为求简洁，部分示例省略了外围声明或上下文子句。完整示例会标有 `// complete`。
- 语法片段（EBNF）是[语法规范参考](/zh/docs/reference/grammar-ebnf)中的片段。
- `→` 表示编译或求值方向。
- `⊢` 表示类型检查判断。
- 层级标注 `(layer 2)` 指示某特性位于七层栈中的哪一层。

## 进入本节的三条路径 {#three-ways-to-enter-the-section}

- **偏向系统编程的读者**：从 **[心智模型与对照指南](/zh/docs/getting-started/mental-model)** → **[语法](/zh/docs/language/syntax)** → **[类型](/zh/docs/language/types)** → **[内存模型](/zh/docs/language/memory-model)** → **[引用](/zh/docs/language/references)** 开始。
- **偏向类型理论的读者**：从 **[类型](/zh/docs/language/types)** → **[精化类型](/zh/docs/language/refinement-types)** → **[依赖类型](/zh/docs/language/dependent-types)** → **[证明 DSL](/zh/docs/language/proof-dsl)** 开始。
- **偏向并发编程的读者**：从 **[异步与并发](/zh/docs/language/async-concurrency)** → **[上下文系统](/zh/docs/language/context-system)** → **[余模式与余归纳](/zh/docs/language/copatterns)** 开始。

各页面之间相互交叉引用；并没有严格的线性阅读顺序。

## 每层的最小良构程序 {#a-smallest-well-formed-program-per-layer}

### 第 0–1 层 — 表达式与内建函数 {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` 是一个不需要上下文的内建函数；运行时依赖（`Database`、`Logger`、`Clock` 等）在 `using [...]` 子句中显式声明——见下文第 4 层。

### 添加第 2 层 — 精化类型 {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### 添加第 3 层 — 引用 {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### 添加第 4 层 — 上下文与能力 {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

此处 `using [FileSystem]` 声明了运行时依赖（上下文系统），`throws(IoError)` 声明了类型化错误边界，而编译器单独在编译期以零运行时开销推断出计算属性（`IO`、`Fallible`）。

### 添加第 5 层 — 元编程 {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### 添加第 6 层 — 证明 {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

每一个程序——从 `print("hi")` 到形式化验证的系统——都是这七个层次中某个子集的组合。请按您的项目需求顺序逐步学习它们。

## 准备好了吗？ {#ready}

在**[心智模型与对照指南](/zh/docs/getting-started/mental-model)**中回顾快速语法映射，或直接深入**[语法](/zh/docs/language/syntax)**。
