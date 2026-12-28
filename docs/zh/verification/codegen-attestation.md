---
sidebar_position: 11
title: "代码生成认证——CompCert 风格的经验证编译"
description: "针对六个代码生成遍的逐遍内核消除认证，追踪 Discharged、DischargedByFramework、AdmittedWithIou 与 NotYetAttested 状态。"
slug: "/zh/docs/verification/codegen-attestation"
locale: "zh"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# 代码生成认证——CompCert 风格的经验证编译 {#codegen-attestation-compcert-style-verified-compilation}

`theorem T` 的证明之可靠性，取决于生成最终运行二进制文件的*编译器*的可靠性。Verum 的验证流水线将证明送经 `verum_kernel`；代码生成流水线（VBC（Verum 字节码） → LLVM → 机器码）则将其送经六个典范遍（pass）。**代码生成认证（Codegen attestation）**是一个审计界面，用于*逐遍*追踪该遍的语义保持不变量是否已由内核消除（discharged）、带着已发布的 IOU 获准（admitted），抑或未认证（`NotYetAttested`）。

这一纪律效仿了 **CompCert**（Leroy 2009），它为每个编译器阶段附加*模拟定理（simulation theorems）*，以证明该阶段保持可观测行为。Verum 位于 `verum_kernel::codegen_attestation` 的认证清单记录了每个遍的不变量、证明义务及消除状态，从而允许各遍逐一从带 IOU 获准状态推进至已引用框架证明或内核消除证明。

本页记录了六个遍标识符、四种认证状态、`PassAttestation` 记录与 JSON 模式，以及审计门禁。

## 快速开始 {#quick-start}

对 Verum 典范代码生成遍中记录的逐遍认证状态进行建模：

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. 六个典范代码生成遍 {#1-the-six-canonical-codegen-passes}

Verum 的 AOT 代码生成流水线依次经过六个典范遍：

```text
   VBC 字节码
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  通用寄存器分配不变量
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  线性扫描分配器
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  LLVM IR 最终形态
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  LLVM 黑盒边界
   └──────────────────────────┘
        ↓
   原生二进制文件
```

`CodegenPassId` 中的每个条目都携带一条声明该遍保持可观测行为的*模拟不变量*，并配有一个名为 `kernel_<pass_tag>_preserves_semantics` 的内核消除内建原语（intrinsic）以及位于 `core/verify/codegen_soundness/<pass_tag>.vr` 下的引文模块。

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
| `AdmittedWithIou`       | `{ iou }` —— 已命名但未解决的义务标识符。 | 显式承认的缺口；未达到审计洁净。 |
| `NotYetAttested`        | —       | 未记录认证；仅通过代码审查信任。 |

| 状态 | 审计洁净 | 含义 |
|--------|:-----------:|---------|
| `Discharged` | 是 | 该遍携带一个*内核消除的*模拟证明。关联的证明义务已经机械化并经可信基复核。 |
| `DischargedByFramework` | 是 | 该遍的 IOU 已由已注册框架（CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy）中经过审查的上游证明**解决**。引文三元组 `(lemma_path, framework, citation)` 锁定了一个具体上游产物，审阅者可独立验证。**L4 可接受。** |
| `AdmittedWithIou { iou }` | 否 | 该遍带着一个*已命名但未解决的*结构性质 IOU 获准。`iou` 负载指明了缺失的引理——显式标明缺口，在缺乏锁定上游引文或内核证明时不可为 L4 所接受。 |
| `NotYetAttested` | 否 | 该遍*没有*认证——仅通过代码审查信任。 |

### 2.1 消除生命周期 {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (无证明)            (已命名但           (由所引用的上游           (已证明，
                        未解决的 IOU)       证明解决)                经内核检查)
   仅凭代码            带有缺失引理的      L4 可接受的信任           承重级
   审查信任            诚实缺口            委派                      CompCert 对齐
```

每次状态跃迁都将信任扩展面缩减一个层级。`is_audit_clean()` 谓词对最右侧的两个状态返回 true；两者均满足审计门禁的*洁净（clean）*判定要求。

`verum_kernel::codegen_attestation::manifest()` 中的每个遍均处于 `AdmittedWithIou` 状态，附带具体文献 IOU（CompCert §5.2、Beringer-Stark 2002 §3、George-Appel 1996 §6、Poletto-Sarkar 1999 §3、Mössenböck-Pfeiffer 2002 §4、Vellvm POPL 2012 §4–5 与 Wang-Wilke-Leroy POPL 2020 §6）以及对应的 `core/verify/codegen_soundness/<tag>.vr` 声明。晋升至 `DischargedByFramework` 需要将每条上游引文锁定为结构化的 `(lemma_path, framework, citation)` 三元组。

作为 `DischargedByFramework` 条目的实战示例，`kernel_v0` 清单记录了其六条由框架消除的规则——`K-Pi-Form`、`K-Lam-Intro`、`K-App-Elim`、`K-Beta`、`K-Eta` 与 `K-Sub`——并附带 `mathlib4` / `lean4_stdlib` 引文。参见 [kernel_v0](./kernel-v0.md) §7。

## 3. PassAttestation 记录 {#3-the-passattestation-record}

`verum_kernel::codegen_attestation::manifest()` 中的每个条目都是一条携带四个字段的 `PassAttestation`（其中 `kernel_intrinsic` 通过 `pass.kernel_intrinsic_name()` 派生并包含在 JSON 审计报告中）：

| 字段                | 职责 |
|---------------------|------|
| `pass`              | 被认证代码生成遍的 `CodegenPassId` 标识符（`vbc_lowering`、`ssa_construction` 等）。 |
| `semantic_invariant`| 一行概述该遍所保持的可观测行为。 |
| `proof_obligation`  | 消除该不变量所需的具体模拟定理或边界义务。 |
| `status`            | 认证状态（`AttestationStatus`，即 `DischargeStatus` 的别名）。 |

`proof_obligation` 在审计报告中逐字陈述形式化模拟目标：

- **VBC Lowering**：对每个良类型 AST 项 `e` 与求值上下文 `K`，在 VBC 操作语义下满足 `K[e] ⇓ v` 当且仅当 `lower(K)[lower(e)] ⇓ lower(v)`。
- **SSA Construction**：对每个被提升为 SSA 值 `v` 的 `alloca` 位点 `a`，受 `a` 的定义存储所支配的加载在 `mem2reg` 之后均求值为 `store(v)`。
- **Register Allocation**：每个虚拟寄存器的活跃区间覆盖在每个程序点上都与输入数据流一致。

不变量与义务在审计输出中逐字呈现，审计人员无需转译即可直接审阅。

## 4. 审计门禁——`verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` 读取 `verum_kernel::codegen_attestation::manifest()`，交叉检查每个非待定条目是否同时具备匹配的 `core/verify/codegen_soundness/<tag>.vr` 引文文件和已注册的 `kernel_<tag>_preserves_semantics` 内核原语派发器，打印纯文本或 JSON 摘要（`--format plain|json`），并将结果写入 `target/audit-reports/codegen-attestation.json`（`schema_version: 2`）：

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

JSON 报告记录 `schema_version`、`kernel_version`、`pass_count`、`attested_count`、`admitted_count`、`pending_count`、`all_attested_claim_supported`、`vr_citations_missing`、`dispatchers_missing`、`cross_check_passed` 以及完整的逐遍数组（`pass`、`display_name`、`kernel_intrinsic`、`semantic_invariant`、`proof_obligation`、`status`、`iou`）。缺少 `.vr` 引文或内核派发器会导致交叉检查失败。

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
                ┌──────────────────────────────────────────┐
                │  Discharged            → 内核证明        │
                │  DischargedByFramework → 已引用框架证明  │
                │  AdmittedWithIou       → 已命名 IOU      │
                │  NotYetAttested        → 仅代码审查      │
                └──────────────────────────────────────────┘
                │
                ▼
   在操作上满足 T 的运行中二进制文件
```

一个二进制文件获得完全验证，当且仅当*每一个*遍都完成消除。否则，审计编年史会显式记录缺口——哪些遍已消除、哪些委派给已引用框架、哪些携带 IOU，以及哪些仅靠代码审查——从而使信任边界始终可枚举。

## 6. 为何这在实践中至关重要 {#6-why-this-matters-in-practice}

如果没有代码生成认证，“内核批准了 `T`，但 LLVM 可能将其错误编译”这一缺口在审计编年史中是不可见的。例如 SSA 构造中的一个缺陷会悄无声息地产生一个违反 `T` 的二进制文件，即便 `verum verify` 报告成功。

CompCert 展示了对于真实的 C 编译器而言，这一缺口可以逐遍追踪并弥合。Verum 将同样的逐遍认证纪律应用于 VBC → LLVM → 机器码流水线。

审计门禁的作用是对信任边界进行显式记账：审阅 Verum 构建之二进制文件编年史的审计人员，能够清晰地看到哪些遍拥有已消除的证明、哪些携带已命名 IOU，以及哪些依赖代码审查。

## 7. 相关机械化审计门禁 {#7-the-mechanisation-roadmap}

各领域的机械化追踪位于 `verum_kernel::mechanisation_roadmap` 和 `verum_kernel::codegen_attestation` 中，并通过三个审计标志呈现：

- `verum audit --htt-roadmap` —— Lurie 高阶拓扑斯理论（Higher Topos Theory）机械化覆盖率表（`Mechanised`、`Partial`、`SkeletonOnly`、`AxiomCited`、`Pending`）。
- `verum audit --ar-roadmap` —— Adámek–Rosický 局部可表现范畴机械化覆盖率表。
- `verum audit --codegen-attestation` —— 逐遍代码生成认证追踪器（本门禁）。

## 8. 交叉引用 {#8-cross-references}

- [可信内核](./trusted-kernel.md) —— 代码生成认证所依托的内核消除层。
- [三内核架构](./two-kernel-architecture.md) —— 内核上的差分检查。
- [反射塔](./reflection-tower.md) —— 元可靠性层。
- [可靠性门禁](./soundness-gates.md) —— 谓词级形式化。
- [审计协议](../architecture-types/audit-protocol.md) —— 完整的审计门禁目录。
- [架构 → 代码生成](../architecture/codegen.md) —— 实现级代码生成流水线。
- [架构 → VBC 字节码](../architecture/vbc-bytecode.md) —— `VbcLowering` 的输入。
