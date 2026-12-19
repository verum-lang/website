---
sidebar_position: 1
title: 语言概览
description: Verum 语言表层结构的全景图——词法、类型、副作用、内存等。
locale: "zh"
canonicalId: "language/overview"
canonicalSha256: "b7fe269e657952b3"
slug: "/zh/docs/language/overview"
---

# 语言参考——概览 {#language-reference-overview}

本节是 Verum 语言表层结构的**规范性说明**。当本节内容与[文法参考](/zh/docs/reference/grammar-ebnf)不一致时，以文法为准——但两者原则上不应存在分歧。此处记录的每一项特性在文法中都有对应的产生式。

如果你想快速浏览语言全貌，请阅读[快速开始 → 语言导览](/zh/docs/getting-started/tour)。
如果你想了解某项特性背后的机制，这里正是你要找的地方。

## 语言的同心层级 {#the-concentric-layers-of-the-language}

Verum 的具体语法按六个概念层级堆叠而成。每一层相互独立，并各自引入一种精确的语义。

| 层级 | 名称 | 代表性语法形式 |
|-------|------|----------------|
| **6** | 证明 DSL | `theorem`、`lemma`、`tactic`、`calc`、`forall`、`exists` |
| **5** | 元编程 | `meta fn`、`quote { … }`、`@`-宏、`@cfg`、拼接（splice） |
| **4** | 上下文与能力 | `using [...]`、`with [...]`、`throws`、`@verify` |
| **3** | 内存 | `&T`、`&checked T`、`&unsafe T`、CBGR（基于能力与代际的引用） |
| **2** | 类型 | 精化类型、依赖类型、协议、HKT、泛型 |
| **1** | 表达式 | 控制流、模式匹配、闭包、推导式 |
| **0** | 词法 | 字面量、标识符、运算符、3 个保留关键字 |

```mermaid
flowchart BT
    L0["第 0 层 — 词法<br/><i>字面量 · 标识符 · 3 个保留关键字</i>"]
    L1["第 1 层 — 表达式<br/><i>控制流 · 模式匹配 · 闭包</i>"]
    L2["第 2 层 — 类型<br/><i>精化 · 依赖 · 协议 · HKT</i>"]
    L3["第 3 层 — 内存<br/><i>&T · &checked T · &unsafe T · CBGR</i>"]
    L4["第 4 层 — 上下文与能力<br/><i>using · with · throws · @verify</i>"]
    L5["第 5 层 — 元编程<br/><i>meta fn · quote · @-宏 · @cfg</i>"]
    L6["第 6 层 — 证明 DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

你可以在任意层级编写 Verum 代码。仅使用第 0–1 层，就能获得一门简洁的、面向表达式的系统语言。加上第 2 层，即可获得更强的类型约束。加上第 4 层，即可显式声明上下文需求与能力。最上面的两层是按需选用的——你只需为你使用的部分付出代价。

## 本节页面导航 {#pages-in-this-section}

### 词法与句法结构 {#lexical-syntactic-structure}

- **[语法](/zh/docs/language/syntax)** — Verum 程序的词法与句法形态：关键字、字面量、运算符与顶层声明项。
- **[标记字面量](/zh/docs/language/tagged-literals)** — `sql#`、`json#`、`rx#` 及约 40 种支持编译期校验的标记。

### 类型系统 {#the-type-system}

- **[类型](/zh/docs/language/types)** — 类型文法：基础类型、记录类型、变体、元组、函数与泛型。
- **[精化类型](/zh/docs/language/refinement-types)** — 谓词子类型，在编译期由 SMT 进行检查。
- **[依赖类型](/zh/docs/language/dependent-types)** — Σ 类型、Π 类型、路径类型、索引精化与值依赖泛型。
- **[线性类型](/zh/docs/language/linearity)** — 用于“恰使用一次 / 至多使用一次”资源的 `linear` 与 `affine` 类型，在编译期强制检查，运行时零开销。
- **[宇宙层级](/zh/docs/language/universes)** — `Type(n)` / `Prop` 宇宙层级、证明无关性、宇宙多态以及层级算术（`max`、`imax`）。
- **[行多态](/zh/docs/language/row-polymorphism)** — 开放记录类型 `{ x: Int | r }` 目前可通过解析，但尚不施加约束；lacks 谓词与管道展开（pipe-splat）尚未实现。在依赖它进行构建前，请先查阅状态表。
- **[张量类型](/zh/docs/language/tensor-types)** — 带形状类型的多维数组（`Tensor<Float32, [3, H, W]>`），具备编译期形状检查与零运行时形状开销。
- **[协议](/zh/docs/language/protocols)** — Verum 的接口机制：方法、关联类型、GAT、特化（specialisation）与负向约束。
- **[泛型](/zh/docs/language/generics)** — 类型参数、约束、种（kind）标注、二阶多态（rank-2）函数、HKT 与宇宙多态。
- **[类型属性](/zh/docs/language/type-properties)** — 编译期类型元数据：`T.size`、`T.alignment`、`T.name`。
- **[能力类型](/zh/docs/language/capability-types)** — `Database with [Read]`，类型级别的访问控制衰减。

### 代码组织 {#code-organisation}

- **[函数](/zh/docs/language/functions)** — 定义、修饰符（`pure`、`meta`、`async`、`cofix`、`unsafe`）、生成器（`fn*`）、`throws`、`using`、`where ensures`。
- **[模式](/zh/docs/language/patterns)** — 完整的模式文法：字面量、通配符、变体、记录、切片、范围、`is` 类型测试、或/与模式、守卫模式。
- **[主动模式](/zh/docs/language/active-patterns)** — 用户自定义模式匹配器：全匹配 `Even()`、参数化 `InRange(0, 100)()`、部分匹配 `ParseInt()(n)`。
- **[解构](/zh/docs/language/destructuring)** — `let` 左侧、赋值及参数中的模式；`let else` 与 if-let 链。
- **[推导式](/zh/docs/language/comprehensions)** — 列表、流、映射、集合与生成器推导式，采用统一的子句语法。
- **[量词](/zh/docs/language/quantifiers)** — 用于规约与证明的 `forall` 和 `exists` 表达式。
- **[余模式与余归纳](/zh/docs/language/copatterns)** — `cofix` 函数、通过观测定义无限数据以及生产性（productivity）。

### 内存 {#memory}

- **[内存模型](/zh/docs/language/memory-model)** — 所有权、移动、借用、生命周期与代际标记。
- **[引用](/zh/docs/language/references)** — 三层引用体系 `&T`、`&checked T`、`&unsafe T`。
- **[CBGR](/zh/docs/language/cbgr)** — CBGR（基于能力与代际的引用）：Tier 0 背后的运行时机制。

### 模块与上下文 {#modules-contexts}

- **[模块](/zh/docs/language/modules)** — `mount`、可见性级别、协议一致性（coherence）与 cog。
- **[上下文系统](/zh/docs/language/context-system)** — `using [...]` 依赖注入；负向、条件、变换、命名上下文以及上下文组。

### 计算 {#computation}

- **[异步与并发](/zh/docs/language/async-concurrency)** — `async` / `await`、`select`、`nursery`、`spawn`、`yield`、`for await`、流组合子与结构化并发。
- **[错误处理](/zh/docs/language/error-handling)** — `Result`、带类型的 `throws`、`try`/`recover`/`finally`、`defer` / `errdefer`、`let else`。
- **[元编程](/zh/docs/language/meta/overview)** — `meta fn`、`quote { ... }`、N 阶段拼接、token 树以及通过 `@` 前缀定义的用户宏。
- **[证明 DSL](/zh/docs/language/proof-dsl)** — 定理、引理、策略（tactic）、等式演算证明、`by auto` / `by smt`。

### 边界 {#boundaries}

- **[属性](/zh/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、`@cfg`、`@specialize` 及完整的属性词汇表。
- **[FFI](/zh/docs/language/ffi)** — `extern "C"` 块、带有内存副作用、线程安全性、错误协议与所有权标注的 `ffi { ... }`。

## 页面与文法的对应关系 {#relating-pages-to-grammar}

本节的每一页都对应一个或多个文法产生式。快速跳转表如下：

| 特性 | 页面 | 文法章节 |
|------|------|----------|
| 词法层 | 语法、标记字面量 | §1（词法文法） |
| 核心类型 | 类型 | §2.3, 2.8 |
| 精化谓词 | 精化类型 | §2.3 (type_refinement) |
| Σ / Π / 路径类型 | 依赖类型 | §2.3 (sigma_bindings, path_type, pi_type) |
| 线性（`linear`、`affine`） | 线性类型 | §2.4 (linearity_qualifier) |
| 宇宙层级 | 宇宙层级 | §2.7 (universe_type, universe_level_expr) |
| 行多态 | 行多态 | §2.5 (record_type, row_extension) |
| 张量类型 | 张量类型 | §2.7 (tensor_type_expr) |
| 协议 | 协议 | §2.5 + 2.18 |
| 泛型、约束 | 泛型 | §2.4 + 2.4.x |
| `T with [Read]` | 能力类型 | §2.8 (capability_type) |
| 函数 | 函数 | §2.4 |
| 模式文法 | 模式 | §2.14 |
| 主动模式 | 主动模式 | §2.14 + 2.14.1 |
| `forall` / `exists` | 量词 | §2.19.9 |
| 推导式与流 | 推导式 | §2.10, 2.11 |
| 余模式 | 余模式与余归纳 | §2.4 (copattern_body) |
| 三层引用 | 引用、CBGR | §2.8 (managed/checked/unsafe ref) |
| 模块与可见性 | 模块 | §2.1, 2.2 |
| 上下文系统 | 上下文系统 | §2.4, 2.6 |
| 异步、nursery、select | 异步与并发 | §2.12.1, 2.12.2, 2.12.3 |
| `try` / `recover` / `finally` | 错误处理 | §2.12.1, 2.13 |
| `meta fn`、`quote`、拼接 | 元编程 | §2.4, 2.12.0.1, 2.16 |
| 定理、策略、演算证明 | 证明 DSL | §2.19 |
| `@derive`、`@verify` 等 | 属性 | §2.1 (attribute_item) |
| FFI | FFI | §2.7 |

## 核心词汇 {#core-vocabulary}

| 术语 | 含义 |
|------|------|
| **声明项（Item）** | 顶层声明：函数、类型、implement、常量、模块、上下文、协议、FFI、属性的实现。 |
| **精化（Refinement）** | 附着在类型上的谓词。该类型的每个值都必须满足该谓词；在编译期由 SMT 进行验证。 |
| **协议（Protocol）** | 接口：一组方法与关联类型签名，通过 `implement ... for ...` 实现。 |
| **上下文（Context）** | 通过 `using [...]` 注入函数的带类型能力。显式声明，不存在隐藏的全局状态。 |
| **能力（Capability）** | 类型级权限：`T with [Read, Write]` 收窄对 `T` 可执行的操作集合。 |
| **Cog** | 包——带有 `verum.toml` 清单的可分发 Verum 代码单元。 |
| **层级（Tier）** | 三层引用模型中的一个层级：`&T`（Tier 0）、`&checked T`（Tier 1）、`&unsafe T`（Tier 2）。 |
| **CBGR** | CBGR（基于能力与代际的引用）——默认的内存安全机制。每次检查耗时 1.2–1.7 ns（在负载机器上测得，因而属于下界；目标 ≤ 15 ns）。 |
| **VBC** | VBC（Verum 字节码）——语言的统一中间表示（IR），既可解释执行，也可通过 LLVM 编译为原生代码。 |
| **阶段（Stage）** | 元编程层级：0 = 运行时，1 = 第一元阶段，N = 元-元-…阶段。每次 `quote` 均以第 N − 1 阶段为目标。 |
| **框架公理（Framework axiom）** | 通过 `@framework(identifier, "citation")` 假设引入的外部结论。每次使用都会在 `verum audit --framework-axioms` 中列出——不存在隐藏公理。 |
| **内核（Kernel）** | `verum_kernel`——LCF 风格的可信检查器。每个策略、SMT 后端与繁饰（elaboration）步骤都会生成一个证明项，由内核重新检查。除 Rust 工具链与已登记的公理外，它是 **Verum 可信计算基的唯一成员**。 |
| **TCB** | 可信计算基（Trusted Computing Base）——其缺陷可能导致接受错误定理的组件集合。对于 Verum 而言，即：Rust 工具链 + `verum_kernel` + 已登记的框架公理，可通过 `verum audit --framework-axioms` 枚举。 |

## 阅读约定 {#reading-conventions}

- `verum` 代码块仅作示意之用——部分示例可能为简洁起见省略上下文子句或精化条件。完整可运行的示例会在代码注释中标明 `// complete`。
- 文法片段（EBNF）直接摘自[文法参考](/zh/docs/reference/grammar-ebnf)。
- `→` 表示编译或求值方向。
- `⊢` 表示类型检查判定（judgement）。
- 特性旁标注的层级说明 `(layer 2)` 表示该特性位于六层栈中的哪一层。

## 进入本节的三条路径 {#three-ways-to-enter-the-section}

- **偏重系统的读者**：依次阅读
  **[语法](/zh/docs/language/syntax)** → **[类型](/zh/docs/language/types)**
  → **[内存模型](/zh/docs/language/memory-model)** → **[引用](/zh/docs/language/references)**。
- **偏重类型论的读者**：依次阅读
  **[类型](/zh/docs/language/types)** → **[精化类型](/zh/docs/language/refinement-types)**
  → **[依赖类型](/zh/docs/language/dependent-types)** → **[证明 DSL](/zh/docs/language/proof-dsl)**。
- **偏重并发的读者**：依次阅读
  **[异步与并发](/zh/docs/language/async-concurrency)** →
  **[上下文系统](/zh/docs/language/context-system)** →
  **[余模式与余归纳](/zh/docs/language/copatterns)**。

各页面之间相互交叉引用，不存在严格的线性阅读顺序。

## 每层最小良构程序 {#a-smallest-well-formed-program-per-layer}

### 仅第 0–1 层——表达式 {#layer-0-1-only-an-expression}

```verum
fn main() {
    print("hello, world");
}
```

`print` 是不需要上下文的内建函数；用户定义的副作用（Database、Logger、Clock 等）会出现在 `using [...]` 子句中——参见下方的第 4 层。

### 添加第 2 层——精化类型 {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### 添加第 3 层——引用 {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### 添加第 4 层——副作用 {#add-layer-4-effects}

```verum
fn read_config(path: &Path) -> IoResult<Config>
    using [FileSystem]
    where throws(IoError)
{
    let text = fs.read_to_string(path)?;
    Config.parse(&text)
}
```

### 添加第 5 层——元编程 {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream {
    let fields = @type_fields<T>();
    quote {
        implement Serialize for $T {
            fn write(&self, out: &mut Writer) {
                $[for f in fields { out.write(self.${f.name}); }]
            }
        }
    }
}
```

### 添加第 6 层——证明 {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

从 `print("hi")` 到经过形式化认证的账本系统，每一个程序都是这六个层级中某个子集的组合。你可以按任意顺序掌握它们，并在问题需要时再回来深入其余层级。

## 准备好了吗？ {#ready}

从**[语法](/zh/docs/language/syntax)**开始。
