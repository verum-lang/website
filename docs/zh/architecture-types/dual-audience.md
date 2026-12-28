---
sidebar_position: 14
title: "双受众表层"
description: "每一个 ATS-V 制品都会同时面向两类受众呈现：简洁的开发者人体工程学接口 + 详尽的机器可读审计员接口。"
slug: "/zh/docs/architecture-types/dual-audience"
locale: "zh"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# 双受众表层 {#dual-audience-surface}

ATS-V 同时服务于两类需求截然不同的受众：

- **开发者** —— 需要精炼、符合人体工程学的语法，单行即可读懂的反馈，以及快速迭代。他们每天要读写代码数百次。
- **审计员** —— 需要详尽、机器可读的 JSON，带有稳定标识符的可枚举断言，以及档案级别的报告。他们可能在数周或数月后的签核节点审查同一份代码。

单一的注解表层无法同时满足这两类需求：要么对日常开发过于冗长，要么对正式签核过于单薄。ATS-V 通过*从同一份源码为两类受众渲染同一个制品*来消除这种不对称性。本页面记录了这一工程纪律。

## 1. 同一个 Shape 的两种视图 {#1-two-views-of-the-same-shape}

一个 cog 只声明一次其 `Shape`。工具链将该 Shape 及其推断出的能力表层渲染为两种视图：

### 1.1 开发者视图 —— 源码 {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

这套注解就是开发者在编辑时阅读的内容。每个字段都具名书写，省略的可选字段隐式采用默认值，严格模式会检查 CVE 闭包与 CVE-AH 声明均已就位。

### 1.2 审计员视图 —— JSON {#1-2-auditor-view-the-json}

以下是同一份已编译 `Shape` 的示例性归一化 JSON 投影（实时的单文件能力查询 JSON 契约由 `verum arch query --at FILE --json` 生成，详见 [ATS-V-2 查询契约](./ats-v2-direction.md#what-ships-today)）：

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

这份 JSON 供审计员消费。每个字段都显式写出，每个默认值都已物化展开，每个变体都附带其关联元数据（等级 rank、符号 glyph、稳定标签 tag）。

## 2. 同一条诊断的两种视图 {#2-two-views-of-the-same-diagnostic}

以下示例性渲染展示了一条能力诊断需要保留的信息。当前机器可读的能力查询文档位于[查询契约](./ats-v2-direction.md#what-ships-today)。

### 2.1 开发者视图 —— 诊断消息 {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

紧凑、精确指向代码跨度，并附带修复指引与稳定的文档链接。开发者可在数秒内完成修复。

### 2.2 审计员视图 —— JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

每个字段均可枚举。审计员可以按错误码、按 cog 或按编译阶段过滤，可以跨版本计算差异，还可以将该 JSON 作为永久记录归档。

## 3. 同一次审计门禁的两种视图 {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` 同时生成这两种视图（使用 `--format json` 可将 JSON 审计包负载直接输出到标准输出）。

### 3.1 开发者视图 —— 摘要 {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

适合直接放入 PR 描述的单行摘要，并附带逐门禁的通过/失败状态行。

### 3.2 审计员视图 —— 审计包 {#3-2-auditor-view-the-bundle}

`verum audit --bundle` 会写入 `bundle.json` 并在 `target/audit-reports/` 下调用各底层门禁运行器：

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # 汇总执行回执
```

独立的审计标志（例如 `--arch-coverage`、`--framework-axioms`、`--kernel-rules`、`--kernel-recheck` 以及在 `kernel-soundness/` 下输出 Coq 与 Lean 模式文件的 `--kernel-soundness`）在直接调用时会将额外报告写入同一目录。

审计包携带当前执行的回执，按运行次序与门禁标识。各个门禁文件属于独立的诊断输出；审计包不会将它们解读为证明证据，因为它们缺乏精确的输入/运行绑定关系，其 `l4_load_bearing` 字段为 `false`。关于信任边界，请参阅[审计协议](./audit-protocol.md)。

## 4. 工程纪律 —— 单一来源，双重渲染 {#4-the-discipline-one-source-two-renderings}

三项原则支撑着双受众表层的运转：

1. **单一真实来源（One source of truth）。** 两种视图均从*同一份*已编译的 `Shape` 以及基于行求解的推断摘要计算得出。不存在彼此平行且可能发生漂移的“开发者格式”与“审计员格式”。
2. **稳定编码（Stable codes）。** 每一条诊断、每一种 Lifecycle、每一种能力以及每一种反模式，都拥有稳定的 RFC 编码或变体标签（`ATS-V-AP-001` .. `ATS-V-AP-046`）。即使散文解释被重写，这些编码依然保持不变；工具链依赖它们作为永久标识符。
3. **带 Schema 版本号的 JSON（Schema-versioned JSON）。** 每一份机器可读报告都携带 `schema_version` 字段（或采用如 `verum arch query --at <FILE> --json` 所示的仅追加契约）。Schema 变更会显式升级版本，而不会静默破坏下游消费者。

由此带来的结果是：开发者阅读精炼文本，审计员阅读结构化 JSON，而两种视图描述的是*同一个*底层制品。

## 5. 渲染器 {#5-the-renderers}

编译器与 CLI 基于同一组内核类型（`verum_kernel::arch::Shape`、`verum_kernel::arch_anti_pattern::AntiPatternViolation` 以及 `verum_compiler::arch_query::ArchQueryReport`）同时暴露两类受众表层：

- **纯文本 / 开发者表层** —— 由 `phase_ats_v` 发出的编译器诊断、能力的规范 `Display` 拼写形式（可直接无损往返写回 `@arch_module(...)`），以及 `verum arch check` / `catalog` / `explain` 与 `verum audit` 的 `--format plain` 输出（`verum arch query --at FILE` 默认打印纯文本，使用 `--json` 而非 `--format` 输出 JSON）。
- **JSON / 审计员表层** —— `verum audit` 与 `verum arch check` / `catalog` / `explain` 的 `--format json` 输出，以及 `verum arch query --at FILE --json`。

两者都是基于已编译 `Shape`、推断行与违规结构体的纯投影，不存在共享可变渲染状态：调整纯文本输出排版不会改变 JSON Schema，反之亦然。

## 6. CI 集成模式 {#6-ci-integration-patterns}

利用双表层的两种推荐 CI 模式：

### 6.1 PR 描述获取开发者视图 {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

PR 描述会收到单行摘要以及各门禁判定结果。评审者一眼即可掌握结论。

### 6.2 审计编年史获取审计员视图 {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

每次提交都会归档结构化 JSON。审计编年史形成项目历史判定的时间序列记录；审计员可通过对比不同修订版本来追踪项目断言的演进过程。

## 7. 为何不采用单一格式？ {#7-why-not-a-single-format}

一个很自然的设计直觉是：*“为什么不采用带有可选详略标志的单一格式？”* 原因有二：

- **消费者不同。** 即使给开发者输出加上 `--verbose` 标志，它渲染出的依然是文本；而审计员需要的是 JSON。即使给 JSON 输出加上 `--format json` 标志，也无法满足开发者；JSON 对于行内诊断而言过于冗长。
- **稳定性保证不同。** 文本格式面向人类可读性优化，在不同发布版本间可能会调整排版（字体样式、配色、代码跨度指针风格）。JSON 格式则是*Schema 锁定的*——字段受版本控制或仅允许追加，若不升级 Schema 版本号，就不能删除或重命名任何字段。

两种格式在*稳定性保证*上是有意加以区分的。开发者视图可以自由演进；审计员视图只能在显式的 Schema 版本升级下演进。

## 7.5. CVE 区域边界 {#7-5-the-cve-zone-boundary}

双受众表层机械化地刻画了每一个制品的**可传递可表述轮廓（transmissible articulable contour）**。每一个知识制品都包含两部分：一部分能够在不同执行者之间传递而不失其同一性（即 **CVE 区域 / CVE-zone**）；另一部分仅在个别大师的实践中显现，无法通过指令传递（即 **CVE 区域之外 / outside the CVE-zone**）；规范区分请参阅 [CVE —— CVE 区域与 CVE 区域之外](./cve/overview.md#cve-zone)。

| | CVE 区域（CVE-zone） | CVE 区域之外（Outside CVE-zone） |
|---|---|---|
| **基底（Substrate）** | `AnalyticDecompositional`（默认）；以及 `HolisticRelational`、`ActionCentric`、`TraditionTransmitting` 的可表述轮廓 | 这些基底中的不可表述表层——审美品味、个人独特风格、在史无前例情境下的独到决断 |
| **ATS-V 审计的内容** | 能力纪律、生命周期、CVE 闭包、声明的用途（purpose）、声明的基底（substrate）、声明的锚定（anchoring） | 无 —— 这些方面同样正当，但按构造被排除在 ATS-V 审计之外 |
| **可传递性** | 第二位执行者可以根据声明的 `Shape` 和有据可查的过程重现该制品 | 重现需要个体的精深修习；无法仅从制品本身推导出来 |
| **成熟实践的姿态** | 清楚哪些是可传递的（CVE 区域），哪些是绑定于个人修为的（CVE 区域之外），并且绝不混淆这两种语域 | — |

一个声明生命周期为 `[T]` 定理的技艺类 cog，其 CVE 区域必须完全闭合（包括协议、可度量标记、认证表层）。位于 CVE 区域之外的方面（例如大师独特的时机把握、精微的审美校准）同样是**正当的**，但不受 ATS-V 审计约束。双受众表层仅渲染 CVE 区域——当审计员视图省略不可表述的大师技艺时，并非有所缺失，而是恰如其分地守住了自身边界。

将两种语域混为一谈——声称达到 `[T]`，而制品的实质同一性实际上驻留在 CVE 区域之外——会触发 [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)（若省略了基底声明）或 [`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)（若制品虽声称为 `[T]`，实则暗中仍停留在 `[I]`）。

## 8. 交叉引用 {#8-cross-references}

- [审计协议](./audit-protocol.md) —— 同时生成两种视图的门禁运行器。
- [ATS-V-2 查询契约](./ats-v2-direction.md#what-ships-today) —— 机器可读的 `verum arch query --at <FILE> --json` 契约。
- [反模式概览](./anti-patterns/overview.md) —— 其诊断信息采用双重渲染的 46 种反模式目录。
- [自应用](./self-application.md) —— 同样采用双重渲染的 ATS-V 自证明。
- [CVE 概览 —— 认知基底披露](./cve/overview.md#substrate-disclosure) —— 界定 CVE 区域边界的规范原语。
