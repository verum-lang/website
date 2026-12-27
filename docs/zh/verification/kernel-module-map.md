---
sidebar_position: 5
title: "内核模块映射 — 可信基础设施清单"
description: "verum_kernel crate 中的每个模块、其功能、承担的信任级别以及审计门控如何使用它。"
slug: "/zh/docs/verification/kernel-module-map"
locale: "zh"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "14cec9ce1659390d"
---

# 内核模块映射 {#kernel-module-map}

`verum_kernel` crate 包含证明检查器、推理机制、元数据注册表和诊断审计工具。属于该 crate 并不意味着每个模块都具有证明权威性。本映射表用于区分它们的角色；任何信任审查都必须沿着证书实际使用的特定准入路径进行追踪。

关于分层架构概览，请参阅[可信内核](./trusted-kernel.md)。关于使用这些模块的审计门控，请参阅[审计协议](../architecture-types/audit-protocol.md)。

---

## 快速开始 {#quick-start}

对 Verum 不可约核心内核与差分审计层之间的分层信任边界进行分类：

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## 在 Verum 中检查类型上下文 {#inspecting-a-typing-context-in-verum}

在标准库中，`core.verify.kernel_soundness.judgment.Context` 持有一个有序的名称与类型绑定序列。使用 `Context.new()` 创建空上下文，并使用 `bind` 进行扩展。当两个绑定共享同一名称时，`context_lookup` 会借用最近一次绑定的类型。缺失的名称返回 `Maybe.None`。`context_length` 统计所有绑定，包括被遮蔽的绑定。使用 `core_term_head` 可在上下文保留其负载的同时检查借用项的外层形式。

## 1. 信任层 A — 不可约核心 {#1-trust-layer-a-the-irreducible-core}

为确保可靠性而必须信任的最小集合：

| 模块 | 角色 |
|------|------|
| `proof_checker` | 基于替换的 Π/Σ/Id、一阶索引归纳以及透明 `Let` 检查器（17 条规则）：双向 `infer` / `check`、宇宙处理、受 fuel 限制的 `whnf` 以及避免捕获的替换。 |
| `proof_checker_nbe` | 基于闭包和层级索引引用（level-indexed quotation）的求值规范化（NbE）检查器。关于对给定判断的一致性检查，请参阅[差分测试](./two-kernel-architecture.md)。 |
| `proof_checker_meta` | 宇宙提升操作，包括 `shift_universes` 和 `shift_universes_in_context`。项变换本身并不能确立自洽性定理。 |
| `support` | 共享的 `CoreTerm` 规范化器族（在受 `NORMALIZE_STEP_LIMIT` 限制的驱动器上的 `normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives`）、避免捕获的 `substitute`、`definitional_eq` / `definitional_eq_with_axioms`、立方体面/区间标记（`is_face_top` / `is_face_bot` / `is_interval_one`），以及故障关闭的 `replay_smt_cert` / `replay_smt_cert_with_obligation` 信封校验器（校验信封模式与哈希后返回 `Err(KernelError::UnsupportedSmtCertificate)`）。 |
| `term` | `CoreTerm` 数据类型——证明项表示。共 32 个构造子，涵盖 `Var` / `Constructor` / `Universe` / Π / Σ + 立方体（`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`）+ 精化 + 商（`Quotient` / `QuotIntro` / `QuotElim`）+ 归纳（`Inductive` / `Elim`）+ SMT 信封（`SmtProof`）+ 框架公理 + Diakrisis（`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`）。 |
| `ctx` | 类型上下文（`Context`）+ 框架公理归属（`FrameworkId`）。接口：`extend` / `lookup` / `depth`；每条已注册的公理都携带一个 `FrameworkId`，以便 `verum audit --framework-axioms` 能够枚举完整的外部信任集合。 |
| `errors` | `CheckError` / `KernelError`——内核的错误接口。 |
| `verdict` | 规范的 `VerificationVerdict`，包括 `StructuralOnly`。聚合会保留结构性义务；它们不能通过与无关的已接受判断组合而变为已解除的证明。 |
| `canonical_battery` | 24 份证书的规范测试集——由 `verum audit --differential-kernel`（进程内 N 内核）和 `--differential-lean-checker`（Rust ↔ Lean）共享的单一事实来源。每个 `CanonicalCert` 都携带自己的 `expected_outcome`（无并行查找表）。 |
| `equivalence` | 具名 `CoreTerm` 语法的 α-等价性，按绑定器位置比较绑定名称（包括词法遮蔽），同时保留自由名称标识。 |
| `antichain` | 用于区间与上纤维化代数的有限分配格范式的共享规范化（`minimal`）。 |
| `record_telescope` | 通过有序替换与部分写入计划繁饰为内核普通 Σ 规则的具名记录操作。 |

`verum_proof` 中的可移植原生准入路径对精确判断使用替换检查器和规范化检查器。源码认证在此路径上增加了词法/语法解析器和作用域繁饰器。其他 `CoreTerm` 规则、求解器适配器和自举清单具有各自独立的信任义务；仅引用原生检查器并不能确立这些适配器的正确性。

---

## 2. 信任层 B — 差分与注册表层 {#2-trust-layer-b-the-differential-and-registry-layer}

| 模块 | 角色 |
|------|------|
| `differential` | 差分内核测试框架——将每份证书通过每一个已注册的内核运行。 |
| `differential_fuzz` | 基于属性的内核注册表变异模糊测试器（11 变体变异文法）。 |
| `kernel_registry` | N 内核注册表 trait `KernelChecker`（`name` + `description` + `verify`）+ `KernelV0Kernel`（算法 C）+ 生成 `AgreementVerdict` 的 `verify_all` 聚合器。 |

这些模块在审计时暴露*内核实现*层面的信任边界（`verum audit --differential-kernel{,-fuzz}`）。

---

## 3. 信任层 C — 审计注册表与元可靠性 {#3-trust-layer-c-the-audit-registry-meta-soundness}

| 模块 | 角色 |
|------|------|
| `zfc_self_recognition` | 7 规则 `KernelRuleId` 审计注册表 + 按规则划分的 ZFC + 不可达基数分解。 |
| `reflection_tower` | 声明的足迹与有限反射诊断；`StructuralOnly`，不解除证明（[反射塔](./reflection-tower.md)）。 |
| `reflection` | 元级反射原语（哥德尔编码、项反射）。 |
| `godel_coding` | 用于元级证明操作的哥德尔编号。 |

这些模块用于组织预期的元理论及其诊断信息。有限样本、声明的基数足迹或文献条目本身并非所命名数学定理的证明。特别是，该注册表并未提供绕过哥德尔不完备定理的途径。

---

## 4. 架构类型系统 (ATS-V) {#4-architectural-type-system-ats-v}

| 模块 | 角色 |
|------|------|
| `arch` | 六个顶层架构原语——`Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape`（组合关系位于 `arch_composition`，MSFS 层级分类位于 `MsfsStratum`）。 |
| `arch_parse` | `@arch_module(...)` 具名参数 → `Shape` 解析器。 |
| `arch_phase` | 架构类型检查阶段——接入编译器流水线的架构类型检查阶段。 |
| `arch_anti_pattern` | 包含 46 种反模式的目录（`ATS-V-AP-001`..`ATS-V-AP-046`），附带稳定的错误码，涵盖结构架构、MTAC、表述卫生与证明诚实性。 |
| `arch_composition` | 组合代数 `Shape ⊗ Shape`。 |
| `arch_corpus` | 跨 cog 语料库不变量（环检测、传递生命周期退化）。 |
| `arch_mtac` | 模态-时序架构演算原语（Decision / Observer / ModalAssertion / TimePoint / ArchProposition）。 |
| `arch_probe` | 可执行反例探针——每个反模式目录编码对应一个可证伪的 `Shape` + `DiagnosticContext` 探针。 |
| `arch_rows` | 推导优先的能力行代数（无顶元素 `⊤` 的格、溯源积、`carry(T)` 组合与域流检查）。 |
| `arch_counterfactual` | 反事实推理引擎 + 度量提取。 |
| `arch_adjunction` | 用于重构的伴随分析器（4 个规范伴随）。 |
| `arch_yoneda` | 依据 ATS-V 规范 §20.7 的米田（Yoneda）等价检查器。 |
| `arch_capability_inference` | 能力本体——原语调用 → `Capability` 解析器，向 `PhaseInputs.inferred_used_capabilities` 供数（AP-001 CapabilityEscalation）。 |
| `arch_transitive` | 用于多跳 ATS-V 检查的传递对等图遍历（AP-019 FoundationDowngrade 等）。 |

关于面向用户的文档，请参阅[架构即类型](../architecture-types/index.md)。

---

## 5. 验证目标与分发器 {#5-verification-goals-dispatchers}

| 模块 | 角色 |
|------|------|
| `verification_goal` | 统一的 `VerificationGoal` 类型——覆盖函数契约、定理命题和精化类型谓词的单一验证接口。 |
| `separation_logic` | 堆感知的分离逻辑原语——面向有状态程序的验证接口（[分离逻辑](./separation-logic.md)）。 |
| `cert` | 不可信的 `SmtCertificate` 求解器信封（带 schema 版本，携带不透明轨迹字节与义务哈希）。由于不透明求解器轨迹缺乏经检查的证明重构，`replay_smt_cert` 会校验信封元数据并以 `KernelError::UnsupportedSmtCertificate` 拒绝所有已识别信封；该信封不会将自动化求解器移出 TCB。 |
| `intrinsic_dispatch` | 内在诊断分发。计算得到的标志和引文产生结构性证据；它们并不证明注解所命名的定理。 |
| `inductive` | 归纳类型注册 + 严格正性遍历器（`K-Pos`）。 |
| `infer` | 面向更广泛内核接口的类型推导机制。 |

---

## 6. 范畴与立方体基础设施 {#6-categorical-and-cubical-infrastructure}

内核的很大一部分内置了证明语料库使用的 ∞-范畴与立方体原语。每个模块对应一个具名数学结构：

| 模块 | 数学结构 |
|------|----------|
| `adjoint_functor` | 伴随函子定理（HTT 5.5.2.9 / Special AFT）——V0 算法内核规则，从解集条件构造伴随对 L ⊣ R。 |
| `cartesian_fibration` | 笛卡尔 / 余笛卡尔纤维化（HTT 3.1）+ 拉直 / 展直（Straightening / Unstraightening，HTT 3.2.0.1）——算法内核规则。 |
| `cofibration` | 立方体上纤维化演算——区间包含与面公式代数。 |
| `factorisation` | (∞,1)-范畴上的分解系统——V0 算法内核规则（HTT 5.2.8）。 |
| `grothendieck` | ∞-格罗滕迪克（Grothendieck）构造（HTT 5.1.4）——算法内核规则。 |
| `infinity_category` | 原生 (∞,n)-范畴内核基础设施。 |
| `infinity_topos` | (∞,1)-拓扑斯（topos）基础设施——算法内核规则（Lurie HTT 6.1）。 |
| `interval` | 自由 De Morgan 区间代数（`IntervalLiteral` / `IntervalExpr`），区别于端点上纤维化与纤维化宇宙项。 |
| `limits_colimits` | (∞,1)-范畴中的极限与余极限——算法内核规则（HTT 1.2.13 + HTT 5.5.3 + HTT 4.4）。 |
| `pronk_fractions` | Pronk 分式双范畴（Pronk 1996，*Compositio Mathematica* 102.3）。 |
| `reflective_subcategory` | 反射子范畴（HTT 5.2.7）——算法内核规则。 |
| `total_glue`（`total_glue.rs` + `total_glue/equivalence.rs`、`total_glue/partial.rs`、`total_glue/partial/substitution.rs`） | 总面或有限部分覆盖（`GlueCover`）上的派生严格 `Glue` 规则，包括专门的 `Equiv<T, A>` 字段投影与单坐标区间替换。 |
| `truncation` | (∞,1)-范畴的 n-截断 τ_{≤n}——V0 算法内核规则（HTT 5.5.6）。 |
| `universe_ascent` | 范畴相干性 `K-Universe-Ascent` 内核规则 + `UniverseTier`——验证元分类器应用 `M_stack(α)` 可靠地沿宇宙层级上升。 |
| `whitehead` | (∞,n)-等价的怀特海（Whitehead）判据——V0 算法内核规则（广义 HTT 1.2.4.3）。 |
| `yoneda` | 米田嵌入 + ∞-Kan 扩张——算法内核规则。 |

这些模块引用已发表的数学文献；其内容在 `@framework(...)` 标记下被准入，并对[框架公理审计](./framework-axioms.md)可见。

---

## 7. 可靠性适配器 {#7-soundness-adapters}

| 模块 | 角色 |
|------|------|
| `axiom` | `CoreTerm::Axiom` 构造子——从外部引文进入可由内核检查的项的唯一路径。 |
| `framework_citation` | `@framework(name, "...")` → `FrameworkCitation` 数据层 + 清单收集器。 |
| `accessibility` | Adámek-Rosický 1.26——κ-可达范畴的算法 λ-滤过余极限闭包（继 HTT 5.1.4 格罗滕迪克构造之后第二个 MSFS 承重枢纽；解锁 MSFS §6.1 β 部分第 4 步以及基于 AR-AFT 的引理 10.3 (ι, r) 构造）。 |
| `foundation_profile` | `FoundationProfile` 枚举——涵盖 ZFC 族（`Zfc`、`ZfcOneInaccessible`、`ZfcTwoInaccessibles`、`ZfcThreeInaccessibles`）、MLTT 族（`Mltt`、`MlttUip`、`PredicativeMltt`）、`Hott`、`Cubical` 和 `Cic` 的 10 个变体。驱动按语料库划分的基础分类 + 审计过滤。 |
| `foreign_system` | `ForeignSystem` 枚举——Verum 导出/重新检查所针对的 7 个外部证明系统的单一事实来源（`Coq`、`Lean4`、`Mizar`、`Isabelle`、`Agda`、`Dedukti`、`Metamath`）。 |
| `diakrisis_bridge` | 为往返和相干性辅助函数的使用者在 `BridgeAudit` 中记录显式假设的桥接结果。 |
| `eps_mu` | 检查所提供的表达项与实施项上的条件。一般性 τ-见证仍作为桥接假设。因此，模式清单省略了一般的 `K_Eps_Mu` 类型规则。 |
| `depth` | 精化族的 M-迭代深度见证——包括 `m_depth`（有限值，Diakrisis T-2f*，由基准 `K-Refine` 使用）和 `m_depth_omega`（通过 ε₀ 以下康托尔范式前缀表示的序数值，定理 136.T 超限分层，由 `K-Refine-omega` 使用）。 |

### 7a. `soundness/` 子模块 {#7a-the-soundness-submodule}

`soundness/` 子模块包含面向外部证明助手的规则模型发射器。这些与原生源码认证相互独立。生成的模型可以假设自己的类型规则、公设化一个结果，或证明关于简化表示的断言；仅通过外部证明器本身并不能确立 Verum 实现的可靠性，也不能确立其与原始语料库定理的对应关系。这些模块包括：

| 模块 | 角色 |
|------|------|
| `soundness::mod` | 拥有规范规则状态清单、已注册的 IOU 假设和漂移检查。分别记录原生拒绝与缺失的模型判断。 |
| `soundness::lean` | 在 Lean 中发射受支持的抽象 `Typing` 模式及其构造子证明。 |
| `soundness::coq` | 在 Coq 中发射受支持的抽象 `Typing` 模式及其构造子证明。 |
| `soundness::isabelle` | 发射覆盖变量、宇宙、依赖函数和依赖对的结构片段证明。 |
| `soundness::agda` | 在 Cubical Agda 中发射规则清单。该产物记录引文与省略项，不提供类型证明。 |
| `soundness::discharge_status` | 定义自举和代码生成证明清单使用的独立 `DischargeStatus`。 |
| `soundness::kernel_v0_manifest` | `kernel_v0` 清单验证器表（10 条自举规则：K-Var/K-Univ/K-Pi-Form/…）。 |
| `soundness::apply_graph` | 依赖解析遍历器。将 `dependencies_resolved` 与 `proof_status` 和 `unverified_theorems` 分开报告；它不对证明应用进行类型检查。 |
| `soundness::corpus_export` | 按基础划分的语料库序列化器。 |
| `soundness::expr_translate` + `soundness::proof_body_translate` | AST → 按基础划分的表达式 / 策略脚本翻译器。 |

`verum audit --trust-extension-report` 将 `canonical_rules()` 中的规则分类为 `Proved`、`UnverifiedFrameworkReference`、`Admitted`、`Unsupported` 或 `ModelUnavailable`。`Proved` 分类针对的是抽象规则模式。[框架公理](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. 代码生成证明 {#8-codegen-attestation}

| 模块 | 角色 |
|------|------|
| `codegen_attestation` | 按遍划分的代码生成内核解除清单（CompCert 风格的模拟定理）。 |

审计门控 `verum audit --codegen-attestation` 遍历每个代码生成遍的逐遍不变量。

---

## 9. 策略与证明基础设施 {#9-tactic-proof-infrastructure}

| 模块 | 角色 |
|------|------|
| `tactic_elaborator` | 策略到证明项的繁饰——通过 `CoreTerm` 将 Verum 证明体（`proof { ... }` 块）连接到可由内核检查的 `Certificate` 值。 |
| `tactics_industrial` | 工业级策略基础设施——生产策略（`lia` / `decide` / `induction` / `congruence` / `eauto` / …），通过决策过程或结构归纳闭合子目标，而**不是**通过 SMT 委托。 |
| `proof_tree` | `KernelProofNode` + 面向 Verum 原生、规范及 ALETHE 证明格式消费的证明树回放基础。 |
| `proof_view` | 交互式证明状态浏览器——用于单步遍历内核推理树的当前界面。 |
| `mechanisation_roadmap` | HTT + Adámek-Rosický 机械化路线图清单——V0 算法内核规则，锚定从引用的 admit 到完全内核检查解除的演进路径。 |

---

## 10. 往返与跨格式 {#10-round-trip-cross-format}

| 模块 | 角色 |
|------|------|
| `round_trip` | 通过结构化操作与范式操作比较给定的项。`check_round_trip_v2` 记录其使用的桥接假设。模式清单省略了一般的 `K_Round_Trip` 类型规则。 |
| `cross_format_gate` | 跨格式 CI 硬门控——追踪哪些证明导出到哪个证明器的覆盖率矩阵，并将缺口暴露给审计流水线。 |

这些模块记录翻译和覆盖率检查。公共的[证明导出](./proof-export.md)准入边界仍保持独立：有损的外部定理导出会被拒绝，而不会作为证书发射。

---

## 11. 性能与缓存 {#11-performance-caching}

| 模块 | 角色 |
|------|------|
| `normalize_cache` | `NormalizeCache`——基于稳定结构哈希对 `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` 进行 DashMap 记忆化缓存；`definitional_eq` 快速路径。 |
| `ordinal` | 内核的原生序数算术——带大基数扩展的康托尔范式；由模态深度机制（`depth::m_depth_omega`）和反射塔消费。 |

---

## 12. 库入口点 {#12-the-library-entry-point}

| 模块 | 角色 |
|------|------|
| `lib` | 该 crate 的 `lib.rs`——重导出公共 API 以及集成代码（`KERNEL_RULE_NAMES` 常量、公共 API 的 `KernelProofNode` 重导出、`record_inference` 辅助函数等）。 |

---

## 13. 模块数量汇总 {#13-module-count-summary}

```text
Layer A — 不可约核心与核心语法             : 12 个文件
Layer B — 差分 / 注册表                  :  3 个文件（含 kernel_registry.rs 中的 KernelV0Kernel）
Layer C — 元可靠性                       :  4 个文件
ATS-V                                    : 14 个文件（含 arch_probe、arch_rows、arch_capability_inference、arch_transitive）
验证目标 / 分发器                        :  6 个文件
范畴与立方体基础设施                     : 19 个文件（16 个顶层文件 + total_glue/ 下 3 个文件）
可靠性适配器                             : 20 个文件（8 个顶层文件 + soundness/ 下 12 个文件）
代码生成证明                             :  1 个文件
策略 / 证明树                            :  5 个文件
往返 / 跨格式                            :  2 个文件
性能 / 缓存                              :  2 个文件
库入口点                                 :  1 个文件（lib.rs）
                                         ───────────────
                                          共 89 个 .rs 文件
```

信任层 A 不可约核心（`proof_checker.rs` + 每个内核规则用于规范化和定义等价的辅助 `support.rs` 驱动器）是可供审计人员通读的可信基。其余一切要么引用信任层 A，要么消费其输出。`cargo test -p verum_kernel --lib` 在该边界上锚定了广泛的 lib 测试套件以及集成测试。

---

## 14. 交叉引用 {#14-cross-references}

- [可信内核](./trusted-kernel.md) — 三层规则架构。
- [三内核架构](./two-kernel-architecture.md) — 信任层 B。
- [反射塔](./reflection-tower.md) — 信任层 C。
- [分离逻辑](./separation-logic.md) — `separation_logic` 模块的用户接口。
- [框架公理](./framework-axioms.md) — 消费 `framework_citation` 的引文清单。
- [架构即类型](../architecture-types/index.md) — `arch_*` 模块。
- [审计协议](../architecture-types/audit-protocol.md) — 消费上述所有内容的门控。
