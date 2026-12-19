---
sidebar_position: 1
title: "反模式目录 — 概览"
description: "ATS-V 在编译期检测的四十个标准架构缺陷，按四个分区组织，与标准反模式目录一一对应。"
slug: "/zh/docs/architecture-types/anti-patterns"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "5c6143074519cdf3"
---

# 反模式目录 — 概览 {#anti-pattern-catalog-overview}

Verum 架构类型系统（ATS-V）维护一份**标准架构缺陷目录**，其中每一项均注册为由编译器检查的精化层级谓词。本页对该目录进行索引并阐述其结构；每个反模式的详尽条目分别收录在对应分区的专门页面中。

目录本身——即标准反模式的封闭枚举——是唯一权威来源（canonical source）。文档站点严格镜像该目录；新增模式是扩展该表面的唯一方式，始终是文档跟随目录，绝不倒置。

该目录是*可枚举的*——`verum audit --arch-discharges` 会打印每个条目及其在当前项目中的最新判定结果。同时，该目录也是*仅追加（append-only）*的：未来的 Verum 版本可以新增模式，但既有模式绝不会被重新编号或移除。

## 1. 四个分区 {#1-the-four-bands}

这四十个模式按*其所处理的架构关注点类型*划分为四个分区。分区属于文档分类——它们共享同一套诊断基础设施、同一套 RFC 编码格式（`ATS-V-AP-NNN`）以及同一条审计流水线。

| 分区 | 编号范围 | 关注点 | 页面 |
|------|-------|---------|------|
| **能力 / 组合核心（Capability / composition core）** | AP-001 .. AP-010 | 能力纪律、组合代数、生命周期顺序、基础漂移、寄存器混用、事务/资源跨越作用域、CVE 闭包完备性 | [classical](./classical.md) |
| **边界 / 生命周期 / 能力本体（Boundary / lifecycle / capability ontology）** | AP-011 .. AP-026 | 层级（stratum）可容许性、边界不变量、线格式编码、身份认证、确定性测试纪律、线性/仿射/相关能力风味、持久化与限时契约、传递性生命周期、声明与实现体漂移、基础与内容对齐 | [ontology](./articulation.md) |
| **模态-时序架构演算（Modal-temporal architectural calculus）** | AP-027 .. AP-032 | 时间稳定性、反事实脆弱性、重构伴随、泛性质唯一性、演化触发器可满足性、米田（Yoneda）观察者函子不变性 | [mtac](./mtac.md) |
| **CVE 表达卫生（CVE articulation-hygiene）** | AP-033 .. AP-040 | 将 [CVE 架构](../cve/overview.md)原语操作化：使用已撤回引用、缺乏成熟计划的假说、成熟语料库中的解释、观察者冒充、无界审计、隐式基底、锚定过度延伸、无算子+不动点的自指 | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |

`classical` 与 `ontology` 分区共同构成了 ATS-V 规范所称的*静态架构缺陷*——即编译器无需模拟时间或反事实即可判定的违规。MTAC 分区处理模态-时序表面（依据规范 §20–§23）：将时间视为非线性格（lattice）、将反事实视为成对决策交换、将重构视为伴随（adjunction）、将观察者视为米田函子。CVE-AH 分区则将 cve-architecture 规范中标准 32 模式版本所遗漏的承重概念操作化：E 的三种语义（§2.3.0）、用于审计终止的已声明目的（§14.6）、认知基底披露（§1.5）、形式锚定边界（§4.5），以及 `[I]` / `[H]` / `[✗]` 的 CVE 违规者纪律（§3.5）。

## 2. 目录一览 {#2-the-catalog-at-a-glance}

| 编码 | 名称 | 分区 | 触发条件 |
|------|------|------|--------------|
| AP-001 | CapabilityEscalation | core | 实现体使用了未在 `requires` 中声明的能力 |
| AP-002 | CapabilityLeak | core | 线性 / 仿射能力被传递到其声明作用域之外 |
| AP-003 | DependencyCycle | core | `composes_with` 图中包含环 |
| AP-004 | TierMixing | core | 第 N 层的 cog 未经桥接直接调用第 M 层的 cog |
| AP-005 | FoundationDrift | core | 在无桥接的情况下组合具有不兼容基础的 cog |
| AP-006 | RegisterMixing | core | 证明 / 消除混用了不兼容的 MSFS 语域（register） |
| AP-007 | TxStraddling | core | 事务在无作用域保护下跨越 `await` 边界存活 |
| AP-008 | ResourceStraddling | core | 线性资源（文件句柄、数据库连接）存活超出其作用域 |
| AP-009 | LifecycleRegression | core | 引用链回退到严格更低的生命周期等级 |
| AP-010 | CveIncomplete | core | 处于严格模式的 cog 至少缺失一个 CVE 闭包轴 |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog 声明了 `MsfsStratum::LAbs`（违反 AFN-T α） |
| AP-012 | InvariantViolation | ontology | 声明的 `BoundaryInvariant` 未被边界流量所保持 |
| AP-013 | DanglingMessageType | ontology | 声明了消息类型但未定义线格式编码 |
| AP-014 | UnauthenticatedCrossing | ontology | `Network` 边界缺少 `BoundaryInvariant::AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | DST / 回放测试依赖于非确定性原语 |
| AP-016 | CapabilityDuplication | ontology | `Linear` 能力被使用了两次（多重性违规） |
| AP-017 | OrphanCapability | ontology | 声明了 `Relevant` 能力但从未被使用 |
| AP-018 | MissingHandoff | ontology | 组合能力未列在 `composes_with` 中 |
| AP-019 | FoundationDowngrade | ontology | 强基础未经桥接穿过较弱的基础 |
| AP-020 | TimeBoundLeakage | ontology | `TimeBound` 能力存活超出其声明的 TTL |
| AP-021 | PersistenceMismatch | ontology | 为实际上并非持久化的操作声明了 `Persist` 能力 |
| AP-022 | CapabilityLaundering | ontology | 通过未标记边界进行多跳权限提升 |
| AP-023 | FoundationForgery | ontology | 声明的基础与所引用的公理语料库相矛盾 |
| AP-024 | TransitiveLifecycleRegression | ontology | 存在传递性 `[T] → … → [H]` 引用链 |
| AP-025 | DeclarationDrift | ontology | 声明的 `@arch_module(...)` 形态与推断形态发生偏离 |
| AP-026 | FoundationContentMismatch | ontology | 代码实现体使用了来自外部基础的构造 |
| AP-027 | TemporalInconsistency | mtac | 不变量未能在两个采样时间点之间同时成立 |
| AP-028 | CounterfactualBrittleness | mtac | 判定在反事实决策交换下表现出脆弱性 |
| AP-029 | MissedAdjoint | mtac | 声明了重构但缺少其逆伴随对 |
| AP-030 | UniversalPropertyViolation | mtac | 声称泛性质唯一性但缺少见证（witness） |
| AP-031 | PhantomEvolution | mtac | 声明的演化路径经过了不可满足的触发器 |
| AP-032 | YonedaInequivalentRefactor | mtac | 重构改变了观察者函子（非米田等价） |
| AP-033 | RetractedCitationUse | cve-ah | 引用了 `[✗]` 已撤回工件（cve-architecture 规范 §3.5） |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `[H]` 假说缺少 `@plan(...)`（cve-architecture 规范 §3.5） |
| AP-035 | InterpretationInMatureCorpus | cve-ah | 在严格模式 / 成熟语料库中使用 `[I]` 解释（cve-architecture 规范 §3.4） |
| AP-036 | ObserverImpersonation | cve-ah | 观察者角色与断言语域不匹配（cve-architecture 规范 §6.7 L6） |
| AP-037 | BoundlessAudit | cve-ah | 针对未声明 `Purpose` 的 Shape 执行严格模式审计（cve-architecture 规范 §14.6） |
| AP-038 | ImplicitSubstrate | cve-ah | 严格 `[T]` cog 未声明 `CognitiveSubstrate`（cve-architecture 规范 §1.5） |
| AP-039 | AnchoringOverextension | cve-ah | 非 CHL 基础下的 `[T]` cog 未声明 `FormalAnchoring`（cve-architecture 规范 §4.5） |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | 自指 `Shape` 模式（self ∈ composes_with / 能力目标）未声明 `SelfReferenceWitness`（cve-architecture 规范 §16；封闭架构修订不变量 R4） |

## 3. 反模式的解剖结构 {#3-the-anatomy-of-an-anti-pattern}

目录中的每个条目都采用相同的结构。目录本身*就是*精化类型层级的规范——每个模式是一个谓词，每条诊断是一个反例。

```text
┌─ AP-NNN — name ──────────────────────────────────────────────┐
│                                                               │
│  Severity:    error / warning / hint                          │
│  Band:        core | ontology | mtac                          │
│  Phase:       arch-check | post-arch | bundle                 │
│  Stable:      yes (RFC-locked)                                │
│                                                               │
│  Predicate:   forall Shape s, DiagnosticContext ctx.          │
│               P(s, ctx) → defect                              │
│                                                               │
│  Diagnostic:  [error template with span pointers]             │
│                                                               │
│  Remediation: [canonical fix recipe]                          │
│                                                               │
│  Pin test:    smallest synthetic Shape that reproduces        │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

有三条性质起着承重作用：

1. **RFC 编码是稳定的。** `AP-001` 永远表示 `CapabilityEscalation`，即使其文字说明被重写也是如此。消费审计报告的工具可以依赖该编码作为永久标识符。
2. **谓词是公开的。** 每个反模式的谓词都是目录外部可观测表面的一部分。不存在没有在表中登记却悄悄触发的隐藏模式。目录中的谓词是权威参考；文档只是对其的阐释。
3. **锚定测试（pin test）是存在的。** 每个目录条目都配有一个回归锚定的最小合成示例。如果某个模式不再在其锚定示例上触发，审计门控就会暴露出*假阴性（false negative）*——锚定测试保护目录免于静默退化。

## 4. 严重级别 {#4-severity-levels}

模式按以下三种严重级别之一触发：

- **Error（错误）** —— 构建失败。当 cog 处于 `strict` 模式时，大多数 core 和 ontology 模式均为错误，编译器拒绝生成代码。
- **Warning（警告）** —— 构建继续，但 `verum audit` 会报告该模式。用于那些在宽松模式（soft mode）下可能存在合理变通方案的模式（例如，`AP-001 CapabilityEscalation` 在 `strict = false` 时为警告，在严格模式下为错误）。
- **Hint（提示）** —— 仅作信息参考；该模式属于*候选模式*，尚待额外上下文确认。用于推断提示（例如，“建议显式声明此能力”）。

严重级别按“模式 × cog”维度确定：许多模式在 `strict: true` 时会升级为错误，而在宽松模式下保持为警告。升级规则编码在每个 `check_*` 函数的 `Severity` 选择逻辑中。`verum.toml` 允许通过 `[ats_v.severity]` 进行项目级覆盖：

```toml
[ats_v.severity]
ap_005_foundation_drift = "warning"   # ← 从错误降级为警告
ap_019_foundation_downgrade = "error" # ← 始终为错误
```

部分模式*不能*被降级到 `"warning"` 以下——即那些一旦静默就会破坏可靠性的模式（大多数触及可信基的 ontology 模式，以及所有 MTAC 模式）。

## 5. 执行阶段 {#5-phases}

模式在构建的三个阶段中触发：

- **arch-check** —— 在架构类型检查阶段，逐个 cog 执行。大多数 core 模式在此阶段触发。
- **post-arch** —— 在所有 cog 完成 arch-check 之后，遍历跨 cog 图。传递性模式（`AP-024 TransitiveLifecycleRegression`、`AP-022 CapabilityLaundering`）以及语料库级不变量在此阶段触发。
- **bundle** —— 在审计阶段，当 `verum audit --bundle` 遍历整个项目时执行。MTAC 模式在此阶段触发，因为它们需要完整项目图以及时序 / 反事实 / 观察者样本作为输入（参见 `DiagnosticContext::temporal_samples` / `counterfactual_pairs` / `yoneda_observer_diff`）。

每个模式的阶段是固定的；审计流水线按顺序运行各阶段并聚合判定结果。

## 6. 抑制与豁免 {#6-suppressions-and-exceptions}

ATS-V 提供了唯一一种且对审计可见的抑制机制：

```verum
@arch_module(
    requires: [...],
    @suppress(AP_005_foundation_drift, "explicitly bridged via core.proof.bridges")
)
module my_app.cross_foundation_proof;
```

`@suppress` 属性具有以下特征：

- 必须指明具体的 RFC 编码（不允许使用通配符）。
- 必须附带一条*强制性的理由说明字符串*。该理由将被保存在审计编年史中。
- *不会*向 `verum audit` 隐藏该模式；审计报告会单独列出被抑制的模式及其理由。

系统不存在全局抑制标志，也不存在 `#[allow(...)]`。架构缺陷永远是可观测的。

## 7. 目录演进 {#7-catalog-growth}

该目录采用仅追加演进策略：

- 任何发行版都可以新增模式。新增模式占用下一个未使用的 RFC 编码。
- 既有模式可以重写其*文字说明*或改进其诊断信息。
- 既有模式可以*拆分*为两个更精确的模式（原编码作为*已弃用别名*保留）。
- 既有模式可以*降低严重级别*，但绝不会被移除。
- 既有模式仅可在主版本（major release）中*从警告提升为错误*，且必须经过弃用周期。

这一纪律为下游代码库提供了稳定的目标。除严格模式显式启用的模式外，今天通过 `verum audit --arch-discharges` 的构建在未来版本中仍将继续通过。

## 8. 审计门控 {#8-the-audit-gate}

`verum audit --arch-discharges` 运行整个目录并输出结构化 JSON 报告：

```json
{
  "schema_version": 2,
  "verum_version": "0.x.y",
  "patterns": [
    {
      "code": "ATS-V-AP-001",
      "name": "CapabilityEscalation",
      "severity": "error",
      "verdict": "ok",
      "occurrences": []
    },
    {
      "code": "ATS-V-AP-009",
      "name": "LifecycleRegression",
      "severity": "error",
      "verdict": "violations",
      "occurrences": [
        {
          "citing": "my_app.checkout",
          "cited":  "my_app.experimental.zk_proof",
          "citing_lifecycle": "Theorem(\"v1.0\")",
          "cited_lifecycle":  "Hypothesis(Medium)",
          "rank_diff": 4
        }
      ]
    }
  ],
  "summary": {
    "total_patterns": 32,
    "ok": 31,
    "violations": 1,
    "suppressed": 0
  }
}
```

该报告适合归档至审计编年史。Schema 版本 2 为当前模式；较早的模式版本以适配器形式保留。

## 9. 默认严重级别一览 {#9-default-severity-at-a-glance}

一个常见的问题是：*“这四十个模式中，默认有多少个是错误？”* 默认级别编码在各个 `check_*` 函数中；当 `Shape.strict == true` 时，许多模式会升级。下表展示的是*严格模式*下的情况：

| 严重级别 | 数量 | 模式 |
|----------|-------|----------|
| Error（错误） | 24 | AP-001..AP-009 (core), AP-011, AP-012, AP-014, AP-015, AP-016, AP-018, AP-019, AP-022, AP-023, AP-024, AP-025, AP-027, AP-028, AP-029, AP-031 |
| Warning（警告） | 6 | AP-010 (宽松模式下的 CveIncomplete), AP-013, AP-017, AP-020, AP-021, AP-026 |
| Hint（提示） | 2 | AP-030 (UniversalPropertyViolation 候选), AP-032 (YonedaInequivalentRefactor 候选) |

一次干净的默认模式构建不会产生任何警告；一次干净的严格模式构建也不会产生任何提示。许多代码库按 cog 渐进启用严格模式（通过 `@arch_module(strict: true)`）。

## 10. Verum 侧表面 {#10-verum-side-surface}

这份 40 个模式的目录在 Verum 侧作为一等枚举暴露于 `core.architecture.anti_patterns`：

```verum
public type AntiPatternCode is
    | CapabilityEscalation        // AP-001
    | CapabilityLeak              // AP-002
    // ... 其余 30 个变体
    | YonedaInequivalentRefactor; // AP-032

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text       // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text           // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>     // 全部 32 项
public fn anti_pattern_roster_size_invariant() -> Bool            // 锚定：== 32
```

Verum cog 可以遍历 `anti_pattern_full_roster()` 来构建运行期遍历（例如，一个记录其代码库已清除哪些模式的进程内审计 cog）。清单规模由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的跨侧测试（`pin_anti_pattern_code_count_canonical`）加以锚定——新增编码必须在同一变更集中同时更新内核侧的 `AntiPatternCode::full_list()` 与 Verum 侧清单，并在 `verum_kernel::arch_probe` 中为新模式提供可执行反例（`every_roster_code_has_a_probe` 会拒绝没有任何运行能够证伪的清单条目）。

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
```

`AntiPatternViolation` 携带面向双重受众的载荷——既有可读文本也有机器可读的 RFC 编码——由 ATS-V 阶段作为结构化编译器诊断输出。

## 11. 实现状态 {#11-implementation-status}

标准 40 模式清单中的每个编码在内核侧都有对应的 `check_*` 函数。映射关系如下：

| AP 编码 | 检查函数 | 所在文件 |
|---|---|---|
| AP-001 | `check_capability_escalation` | `arch_anti_pattern.rs` |
| AP-002 | `check_capability_leak` | `arch_anti_pattern.rs` |
| AP-003 | `check_dependency_cycle` | `arch_anti_pattern.rs` |
| AP-004 | `check_tier_mixing` | `arch_anti_pattern.rs` |
| AP-005 | `check_foundation_drift` | `arch_anti_pattern.rs` |
| AP-006 | `check_register_mixing` | `arch_anti_pattern.rs` |
| AP-007 | `check_tx_straddling` | `arch_anti_pattern.rs` |
| AP-008 | `check_resource_straddling` | `arch_anti_pattern.rs` |
| AP-009 | `check_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-010 | `check_cve_incomplete` | `arch_anti_pattern.rs` |
| AP-011 | `check_stratum_admissible` | `arch_anti_pattern.rs` |
| AP-012 | `check_invariant_violation` | `arch_anti_pattern.rs` |
| AP-013 | `check_dangling_message_type` | `arch_anti_pattern.rs` |
| AP-014 | `check_unauthenticated_crossing` | `arch_anti_pattern.rs` |
| AP-015 | `check_deterministic_violation` | `arch_anti_pattern.rs` |
| AP-016 | `check_capability_duplication` | `arch_anti_pattern.rs` |
| AP-017 | `check_orphan_capability` | `arch_anti_pattern.rs` |
| AP-018 | `check_missing_handoff` | `arch_anti_pattern.rs` |
| AP-019 | `check_foundation_downgrade` | `arch_anti_pattern.rs` |
| AP-020 | `check_time_bound_leakage` | `arch_anti_pattern.rs` |
| AP-021 | `check_persistence_mismatch` | `arch_anti_pattern.rs` |
| AP-022 | `check_capability_laundering` | `arch_anti_pattern.rs` |
| AP-023 | `check_foundation_forgery` | `arch_anti_pattern.rs` |
| AP-024 | `check_transitive_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-025 | `check_declaration_drift` | `arch_anti_pattern.rs` |
| AP-026 | `check_foundation_content_mismatch` | `arch_anti_pattern.rs` |
| AP-027 | `check_temporal_inconsistency` | `arch_anti_pattern.rs` |
| AP-028 | `check_counterfactual_brittleness` | `arch_anti_pattern.rs` |
| AP-029 | `check_missed_adjoint` | `arch_anti_pattern.rs` |
| AP-030 | `check_universal_property_violation` | `arch_anti_pattern.rs` |
| AP-031 | `check_phantom_evolution` | `arch_anti_pattern.rs` |
| AP-032 | `check_yoneda_inequivalent_refactor` | `arch_anti_pattern.rs` |

每个检查函数都返回 `Option<AntiPatternViolation>` —— `None` 表示谓词成立（无违规），`Some(v)` 则携带结构化诊断信息。`check_all_anti_patterns` 遍历所有函数并聚合违规结果。`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function` 中的跨侧锚定测试断言此表中的每一项在源码中都有匹配的 `pub fn check_*`，从而确保枚举与映射表同步演进。

## 12. 模式如何被消除（Discharged） {#12-how-a-pattern-is-discharged}

`@kernel_discharge("kernel_arch_…")` 引用请求内核证明某项模式得到了强制执行。内核通过针对实时检查器**执行**该模式的标准反例来作答——调用的正是架构阶段所调用的同一个 `check_all_anti_patterns` 入口——并且判定结果携带正反两项对照控制：

* 反例必须被报告并带有该模式的编码，因此被删除、未接线或空泛的检查会使该消除转为红灯；
* 干净基线必须保持静默，因此不分青红皂白一律报错的检查同样无法通过。

曾经共享同一枚不可证伪印章的四十项声明，因此成为四十条可分别证伪的事实。判定结果同时表明它是*计算得出（computed）*而非凭引用直接接受的——关于这两种证据类型的含义以及审计如何统计它们，请参阅[证明诚实性](/zh/docs/verification/proof-honesty#evidence-not-just-a-count)。

### 对抗闭合公理 {#adversarial-closure-axioms}

在声明式模式之外，Verum 侧的 `core.architecture.anti_patterns` cog 还声明了用于封堵声明式表面已知攻击向量的内核消除公理：

- `kernel_arch_capability_ontology_check`（封堵 AT-1）—— 对 `Capability.CustomCapability(Text)` 进行注册表校验——该变体携带单个 `Text` 标签，而非 `{ tag, schema }` 记录（`core/architecture/types.vr:241`）。
- `kernel_arch_theorem_cve_required`（封堵 AT-2）—— 无论 `strict` 取值如何，`Lifecycle.Theorem(...)` 一律要求具备 CVE 闭包。
- `kernel_arch_yoneda_canonical_roster_complete`（封堵 AT-3）—— 米田（Yoneda）判定要求覆盖完整的标准 5 项清单。
- `kernel_arch_consumes_format_check`（封堵 AT-5）—— 强制校验 `consumes` 字段格式。

CVE 表达卫生分区（AP-033 .. AP-040）带有各自的端点：`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check` 以及 `kernel_arch_self_reference_check`。

完整的攻击向量分析请参阅[对抗性威胁建模](../red-team.md)。

## 13. 交叉引用 {#13-cross-references}

- [能力 / 组合核心（AP-001 .. AP-010）](./classical.md)
- [边界 / 生命周期 / 能力本体（AP-011 .. AP-026）](./articulation.md)
- [模态-时序反模式（AP-027 .. AP-032）](./mtac.md)
- [审计协议](../audit-protocol.md) —— 运行门控。
- [对抗性威胁建模](../red-team.md) —— 十类攻击向量及其闭合公理。
- [操作化表面](../operationalisation.md) —— 包含反模式可枚举表面在内的纯数据辅助函数完整目录。
- [跨侧锚定测试](../cross-side-pin.md) —— 将清单规模锚定为 32 的内核 ↔ Verum 对齐纪律。
- [三条正交轴](../orthogonality.md) —— 为何 `AP-001` 捕获的是与计算属性系统不同类别的缺陷。
