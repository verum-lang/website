---
sidebar_position: 6
title: "kernel_v0 — Verum 的自举元理论"
description: "Verum 侧的自举规则描述、其清单，以及审计策略与可执行自托管检查器之间的边界。"
slug: "/zh/docs/verification/kernel-v0"
locale: "zh"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — Verum 的自举元理论 {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` 是宿主实现的可信基证明项检查器的 **Verum 语言**镜像。它位于 `core/verify/kernel_v0/`，并提供了一份可供人工审计的 10 规则描述，供自举清单及其审计使用。它的存在并不确立所有其他内核规则，也不构成自托管检查器的实现。

其架构目标是打造一个具有可验证自举链的可执行 Verum 检查器。当前注册表槽位是一个 Rust 包装器：它调用直接检查器，然后检查规则清单和策略。实现自托管还需要额外编写可执行实现并构建编译信任论证。

关于三层规则分级架构，请参阅[可信内核](./trusted-kernel.md)。关于包含 `kernel_v0` 作为第三算法槽位的三内核差分测试，请参阅[三内核架构](./two-kernel-architecture.md)。

## 快速开始 {#quick-start}

验证一个可在内核信任边界下干净完成检查的最小保序引理：

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. 架构图景 {#1-the-architectural-picture}

```text
Verum 侧规则描述 → 自举清单与引文
                         ↓
.vproof → 直接 Certificate::verify → 清单/策略检查
                         ↓
              kernel_v0 注册表槽位裁定
```

清单将规则分类为结构性解除、归属于某个框架或携带未决义务。未决 IOU 列表为空只是该分类的一项性质；它并不意味着每项引用的结果都已作为本地证明完成证明回放，也不意味着实现本身的可靠性自动由该列表推出。

## 2. 10 条最小规则 {#2-the-10-minimal-rules}

| 规则 | 文件 | 状态 | 描述 |
|------|------|------|------|
| K-Var | `rules/k_var.vr` | Proved | 上下文中的变量查找：`Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — 宇宙分层，对层级表达式（`Concrete`/`Var`/`Succ`/`Max`）多态 |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Π-类型形成：`(A:U(n)) → (B:U(m))` 位于 `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | λ 引入：绑定器下主体的类型给出 Π 类型 |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | 应用消去 + 替换 |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | β-归约 `(λx.M) N ⤳ M[N/x]` 保持类型不变 |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | η-等价 `λx.(f x) ≡ f`（当 `x ∉ FV(f)` 时） |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | 子类型化（宇宙累积性） |
| K-FwAx | `rules/k_fwax.vr` | Proved | 基础感知的公理准入（仅限 Prop） |
| K-Pos | `rules/k_pos.vr` | Proved | 正性检查（Berardi 1998 — 非正 ⇒ ⊥） |

十规则自举清单使用其自身的 `DischargeStatus`。它将四条规则分类为结构性解除，将六条分类为 `DischargedByFramework`。该标签记录了一条引文。独立的内核规则模式清单则对未经验证的引文使用 `UnverifiedFrameworkReference`，并显式追踪缺失的模型判断。[框架公理](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

审计门控 `verum audit --kernel-v0-roster` 会遍历该清单，并确认每条规则都存在对应的 `.vr` 文件。清单与文件系统之间的任何漂移都会导致构建失败。

## 3. 可信基 — 审计人员阅读的内容 {#3-trust-base-what-the-auditor-reads}

可信基足够小，审计人员可以端到端通读：

| 组件 | 信任贡献 |
|---|---|
| `proof_checker` 模块 | 扩展 CoC 检查器（支持 Π/Σ/Id、一阶索引归纳类型以及带宇宙多态的透明局部定义）— 17 条规则，双向 `infer` + `check` |
| `kernel_v0/` Verum 源码 | 可人工审计的 10 规则镜像；每条规则一个文件加上可靠性引理 |
| 清单验证器 | 结构化类型检查 + 清单审计洁净度 + 元可靠性足迹 + 按规则的严格内在分发 |

Verum 侧的描述使判断和义务在语言内部变得可检查。完整的自托管主张还需要检查器的实际执行、通过其编译器的语义保持以及一条显式的自举信任链。仅仅更换实现语言并不能解除这些义务。

## 4. 差分内核角色 {#4-the-differential-kernel-role}

`kernel_v0` 是 `verum audit --differential-kernel` 中的**第三个槽位**：

| 槽位 | 实现 | 状态 |
|------|------|------|
| 1 | `proof_checker`（算法 A — 双向 + WHNF） | active |
| 2 | `proof_checker_nbe`（算法 B — NbE） | active |
| 3 | `KernelV0Kernel`（算法 C — 消费 Verum 源码 `kernel_v0/` 清单的清单驱动验证器） | active |

差分门控的不变量进一步加强：每份证书都会在所选的注册表槽位之间进行比较。第三个槽位依赖于第一个槽位；一旦出现不一致，就需要同时检查项检查结果与策略结果。

## 5. 文件布局 {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← 架构概览
├── mod.vr                    ← 模块聚合器
├── core_term.vr              ← CoreTerm 归纳类型（镜像 proof_checker::Term）
├── context.vr                ← Context（de Bruijn 索引的类型栈）
├── judgment.vr               ← Γ ⊢ t : T 判断（良类型性）
├── soundness.vr              ← 顶层可靠性引理
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← 引理概览
    ├── mod.vr                ← 引理聚合器
    ├── beta.vr               ← β-合流性（Newman 引理）
    ├── eta.vr                ← η-合流性
    ├── sub.vr                ← 子类型自反性/传递性
    ├── subst.vr              ← 替换引理
    └── cartesian.vr          ← 上下文的笛卡尔闭包
```

每个文件都是可人工阅读的 Verum 源码。

## 6. 逐规则详述 — `K-Var` 示例 {#6-per-rule-verbosity-k-var-worked-example}

典型文件（`rules/k_var.vr`）提供以下内容：

- 判断：对于良构上下文，有 `Γ ⊢ Var(n) : Γ[n]`。
- Verum 编码 `introduce_var`（定义于 `judgment.vr` 并由 `rules/k_var.vr` 重新导出），返回 `Maybe<Derivation>`——查找成功时返回一个变量推导，否则返回 `None`。
- 算术索引边界可靠性定理 `k_var_sound`（`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`），标注了 `@verify(formal)` 和 `@kernel_discharge("kernel_var_strict")`，并通过 `proof by auto;` 解除。

全部 10 个规则文件都具有相同的结构——判断 + 编码 + 引理 + 解除或 admit。审计人员无需外部依赖即可端到端阅读该文件。

## 7. 读取自举名册 {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` 会列出每个清单条目的规则名称、引理符号、源文件和自举状态。被分类为 `discharged_by_framework` 的行还包含本地引理路径、框架标识符和上游引文。该审计会对照源文件检查名册。验证所引用的证明及其与自举规则的对应关系则需要独立证据。

## 8. 为何设置独立的 Verum 侧镜像 {#8-why-a-separate-verum-side-mirror}

该镜像公开了预期的判断、它们的依赖关系及其源码级呈现形式。它支持清单漂移检查，并为最终的可执行 Verum 检查器提供接口。

现有的差分门控比较直接算法和 NbE 算法；其自举槽位在复用直接裁定的同时，增加了对该镜像清单的检查。这是具有清晰边界的有用审计基础设施，而非第二个实现已在 Verum 中运行的证据。

## 9. 交叉引用 {#9-cross-references}

- [可信内核](./trusted-kernel.md) — 三层规则架构。
- [三内核架构](./two-kernel-architecture.md) — 将 `kernel_v0` 注册为第三算法槽位（算法 C）的差分层。
- [反射塔](./reflection-tower.md) — 位于各内核之上的元可靠性层。
- [可靠性门控](./soundness-gates.md) — 谓词级形式化。
- [审计协议](../architecture-types/audit-protocol.md) — `--kernel-v0-roster` 和 `--soundness-iou` 门控。
