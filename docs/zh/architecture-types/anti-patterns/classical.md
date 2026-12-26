---
sidebar_position: 2
title: "能力 / 组合核心（AP-001 .. AP-010）"
description: "前十项 ATS-V 反模式：能力规范、组合代数、生命周期排序、基础体系漂移、语域混用、事务/资源越界、CVE 闭包完备性。"
slug: "/zh/docs/architecture-types/anti-patterns/classical"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "3b834e9daff1f655"
---

# 能力 / 组合核心（AP-001 .. AP-010） {#capability-composition-core-ap-001-ap-010}

第 1 分组涵盖直接源自八个 [ATS-V 原语](../primitives/overview.md)与 [CVE 闭包](../cve/overview.md)规范的十项核心架构缺陷。该分组中的模式在 **arch-check**（逐 cog 检查）或 **post-arch**（跨 cog 对等解析）阶段触发，且每一项都对应有针对性的修复方案。

本页是操作级参考手册：每个条目均列出 `crates/verum_kernel/src/arch_anti_pattern.rs` 所检查的谓词、其重要性、具有代表性的诊断输出以及规范修复方案。

关于目录的整体结构，请参阅[反模式概览](./overview.md)。关于谓词级形式化定义，请参阅[验证 → 可靠性门禁](../../verification/soundness-gates.md)。

---

## AP-001 — CapabilityEscalation {#ap-001}

**严重级别：** strict 模式下为 error，soft 模式下为 warning · **阶段：** arch-check · **分组：** core

**谓词。** 当显式编写了 `@arch_module(requires: [...])` 时，满足 `forall c ∈ inferred_used_capabilities(cog). c ∈ Shape.requires`。省略 `requires` 字段不会被视为空约束；一旦显式声明了 `requires`，cog 的实现体就不得调用其范围之外的任何能力。

**为何重要。** 能力声明是架构的审计追踪线索：如果一个 cog *使用了*它并未*声明的*能力，就会形成未经审计的暴露面。阅读 `@arch_module` 属性的审计员会认为该 cog 无害，而运行时行为却恰恰相反。

**诊断信息。**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**修复方案。** 将推断出的能力添加到 `requires` 列表中，或从实现体中移除该能力的使用。

```verum
// 修改前 — 实现体使用了数据库读取，而属性仅声明了日志读取。
@arch_module(requires: [Capability.Read(ResourceTag.Logger)])
module my_app.checkout;

// 修改后 — 声明与推断出的能力表面一致。
@arch_module(requires: [
    Capability.Read(ResourceTag.Database("main")),
    Capability.Read(ResourceTag.Logger),
])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**严重级别：** error · **阶段：** arch-check · **分组：** core

**谓词。** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`。线性 / 仿射能力（通过 `@quantity(1)` 标注）必须在其签发作用域内被消费而不得逃逸。

**为何重要。** 线性能力编码了不可复制的资源（一次性令牌、必须关闭的文件句柄、必须行使的授权）。若允许此类能力逃逸出其签发作用域，就会破坏多重性契约——调用方可能会在无意中重复消费（double-spend）。

**诊断信息。**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**修复方案。** 在作用域内消费该能力；若允许复制，则将 `@quantity(1)` 改为 `@quantity(omega)`。

---

## AP-003 — DependencyCycle {#ap-003}

**严重级别：** error · **阶段：** post-arch · **分组：** core

**谓词。** `acyclic(composes_with_graph)`。cog 不得参与任何 `@arch_module(composes_with: [...])` 声明构成的环路。

**为何重要。** 架构组合是一片森林（forest），而不是任意有向图。存在环路意味着架构没有良基（well-founded）的构造顺序——各个 cog 相互依赖且缺乏基准情形（base case）。这通常表明缺少一个用于打破循环的协议边界。

**检测方式。** 任何涉及该 cog 的环路（自环，或两个及以上 cog 构成的强连通分量）均会触发告警。仅仅能够到达下游的*某个*环状分量**不会**触发——检测的问题是该 cog 本身是否参与了环路，而非它是否能到达下游的环路。

**诊断信息。**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**修复方案。** 通过引入协议边界（一个供双方 cog 使用的 `type ... is protocol { ... }`）或将共享关注点提取到第三个 cog 中来打破环路。

---

## AP-004 — TierMixing {#ap-004}

**严重级别：** error · **阶段：** arch-check · **分组：** core

**谓词。** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`。层级兼容性规则（依据 `tier_compatible_with` 与内核 `verum_kernel::arch::Tier::compatible_with`）：

- 同层级（same-tier）组合始终兼容。
- `MultiTier(allowed)` 与 `allowed` 中的每个层级均兼容。
- `Check` 层级与所有运行时层级（`Interp`、`Aot`、`Gpu`）均不兼容，因为它仅用于类型检查。
- 在没有显式层级桥接的情况下，不同运行时层级之间互不兼容。

**为何重要。** Tier 0（`Interp`）、Tier 1（`Aot`）与 Tier 2（`Gpu`）具有截然不同的执行语义、调用约定和运行时不变量。在没有显式桥接的情况下跨层级调用会破坏层级隔离。

**修复方案。** 将 `at_tier` 修改为包含被调用层级的 `MultiTier`，或引入显式的 `@bridge_tier(from: Tier.X, to: Tier.Y)` 注解（由 `verum_kernel::arch_parse::parse_bridge_tier` 解析）来描述跨层级边界。

---

## AP-005 — FoundationDrift {#ap-005}

**严重级别：** error · **阶段：** post-arch · **分组：** core

**谓词。**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`。两个 cog 仅当其基础体系相同，或其中一方被另一方*直接包含（subsumed）*（仅限规范包含关系：`Mltt → Cic` 与 `Hott → Cubical`）时方可组合。跨范式组合必须通过 `@framework(bridge_corpus, ...)` 或 `@arch_corpus(foundation_bridges: [...])` 显式引用函子桥（functor-bridge）。

**为何重要。** 基础体系携带着元理论强度假设。将 HoTT cog 与仅基于 ZFC 的 cog 组合会混杂明显不同的宇宙提升（universe ascent）/ 累积性（cumulativity）规范；若没有桥接，在一方基础体系中证明的定理无法在另一方中被引用。

**修复方案。** 对齐基础体系（将组合的 cog 移至同一基础体系中），或添加能够忠实翻译谓词的函子桥声明。

---

## AP-006 — RegisterMixing {#ap-006}

**严重级别：** error · **阶段：** arch-check · **分组：** core

**谓词。** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`。依据 CVE §6.7（L6 反哲学不变量），形式化定理不得将权威诉诸类、现象学类、传统类、阐释性或本体论宣言类的来源作为核心承载性依据。禁用语域分类为 [`ForbiddenRegisterKind`](../../reference/glossary)（`AuthoritativeAppeal`、`Phenomenological`、`Traditional`、`Interpretive`、`OntologicalDeclaration`）。

**为何重要。** 形式化证明的承载性依据必须是结构化的、经内核消除的或形式化引用的。诉诸权威（“某人如是说”）在证明层面上属于架构缺陷：它在传递引用规范下无法组合。

**修复方案。** 将禁用语域的引用替换为结构化、经内核消除或形式化引用的依据。

---

## AP-007 — TxStraddling {#ap-007}

**严重级别：** error · **阶段：** arch-check · **分组：** core

**谓词。** `forall tx : Affine. !crosses_async(tx)`。仿射事务（以 `@quantity(1)` 持有）的生命周期不得超出其异步作用域。

**为何重要。** 跨越 `await` 挂起点的事务会产生语义歧义——被挂起的任务是否仍然持有该事务的锁？不同的异步运行时对此有不同回答；该架构规则通过结构性禁止消除了这种歧义。

**修复方案。** 在到达 `await` 点之前提交（commit）或回滚（rollback）事务，或者将持有事务的代码块重构至 `nursery { ... }` 内，由结构化并发机制强制约束作用域。

---

## AP-008 — ResourceStraddling {#ap-008}

**严重级别：** error · **阶段：** arch-check · **分组：** core

**谓词。** `forall h : LinearResource. !escapes_scope(h)`。文件句柄、数据库连接、互斥锁——每一个线性资源都必须在其签发作用域内释放（显式关闭或在作用域退出时析构）。

**为何重要。** 线性资源带有由类型系统跟踪的不变量：已关闭的文件句柄不应再可读，已释放的互斥锁不应被重复持有。允许资源逃逸出其作用域意味着这些不变量会泄漏到无法强制执行它们的上下文中。

**修复方案。** 使用 `defer resource.close()` 确保每一条退出路径均在作用域内释放句柄，或者通过 `@quantity(1)` 将所有权显式返回给调用方。

---

## AP-009 — LifecycleRegression {#ap-009}

**严重级别：** error · **阶段：** post-arch · **分组：** core

**谓词。** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≤ cited.lifecycle.rank()`。高等级制品不得引用严格更低等级的制品（只要满足 `citing.lifecycle.rank() > cited.lifecycle.rank()` 即触发违规）。排序等级固定如下（依据 `lifecycle_rank` 与内核 `verum_kernel::arch::Lifecycle::rank`）：

`Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3) > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)`。

**为何重要。** 引用关系会传递承载强度：若定理 `[T]` 引用了假设 `[H]`，该定理的可靠强度就只能退化到与假设相当。声称为成熟语料库的文档不得通过反向引用静默削弱自身。

**诊断信息。**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle theorem cog cites lower-rank: my_app.experimental.zk_proof (hypothesis)
  A cog at lifecycle stage [theorem] cites cogs at lower stages.
  Higher-confidence artifacts must not depend on lower-confidence ones.
```

**修复方案。** 将被引用制品成熟度提升至至少达到引用方制品的等级，或显式降级引用方制品。

---

## AP-010 — CveIncomplete {#ap-010}

**严重级别：** strict 模式及 `Lifecycle.Theorem` 下为 error（未满足义务） · **阶段：** arch-check · **分组：** core

**谓词。** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`，且无条件满足 `Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`。处于上述任一前提下的 cog 都必须声明全部三条 CVE 闭包轴：

- **C** —— 构造性见证（Constructive witness，函数或构造器路径）。
- **V** —— 验证策略（Verification strategy，九级 `@verify(...)` 阶梯之一）。
- **E** —— 可执行制品（Executable artefact，入口点或审计命令）。

在 `arch_anti_pattern.rs` 中，`check_cve_incomplete` 会在 `strict: true` 时发出 `Error`（对非 strict cog 返回 `None`），而配套的 AT-2 闭合检查 `check_theorem_cve_required_v` 无论 `strict` 取值如何，都会对 `Lifecycle.Theorem(…)` 以 `Error` 级别发出 `CveIncomplete`（参见[生命周期 §4.1](../primitives/lifecycle.md)和[红队闭合](../red-team.md)）。由于 `AntiPatternCode.CveIncomplete` 被归类为未满足义务（`is_unmet_obligation()`），常规编译会以相同的稳定编码将其作为警告呈现，而 `verum arch check --strict` 与 `verum audit` 则会将其视为导致失败的错误。另请注意，`@arch_module(strict: true)` 在解析阶段即要求提供全部三条 CVE 坐标轴（`ArchParseError.MissingRequired`）。

**为何重要。** CVE 闭包是一项可落地的工程契约：每一项声明都必须具备构造性见证、验证机制以及可执行制品。缺失任何一条坐标轴都意味着该声明无法在 CVE 规范下进行组合。

**修复方案。** 补全缺失的坐标轴——既可以使用记录写法：

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

也可以使用扁平字段写法 `cve_closure_C: "…", cve_closure_V_strategy: Certified, cve_closure_E: "…"`（两种写法均会填入同一三元组）——**或者**将生命周期降级为如实反映当前状态的级别（`Definition` / `Conditional` / `Postulate` / `Plan` / `Hypothesis`）。

---

## 另请参阅 {#see-also}

- [反模式目录概览](./overview.md) —— 包含完整 46 项列表与证明诚实性分组（AP-041..AP-046）的索引页面。
- [边界 / 生命周期 / 能力本体论 + CVE 表述卫生（AP-011..AP-026 + AP-033..AP-040）](./articulation.md)
- [模态时序反模式（AP-027..AP-032）](./mtac.md)
- [CVE 三轴闭包](../cve/overview.md)
- [ATS-V 原语 —— 能力、基础体系、层级、生命周期](../primitives/overview.md)
