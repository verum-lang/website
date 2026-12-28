---
sidebar_position: 1
title: "反模式目录 — 概览"
description: "ATS-V 在五个分区（core、ontology、MTAC、CVE 表述卫生与证明诚实性）中检测的四十六项标准架构缺陷。"
slug: "/zh/docs/architecture-types/anti-patterns"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# 反模式目录 — 概览 {#anti-pattern-catalog-overview}

Verum 架构类型系统（ATS-V）维护一份包含 **46 项标准架构缺陷的目录**，每一项均注册为在 `crates/verum_kernel/src/arch_anti_pattern.rs` 中检查并在 `core/architecture/anti_patterns.vr` 中镜像的谓词。本页对该目录进行索引，记录证明诚实性分区（`AP-041` .. `AP-046`），并链接至各分区对应的参考页面。

封闭枚举 `AntiPatternCode` 是唯一权威来源；文档直接跟随该目录。该目录可通过 `verum audit --arch-discharges` *枚举*，且为*仅追加（append-only）*：未来版本可以追加新编码，而既有编码绝不会被重新编号或复用。

## 诊断并修复 `AP-001` 违规 {#diagnose-and-fix-ap-001}

假设 `src/fetcher.vr` 打开了一个出站 TCP 连接，但未在其 `@arch_module` 的 `requires` 列表中声明 `Capability.Network`：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **检查模块：** 运行 `verum arch query --at src/fetcher.vr --json`，将从实现体推断出的能力表面与手动编写的 `@arch_module(...)` 钉定声明进行对比；或运行 `verum check` / `verum build`（`phase_ats_v`）以发出编译期 `ATS-V-AP-NNN` 诊断（`verum arch check src/fetcher.vr` 仅检查 `@arch_module(...)` 属性一致性，不执行实现体能力推断）。
2. **阅读诊断信息：** ATS-V 会报告 **`AP-001`（`CapabilityEscalation`）**，因为推断出的实现体使用了 `requires` 中未包含的 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`。
3. **通过以下两种方式之一修复：**
   - **授予该能力：** 将 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` 添加到 `requires: [...]`（若跨越网络边界，还需将 `BoundaryInvariant.AuthenticatedFirst` 添加到 `preserves: [...]`，以避免触发 `AP-014`）。
   - **移除非预期调用：**（例如在测试中注入只读模拟上下文），使实现体与 `requires: []` 保持一致。
4. **重新运行：** 执行 `verum arch query --at src/fetcher.vr --json` 与 `verum check`（以及用于目录/内建原语自检的 `verum audit --arch-discharges`），确认违规数为零。

## 1. 五个分区 {#1-the-four-bands}

这 46 项模式按 `verum_kernel::arch_anti_pattern::AntiPatternBand` 划分为五个分区：

| 分区 | 编号范围 | 关注点 | 页面 |
|---|---|---|---|
| **能力 / 组合核心**（`Core`） | AP-001 .. AP-010 | 能力纪律、组合代数、生命周期顺序、基础漂移、语域混用、事务/资源跨越作用域、CVE 闭包完备性 | [classical](./classical.md) |
| **边界 / 生命周期 / 能力本体论**（`Base`） | AP-011 .. AP-026 | 层级（stratum）可采纳性、边界不变量、消息声明、身份认证、`@deterministic` 纪律、线性/仿射/相关能力风味、持久化与限时契约、传递性生命周期、声明与实现体漂移、基础与内容对齐 | [ontology](./articulation.md) |
| **模态时序架构演算**（`Mtac`） | AP-027 .. AP-032 | 时间稳定性、反事实脆弱性、重构伴随、泛性质唯一性、演化触发器可满足性、米田（Yoneda）观察者函子不变性 | [mtac](./mtac.md) |
| **CVE 表述卫生**（`CveAh`） | AP-033 .. AP-040 | 将 [CVE 架构](../cve/overview.md)原语操作化：使用已撤回引用、缺乏成熟计划的假设、成熟语料库中的阐释、观察者冒充、无界审计、隐式基底、锚定过度延伸、无算子+不动点的自指 | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **证明诚实性与防奖励投机**（`ProofHonesty`） | AP-041 .. AP-046 | 将证明诚实性不变量操作化：空泛契约、静默 `admit`/`sorry` 泄漏、裸 `bool` 见证字段、缺失非空泛性见证、未认证内建/公理、缺失语义负向对照 | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

`Core` 与 `Base` 分区涵盖可根据逐 cog 形态与跨 cog 对等图判定的静态架构缺陷。`Mtac` 分区涵盖模态时序表面（非线性时间格、反事实对、重构伴随、米田观察者）。`CveAh` 分区强制执行 CVE 披露与表述规则（声明的 `Purpose`、`CognitiveSubstrate`、`FormalAnchoring`、`SelfReferenceWitness`，以及 `[I]` / `[H]` / `[✗]` 生命周期卫生）。`ProofHonesty` 分区防范空泛规约、未追踪的 admit 以及不可证伪的验证声明。

## 2. 目录一览 {#2-the-catalog-at-a-glance}

| 编码 | 名称 | 分区 | 触发条件 |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | 实现体使用了未在显式编写的 `requires` 中声明的能力 |
| AP-002 | CapabilityLeak | core | 线性 / 仿射能力被传递到其声明作用域之外 |
| AP-003 | DependencyCycle | core | `composes_with` 图中包含环 |
| AP-004 | TierMixing | core | 第 N 层的 cog 未经桥接调用不兼容的第 M 层 |
| AP-005 | FoundationDrift | core | 在无桥接的情况下组合具有不兼容基础体系的 cog |
| AP-006 | RegisterMixing | core | 证明 / 消除引用了被禁止的语域 |
| AP-007 | TxStraddling | core | 仿射事务在无作用域保护下跨越 `await` 边界存活 |
| AP-008 | ResourceStraddling | core | 线性资源（文件句柄、数据库连接）存活超出其作用域 |
| AP-009 | LifecycleRegression | core | 直接引用回退到严格更低的生命周期等级 |
| AP-010 | CveIncomplete | core | 严格模式或 `Lifecycle.Theorem` cog 缺失 CVE 闭包轴 |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog 声明了 `MsfsStratum.LAbs`（违反 AFN-T α） |
| AP-012 | InvariantViolation | ontology | `preserves` 中声明的 `BoundaryInvariant` 未被遵守 |
| AP-013 | DanglingMessageType | ontology | 跨模块消息类型未在 `messages_in` / `messages_out` 中声明 |
| AP-014 | UnauthenticatedCrossing | ontology | 网络边界缺少 `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | `@deterministic` 函数调用了非确定性原语 |
| AP-016 | CapabilityDuplication | ontology | 线性（`@quantity(1)`）能力被消费超过一次 |
| AP-017 | OrphanCapability | ontology | `requires` 中声明了相关能力但从未行使 |
| AP-018 | MissingHandoff | ontology | `composes_with` 中的对等方要求了未在 `exposes` 中暴露的能力 |
| AP-019 | FoundationDowngrade | ontology | 强基础体系未经桥接降级为较弱的基础体系 |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` 在超过其声明的 TTL 后仍被使用 |
| AP-021 | PersistenceMismatch | ontology | 为非持久化操作声明了 `Capability.Persist` |
| AP-022 | CapabilityLaundering | ontology | 多跳权限提升链（`chain_length >= 2`） |
| AP-023 | FoundationForgery | ontology | 声明的基础体系与所引用的 `@framework` 语料库相矛盾 |
| AP-024 | TransitiveLifecycleRegression | ontology | 多跳传递引用到达严格更低的生命周期等级 |
| AP-025 | DeclarationDrift | ontology | 声明的 `@arch_module` 形态与推断形态发生偏离（或 `consumes` 格式错误） |
| AP-026 | FoundationContentMismatch | ontology | 代码实现体未经桥接使用了外来基础体系的构造 |
| AP-027 | TemporalInconsistency | mtac | 基础体系在采样时间点之间发生漂移 |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` 省略了 `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | 声明了重构但缺少其逆伴随对 |
| AP-030 | UniversalPropertyViolation | mtac | 声称泛性质唯一性但缺少 `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | 声明的 `ArchEvolution` 具有空触发器或 `"never"` 触发器 |
| AP-032 | YonedaInequivalentRefactor | mtac | 重构改变了规范观察者投影或遗漏了规范观察者 |
| AP-033 | RetractedCitationUse | cve-ah | 活跃 cog 引用了 `[✗]` `Lifecycle.Retracted` 工件 |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `[H]` `Lifecycle.Hypothesis` cog 缺少 `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | 在严格模式或成熟语料库中使用 `[I]` `Lifecycle.Interpretation` |
| AP-036 | ObserverImpersonation | cve-ah | 观察者角色与编年史陈述文本中的断言语域不匹配 |
| AP-037 | BoundlessAudit | cve-ah | 严格模式 cog 缺少声明的 `Purpose` 终止准则 |
| AP-038 | ImplicitSubstrate | cve-ah | 严格 `[T]` `Lifecycle.Theorem` cog 未声明 `CognitiveSubstrate` |
| AP-039 | AnchoringOverextension | cve-ah | 非 CHL 基础下的 `[T]` cog 未声明 `FormalAnchoring` |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | 自指 `Shape` 未声明 `SelfReferenceWitness` |
| AP-041 | VacuousContract | proof-honesty | 契约、定理或公理为空泛条件（`ensures true`）、重复假设（`requires == ensures`）或前提不可满足 |
| AP-042 | SilentAdmitLeak | proof-honesty | 证明目标通过 `admit` / `sorry` 闭合却未记录证明不完备性 |
| AP-043 | BareBoolWitnessField | proof-honesty | 使用裸 `Bool` 见证字段替代经内核检查的证明项 |
| AP-044 | MissingNonVacuityWitness | proof-honesty | 规约或验证门控缺少非空泛性可满足见证 |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | 将未认证的内建、内联原语或公理未经内核重放即作为证明权威 |
| AP-046 | MissingNegativeControl | proof-honesty | 验证声明或测试套件缺少证明可证伪性的语义负向对照 |

## 证明诚实性与防奖励投机分区（AP-041 .. AP-046） {#proof-honesty-band-ap-041--ap-046}

模式 `AP-041` .. `AP-046` 跨规约、证明项与验证门控强制执行机器验证诚实性。这六项模式均在 `arch-check` / `ats_v_phase` 分析期间以 `Error` 严重级别触发（另见[证明诚实性审计](../../verification/proof-honesty.md)）。

### AP-041 — VacuousContract {#ap-041}

**严重级别：** error · **阶段：** arch-check · **分区：** proof-honesty

**谓词。** `DiagnosticContext.vacuous_contracts.is_empty()`。标记后置条件平凡为真（`ensures true`、`x == x`、`x - x == 0`）、重复自身前置条件（`requires == ensures`）或假定不可满足前置条件（`requires false`、`P && !P`）的契约、定理或公理。

**修复方案。** 将空泛子句替换为关联输入、前置状态与输出的实质性规约，并验证前置条件的可满足性。

### AP-042 — SilentAdmitLeak {#ap-042}

**严重级别：** error · **阶段：** arch-check · **分区：** proof-honesty

**谓词。** `DiagnosticContext.silent_admit_leaks.is_empty()`。标记通过 `admit` 或 `sorry` 消除证明义务、却未在验证结果或审计表面中记录证明不完备性的情形。

**修复方案。** 不使用 `admit`/`sorry` 完成证明体，或确保评估器以 `allow_admits = false` 运行并显式记录未完成目标。

### AP-043 — BareBoolWitnessField {#ap-043}

**严重级别：** error · **阶段：** arch-check · **分区：** proof-honesty

**谓词。** `DiagnosticContext.bare_bool_witness_fields.is_empty()`。标记在证明或范畴见证结构体中使用未经检查的 `Bool` 标志（例如 `has_universal_property: Bool`）替代经内核验证的证明项的情形。

**修复方案。** 将裸布尔见证字段替换为带类型的、可经内核检查的证明项，或者将该模块显式归类为 `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`。

### AP-044 — MissingNonVacuityWitness {#ap-044}

**严重级别：** error · **阶段：** arch-check · **分区：** proof-honesty

**谓词。** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`。标记缺少用于证明其前提可联合满足的非空泛性见证的规约、前置条件或验证门控。

**修复方案。** 提供具体模型或可满足性见证，展示所声明的前置条件至少存在一个有效居留元（inhabitant）。

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**严重级别：** error · **阶段：** arch-check · **分区：** proof-honesty

**谓词。** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`。标记未经与命题绑定的内核验证或重放即作为证明权威依赖的内建、内核内联原语或框架公理。

**修复方案。** 通过 `verum_kernel::verify_full` 重放证明项，或者将该依赖显式记录为未验证引用而非 `verum_kernel::intrinsic_dispatch::Evidence::Computed`。

### AP-046 — MissingNegativeControl {#ap-046}

**严重级别：** error · **阶段：** arch-check · **分区：** proof-honesty

**谓词。** `DiagnosticContext.missing_negative_controls.is_empty()`。标记缺少用于证明无效或空泛输入会被拒绝的语义负向对照的验证声明、反模式检查器或测试套件。

**修复方案。** 将正向对照与证伪反例测试配对，断言检查器会拒绝无效或空泛的输入。

## 3. 反模式的解剖结构 {#3-the-anatomy-of-an-anti-pattern}

目录中的每个条目都采用相同的结构。每个模式是一个精化层级谓词，每条诊断是一个结构化反例。

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

有三条性质起着承重作用：

1. **RFC 编码是稳定的。** `ATS-V-AP-001` 永远标识 `CapabilityEscalation`。消费审计报告的工具可以依赖该编码作为永久标识符。
2. **谓词是公开的。** `check_all_anti_patterns` 调用的每一项检查均映射到 `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` 中的已注册条目。
3. **每个模式都有可执行探针。** `verum_kernel::arch_probe` 为每个编码同时配对一个违规反例（正向对照）和一个干净的默认基线（负向对照），以防止检查器被静默移除或无差别误报。

## 4. 严重级别 {#4-severity-levels}

`Severity` 定义了三个诊断级别：

- **Error（错误）** —— 作为编译器/审计错误报告的硬性违规。
- **Warning（警告）** —— 由编译器与 `verum audit` 呈现的非阻断式诊断。用于宽松模式下的可升级检查（`strict: false` 时的 `AP-001`、`AP-034`、`AP-039`、`AP-040`）以及建议性检查（`AP-017`、`AP-021`、`AP-025`、`AP-028`、`AP-029`、`AP-031`）。
- **Hint（提示）** —— 在 `Severity` 中定义，用于低优先级建议（`Error | Warning | Hint`）。

严重级别选择按各个 `check_*` 函数编码在 `verum_kernel::arch_anti_pattern` 中。四项检查（`AP-001`、`AP-034`、`AP-039`、`AP-040`）在设置 `@arch_module(strict: true)` 时会从 `Warning` 升级为 `Error`。`AP-010`（`CveIncomplete`）还通过 `verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()` 被归类为未满足义务：常规编译会以相同的稳定编码将其作为警告呈现，以免未偿证明债务在依赖模块间级联阻断，而 `verum arch check --strict` 与 `verum audit` 则会将其视为导致失败的错误。

## 5. 执行阶段 {#5-phases}

模式在三个架构检查阶段中触发：

- **arch-check** —— 在 `phase_ats_v`（`verum_compiler::pipeline::ats_v_phase`，在每个模块通过 `on_module_parsed` 解析完成后、代码生成/执行之前调用）中逐个 cog 执行。核心能力/CVE 检查、本体论检查、局部 CVE-AH 检查以及证明诚实性检查在此阶段触发。
- **post-arch** —— 遍历跨 cog 对等注册表与传递依赖图（`AP-003`、`AP-005`、`AP-009`、`AP-012`、`AP-018`、`AP-019`、`AP-022`、`AP-023`、`AP-024`、`AP-033`、`AP-036`）。
- **bundle** —— 在审计阶段，当 `verum audit --bundle` 对项目级模态时序输入执行检查时触发（`AP-027` .. `AP-032`，使用 `verum_kernel::arch_anti_pattern::DiagnosticContext` 字段 `temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property`、`declared_evolutions` 与 `yoneda_observer_diff`）。

## 6. 显式桥接与见证（无静默抑制） {#6-suppressions-and-exceptions}

ATS-V 不提供全局抑制标志，也没有 `@allow(...)` 逃生通道；架构缺陷在编译器与审计输出中始终保持可观测。当某项跨界或结构模式确属有意设计时，作者应声明对应的类型化桥接或见证，而不是静默诊断信息：

- **跨基础体系组合**（`AP-005`、`AP-019`、`AP-023`、`AP-026`）—— 通过 `@framework(bridge_corpus, ...)` 或 `@arch_corpus(foundation_bridges: [...])` 声明桥接。
- **跨层级调用**（`AP-004`）—— 声明 `@bridge_tier(from: Tier.X, to: Tier.Y)`，或在 `at_tier: Tier.MultiTier([...])` 中列出允许的层级。
- **有意的自指**（`AP-040`）—— 在 `@arch_module(declarations: ShapeDeclarations { ... })` 中提供 `SelfReferenceWitness`。
- **渐进式采用** —— 在逐步使 cog 达标的过程中省略 `strict: true`，使严格模式升级的检查（`AP-001`、`AP-034`、`AP-039`、`AP-040`）以警告而非错误形式发出。

## 7. 目录演进 {#7-catalog-growth}

该目录采用仅追加演进策略：

- 新模式追加在下一个未使用的 RFC 编码处（`ATS-V-AP-NNN`）。
- 既有编码绝不复用；移除或弃用某个模式需要至少两个次版本（minor release）的弃用周期。
- 添加新编码需要在同一次变更中同步更新 `verum_kernel::arch_anti_pattern::AntiPatternCode`、对应的 `check_*` 函数、`verum_kernel::arch_probe` 中的探针、`core/architecture/anti_patterns.vr`，以及跨侧对齐测试 `crates/verum_kernel/tests/k_arch_v_alignment.rs`。

## 8. 审计门控 {#8-the-audit-gate}

`verum audit --arch-discharges` 调度 ATS-V 内核消除内联原语，枚举 `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`，并写出 `target/audit-reports/arch-discharges.json`：

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

传入 `--format json` 可将 JSON 报告直接打印到标准输出。如果任何列出的内核内联原语调度失败，命令将以非零状态码退出。

## 9. 默认严重级别一览 {#9-default-severity-at-a-glance}

在 `strict: true` 模式下，`crates/verum_kernel/src/arch_anti_pattern.rs` 中的 46 个 `check_*` 函数分布如下：

| 严重级别 | 数量 | 模式 |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010`（core）、`AP-011`..`AP-016`、`AP-018`..`AP-020`、`AP-022`..`AP-024`、`AP-026`（ontology）、`AP-027`、`AP-030`、`AP-032`（mtac）、`AP-033`..`AP-040`（cve-ah）、`AP-041`..`AP-046`（proof-honesty） |
| Warning | 6 | `AP-017`（`OrphanCapability`）、`AP-021`（`PersistenceMismatch`）、`AP-025`（`DeclarationDrift`，但 AT-5 格式错误的 `consumes` 发出 `Error`）、`AP-028`（`CounterfactualBrittleness`）、`AP-029`（`MissedAdjoint`）、`AP-031`（`PhantomEvolution`） |
| Hint | 0 | `Severity.Hint` 已在枚举中定义；46 项默认检查均不发出 `Hint` |

当 `strict: false` 时，四项严格模式错误（`AP-001`、`AP-034`、`AP-039`、`AP-040`）会软化为 `Warning`，而 `AP-010`（`CveIncomplete`）仅在 `lifecycle` 为 `Lifecycle.Theorem(...)` 时触发（通过 AT-2 闭合检查）。

## 10. Verum 侧表面 {#10-verum-side-surface}

这份 46 项模式的目录在 Verum 侧作为一等和类型（sum type）暴露于 `core.architecture.anti_patterns`：

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 其余 43 个变体
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // 全部 46 项
public fn anti_pattern_roster_size_invariant() -> Bool;           // 锚定：== 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Verum cog 可以遍历 `anti_pattern_full_roster()` 来构建运行期遍历。清单规模由 `crates/verum_kernel/tests/k_arch_v_alignment.rs`（`pin_anti_pattern_code_count_canonical`）以及 `verum_kernel::arch_probe` 中的可执行探针加以锚定（`every_roster_code_has_a_probe` 会拒绝任何无法证伪的清单条目）。

配套类型：

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` 携带面向双重受众的载荷——既有可读说明，也有机器可读的 RFC 编码——由 ATS-V 阶段作为结构化编译器诊断输出。

## 11. 实现状态 {#11-implementation-status}

标准 46 模式清单中的每个编码在 `crates/verum_kernel/src/arch_anti_pattern.rs` 中都有对应的 `pub fn check_*` 实现：

| AP 编码 | 检查函数 | 分区 |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

每个检查函数都返回 `Option<AntiPatternViolation>` —— `None` 表示谓词成立（无违规），`Some(v)` 则携带结构化诊断信息。`check_all_anti_patterns` 运行全部 46 个检查器外加四项对抗闭合检查并聚合违规结果。对齐测试 `crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function` 验证 `AntiPatternCode` 中的每一个变体都有其对应的 `pub fn check_*` 实现。

## 12. 模式如何被消除（Discharged） {#12-how-a-pattern-is-discharged}

`@kernel_discharge("kernel_arch_…")` 引用会调用 `verum_kernel::arch_probe` 中该模式对应的内核探针。内核针对实时驱动 `check_all_anti_patterns` 执行该模式的标准反例，并同时施加两项对照控制：

- 违规反例必须被报告并带有该模式的编码，因此被删除、未接线或空泛的检查会失败（`CheckerSilent`）；
- 干净基线（`verum_kernel::arch::Shape::default_for_unannotated()` 配合空的 `verum_kernel::arch_anti_pattern::DiagnosticContext`）必须保持静默，因此不分青红皂白一律报错的检查同样会失败（`CheckerIndiscriminate`）。

因此，全部 46 项模式均为可分别证伪的诊断探针。判定结果将*计算得出（computed）*的诊断检查与形式化证明重放区分开来——关于各类证据如何记录与审计，请参阅[证明诚实性](/zh/docs/verification/proof-honesty#evidence-not-just-a-count)。

### 对抗闭合公理 {#adversarial-closure-axioms}

在 46 项声明式模式之外，`core.architecture.anti_patterns` 还声明了用于封堵声明式表面已知攻击向量的内核消除公理：

- `kernel_arch_capability_ontology_check`（AT-1）—— 对 `Capability.CustomCapability(Text)` 进行注册表校验（`core/architecture/types.vr`）。
- `kernel_arch_theorem_cve_required`（AT-2）—— 无论 `strict` 取值如何，`Lifecycle.Theorem(...)` 一律要求完整的 CVE 闭包。
- `kernel_arch_yoneda_canonical_roster_complete`（AT-3）—— 米田（Yoneda）等价判定必须覆盖全部五个规范观察者。
- `kernel_arch_consumes_format_check`（AT-5）—— `consumes` 条目必须符合 `<resource>/<positive_int> <unit>` 格式。

CVE 表述卫生分区（`AP-033` .. `AP-040`）暴露了各自的消除端点：`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check` 与 `kernel_arch_self_reference_check`。

关于攻击向量分析，请参阅[对抗性威胁建模](../red-team.md)。

## 13. 交叉引用 {#13-cross-references}

- [能力 / 组合核心（AP-001 .. AP-010）](./classical.md)
- [边界 / 生命周期 / 能力本体论 + CVE 表述卫生（AP-011 .. AP-026 + AP-033 .. AP-040）](./articulation.md)
- [模态时序反模式（AP-027 .. AP-032）](./mtac.md)
- [完整模式索引（AP-001 .. AP-046）](./coherence.md)
- [证明诚实性审计](../../verification/proof-honesty.md) —— 语法级证明体审计与证据分类。
- [审计协议](../audit-protocol.md) —— 运行审计门控。
- [对抗性威胁建模](../red-team.md) —— 攻击向量及其闭合公理。
- [操作化表面](../operationalisation.md) —— 包含反模式可枚举表面在内的纯数据辅助函数目录。
- [跨侧锚定测试](../cross-side-pin.md) —— 将清单规模锚定为 46 的内核 ↔ Verum 对齐纪律。
- [三条正交轴](../orthogonality.md) —— 为何 `AP-001` 捕获的是与计算属性系统不同类别的缺陷。
