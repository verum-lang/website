---
sidebar_position: 11
title: "代码生成认证——CompCert 风格的经验证编译"
description: "针对 6 个代码生成遍的逐遍内核消除认证。具备显式 Discharged / AdmittedWithIou / NotYetAttested 状态的 CompCert 对齐路线图。"
slug: "/zh/docs/verification/codegen-attestation"
locale: "zh"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "1535ea9687f9b639"
---

# 代码生成认证——CompCert 风格的经验证编译 {#codegen-attestation-compcert-style-verified-compilation}

`theorem T` 的证明之可靠性，取决于生成最终运行二进制文件的*编译器*的可靠性。Verum 的验证流水线将证明送经 `verum_kernel`；代码生成流水线（VBC（Verum 字节码） → LLVM → 机器码）则将其送经六个典范遍（pass）。**代码生成认证（Codegen attestation）**是一个审计界面，用于*逐遍*追踪该遍的语义保持不变量是否已由内核消除（discharged）、带着已发布的 IOU 获准（admitted），抑或尚未认证（not yet attested）。

这一纪律效仿了 **CompCert**（Leroy 2009）——这一开创性的经验证编译工作通过逐遍提供*模拟定理（simulation theorems）*来证明每个编译器阶段都保持可观测行为。Verum 的 V0 基线为“仅通过代码审查信任”；消除工作是一项多年期工程，随着内核侧证明逐一落地，各条目将独立翻转状态。

本页记录了六个遍标识符、认证状态、清单格式以及审计门禁。

## 1. 六个典范代码生成遍 {#1-the-six-canonical-codegen-passes}

Verum 的 AOT 代码生成流水线按如下顺序运行：

```text
   VBC 字节码
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  VBC IR → LLVM IR
   └─[2]──────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  RegisterAllocation      │  通用寄存器分配不变量
   └─[5]──────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  LinearScanRegalloc      │  默认分配器
   └──────────────────────────┘
        ↓
   ┌─[7]──────────────────────┐
   │  LlvmEmission            │  LLVM IR 最终形态
   └──────────────────────────┘
        ↓
   ┌─[8]──────────────────────┐
   │  MachineCodeEmission     │  LLVM 黑盒边界
   └──────────────────────────┘
        ↓
   原生二进制文件
```

`CodegenPassId` 中共有六个条目（上方的第七、八个编号标签属于重复列举产物——典范名册为六个）。每个遍的*模拟不变量*为“该遍保持可观测行为”；每个不变量都拥有一个名为 `kernel_<pass_tag>_preserves_semantics` 的内核消除内建原语（intrinsic）。

| 遍 | 标签 | 实现 | 内核原语 |
|------|-----|----------------|------------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg`（委派） | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | 通用不变量 | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | 默认分配器 | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | AOT 流水线末端 | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | LLVM 后端（黑盒） | `kernel_machine_code_emission_preserves_semantics` |

`MachineCodeEmission` 边界即*信任跃迁点（trust transition）*——越过此点之后的工作发生于 Verum TCB 之外的 LLVM 内部。因此，该遍的认证是一个*边界标记*（其负载声明“我们在这一点上信任 LLVM”），而非内部消除证明。

## 2. 四种认证状态 {#2-the-four-attestation-statuses}

`AttestationStatus` 是与 `kernel_v0` 清单共享的典范 [`DischargeStatus`](./trusted-kernel.md) 枚举的类型别名，在每一个追踪可靠性消除的 Verum 清单中充当单一事实来源。

`DischargeStatus` 具有四个构造器：

| 状态                    | 负载 | 含义 |
|-------------------------|---------|---------|
| `Discharged`            | —       | 由内核内部完成证明。 |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` —— 例如 `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`，`framework = "mathlib4"`，`citation = "Mathlib.Computability.Lambda.ChurchRosser"`。 | 由已注册的上游框架解决。 |
| `AdmittedWithIou`       | `{ iou }` —— 已命名但尚未解决的义务标识符。 | 诚实承认的缺口；尚未达到审计洁净。 |
| `NotYetAttested`        | —       | 尚未记录认证；仅通过代码审查信任。 |

| 状态 | 审计洁净 | 含义 |
|--------|:-----------:|---------|
| `Discharged` | ✓ | 该遍携带一个*内核消除的*模拟证明。关联的证明义务已经机械化并经可信基复核。 |
| `DischargedByFramework` | ✓ | 该遍的 IOU 已由已注册框架（CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy）中经过审查的上游证明**解决**。引文三元组 `(lemma_path, framework, citation)` 锁定了一个具体上游产物，审阅者可独立验证。**L4 可接受。** |
| `AdmittedWithIou { iou }` | ✗ | 该遍带着一个*已命名但尚未解决的*结构性质 IOU 获准。`iou` 负载指明了缺失的引理——诚实面对缺口，但由于尚未锁定上游引文，*尚不可*为 L4 所接受。 |
| `NotYetAttested` | ✗ | 该遍*没有*认证——仅通过代码审查信任。认证前基线。 |

### 2.1 消除生命周期 {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (无证明)            (已命名但           (由所引用的上游           (已证明，
                        未解决的 IOU)       证明解决)                经内核检查)
   仅凭代码            带有缺失引理的      L4 可接受的信任           承重级
   审查信任            诚实缺口            委派                      CompCert 对齐
```

每次状态跃迁都将信任扩展面缩减一个层级。`is_audit_clean()` 谓词对最右侧的两个状态返回 true；两者均满足审计门禁的*洁净（clean）*判定要求。

当前代码生成遍接口状态：每一个遍均处于带有具体 IOU 的 `AdmittedWithIou` 状态（CompCert §5.2 / Beringer-Stark 2002 §3 / George-Appel 1996 §6 / Poletto-Sarkar 1999 §3 / Mössenböck-Pfeiffer 2002 §4 / Vellvm POPL 2012 §5 / Wang-Wilke-Leroy POPL 2020 §6）。晋升至 `DischargedByFramework` 需要将每条上游引文锁定为一个结构化三元组——这正是下一阶段 CompCert 对齐工作的重点。

（晋升实战示例：`kernel_v0` 清单已经将其全部 6 条 `AdmittedWithIou` 规则——K-Pi-Form、K-Lam-Intro、K-App-Elim、K-Beta、K-Eta、K-Sub——晋升为带有 mathlib4 / lean4_stdlib 引文的 `DischargedByFramework`。参见 [kernel_v0](./kernel-v0.md) §7。）

## 3. PassAttestation 记录 {#3-the-passattestation-record}

完整的逐遍记录：

一个 `PassAttestation` 携带四个字段：

| 字段               | 职责 |
|---------------------|------|
| `pass_id`           | 被认证的代码生成遍的标识符。 |
| `status`            | 认证状态（上文定义的 `DischargeStatus` 别名）。 |
| `proof_obligation`  | 该遍承诺保持的语义不变量。 |
| `kernel_intrinsic`  | 消除该义务的内核原语名称。 |

`proof_obligation` 是该遍所承诺的*语义不变量*。示例：

- VBC Lowering：“降级后 IR 的外部观测轨迹与 VBC IR 的外部观测轨迹一致，模去 ABI 无关差异（调用约定调整、栈帧布局）。”
- SSA Construction：“对于每个变量 `v`，SSA 形式的到达定义风格读取与 SSA 之前的加载一致。”
- Register Allocation：“对于每个程序点和每次观测，在分配方案下观测到的值与未分配寄存器之前的 IR 所观测到的值相同。”

这些义务在审计报告中*逐字*呈现——审计人员无需转译即可直接阅读。

## 4. 审计门禁——`verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

```text
$ verum audit --codegen-attestation
        --> Codegen attestation · CompCert-parity tracker

  pass                       status
  ────────────────────────   ─────────────────
  VBC Lowering               not_yet_attested
  SSA Construction           not_yet_attested
  Register Allocation        not_yet_attested
  Linear-Scan Regalloc       not_yet_attested
  LLVM IR Emission           not_yet_attested
  Machine-Code Emission      not_yet_attested

  6 / 6 passes — 0 discharged, 0 admitted_with_iou, 6 not_yet_attested
  V0 baseline; CompCert-parity progression in flight.

  output: target/audit-reports/codegen-attestation.json
```

JSON 报告包含每个遍的完整 `PassAttestation`，并在适用处附带 `iou` 负载。该 JSON 带有模式版本控制，可用于归档。

## 5. 信任委派图 {#5-the-trust-delegation-diagram}

代码生成认证层位于 `theorem T` 的内核侧证明与运行中的二进制文件*之间*：

```text
   theorem T ─[ 内核复核 ]─────────► 证明获准
                                        │
                                        │ 用户调用 verum build
                                        ▼
   T 所属程序的 VBC 字节码
                │
                │ 六个代码生成遍，每个遍均携带
                │ 一份语义保持认证
                ▼
                ┌─────────────────────────────────┐
                │  Discharged 遍     → 已证明      │
                │  AdmittedWithIou   → 已命名 IOU  │
                │  NotYetAttested    → 仅代码审查  │
                └─────────────────────────────────┘
                │
                ▼
   在操作上满足 T 的运行中二进制文件
```

一个二进制文件获得完全验证，当且仅当*每一个*遍都完成消除。在此之前，审计编年史会显式记录缺口——哪些遍已消除、哪些携带 IOU、哪些仅靠代码审查。信任边界是可枚举的。

## 6. 为何这在实践中至关重要 {#6-why-this-matters-in-practice}

如果没有代码生成认证，“内核批准了 T，但 LLVM 可能将其错误编译”这一缺口在审计编年史中是不可见的。例如 SSA 构造中的一个缺陷会悄无声息地产生一个违反 T 的二进制文件，即便 `verum verify` 报告成功。

CompCert 证明了对于真实的 C 编译器而言这一缺口是可以弥合的。Verum 正在针对 VBC → LLVM → 机器码流水线推进同样的工程。

审计门禁的作用是*对当前状态保持诚实*：审阅 Verum 构建之二进制文件编年史的审计人员，能够清晰地看到哪些遍拥有已消除的证明、哪些仍依赖仅代码审查的信任。

## 7. 机械化路线图 {#7-the-mechanisation-roadmap}

完整路线图在 `mechanisation_roadmap` 模块下追踪，并通过以下命令呈现：

- `verum audit --htt-roadmap` —— Lurie HTT 机械化路线图。
- `verum audit --ar-roadmap` —— Arnold-Stability 机械化路线图。
- `verum audit --codegen-attestation` —— 代码生成遍路线图（本门禁）。

这三个路线图门禁共同覆盖了 Verum 完整的“经验证编译对齐”演进轨迹。

## 8. 交叉引用 {#8-cross-references}

- [可信内核](./trusted-kernel.md) —— 代码生成认证所依托的内核消除层。
- [三内核架构](./two-kernel-architecture.md) —— 内核上的差分检查。
- [反射塔](./reflection-tower.md) —— 元可靠性层。
- [可靠性门禁](./soundness-gates.md) —— 谓词级形式化。
- [审计协议](../architecture-types/audit-protocol.md) —— 完整的约 45 个门禁目录。
- [架构 → 代码生成](../architecture/codegen.md) —— 实现级代码生成流水线。
- [架构 → VBC 字节码](../architecture/vbc-bytecode.md) —— `VbcLowering` 的输入。
