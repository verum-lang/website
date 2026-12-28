---
sidebar_position: 4
title: 语言对比
description: "Verum 与 Rust、OCaml、Swift、Idris、Dafny 及 F* 的定位对比。"
locale: "zh"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/zh/docs/foundations/comparisons"
---

# Verum 与主流语言的对比 {#how-verum-compares}

本页将 Verum 与那些它借鉴过设计思想、且最有可能吸引其用户的语言进行定位对比。所有定位均力求诚实：当某门竞争语言更适合特定任务时，本页会直言不讳。

## 快速开始 {#quick-start}

通过一段简短的可运行程序，直观体验 Verum 的独特组合——语义化类型、精化约束以及显式 `using [...]` 依赖注入：

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## 快速选型：不同负载适合哪种语言 {#which-language-for-which-workload}

| 工作负载 | 最契合语言 | 原因 |
|---|---|---|
| 无需生命周期标注的可验证系统服务、API、解析器、数据库/密码学引擎 | **Verum** | 原生 LLVM AOT + CBGR 安全保障 + 一等精化类型、上下文系统与渐进式 SMT 验证 |
| 需要立即使用成熟借用检查生态的硬实时 / 内核代码 | **Rust** | 成熟的 `crates.io` 生态与经过实战检验的借用检查器工具链 |
| Apple 平台应用与 UI 框架 | **Swift** | 原生 Cocoa/SwiftUI 集成与 Apple SDK 工具链 |
| 以机器检查的纯数学与交互式定理证明为主 | **Lean 4 / Idris 2 / F\*** | 专用的证明辅助器生态与策略（tactic）库 |
| 无需原生系统 I/O 的教学或独立算法验证 | **Dafny** | 面向托管运行时的轻量级验证优先语言 |

## 核心特性速览表 {#tl-dr-table}

| 特性 / 关注点                    | Verum             | Rust          | Swift             | OCaml           | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|-------------------|---------------|-------------------|-----------------|--------------|--------------|--------------|-------------|
| 精化类型                     | 一等公民       | 否            | 否                | 否              | 通过 TH/LH    | 否           | 是          | 是         |
| 依值类型                      | Σ/Π；路径†       | 常量泛型| 否                | GADT           | 提升种类 / 类型族 | 是          | 受限      | 是         |
| SMT 驱动验证                           | 是（路由调度）      | 通过 kani      | 否                | 否              | LH（外部）| 否           | 是          | 是         |
| 所有权 / 借用                   | 三层模型 + CBGR | 借用检查器     | ARC               | 否              | 否           | 线性可选  | GC           | F\*→C       |
| 签名中的生命周期标注              | 否                | 是           | 否                | 否              | 否           | 否           | 否          | 否         |
| 签名中可见的副作用 / 依赖 | 上下文（`using`）+ `throws` + 推导出的计算属性（无代数效应） | 否\* | throws | 效应（OCaml 5） | IO / 效应类型 | 效应 | 规约 | 效应 |
| 一等异步               | 是               | 是           | 是               | 是（OCaml 5）   | IO           | 否           | 否          | 否         |
| 结构化并发（nursery）     | 内置          | tokio crate   | 任务组       | lwt / eio       | stm          | 否           | 否          | 否         |
| 基于能力的权限衰减         | 内置          | 否            | 否                | 否              | 否           | 否           | 否          | 否         |
| 语义诚实的标准库命名         | 是               | `Vec` 等    | `Array` 等      | `list` / `array`| `[]`         | `List`       | `seq` 等   | `list`      |
| 保留关键字数量                    | 3 个核心（绑定位置中有 54 个不可绑定）‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| 带标签字面量（`sql#`、`rx#`）      | 内置 40+ 种§     | 否            | 否                | 否              | TH           | 否           | 否          | 否         |
| 安全性的默认零成本         | Tier 1 自动降级  | debug_assert  | ARC 消除       | —               | —            | 线性可选  | —            | —          |
| 基于 LLVM 生成原生二进制               | 是               | 是           | 是               | 是（flambda）   | GHC→LLVM     | LLVM 后端 | —            | 提取→C   |
| 证明证书                   | 是（cert 策略）  | 否            | 否                | 否              | LH（外部）| 是          | 否          | 是         |
| 立方同伦类型论 / 路径                 | CoreTerm 片段† | 否            | 否                | 否              | 否           | 否           | 否          | 否         |

\* Rust 通过 `async fn` 标记异步、通过 `const fn` 标记纯度，但没有能够涵盖 IO、状态等的一等**效应**注解。

† Verum 更广义的 `CoreTerm` 可表示立方/路径操作。极简的 `.vproof` 演算支持 Π/Σ 及其恒等类型片段；它不检查任意立方推导。源码详化、证明导出与执行覆盖率必须分开评估。请参阅[可信内核边界参考](../architecture/trusted-kernel.md)。

‡ 全局保留的核心关键字仅有 3 个（`let`、`fn`、`is`），但解析器会在变量绑定位置拒绝 54 个关键字标记。请参阅[关键字参考](/zh/docs/reference/keywords)。

§ 实际生效的复合字面量表（`LiteralKind::Composite`）将 70 种标签拼写映射到 43 种不同的目标类型，其中目前有 16 种在 `core/` 中有声明；请参阅 [Verum 与 Rust](#verum-vs-rust) 下的警告说明。

---

## Verum 与 Rust {#verum-vs-rust}

**共同基因**：面向系统编程、强类型、无 GC 停顿、所有权机制、零成本抽象、LLVM 代码生成。

### Verum 的不同之处 {#where-verum-differs}

**精化类型是一等公民。** `Int { self > 0 }` 是一个真正的类型，而非依赖运行时检查的新类型（newtype）包装。Rust 中最接近的替代品是 `typed-builder`、运行时 `assert!`，或 [`kani`](https://model-checking.github.io/kani/) 与 [`creusot`](https://github.com/creusot-rs/creusot) 等外部工具。

**依值类型。** `type SizedVec is n: Int, data: [Int; n];` 表达了“长度为 `n`，载荷恰好包含 `n` 个 `Int`”——编译器能够证明索引访问的安全性。Rust 虽有常量泛型（const generics），但存在显著限制（不支持依值返回类型，也无法与精化类型交互）。

**作为编译器阶段的 SMT 验证。** Verum 将 SMT 后端集成作为一等编译阶段；`@verify(formal)` 是语法本身的组成部分，而非外部工具钩子。（实现通过能力路由器将证明义务分派给背后的求解器适配器。）在 Rust 中，基于 SMT 的验证依赖于需要重新解析源码的外部工具。

**三层引用。** Verum 提供 `&T`（受管引用，受 CBGR（基于能力与代际的引用）检查，`< 15 ns` 设计预算）、`&checked T`（编译器证明安全，0 ns）和 `&unsafe T`（程序员证明安全，0 ns）。Rust 只有 `&T`（借用检查，0 ns）和 `unsafe`（程序员证明）。Rust 的单层模型在源码层面更为严格——CBGR 允许许多 Rust 借用检查器会拒绝的模式。同时，Rust 的单层模型也更简单。

**签名中无需生命周期参数。** CBGR 的代际计数器吸收了大部分原本需要生命周期标注来编码的信息。`fn head<T>(xs: &List<T>) -> &T` —— 无需 `'a`。这简化了函数签名，也使高阶泛型代码更容易编写。其代价是 CBGR 的运行时检查（Tier 0）。

**语义诚实的标准库命名。** `List`、`Text`、`Map`——而非 `Vec`、`String`、`HashMap`。请参阅[语义诚实](/zh/docs/foundations/semantic-honesty)。

**`@` 前缀宏，无 `!` 后缀。** `@derive(Clone)` 取代了 `#[derive(Clone)]`。`print("x")` 是普通函数。`f"{x}"` 是字面量而非宏。请参阅[元编程](/zh/docs/language/meta/overview)。

**显式上下文。** `using [Database, Logger]` 取代了隐式环境状态、线程局部存储以及 `once_cell` 全局变量。请参阅[上下文系统](/zh/docs/language/context-system)。

**能力类型。** `Database with [Read]` 是 `Database` 的子类型——仅需读取权限的函数在类型层面就无法执行写入操作。Rust 中没有等价机制。

**语言内置带标签字面量，而非事后外挂。** `sql#"..."`、`json#"..."`、`rx#"..."`、`url#"..."`、`d#"2026-04-17"` 由编译器自身完成词法分析与定型；Rust 中最接近的做法是依赖各个 crate 提供的外部宏与 `proc-macro` 驱动的校验。

:::warning{title="其中大多数尚不能生成可用的值"}

在实际生效的 `LiteralKind::Composite` 路径上，编译器能够识别 70 种标签拼写并映射到 43 种不同类型，其中**有 16 种类型存在于 `core/` 中——其余 27 种尚不存在**。`d#"2026-04-17"` 定型为 `DateTime`，`url#"..."` 定型为 `Uri`，`core/` 中均未声明这两个类型，因此无法对其调用任何方法；`sql#"..."` 定型为 `SqlQuery`，同样缺失。在拥有底层支持类型的标签中，`sh#"..."`（`sh`/`shell`/`bash`）会直接降级为带参数转义的 `ShellCommand.new(...)`，而其余大多数标签在运行时仍存储普通文本——其实际影响已在 [cookbook/regex](/zh/docs/cookbook/regex) 中给出记录说明。

上文列举的五种写法中有三种就属于该缺失类型组。你可以用同样的方法核验其中任何一种——这两条命令就能说明全部事实：

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

第一条不会输出任何内容，第二条则会输出一条类型声明。上述统计数字和词法分析都是真实的；但最终产出的带类型值在多数情况下尚未就绪。
:::

### 何时应选择 Rust {#when-rust-is-the-right-call}

- 你今天就需要依赖 crates.io 生态。
- 你正在做 `no_std` 嵌入式开发，而 Rust 在该领域已经拥有成熟方案。
- 你的团队已经深耕 Rust，且项目不会从精化类型中获得显著收益。
- 你希望使用一个更简单、同时仍能捕获所有权缺陷的类型系统。

---

## Verum 与 Swift {#verum-vs-swift}

**共同基因**：支持 ARC 风格的引用计数（`Shared<T>`）、函数上的 `throws` 子句、模式匹配、协议。

### Verum 的不同之处 {#where-verum-differs-1}

- **三层引用对比统一 ARC。** Verum 的 Tier 0 是 CBGR（而非 ARC）；`Shared<T>` 存在，但属于按需显式选用。
- **精化类型。** Swift 不支持精化类型。
- **类型抽象与依赖关系。** Swift 的 `some P` 在保留底层具体类型身份的同时隐藏该类型；`any P` 是一个底层类型可变的 existential 容器。二者都不应与 Verum 的值索引 Π/Σ 构造混为一谈。它们是不同的机制，而非强弱等级关系。请参阅 [Swift 的不透明与装箱协议类型](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/)。
- **SMT 验证。** Swift 不支持 SMT 验证。
- **语义诚实的标准库。** Swift 的 `Array`、`String`、`Dictionary` 更偏向操作型命名。
- **3 个核心保留关键字。** Swift 有 70 多个关键字；Verum 保留 3 个核心关键字（`let`、`fn`、`is`），同时在变量绑定位置有 54 个关键字标记不可绑定（参见[关键字参考](/zh/docs/reference/keywords)）。

### 何时应选择 Swift {#when-swift-is-the-right-call}

- iOS / macOS 开发。
- 你看重 ARC 的可预测性以及 Apple 生态体系。

---

## Verum 与 OCaml {#verum-vs-ocaml}

**共同基因**：ML 家族的语法骨架、带有模式匹配的变体、类型推导、快速编译、函数式优先的表达能力。

### Verum 的不同之处 {#where-verum-differs-2}

- **所有权与引用。** OCaml 采用统一的 GC；Verum 采用无 GC 的三层引用模型。
- **精化类型。** OCaml 不支持精化类型。
- **依值类型。** OCaml 支持 GADT，但没有 Σ/Π/路径类型。
- **代数效应对比上下文。** OCaml 5 提供了带有可恢复处理器（resumable handlers）和基于纤程栈切换的代数效应。Verum 则提供**基于能力的上下文**（`using [...]`）加显式 `throws`——这是一种刻意设计的轻量级替代方案。上下文通过任务局部存储上的虚表分派实现（约 5–30 ns）；它不支持 `resume`，但也无需在每次调用时承担效应操作的开销。关于这一权衡的详细解释，请参阅[语言特性 → 上下文系统 → 上下文*不是*什么](/zh/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects)。
- **并发。** Verum 原生内置结构化并发（`nursery`）和 `select`；OCaml 依赖 `eio` / `lwt` 库。
- **证明 DSL。** OCaml 没有内置证明 DSL；Verum 集成了定理与策略（tactics）。

### 何时应选择 OCaml {#when-ocaml-is-the-right-call}

- 你需要 OCaml 闻名遐迩的极速原生代码编译循环。
- 你希望将代数效应作为语言与库原语来使用。
- 你的问题可以干净地基于 GC 分解，不需要细粒度的内存控制。

---

## Verum 与 Haskell {#verum-vs-haskell}

**共同基因**：强大且富有表现力的类型系统；默认倾向纯函数式；类型类（在 Verum 中称为*协议*）。

### Verum 的不同之处 {#where-verum-differs-3}

- **效应与依赖。** Haskell 的 `IO` 用以表示具有显式定序的动作；Verum 的 `using [...]` 暴露所需的上下文能力。依赖访问与效应组合是不同的契约。任何声称两者表达能力等价的说法都需要给出保留行为、效应与处理器的严格翻译；本处不做此类断言。请参阅 [Haskell I/O 语义](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html) 与 [Verum 上下文系统](/zh/docs/language/context-system)。
- **惰性求值。** Haskell 默认惰性求值。Verum 采用严格求值；惰性数据结构为按需显式选用。
- **内存模型。** Haskell 使用 GC。Verum 使用三层引用模型。
- **SMT / 验证。** Haskell 依赖 LiquidHaskell（外挂工具）；Verum 将 SMT 集成为一等编译阶段。
- **证明 DSL。** Haskell 没有集成证明语言；Verum 内置定理与策略。
- **类型级编程。** GHC 的 `DataKinds` 将合适的数据类型提升为种类（kinds），类型族支持类型级函数。Verum 暴露了依值函数与依值对构造；其更广义的立方表示具有上文所述的片段边界。仅凭这些事实不能推导出两门完整语言之间的包含关系。请参阅 [GHC 数据类型提升](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html)。

### 何时应选择 Haskell {#when-haskell-is-the-right-call}

- 你的团队在惰性函数式编程世界中如鱼得水。
- 你需要使用现有的 Hackage 生态系统。

---

## Verum 与 Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

这些系统都共享依值类型以及“证明构造与证明检查分离”的理念。它们的演算体系、运行时模型和支撑库各不相同；特性清单不能等同于数学强度的排名。

### Lean 的实际基准 {#lean-s-actual-baseline}

Lean 将编程语言与形式化推理结合在一起。它的内核负责检查显式证明项，并且存在 Rust 与 Lean 编写的独立检查器实现。因此，多检查器是业界共享的工程实践，而非 Verum 独有的优势。[Lean 内核参考](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/)。

Lean 还支持可执行的 `partial` 和 `unsafe` 定义，并对它们在证明中的使用施加显式限制。应用程序代码中的一般递归并不要求每个程序都被证明终止。[Lean 递归参考](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/)。

对任何系统而言，接受一个证明与确立其陈述符合作者本意是两项独立的检查。导入的公理以及原生求值可信度同样取决于所选的配置文件。[验证 Lean 证明](https://lean-lang.org/doc/reference/latest/ValidatingProofs/)。

### Verum 的具体方向 {#verum-s-concrete-direction}

Verum 旨在将系统编程、内存/引用规范、契约与证明产物连接在同一个语言平台中。其有用的扩展点十分明确：

| 机制 | 当前接口表面 | 所需边界 |
|---|---|---|
| 证明项回放 | 封闭的 Π/Σ/恒等类型证书 | 指明精确演算、已检查命题及受支持的源码桥接 |
| 多检查策略 | 直接检查与 NbE 检查，外加清单策略 | 保留共享依赖项与未完成结果 |
| 基础体系清点 | 引用分类与已知冲突检查 | 分类并不等同于构造模型解释或证明一致性 |
| 理论互操作性 | 导出与框架归属标注 | 将命题骨架与已翻译的推导过程区分开来 |
| 应用层验证 | 契约、求解器路由与执行工具链 | 标明求解器信任假设与运行时保持义务 |

[可信内核边界参考](../architecture/trusted-kernel.md)详细规定了这些接口所确立的保证。[源码桥接](../verification/knowledge-systems.md#source-to-goal-boundary)会显式拒绝那些它无法忠实翻译类型与作用域的 AST 形式；这与接受人工提供的形式化证明项是相互独立的。二者的结合对[知识系统集成](../verification/knowledge-systems.md)很有价值：前提假设、证据与可执行行为可以同时保持可见。这并不意味着在可靠性、理论基础、性能或全部功能对等性上超越其他证明器。

### 工具选型建议 {#choosing-a-tool}

请优先选用已经对你的项目所依赖的数学体系完成形式化的证明器与基础库。当 Verum 的应用语言集成能力和显式验证接口能够解决具体的工程问题时，再对其加以评估；并在你自己的工作负载上核验相关后端与证明片段。选择其中之一并不需要将另一套系统视作理论极限。

---

## Verum 与 F\* {#verum-vs-f}

**共同基因**：精化类型、SMT 驱动验证、聚焦实用化验证。

### Verum 的不同之处 {#where-verum-differs-4}

- **自动化接口。** Verum 暴露了求解器路由与验证模式。F\* 将 SMT 自动化与可编程的 Meta-F\* 策略结合在一起；仅凭求解器选择并不能排出两者证明能力的先后。应比较受支持的目标、保留的证据以及信任边界。请参阅 [F\* 策略](https://fstar-lang.org/tutorial/book/part5/part5_meta.html)。
- **系统集成。** Verum 在语言平台内部构建其三层引用模型。F\* 拥有多条代码提取路线以及经过验证的命令式编程设施，包括面向并发代码的 Pulse。两者的内存与并发保证取决于所选的源码片段与提取路径，而非仅仅取决于输出语言。
- **立方表示。** Verum 更广义的 `CoreTerm` 包含立方操作。这是一个具体的扩展接口；它并不意味着极简检查器能够接受任意立方同伦类型论证明，也不意味着每个后端都能对其翻译。
- **工具链。** Verum 提供 LSP 与交互式工具。F\* 同时支持 Emacs 与 VS Code，包括增量式交互开发。请直接评估相关的编辑器与工作流。[官方 F\* 概览](https://github.com/FStarLang/FStar/blob/master/README.md)介绍了编辑器支持、代码提取与 Pulse。

### 何时应选择 F\* {#when-f-is-the-right-call}

- 你正在编写面向 Low\* 的系统代码（密码学、网络协议栈），且现有的 F\* 标准库与证明是核心依赖。
- 你已经深度融入 F\* 生态系统。

---

## Verum 与 Dafny {#verum-vs-dafny}

**共同基因**：精化类型、SMT 驱动验证、面向开发者的验证体验。

### Verum 的不同之处 {#where-verum-differs-5}

- **运行时集成。** Dafny 使用其选定的编译后端；Verum 则开发了一套带三层引用的运行时。请针对目标工作负载比较具体的内存分配与验证契约。
- **集合。** Dafny 的序列、集合与映射是具有语言定义语义的数学值类型。它们的编译表示并不会将它们简化为宿主集合的薄包装。Verum 的命名选择是一种 API 偏好，而非更强的数学保证。
- **余归纳。** Dafny 支持余归纳数据类型（coinductive datatypes）与最大引理（greatest lemmas）。这些机制与 Verum 更广义表示中的立方/路径构造截然不同；二者互不替代。
- **证明开发。** Dafny 将 SMT 消解与显式引理、归纳法、断言、`assert ... by` 代码块及 `calc` 证明结合起来。Verum 的验证模式用于配置检查策略与自动化程度；清点模式名称数量并不能衡量证明表达力。有意义的比较应当针对同一组验证义务，跟踪其证明结构、假设条件与可复现证据。

上述 Dafny 机制详见其[参考手册](https://dafny.org/dafny/DafnyRef/DafnyRef)。

### 何时应选择 Dafny {#when-dafny-is-the-right-call}

- 你需要与 .NET 或 JVM 紧密集成。
- 你看重这门语言经过实战检验的教学工具链——其在线演练场非常适合验证入门。

---

## Verum 与 Zig {#verum-vs-zig}

**共同基因**：面向系统编程、显式控制、编译期计算（Verum 中的 `meta`）、无隐藏内存分配。

### Verum 的不同之处 {#where-verum-differs-6}

- **类型。** Verum 拥有精化类型与依值类型；Zig 没有。
- **验证。** Verum 将 SMT 验证作为编译阶段；Zig 依赖运行时测试与 `unreachable`。
- **所有权。** Zig 没有所有权系统；由程序员显式管理分配器。Verum 拥有 CBGR + 三层引用模型。
- **异步。** Zig 在 0.11 中移除了 async；Verum 的异步以结构化并发为一等公民。
- **保留关键字。** Verum 保留 3 个核心关键字（绑定位置中有 54 个不可绑定；参见[关键字参考](/zh/docs/reference/keywords)），Zig 约 40 个。

### 何时应选择 Zig {#when-zig-is-the-right-call}

- 你希望在每一层边界都手动控制分配器。
- 你想要一门比 Verum 更小的语言。
- 你需要 Zig 提供的 C 兼容性方案。

---

## Verum 与 Go / Java / Kotlin / 服务端 Swift / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum 并不与这些语言直接竞争。它们面向不同的优先级——快速迭代、托管运行时、庞大生态以及工业级工具链。Verum 的上手门槛更高，初期编写速度也更慢。

关键在于：你随产品交付的不变量是否值得付出这份学习成本。一个未经验证的 CRUD 服务，并不比经过验证的 CRUD 服务糟到哪里去。但一个未经验证的共识算法，有时则会酿成灾难。请据此做出选择。

---

## 何时应选择 Verum {#when-verum-is-the-right-call}

- **安全关键系统**：内核、虚拟机监控器（hypervisor）、密码学、共识协议、交易处理引擎。
- **协议实现**：一个差一错误（off-by-one）就意味着一个 CVE 漏洞的场景。
- **金融系统**：正确性比上市速度更重要的领域。
- **科研项目**：既需要真实的编译性能，*又*需要真实的机器证明的场景。
- **数据流水线与 ETL**：形状不变量至关重要的场景（参阅 [cookbook/shape-safe](/zh/docs/cookbook/shape-safe)）。
- **任何你目前写着** `// SAFETY: ...` **并希望有求解器能帮你检查的地方。**

## 何时不应选择 Verum {#when-verum-is-the-wrong-call}

- 你需要某个 Verum 生态中尚不存在的 crate / 包，且自行移植的成本过高。
- 团队尚未准备好运用精化类型进行推理（虽然可以跳过不用，但那样会损失一半的价值）。
- 所在领域的正确性预算不足以支撑学习投入（快速原型、脚本、一次性工具）。
- 你需要依赖 .NET / JVM / JS 平台特有的托管运行时特性。

---

## 延伸阅读 {#see-also}

- **[工程原则](/zh/docs/foundations/principles)** —— Verum 强制实施的十项工程原则。
- **[语义诚实](/zh/docs/foundations/semantic-honesty)** —— 塑造标准库的命名哲学。
- **[渐进式验证](/zh/docs/foundations/gradual-verification)** —— 将 Verum 与 Rust 及 Coq 区分开来的十三级策略阶梯。
- **[从 Rust / TypeScript / Go 迁移](/zh/docs/migrating/from-rust)** —— 具体的语法与范式迁移指南。
