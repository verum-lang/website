---
sidebar_position: 9
title: "Shape——聚合载体"
description: "Shape 记录：汇总 cog 所声明全部架构原语的聚合体。通过 @arch_module 读取与编写 Shape。"
slug: "/zh/docs/architecture-types/primitives/shape"
locale: "zh"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape——聚合载体 {#shape-aggregate-carrier}

ATS-V 中的 **Shape** 是聚合载体——这个包含 13 个字段的记录将 cog 声明的*每一个*架构原语打包为单一的类型化值。Shape 是架构类型检查器读取的对象、审计门禁消费的数据，以及项目组合代数进行推理的基础。

如果你只阅读一篇 ATS-V 深度文档，用这篇来串联其余部分最为合适——它将所有原语整合在一起。

## 1. Shape 记录 {#1-the-shape-record}

标准库载体为 `core.architecture.types.ModuleShape`，编译器使用 `verum_kernel::arch::Shape`。两者均独立于已存储的能力列表保留能力字段的存在性（presence）状态，并同步承载全部 13 个字段：

| 字段 | 类型 | 承载内容 |
|------|------|----------|
| `exposes` | `List<Capability>` | 向其他组件提供的能力 |
| `requires` | `List<Capability>` | 受主体使用推断约束的所需能力 |
| `capability_fields` | `CapabilityFieldPresence` | 是否编写了 `requires` 与 `exposes`（包括空列表） |
| `preserves` | `List<BoundaryInvariant>` | cog 声明所遵守的边界不变量 |
| `consumes` | `List<Text>` | 有界资源消耗条目（`<resource>/<positive_int> <unit>`） |
| `at_tier` | `Tier` | 执行位置 |
| `foundation` | `Foundation` | 元理论画像 |
| `stratum` | `MsfsStratum` | 逻辑可容许分层 |
| `cve_closure` | `CveClosure` | C / V / E 解除证明三元组 |
| `lifecycle` | `Lifecycle` | CVE 七符号成熟状态 |
| `composes_with` | `List<Text>` | 出站组合对等 cog 名称 |
| `strict` | `Bool` | 是否应用严格模式解析与反模式规则 |
| `declarations` | `Maybe<ShapeDeclarations>` | 可选的 CVE 声明（`purpose`、`substrate`、`anchoring`、`e_sense`、`self_reference`） |

第八个 ATS-V 原语——*Boundary*（`core.architecture.types.Boundary`）——将 `ModuleShape` 上的 `preserves` 与 cog 的消息类型（`messages_in`、`messages_out`）、`capability_handoff`、`wire_encoding` 以及 `physical_layer` 配对在一起。

## 2. CveClosure 三元组 {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` 以记录形式汇总 cog 的 CVE 轴解除证明引文：

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

三个字段均为 `Maybe` 类型：

- **`constructive`** —— `Maybe.Some(path)`，命名产生构造性见证的函数或构造器；若缺失则为 `Maybe.None`。
- **`verifiable_strategy`** —— `Maybe.Some(strategy)`，从[验证阶梯](../../verification/gradual-verification.md)的九个有序 `VerifyStrategy` 级别（`Runtime`、`Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified`、`Synthesize`）中选择一项；否则为 `Maybe.None`。
- **`executable`** —— `Maybe.Some(entry_or_command)`，命名可执行入口点或构建/审计命令；否则为 `Maybe.None`。

在 `@arch_module(...)` 内部，`verum_kernel::arch_parse::parse_arch_module` 同时接受记录写法 `cve_closure: CveClosure { ... }` 以及三个扁平字段 `cve_closure_C`、`cve_closure_V_strategy` 与 `cve_closure_E`。辅助函数 `cve_closure_degree(cve) -> Int`（0..=3）与 `cve_closure_is_fully_closed(cve) -> Bool` 可直接检查该三元组。在 `strict: true` 模式下或在 `Lifecycle.Theorem(...)` cog 上缺少任一轴都会触发 [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)。

## 3. strict 标志 {#3-the-strict-flag}

`ModuleShape.strict: Bool` 控制严格架构强制执行。默认值为 `false`。

在 `strict: true` 模式下：

- **解析期 CVE 闭包**：`parse_arch_module` 要求提供全部三个 CVE 闭包字段（`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`，或完整的 `cve_closure: CveClosure { ... }`）；省略任意一项都会引发 `ArchParseError.MissingRequired`。
- **禁止过渡状态**：`Lifecycle.Interpretation` 会通过 [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) 被拒绝。
- **强制 CVE 声明**：省略 `declarations.purpose` 会触发 [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)；对于 `Lifecycle.Theorem(...)`，省略 `declarations.substrate` 会触发 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)。
- **严重级别升级**：在宽松模式下发出 `Warning` 的四项检查——`AP-001 CapabilityEscalation`、`AP-034 HypothesisWithoutMaturationPlan`、`AP-039 AnchoringOverextension` 与 `AP-040 SelfReferenceWithoutOperator`——会升级为 `Error`。

`strict: true` 是成熟生产级 cog 的推荐设置；代码库可以逐个 cog 渐进式启用。

## 4. `@arch_module(...)` 属性——完整接口 {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

在宽松模式下，每个字段均为可选，并回退到 `shape_default_for_unannotated()`（内核 `verum_kernel::arch::Shape::default_for_unannotated()`）：

| 字段 | 默认值 |
|------|--------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | 省略约束（`capability_fields.exposes == false`）；存储列表 `[]` |
| `requires` | 省略约束（`capability_fields.requires == false`）；存储列表 `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]`（未声明出站组合对等方） |
| `cve_closure` | 全部为 `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` 锚定了 13 个基础属性字段名（`exposes`、`requires`、`preserves`、`consumes`、`at_tier`、`foundation`、`stratum`、`lifecycle`、`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`、`composes_with`、`strict`），且 `parse_arch_module` 额外接受记录字段 `cve_closure` 与 `declarations`。重复字段名或向同一模块边界附加两个 `@arch_module` 属性会在 `parse_arch_module` 中以 `ArchParseError.DuplicateDeclaration`（内核侧解析器错误）失败。

解析器会记录每个能力字段是否显式出现。显式编写 `requires: []` 会将所需能力约束为空集；省略该字段则不做此类声明。`exposes` 拥有独立的存在性标志。Verum 的 `ModuleShape` 载体在 `capability_fields` 中保留这两个标志；由推断得出的列表不会成为作者主动声明的意图。

未附带 `@arch_module(...)` 的 cog 会空洞地通过架构检查，且 `verum audit --arch-coverage` 会将其报告为注解覆盖率缺口。

## 5. Shape 如何被检查 {#5-how-the-shape-is-checked}

ATS-V 阶段（`crates/verum_compiler/src/pipeline/ats_v_phase.rs` 调用 `verum_kernel::arch_phase::run_arch_phase_one_with`）分五个阶段对照 cog 主体与对等注册表验证 Shape：

1. **属性解析。** `parse_arch_module` 校验每个字段名（带拼写提示的 `UnknownField`）、值形态（`InvalidValue`）、变体拼写（`UnknownVariant`）、唯一性（`DuplicateDeclaration`）以及严格模式下的 CVE 存在性（`MissingRequired`）。
2. **主体对照 Shape。** 基于行的传递能力推断会将推断出的主体能力与显式编写的 `requires` 约束进行对比（`AP-001 CapabilityEscalation`）。省略的 `requires` 保持不受约束；`exposes` 描述对外提供的表面，绝不会放宽主体权限。未解析的调用保持可见而非凭空猜测。AT-5 校验 `consumes` 格式（`<resource>/<positive_int> <unit>`，其中 `unit ∈ {bytes, ops, ms, ns}`，否则触发 `AP-025 DeclarationDrift`），证明诚实性收集器则检查 `AP-041`..`AP-046`。
3. **跨 cog 对等与传递检查。** 已解析的 `composes_with` 对等方与会话 Shape 注册表驱动 `AP-004`（层级混用）、`AP-005` / `AP-019`（直接与传递基础理论兼容性）、`AP-009` / `AP-024`（直接与传递生命周期序关系）、`AP-026`（`phase_ats_v` 中外来基础理论的主体构造）以及 `AP-033`（已撤回引用）。环路检测（`AP-003`）在 `verum audit --arch-corpus` 中基于已解析的 `mount` 边运行（尚未接入 `phase_ats_v`）。
4. **CVE 闭包与表述卫生。** `AP-010` 检查 CVE 闭包完整性（对 `Lifecycle.Theorem` 以及所有 `strict: true` cog 无条件生效）；在 `phase_ats_v` 中，`AP-034`（由于 `@plan` 尚未接入，当前会在每个 `Lifecycle.Hypothesis` 上触发）、`AP-035`（`strict: true`）、`AP-037`（`Purpose`）和 `AP-038`（`CognitiveSubstrate`）直接运行，而 `AP-036`（`observer_role_register_mismatches`）、`AP-039`（非 CHL 基础）与 `AP-040`（`self_module_path`）位于 `verum_kernel::arch_anti_pattern` 中，尚未由 `phase_ats_v` 填充。
5. **分层与证明诚实性。** `AP-011` 拒绝 `MsfsStratum.LAbs`，而 `AP-041`..`AP-046` 拒绝空洞契约、静默 admit、裸 `Bool` 见证、缺失非空性见证、未经认证的公理以及缺失阴性对照。

每条违规都携带稳定的 `ATS-V-AP-NNN` RFC 编码、人类可读消息以及修复建议。

## 6. 读取项目的 Shape 集合 {#6-reading-a-project-s-shapes}

四个 CLI 表面用于跨单个文件与整个语料库检视 Shape：

- **`verum arch query --at FILE [--json]`** —— 打印推断的能力行、手写的 `requires` 锚定、`exposes`、越权升级、冗余权限以及未解析的本地调用。
- **`verum arch check FILE [--strict] [--format json]`** —— 在 `.vr` 文件上运行 ATS-V 阶段。
- **`verum audit --arch-coverage`** —— 报告跨 `.vr` 文件的 `@arch_module(...)` 采用密度，并写入 `target/audit-reports/arch-coverage.json`。
- **`verum audit --arch-corpus [--format json]`** —— 遍历每个带注解的 cog，运行跨 cog 分析，并写入 `target/audit-reports/arch-corpus.json`：

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. 编程访问 {#7-programmatic-access}

两侧均暴露由 [`cross-side-pin`](../cross-side-pin.md) 锚定的对齐访问器：

**内核侧（`verum_kernel::arch::Shape`）：**

- `Shape::default_for_unannotated()` —— 构造未注解的基线 Shape。
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —— 显式编写 `requires: []` 时返回 `Some(&[])`；省略时返回 `None`。
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —— 已编写的 `exposes` 约束（绝不授予主体使用权限）。
- `shape.lifecycle.meta()`、`.cve_glyph()`、`.tag()`、`.rank()`、`.is_mature_corpus_forbidden()` —— 生命周期投影。

**Verum 侧（`core.architecture.types`）：**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`、`lifecycle_cve_glyph`、`lifecycle_rank`、`lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`、`cve_closure_is_fully_closed`
- `capability_tag`、`foundation_tag`、`stratum_tag`、`tier_tag`

消费审计报告的工具链应当使用这些访问器，而非自行重新推导标签字符串或秩。

## 8. Shape 擦除与 AOT 清单检视 {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` 在编译期静态检查——**没有逐次调用的运行时表示**，且对函数调用带来零运行时派发开销。

为了支持无源码文件的供应链审计，AOT 代码生成器（`verum_codegen`）会在已编译 AOT 二进制文件的专用段中嵌入一份只读的 `VERUM_SHAPE_MANIFEST_v1` JSON 清单（包含 `schema_version`、`tool_version`、已锚定模块以及推断的能力表面）。可使用以下命令直接检视任意已编译的 AOT 二进制文件：

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

这使得审计员无需原始 `.vr` 源码即可验证已编译制品声明了什么以及从中推断出了哪些能力，同时不引入任何逐次调用的执行开销。

## 9. 交叉引用 {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md)——Shape 所聚合的七个类型化原语。
- [CVE 原语](./cve.md)——`ShapeDeclarations` 与 `CveClosure`。
- [Corpus 原语](./corpus.md)——针对 Shape 的跨 cog 不变量。
- [CVE 总览](../cve/overview.md)——CveClosure 三元组所依托的底层框架。
- [反模式总览](../anti-patterns/overview.md)——消费 Shape 的 46 种模式（`AP-001`..`AP-046`）。
- [审计协议](../audit-protocol.md)——门禁执行器。
- [三条正交轴](../orthogonality.md)——能力 vs 属性 vs 上下文。
