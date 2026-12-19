---
sidebar_position: 3
title: "边界 / 生命周期 / 能力本体论 + CVE 表述卫生（AP-011..AP-026 + AP-033..AP-040）"
description: "ATS-V 反模式中间分组及 CVE 表述卫生分组：层级可采纳性、边界不变量、线缆编码、身份认证、能力风味、生命周期传递性、声明漂移、基础体系与内容对齐、已撤回引用的使用、无规划假设、观察者冒充、无界审计、隐式基底、锚定过度延伸、无算子自指。"
slug: "/zh/docs/architecture-types/anti-patterns/articulation"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "d0a9e6a4873dee0e"
---

# 边界 / 生命周期 / 能力本体论 + CVE 表述卫生（AP-011..AP-026 + AP-033..AP-040） {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

本页涵盖来自两个相邻分组的 **24 项反模式**：

  - **AP-011..AP-026（16 项模式）** —— 边界/生命周期/能力本体论本体。它们涉及**能力本体论**（线性 / 仿射 / 相关 / 无限制风味）、**边界规范**（线缆编码、身份认证、不变量）以及**生命周期/基础体系传递性**（传递引用链、声明与实现体漂移、基础体系与内容不匹配）。
  - **AP-033..AP-040（8 项模式）** —— CVE 表述卫生（articulation-hygiene）。它们涉及 cog 如何*表述*其构造性（Constructive）/ 可验证性（Verifiable）/ 可执行性（Executable）义务消除——包括已撤回引用的使用、无成熟规划的假设、成熟语料库中的阐释性条目、观察者冒充、无界审计、隐式基底、锚定过度延伸以及无算子自指。

这两个分组之所以合并至同一页面，是因为 CVE 表述模式描述了 cog 如何表述其义务消除——在结构上与 AP-011..026 分组既有的表述规范紧密相连。完整的分组历史说明请参阅 [anti-patterns/coherence](./coherence.md) §2。

这一合并分组中的模式既可能在 **arch-check** 阶段（仅涉及 `Shape` 及 [`DiagnosticContext`](../../reference/glossary) 的逐 cog 谓词）触发，也可能在 **post-arch** 阶段（遍历 cog 图的传递性谓词）触发。

本页从规范反模式目录及其逐模式谓词中转述了每个条目的谓词。关于目录的整体结构，请参阅[反模式概览](./overview.md)。

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `Shape.stratum ≠ MsfsStratum::LAbs`。声明 `stratum: LAbs` 的 cog 违背了 AFN-T α（MSFS 定理 5.1）：绝对基础层级（absolute foundation stratum）按构造即一致为空。

**为何重要。** `LAbs` 是 MSFS 层次结构中用于表示“层次之外”的标记；任何*声称*属于 `LAbs` 的算法都在宣称 AFN-T α 所证伪的事物。该检查用于保护[反射塔（reflection tower）](../../verification/reflection-tower)免遭静默的层级破坏。

**修复方案。** 根据 cog 在模空间（moduli space）中的实际位置，将层级修改为 `{LFnd, LCls, LClsTop}` 之一。

---

## AP-012 — InvariantViolation {#ap-012}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.2

**谓词。** `forall b : Boundary. forall i ∈ b.invariants. preserves(traffic(b), i)`。每一个已声明的 `BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`Custom { name }`）都必须由该边界的实际流量加以保持。

**为何重要。** 边界不变量是双方共同锁定的契约。一个*声明*了 `AllOrNothing` 却允许部分状态流量通过的边界具有不可靠的事务语义——下游消费方依赖于该契约得到严格履行。

**修复方案。** 从边界声明中移除该不变量（承认放宽后的契约），或重构流量以遵守该不变量（通常通过将其包裹在协调器或两阶段提交中实现）。

---

## AP-013 — DanglingMessageType {#ap-013}

**严重级别：** warning · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `forall m : MessageType ∈ boundary.messages. exists e : WireEncoding ∈ boundary.wire_encoding. e.supports(m)`。跨边界传输的每一种消息类型都必须配置相应的线缆编码（wire encoding）。

**为何重要。** 缺乏编码的消息类型是无法实现的：在运行时，边界无法对该消息进行序列化；审计器也无法检查跨边界传输的内容。

**修复方案。** 设置 `@arch_module(boundary: { wire_encoding: ProtoBuf { schema_path: "..." } })` 或另外四种规范编码之一（`VerumNative`、`Json`、`MsgPack`、`RawBytes`——注意除非有明确理由，否则 `RawBytes` 本身也是一种反模式）。

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `boundary.physical_layer = Network ⇒ BoundaryInvariant::AuthenticatedFirst ∈ boundary.invariants`。每一个 `Network` 边界都必须声明 `AuthenticatedFirst` 不变量。

**为何重要。** 从安全架构视角来看，未实行先认证后通信（authenticated-first）的网络流量是典型的反模式：它会放行未经认证的指令，是大多数安全入侵类别的根本原因。该检查使这一契约在架构层面显式可见。

**修复方案。** 将 `BoundaryInvariant::AuthenticatedFirst` 添加到边界的不变量中，并接入相应的身份认证机制（TLS 客户端证书、OAuth2 持有者令牌、mTLS 等）。

---

## AP-015 — DeterministicViolation {#ap-015}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `Shape.tag = "dst_test" ⇒ ∀ deps. deterministic(deps)`。确定性模拟测试（DST）cog 不得依赖非确定性原语（系统时间、随机数、网络排序、文件系统枚举顺序）。

**为何重要。** DST 测试对可复现性有严格要求：其裁决结果必须仅是随机种子的函数。使用 `Time::now()` 或 `Random::default()` 的测试会产生不稳定的结果，审计编年史无法采信此类结果。

**修复方案。** 将非确定性来源作为[上下文](../../language/context-system)（`using [Clock, Rng]`）注入，并在测试框架中接入确定性实现。

---

## AP-016 — CapabilityDuplication {#ap-016}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `forall c : Linear ∈ Shape.requires. multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`。线性能力最多只能被使用一次。

**为何重要。** 线性性即多重性为 1；两次使用一个线性能力会违背支撑 Verum 安全性保证的子结构逻辑（substructural logic）规范。

**修复方案。** 精确消费该能力一次；若该能力允许复制，则将其 `@quantity(1)` 弱化为 `@quantity(omega)`。

---

## AP-017 — OrphanCapability {#ap-017}

**严重级别：** warning · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `forall c : Relevant ∈ Shape.requires. exercised(c, body(cog))`。声明在 `requires` 中的相关能力（relevant capability）必须在 cog 实现体中的某处实际被使用。

**为何重要。** 相关能力（子结构多重性 ≥ 1）*要求必须被使用*。孤立的相关能力要么属于过度声明的接口表面（应予以移除），要么属于缺失的实现逻辑（应修复实现体）。无论哪种情况，当前架构都与 cog 的实际行为不符。

**修复方案。** 从 `requires` 中移除该能力，或在实现体中补全缺失的使用。

---

## AP-018 — MissingHandoff {#ap-018}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.2

**谓词。** `forall composition c. c.passes_capability ⇒ c.target ∈ Shape.composes_with`。将某个能力交接（handoff）给另一 cog 的 cog，必须将被交接方列入 `composes_with`。

**为何重要。** 能力交接是带有副作用的组合：接收方 cog 持有了某种能力，而审计器却无法从发送方 cog 的 `composes_with` 列表中追踪到这一交接。该检查确保每一次交接都在架构上可见。

**修复方案。** 将接收方 cog 的标识符添加到发送方 cog 的 `composes_with` 列表中。

---

## AP-019 — FoundationDowngrade {#ap-019}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.2

**谓词。** `forall (A → ... → B) ∈ proof_chain. A.foundation.strength ≥ B.foundation.strength ∨ exists bridge(A, B)`。无论直接还是传递的证明链，在没有显式函子桥的情况下，均不得在步骤之间静默降级基础体系。

**为何重要。** 在证明组合下，基础体系强度具有单调性：Cubical 证明可以导入到 HoTT 上下文中，但反过来则需要一个证明保持契约的桥接。静默降级会掩盖该证明在上游基础体系中已不再具有承载力这一事实。*传递性*情形则更为隐蔽：链条 `Cubical → HoTT → ZFC` 中的每条相邻边都可能凭借局部桥接声明通过检查，但端到端的组合却下降了两个层级。

**实现方式。** 该检查在两个层次上运行——直接的一跳边层面（已存在于 `peer_resolution` 分组中）以及基于 `verum_kernel::arch_transitive::for_each_transitive_peer` 组合的传递层面。间接违规会在 `depth ≥ 2` 时出现在 `PhaseInputs.foundation_downgrades` 中；常规的 AP-019 发射器会同时消费这两个来源。请参阅[审计协议 → 传递性对等解析层](../audit-protocol#10-the-transitive-peer-resolution-layer)。

**修复方案。** 添加通过 `@framework(bridge_corpus, ...)` 引用的函子桥，或对齐整条证明链，使其自始至终在较弱的基础体系中工作。

---

## AP-020 — TimeBoundLeakage {#ap-020}

**严重级别：** warning · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `forall c : TimeBound ∈ Shape.requires. exercised_within(c.until, c)`。限时能力（time-bound capability）必须在其声明的过期时间之前被行使。

**为何重要。** 一个在行使之前就可能超时的限时能力在架构层面上属于死代码——它消耗了审计预算，却未能保护任何边界。

**修复方案。** 收紧签发作用域以确保能力在过期前被行使，或延长过期策略使其覆盖实际使用窗口。

---

## AP-021 — PersistenceMismatch {#ap-021}

**严重级别：** warning · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `forall c : Persist ∈ Shape.requires. durable(operations_under(c))`。`Persist` 能力必须守卫真正具有持久语义的操作。

**为何重要。** 为仅写入内存缓冲区的操作声明 `Persist { medium: Disk { path } }` 属于范畴错误：审计编年史记录为“已持久化”，但该操作在进程退出时便会消失。

**修复方案。** 将操作迁移至持久化介质（实际的磁盘写入、数据库提交、分布式日志追加），或将该能力降级为非持久化风味。

---

## AP-022 — CapabilityLaundering {#ap-022}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.2

**谓词。** `forall (A → B → C) ∈ capability_chain. A.privilege ≤ C.privilege ⇒ visible_handoff(A, B) ∧ visible_handoff(B, C)`。跨多跳的权限提升必须在每一步都穿过显式可见的边界进行追踪。

**为何重要。** 能力洗白（capability laundering）在架构上相当于安全上下文中的权限提升：最终的 cog 获得了更高的权限，而审计器却无法将其归因于特定的来源。每一跳都必须声明其交接的内容，以便编年史重构完整链条。

**修复方案。** 在发送方 cog 的 `composes_with` 列表和接收方 cog 的 `requires` 列表中，将每一次提升权限的交接显式化。

---

## AP-023 — FoundationForgery {#ap-023}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.2

**谓词。** `Shape.foundation.consistent_with(cited_axioms)`。声明 `foundation: Hott` 的 cog 不得引用来自 HoTT 无法解释的基础体系的 `@framework(corpus, ...)` 公理。

**为何重要。** 基础体系伪造（foundation forgery）是最隐蔽的架构缺陷之一：审计器查看 `Shape` 时看到的是“该 cog 使用 HoTT”，但其实现体却依赖需要 ZFC 外加额外不可达基数才能成立的公理。这会导致审计裁决仅在纸面上成立，而在事实上并不具备承载力。

**修复方案。** 将所引用的语料库与已声明的基础体系对齐，或将声明的基础体系更改为能够接纳所有被引用公理的体系。

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.2

**谓词。** `forall path = (A_1 → ... → A_n) ∈ citation_chain. ∀ i. A_i.lifecycle.rank() ≥ A_{i+1}.lifecycle.rank()`。将直接引用倒退规则（AP-009）提升至传递引用链。

**为何重要。** 定理 `[T]` 可以合法地引用公设 `[P]`，而该公设又合法地引用了另一个定理 `[T]`；但如果链条中途经过了假设 `[H]`，尽管没有任何单步引用发生等级倒退，原定理依然继承了假设的强度。传递性遍历能够暴露此类问题。

**实现方式。** 该谓词通过 `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` 进行检查——这是一个遍历 `Session.arch_shape_registry` 的深度优先遍历器，内置防环机制，且 `MAX_TRANSITIVE_DEPTH = 32`。过滤条件为 `depth ≥ 2`：深度为 1 的（直接）倒退由 AP-009 捕获。违规记录会连同完整的中间 cog 路径一起出现在 `PhaseInputs.transitive_lifecycle_regressions` 中，从而在审计输出中保留完整链条。

**修复方案。** 将链条中的每一个环节都成熟度提升至至少不低于引用方制品的等级，或插入显式的降级标记以切断传递性声明。

---

## AP-025 — DeclarationDrift {#ap-025}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `Shape == infer_shape(body(cog))`。已声明的 `@arch_module(...)` 形态必须与从 cog 实现体推断出的形态相匹配。

**为何重要。** 声明漂移（declaration drift）是兜底性的架构缺陷：实现体做了声明未涵盖的事情（或反之）均构成了架构层面上的虚假陈述。审计器读取属性时，属性必须反映真实情况。

**修复方案。** 更新声明以匹配实现体（审计首选的修复方式），或移除实现体中声明所不允许的内容。

---

## AP-026 — FoundationContentMismatch {#ap-026}

**严重级别：** warning · **阶段：** arch-check · **稳定版本：** v0.2

**谓词。** `forall construct ∈ body(cog). construct.foundation ⊆ Shape.foundation.admitted_constructs()`。cog 的实现体不得调用属于与已声明基础体系不同体系的语言构造。

**为何重要。** 在基于 ZFC 基础体系的 cog 中出现仅限 Cubical 的构造（`Path`、`hcomp`、`transp`），说明要么该 cog 声明有误，要么该构造正在被非形式化地使用。无论哪种情况，审计器关于基础体系强度的推理都是错误的。

**修复方案。** 将 `Shape.foundation` 更改为接纳该构造的基础体系，或重写实现体以避免使用外来基础体系的构造。

---

## CVE 表述卫生分组（AP-033 .. AP-040） {#cve-articulation-hygiene-band-ap-033--ap-040}

CVE-AH 分组将 ATS-V 在首个规范版本中所缺失的 [CVE 架构](../cve/overview.md)核心承载概念落地为可执行检查：包括 [E 轴的三种语义](../cve/three-axes.md#three-senses)、[七符号表述规范](../cve/seven-symbols.md)、[认知基底披露](../cve/overview.md#substrate-disclosure)、[形式锚定边界](../cve/overview.md#anchoring-disclosure)、[基于声明目的的审计终止](../cve/overview.md#purpose-disclosure)、L6 语域禁令（§16），以及自指的算子+不动点规范（§16）。AP-040 闭合了[架构修订不变量 **R4**](../cve/architectural-revisions.md)。

该分组中的模式既可能在 **arch-check** 阶段（涉及 `Shape.declarations` 的逐 cog 谓词）触发，也可能在 **post-arch** 阶段（遍历 cog 图的传递性谓词）触发。

---

## AP-033 — RetractedCitationUse {#ap-033}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.3

**谓词。** `forall c ∈ Shape.composes_with. ¬ matches(lifecycle(c), Lifecycle::Retracted{..})`，除非引用方 cog 本身亦为 `Lifecycle::Retracted`。

**为何重要。** 与 [AP-009 LifecycleRegression](./classical.md#ap-009) 不同：AP-009 针对一般的等级倒退触发；而 AP-033 则专门针对 `[✗]` 引用触发，无论引用方的等级如何。撤回记录中的 `reason` 字段具有承载性作用——静默引用会破坏审计编年史依据 [cve-architecture 规范 §3.5](../cve/seven-symbols.md#37-retracted--withdrawn) 所承担的**反例**角色。

**修复方案。** 移除该引用，或迁移至撤回记录中所声明的 `replacement` 替代制品。

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**严重级别：** strict 模式下为 error，其他模式下为 warning · **阶段：** arch-check · **稳定版本：** v0.3

**谓词。**
`matches(Shape.lifecycle, Lifecycle::Hypothesis{..}) ⇒ has_attribute(@plan(...))`。

**为何重要。** 依据 [cve-architecture 规范 §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)，`[H]` 假设（Hypothesis）是对一条已清晰表述的成熟路径的结构性承诺。若缺少 `@plan(...)`，该 cog 实际上已退化为 `[I]` 阐释（Interpretation）——一个隐藏的 CVE 违背者——却未明确标出这种退化。AP-034 闭合了这一静默退化缺陷。

**修复方案。** 为该 cog 添加 `@plan(target: "v0.X", milestones: [...])`，或显式降级为 `Lifecycle::Interpretation { reason: "..." }`。

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.3

**谓词。**
`matches(Shape.lifecycle, Lifecycle::Interpretation{..}) ⇒ ¬ Shape.strict ∧ ¬ in_mature_corpus(cog)`。

**为何重要。** 依据 [cve-architecture 规范 §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself)，成熟语料库中必须包含零个 `[I]` 条目。`[I]` 状态是典型的 CVE 违背者：三条坐标轴全部缺失且无形式化计划。成熟工程实践通过以下三种转换之一来闭合每一个 `[I]`：证明 → `[T]`/`[C]`、附带 `@plan(...)` 降级 → `[H]`，或移除该 cog。

**修复方案。** 应用上述三种转换之一。将该状态明确命名为 `[I]` 而非“todo”或“draft”，目的在于迫使开发者做出明确选择，而不是放任其静默腐化。

---

## AP-036 — ObserverImpersonation {#ap-036}

**严重级别：** error · **阶段：** post-arch · **稳定版本：** v0.3

**谓词。** 审计编年史中每一条带观察者标签的产出，其断言语域都必须与观察者角色相匹配。

**为何重要。** 依据 [cve-architecture 规范 §6.7 L6 + §16](../cve/articulation-hygiene.md)，跨观察者角色的语域冲突（例如，将一条 `EndUser` 断言附着在属于 `Architect` 语域的架构形态声明上）是审计编年史中的静默缺陷。与 [AP-029 MissedAdjoint](./mtac.md#ap-029) 不同：AP-029 针对架构决策触发；AP-036 针对审计编年史的陈述文本触发。

**修复方案。** 将观察者角色收窄为与断言内容相匹配的角色，或对断言加以限定以指明其所覆盖的层次。这是一项表述审查准则；当前的 `verum audit --bundle` 并不为该性质提供通用的 L6 证明。

---

## AP-037 — BoundlessAudit {#ap-037}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.3

**谓词。**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`。

**为何重要。** 依据 [cve-architecture 规范 §14.6](../audit-protocol.md#purpose-termination)，审计应当相对于已声明的 `Purpose` 终止。缺少 `Purpose` 时，审计协议便没有停机准则，从而退化为无止境的打磨——对于图灵完备系统而言这受莱斯定理（Rice's theorem）所禁止，对于训练模型而言则受高维权重天然不透明性所禁止。

**修复方案。** 在 `@arch_module(...)` 中添加：

```verum
declarations: ShapeDeclarations {
    purpose: Some(Purpose {
        role: "...",
        k_min: CveThresholdK.FullWitness,        // 或 TypedSchema、ReferenceImplBounded
        v_min: CveThresholdV.TypecheckPlusTests, // 或 FullFormalProof、NamedCertification
        e_min: CveThresholdE.StructurallyReady,  // 或 DeployedInOneEnv、FunctorialOnly
    }),
    ..ShapeDeclarations.empty()
}
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**严重级别：** error · **阶段：** arch-check · **稳定版本：** v0.3

**谓词。**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`。

**为何重要。** 依据 [cve-architecture 规范 §1.5](../cve/overview.md#substrate-disclosure)，披露认知基底（cognitive substrate）是运行卫生的一部分——CVE 明确自身所处的模式，而不伪装成通用的中立装置。一个未显式声明基底的 strict 模式 `[T]` cog 在操作上与空洞的普适性声明无法区分。

**修复方案。** 在 `@arch_module(...)` 中添加：

```verum
declarations: ShapeDeclarations {
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    // ... 对于非默认基底域中的 cog，也可使用 HolisticRelational、ActionCentric、TraditionTransmitting
    ..ShapeDeclarations.empty()
}
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**严重级别：** strict 模式下为 error，其他模式下为 warning · **阶段：** arch-check · **稳定版本：** v0.3

**谓词。**
`(matches(Shape.lifecycle, Lifecycle::Theorem{..}) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`。

CHL 域为 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`；`CustomFoundation { ... }` 位于 CHL 域**之外**。

**为何重要。** 依据 [cve-architecture 规范 §4.5](../cve/overview.md#anchoring-disclosure)，CHL 锚定是七种锚定中最为完善的一种；将 CVE 法则扩展至其他领域（自动机理论、控制论、分布式协议、函数式系统、制度设计）需要显式声明。缺少该声明时，制品会静默继承其并不满足的 CHL 语义。

**修复方案。** 在 `@arch_module(...)` 中添加：

```verum
declarations: ShapeDeclarations {
    anchoring: Some(FormalAnchoring.AutomataTheory),
    // ... 或 ControlTheory、DistributedProtocols、FunctionalSystems、
    //     InstitutionalDesign、CustomAnchoring("...")，取决于实际的形式化领域
    ..ShapeDeclarations.empty()
}
```

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**严重级别：** strict 模式下为 error，其他模式下为 warning · **阶段：** arch-check · **稳定版本：** v0.4

**谓词。**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`，
其中 `self_path` 是该 cog 的全限定模块路径。

**为何重要。** 依据 [cve-architecture 规范 §16](../cve/articulation-hygiene.md#self-reference-spec) 的表述卫生准则，每一项自指（self-X）声明都必须重新表述为附带所引用不动点类定理的 `(operator T_X, fixed point Fix(T_X))`。裸自指断言（cog 在 `composes_with` 中引用自身、能力目标指向该 cog 自身的 holon、宪章批准其自身的修订程序）在操作上与罗素悖论（Russell-paradox）构造无法区分：若没有见证，链条的审计器无法分辨合法的不动点与循环自指。AP-040 闭合了[架构修订未决不变量 **R4**](../cve/architectural-revisions.md#7-open-invariants)。

**检测范围。** 该检查审查三个文本表面：

1. `shape.composes_with` —— 直接自引用（最常见）。
2. `shape.exposes` 与 `shape.requires` —— 能力目标（`Read`/`Write` 资源标签、`Custom` 能力标签）中目标文本包含该 cog 自身路径的情形。示例：
   - 由 `synarc.governance.constitution` cog 声明的 `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))` → 通过能力目标产生的自指。
   - 路径匹配 `<self>` 的 cog 所声明的 `Capability.CustomCapability("synarc:holon/<self>")` → 通过自定义标签产生的自指。
3. 该检查是**字符串层面**而非语义层面的；它捕获裸断言。更隐蔽的语义自指（例如一个 cog 引用另一个 cog，而后者又引用前者）则由 AP-003 `DependencyCycle` 加以约束。

**修复方案。** 在 `@arch_module(...)` 中添加 `declarations.self_reference: Some(...)`：

```verum
declarations: ShapeDeclarations {
    self_reference: Some(SelfReferenceWitness {
        operator:       "path.to.operator_cog",     // T_X
        fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
        fixpoint_class: FixpointClass.Banach,
        //          // 或 Tarski / Adamek / CustomFixpoint("...")
    }),
    ..ShapeDeclarations.empty()
}
```

算子 cog 的生命周期必须 ≥ `Conditional`，并消除所引用的不动点类义务。不动点类指明了由哪条定理保证 `Fix(T_X)` 的存在性（以及在适用时的唯一性）：

| 类 | 定理 | 适用引用场景 |
|-------|---------|--------------|
| `Banach` | Banach 不动点定理 | 完备度量空间上的压缩算子 |
| `Tarski` | Tarski-Knaster 定理 | 完备格上的单调算子 |
| `Adamek` | 始代数上的 Adamek 定理 | 余完备范畴上的连续函子 |
| `CustomFixpoint(citation)` | 用户引用的定理 | 需要 `@framework(...)` 属性 |

**完整示例。** 不带见证与带有见证的宪章修订 cog：

```verum
// 在 strict 模式下触发 AP-040：
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // 自指
    strict:        true,
    // 省略 declarations
)
module synarc.governance.constitution;
```

```verum
// 予以准入（宪章作为修订算子的不动点）：
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    declarations: ShapeDeclarations {
        self_reference: Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: FixpointClass.Banach,
        }),
        ..ShapeDeclarations.empty()
    },
)
module synarc.governance.constitution;
```

第二种形式将裸自指重新表述为“宪章是在 Banach 定理下修订算子的唯一不动点”。修订算子 cog 消除了压缩系数界限；由于见证存在，AP-040 准入该 cog。

---

## 另请参阅 {#see-also}

- [反模式目录概览](./overview.md) —— 包含完整 40 项列表的索引页面。
- [能力 / 组合核心（AP-001..AP-010）](./classical.md)
- [模态时序反模式（AP-027..AP-032）](./mtac.md)
- [反射塔](../../verification/reflection-tower) —— AP-011 `LAbs` 声明的 MSFS 定理 5.1 支撑。
- [三层引用模型](../../language/memory-model) —— AP-016 `CapabilityDuplication` 的线性性规范。
- [CVE 概览](../cve/overview.md) —— CVE-AH 分组（AP-033..AP-040）所落实的 cve-architecture 规范原语。
- [审计协议 —— 通过 Purpose 实现终止](../audit-protocol.md#purpose-termination) —— AP-037 在 CVE-AH 分组中的核心承载概念。
- [表述卫生 §8 —— 自指](../cve/articulation-hygiene.md#self-reference-spec) —— AP-040 背后的算子+不动点规范。
- [架构修订编年史 §7 —— R4 闭合](../cve/architectural-revisions.md) —— AP-040 所闭合的未决不变量。
