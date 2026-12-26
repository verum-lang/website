---
sidebar_position: 3
title: "边界 / 生命周期 / 能力本体论 + CVE 表述卫生（AP-011..AP-026 + AP-033..AP-040）"
description: "边界、生命周期与能力本体论反模式（AP-011..AP-026）及 CVE 表述卫生分组（AP-033..AP-040）：层级可采纳性、边界不变量、消息声明、身份认证、确定性、能力风味、生命周期传递性、声明漂移、基础体系对齐与 CVE 表述规范。"
slug: "/zh/docs/architecture-types/anti-patterns/articulation"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# 边界 / 生命周期 / 能力本体论 + CVE 表述卫生（AP-011..AP-026 + AP-033..AP-040） {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

本页涵盖来自两个分组的 **24 项反模式**：

- **AP-011..AP-026（16 项模式）** —— 边界、生命周期与能力本体论。它们涵盖**能力本体论**（线性 / 仿射 / 相关 / 无限制风味）、**边界规范**（消息声明、身份认证、不变量）以及**生命周期 / 基础体系传递性**（传递引用链、声明与实现体漂移、基础体系与内容对齐）。
- **AP-033..AP-040（8 项模式）** —— CVE 表述卫生（articulation-hygiene）。它们涵盖 cog 如何*表述*其构造性（Constructive）/ 可验证性（Verifiable）/ 可执行性（Executable）义务消除：已撤回引用的使用、无成熟规划的假设、成熟语料库中的阐释性条目、观察者冒充、无界审计、隐式基底、锚定过度延伸，以及缺少显式算子见证的自指。

本页中的模式既可能在 **arch-check** 阶段（基于 `Shape` 与 [`DiagnosticContext`](../../reference/glossary) 的逐 cog 谓词）触发，也可能在 **post-arch** 阶段（遍历 cog 图的传递性谓词）触发。

每个条目均转述了 `crates/verum_kernel/src/arch_anti_pattern.rs` 中强制执行的谓词。关于完整的 46 项反模式目录索引，请参阅[反模式概览](./overview.md)和[目录索引](./coherence.md)。

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**严重级别：** error · **阶段：** arch-check · **分组：** ontology

**谓词。** `Shape.stratum ≠ MsfsStratum.LAbs`。声明 `stratum: MsfsStratum.LAbs` 的 cog 违背了 AFN-T α（MSFS 定理 5.1）：绝对基础层级（absolute foundation stratum）按构造即一致为空。

**为何重要。** `LAbs` 是 MSFS 层次结构中用于表示“层次之外”的标记；任何*声称*属于 `LAbs` 的 cog 都在宣称 AFN-T α 所证伪的事物。该检查用于保护[反射塔（reflection tower）](../../verification/reflection-tower)免遭静默的层级破坏。

**修复方案。** 根据 cog 在模空间（moduli space）中的实际位置，将层级修改为 `{LFnd, LCls, LClsTop}` 之一。

---

## AP-012 — InvariantViolation {#ap-012}

**严重级别：** error · **阶段：** post-arch · **分组：** ontology

**谓词。** `forall (boundary, invariant, holds) ∈ DiagnosticContext.boundary_invariant_status. holds == true`。`preserves` 中声明的每一个 `BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`CustomInvariant(Text)`）都必须由该 cog 的实现加以保持。

**为何重要。** 边界不变量是双方共同锁定的契约。一个*声明*了 `AllOrNothing` 却允许部分状态流量通过的边界具有不可靠的事务语义——下游消费方依赖于该契约得到严格履行。

**修复方案。** 从 `preserves` 中移除该不变量（承认放宽后的契约），或重构实现体以遵守该不变量（例如通过将状态更新包裹在协调器或两阶段提交中实现）。

---

## AP-013 — DanglingMessageType {#ap-013}

**严重级别：** error · **阶段：** arch-check · **分组：** ontology

**谓词。** `DiagnosticContext.dangling_message_types.is_empty()`。cog 实现体发送或接收的每一种跨模块消息类型都必须在边界的 `messages_in` 或 `messages_out` 列表中声明。

**为何重要。** 未经声明的跨模块流量会导致静默的模式漂移（schema drift）：消费方无法校验跨越边界的数据，审计器也无法验证发送方与接收方之间的兼容性。

**修复方案。** 将每一种跨边界类型作为已声明的 `MessageType`（例如 `core.architecture.types` 中的 `MessageType.TypedMessage(name, schema_hash)`）添加到边界的 `messages_in` / `messages_out` 列表中，并配以类型化的 `WireEncoding`（`VerumNative`、`ProtoBuf(Text)`、`JsonEncoding(Text)` 或 `MsgPack`；避免无正当理由地使用 `RawBytes`）。

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**严重级别：** error · **阶段：** arch-check · **分组：** ontology

**谓词。** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒ BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants`（通过 `DiagnosticContext.network_boundaries_without_auth` 检查）。每一个网络边界都必须声明 `BoundaryInvariant.AuthenticatedFirst`。

**为何重要。** 未实行先认证后通信（authenticated-first）的网络流量会放行未经认证的指令跨越信任边界。该检查将“在处理载荷前先完成对端认证”确立为显式的架构要求。

**修复方案。** 将 `BoundaryInvariant.AuthenticatedFirst` 添加到边界的 `invariants` 列表中，并接入相应的身份认证机制（mTLS、TLS 客户端证书、OAuth2 持有者令牌或 SPIFFE 身份标识）。

---

## AP-015 — DeterministicViolation {#ap-015}

**严重级别：** error · **阶段：** arch-check · **分组：** ontology

**谓词。** `DiagnosticContext.deterministic_violations.is_empty()`。每一个标注了 `@deterministic` 的函数都不得调用非确定性原语（系统时间、随机数生成、文件系统修改时间 mtime 或网络排序）。

**为何重要。** `@deterministic` 函数支撑回放验证和确定性模拟测试（DST）：在跨运行、跨主机和跨时钟域的情况下，其输出必须严格是输入与随机种子的纯函数。

**修复方案。** 移除 `@deterministic`，或者将非确定性依赖作为[上下文](../../language/context-system)（`using [Clock, Rng]`）或参数显式注入，并在测试中提供确定性实现。

---

## AP-016 — CapabilityDuplication {#ap-016}

**严重级别：** error · **阶段：** arch-check · **分组：** ontology

**谓词。** `forall c : Linear ∈ Shape.requires. multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`（通过 `DiagnosticContext.linear_capability_duplications` 检查）。线性能力（`@quantity(1)`）在每个绑定中最多只能被消费一次。

**为何重要。** 线性性即多重性为 1；两次使用一个线性能力等价于凭空伪造一项新能力，违背了支撑 ATS-V 资源核算的子结构逻辑（substructural-logic）规范。

**修复方案。** 精确消费该能力一次；若允许复制，则将该绑定从 `@quantity(1)` 放宽为 `@quantity(omega)`；或者在资源支持拆分时使用显式的拆分组合子。

---

## AP-017 — OrphanCapability {#ap-017}

**严重级别：** warning · **阶段：** arch-check · **分组：** ontology

**谓词。** `forall c : Relevant ∈ Shape.requires. exercised(c, body(cog))`（通过 `DiagnosticContext.relevant_capability_orphans` 检查）。声明在 `requires` 中的相关能力（relevant capability）必须在 cog 实现体中至少被行使一次。

**为何重要。** 相关能力带有“至少一次”契约。未使用的相关能力意味着存在死代码，或者 `requires` 声明已经过时、夸大了该 cog 的实际需求。

**修复方案。** 从 `requires` 中移除该孤立能力，或在实现体中补全缺失的消费点。

---

## AP-018 — MissingHandoff {#ap-018}

**严重级别：** error · **阶段：** post-arch · **分组：** ontology

**谓词。** 对于每一项组合 `A ⊗ B`，均须满足 `B.requires ⊆ A.exposes`（通过 `DiagnosticContext.composition_handoff_gaps` 检查）。`composes_with` 中对等 cog 所要求的每一项能力都必须在交接（handoff）中被暴露。

**为何重要。** 当对等方要求的能力未被发送方 cog 暴露时，组合 `A ⊗ B` 无法通过类型检查；未记录的交接会向审计器隐藏能力的流动路径。

**修复方案。** 将缺失的能力添加到 `exposes` 中，或者将该对等方从 `composes_with` 中移除，改经由能够提供该交接的中间 cog 进行路由。

---

## AP-019 — FoundationDowngrade {#ap-019}

**严重级别：** error · **阶段：** post-arch · **分组：** ontology

**谓词。** `forall (A → ... → B) ∈ proof_chain. A.foundation.strength ≥ B.foundation.strength ∨ exists bridge(A, B)`（通过 `DiagnosticContext.foundation_downgrades` 检查）。无论直接还是传递的证明链，在没有显式函子桥的情况下，均不得在步骤之间静默降级基础体系。

**为何重要。** 与基础体系严格更弱的对等方组合会静默削弱具有承载力的证明。在传递情形下，诸如 `Cubical → HoTT → ZFC` 这样的多跳链条在局部看起来可能合情合理，但在端到端层面依然发生了基础体系降级。

**实现方式。** 该检查同时运行在直接一跳边表面以及由 `verum_kernel::arch_transitive::for_each_transitive_peer` 支撑的传递层面上。间接违规会在 `depth ≥ 2` 时出现在 `PhaseInputs.foundation_downgrades` 中；AP-019 检查器同时消费这两个来源。请参阅[审计协议 → 传递性对等解析层](../audit-protocol#10-the-transitive-peer-resolution-layer)。

**修复方案。** 添加通过 `@framework(bridge_corpus, ...)` 或 `@arch_corpus(foundation_bridges: [...])` 引用的函子桥，或将整条证明链统一对齐到兼容的基础体系。

---

## AP-020 — TimeBoundLeakage {#ap-020}

**严重级别：** error · **阶段：** arch-check · **分组：** ontology

**谓词。** `forall c : TimeBound ∈ Shape.requires. exercised_within(c.until, c)`（通过 `DiagnosticContext.time_bound_leaks` 检查）。`Capability.TimeBound` 不得在超出其声明的 TTL 之后继续使用。

**为何重要。** 在超过声明过期时间后使用限时能力，在能力生命周期层面等价于释放后使用（use-after-free）：签发方假定该权限在调用点执行之前已经失效。

**修复方案。** 收紧签发作用域或调整 TTL 以覆盖使用窗口，或者将延迟执行的操作拆分到另一个获取新限时能力的独立 cog 中。

---

## AP-021 — PersistenceMismatch {#ap-021}

**严重级别：** warning · **阶段：** arch-check · **分组：** ontology

**谓词。** `forall c : Persist ∈ Shape.requires. durable(operations_under(c))`（通过 `DiagnosticContext.persistence_mismatches` 检查）。`Capability.Persist` 声明必须对应真正具有持久语义的操作。

**为何重要。** 为内存缓冲区写入声明 `Capability.Persist(PersistenceMedium.Disk(path))`（或 `capability_persist_disk(path)`）夸大了持久性保证：审计编年史记录为持久存储，但进程退出时状态实际上便会蒸发。

**修复方案。** 为该操作添加持久化屏障（fsync、数据库提交或持久化日志追加），或将 `Persist` 替换为非持久化能力（例如 `Write`）。

---

## AP-022 — CapabilityLaundering {#ap-022}

**严重级别：** error · **阶段：** post-arch · **分组：** ontology

**谓词。** `DiagnosticContext.capability_laundering_chain_length < 2`。禁止在缺少逐跳显式理由的情况下，经由中间 cog 构造多跳权限提升链（例如 `Escalate → Persist → Network`）。

**为何重要。** 能力洗白（capability laundering）在架构上对应多跳权限提升：链条末端实际行使的权限超出了任何单一声明所显式授权的范围。

**修复方案。** 在发送方 cog 的 `composes_with` / `exposes` 列表以及接收方 cog 的 `requires` 列表中，将每一次提升权限的跳步显式化，或者将该链条合并为单个可审查的提权点。

---

## AP-023 — FoundationForgery {#ap-023}

**严重级别：** error · **阶段：** post-arch · **分组：** ontology

**谓词。** `DiagnosticContext.foundation_forgeries.is_empty()` —— `Shape.foundation` 必须与 cog 内部 `@framework(...)` 声明所引用的公理语料库一致。

**为何重要。** 声明 `foundation: Foundation.Hott` 却引用需要 ZFC 的公理的 cog，会从错误的元理论宇宙引入假设，导致局部证明语料库不再一致。

**修复方案。** 将所引用的语料库与已声明的基础体系对齐，修改 `Shape.foundation` 以匹配所引用的语料库，或插入显式的基础体系桥接。

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**严重级别：** error · **阶段：** post-arch · **分组：** ontology

**谓词。** `forall path = (A_1 → ... → A_n) ∈ citation_chain. A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`。cog 不得传递性地引用生命周期等级严格更低的制品（只要任意可达的终端 cog 满足 `lc.rank() < self_rank` 即触发违规）。该规则将 [AP-009 LifecycleRegression](./classical.md#ap-009) 提升至多跳链条。

**为何重要。** 定理 `[T]` 引用条件命题 `[C]`，而后者又引用假设 `[H]` 或阐释 `[I]`，即便直接引用看似无害，该定理依然建立在未经证明的基础之上。

**实现方式。** 通过 `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` 进行检查——这是一个遍历 `Session.arch_shape_registry` 的深度优先遍历器，具备防环机制且 `MAX_TRANSITIVE_DEPTH = 32`。深度为 1 的倒退由 AP-009 捕获；多跳链条（`depth ≥ 2`）会连同中间 cog 路径一起出现在 `PhaseInputs.transitive_lifecycle_regressions` 中。

**修复方案。** 将链条中的每一个环节都成熟度提升至至少达到引用方制品的等级，或撤回 / 降级该引用依赖。

---

## AP-025 — DeclarationDrift {#ap-025}

**严重级别：** warning（对于 AT-5 格式错误的 `consumes` 条目为 error） · **阶段：** arch-check · **分组：** ontology

**谓词。** `Shape == infer_shape(body(cog))`（通过 `DiagnosticContext.declaration_drift` 检查），且 `Shape.consumes` 中的每一项都必须符合 `<resource>/<positive_int> <unit>` 格式，其中 `unit ∈ {bytes, ops, ms, ns}`（由 `check_consumes_format_v` 检查，违规时以 `Error` 级别发出 `AP-025`）。

**为何重要。** 声明漂移意味着 `@arch_module(...)` 指纹与实现体的实际行为不一致——要么遗漏了实际使用的能力（隐藏暴露面），要么声称了未使用的能力（过时足迹）。自由格式的 `consumes` 字符串同样会破坏下游的资源核算。

**修复方案。** 更新 `@arch_module(...)` 使其与推断形态一致（或调整实现体以符合声明），并将所有 `consumes` 条目改写为规范格式（例如 `"randomness/16384 bytes"` 或 `"compute/1000000 ops"`）。

---

## AP-026 — FoundationContentMismatch {#ap-026}

**严重级别：** error · **阶段：** arch-check · **分组：** ontology

**谓词。** `forall (construct, f) ∈ DiagnosticContext.foreign_foundation_constructs. f.directly_subsumed_by(&Shape.foundation)`。实现体中使用的每一种特定于基础体系的构造都必须属于该 cog 声明的基础体系，或属于被其直接包含的体系（恒等关系、`Mltt → Cic`、`Hott → Cubical`）。

**为何重要。** AP-023 在声明与语料库层面检查基础体系伪造，而 AP-026 则捕获实现体内部本身的外来基础体系构造（例如在声明为 HoTT 的 cog 中未经桥接就使用仅限 CIC 的消除子）。

**修复方案。** 为该构造插入基础体系桥接，将 `Shape.foundation` 修改为包含该构造的基础体系，或使用已声明基础体系原生的构造重写实现体。

---

## CVE 表述卫生分组（AP-033 .. AP-040） {#cve-articulation-hygiene-band-ap-033--ap-040}

CVE 表述卫生分组将 [CVE 架构](../cve/overview.md)的核心承载概念落地为可执行检查：包括 [E 轴的三种语义](../cve/three-axes.md#three-senses)、[七符号表述规范](../cve/seven-symbols.md)、[认知基底披露](../cve/overview.md#substrate-disclosure)、[形式锚定边界](../cve/overview.md#anchoring-disclosure)、[基于声明目的的审计终止](../cve/overview.md#purpose-disclosure)、L6 语域规范，以及自指的算子+不动点规则。AP-040 强制执行[架构修订不变量 **R4**](../cve/architectural-revisions.md)。

该分组中的模式既可能在 **arch-check** 阶段（检查 `Shape.lifecycle` 与 `Shape.declarations` 的逐 cog 谓词）触发，也可能在 **post-arch** 阶段（图与编年史检查）触发。

---

## AP-033 — RetractedCitationUse {#ap-033}

**严重级别：** error · **阶段：** post-arch · **分组：** cve-ah

**谓词。** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒ forall (_, lc) ∈ DiagnosticContext.cited_lifecycles. ¬ matches(lc, Lifecycle.Retracted(..))`。任何活跃（未撤回）的 cog 均不得引用 `[✗]` `Lifecycle.Retracted` cog。

**为何重要。** 与 [AP-009 LifecycleRegression](./classical.md#ap-009) 不同：AP-009 针对一般的等级倒退触发；而 AP-033 专门针对 `[✗]` 引用触发，与引用方的等级无关。撤回记录中的 `reason` 字段具有承载作用——静默引用会破坏审计编年史依据 [cve-architecture 规范 §3.5](../cve/seven-symbols.md#37-retracted--withdrawn) 所承担的反例角色。

**修复方案。** 移除该引用，或迁移至撤回记录中声明的替代制品。

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**严重级别：** strict 模式下为 error，其他模式下为 warning · **阶段：** arch-check · **分组：** cve-ah

**谓词。**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒ DiagnosticContext.has_plan_attribute`。

**为何重要。** 依据 [cve-architecture 规范 §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)，`[H]` 假设（Hypothesis）承载着对已清晰表述的成熟路径的结构性承诺。若缺少 `@plan(...)`，该 cog 在运行上会退化为 `[I]` 阐释（Interpretation）——即一个未经承认的 CVE 违背者。

**修复方案。** 为该 cog 添加 `@plan(target: "...", milestones: [...])`，或显式降级为 `Lifecycle.Interpretation("...")`。

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**严重级别：** error · **阶段：** arch-check · **分组：** cve-ah

**谓词。**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒ ¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`。

**为何重要。** 依据 [cve-architecture 规范 §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself)，成熟或严格语料库中必须包含零个 `[I]` 条目。`[I]` 状态标志着三条 CVE 坐标轴全部缺失且无形式化计划。请通过证明它（`[T]`/`[C]`）、附带 `@plan(...)` 降级为 `[H]` 或移除该 cog 来闭合每一个 `[I]`。

**修复方案。** 应用上述三种转换之一，而不要在严格或成熟语料库中保留 `[I]` 条目。

---

## AP-036 — ObserverImpersonation {#ap-036}

**严重级别：** error · **阶段：** post-arch · **分组：** cve-ah

**谓词。** `DiagnosticContext.observer_role_register_mismatches.is_empty()`。审计编年史中每一条带观察者标签的产出，其断言语域都必须与声明的观察者角色相匹配。

**为何重要。** 依据 [cve-architecture 规范 §6.7 L6 + §16](../cve/articulation-hygiene.md)，跨观察者角色的语域冲突（例如将一条 `EndUser` 断言附着在属于 `Auditor` 或 `Architect` 语域的架构形态声明上）会在审计编年史中引入静默缺陷。与 [AP-029 MissedAdjoint](./mtac.md#ap-029) 不同：AP-029 针对未配对的重构触发；AP-036 针对编年史陈述文本中的观察者/语域不匹配触发。

**修复方案。** 将观察者角色收窄为与断言内容相匹配的角色，或对断言加以限定以指明其所覆盖的层次。这是一项表述审查准则；`verum audit --bundle` 并不为该性质建立通用的 L6 证明。

---

## AP-037 — BoundlessAudit {#ap-037}

**严重级别：** error · **阶段：** arch-check · **分组：** cve-ah

**谓词。**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`。

**为何重要。** 依据 [cve-architecture 规范 §14.6](../audit-protocol.md#purpose-termination)，审计相对于已声明的 `Purpose` 终止。缺少 `Purpose` 时，协议便没有停机准则，从而退化为无止境的打磨。

**修复方案。** 在 `@arch_module(declarations: ...)` 中添加 `Purpose`：

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // 或 TypedSchema、ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // 或 FullFormalProof、NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // 或 DeployedInOneEnv、FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**严重级别：** error · **阶段：** arch-check · **分组：** cve-ah

**谓词。**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`。

**为何重要。** 依据 [cve-architecture 规范 §1.5](../cve/overview.md#substrate-disclosure)，声明认知基底（cognitive substrate）是运行卫生的一部分——CVE 会披露自身的分析模式，而不伪装成中立的普适装置。

**修复方案。** 在 `@arch_module(declarations: ...)` 中添加 `substrate`：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... 或 HolisticRelational、ActionCentric、TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**严重级别：** strict 模式下为 error，其他模式下为 warning · **阶段：** arch-check · **分组：** cve-ah

**谓词。**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`。

CHL 域为 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`；`CustomFoundation(name, corpus)` 位于 CHL 域**之外**。

**为何重要。** 依据 [cve-architecture 规范 §4.5](../cve/overview.md#anchoring-disclosure)，将 CVE 法则扩展至 Curry-Howard-Lawvere 锚定之外的领域（自动机理论、控制论、分布式协议、函数式系统、制度设计）需要显式声明，以免制品静默继承其并不满足的 CHL 语义。

**修复方案。** 每当 `Lifecycle.Theorem(...)` cog 在非 CHL 的自定义基础体系下运行时，请在 `ShapeDeclarations` 中提供 `anchoring`。由于 `verum_kernel::arch_parse::parse_foundation` 目前在 `@arch_module(foundation: ...)` 中仅接受六个标准的 CHL 无参变体（`ZfcTwoInacc`、`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`），并对 `CustomFoundation(...)` 报错 `ArchParseError.UnknownVariant`，因此自定义基础体系需通过编程方式在 `ModuleShape` 上构造（或随属性声明一同通过 `@framework(<corpus>, "<citation>")` 引用）：

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... 或 ControlTheory、DistributedProtocols、FunctionalSystems、
            //     InstitutionalDesign、CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

当对外部语料库位于 CHL 之外的模块使用 `@arch_module(...)` 时，请直接在属性上附带 `@framework(dfa_corpus, "...")` 并声明 `declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`。

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**严重级别：** strict 模式下为 error，其他模式下为 warning · **阶段：** arch-check · **分组：** cve-ah

**谓词。**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`，
其中 `self_path` 是该 cog 的全限定模块路径（`DiagnosticContext.self_module_path`；为空时跳过检测）。

**为何重要。** 依据 [cve-architecture 规范 §16](../cve/articulation-hygiene.md#self-reference-spec) 的表述卫生准则，每一项自指（self-X）声明都必须重新表述为附带所引用不动点类定理的 `(operator T_X, fixed point Fix(T_X))`。若缺少见证，裸自指断言（cog 在 `composes_with` 中引用自身，或在能力中以自身路径为目标）就无法与不可靠的循环构造区分开来。AP-040 强制执行[架构修订不变量 **R4**](../cve/architectural-revisions.md#7-open-invariants)。

**检测范围。** 该检查审查三个文本表面：

1. `shape.composes_with` —— 直接自引用。
2. `shape.exposes` 与 `shape.requires` —— `Read`/`Write` 资源标签及 `CustomCapability` 标签中目标文本包含 `self_path` 的情形：
   - 由 `synarc.governance.constitution` 声明的 `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`。
   - 由路径匹配 `<self>` 的 cog 声明的 `Capability.CustomCapability("synarc:holon/<self>")`。
3. 该检查是**字符串层面**而非语义层面的；多 cog 环路会由 [AP-003 `DependencyCycle`](./classical.md#ap-003) 捕获。

**修复方案。** 使用 `core.architecture.types` 中的某个 `FixpointClass` 智能构造器（由 `verum_kernel::arch_parse::parse_fixpoint_class` 解析），向 `@arch_module(...)` 添加 `declarations.self_reference: Maybe.Some(...)`：

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // 或 fixpoint_class_tarski() / fixpoint_class_adamek()
            // 或 fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` 是一个记录 `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`，其智能构造器用于选择消除 `Fix(T_X)` 存在性（以及在适用时的唯一性）义务的定理：

| 智能构造器 | `FixpointTheorem` | 范畴与自同态类 |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | 用户引用的定理（需要 `@framework(...)`） |

算子 cog 的生命周期必须 ≥ `Conditional`，并消除所引用的不动点类义务。

**完整示例。** 不带见证与带有见证的宪章修订 cog：

```verum
// 在 strict 模式下触发 AP-040：
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // 省略 declarations
)
module synarc.governance.constitution;
```

```verum
// 予以准入（宪章作为修订算子的不动点）：
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

第二种形式将裸自指重新表述为 `synarc.governance.amendment_operator` 在 Banach 不动点定理下的唯一不动点。修订算子 cog 消除了压缩系数界限；由于见证存在，AP-040 准入该 cog。

---

## 另请参阅 {#see-also}

- [反模式目录概览](./overview.md) —— 包含完整 46 项列表与证明诚实性分组（AP-041..AP-046）的索引页面。
- [能力 / 组合核心（AP-001..AP-010）](./classical.md)
- [模态时序反模式（AP-027..AP-032）](./mtac.md)
- [反射塔](../../verification/reflection-tower) —— AP-011（`LAbs`）的 MSFS 定理 5.1 支撑。
- [三层引用模型](../../language/memory-model) —— 与 AP-016 `CapabilityDuplication` 相关的子结构规范。
- [CVE 概览](../cve/overview.md) —— CVE-AH 分组（AP-033..AP-040）所落实的原语。
- [审计协议 —— 通过 Purpose 实现终止](../audit-protocol.md#purpose-termination) —— AP-037 的终止规范。
- [表述卫生 —— 自指](../cve/articulation-hygiene.md#self-reference-spec) —— AP-040 背后的算子+不动点规范。
- [架构修订编年史 —— R4 闭合](../cve/architectural-revisions.md) —— AP-040 强制执行的不变量。
