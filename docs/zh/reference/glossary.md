---
sidebar_position: 7
title: 术语表
description: "Verum 文档：术语表。"
locale: "zh"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/zh/docs/reference/glossary"
---

# 术语表 {#glossary}

贯穿 Verum 文档的常见术语及其精确含义。

## 快速开始 {#quick-start}

在一个可运行的代码片段中同时了解四个基础 Verum 术语：精化类型（`Score`）、和类型（`Outcome`）、模式测试（`is`）以及纯求值函数：

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**仿射类型（Affine type）**——值最多只能使用一次的类型；编译器禁止复制，但允许丢弃。使用 `type affine T is ...` 声明。

**AOT（Ahead-of-Time 编译）**——预先编译。Verum 的 LLVM 后端，用于生成原生二进制文件。两层执行模型中的 Tier 1。

**别名（Aliasing）**——指向同一值的多个引用。Verum 的规则：允许任意数量的不可变引用（`&T`），或恰好一个可变引用（`&mut T`）。

**属性（Attribute）**——以 `@` 为前缀的编译期注解，例如 `@derive(Clone)` 或 `@verify(formal)`。

## C {#c}

**能力（Capability）**——（1）在上下文系统中，指通过 `provide` 提供、通过 `using [...]` 请求的已声明运行时依赖或权限（例如 `Database` 或 `Database with [Read]`）。（2）在 CBGR（基于能力与代际的引用）中，指表示引用允许操作的八个比特位之一（`READ`、`WRITE`、`EXECUTE`、`DELEGATE`、`REVOKE`、`BORROWED`、`MUTABLE`、`NO_ESCAPE`），受单调衰减（monotonic attenuation）约束。

**CBGR（基于能力与代际的引用）**——Capability-Based Generational References。Verum 的默认内存安全机制，目标是每次解引用的运行时检查开销 `< 15 ns`。

**Cog**——Verum 软件包。包含 VBC（Verum 字节码）、元数据以及可选证明证书的可分发归档文件。

**计算属性（Computational property）**——由类型检查器推断的编译期副作用分类（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent`），零运行时开销。与运行时上下文（`using [...]`）不同；Verum 没有代数效应。

**上下文（Context）**——通过 `using [...]` 请求、通过 `provide` 提供的已声明运行时依赖接口。用于替代全局变量和线程局部变量。

**契约（Contract）**——函数或循环规范：`requires`、`ensures`（或 `where ensures`）、循环 `invariant` 以及 `decreases`。

**立方类型论（Cubical）**——Cubical type theory。Verum 用于路径类型（path types）以及具有计算性单价公理（computational univalence）的高阶归纳类型的理论基础。

## D {#d}

**依赖类型（Dependent type）**——依赖于值的类型。包括 Π-类型（返回类型依赖于参数的函数类型）、Σ-类型（第二分量依赖于第一分量的序对）以及路径类型。

**派生（Derive）**——通过 `@derive(P)` 自动生成协议实现。

## E {#e}

**纪元（Epoch）**——在 CBGR 引用快照中与分配元数据一起核对的附加版本号。纪元通过显式操作推进，而非周期性时钟。分配代数耗尽（generation exhaustion）另行处理。请参阅[内存管理](/zh/docs/stdlib/mem)。

**逃逸分析（Escape analysis）**——编译期推断引用是否可能超出产生它的作用域的生命周期。用于将 `&T` 提升为 `&checked T`。

**执行模式（Execution mode）**——解释器（直接解释执行 VBC，即时启动）或 AOT（VBC 通过 LLVM 降级为 CPU 代码，或通过 MLIR 降级 `@device(gpu)` 代码）。Verum 不设 JIT 层。请参阅**[运行时层级](/zh/docs/architecture/runtime-tiers)**。

**执行层级（Execution tier）**——Verum 两个编译与执行层级之一：**Tier 0**（直接解释执行 VBC 字节码）与 **Tier 1**（LLVM AOT 原生二进制编译）。与引用层级相互独立。请参阅**[运行时层级](/zh/docs/architecture/runtime-tiers)**。

## F {#f}

**FatRef**——用于非定长类型（切片、`dyn`）的 32 字节引用。

**FFI**——外部函数接口（Foreign Function Interface）。支持契约的 `ffi Name { ... }` 块与 `@extern(...)` 声明，涵盖 `"C"`、`"stdcall"`、`"fastcall"`、`"sysv64"`、`"system"`、`"interrupt"` 与 `"naked"` 调用约定。请参阅 **[语言 → FFI](/zh/docs/language/ffi)**。

## G {#g}

**代数（Generation）**——分配对象的 CBGR 头部中的 32 位计数器，在释放时递增。具有过期代数的引用会被拒绝。

**泛型（Generic）**——由类型、常量值、生命周期、kind 或上下文参数化的类型或函数。

## H {#h}

**HIT**——高阶归纳类型（Higher-Inductive Type）。带有路径构造子的和类型——即不仅构造值、也构造等式的构造子。

**HoTT**——同伦类型论（Homotopy Type Theory）。一类将路径类型与单价公理作为一等公民的类型理论。Verum 实现了其中的一个立方片段（cubical fragment）。

## I {#i}

**增量编译（Incremental compilation）**——仅重新编译源码或其依赖发生变化的函数。Verum 的默认模式。

**不变量（Invariant）**——在循环的每一次迭代中都成立的性质，使用 `invariant` 子句声明。

**`is`**——保留关键字。用于 `type T is ...`，以及作为模式 / 类型测试运算符。

## L {#l}

**线性类型（Linear type）**——值必须被使用恰好一次的类型。比仿射类型更严格。

**LSP**——语言服务器协议（Language Server Protocol）。`verum lsp` 实现了 LSP 3.17。

## M {#m}

**元函数（Meta function）**——`meta fn`——在编译期运行的函数。

**模块（Module）**——一个 `.vr` 文件或包含 `mod.vr` 的目录。使用 `mount` 导入。

## N {#n}

**Nursery**——结构化并发作用域。持有一组任务；在所有任务完成连接（join）或取消之前不会返回。

## O {#o}

**证明义务（Obligation）**——验证器生成的证明需求，例如“证明 `xs[i]` 在边界内”或“证明后置条件成立”。

**孤儿规则（Orphan rule）**——跨 cog 的协议实现一致性规则：仅当 `P` 或 `T` 来自当前定义所在的 cog 时，`implement P for T` 才有效。

## P {#p}

**路径类型（Path type）**——`Path<A>(a, b)`——证明 `a` 与 `b` 在类型 `A` 中相等的证明对象，可作为数据进行传输（transport）。

**组合验证（Portfolio (verification)）**——针对同一证明义务并行运行多个求解器适配器并进行交叉验证。

**协议（Protocol）**——Verum 对其他语言中 trait 或 interface 的命名。声明为 `type P is protocol { ... };`。

## R {#r}

**引用层级（Reference tier）**——Verum 三个 CBGR 引用安全层级之一：**Tier 0**（`&T` / `&mut T`，默认受管 CBGR 引用，验证目标 `< 15 ns`）、**Tier 1**（`&checked T` / `&checked mut T`，编译器证明逃逸安全的引用，运行时检查开销 `0 ns`）以及 **Tier 2**（`&unsafe T` / `&unsafe mut T`，未检查引用，开销 `0 ns`，需人工提供安全性证明）。与执行层级相互独立。

**精化类型（Refinement type）**——带有所有值都必须满足的谓词的类型：`Int { self > 0 }`。

**精化反射（Refinement reflection）**——通过将纯用户谓词作为 SMT 定义提供，从而扩展精化词汇表。

## S {#s}

**语义诚实（Semantic honesty）**——Verum 的一项原则：类型名称应描述其语义而非底层实现，例如 `List`（而非 `Vec`）、`Text`（而非 `String`）。

**SMT**——可满足性模理论（Satisfiability Modulo Theories）。Verum 验证后端所分派的目标求解器类别。语言层面的 Verum 不绑定于特定的 SMT 求解器；实现通过能力路由器将证明义务分派给背后的求解器适配器。

**SSA**——静态单赋值形式（Static single assignment form）。用于 CBGR 分析。

**结构化并发（Structured concurrency）**——将并发组织为词法作用域（nursery），由作用域持有其中任务的生命周期。

## T {#t}

**任务（Task）**——异步执行单元。通过 `spawn` 创建；通过 `JoinHandle` 连接。

**定理（Theorem）**——使用 `theorem` 关键字声明的已证明命题。

**理论互操作（Theory interop）**——`core.theory_interop`，面向研究的标准库模块，将形式化表示的理论组织为 ∞-topos 中的对象，通过 Kan 扩张在它们之间进行转换，并通过下降条件（descent conditions）审计一致性。

**ThinRef**——用于定长类型的 16 字节引用。

**层级（Tier）**——参见“执行层级（Execution tier）”与“引用层级（Reference tier）”。

**传输（Transport）**——沿类型级路径移动值。立方类型论中的关键操作。

## U {#u}

**单价性（Univalence）**——公理“类型等价即类型相等”。Verum 在其立方片段中以可计算的方式实现该公理。

## V {#v}

**V-LLSI**——Verum 底层系统接口（Verum Low-Level System Interface）。零 FFI 内核层。

**VBC（Verum 字节码）**——Verum ByteCode。编译器的统一中间表示。所有层级都在 VBC 之上运行。

**VCS**——Verum 一致性测试套件（Verum Conformance Suite）。位于 `vcs/` 下的全面语言测试套件。
