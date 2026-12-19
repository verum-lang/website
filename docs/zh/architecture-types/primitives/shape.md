---
sidebar_position: 9
title: "Shape——聚合载体"
description: "Shape 记录：汇总 cog 所声明全部架构原语的聚合体。通过 @arch_module 读取与编写 Shape。"
slug: "/zh/docs/architecture-types/primitives/shape"
locale: "zh"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "cff9692f130384a9"
---

# Shape——聚合载体 {#shape-aggregate-carrier}

ATS-V 中的 **Shape** 是聚合载体——它将 cog 声明的*每一个*架构原语打包为单一的类型化值，存储在一个记录中。Shape 是架构类型检查器读取的对象、审计门禁消费的数据，以及项目组合代数进行推理的基础。

如果你只阅读一篇 ATS-V 深度文档，用这篇来串联其余部分最为合适——它将所有原语整合在一起。

## 1. Shape 记录 {#1-the-shape-record}

标准库载体为 `core.architecture.types.ModuleShape`，编译器使用 `verum_kernel::arch::Shape`。两者均独立于已存储列表保留能力字段的存在性（presence）状态。其字段包括：

| 字段 | 类型 | 承载内容 |
|------|------|----------|
| `exposes` | `List<Capability>` | 向其他组件提供的能力 |
| `requires` | `List<Capability>` | 受主体使用推断约束的所需能力 |
| `capability_fields` | `CapabilityFieldPresence` | 是否编写了 `requires` 与 `exposes`（包括空列表） |
| `preserves` | `List<BoundaryInvariant>` | cog 所遵守的边界（Boundary）不变量 |
| `consumes` | `List<Text>` | 可再生 / 一次性运行时资源 |
| `at_tier` | `Tier` | 执行位置 |
| `foundation` | `Foundation` | 元理论画像 |
| `stratum` | `MsfsStratum` | MSFS 模空间分层 |
| `cve_closure` | `CveClosure` | C / V / E 三元组摘要 |
| `lifecycle` | `Lifecycle` | CVE 七符号状态 |
| `composes_with` | `List<Text>` | 组合白名单 |
| `strict` | `Bool` | 是否应用严格模式反模式检查 |

第八个 ATS-V 原语——*Boundary*——并非单一的 Shape 字段；它是根据 `preserves` + cog 的公开函数签名 + 项目级线缆编码 + 由部署目标默认确定的 `physical_layer` *综合推导*出来的。

## 2. CveClosure 三元组 {#2-the-cveclosure-triple}

`Shape.cve_closure` 以记录形式汇总 cog 的 CVE 轴姿态：

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

三个字段均为 `Maybe` 类型：

- **`constructive`**——若 cog 提供了构造器，则为 `Some(description)`（附自由格式说明）；若 cog 仅作描述性定义，则为 `None`。
- **`verifiable_strategy`**——若 cog 的内容支持采用[验证阶梯](../../verification/gradual-verification.md)中的某种验证策略，则为 `Some(strategy)`；否则为 `None`。
- **`executable`**——若 cog 的内容支持代码提取，则为 `Some(extraction_command)`；若 cog 仅停留在论文层面，则为 `None`。

CveClosure 与 Lifecycle（其本身已编码 C/V/E 状态）存在*冗余*，但能为审计报告提供更细粒度的信息。两者必须保持一致；若出现不匹配，则会触发 [`AP-015 DeclarationBodyDrift`](../anti-patterns/articulation.md#ap-015)。

## 3. strict 标志 {#3-the-strict-flag}

`Shape.strict: Bool` 控制架构类型检查器的严格程度。默认值为 `false`。

在 `strict: true` 模式下：

- 必须声明 Lifecycle。缺少 `lifecycle: ...` 的 cog 将被拒绝。
- 禁止使用 `Lifecycle.Interpretation`（[`AP-017`](../anti-patterns/articulation.md#ap-017)）。
- 所有警告均升级为错误。
- 能力推断提示升级为强制声明。

`strict: true` 是生产级 cog 的推荐设置。成熟的代码库会为每个带注解的 cog 启用严格模式；该原则支持渐进式落地——随着 cog 逐步成熟，可逐个开启严格模式。

## 4. `@arch_module(...)` 属性——完整接口 {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes per call"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Some("explicit_settlement_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module payment.settlement;
```

每个字段均可省略，且均有合理的默认值：

| 字段 | 默认值 |
|------|--------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")`（非严格模式下） |
| `at_tier` | `Tier.Aot` |
| `exposes` | 省略约束；存储列表为空 |
| `requires` | 省略约束；存储列表为空 |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | （宽松默认值——允许导入） |
| `cve_closure` | 全部为 `None` |
| `strict` | `false` |

解析器会记录每个能力字段是否显式出现。显式编写 `requires: []` 会将所需能力约束为空集；省略该字段则不做此类声明。`exposes` 拥有独立的存在性标志。Verum 的 `ModuleShape` 载体在 `capability_fields` 中保留这两个标志；由推断得出的列表不会成为作者主动声明的意图。

一个全字段采用默认值的 Shape 除了表明 cog 存在之外，不携带任何架构信息。编译器不会拒绝它，但审计编年史会将其标记为 `unannotated`，且 `verum audit --arch-coverage` 会将其报告为覆盖率缺口。

## 5. Shape 如何被检查 {#5-how-the-shape-is-checked}

架构类型检查器分五个阶段对照 cog 主体校验 Shape：

1. **字段校验。** 独立检查每个字段的类型。无效值（例如缺少引用的 `Foundation.UnknownProfile(...)`）将被拒绝。
2. **主体对照 Shape 检查。** 将推断出的主体能力与显式声明的 `requires` 约束进行比对。超出该约束的能力会触发 `AP-001`；省略的约束则保持不受限制。`exposes` 描述对外提供的接口，无法放宽主体自身的权限。未解析的调用会保持可见；部分分析结果无法证明未使用的已声明能力是不必要的。
3. **跨 cog 图检查。** 在全项目范围内遍历 `composes_with` 边。环路触发 `AP-003`，Lifecycle 序关系违例触发 `AP-009` / `AP-026`，Foundation 兼容性违例触发 `AP-005`。
4. **CVE 闭包一致性检查。** 对 Lifecycle 与 CveClosure 进行交叉一致性校验。不匹配会触发 `AP-015`。
5. **严格模式检查。** 若 `strict: true`，则应用第 3 节的规则。

每个阶段都会输出带有稳定 RFC 编号的诊断信息。

## 6. 读取项目的 Shape 集合 {#6-reading-a-project-s-shapes}

`verum audit --arch-corpus` 会遍历每个带注解的 cog 并输出结构化清单：

```text
$ verum audit --arch-corpus

corpus: 267 annotated cogs

  by lifecycle:
    Theorem        : 89
    Definition     : 121
    Conditional    : 31
    Postulate      : 17
    Plan           : 4
    Hypothesis     : 4
    Interpretation : 0
    Retracted      : 1
    Obsolete       : 0

  by tier:
    Aot    : 213
    Interp : 38
    Gpu    : 12
    Check  : 4

  by foundation:
    ZfcTwoInacc       : 256
    Hott              : 8
    Cubical           : 1
    CustomFoundation  : 2

  by stratum:
    LFnd     : 256
    LCls     : 8
    LClsTop  : 1

  strict mode: 121 cogs (45%)
  composes_with cycles: 0

  audit duration: 1.4s
```

该清单适合归档。某次修订版本的 `arch-corpus.json` 将成为审计编年史的一部分。

## 7. 编程访问 {#7-programmatic-access}

`verum_kernel::arch::Shape` 类型公开了以下供审计流水线使用的访问器：

- `Shape::lifecycle.cve_glyph()`——以 `&str` 返回规范的 CVE 符号字形。
- `Shape::lifecycle.tag()`——单个标记形式的 Lifecycle 标签。
- `Shape::lifecycle.rank()`——整数位阶。
- `Shape::lifecycle.is_mature_corpus_forbidden()`——当且仅当该 Lifecycle 在成熟语料库中被禁止（`Interpretation`）时返回 true。

消费审计报告的工具——如 IDE、代码审查机器人——应使用这些访问器，而非自行重新推导对应值。

## 8. Shape 擦除 {#8-shape-erasure}

`Shape` *仅存在于编译期*。ATS-V 阶段完成后，编译器会擦除 Shape，不生成任何运行时元数据。生产二进制文件中*不会*包含架构信息。

存在两个例外：

1. **`@embed_shape(...)`**——显式启用的属性，将 Shape 的序列化形式作为常量嵌入二进制文件中，用于运行时自省（较少见，用于自描述服务）。
2. **能力交接（Capability handoffs）**——跨越网络边界流转的能力会作为线缆格式的一部分进行序列化；接收端的运行时检查会强制执行该能力的不变量。这*并非* Shape 本身，而是一个 Capability 值。

默认行为是完全擦除。与不使用 ATS-V 注解相比，生产二进制文件不会更大、更慢，也不会占用更多内存。

## 9. 交叉引用 {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md)——Shape 所聚合的七个类型化原语。
- [CVE 总览](../cve/overview.md)——CveClosure 三元组所依托的底层框架。
- [反模式总览](../anti-patterns/overview.md)——消费 Shape 的 32 种反模式。
- [审计协议](../audit-protocol.md)——门禁执行器。
- [三条正交轴](../orthogonality.md)——能力 vs 计算属性 vs 上下文。
